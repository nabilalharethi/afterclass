// Software eye-level view for browsers without WebGL 2. A flat ground plane
// and vertical facade strips use the same path texture, outlines and heights.
import { paintFigures } from "./fixed.mjs";

function canopy(kind) {
  const c = document.createElement("canvas");
  c.width = 240;
  c.height = 300;
  const g = c.getContext("2d");
  let seed = kind + 347;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "#615547";
  g.fillRect(116, 116, 8, 184);
  for (let i = 0; i < 180; i++) {
    const angle = Math.PI * 2 * rand(),
      r = Math.sqrt(rand()) * 90;
    const x = 120 + Math.cos(angle) * r,
      y = 123 + Math.sin(angle) * r;
    const l = 27 + (230 - y - x * 0.35) * 0.09 + rand() * 12;
    g.fillStyle = "hsl(" + (78 + kind * 6) + ", 32%, " + l + "%)";
    g.beginPath();
    g.arc(x, y, 10 + rand() * 15, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export function perspective(blocks, trees, texture, [left, top, size]) {
  const edges = [];
  for (const [x, y, dm, k, pts, ends] of blocks) {
    if (Math.hypot(x - 6660, y - 7760) > 520) continue;
    let first = 0;
    for (const end of ends) {
      for (let i = first; i < end; i++) {
        const j = i === end - 1 ? first : i + 1;
        const a = pts[i * 2],
          b = pts[i * 2 + 1],
          u = pts[j * 2],
          v = pts[j * 2 + 1];
        const length = Math.hypot(u - a, v - b);
        if (!length) continue;
        const color =
          k === 5
            ? [83, 94, 98]
            : k === 6
              ? [179, 98, 72]
              : k === 7
                ? [226, 204, 174]
                : [221, 209, 187];
        edges.push({ a, b, u, v, length, height: dm / 10, kind: k, color });
      }
      first = end;
    }
  }
  const foliage = trees.filter(([x, y]) => Math.hypot(x - 6660, y - 7760) < 395);
  const crowns = Array.from({ length: 5 }, (_, k) => canopy(k));
  const n = texture.width,
    unit = n / size;
  const ground = texture.getContext("2d").getImageData(0, 0, n, n).data;
  const buffer = document.createElement("canvas"),
    g = buffer.getContext("2d");
  let pixels, depth;
  return (ctx, width, height, eye, people, routes, t) => {
    const ratio = Math.min(1, 1050 / width),
      w = Math.ceil(width * ratio),
      h = Math.ceil(height * ratio);
    if (w !== buffer.width || h !== buffer.height || !pixels) {
      buffer.width = w;
      buffer.height = h;
      pixels = g.createImageData(w, h);
      depth = new Float32Array(w);
    }
    const rgb = pixels.data;
    const si = Math.sin(eye.angle),
      co = Math.cos(eye.angle),
      cx = w / 2,
      cy = h / 2;
    const lens = (w * 32) / Math.min(67, Math.max(41, (w / h) * 36));
    const forward = (x, y) => (eye.x - x) * si + (eye.y - y) * co;
    const across = (x, y) => (x - eye.x) * co - (y - eye.y) * si;
    // Inverse perspective ground sampling. Each row has constant depth.
    for (let j = 0; j < h; j++) {
      const d = (1.62 * lens) / (j - cy),
        step = (d * unit) / lens;
      let u = (eye.x - left - d * si) * unit - cx * step * co,
        v = (eye.y - top - d * co) * unit + cx * step * si;
      const a = Math.max(0, 1 - j / cy);
      for (let i = 0, index = 4 * j * w; i < w; i++, index += 4, u += step * co, v -= step * si) {
        if (j <= cy || d > 220 || u < 0 || v < 0 || u >= n || v >= n) {
          rgb[index] = 219 - a * 110;
          rgb[index + 1] = 231 - a * 59;
          rgb[index + 2] = 239 - a * 16;
        } else {
          const q = 4 * (Math.floor(u) + Math.floor(v) * n);
          const seam = ground[q + 1] - ground[q] < 13 && (u % 2 < 0.035 || v % 2 < 0.035) && d < 16;
          const shade = (seam ? 0.85 : 0.98) + (0.02 * ((i * 13 + j * 3) % 7)) / 7;
          rgb[index] = ground[q] * shade;
          rgb[index + 1] = ground[q + 1] * shade;
          rgb[index + 2] = ground[q + 2] * shade;
        }
        rgb[index + 3] = 255;
      }
    }
    // Clip each wall to the near plane and interpolate inverse depth.
    const glassColor = [79, 109, 124];
    depth.fill(Infinity);
    for (const { a, b, u, v, length, height: high, kind, color } of edges) {
      const za = forward(a, b),
        zb = forward(u, v);
      if (Math.max(za, zb) < 0.45 || Math.min(za, zb) > 210) continue;
      const xa = across(a, b),
        xb = across(u, v);
      const lo = za < 0.45 ? (0.45 - za) / (zb - za) : 0,
        hi = zb < 0.45 ? (0.45 - za) / (zb - za) : 1;
      const z0 = za + lo * (zb - za),
        z1 = za + hi * (zb - za);
      const x0 = cx + (lens * (xa + lo * (xb - xa))) / z0,
        x1 = cx + (lens * (xa + hi * (xb - xa))) / z1;
      if (Math.abs(x0 - x1) < 0.01) continue;
      const start = Math.max(0, Math.ceil(Math.min(x0, x1))),
        stop = Math.min(w, Math.ceil(Math.max(x0, x1)));
      const light = 0.78 + 0.21 * Math.abs((u - a) / length);
      for (let i = start; i < stop; i++) {
        const f = (i - x0) / (x1 - x0),
          d = 1 / ((1 - f) / z0 + f / z1);
        if (d > depth[i]) continue;
        depth[i] = d;
        const x = length * d * (((1 - f) * lo) / z0 + (f * hi) / z1),
          sx = x % 2.85;
        const scale = lens / d,
          base = cy + 1.62 * scale;
        const haze = Math.min(0.76, d / 230);
        const first = Math.max(0, Math.floor(base - high * scale));
        for (let j = first; j < Math.min(h, base); j++) {
          const z = (base - j) / scale,
            sy = z % 3.25;
          const glass =
            kind === 5
              ? sx > 0.1 && sy > 0.09
              : high > 4 && sx > 0.53 && sx < 2.32 && sy > 0.75 && sy < 2.67;
          const pane = (sx > 1.38 && sx < 1.46) || (sy > 2.14 && sy < 2.21) ? 0.65 : 1;
          const tint = glass
            ? pane * (0.81 + (0.35 * sy) / 3.25 + 0.07 * Math.sin(Math.floor(x / 2.85) * 438))
            : z < 0.42 || high - z < 0.17
              ? 0.68
              : 1;
          const wall = glass ? glassColor : color;
          const index = 4 * (i + j * w),
            mix = tint * light * (1 - haze);
          rgb[index] = wall[0] * mix + 211 * haze;
          rgb[index + 1] = wall[1] * mix + 225 * haze;
          rgb[index + 2] = wall[2] * mix + 234 * haze;
        }
      }
    }
    g.putImageData(pixels, 0, 0);
    const visible = [];
    for (const [a, b, r, k] of foliage) {
      const d = forward(a, b);
      if (d < 2 || d > 150) continue;
      const x = cx + (across(a, b) * lens) / d;
      if (x < -100 || x > w + 100 || d > depth[Math.floor(x)]) continue;
      visible.push({ x, d, k, r });
    }
    for (const { x, d, k, r } of visible.sort((a, b) => b.d - a.d)) {
      const radius = (r * lens) / d,
        base = cy + (1.62 * lens) / d;
      g.drawImage(crowns[k], x - radius, base - 2.5 * radius, 2 * radius, 2.5 * radius);
    }
    ctx.drawImage(buffer, 0, 0, width, height);
    const cam = {
      si,
      co,
      st: 1,
      ct: 0,
      project: (x, y, z = 0) => {
        const s = lens / Math.max(0.5, forward(x, y));
        return [(width * (cx + across(x, y) * s)) / w, (height * (cy + (1.62 - z) * s)) / h];
      },
    };
    const hidden = (x, y, u) => forward(x, y) > depth[Math.floor((u * w) / width)];
    paintFigures(ctx, cam, () => 0, people, routes, t, width, height, { ...eye, hidden });
  };
}
