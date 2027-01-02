import { castShadows, illumination } from "./daylight.mjs";
import { student } from "./walkers.mjs";
import { depth as D, ceiling as H } from "./rooms.mjs";

// Weld only matching points of the same material for smooth character normals.
// Keep one local mesh per occupant until this room's textures are released.
const models = new WeakMap();
function figure(m, id, close) {
  const cacheKey = close ? -id : id;
  let group = models.get(m);
  if (!group) models.set(m, (group = new Map()));
  if (group.has(cacheKey)) return group.get(cacheKey);
  const buffer = [],
    ids = [],
    parts = [],
    lids = { first: -1, deltas: [] },
    points = new Map();
  student(
    (a, b, c, color, lit, u = 0, v = 0, tex = 0, part = 0, closed) => {
      if (closed) {
        if (lids.first === -1) lids.first = parts.length;
        lids.deltas.push(closed[0] - a, closed[1] - b, closed[2] - c);
      }
      parts.push(part);
      const key = [a, b, c].map((x) => Math.round(x * 100000)).join(",") + ":" + tex;
      if (!points.has(key)) points.set(key, [0, 0, 0]);
      ids.push(points.get(key));
      buffer.push(a, b, c, color, lit, u, v, tex);
    },
    { x: 0, y: 0, id, angle: Math.PI / 2, seated: true, close },
    () => 0,
    undefined,
    null,
    m,
  );
  const raw = new Float32Array(buffer);
  for (let i = 0; i < raw.length; i += 24) {
    const ux = raw[i + 8] - raw[i],
      uy = raw[i + 9] - raw[i + 1],
      uz = raw[i + 10] - raw[i + 2];
    const vx = raw[i + 16] - raw[i],
      vy = raw[i + 17] - raw[i + 1],
      vz = raw[i + 18] - raw[i + 2];
    const a = uy * vz - uz * vy,
      b = uz * vx - ux * vz,
      c = ux * vy - uy * vx;
    for (let j = i / 8; j < i / 8 + 3; j++) {
      ids[j][0] += a;
      ids[j][1] += b;
      ids[j][2] += c;
    }
  }
  for (const n of points.values()) {
    const s = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) n[k] /= s;
  }
  const normals = new Float32Array(ids.length * 3);
  for (let i = 0; i < ids.length; i++) normals.set(ids[i], i * 3);
  lids.deltas = new Float32Array(lids.deltas);
  group.set(cacheKey, { id, raw, normals, parts: new Uint8Array(parts), lids });
  return group.get(cacheKey);
}

// Local metres. +Y looks out through the windows and Z is up.
// A scene changes only when a desk, room or light changes.
export function roomScene(room, m, light, selected = -1) {
  const half = room.half,
    W = 2 * half,
    night = light === "evening",
    warm = light === "warm";
  const tint = night ? [1, 0.865, 0.725] : warm ? [1.02, 0.985, 0.944] : [0.97, 0.985, 1.015];
  const white = 0xffffff,
    metal = 0x465059,
    oak = 0xfef5e7;
  let data = new Float32Array(9 * 8192),
    cursor = 0;
  const actors = [];
  function vertex(x, y, z, color, b, u = 0, v = 0, tex = 0, glow = false) {
    const value = glow
      ? b
      : b *
        (night ? 0.92 + 0.11 * Math.cos((y - 3.18) * 1.83) : 0.93 + (0.15 * y) / D + 0.025 * z) *
        (z > 3.38 ? 0.87 : 1);
    if (cursor + 9 > data.length) {
      const large = new Float32Array(data.length * 2);
      large.set(data);
      data = large;
    }
    data[cursor++] = x;
    data[cursor++] = y;
    data[cursor++] = z;
    for (let k = 0; k < 3; k++) {
      const channel = (color >> (16 - k * 8)) & 255;
      data[cursor++] = (channel / 255) * value * (glow ? 1 : tint[k]);
    }
    data[cursor++] = u;
    data[cursor++] = v;
    data[cursor++] = tex;
  }
  function panel(a, b, c, d, col, tex = 0, brightness = 1, rx = 1, ry = 1, glow = false) {
    for (const [p, u, v] of [
      [a, 0, 0],
      [b, rx, 0],
      [c, rx, ry],
      [a, 0, 0],
      [c, rx, ry],
      [d, 0, ry],
    ])
      vertex(...p, col, brightness, u, v, tex, glow);
  }
  function face(x, y, z, w, h, col, tex = 0, lit = 1, glow = false) {
    panel([x, y, z + h], [x + w, y, z + h], [x + w, y, z], [x, y, z], col, tex, lit, 1, 1, glow);
  }
  function side(x, y, z, w, h, col, tex = 0, lit = 1) {
    panel([x, y, z + h], [x, y + w, z + h], [x, y + w, z], [x, y, z], col, tex, lit);
  }
  function flat(x, y, z, w, d, col, tex = 0, lit = 1, rx = 1, ry = 1, glow = false) {
    panel([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], col, tex, lit, rx, ry, glow);
  }
  function box(x, y, z, w, d, h, col, tex = 0, lit = 1) {
    if (!tex && (col === metal || col === 0x535a5c || col === 0x808689 || col === 0x59666a))
      tex = m.metal;
    flat(x, y, z + h, w, d, col, tex, lit * 1.08);
    flat(x, y, z, w, d, col, tex, lit * 0.63);
    face(x, y, z, w, h, col, tex, lit * 0.81);
    face(x + w, y + d, z, -w, h, col, tex, lit * 0.96);
    side(x, y, z, d, h, col, tex, lit * 0.91);
    side(x + w, y + d, z, -d, h, col, tex, lit * 0.84);
  }
  function cylinder(x, y, z, r, h, col, top = r, steps = 12) {
    for (let i = 0; i < steps; i++) {
      const t = (i * Math.PI * 2) / steps,
        u = ((i + 1) * Math.PI * 2) / steps;
      const p = (n, r, b) => [x + Math.cos(n) * r, y + Math.sin(n) * r, b];
      const a = p(t, top, z + h),
        b = p(u, top, z + h);
      panel(a, b, p(u, r, z), p(t, r, z), col, 0, 0.92 + Math.sin(t) * 0.12);
      for (const q of [[x, y, z + h], a, b]) vertex(...q, col, 1.08);
    }
  }
  // Architecture, glazed wall and leaf-lined view beyond the glass.
  flat(-half, 0, 0, W, D, white, m.floor);
  flat(-half, 0, H, W, D, white, m.ceiling, 0.98, W / 1.2, D / 1.2);
  side(-half, 0, 0, D, H, white, m.wall);
  side(half, D, 0, -D, H, white, m.wall);
  face(half, 0, 0, -W, H, white, m.wall);
  face(-half, D, 0, W, 0.52, white, m.wall);
  face(-half, D, 3.04, W, H - 3.04, white, m.wall);
  face(-half - 20, D + 8, -7, W + 40, 19, white, m.sky, night ? 0.99 : 1.14, true);
  // Side returns keep oblique views through the glass enclosed.
  side(-half - 20, D, -7, 8, 19, white, m.sky);
  side(half + 20, D + 8, -7, -8, 19, white, m.sky);
  for (const z of [-7, 12]) flat(-half - 20, D, z, W + 40, 8, 0xc0cbd2);
  for (const x of [-half, half - 0.16]) box(x, D - 0.1, 0.5, 0.16, 0.12, 2.61, 0xe8e5de);
  for (let i = 0; i <= 6; i++) {
    const x = -half + 0.16 + (i * (W - 0.32)) / 6;
    box(x - 0.058, D - 0.155, 0.49, 0.116, 0.17, 2.6, 0x59666a);
    box(x - 0.035, D - 0.177, 0.49, 0.07, 0.04, 2.6, 0xd4d8d1);
    // Upper transom and the leading edge of each blind.
    if (i === 6) break;
    const drop = [0.16, 0.41, 0.69, 0.27, 0.15, 0.65][(i + room.index) % 6];
    box(x, D - 0.21, 3.06 - drop, (W - 0.32) / 6, 0.027, drop, 0xd0cec1, m.felt, 1.22);
    box(x, D - 0.228, 3.04 - drop, (W - 0.32) / 6, 0.04, 0.021, metal);
  }
  for (const z of [0.49, 2.3, 3.02]) box(-half, D - 0.132, z, W, 0.126, 0.069, metal);
  box(-half, D - 0.33, 0.45, W, 0.36, 0.065, oak, m.oak);
  for (let i = 0; i < 3; i++) {
    box(-half + 0.28 + (i * W) / 3, D - 0.2, 0.082, W / 3 - 0.54, 0.16, 0.31, 0xc9cbc5);
    for (let j = 0; j < 20; j++)
      box(
        -half + 0.31 + (i * W) / 3 + (j * (W / 3 - 0.61)) / 20,
        D - 0.214,
        0.114,
        0.028,
        0.02,
        0.254,
        0xe1e3e1,
      );
  }
  for (const s of [-1, 1]) {
    box(s < 0 ? -half : half - 0.04, 0, 0, 0.04, D, 0.12, 0x827565);
    box(s < 0 ? -half : half - 0.08, 0, H - 0.075, 0.08, D, 0.075, 0xb5b0a7);
  }
  // The study collection and timber dividers on the left wall.
  for (let i = 0; i < 5; i++) {
    const y = 0.53 + i * 1.53;
    box(-half, y, 0, 0.375, 1.5, 2.35, oak, m.oak);
    if (i === 1 || i === 3) side(-half + 0.008, y + 0.2, 2.56, 1.17, 0.515, white, m.sign, 0.97);
    for (const z of [0.13, 1.216]) {
      const reverse = (i % 2 === 0) !== z > 1;
      side(
        -half + 0.384,
        y + 0.046 + (reverse ? 1.41 : 0),
        z,
        reverse ? -1.41 : 1.41,
        1.063,
        white,
        m.books,
        1.13,
      );
      for (let j = 0; j < 4; j++)
        box(-half + 0.376, y, z + j * 0.266, 0.067, 1.5, 0.025, oak, m.oak);
    }
    box(-half + 0.37, y, 0.05, 0.077, 0.046, 2.32, oak, m.oak);
    box(-half, y, 2.35, 0.45, 1.5, 0.041, oak, m.oak);
  }
  // Acoustic oak slats, wayfinding and a framed landscape.
  box(half - 0.054, 0.24, 0.14, 0.05, 5.95, 3.295, 0x6f5842);
  for (let i = 0; i < 80; i++)
    box(half - 0.093, 0.24 + i * 0.074, 0.14, 0.053, 0.056, 3.294, oak, m.oak, 1 + (i % 5) * 0.021);
  box(half - 0.128, 1.13, 1.26, 0.04, 2.21, 0.94, metal);
  side(half - 0.13, 3.32, 1.28, -2.16, 0.9, white, m.sign, 1.16);
  box(half - 0.124, 4.24, 0.975, 0.041, 1.23, 1.64, metal);
  side(half - 0.129, 5.42, 1.032, -1.13, 1.53, white, m.art);
  box(half - 0.08, 6.37, 1, 0.08, 1.69, 1.42, 0x6d8984, m.felt);
  box(-0.743, 0.003, 0, 1.486, 0.065, 2.49, metal);
  box(-0.674, 0.07, 0, 1.348, 0.021, 2.403, oak, m.oak);
  face(0.52, 0.095, 1.18, -1.05, 1.05, 0x839fa9);
  box(0.47, 0.092, 1, 0.138, 0.068, 0.035, metal);
  face(-0.952, 0.005, 1.36, -1.45, 0.64, white, m.sign, 1.07);
  // Suspended linear luminaires, cable drops and dark ceiling rails.
  for (const y of [2.91, 6.39]) {
    box(-half, y, H - 0.04, W, 0.062, 0.04, metal);
    for (const s of [-1, 1]) {
      const x = s * half * 0.48,
        w = half * 0.69;
      for (const dx of [-0.42, 0.42]) box(x + dx * w, y, 2.65, 0.012, 0.014, H - 2.65, metal);
      box(x - w / 2, y - 0.055, 2.59, w, 0.135, 0.091, 0x434d52);
      flat(x - w / 2 + 0.03, y - 0.049, 2.588, w - 0.06, 0.124, 0xfff0cf, m.lamp, 1, 1, 1, true);
      face(x - w / 2 + 0.03, y - 0.056, 2.59, w - 0.06, 0.027, 0xfff6df, m.lamp, 1, true);
    }
  }
  function plant(x, y) {
    cylinder(x, y, 0, 0.218, 0.44, 0xc39c7c, 0.31);
    cylinder(x, y, 0.442, 0.29, 0.02, 0x453526);
    for (let i = 1; i <= 53; i++) {
      const a = i * 2.399,
        dx = Math.sin(a),
        dy = Math.cos(a),
        r = 0.21 + (0.358 * (i % 13)) / 13,
        z = 0.79 + (i % 11) * 0.097;
      const mid = [x + r * dx * 0.55, y + r * dy * 0.55, z];
      const end = [x + dx * r, y + dy * r, z - 0.28 + (i % 6) * 0.112];
      const p = [x, y, 0.45],
        l = [mid[0] + dy * 0.093, mid[1] - dx * 0.093, z - 0.045],
        u = [mid[0] - dy * 0.093, mid[1] + dx * 0.093, z - 0.045];
      panel(p, l, end, mid, 0x496a3f, 0, 1 + (i % 5) * 0.07);
      panel(p, u, end, mid, 0x71884c, 0, 0.88 + (i % 6) * 0.055);
    }
  }
  for (const s of [-1, 1]) plant(s * (half - 0.78), D - 0.83);
  // Slightly curved upholstered chair backs with piping at both edges.
  function backrest(x, y, col) {
    const edge = (u, z, r = 0) => [x + u * 0.242, y - 0.26 + u * u * 0.057 + r, z - 0.027 * u ** 4];
    for (let i = 0; i < 8; i++) {
      const a = i / 4 - 1,
        b = a + 0.25;
      panel(
        edge(a, 0.93),
        edge(b, 0.93),
        edge(b, 0.664),
        edge(a, 0.664),
        col,
        m.felt,
        0.83 + 0.14 * a * a,
      );
      panel(
        edge(a, 0.93, 0.05),
        edge(b, 0.93, 0.05),
        edge(b, 0.664, 0.05),
        edge(a, 0.664, 0.05),
        col,
        m.felt,
        0.98,
      );
      for (const h of [0.664, 0.93])
        panel(
          edge(a, h),
          edge(b, h),
          edge(b, h, 0.05),
          edge(a, h, 0.05),
          col,
          0,
          h === 0.93 ? 1.26 : 0.61,
        );
    }
    for (const a of [-1, 1])
      panel(edge(a, 0.93), edge(a, 0.93, 0.05), edge(a, 0.664, 0.05), edge(a, 0.664), col, 0, 0.81);
  }
  for (const [i, { x, y, state, id }] of room.desks.entries()) {
    const occupied = state === "new" || state === "prior";
    const highlighted = i === selected || room.suggested?.includes(i);
    const color = highlighted
      ? 0xd89a2e
      : state === "open"
        ? 0x21856f
        : state === "new"
          ? 0x366396
          : 0x626e76;
    for (const dx of [-0.614, 0.614])
      for (const dy of [-0.3, 0.3])
        box(x + dx - 0.021, y + dy - 0.021, 0, 0.042, 0.042, 0.727, 0x535a5c);
    box(x - 0.66, y + 0.169, 0.46, 1.32, 0.04, 0.255, 0x838985, m.felt);
    box(x - 0.673, y - 0.39, 0.708, 1.346, 0.78, 0.051, oak, m.oak);
    flat(
      x - 0.673,
      y - 0.39,
      0.7595,
      1.346,
      0.78,
      white,
      occupied ? m.used : m.empty,
      night ? 1.27 : 1.04,
    );
    box(
      x - 0.634,
      y + 0.318,
      0.76,
      1.268,
      0.038,
      room.kind === "Silent" ? 0.365 : 0.194,
      0x829694,
      m.felt,
    );
    // Cantilever chair with a textile back and powder-coated legs.
    const cy = y - 0.733;
    for (const side of [-0.198, 0.198]) {
      box(x + side - 0.016, cy - 0.207, 0.014, 0.032, 0.42, 0.028, metal);
      box(x + side - 0.016, cy + 0.154, 0.02, 0.032, 0.034, 0.422, metal);
      box(x + side - 0.016, cy - 0.21, 0.425, 0.032, 0.032, 0.391, metal);
    }
    box(x - 0.232, cy - 0.228, 0.414, 0.464, 0.456, 0.063, color, m.felt);
    backrest(x, cy, color);
    if (occupied) {
      const model = figure(m, id ?? i + 224, i === selected);
      const { raw } = model;
      actors.push({ ...model, x, y: cy, start: cursor });
      for (let j = 0; j < raw.length; j += 8) {
        const tex = raw[j + 7],
          z = raw[j + 2];
        const shade =
          tex === m.knit || tex === m.rib
            ? 1.1
            : tex === m.hair
              ? 1.03
              : tex === m.skin
                ? 0.99
                : 0.92;
        vertex(
          x + raw[j],
          cy + raw[j + 1],
          z,
          raw[j + 3],
          raw[j + 4] * shade * (0.77 + 0.23 * Math.min(1, z)),
          raw[j + 5],
          raw[j + 6],
          tex,
        );
      }
      box(x - 0.189, y - 0.337, 0.761, 0.378, 0.251, 0.014, 0x808689);
      box(x - 0.16, y - 0.279, 0.776, 0.32, 0.153, 0.001, 0x41494b);
      // Raised keycaps and a long space bar on the front row.
      for (let row = 0; row < 6; row++) {
        for (let key = 0; key < 14; key++) {
          const space = row === 0 && key === 4;
          if (row === 0 && key > 4 && key < 10) continue;
          const left = x - 0.155 + key * 0.022 + (row % 2) * 0.003;
          const top = y - 0.275 + row * 0.0248;
          const width = space ? 0.129 : 0.019;
          flat(left, top, 0.78, width, 0.021, 0x20272d);
          face(left, top, 0.777, width, 0.003, 0x10161b);
          if (!space) flat(left + 0.004, top + 0.011, 0.7802, 0.004, 0.002, 0xb8c3c6);
        }
      }
      box(x - 0.047, y - 0.334, 0.776, 0.094, 0.051, 0.001, 0x939d9e);
      box(x - 0.189, y - 0.083, 0.773, 0.378, 0.019, 0.248, 0x2d3539);
      // Two seams and a hinge along the aluminium display casing.
      box(x - 0.15, y - 0.067, 0.764, 0.3, 0.009, 0.021, metal);
      box(x - 0.182, y - 0.064, 0.786, 0.364, 0.002, 0.226, 0x616d70, m.metal);
      box(x - 0.045, y - 0.061, 0.782, 0.09, 0.003, 0.003, 0xa9b3b1);
      face(x - 0.174, y - 0.084, 0.788, 0.348, 0.218, white, m.display, 1, true);
      if (i % 3 === 2) {
        cylinder(x + 0.42, y + 0.08, 0.761, 0.039, 0.192, 0x446577);
        cylinder(x + 0.42, y + 0.08, 0.953, 0.039, 0.037, metal, 0.024);
        cylinder(x + 0.42, y + 0.08, 0.99, 0.025, 0.039, 0xbfbeb8);
      } else {
        cylinder(x + 0.37, y - 0.035, 0.76, 0.045, 0.127, 0xece9df, 0.059);
        cylinder(x + 0.37, y - 0.035, 0.885, 0.06, 0.006, 0xf3ead5);
        cylinder(x + 0.37, y - 0.035, 0.891, 0.052, 0.001, 0x543a2b);
        cylinder(x + 0.37, y - 0.035, 0.787, 0.051, 0.067, 0xb4865b, 0.058);
      }
      if (i % 2 === 0) {
        box(x - 0.52, y - 0.215, 0.76, 0.219, 0.315, 0.026, 0x956351);
        box(x - 0.515, y - 0.211, 0.787, 0.211, 0.309, 0.002, 0xf0ebe3);
      }
    }
    if (occupied && i % 3 === 1) {
      box(x - 0.492, y - 0.241, 0.761, 0.092, 0.183, 0.009, metal);
      flat(x - 0.486, y - 0.235, 0.771, 0.08, 0.17, 0x19303f, m.metal);
    }
    if (highlighted) {
      box(x - 0.093, cy - 0.269, 0.74, 0.186, 0.018, 0.052, 0xffda73);
      for (const dx of [-0.673, 0.668]) box(x + dx, y - 0.39, 0.755, 0.005, 0.78, 0.008, 0xf2bc59);
    }
  }
  const vertices = data.subarray(0, cursor),
    normals = new Float32Array(cursor / 3);
  for (const actor of actors) normals.set(actor.normals, actor.start / 3);
  const scene = {
    vertices,
    normals,
    actors,
    maps: m.maps,
    light: illumination(vertices, m, room, light, actors),
  };
  castShadows(scene);
  return scene;
}
