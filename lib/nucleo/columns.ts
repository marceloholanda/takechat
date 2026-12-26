/**
 * Columns of particles
 *
 * A bar chart in 3D: one column of points per item, standing on a floor of dots.
 * Changing the values moves the points to the new heights.
 */

import { clamp, createProgram, createRandom, ease, rotation } from "@/lib/nucleo/gl";

export interface ColumnsOptions {
  values: number[];
  selected: number;
  /** Element kept above the selected column. */
  label: HTMLElement | null;
  onPick: (index: number) => void;
}

export interface ColumnsHandle {
  setValues: (values: number[]) => void;
  setSelected: (index: number) => void;
  destroy: () => void;
}

// A long lens: columns at the edges stay upright, so heights compare fairly.
const FOV = (11 * Math.PI) / 180;
const DISTANCE = 16.6;
const HEIGHT = 2.15;
// Share of its slot each column fills.
const FILL = 0.62;
const TRANSITION = 0.9;

const VERTEX = `
attribute vec4 pt;
attribute vec2 hh;
attribute vec3 rd;
uniform float t, grow, f, sel, n, gap, px, asp, tn, dist, lift, dense, zoom;
uniform mat3 rot;
varying vec3 col;
void main() {
  vec3 p;
  float size;
  if (pt.w < 0.) {
    p = vec3(pt.x, -${(HEIGHT / 2).toFixed(3)}, pt.z);
    float wave = exp(-pow((length(p.xz) - mod(t*1.4, 9.))*1.6, 2.));
    col = vec3(.42, .37, .62) * (.30 + .75*wave) * smoothstep(0., .4, grow);
    size = 1.5 * zoom;
  } else {
    float d = pt.x / max(n-1., 1.);
    float g = smoothstep(d*.5, d*.5+.5, grow);
    float k = smoothstep(d*.4, d*.4+.6, f);
    float h = max(mix(hh.x, hh.y, k) * g, .012);
    float on = 1. - smoothstep(h-.004, h+.014, pt.w);
    p = vec3((pt.x-(n-1.)*.5)*gap + pt.y*gap*${FILL}, (pt.w-.5)*${HEIGHT.toFixed(2)}, pt.z*gap*${FILL});
    p += .006*sin(t*1.7 + rd*6.28 + p.yzx*5.);
    vec3 q = (rd-.5) * vec3(8., 5., 4.);
    p = mix(q, p, g);
    float top = smoothstep(h-.13, h, pt.w);
    float me = 1. - step(.5, abs(pt.x-sel));
    float b = mix(.62, 1.25, top) * (.72+.5*rd.y) * mix(.82, 1.6, me) * dense;
    vec3 lilac = vec3(.667, .533, 1.);
    col = mix(lilac, vec3(.95, .93, 1.), clamp(top*.55+me*.8, 0., 1.)) * b * mix(.4, on, g);
    size = (1.9 + .8*me + .5*rd.z) * zoom;
  }
  vec3 v = rot * p;
  v.y += lift;
  v.z -= dist;
  float s = 1. / tn;
  gl_Position = vec4(v.x*s/asp, v.y*s, -v.z*.99, -v.z);
  gl_PointSize = px * size * clamp(dist/-v.z, .6, 1.6);
}`;

const FRAGMENT = `
precision mediump float;
varying vec3 col;
void main() {
  float r = length(gl_PointCoord-.5) * 2.;
  gl_FragColor = vec4(col * smoothstep(1., .3, r), 1.);
}`;

/** Returns null when the device has no WebGL; the caller shows plain bars. */
export function mountColumns(
  host: HTMLElement,
  options: ColumnsOptions
): ColumnsHandle | null {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false });
  const program = gl ? createProgram(gl, VERTEX, FRAGMENT) : null;
  if (!gl || !program) return null;
  host.appendChild(canvas);

  const n = options.values.length;
  const side = n > 30 ? 3 : 4;
  const rows = 38;
  const random = createRandom(7);
  const columnPoints = n * side * side * rows;
  const floorX = 74;
  const floorZ = 22;
  const total = columnPoints + floorX * floorZ;
  const points = new Float32Array(total * 4);
  const noise = new Float32Array(total * 3);
  const heights = new Float32Array(total * 2);
  let at = 0;
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < side; a++) {
      for (let b = 0; b < side; b++) {
        for (let r = 0; r < rows; r++) {
          points.set([i, a / (side - 1) - 0.5, b / (side - 1) - 0.5, r / (rows - 1)], at * 4);
          at++;
        }
      }
    }
  }
  for (let a = 0; a < floorX; a++) {
    for (let b = 0; b < floorZ; b++) {
      points.set([(a / (floorX - 1) - 0.5) * 9, 0, (b / (floorZ - 1) - 0.5) * 3.4, -1], at * 4);
      at++;
    }
  }
  for (let i = 0; i < noise.length; i++) noise[i] = random();

  const scale = (values: number[]) => {
    const max = Math.max(...values, 1);
    return values.map((value) => value / max);
  };
  let from = scale(options.values);
  let to = from;
  let changedAt = -10;
  let selected = options.selected;

  const buffer = (name: string, size: number, data: Float32Array) => {
    const id = gl.createBuffer();
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    return id;
  };
  gl.useProgram(program);
  buffer("pt", 4, points);
  buffer("rd", 3, noise);
  const heightBuffer = buffer("hh", 2, heights);
  const writeHeights = () => {
    const perColumn = side * side * rows;
    for (let i = 0; i < columnPoints; i++) {
      const column = Math.floor(i / perColumn);
      heights[i * 2] = from[column];
      heights[i * 2 + 1] = to[column];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, heightBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, heights as BufferSource);
  };
  writeHeights();
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 1);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const un = {
    t: uniform("t"), grow: uniform("grow"), f: uniform("f"), sel: uniform("sel"),
    n: uniform("n"), gap: uniform("gap"), px: uniform("px"), asp: uniform("asp"),
    tn: uniform("tn"), dist: uniform("dist"), lift: uniform("lift"),
    dense: uniform("dense"), zoom: uniform("zoom"), rot: uniform("rot"),
  };

  const tangent = Math.tan(FOV / 2);
  const lift = -0.16;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let gap = 0.1;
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
    gap = Math.min(0.42, (DISTANCE * tangent * (w / h) * 2 * 0.9) / n);
  };

  const pointer = { x: 0, tx: 0 };
  let matrix = rotation(0.24, 0, 0);
  const project = (x: number, y: number, z: number): [number, number] => {
    const m = matrix;
    const vx = m[0] * x + m[3] * y + m[6] * z;
    const vy = m[1] * x + m[4] * y + m[7] * z + lift;
    const vz = m[2] * x + m[5] * y + m[8] * z - DISTANCE;
    return [
      ((vx / (tangent * (width / height)) / -vz) * 0.5 + 0.5) * width,
      (0.5 - (vy / tangent / -vz) * 0.5) * height,
    ];
  };
  const columnX = (index: number) => (index - (n - 1) / 2) * gap;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let clock = 0;
  const draw = () => {
    resize();
    if (!width) return;
    const still = reduced.matches;
    const grow = still ? 1 : ease(clock / 1.7);
    const f = still ? 1 : ease((clock - changedAt) / TRANSITION);
    matrix = rotation(
      0.24,
      still ? -0.12 : -0.12 + 0.09 * Math.sin(clock * 0.4) + pointer.x * 0.1,
      0
    );
    gl.uniform1f(un.t, clock);
    gl.uniform1f(un.grow, grow);
    gl.uniform1f(un.f, f);
    gl.uniform1f(un.sel, selected);
    gl.uniform1f(un.n, n);
    gl.uniform1f(un.gap, gap);
    gl.uniform1f(un.px, ratio);
    gl.uniform1f(un.asp, width / height);
    gl.uniform1f(un.tn, tangent);
    gl.uniform1f(un.dist, DISTANCE);
    gl.uniform1f(un.lift, lift);
    // Narrow columns pile their points up, so they need less light each.
    gl.uniform1f(un.dense, clamp((gap * height) / 26, 0.7, 1.2));
    gl.uniform1f(un.zoom, clamp(height / 300, 1, 1.45));
    gl.uniformMatrix3fv(un.rot, false, matrix);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, total);

    const label = options.label;
    if (label) {
      const value = ((from[selected] ?? 0) * (1 - f) + (to[selected] ?? 0) * f) * grow;
      const [x, y] = project(columnX(selected), (Math.max(value, 0.012) - 0.5) * HEIGHT, 0);
      const half = label.offsetWidth / 2 + 4;
      const left = clamp(x, half, width - half);
      label.style.transform = `translate(${left.toFixed(1)}px, ${(y - 12).toFixed(1)}px) translate(-50%, -100%)`;
      label.style.opacity = String(clamp((grow - 0.7) * 4));
    }
  };

  let frame = 0;
  let last = 0;
  let visible = true;
  let destroyed = false;
  const loop = (now: number) => {
    frame = 0;
    if (destroyed || !visible) return;
    clock += Math.min(last ? now - last : 16, 50) / 1000;
    last = now;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    draw();
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (destroyed) return;
    last = 0;
    if (reduced.matches) draw();
    else frame = requestAnimationFrame(loop);
  };

  const pick = (event: PointerEvent) => {
    const x = event.clientX - host.getBoundingClientRect().left;
    let best = 0;
    let distance = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(project(columnX(i), -HEIGHT / 4, 0)[0] - x);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    if (best !== selected) options.onPick(best);
  };
  let dragging = false;
  const onDown = (event: PointerEvent) => {
    dragging = true;
    pick(event);
  };
  const onMove = (event: PointerEvent) => {
    const box = host.getBoundingClientRect();
    pointer.tx = box.width ? ((event.clientX - box.left) / box.width) * 2 - 1 : 0;
    // A mouse previews on hover; a finger has to be down.
    if (dragging || event.pointerType === "mouse") pick(event);
  };
  const onUp = () => {
    dragging = false;
    pointer.tx = 0;
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    destroyed = true;
    cancelAnimationFrame(frame);
  };
  const observer = new IntersectionObserver((entries) => {
    const next = entries[entries.length - 1].isIntersecting;
    if (next === visible) return;
    visible = next;
    if (visible) start();
  });
  const sizeObserver = new ResizeObserver(() => {
    if (reduced.matches) draw();
  });
  observer.observe(host);
  sizeObserver.observe(host);
  canvas.addEventListener("webglcontextlost", onLost);
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onUp);
  host.addEventListener("pointerleave", onUp);
  reduced.addEventListener("change", start);
  start();

  return {
    setValues(values) {
      const f = ease((clock - changedAt) / TRANSITION);
      from = from.map((value, i) => value * (1 - f) + to[i] * f);
      to = scale(values);
      changedAt = clock;
      writeHeights();
      if (reduced.matches) draw();
    },
    setSelected(index) {
      selected = index;
      if (reduced.matches) draw();
    },
    destroy() {
      if (!destroyed) gl.getExtension("WEBGL_lose_context")?.loseContext();
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      sizeObserver.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onUp);
      reduced.removeEventListener("change", start);
      canvas.remove();
    },
  };
}
