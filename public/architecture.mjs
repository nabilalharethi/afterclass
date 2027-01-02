// Local metres along the south facade and back into the library. The mapped
// outline fixes its position. Details are visual estimates, not survey data.
export function libraryPoint(u, v) {
  return [6591 + u - v / 8, 7731 - u / 8 - v];
}

export function library(vertex, base, height) {
  const dark = 0x484145,
    white = 0xf3f3ed,
    steel = 0x92a0a0,
    frame = 0x42565a,
    glass = 0x6a8b94,
    concrete = 0xbebbb1;
  function point([x, y, z]) {
    return [...libraryPoint(x, y), base + z];
  }
  function panel(a, b, c, d, col, kind = 1, repeat = 1) {
    for (const [p, u, v] of [
      [a, 0, 0],
      [b, repeat, 0],
      [c, repeat, 1],
      [a, 0, 0],
      [c, repeat, 1],
      [d, 0, 1],
    ])
      vertex(...point(p), col, 1, u, v, kind);
  }
  function box(x, y, z, w, d, h, col, kind = 1) {
    const a = [x, y, z],
      b = [x + w, y, z],
      c = [x + w, y + d, z],
      p = [x, y + d, z];
    const roof = [a, b, c, p].map(([x, y]) => [x, y, z + h]);
    panel(...roof, col);
    const corners = [a, b, c, p];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      panel(corners[i], corners[j], roof[j], roof[i], col, kind);
    }
    if (z > 0) panel(a, b, c, p, col);
  }
  // Wrap the corner with panes on both sides. The mullions stand proud
  // of the glazing, so shadows move with the lighting preset.
  function glazing(x, y, n, width, z, high, side = false) {
    const at = (u, h) => [x + (side ? 0 : u), y + (side ? u : 0), z + h];
    panel(at(0, 0), at(width, 0), at(width, high), at(0, high), glass, 4, n);
    for (let i = 0; i <= n; i++) {
      const [u, v] = at((i * width) / n, 0);
      box(
        u - (side ? 0.11 : 0.045),
        v - (side ? 0.045 : 0.11),
        z,
        side ? 0.15 : 0.09,
        side ? 0.09 : 0.15,
        high,
        frame,
      );
    }
    for (const h of [0, high - 0.09, high - 0.61])
      box(x - 0.07, y - 0.07, z + h, side ? 0.12 : width, side ? width : 0.12, 0.09, steel);
  }
  for (const z of [0.12, 4.55]) {
    glazing(0, -0.08, 23, 37.5, z, 3.94);
    glazing(-0.08, 0, 14, 22.4, z, 3.94, true);
    for (const level of [z - 0.1, z + 3.94]) {
      box(-0.2, -0.25, level, 37.8, 0.34, 0.22, concrete);
      box(-0.25, -0.2, level, 0.35, 22.65, 0.22, concrete);
    }
  }
  box(-0.18, -0.21, 4.08, 37.8, 0.3, 0.49, 0xddd4c4);
  box(-0.21, -0.18, 4.08, 0.32, 22.64, 0.49, 0xddd4c4);
  box(-0.19, -0.22, 8.52, 40, 0.34, 1.58, dark, 5);
  box(-0.22, -0.19, 8.52, 0.34, 26, 1.58, dark, 5);
  box(-0.23, -0.27, 10.1, 40.5, 0.4, 0.12, white);
  box(-0.27, -0.23, 10.1, 0.42, 26.5, 0.12, white);
  box(37.52, -0.22, -1.2, 3.18, 21.5, 15.2, dark, 5);
  box(37.4, -0.31, 13.97, 3.36, 21.6, 0.2, white);
  glazing(37.85, -0.25, 2, 2.4, 10.4, 2.78);
  // Upper reading room, white partitions and north lights.
  box(2.4, 2.6, 9.96, 35.6, 20.8, 3.64, 0x778588);
  glazing(2.45, 2.55, 27, 35.1, 10.12, 3.36);
  glazing(2.35, 2.6, 13, 20.6, 10.12, 3.36, true);
  for (let i = 0; i < 9; i++) {
    const x = 2.24 + i * 3.93;
    box(x, 0.14, 10, 0.23, 23.5, 4.13, white);
    panel(
      [x, 0, 14.1],
      [x + 3.93, 0, 14.84],
      [x + 3.93, 23.6, 14.84],
      [x, 23.6, 14.1],
      0xd3dadb,
      6,
    );
    panel([x, 0, 14.1], [x + 3.93, 0, 14.84], [x + 3.93, 0, 13.48], [x, 0, 13.48], white);
    box(x + 3.82, 0, 13.55, 0.11, 23.6, 1.28, 0x9dabaf);
    box(x + 0.16, 0.32, 13.35, 3.76, 2.32, 0.16, 0xdfdfda);
  }
  box(37.55, 0, 13.5, 2.98, 23.7, 1.35, white);
  box(4.5, 24.5, 10, 22, 6, 2.6, 0xc0caca);
  box(4.4, 24.4, 12.6, 22.2, 6.2, 0.18, white);
  for (let i = 0; i < 9; i++) box(5.2 + i * 2.47, 24.25, 10, 0.09, 6.4, 2.7, steel);
  // Entrance and light-coloured connecting wing.
  glazing(40.76, -0.07, 5, 7.19, 0.25, 3.7);
  box(40.7, -0.24, 4, 7.36, 0.3, 5.94, dark, 5);
  glazing(40.8, -0.28, 5, 7.12, 4.52, 3.54);
  box(40.69, -0.38, 4, 7.45, 0.54, 0.52, 0xd1d0c8);
  box(40.69, -0.38, 8.06, 7.45, 0.54, 1.92, 0xe3e0d9);
  box(41, -2.74, 3.47, 7.92, 2.85, 0.35, 0xdbddda);
  box(41, -2.75, 3.47, 7.94, 0.09, 0.13, frame);
  for (const u of [41.3, 48.45]) box(u, -2.55, -0.75, 0.22, 0.22, 4.22, 0xabb1ac);
  for (const x of [43.45, 44.88]) {
    box(x, -0.29, 0.35, 1.38, 0.13, 2.53, frame);
    box(x + 0.07, -0.34, 0.48, 1.24, 0.09, 2.32, 0x314047);
    box(x + 0.8, -0.4, 1.2, 0.06, 0.12, 0.58, white);
  }
  // Low stone walls, timber seats, light posts and wayfinding pylons.
  const ground = (x, y) => height(...libraryPoint(x, y)) - base;
  for (const [x, y, w] of [
    [3, -9, 10],
    [18, -13, 6],
    [30, -15, 6],
    [-6, -18, 8],
  ]) {
    const g = ground(x, y);
    box(x, y, g - 0.45, w, 1.1, 0.79, concrete);
    for (let i = 0; i < 7; i++)
      box(x - 0.06, y - 0.06 + i * 0.176, g + 0.34, w + 0.12, 0.15, 0.1, 0xb47c4c);
  }
  for (const [x, y] of [
    [-5, -4],
    [9, -7.3],
    [26, -7.3],
    [49, -7.5],
    [-8, -26],
    [58, -28],
    [-6, 14],
  ]) {
    const g = ground(x, y);
    box(x, y, g - 0.3, 0.108, 0.108, 4.2, 0x44484a);
    box(x - 0.15, y - 0.15, g + 3.8, 0.41, 0.41, 0.25, 0xe3e6dc);
    box(x - 0.24, y - 0.24, g + 4.05, 0.59, 0.59, 0.07, 0x57595a);
  }
  for (const [x, y] of [
    [39, -2.5],
    [14, -10.65],
    [-2, -3],
  ]) {
    const g = ground(x, y);
    box(x, y, g - 0.4, 0.93, 0.22, 2.8, 0xebbf2e);
    for (const [i, j, w, h] of [
      [0.15, 1.91, 0.05, 0.3],
      [0.33, 1.91, 0.05, 0.3],
      [0.15, 1.91, 0.23, 0.05],
      [0.49, 1.91, 0.05, 0.3],
      [0.49, 1.91, 0.22, 0.05],
      [0.49, 2.035, 0.22, 0.05],
      [0.49, 2.16, 0.22, 0.05],
      [0.68, 1.945, 0.05, 0.094],
      [0.68, 2.08, 0.05, 0.094],
    ])
      box(x + i, y - 0.03, g + j, w, 0.05, h, 0x35312e);
    box(x + 0.1, y - 0.03, g + 0.37, 0.73, 0.05, 1.41, 0xf5f2e6);
    for (let i = 0; i < 7; i++)
      box(x + 0.19, y - 0.05, g + 0.72 + 0.138 * i, i % 2 ? 0.42 : 0.54, 0.03, 0.021, frame);
    box(x - 0.04, y - 0.1, g + 2.35, 1.01, 0.44, 0.07, white);
  }
  // Parking sits to the sides of the simulated approaches. Tubes have
  // thickness so the frames also read from oblique and elevated cameras.
  function tube(a, b, r, color, sides = 5) {
    const [u, v, w] = b.map((q, i) => q - a[i]);
    const length = Math.hypot(u, v, w);
    const horizontal = Math.hypot(u, v);
    const dx = horizontal ? u / horizontal : 1,
      dy = horizontal ? v / horizontal : 0;
    let last;
    for (let i = 0; i <= sides; i++) {
      const t = (i * Math.PI * 2) / sides,
        c = r * Math.cos(t),
        s = (r * Math.sin(t)) / length;
      const off = [-dy * c - dx * w * s, dx * c - dy * w * s, horizontal * s];
      const next = [a, b].map((p) => p.map((q, k) => q + off[k]));
      if (last) panel(last[0], last[1], next[1], next[0], color);
      last = next;
    }
  }
  function cycle(x, y, angle, color) {
    const z = ground(x, y);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const p = (u, v, h) => [x + c * u - s * v, y + s * u + c * v, z + h];
    const bar = (a, b, r = 0.022, col = color) => tube(p(...a), p(...b), r, col);
    const rubber = 0x262b30,
      chrome = 0xb6b8b2,
      saddle = 0x4c3730;
    for (const u of [-0.54, 0.54]) {
      const rim = (theta, r) => p(u + r * Math.cos(theta), 0, 0.341 + r * Math.sin(theta));
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12,
          b = a + Math.PI / 12;
        tube(rim(a, 0.321), rim(b, 0.321), 0.024, rubber, 5);
        tube(rim(a, 0.294), rim(b, 0.294), 0.01, chrome, 4);
        if (i % 2 === 0) tube(p(u, 0, 0.341), rim(a, 0.292), 0.0045, steel, 3);
      }
    }
    const hub = [-0.54, 0, 0.34],
      crank = [-0.08, 0, 0.307],
      seat = [-0.205, 0, 0.804],
      fork = [0.35, 0, 0.777];
    bar(hub, seat, 0.015);
    bar(hub, crank, 0.019);
    bar(crank, seat);
    bar(crank, fork, 0.029);
    bar(seat, fork, 0.021);
    bar([0.54, 0, 0.34], fork, 0.021);
    bar(fork, [0.296, 0, 0.994], 0.016, chrome);
    bar(seat, [-0.23, 0, 0.938], 0.016, chrome);
    bar([-0.326, 0, 0.943], [-0.12, 0, 0.944], 0.043, saddle);
    bar([0.296, 0, 0.994], [0.38, 0, 1.043], 0.015, chrome);
    bar([0.38, -0.278, 1.043], [0.38, 0.278, 1.043], 0.014, chrome);
    for (const sign of [-1, 1]) {
      bar([0.38, sign * 0.15, 1.043], [0.35, sign * 0.28, 1.05], 0.022, rubber);
      bar(crank, [-0.08, sign * 0.118, 0.307 + sign * 0.137], 0.014, steel);
      bar(
        [-0.08, sign * 0.096, 0.307 + sign * 0.137],
        [-0.08, sign * 0.186, 0.307 + sign * 0.137],
        0.023,
        rubber,
      );
    }
    bar([-0.61, 0, 0.71], [-0.31, 0, 0.71], 0.013, steel);
    bar(hub, [-0.61, 0, 0.71], 0.009, steel);
    bar([-0.61, 0, 0.71], [-0.65, 0, 0.71], 0.026, 0xb23b28);
    bar([0.399, 0, 0.852], [0.454, 0, 0.852], 0.036, white);
  }
  for (const [x, y, count] of [
    [8.9, -16.2, 5],
    [32.6, -16.9, 4],
    [50.3, -9.6, 3],
  ]) {
    for (let i = 0; i < count; i++) {
      const u = x + i * 1.14,
        z = ground(u, y);
      const left = [u - 0.29, y - 0.27, z + 0.737],
        right = [u + 0.29, y + 0.27, z + 0.737];
      tube([u - 0.29, y - 0.27, z - 0.1], left, 0.031, frame);
      tube(left, right, 0.031, frame);
      tube(right, [u + 0.29, y + 0.27, z - 0.1], 0.031, frame);
      if (i !== 2)
        cycle(
          u + 0.16,
          y - 0.12,
          0.74 + (i % 2) * Math.PI + 0.09 * Math.sin(u),
          [0xa1432c, 0x243b53, steel, 0x39695e, 0xd19339][i],
        );
    }
  }
  // Folded steel planting beds with alternating grass blades and spikes of
  // purple flowers. Keep the planting pattern deterministic on each load.
  function bed(x, y, w) {
    const g = ground(x, y);
    box(x, y, g - 0.2, w, 0.74, 0.69, 0x725343);
    box(x - 0.022, y - 0.022, g + 0.473, w + 0.044, 0.784, 0.04, 0x9a6f52);
    box(x + 0.045, y + 0.045, g + 0.515, w - 0.09, 0.65, 0.012, 0x423e31);
    for (let i = 0; i < w * 22; i++) {
      const u = x + 0.13 + ((i * 0.713) % (w - 0.26)),
        v = y + 0.37 + 0.23 * Math.sin(i * 2.7);
      const h = 0.29 + 0.18 * Math.cos(i * 1.28) + 0.11 * Math.sin(i * 0.65);
      for (let k = 0; k < 8; k++) {
        const a = i + k * 2.4,
          c = Math.cos(a),
          s = Math.sin(a);
        const mid = [u + 0.082 * c, v + 0.082 * s, g + 0.52 + 0.64 * h];
        const tip = [u + 0.247 * c, v + 0.247 * s, g + 0.54 + h * (0.97 + 0.19 * c)];
        const leaf = [0x899450, 0x6a813f, 0x536d35, 0x96a35b][(i + k) % 4];
        panel(
          [u, v, g + 0.52],
          [mid[0] + 0.024 * s, mid[1] - 0.024 * c, mid[2]],
          tip,
          [mid[0] - 0.024 * s, mid[1] + 0.024 * c, mid[2]],
          leaf,
        );
      }
      if (i % 3 === 0) {
        const top = [u + 0.033, v - 0.028, g + 0.74 + h];
        tube([u, v, g + 0.52], top, 0.008, 0x6f803b, 3);
        tube(top, [u + 0.045, v - 0.04, g + 0.88 + h], 0.029, i % 2 ? 0x806196 : 0x9b85b1, 4);
      }
    }
  }
  for (const p of [
    [3, -9.83, 6.1],
    [18, -13.82, 4.2],
    [30, -15.88, 2.1],
    [41, -2.14, 1.66],
    [46.3, -2.14, 1.67],
  ])
    bed(...p);
  // Raised letters on the dark fascia, in local façade coordinates.
  const strokes = {
    B: [
      [
        [0, 0],
        [0, 1],
        [0.39, 1],
        [0.54, 0.95],
        [0.61, 0.85],
        [0.61, 0.68],
        [0.54, 0.58],
        [0.39, 0.52],
        [0, 0.52],
      ],
      [
        [0.39, 0.52],
        [0.56, 0.46],
        [0.64, 0.35],
        [0.64, 0.17],
        [0.57, 0.06],
        [0.42, 0],
        [0, 0],
      ],
    ],
    I: [
      [
        [0, 0],
        [0, 1],
      ],
    ],
    L: [
      [
        [0, 1],
        [0, 0],
        [0.58, 0],
      ],
    ],
    O: [
      Array.from({ length: 25 }, (_, i) => [
        0.36 + 0.36 * Math.cos((i * Math.PI) / 12),
        0.5 + 0.5 * Math.sin((i * Math.PI) / 12),
      ]),
    ],
    T: [
      [
        [0, 1],
        [0.7, 1],
      ],
      [
        [0.35, 1],
        [0.35, 0],
      ],
    ],
    E: [
      [
        [0.62, 1],
        [0, 1],
        [0, 0],
        [0.62, 0],
      ],
      [
        [0, 0.51],
        [0.53, 0.51],
      ],
    ],
    K: [
      [
        [0, 1],
        [0, 0],
      ],
      [
        [0, 0.35],
        [0.62, 1],
      ],
      [
        [0.24, 0.6],
        [0.66, 0],
      ],
    ],
  };
  let pen = 10.4;
  for (const letter of "BIBLIOTEK") {
    for (const path of strokes[letter]) {
      let last;
      for (const [x, z] of path) {
        const p = [pen + x, -0.277, 8.85 + 0.9 * z];
        if (last) tube(last, p, 0.061, white, 8);
        last = p;
      }
    }
    pen += letter === "I" ? 0.42 : 1.04;
  }
}
