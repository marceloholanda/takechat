import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockSend, mockProcess } = vi.hoisted(() => ({
  mockPrisma: {
    queueJob: {
      create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(),
    },
  },
  mockSend: vi.fn(),
  mockProcess: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({ prisma: mockPrisma }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { TAKECHAT_DM_QUEUE: { send: mockSend } } }),
}));
vi.mock("@/lib/queue/processor", () => ({
  processDMQueueJob: mockProcess,
  recordWorkerFailure: vi.fn(),
  UnrecoverableDmJobError: class UnrecoverableDmJobError extends Error {},
}));
vi.mock("@/lib/ops/worker-health", () => ({ recordWorkerHeartbeat: vi.fn() }));

import { POST } from "@/app/api/internal/queue/process/route";
import {
  discardLateQueueJobs,
  dispatchDueQueueJobs,
  getDMQueue,
  MAX_JOB_DELAY_MS,
  QUEUE_DELIVERY_LEASE_MS,
} from "@/lib/queue/client";

const NOW = new Date("2026-12-27T17:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW });
  vi.stubEnv("CRON_SECRET", "secret");
  mockPrisma.queueJob.updateMany.mockResolvedValue({ count: 1 });
});

describe("late jobs", () => {
  it("are taken out of the queue without being sent", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockPrisma.queueJob.findMany
      .mockResolvedValueOnce([{ id: "comment_17841_99", name: "process-comment" }])
      .mockResolvedValueOnce([]);

    expect(await dispatchDueQueueJobs()).toBe(0);

    const { where, data } = mockPrisma.queueJob.updateMany.mock.calls[0][0];
    expect(where.runAt).toEqual({ lte: ago(MAX_JOB_DELAY_MS) });
    expect(where.id).toEqual({ in: ["comment_17841_99"] });
    expect(data).toMatchObject({ status: "FAILED", leaseExpiresAt: null });
    expect(mockSend).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(" ")).not.toContain("17841");
  });

  it("are never rescued, even when one run cannot discard them all", async () => {
    mockPrisma.queueJob.findMany.mockResolvedValue([]);
    await dispatchDueQueueJobs();
    expect(mockPrisma.queueJob.findMany.mock.calls[1][0].where.runAt).toEqual({
      gt: ago(MAX_JOB_DELAY_MS),
    });
  });

  it("change nothing when there are none", async () => {
    mockPrisma.queueJob.findMany.mockResolvedValue([]);
    expect(await discardLateQueueJobs()).toBe(0);
    expect(mockPrisma.queueJob.updateMany).not.toHaveBeenCalled();
  });
});

describe("a received message with a long Instagram id", () => {
  const add = async (mid: string) => {
    mockPrisma.queueJob.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id, name: "process-message", data: {}, status: "ENQUEUED", attempts: 1, runAt: NOW,
    }));
    const { id } = await getDMQueue().add(
      "process-message",
      { instagramAccountId: "1", messageId: mid, messageText: "oi", senderId: "2" },
      { jobId: `message_17841400000000000_${Buffer.from(mid).toString("base64url")}` },
    );
    return id;
  };

  it("is accepted by the consumer and processed", async () => {
    const id = await add("m".repeat(164));
    expect(mockPrisma.queueJob.create.mock.calls[0][0].data.id).toBe(id);
    expect(mockSend.mock.calls[0][0]).toEqual({ queueJobId: id });

    const response = await POST(
      new Request("https://takechat.internal/api/internal/queue/process", {
        method: "POST",
        headers: { authorization: "Bearer secret" },
        body: JSON.stringify({ queueJobId: id }),
      }),
    );
    expect(response.status).toBe(200);
    expect(mockProcess).toHaveBeenCalledOnce();
  });

  it("keeps the same id for the same message only", async () => {
    const long = "m".repeat(164);
    expect(await add(long)).toBe(await add(long));
    expect(await add(long)).not.toBe(await add(`${long}x`));
    expect(await add("short")).toContain("message_17841400000000000_");
  });
});

describe("a failed attempt", () => {
  const attempt = async (attempts: number) => {
    mockPrisma.queueJob.findUnique.mockResolvedValue({
      id: "job", name: "process-comment", data: {}, status: "ENQUEUED", attempts, runAt: NOW,
    });
    mockProcess.mockRejectedValue(new Error("Instagram is down"));
    const response = await POST(
      new Request("https://takechat.internal/api/internal/queue/process", {
        method: "POST",
        headers: { authorization: "Bearer secret" },
        body: JSON.stringify({ queueJobId: "job" }),
      }),
    );
    return { response, data: mockPrisma.queueJob.updateMany.mock.calls[1][0].data };
  };

  it("keeps a deadline, so the dispatcher can take over", async () => {
    const { response, data } = await attempt(1);
    expect(response.status).toBe(503);
    expect(data).toMatchObject({
      status: "ENQUEUED",
      leaseExpiresAt: new Date(NOW.getTime() + QUEUE_DELIVERY_LEASE_MS),
    });
  });

  it("ends the job on the last try", async () => {
    const { response, data } = await attempt(3);
    expect(response.status).toBe(200);
    expect(data).toMatchObject({ status: "FAILED", leaseExpiresAt: null });
  });
});
