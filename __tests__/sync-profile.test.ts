/**
 * Profile Sync — Unit Tests
 *
 * Covers the rule that decides when the stored username and display name are
 * replaced with what Instagram reports.
 */

import { describe, it, expect } from "vitest";
import { profileUpdate } from "../lib/instagram/sync-profile";

const stored = { username: "loja_antiga", name: "Loja Antiga" };

describe("profileUpdate", () => {
  it("returns null when Instagram reports the values already stored", () => {
    expect(
      profileUpdate(stored, { username: "loja_antiga", name: "Loja Antiga" })
    ).toBeNull();
  });

  it("returns the new username when the account was renamed", () => {
    expect(
      profileUpdate(stored, { username: "loja_nova", name: "Loja Antiga" })
    ).toEqual({ username: "loja_nova", name: "Loja Antiga" });
  });

  it("returns the new display name when only the display name changed", () => {
    expect(
      profileUpdate(stored, { username: "loja_antiga", name: "Loja Nova" })
    ).toEqual({ username: "loja_antiga", name: "Loja Nova" });
  });

  it("clears the display name when Instagram no longer returns one", () => {
    expect(profileUpdate(stored, { username: "loja_antiga" })).toEqual({
      username: "loja_antiga",
      name: null,
    });
  });

  it("keeps the stored username when the response leaves it empty", () => {
    expect(
      profileUpdate(stored, { username: "  ", name: "Loja Antiga" })
    ).toBeNull();
  });

  it("treats surrounding whitespace in the response as insignificant", () => {
    expect(
      profileUpdate(stored, { username: " loja_antiga ", name: " Loja Antiga " })
    ).toBeNull();
  });

  it("stores a display name for an account that had none", () => {
    expect(
      profileUpdate(
        { username: "loja_antiga", name: null },
        { username: "loja_antiga", name: "Loja Antiga" }
      )
    ).toEqual({ username: "loja_antiga", name: "Loja Antiga" });
  });
});
