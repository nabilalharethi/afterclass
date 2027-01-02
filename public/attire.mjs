import { body } from "./motion.mjs";

const tau = 2 * Math.PI;
// Connect adjacent cross sections. UVs follow the sweep along the garment
// or finger, so the weave and the nail beds stay attached during a pose.
function surface(rows, sides, point, vertex, color, tex, part) {
  let prev;
  for (let j = 0; j <= rows; j++) {
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const u = i / sides;
      const [p, shade, v, scale = 1] = point(j, tau * u, u);
      ring.push([...p, color, shade, u * scale, v, tex, part]);
      if (j && i) {
        vertex(...prev[i - 1]);
        vertex(...prev[i]);
        vertex(...ring[i]);
        vertex(...prev[i - 1]);
        vertex(...ring[i]);
        vertex(...ring[i - 1]);
      }
    }
    prev = ring;
  }
}

// A long sleeve follows a continuous bend from the shoulder to the wrist.
// Each ring gives the forward and lateral centre, height, radii, angle of
// the section at the elbow, and a shade for compression at the fold.
const sleeve = [
  [0.031, 0.131, 1.099, 0.02, 0.018, 0, 0.9],
  [0.035, 0.153, 1.091, 0.066, 0.049, 0, 1.02],
  [0.039, 0.168, 1.074, 0.081, 0.064, 0, 1.04],
  [0.039, 0.176, 1.049, 0.085, 0.067, 0, 1.04],
  [0.038, 0.181, 1.018, 0.081, 0.068, 0, 1.03],
  [0.034, 0.186, 0.982, 0.076, 0.065, 0, 1.01],
  [0.038, 0.19, 0.951, 0.073, 0.064, 0, 0.99],
  [0.04, 0.194, 0.935, 0.076, 0.068, 0, 1.02],
  [0.039, 0.195, 0.924, 0.069, 0.061, 0.03, 0.87],
  [0.041, 0.196, 0.904, 0.071, 0.066, 0.08, 1.01],
  [0.044, 0.198, 0.878, 0.066, 0.061, 0.21, 0.97],
  [0.05, 0.198, 0.856, 0.068, 0.064, 0.47, 0.97],
  [0.063, 0.196, 0.838, 0.068, 0.065, 0.75, 1],
  [0.082, 0.192, 0.826, 0.065, 0.064, 1.06, 1],
  [0.106, 0.186, 0.82, 0.063, 0.065, 1.35, 0.97],
  [0.131, 0.179, 0.819, 0.063, 0.066, 1.53, 1.01],
  [0.157, 0.17, 0.821, 0.061, 0.061, 1.59, 1.04],
  [0.174, 0.165, 0.822, 0.058, 0.059, 1.59, 0.88],
  [0.189, 0.16, 0.824, 0.064, 0.064, 1.59, 1.01],
  [0.225, 0.15, 0.823, 0.058, 0.06, 1.57, 1.06],
  [0.262, 0.14, 0.822, 0.054, 0.056, 1.57, 1.02],
  [0.279, 0.135, 0.822, 0.05, 0.052, 1.57, 0.9],
  [0.296, 0.13, 0.821, 0.055, 0.054, 1.57, 0.99],
  [0.315, 0.125, 0.819, 0.051, 0.052, 1.57, 1.05],
  [0.332, 0.121, 0.818, 0.046, 0.048, 1.57, 0.94],
  [0.337, 0.12, 0.817, 0.037, 0.04, 1.57, 0.81],
];

const torso = [
  [0.002, 0.477, 0.123, 0.16, 0.83],
  [0.002, 0.538, 0.127, 0.163, 0.91],
  [0.01, 0.56, 0.132, 0.169, 0.97],
  [0.014, 0.576, 0.128, 0.16, 0.88],
  [0.006, 0.603, 0.136, 0.172, 1.02],
  [0.002, 0.632, 0.13, 0.16, 0.93],
  [0.01, 0.65, 0.133, 0.168, 1],
  [0.009, 0.714, 0.12, 0.154, 0.98],
  [0.016, 0.77, 0.121, 0.155, 1],
  [0.015, 0.807, 0.13, 0.161, 1.04],
  [0.018, 0.835, 0.125, 0.165, 0.97],
  [0.027, 0.864, 0.131, 0.17, 1.02],
  [0.033, 0.904, 0.139, 0.174, 1.05],
  [0.036, 0.946, 0.142, 0.176, 1.05],
  [0.037, 0.989, 0.132, 0.181, 1.02],
  [0.035, 1.028, 0.129, 0.19, 1.01],
  [0.035, 1.055, 0.124, 0.19, 1],
  [0.035, 1.075, 0.114, 0.172, 1],
  [0.039, 1.089, 0.097, 0.142, 0.98],
  [0.043, 1.103, 0.072, 0.098, 0.95],
  [0.047, 1.119, 0.07, 0.081, 0.88],
  [0.052, 1.122, 0.05, 0.048, 0.79],
];

export function seatedBody(vertex, world, m, id, jacket, skin, close) {
  const fine = close ? 24 : 14;
  const style = id % 3,
    zip = style === 1,
    hood = style !== 2;
  const width = 0.925 + ((id * 7) % 11) * 0.012;
  const knit = m?.knit ?? 0,
    rib = m?.rib ?? knit,
    metal = m?.metal ?? 0;
  const flesh = m?.skin ?? 0;
  const material = zip && id % 2 ? 0x324359 : jacket;
  function sweep(rows, sides, point, color, tex, part = body.torso) {
    surface(rows, sides, point, vertex, color, tex, part);
  }
  // The chest, collar and zipper share the same curved front profile.
  function chest(j, t, offset = 0) {
    const [a, z, r, w, b] = torso[j];
    const f = Math.cos(t),
      l = Math.sin(t);
    const pinch = 0.026 * Math.sin(6 * t + id + z * 18) + 0.017 * Math.cos(9 * t - 8 * z);
    const drape = 0.009 * Math.sin(3 * t + z * 26 + id) * Math.min(1, Math.max(0, (1.08 - z) * 5));
    const h = z + drape - Math.max(0, (j - 16) / 5) * 0.032 * Math.max(0, f);
    const shade = (b + 0.7 * pinch) * (1 - 0.18 * Math.abs(l) ** 4) * 1.13;
    return [
      world(a + (r * (1 + pinch) + offset) * f, (width * w * (1 + pinch) + offset) * l, h),
      shade,
      z * 2.7,
    ];
  }
  sweep(torso.length - 1, fine + 6, (j, t) => chest(j, t), material, knit);
  // Ribbed neckline and the folded edge of the hood.
  function collar(rings, color, tex) {
    sweep(
      rings.length - 1,
      fine,
      (j, t) => {
        const [r, w, h, dip, b] = rings[j];
        return [
          world(0.044 + r * Math.cos(t), w * Math.sin(t), h - dip * Math.cos(t)),
          b,
          h * 3,
          0.51,
        ];
      },
      color,
      tex,
    );
  }
  collar(
    [
      [0.105, 0.12, 1.088, 0.032, 0.8],
      [0.098, 0.114, 1.106, 0.037, 1.1],
      [0.085, 0.101, 1.12, 0.038, 1.03],
      [0.073, 0.081, 1.129, 0.032, 0.94],
      [0.063, 0.069, 1.13, 0.027, 0.93],
      [0.056, 0.059, 1.115, 0.02, 0.71],
    ],
    hood ? 0xaaa79a : material,
    rib,
  );
  if (hood) {
    collar(
      [
        [0.131, 0.134, 1.019, 0.044, 0.83],
        [0.144, 0.148, 1.045, 0.049, 1.02],
        [0.149, 0.151, 1.078, 0.066, 1.08],
        [0.14, 0.135, 1.095, 0.071, 0.85],
        [0.142, 0.141, 1.108, 0.071, 1.12],
        [0.131, 0.124, 1.119, 0.069, 1.07],
        [0.107, 0.105, 1.122, 0.068, 0.9],
        [0.094, 0.093, 1.115, 0.068, 0.74],
      ],
      material,
      knit,
    );
  }
  if (zip) {
    // Zip tape, teeth and pull sit just proud of the chest.
    for (const [w, offset, col, tex] of [
      [0.078, 0.003, 0x1d2b37, rib],
      [0.021, 0.0048, 0x9b9686, metal],
    ]) {
      sweep(15, 4, (j, t, u) => chest(j, (u * 2 - 1) * w, offset), col, tex);
    }
    sweep(
      4,
      8,
      (j, t) => [
        world(0.175 + 0.006 * Math.cos(t), 0.007 * Math.sin(t), 0.994 + j * 0.009),
        0.98 + 0.16 * Math.cos(t),
        j / 4,
      ],
      0xc6bba1,
      metal,
    );
  }
  for (const sign of [-1, 1]) {
    if (hood) {
      for (const tip of [false, true]) {
        const end = 0.875 + sign * 0.022 + 0.01 * Math.cos(id);
        const n = tip ? 2 : 11;
        sweep(
          n,
          6,
          (j, t) => {
            const u = tip ? 1 : j / n,
              r = tip ? 0.0045 : 0.0033;
            const h = 1.035 + (end - 1.035) * u - (tip ? j * 0.009 : 0);
            const f = 0.18 - 0.007 * u + 0.006 * Math.sin(u * 2.3) + r * Math.cos(t);
            return [
              world(
                f,
                sign * (0.063 - 0.016 * u + 0.006 * Math.sin(6 * u + sign)) + r * Math.sin(t),
                h,
              ),
              0.96 + 0.16 * Math.cos(t),
              u,
            ];
          },
          tip ? 0xbfae8a : 0xc9c7bc,
          tip ? metal : knit,
        );
      }
    }
    // Rotate cross sections smoothly around the elbow. The fabric gathers
    // above the elbow and before the ribbed cuff.
    sweep(
      sleeve.length - 1,
      fine,
      (j, t) => {
        const [a, b, z, rx, ry, angle, light] = sleeve[j];
        const f = Math.cos(t),
          l = Math.sin(t);
        const bend = Math.sin(angle),
          up = Math.cos(angle);
        const bias = Math.sin(t * 3 + j * 0.83 + sign * 0.5);
        const q = 1 + 0.031 * Math.sin(t * 5 + j * 0.48) + 0.043 * bias;
        const fold = 0.005 * Math.cos(t * 2 + j * 0.59 + id) * Math.min(1, j / 6, (25 - j) / 3);
        return [
          world(
            a + rx * q * f * up + fold * bend,
            sign * (b * (1 + (width - 1) * (1 - bend)) + ry * q * l),
            z + rx * q * f * bend - fold * up,
          ),
          light * (1.09 + 0.075 * bias + 0.055 * l),
          j * 0.061,
          0.54,
        ];
      },
      material,
      knit,
      body.sleeve,
    );
    const cuff = [
      [0.325, 0.041, 0.045, 0.85],
      [0.339, 0.042, 0.045, 0.95],
      [0.343, 0.041, 0.045, 1.12],
      [0.38, 0.035, 0.041, 1.04],
      [0.387, 0.036, 0.041, 1.1],
      [0.391, 0.034, 0.039, 0.92],
      [0.391, 0.025, 0.031, 0.61],
    ];
    sweep(
      cuff.length - 1,
      fine,
      (j, t) => {
        const [a, r, w, light] = cuff[j];
        return [
          world(a, sign * (0.119 - (a - 0.33) * 0.27 + w * Math.sin(t)), 0.817 + r * Math.cos(t)),
          light,
          a * 4,
          0.31,
        ];
      },
      material,
      rib,
      body.sleeve,
    );
    hand(sweep, world, sign, skin, flesh, id, close);
  }
  const neck = [
    [0.056, 1.074, 0.073, 0.069, 0.65],
    [0.054, 1.108, 0.061, 0.054, 0.78],
    [0.058, 1.153, 0.051, 0.047, 0.89],
    [0.065, 1.192, 0.053, 0.051, 0.87],
    [0.074, 1.225, 0.059, 0.054, 0.75],
  ];
  sweep(
    neck.length - 1,
    fine,
    (j, t) => {
      const [a, z, r, w, light] = neck[j];
      return [
        world(a + r * Math.cos(t), w * Math.sin(t), z),
        light * (0.89 - 0.11 * Math.cos(t)),
        z,
      ];
    },
    skin,
    flesh,
  );
}

// A palm narrows at the wrist and rolls down to the little finger. The
// finger pads approach the keyboard from a raised first knuckle.
function hand(sweep, world, side, skin, tex, id, close) {
  const reach = id % 2 === 0 ? 0.012 : 0;
  const n = close ? 12 : 8;
  const palm = [
    [0.365, 0.104, 0.813, 0.023, 0.032, 0.78],
    [0.391, 0.1, 0.814, 0.023, 0.032, 0.89],
    [0.403, 0.096, 0.815, 0.021, 0.033, 0.96],
    [0.426, 0.091, 0.819, 0.021, 0.039, 1.04],
    [0.449 + reach, 0.089, 0.822, 0.019, 0.042, 1.05],
    [0.461 + reach, 0.088, 0.822, 0.016, 0.041, 0.99],
    [0.473 + reach, 0.087, 0.818, 0.013, 0.037, 0.95],
    [0.479 + reach, 0.087, 0.813, 0.007, 0.032, 0.82],
  ];
  function digit(rings, part, cols = n) {
    sweep(
      rings.length - 1,
      cols,
      (j, t) => {
        const [a, b, z, r, w, c] = rings[j];
        const l = Math.sin(t),
          up = Math.cos(t);
        const dip = part === body.palm ? -0.003 * l : 0;
        return [world(a, side * (b + l * w), z + up * r + dip), c * (1 + 0.064 * up), j * 0.13];
      },
      skin,
      tex,
      part,
    );
  }
  digit(palm, body.palm, n + 4);
  digit(
    [
      [0.404, 0.075, 0.812, 0.013, 0.012, 0.88],
      [0.424, 0.062, 0.808, 0.017, 0.017, 0.98],
      [0.45, 0.05, 0.805, 0.014, 0.013, 0.94],
      [0.463, 0.041, 0.8, 0.012, 0.012, 0.92],
      [0.478, 0.038, 0.796, 0.01, 0.011, 1],
      [0.49, 0.037, 0.793, 0.008, 0.009, 1.02],
      [0.495, 0.037, 0.793, 0.001, 0.002, 0.98],
    ],
    body.palm,
  );
  for (let k = 0; k < 4; k++) {
    const part = body.finger + k;
    const b = 0.058 + 0.0193 * k,
      tip = [0.54, 0.552, 0.544, 0.527][k] + reach;
    const z = 0.823 - 0.002 * k;
    const start = 0.454 + reach;
    const mid = start + (tip - start) * 0.52;
    const curl = (k - 1.25) * 0.0032;
    const w = 1 - 0.07 * Math.max(0, k - 1);
    digit(
      [
        [start, b, z - 0.002, 0.009, 0.009, 0.89],
        [start + 0.016, b, z, 0.012, 0.0095, 1.05],
        [mid - 0.006, b + curl, z - 0.003, 0.0095, 0.0086 * w, 0.95],
        [mid, b + curl, z - 0.004, 0.01, 0.009 * w, 1.03],
        [mid + 0.005, b + curl, z - 0.006, 0.009, 0.008 * w, 0.95],
        [tip - 0.022, b + curl, 0.804, 0.0081, 0.0079 * w, 1.02],
        [tip - 0.015, b + curl, 0.8, 0.0079, 0.0076 * w, 0.92],
        [tip - 0.008, b + curl, 0.7975, 0.0074, 0.0073 * w, 1.01],
        [tip - 0.002, b + curl, 0.796, 0.0064, 0.0063 * w, 0.98],
        [tip + 0.002, b + curl, 0.796, 0.0037, 0.004 * w, 0.94],
        [tip + 0.003, b + curl, 0.796, 0.0005, 0.001, 0.92],
      ],
      part,
    );
    if (close) {
      // A shallow arched plate on the last joint follows the same tap.
      sweep(
        4,
        6,
        (j, t, u) => {
          const x = (j - 2) * 0.0028,
            y = (u - 0.5) * 0.009 * w * (j === 0 || j === 4 ? 0.76 : 1);
          return [
            world(tip - 0.007 + x, side * (b + curl + y), 0.8061 - 0.34 * x - 90 * y * y),
            1.01 - j * 0.019,
            j / 4,
          ];
        },
        [0xd89a8f, 0xc98d78, 0xb57965, 0xe5ac9e][(id * 7 + Math.floor(id / 4)) % 4],
        tex,
        part,
      );
    }
  }
}
