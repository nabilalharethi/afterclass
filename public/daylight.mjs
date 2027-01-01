import { depth, ceiling } from "./rooms.mjs";

// A light-space depth buffer shared by the GPU and CPU. Project onto the
// window wall along the daylight direction. At each texel, keep the largest
// room Y (the surface closest to the window). Only rebuild on scene changes.
export const resolution = 768;
export function windowDepth(vertices, slope, half, outside) {
  const N = resolution,
    sx = N / (2 * half),
    sz = N / ceiling;
  const field = new Float32Array(N * N);
  const x = (i) => (vertices[i] + (depth - vertices[i + 1]) * slope[0] + half) * sx;
  const z = (i) => (vertices[i + 2] + (depth - vertices[i + 1]) * slope[1]) * sz;
  for (let i = 0; i < vertices.length; i += 27) {
    if (vertices[i + 8] === outside) continue;
    const ax = x(i),
      az = z(i),
      bx = x(i + 9),
      bz = z(i + 9),
      cx = x(i + 18),
      cz = z(i + 18);
    const top = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)),
      bottom = Math.min(N, Math.ceil(Math.max(az, bz, cz) - 0.5));
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
      right = Math.min(N, Math.ceil(Math.max(ax, bx, cx) - 0.5));
    if (left >= right || top >= bottom) continue;
    const ux = bx - ax,
      uz = bz - az,
      vx = cx - ax,
      vz = cz - az,
      det = ux * vz - vx * uz;
    if (Math.abs(det) < 0.00001) continue;
    const a = vertices[i + 1],
      db = vertices[i + 10] - a,
      dc = vertices[i + 19] - a;
    const du = vz / det,
      dv = -uz / det;
    for (let row = top; row < bottom; row++) {
      const dz = row + 0.5 - az,
        dx = left + 0.5 - ax;
      let u = dx * du - (dz * vx) / det,
        v = dx * dv + (dz * ux) / det;
      for (let j = left + row * N, end = right + row * N; j < end; j++, u += du, v += dv) {
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) {
          const y = a + u * db + v * dc;
          if (y > field[j]) field[j] = y;
        }
      }
    }
  }
  return field;
}

export function illumination(vertices, m, room, light) {
  const night = light === "evening",
    warm = light === "warm";
  const slope = warm ? [0.4, 0.248] : [-0.31, 0.59];
  // Each layer has roughness, metallic fraction, emissive level and bump strength.
  const surfaces = new Float32Array(32 * 4);
  const define = (id, rough, metal = 0, emit = 0, bump = 0) => {
    if (Number.isInteger(id)) surfaces.set([rough, metal, emit, bump], id * 4);
  };
  for (let i = 0; i < m.maps.length; i++) define(i, 0.76);
  for (const id of [m.oak, m.used, m.empty]) define(id, 0.39, 0, 0, 0.065);
  define(m.metal, 0.32, 0.76);
  define(m.floor, 0.88, 0, 0, 0.08);
  define(m.felt, 0.94, 0, 0, 0.06);
  define(m.knit, 0.87, 0, 0, 0.065);
  define(m.hair, 0.62);
  for (const t of m.faces ?? []) define(t, 0.68, 0, 0, -1);
  define(m.sky, 1, 0, 1);
  define(m.display, 0.24, 0, 0.96);
  define(m.lamp, 1, 0, 1);
  return {
    surfaces,
    slope,
    half: room.half,
    mode: night ? 2 : warm ? 1 : 0,
    field: night ? null : windowDepth(vertices, slope, room.half, m.sky),
  };
}

// The low-power renderer uses a four-tap shadow and diffuse direct light.
// No sun can reach a point whose ray misses the glazed wall.
export function visibility(light, x, y, z) {
  if (!light.field) return 0;
  const N = resolution,
    { slope, half, field } = light;
  const u = (0.5 + (x + (depth - y) * slope[0]) / (half * 2)) * N - 0.5;
  const v = ((z + (depth - y) * slope[1]) / ceiling) * N - 0.5;
  if (u < 0 || u >= N - 1 || v < 0 || v >= N - 1) return 0;
  const a = u | 0,
    b = v | 0,
    index = a + b * N,
    fx = u - a,
    fy = v - b;
  const bias = y + 0.048;
  const lo = (field[index] < bias) * (1 - fx) + (field[index + 1] < bias) * fx;
  const hi = (field[index + N] < bias) * (1 - fx) + (field[index + N + 1] < bias) * fx;
  return lo * (1 - fy) + hi * fy;
}
