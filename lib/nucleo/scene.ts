/**
 * Núcleo particle scene
 *
 * A cloud of points that gathers into a sculpture and then turns into other
 * shapes (a chat bubble, a heart). Written straight on WebGL, with no 3D
 * library, so the pages that use it stay light on a phone.
 */

export type SceneShape = "ring" | "bubble" | "heart";

export interface SceneOptions {
  /** Shapes in the order they appear. The cloud loops through them. */
  shapes?: SceneShape[];
  /** Number of points on a desktop. Phones get fewer. */
  points?: number;
  /** Share of the canvas the shape takes, from 0 to 1. */
  fit?: number;
  /** Moves the shape, as a fraction of the canvas size (right and down). */
  offset?: [number, number];
  /**
   * Pixels taken by the text columns at each side on a wide screen. The shape
   * is centered in what is left.
   */
  columns?: [number, number];
  /** Seconds before the first change of shape. */
  delay?: number;
  /** Seconds between changes of shape. */
  hold?: number;
}

export interface SceneHandle {
  destroy: () => void;
}

type Vec3 = [number, number, number];
interface Cloud {
  position: Float32Array;
  normal: Int8Array;
}

const TAU = Math.PI * 2;
const FOV = (30 * Math.PI) / 180;
// Half extents that contain every shape, used to fit the cloud to the canvas.
const HALF_WIDTH = 1.72;
const HALF_HEIGHT = 1.68;

function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const ease = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

function createCloud(count: number): Cloud {
  return {
    position: new Float32Array(count * 3),
    normal: new Int8Array(count * 3),
  };
}

function setPoint(cloud: Cloud, i: number, p: Vec3, n: Vec3) {
  const length = Math.hypot(n[0], n[1], n[2]) || 1;
  for (let k = 0; k < 3; k++) {
    cloud.position[i * 3 + k] = p[k];
    cloud.normal[i * 3 + k] = Math.round((n[k] / length) * 127);
  }
}

/* ------------------------------ shapes ------------------------------ */

function ringPoint(u: number, v: number): Vec3 {
  const twist = u * 1.5 + 0.6;
  const radius =
    0.42 +
    0.15 * Math.sin(u * 2 + 0.9) +
    0.09 * Math.sin(u * 3 - 1) +
    0.055 * Math.sin(v * 3 + u * 4);
  const flat = 0.62 + 0.3 * Math.sin(u + 2.2);
  const a = Math.cos(v) * radius;
  const b = Math.sin(v) * radius * flat;
  const x = a * Math.cos(twist) - b * Math.sin(twist);
  const y = a * Math.sin(twist) + b * Math.cos(twist);
  const q = 1.12 + 0.12 * Math.cos(u * 2 - 0.5) + x;
  return [
    q * Math.cos(u) * 1.02,
    q * Math.sin(u) * 1.12,
    y * 1.15 + 0.16 * Math.sin(u * 2),
  ];
}

/** Hollow, twisted ring. Points are spread by area, so none of it looks bare. */
function sampleRing(count: number, random: () => number): Cloud {
  const cloud = createCloud(count);
  const rows = 180;
  const columns = 56;
  const area = new Float32Array(rows * columns);
  let total = 0;
  const cross = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
    const p: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const q: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return [
      p[1] * q[2] - p[2] * q[1],
      p[2] * q[0] - p[0] * q[2],
      p[0] * q[1] - p[1] * q[0],
    ];
  };
  const du = TAU / rows;
  const dv = TAU / columns;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < columns; j++) {
      const n = cross(
        ringPoint(i * du, j * dv),
        ringPoint((i + 1) * du, j * dv),
        ringPoint(i * du, (j + 1) * dv)
      );
      total += Math.hypot(n[0], n[1], n[2]);
      area[i * columns + j] = total;
    }
  }
  for (let k = 0; k < count; k++) {
    const target = random() * total;
    let low = 0;
    let high = area.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (area[middle] < target) low = middle + 1;
      else high = middle;
    }
    const u = (Math.floor(low / columns) + random()) * du;
    const v = ((low % columns) + random()) * dv;
    const p = ringPoint(u, v);
    setPoint(
      cloud,
      k,
      p,
      cross(p, ringPoint(u + 0.01, v), ringPoint(u, v + 0.01))
    );
  }
  return cloud;
}

/** Outline of the chat bubble: rounded box plus the tail. */
function bubbleOutline(x: number, y: number): number {
  const qx = Math.abs(x) - 0.8;
  const qy = Math.abs(y) - 0.425;
  const box =
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    0.55;
  // Tail triangle, as the distance to its three edges.
  const points: Array<[number, number]> = [
    [-0.864, -0.9],
    [-1.08, -1.482],
    [-0.162, -0.9],
  ];
  let distance = Infinity;
  let inside = true;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % 3];
    const ex = bx - ax;
    const ey = by - ay;
    const wx = x - ax;
    const wy = y - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    distance = Math.min(distance, Math.hypot(wx - ex * t, wy - ey * t));
    if (ex * wy - ey * wx < 0) inside = false;
  }
  return Math.min(box, inside ? -distance : distance);
}

function heartOutline(px: number, py: number): number {
  const scale = 2.05;
  const x = Math.abs(px) / scale;
  const y = (py + 1.12) / scale;
  if (x + y > 1) {
    return (Math.hypot(x - 0.25, y - 0.75) - Math.SQRT2 / 4) * scale;
  }
  const m = 0.5 * Math.max(x + y, 0);
  const d = Math.sqrt(
    Math.min(x * x + (y - 1) * (y - 1), (x - m) * (x - m) + (y - m) * (y - m))
  );
  return d * Math.sign(x - y) * scale;
}

/**
 * Samples the surface of an outline pulled into 3D with rounded edges. It works
 * in small batches between frames, so building a shape never blocks the page.
 */
function sampleSolid(
  cloud: Cloud,
  from: number,
  random: () => number,
  outline: (x: number, y: number) => number,
  depth: number,
  round: number,
  centerY: number,
  isCancelled: () => boolean
): Promise<void> {
  const count = cloud.position.length / 3;
  const field = (x: number, y: number, z: number) => {
    const a = outline(x, y);
    const b = Math.abs(z) - depth;
    return (
      Math.min(Math.max(a, b), 0) +
      Math.hypot(Math.max(a, 0), Math.max(b, 0)) -
      round
    );
  };
  const depthRange = (depth + round) * 2 + 0.1;
  let i = from;
  return new Promise((resolve) => {
    const step = () => {
      if (isCancelled()) return resolve();
      const started = performance.now();
      while (i < count && performance.now() - started < 7) {
        for (let batch = 0; batch < 200 && i < count; batch++) {
          let x = (random() - 0.5) * 3.4;
          let y = (random() - 0.5) * 3.5;
          let z = (random() - 0.5) * depthRange;
          let d = field(x, y, z);
          if (Math.abs(d) > 0.05) continue;
          let nx = 0;
          let ny = 0;
          let nz = 1;
          for (let k = 0; k < 2; k++) {
            const e = 0.004;
            nx = field(x + e, y, z) - field(x - e, y, z);
            ny = field(x, y + e, z) - field(x, y - e, z);
            nz = field(x, y, z + e) - field(x, y, z - e);
            const length = Math.hypot(nx, ny, nz) || 1;
            nx /= length;
            ny /= length;
            nz /= length;
            x -= nx * d;
            y -= ny * d;
            z -= nz * d;
            d = field(x, y, z);
          }
          setPoint(cloud, i++, [x, y + centerY, z], [nx, ny, nz]);
        }
      }
      if (i < count) window.setTimeout(step, 12);
      else resolve();
    };
    step();
  });
}

async function buildShape(
  shape: SceneShape,
  count: number,
  random: () => number,
  isCancelled: () => boolean
): Promise<Cloud> {
  if (shape === "ring") return sampleRing(count, random);
  const cloud = createCloud(count);
  if (shape === "heart") {
    await sampleSolid(cloud, 0, random, heartOutline, 0.12, 0.26, 0, isCancelled);
    return cloud;
  }
  // The three dots of the bubble.
  const dots = Math.round(count * 0.13);
  for (let i = 0; i < dots; i++) {
    const z = random() * 2 - 1;
    const angle = random() * TAU;
    const r = Math.sqrt(1 - z * z);
    const n: Vec3 = [Math.cos(angle) * r, Math.sin(angle) * r, z];
    setPoint(
      cloud,
      i,
      [((i % 3) - 1) * 0.68 + n[0] * 0.2, 0.2 + n[1] * 0.2, 0.42 + n[2] * 0.2],
      n
    );
  }
  await sampleSolid(cloud, dots, random, bubbleOutline, 0.21, 0.16, 0.2, isCancelled);
  return cloud;
}

/* ------------------------------ shaders ------------------------------ */

const VERTEX = `
attribute vec3 p0, p1, n0, n1;
attribute vec4 rd;
uniform float t, a, f, px, asp, luz, dist, tn;
uniform vec2 ms, off;
uniform mat3 rot;
varying float b, sp;
vec3 fl(vec3 p, float t) {
  return vec3(sin(p.y*2.7+t*.7)+cos(p.z*3.1-t*.5), sin(p.z*2.3+t*.6)+cos(p.x*2.9+t*.4), sin(p.x*2.5-t*.5)+cos(p.y*3.3+t*.7)) * .5;
}
void main() {
  float w = smoothstep(rd.x*.45, rd.x*.45+.55, f);
  vec3 p = mix(p0, p1, w);
  vec3 n = normalize(mix(n0, n1, w) + 1e-4);
  float loose = 4.*w*(1.-w);
  p += fl(p*1.3, t) * (.018 + .42*loose*(.4+rd.y));
  p += normalize(cross(n, vec3(.2, 1., .3))) * sin(t*.8+rd.w*6.28) * .022;
  p *= 1. + .5*pow(rd.y, 90.);
  float s = smoothstep(rd.x*.5, rd.x*.5+.5, a);
  vec3 q = (rd.xyz-.5) * vec3(7., 7., 5.) + fl(rd.xyz*4., t) * .4;
  p = mix(q, p, s);
  vec3 v = rot * p;
  v.z -= dist;
  float g = 1. / tn;
  vec4 h = vec4(v.x*g/asp, v.y*g, -v.z*.99, -v.z);
  h.xy += off * h.w;
  vec2 d = h.xy/h.w - ms;
  d.x *= asp;
  float m = exp(-dot(d, d)*16.);
  h.xy += normalize(d+1e-4) * vec2(1./asp, 1.) * m * .13 * h.w;
  vec3 N = normalize(rot * n), V = normalize(-v);
  float rim = pow(1.-abs(dot(N, V)), 2.2);
  float lt = max(dot(N, normalize(vec3(-.5, .7, .5))), 0.);
  float fr = mix(1., smoothstep(-.35, .25, dot(N, V)), .72);
  b = mix(.16, (.05+1.05*rim+.34*pow(lt, 2.))*fr, s*(1.-.5*loose)) * (.55+.75*rd.z) * luz;
  sp = pow(rd.w, 26.) * (.5+.5*sin(t*3.+rd.y*50.));
  b += sp*1.1 + m*.35;
  gl_Position = h;
  gl_PointSize = px * (1.2+1.15*rd.z+3.*pow(rd.w, 30.)) * clamp(6.2/-v.z, .62, 1.6);
}`;

const FRAGMENT = `
precision mediump float;
varying float b, sp;
void main() {
  float r = length(gl_PointCoord-.5) * 2.;
  float k = smoothstep(1., .25, r);
  vec3 q = mix(vec3(.80, .78, .88), vec3(.667, .533, 1.), .32+.5*sp);
  gl_FragColor = vec4(q*b*k, 1.);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function createProgram(gl: WebGLRenderingContext) {
  const vertex = compile(
    gl,
    gl.VERTEX_SHADER,
    `precision highp float;\n${VERTEX}`
  );
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Column-major rotation, in the order X, then Y, then Z. */
function rotation(x: number, y: number, z: number): Float32Array {
  const [cx, sx, cy, sy, cz, sz] = [
    Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z),
  ];
  return new Float32Array([
    cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz,
    -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz,
    sy, -sx * cy, cx * cy,
  ]);
}

/* ------------------------------- scene ------------------------------- */

/**
 * Draws the scene inside `host`. Returns null when the device has no WebGL, in
 * which case the page simply shows without it.
 */
export function mountScene(
  host: HTMLElement,
  options: SceneOptions = {}
): SceneHandle | null {
  const shapes = options.shapes?.length ? options.shapes : (["ring"] as const);
  const fit = options.fit ?? 0.86;
  const offset = options.offset ?? [0, 0];
  const delay = options.delay ?? 5.2;
  const hold = options.hold ?? 4.6;
  const morph = 1.66;

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  });
  const program = gl ? createProgram(gl) : null;
  if (!gl || !program) return null;
  host.appendChild(canvas);

  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wanted = options.points ?? 90_000;
  const count = Math.round(coarse ? wanted * 0.55 : wanted);
  // Fewer points are drawn when the device cannot keep up.
  let drawn = count;

  const random = createRandom(11);
  const buffers: Array<{ position: WebGLBuffer; normal: WebGLBuffer }> = [];
  let destroyed = false;

  const upload = (data: ArrayBufferView) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, gl.STATIC_DRAW);
    return buffer as WebGLBuffer;
  };
  const addCloud = (cloud: Cloud) =>
    buffers.push({
      position: upload(cloud.position),
      normal: upload(cloud.normal),
    });

  const noise = new Uint16Array(count * 4);
  for (let i = 0; i < noise.length; i++) noise[i] = random() * 65535;
  const noiseBuffer = upload(noise);

  const attribute = (name: string) => gl.getAttribLocation(program, name);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const at = {
    p0: attribute("p0"), p1: attribute("p1"),
    n0: attribute("n0"), n1: attribute("n1"), rd: attribute("rd"),
  };
  const un = {
    t: uniform("t"), a: uniform("a"), f: uniform("f"), px: uniform("px"),
    asp: uniform("asp"), luz: uniform("luz"), dist: uniform("dist"),
    tn: uniform("tn"), ms: uniform("ms"), off: uniform("off"), rot: uniform("rot"),
  };

  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 1);
  for (const location of Object.values(at)) gl.enableVertexAttribArray(location);
  gl.bindBuffer(gl.ARRAY_BUFFER, noiseBuffer);
  gl.vertexAttribPointer(at.rd, 4, gl.UNSIGNED_SHORT, true, 0, 0);

  let boundFrom = -1;
  let boundTo = -1;
  const bind = (from: number, to: number) => {
    if (from === boundFrom && to === boundTo) return;
    boundFrom = from;
    boundTo = to;
    const point = (index: number, position: number, normal: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index].position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index].normal);
      gl.vertexAttribPointer(normal, 3, gl.BYTE, true, 0, 0);
    };
    point(from, at.p0, at.n0);
    point(to, at.p1, at.n1);
  };

  let width = 0;
  let height = 0;
  let ratio = 1;
  let distance = 6;
  let shiftX = offset[0];
  const tangent = Math.tan(FOV / 2);
  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const [left, right] = w >= 1024 ? (options.columns ?? [0, 0]) : [0, 0];
    shiftX = offset[0] + (left - right) / 2 / w;
    distance = Math.max(
      HALF_HEIGHT / (tangent * fit),
      HALF_WIDTH / (tangent * ((w - left - right) / h) * fit)
    );
  };

  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  // Where the loop of shapes started, once all of them were ready.
  let loopStart = Infinity;

  const draw = (t: number) => {
    resize();
    if (!width || buffers.length === 0) return;
    let from = 0;
    let to = 0;
    let progress = 0;
    if (t > loopStart) {
      const cycle = (t - loopStart) / hold;
      const index = Math.floor(cycle);
      from = index % buffers.length;
      to = (index + 1) % buffers.length;
      progress = clamp(((cycle - index) * hold) / morph);
    }
    bind(from, to);
    gl.uniform1f(un.t, t);
    gl.uniform1f(un.a, ease((t - 0.1) / 2.2));
    gl.uniform1f(un.f, progress);
    gl.uniform1f(un.px, ratio);
    gl.uniform1f(un.asp, width / height);
    gl.uniform1f(un.dist, distance);
    gl.uniform1f(un.tn, tangent);
    gl.uniform1f(
      un.luz,
      Math.min(2.6, (1.05 + 0.055 * distance) * Math.sqrt(76_000 / drawn))
    );
    gl.uniform2f(un.off, shiftX * 2, -offset[1] * 2);
    gl.uniform2f(un.ms, pointer.on ? pointer.x : 9, pointer.on ? -pointer.y : 9);
    gl.uniformMatrix3fv(
      un.rot,
      false,
      rotation(
        -0.22 + 0.1 * Math.sin(t * 0.35) + pointer.y * 0.12,
        0.42 * Math.sin(t * 0.33 + 0.4) - (1 - ease(t / 2.6)) * 1.6 + pointer.x * 0.16,
        0.05 * Math.sin(t * 0.27)
      )
    );
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, drawn);
  };

  let frame = 0;
  let last = 0;
  let clock = 0;
  let visible = true;
  let slow = 0;
  let measured = 0;
  const loop = (now: number) => {
    frame = 0;
    if (destroyed || !visible) return;
    const delta = last ? now - last : 16;
    last = now;
    // A pause (another tab, scrolled away) must not make the cloud jump.
    clock += Math.min(delta, 50) / 1000;
    if (delta < 250) {
      measured++;
      if (delta > 34) slow++;
      if (measured === 45) {
        if (slow > 25 && drawn > 16_000) drawn = Math.round(drawn * 0.6);
        measured = slow = 0;
      }
    }
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    draw(clock);
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (destroyed) return;
    if (reduced.matches) {
      // A single, finished frame for people who asked for less motion.
      loopStart = Infinity;
      draw(4.4);
      return;
    }
    last = 0;
    frame = requestAnimationFrame(loop);
  };

  const onMove = (event: PointerEvent) => {
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    pointer.on = Math.abs(x) < 1.1 && Math.abs(y) < 1.1;
    pointer.tx = pointer.on ? x : 0;
    pointer.ty = pointer.on ? y : 0;
  };
  const onLeave = () => {
    pointer.on = false;
    pointer.tx = pointer.ty = 0;
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    destroyed = true;
    canvas.remove();
  };
  const observer = new IntersectionObserver((entries) => {
    const next = entries[entries.length - 1].isIntersecting;
    if (next === visible) return;
    visible = next;
    if (visible) start();
  });
  const sizeObserver = new ResizeObserver(() => {
    if (reduced.matches) draw(4.4);
  });

  observer.observe(host);
  sizeObserver.observe(host);
  canvas.addEventListener("webglcontextlost", onLost);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onLeave, { passive: true });
  window.addEventListener("pointercancel", onLeave, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  reduced.addEventListener("change", start);

  void (async () => {
    addCloud(await buildShape(shapes[0], count, random, () => destroyed));
    if (destroyed) return;
    start();
    for (const shape of shapes.slice(1)) {
      const cloud = await buildShape(shape, count, random, () => destroyed);
      if (destroyed) return;
      addCloud(cloud);
    }
    if (shapes.length > 1) loopStart = Math.max(delay, clock + 0.4);
  })();

  return {
    destroy() {
      if (!destroyed) gl.getExtension("WEBGL_lose_context")?.loseContext();
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      sizeObserver.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onLeave);
      window.removeEventListener("pointercancel", onLeave);
      document.removeEventListener("pointerleave", onLeave);
      reduced.removeEventListener("change", start);
      canvas.remove();
    },
  };
}
