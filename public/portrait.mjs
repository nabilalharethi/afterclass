// The mesh uses a local forward, lateral and up frame in metres. The source
// portrait covers the front of the head only. The profile, jaw, nose, ears,
// scalp and hair are geometry and turn together when viewed from the aisle.
export function features(id) {
  const index = (id * 7 + Math.floor(id / 4)) % 4;
  return {
    index,
    skin: [0xe7b79a, 0xb97f5d, 0x905e46, 0xe3ad8b][index],
    hair: [0x574032, 0x35261f, 0x271e1e, 0x292124][index],
  };
}

export function portrait(id, point, vertex, layer, close = false) {
  const { index, skin, hair } = features(id);
  const tilt = 0.29 + (id % 5) * 0.043,
    yaw = ((id % 7) - 3) * 0.071;
  const c = Math.cos(tilt),
    s = Math.sin(tilt),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  // Nod toward the laptop relative to the neck pivot.
  function position(x, y, z) {
    const dx = x - 0.068,
      dz = z - 1.6;
    const a = dx * c + dz * s;
    return point(0.068 + a * cy - y * sy, a * sy + y * cy, 1.254 + dz * c - dx * s);
  }
  function patch(rows, cols, fn) {
    let last;
    for (let j = 0; j <= rows; j++) {
      const row = [];
      for (let i = 0; i <= cols; i++) {
        row.push(fn(j, i / cols));
        if (i && j)
          for (const p of [last[i - 1], last[i], row[i], last[i - 1], row[i], row[i - 1]])
            vertex(...p);
      }
      last = row;
    }
  }
  // Vertical landmarks: texture V, centre, depth radius, half-width,
  // nose projection and half of the source image span at this height.
  const profile = [
    [0.006, 0.068, 0.084, 0.072, 0, 0.303],
    [0.15, 0.075, 0.097, 0.07, 0, 0.304],
    [0.315, 0.077, 0.111, 0.089, 0.001, 0.346],
    [0.414, 0.075, 0.108, 0.089, 0.007, 0.351],
    [0.49, 0.075, 0.11, 0.088, 0.011, 0.351],
    [0.57, 0.078, 0.107, 0.084, 0.02, 0.341],
    [0.613, 0.08, 0.105, 0.081, 0.023, 0.33],
    [0.65, 0.079, 0.105, 0.079, 0.014, 0.327],
    [0.684, 0.082, 0.102, 0.077, 0.004, 0.318],
    [0.773, 0.086, 0.102, 0.072, 0.001, 0.296],
    [0.858, 0.094, 0.088, 0.063, 0, 0.26],
    [0.928, 0.113, 0.067, 0.048, 0, 0.21],
    [0.982, 0.134, 0.042, 0.026, 0, 0.13],
    [0.994, 0.146, 0.008, 0.006, 0, 0.037],
  ];
  const tau = Math.PI * 2;
  const face = layer.faces[index];
  for (const back of [false, true]) {
    patch(profile.length - 1, back ? 10 : 24, (j, u) => {
      const [v, center, forward, width, nose, span] = profile[j];
      const t = (u - 0.5) * Math.PI + (back ? Math.PI : 0);
      const a = Math.sin(t),
        b = Math.cos(t);
      const z = 1.741 - v * 0.219;
      const ridge = back ? 0 : nose * Math.exp(-42 * a * a);
      const cheek = back
        ? 0
        : 0.006 * Math.exp(-100 * (v - 0.53) ** 2 - 23 * (Math.abs(a) - 0.52) ** 2);
      const p = position(center + forward * b + ridge + cheek, width * a, z);
      const shade = 0.91 + 0.105 * b - 0.11 * Math.max(0, v - 0.8);
      return back
        ? [...p, skin, shade, 0, 0, 0]
        : [...p, 0xffffff, shade, (index === 0 ? 0.516 : 0.5) + span * a, v, face];
    });
  }
  // Upper lids follow the two eye sockets. Each vertex has both an open
  // and a closed position in the same local frame as the rest of the head.
  for (const sign of [-1, 1]) {
    const center = [0.428, 0.417, 0.423, 0.407][index];
    const eye = (index === 0 ? 0.516 : 0.5) + sign * 0.166;
    for (const lash of [false, true])
      patch(lash ? 1 : 3, 12, (j, u) => {
        const t = u * 2 - 1;
        const arch = Math.sqrt(1 - t * t);
        const tx = eye + 0.094 * t;
        const a = (tx - (index === 0 ? 0.516 : 0.5)) / 0.351;
        const b = Math.sqrt(1 - a * a);
        const y = 0.089 * a;
        const x = 0.075 + 0.109 * b + 0.007 * Math.exp(-42 * a * a);
        const base = center - 0.056 * arch;
        const fraction = lash ? 1 : j / 3;
        const v = base + 0.103 * fraction * arch + (lash ? j * 0.011 * arch : 0);
        const closed = position(x + 0.005 * arch, y, 1.741 - v * 0.219);
        const open = position(x - 0.003, y, 1.741 - (base + 0.009 * fraction) * 0.219);
        return [
          ...open,
          lash ? hair : 0xffffff,
          0.97,
          tx,
          0.512 + fraction * 0.027,
          lash ? 0 : face,
          closed,
        ];
      });
  }
  function oval(x, y, z, rx, ry, rz, color, material = 0, rings = 6, sectors = 10) {
    patch(rings, sectors, (j, u) => {
      const t = (j / rings) * Math.PI,
        dx = Math.sin(t) * Math.cos(u * tau),
        dy = Math.sin(t) * Math.sin(u * tau);
      return [
        ...position(x + dx * rx, y + dy * ry, z + Math.cos(t) * rz),
        color,
        0.87 + 0.14 * Math.cos(t),
        u,
        j / rings,
        material,
      ];
    });
  }
  for (const sign of [-1, 1]) {
    oval(0.07, sign * 0.086, 1.615, 0.018, 0.012, 0.029, skin);
    oval(0.069, sign * 0.096, 1.615, 0.009, 0.003, 0.018, 0xa36c56);
    if (index % 2 === 0)
      oval(0.067, sign * 0.095, 1.594, 0.004, 0.004, 0.005, 0xe9c07b, layer.metal);
  }
  // Comb locks from an off-centre part over the skull. Follow the volume
  // with tangent ribbons so the silhouette also changes in profile.
  const curly = index === 2,
    long = index === 0 || curly;
  const radius = curly ? 0.113 : 0.104;
  const wave = (t, a) => Math.sin(9 * t + 2 * a + id) * Math.sin(a);
  function line(t) {
    return 1.47 - 0.49 * Math.cos(t) + 0.03 * Math.cos(4 * t + id) + 0.014 * Math.sin(13 * t);
  }
  function scalp(a, t, lift) {
    const s = Math.sin(a);
    const q = lift + (curly ? 0.008 : 0.002) * wave(t, a);
    return position(
      0.067 + Math.cos(t) * s * (0.124 + 0.016 * Math.max(0, Math.cos(t)) ** 2 + q),
      (radius + q) * s * Math.sin(t),
      1.621 + (0.149 + q) * Math.cos(a),
    );
  }
  patch(13, 40, (i, u) => {
    const t = tau * u,
      v = i / 13,
      a = v * line(t);
    const p = scalp(a, t, 0);
    return [...p, hair, 0.89 + 0.18 * Math.cos(a) + 0.11 * wave(t, a), u * 2, v, layer.hair];
  });
  // Each lock starts on the part and fans back under the ponytail or
  // down toward the temple. The lower edge splits into irregular tips.
  const locks = close ? 22 : 9;
  for (const sign of [-1, 1]) {
    for (let i = 0; i < locks; i++) {
      const q = (i + 0.45) / locks;
      const root = 0.98 - 2.16 * q;
      const shade = 1 + 0.09 * Math.cos(3.2 * i + sign) + 0.05 * Math.cos(12 * q);
      const turn = sign * 0.12 * Math.sin(6 * q + id);
      const samples = close ? 14 : 7;
      patch(samples, close ? 4 : 2, (j, u) => {
        const v = j / samples;
        const span = (u - 0.5) * (close ? 0.169 : 0.38) * (1 - 0.83 * v ** 6);
        const angle = root + span - 0.76 * v ** 1.45 + 0.12 * Math.sin(3.14 * v + turn);
        const side = 0.13 * Math.cos(root) + sign * (1.53 + 0.15 * Math.sin(i * 8 + id)) * v;
        const x = Math.sin(angle) * Math.cos(side),
          y = Math.sin(side),
          z = Math.cos(angle) * Math.cos(side);
        const t = Math.atan2(y, x);
        const a = Math.min(Math.acos(z), line(t) + v ** 4 * (0.064 + 0.08 * Math.sin(i * 13)));
        const ridge = Math.sin(Math.PI * u);
        const wave = 0.0017 * Math.sin(6 * q + 8 * v + sign) + 0.001 * Math.cos(21 * v + q * 7);
        const lift = 0.0004 + wave + 0.003 * ridge + 0.004 * Math.sin(3.14 * v) - 0.005 * v ** 9;
        const p = scalp(a, t, lift);
        return [
          ...p,
          hair,
          shade * (0.93 + 0.18 * ridge + 0.07 * Math.cos(v * 6 + q)),
          0.11 * u + q,
          v,
          layer.hair,
        ];
      });
    }
    // Tapered flyaways in front of the ears.
    if (long)
      for (let k = 0; k < (close ? 7 : 2); k++) {
        const end = 1.593 - 0.047 * Math.sin(k * 1.7 + 0.3);
        patch(10, 2, (j, u) => {
          const v = j / 10;
          const x = 0.14 - 0.033 * Math.sin(v * 2) + 0.005 * Math.sin(k * 5 + v * 6) + 0.012 * v;
          const y = 0.058 + 0.03 * Math.sin(v * 1.75) + 0.0016 * k + 0.005 * Math.sin(v * 3.1);
          const w = (0.0035 - 0.00038 * k) * (1 - v * 0.97);
          const p = position(x + w * (u - 0.5), sign * y, 1.716 + (end - 1.716) * v);
          return [
            ...p,
            hair,
            0.93 + 0.28 * Math.sin(u * Math.PI) + 0.08 * Math.sin(k),
            0.02 * u,
            v,
            layer.hair,
          ];
        });
      }
  }
  if (long) {
    if (id % 3 === 0 || curly) {
      oval(-0.052, 0, 1.704, 0.071, 0.074, 0.073, hair, layer.hair);
      if (curly)
        for (let k = 0; k < 11; k++)
          oval(
            -0.058,
            0.061 * Math.sin(k * 2.4),
            1.706 + 0.06 * Math.cos(k * 2.4),
            0.047,
            0.031,
            0.034,
            hair,
            layer.hair,
            4,
            7,
          );
    } else {
      oval(-0.057, 0, 1.591, 0.049, 0.054, 0.047, 0x302525);
      patch(14, 24, (j, u) => {
        const t = j / 14,
          r =
            (0.022 + 0.031 * Math.sin(Math.PI * t) ** 0.54) *
            (1 - 0.71 * t ** 4) *
            (1 + 0.12 * Math.sin(u * tau * 7 + 4 * t));
        return [
          ...position(
            -0.057 - 0.12 * t + r * 0.74 * Math.cos(u * tau),
            0.035 * Math.sin(t * 4) + r * Math.sin(u * tau),
            1.6 - 0.276 * t + 0.014 * Math.cos(9 * tau * u) * t ** 5,
          ),
          hair,
          1.01 + 0.17 * Math.sin(24 * u + 2 * t),
          u,
          t,
          layer.hair,
        ];
      });
    }
  }
  if (id % 3 === 1) {
    // Fine dark frames, with actual open lenses.
    oval(0.207, 0, 1.65, 0.0025, 0.009, 0.0023, 0x302925);
    for (const sign of [-1, 1]) {
      patch(4, 20, (j, u) => {
        const a = tau * u,
          b = (tau * j) / 4;
        const r = 0.0018 * Math.cos(b);
        const y = 0.035 * sign + (0.031 + r) * Math.cos(a);
        return [
          ...position(
            0.208 - y * y * 4.8 + 0.0018 * Math.sin(b),
            y,
            1.648 + (0.022 + r) * Math.sin(a),
          ),
          0x302925,
          1,
          0,
          0,
          layer.metal,
        ];
      });
      patch(4, 5, (j, u) => {
        const b = (tau * j) / 4;
        return [
          ...position(
            0.189 - 0.127 * u,
            sign * (0.066 + 0.034 * Math.sin(1.34 * u) + 0.002 * Math.sin(b)),
            1.653 - 0.022 * u + 0.002 * Math.cos(b),
          ),
          0x302925,
          1,
          0,
          0,
          layer.metal,
        ];
      });
    }
  }
}
