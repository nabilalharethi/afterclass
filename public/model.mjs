import {
  sceneVS,
  sceneFS,
  sunVS,
  sunFS,
  skyVS,
  skyFS,
  backdropFS,
  castVS,
  castFS,
} from "./lighting.mjs";
import { walkingGroup, student } from "./walkers.mjs";
import { library } from "./architecture.mjs";
// North-up SWEREF coordinates in metres, with positive y towards the south.
// Geometry is kept in local tiles so camera motion never rebuilds the city.
export function elevation(grid) {
  return (x, y) => {
    const u = Math.max(0, Math.min(52.99, (x - 5580) / 40)),
      v = Math.max(0, Math.min(52.99, (y - 6740) / 40));
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      n = j * 54 + i;
    return (
      ((1 - b) * ((1 - a) * grid[n] + a * grid[n + 1]) +
        b * ((1 - a) * grid[n + 54] + a * grid[n + 55])) /
        10 -
      160
    );
  };
}
export function camera(w, h, c, height, flat = false) {
  const scale = w / c.span,
    co = Math.cos(c.angle),
    si = Math.sin(c.angle),
    ct = Math.cos(c.tilt),
    st = Math.sin(c.tilt);
  const z0 = c.eyeZ ?? height(c.x, c.y) + (c.square ? 5.9 : 0),
    dist = c.square ? 32 : (c.span * 2.35) / Math.max(0.4, Math.min(1, w / h));
  const k = flat ? 0 : 1 / dist;
  function project(x, y, z = height(x, y)) {
    const u = co * (x - c.x) - si * (y - c.y),
      v = si * (x - c.x) + co * (y - c.y),
      dz = z - z0;
    const denom = 1 - k * (v * st + dz * ct);
    if (denom <= 0.03) return [Infinity, Infinity];
    const f = scale / denom;
    return [w / 2 + u * f, h / 2 + (v * ct - dz * st) * f];
  }
  function ground(px, py) {
    const X = (px - w / 2) / scale,
      Y = (py - h / 2) / scale;
    let dz = 0,
      x,
      y;
    for (let i = 0; i < 5; i++) {
      const v = (Y * (1 - k * ct * dz) + dz * st) / (ct + Y * k * st),
        u = X * (1 - k * (v * st + dz * ct));
      x = c.x + co * u + si * v;
      y = c.y - si * u + co * v;
      dz = flat ? 0 : height(x, y) - z0;
    }
    return [x, y];
  }
  return { project, ground, co, si, ct, st, k, z0, scale };
}
function geometry() {
  let array = new Float32Array(9 * 8192),
    i = 0;
  function vertex(x, y, z, col, lit, u = 0, v = 0, kind = 1) {
    if (i + 9 > array.length) {
      const a = new Float32Array(array.length * 2);
      a.set(array);
      array = a;
    }
    array[i++] = x;
    array[i++] = y;
    array[i++] = z;
    array[i++] = ((col >> 16) * lit) / 255;
    array[i++] = (((col >> 8) & 255) * lit) / 255;
    array[i++] = ((col & 255) * lit) / 255;
    array[i++] = u;
    array[i++] = v;
    array[i++] = kind;
  }
  return {
    vertex,
    get: () => array.subarray(0, i),
    clear: () => {
      i = 0;
    },
  };
}
export function tile(blocks, z) {
  const { vertex: v, get } = geometry();
  function top(p, t, rgb, lit = 1) {
    for (const [x, y] of p) v(x, y, t, rgb, lit);
  }
  function wall(x, y, u, w, b, t, color, windows = true, material = 2) {
    const len = Math.hypot(u - x, w - y) || 1;
    const lum = 1;
    const kind = windows ? material : 1,
      wide = Math.max(1, Math.round(len / (material === 7 ? 2.45 : 3.3))),
      hi = Math.max(1, Math.round((t - b) / 3.85));
    v(x, y, t, color, lum, 0, 0, kind);
    v(u, w, t, color, lum, wide, 0, kind);
    v(u, w, b, color, lum * 0.7, wide, hi, kind);
    v(x, y, t, color, lum, 0, 0, kind);
    v(x, y, b, color, lum * 0.7, 0, hi, kind);
    v(u, w, b, color, lum * 0.7, wide, hi, kind);
  }
  function turbine(x, y, r, z) {
    for (let i = 0; i < 10; i++) {
      const at = (k) => [x + r * Math.cos((k * Math.PI) / 5), y + r * Math.sin((k * Math.PI) / 5)];
      top([[x, y], at(i), at(i + 1)], z + 0.04, 0x565e61);
    }
  }
  function turret(x, y, r, b, shoulder, summit, wallColor, roof, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n,
        a1 = ((i + 1) * Math.PI * 2) / n;
      const x1 = x + r * Math.cos(a),
        y1 = y + r * Math.sin(a),
        x2 = x + r * Math.cos(a1),
        y2 = y + r * Math.sin(a1);
      wall(x1, y1, x2, y2, b, shoulder, wallColor, false);
      const l = 0.84 - 0.3 * Math.cos(a + 0.6);
      top(
        [
          [x1, y1],
          [x2, y2],
        ],
        shoulder,
        roof,
        l,
      );
      v(x, y, summit, roof, l);
    }
  }
  function ridge(A, B, C, D, h, peak, col) {
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const p = mid(A, B),
      q = mid(C, D);
    for (const [s, t, m, n, r] of [
      [A, D, p, q, 0.84],
      [C, B, q, p, 1.08],
    ]) {
      top([s, t], h, col, r);
      top([m], peak, col, r);
      top([m, n], peak, col, r);
      top([t], h, col, r);
    }
    top([A, B], h, col);
    top([p], peak, col);
    top([C, D], h, col);
    top([q], peak, col);
  }
  for (const [x, y, dm, s, pts, ends, tris] of blocks) {
    const seed = Math.abs(Math.sin(x * 9.39 + y * 7.33) * 1728) % 1;
    const h = dm / 10,
      base = z(x, y),
      t = base + (s === 5 ? 10 : h);
    const r =
      s === 5
        ? 0x697578
        : s === 6
          ? 0x747775
          : s === 7
            ? 0xa7a6a1
            : s === 2
              ? 0x47535d
              : h > 9
                ? [0x878a88, 0x646e73, 0x9b9790, 0x985e48, 0xb9b5ac][Math.floor(seed * 5)]
                : [0x9c5037, 0xb86343, 0x724b41, 0x4d565a, 0x747573, 0xc17b59][
                    Math.floor(seed * 6)
                  ];
    const color =
      s === 5
        ? 0x494447
        : s === 6
          ? 0xae5945
          : s === 7
            ? 0xe0c6a6
            : s === 2
              ? 0xead8ae
              : [0xf5ebd7, 0xe4c191, 0xeeeeeb, 0xd78e6a, 0xf2e5cc, 0xe9d2b7][
                  Math.floor(seed * 29) % 6
                ];
    let start = 0;
    for (const end of ends) {
      for (let i = start; i < end; i++) {
        const j = i === end - 1 ? start : i + 1;
        wall(
          pts[2 * i],
          pts[2 * i + 1],
          pts[2 * j],
          pts[2 * j + 1],
          base - 3,
          t,
          color,
          h > 4 &&
            s !== 1 &&
            s !== 5 &&
            (s < 6 || Math.hypot(pts[2 * i] - pts[2 * j], pts[2 * i + 1] - pts[2 * j + 1]) > 3),
          s === 6 ? 7 : 2,
        );
      }
      if (s >= 6) {
        for (let i = start; i < end; i++) {
          const j = i === end - 1 ? start : i + 1;
          const strip = (a, b, c) =>
            wall(pts[i * 2], pts[2 * i + 1], pts[j * 2], pts[2 * j + 1], a, b, c, false);
          strip(t, t + 0.32, 0xd5d5cd);
        }
      }
      start = end;
    }
    for (const k of tris) v(pts[k * 2], pts[2 * k + 1], t, r, 1, 0, 0, 6);
    if (pts.length === 8 && h < 10 && h > 4 && seed < 0.92) {
      let a = Array.from({ length: 4 }, (_, i) => pts.slice(i * 2, i * 2 + 2));
      const side = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (side(a[0], a[1]) > side(a[1], a[2])) a.push(a.shift());
      if (side(a[0], a[1]) < 21) ridge(...a, t, t + Math.min(3.2, side(a[0], a[1]) * 0.28), r);
    }
    if (s === 5) library(v, base, z);
    // Keep service housings on broad roof triangles, clear of courtyards.
    if (s >= 6) {
      for (let i = 0; i < tris.length; i += 3) {
        const [a, b, c] = tris.slice(i, i + 3).map((k) => [pts[2 * k], pts[2 * k + 1]]);
        const perimeter = [a, b, c, a].slice(0, 3).reduce((sum, p, j) => {
          const q = [b, c, a][j];
          return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
        }, 0);
        const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
        if (area2 < 4.5 * perimeter) continue;
        const u = (a[0] + b[0] + c[0]) / 3,
          w = (a[1] + b[1] + c[1]) / 3;
        const corners = [
          [u - 2.2, w - 1.3],
          [u + 2.2, w - 1.3],
          [u + 2.2, w + 1.3],
          [u - 2.2, w + 1.3],
        ];
        for (let j = 0; j < 4; j++)
          wall(...corners[j], ...corners[(j + 1) % 4], t, t + 1.25, 0x89908d, false);
        const [p, q, m, n] = corners;
        top([p, q, m, p, m, n], t + 1.25, 0xcacbc6);
        for (const dx of [-1, 1]) turbine(u + dx, w, 0.72, t + 1.25);
      }
    }
    if (s === 2) {
      turret(6886, 7493, 5, t - 5, t + 7, t + 16, color, r);
      turret(6898, 7510, 4, t - 5, t + 4, t + 11, color, r);
      turret(6888, 7509, 5.5, t - 4, t + 10, t + 24, color, r, 4);
    }
  }
  return get();
}
function program(gl, vs, fs) {
  const pg = gl.createProgram();
  function attach(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(pg, s);
  }
  attach(gl.VERTEX_SHADER, vs);
  attach(gl.FRAGMENT_SHADER, fs);
  gl.linkProgram(pg);
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const uniform = (name) => gl.getUniformLocation(pg, name);
  uniform.use = () => gl.useProgram(pg);
  return uniform;
}
// Use the very same diagonal and cell origin as the ground draw call.
// The survey samples are bilinear but the rendered cells are triangles.
export function terrainPlane(x, y, z) {
  const u = 5600 + 40 * Math.floor((x - 5600) / 40),
    v = 6760 + 40 * Math.floor((y - 6760) / 40);
  const a = z(u, v),
    d = z(u + 40, v + 40);
  const dx = x - u,
    dy = y - v;
  const h = dx > dy ? z(u + 40, v) : z(u, v + 40);
  const sx = (dx > dy ? h - a : d - h) / 40,
    sy = (dx > dy ? d - h : h - a) / 40;
  return { x, y, z: a + dx * sx + dy * sy, sx, sy };
}
export function renderer(canvas, blocks, z, trees) {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const shadowLoc = program(gl, sunVS, sunFS);
  const skyLoc = program(gl, skyVS, skyFS);
  const backdrop = program(gl, skyVS, backdropFS);
  gl.uniform1i(backdrop("background"), 4);
  gl.uniform1i(backdrop("depth"), 5);
  const cast = program(gl, castVS, castFS);
  gl.uniform1i(cast("background"), 4);
  const anchor = cast("anchor"),
    gradient = cast("slope");
  const loc = program(gl, sceneVS, sceneFS);
  gl.clearColor(0.92, 0.93, 0.91, 1);
  gl.enable(gl.DEPTH_TEST);
  const buffers = new Map();
  function upload(array) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
    return { buf, n: array.length / 9 };
  }
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  function paint({ buf, n }, mode = gl.TRIANGLES) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, 12 * i);
    gl.drawArrays(mode, 0, n);
  }
  const mesh = geometry();
  function ground(x, y) {
    const lum = 1 + (z(x + 38, y) - z(x - 38, y) + z(x, y + 38) - z(x, y - 38)) * 0.008;
    mesh.vertex(x, y, z(x, y), 0xffffff, lum, x, y, 0);
  }
  for (let x = 5600; x < 7680; x += 40)
    for (let y = 6760; y < 8840; y += 40) {
      ground(x, y);
      ground(x + 40, y);
      ground(x + 40, y + 40);
      ground(x, y);
      ground(x + 40, y + 40);
      ground(x, y + 40);
    }
  const soil = upload(mesh.get());
  const foliage = geometry();
  const trunks = geometry();
  for (const [x, y, r, k] of trees) {
    const col = [0x557638, 0x779143, 0x63803a, 0x386340, 0x879e4a][k];
    const b = z(x, y);
    const near = Math.hypot(x - 6660, y - 7760) < 360;
    foliage.vertex(x, y, b + r * 1.43, col, 0.93, r * 1.94, r * 3, 3);
    if (!near) continue;
    for (let i = 0; i < 6; i++) {
      const a = i * 1.0472 + x;
      foliage.vertex(
        x + 0.53 * r * Math.cos(a),
        y + 0.53 * r * Math.sin(a),
        b + r * (1.22 + 0.29 * Math.sin(5.3 * a)),
        col,
        0.95 + 0.11 * Math.cos(a),
        r * 1.04,
        r * 2,
        3,
      );
    }
    foliage.vertex(x, y, b + r * 2, col, 1.08, r * 1.24, r * 2, 3);
    for (const [dx, dy] of [
      [0.14, 0],
      [0, 0.14],
    ]) {
      for (const [s, h] of [
        [-1, -0.35],
        [1, -0.35],
        [0.6, 1.4],
        [-1, -0.35],
        [0.6, 1.4],
        [-0.6, 1.4],
      ])
        trunks.vertex(x + s * dx, y + s * dy, b + h * r, 0x574b3a, 1);
    }
  }
  const leaves = upload(foliage.get()),
    wood = upload(trunks.get());
  const tileSet = new Map();
  for (const b of blocks) {
    const x = Math.floor(b[0] / 400) * 400 + 200,
      y = Math.floor(b[1] / 400) * 400 + 200,
      k = x + 20000 * y;
    if (!tileSet.has(k)) tileSet.set(k, { x, y, items: [] });
    tileSet.get(k).items.push(b);
  }
  const textures = [gl.createTexture(), gl.createTexture()];
  function texture(index, canvas) {
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, textures[index]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(loc(index ? "detail" : "basemap"), index);
  }
  // The light projection is fixed in world coordinates. Cache its depth
  // between camera movements and timeline changes. No shadow pass in 2D.
  const resolution = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const depth = gl.createTexture(),
    target = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, resolution, resolution);
  for (const [p, v] of [
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, p, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error("No depth target");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.uniform1i(loc("shade"), 2);
  // A small, repeatable grain texture filters naturally at map scale.
  const grain = new Uint8Array(256 * 256);
  let seed = 2178;
  for (let i = 0; i < grain.length; i++) grain[i] = (seed = (seed * 16807) % 2147483647) % 256;
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, grain);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(loc("noiseMap"), 3);
  skyLoc.use();
  gl.uniform1i(skyLoc("noiseMap"), 3);
  loc.use();
  let shadowKey;
  function paintTile(id, t) {
    if (!buffers.has(id)) buffers.set(id, upload(tile(t.items, z)));
    paint(buffers.get(id));
  }
  function shadow(c, light) {
    const size = c.square ? 140 : c.span < 210 ? 440 : c.span < 690 ? 1060 : 2150;
    const snap = size / 8;
    const position = [Math.round(c.x / snap) * snap, Math.round(c.y / snap) * snap, size];
    const key = [...position, ...light].join(",");
    if (key !== shadowKey && light[2] !== 2) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, resolution, resolution);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      shadowLoc.use();
      gl.uniform3fv(shadowLoc("shadowArea"), position);
      gl.uniform2f(shadowLoc("sun"), light[0], light[1]);
      gl.uniform1f(shadowLoc("pixels"), resolution / size);
      for (const [id, t] of tileSet)
        if (Math.max(Math.abs(t.x - position[0]), Math.abs(t.y - position[1])) < size * 0.5 + 340)
          paintTile(id, t);
      paint(wood);
      paint(leaves, gl.POINTS);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      shadowKey = key;
    }
    return position;
  }
  // Allocate the plaza buffer only on entry, and release it on exit.
  let buffer, lastFrame;
  const crowd = gl.createBuffer(),
    figures = geometry();
  function plazaBuffer(enabled) {
    const w = canvas.width,
      h = canvas.height;
    if (buffer && (!enabled || w !== buffer.w || h !== buffer.h)) {
      gl.deleteTexture(buffer.color);
      gl.deleteTexture(buffer.depth);
      gl.deleteFramebuffer(buffer.fb);
      buffer = null;
    }
    if (!enabled) return;
    if (!buffer) {
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      function add(index, format, attachment) {
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, tex, 0);
        return tex;
      }
      buffer = {
        w,
        h,
        fb,
        color: add(4, gl.RGBA8, gl.COLOR_ATTACHMENT0),
        depth: add(5, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT),
      };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer.fb);
    lastFrame = null;
  }
  let sunlight;
  function walkers(people, routes, time, eye) {
    if (!buffer) return;
    const list = walkingGroup(people, routes, time, eye);
    const key = list.length
      ? list.map((p) => [p.id, p.x, p.y, p.angle, p.d].join("/")).join(",")
      : "";
    if (key === lastFrame) return;
    lastFrame = key;
    backdrop.use();
    gl.depthFunc(gl.ALWAYS);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
    loc.use();
    if (!list.length) return;
    figures.clear();
    const ranges = [];
    for (const person of list) {
      const first = figures.get().length / 9;
      const plane = terrainPlane(person.x, person.y, z);
      student(
        figures.vertex,
        person,
        (x, y) => plane.z + (x - plane.x) * plane.sx + (y - plane.y) * plane.sy,
        sunlight,
      );
      // The final six vertices are the soft contact patch at the feet.
      ranges.push({ first, count: figures.get().length / 9 - first - 6, plane });
    }
    const array = figures.get();
    gl.bindBuffer(gl.ARRAY_BUFFER, crowd);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STREAM_DRAW);
    if (sunlight[2] !== 2) {
      cast.use();
      gl.depthMask(false);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
      for (const { first, count, plane } of ranges) {
        gl.uniform3f(anchor, plane.x, plane.y, plane.z);
        gl.uniform2f(gradient, plane.sx, plane.sy);
        gl.drawArrays(gl.TRIANGLES, first, count);
      }
      gl.depthMask(true);
      loc.use();
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    paint({ buf: crowd, n: array.length / 9 });
    gl.disable(gl.BLEND);
  }
  let region = [-20000, -20000, 1];
  function draw(c, cam, w, h) {
    const light =
      c.light === "warm"
        ? [-1.83, 0.92, 1]
        : c.light === "cloud"
          ? [-0.64, 0.86, 2]
          : [-0.64, 0.86, 0];
    sunlight = light;
    const patch = c.tilt ? shadow(c, light) : [0, 0, 1];
    plazaBuffer(c.square);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (c.square) {
      skyLoc.use();
      gl.uniform3fv(skyLoc("light"), light);
      gl.uniform4f(skyLoc("angle"), c.angle, c.tilt, c.span * cam.k, h / w);
      gl.disable(gl.DEPTH_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    }
    for (const pass of c.square ? [cast, loc] : [loc]) {
      pass.use();
      gl.uniform3fv(pass("light"), light);
      gl.uniform3f(pass("center"), c.x, c.y, cam.z0);
      gl.uniform4f(pass("turn"), cam.co, cam.si, cam.ct, cam.st);
      gl.uniform3f(pass("scal"), 2 / c.span, (2 * w) / h / c.span, cam.k);
    }
    gl.uniform3fv(loc("shadowArea"), patch);
    gl.uniform1f(loc("pixels"), canvas.width / c.span);
    gl.uniform3fv(loc("region"), region);
    paint(soil);
    if (c.tilt === 0 || c.span > 7100) return;
    for (const [id, t] of tileSet) {
      const [u, v] = cam.project(t.x, t.y),
        margin = cam.scale * 650;
      if (
        !c.square &&
        Number.isFinite(u) &&
        (u < -margin ||
          v < -margin ||
          u > w + margin ||
          v > h + margin ||
          Math.hypot(t.x - c.x, t.y - c.y) > c.span * (1.9 + h / w))
      )
        continue;
      if (c.square && Math.hypot(t.x - c.x, t.y - c.y) > 620) continue;
      paintTile(id, t);
    }
    paint(wood);
    paint(leaves, gl.POINTS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  return { draw, walkers, texture, setPatch: (p) => (region = p) };
}
