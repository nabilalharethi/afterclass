import { body } from "./motion.mjs";
import { features, portrait } from "./portrait.mjs";
import { position } from "./simulation.mjs";

// Show only the last outdoor approach. Side offsets keep simultaneous arrivals
// legible. They taper to zero at the meeting point and never affect the solver.
export function onSquare(people, routes, t) {
  return walkingGroup(people, routes, t);
}

// A moving camera follows the same cohort beyond the square. Exclude its
// owner and avoid placing a second figure directly inside the camera.
export function walkingGroup(people, routes, t, eye) {
  const walkers = [];
  for (const p of people) {
    if ((eye ? p.id === eye.id : p.target !== "UB") || t < p.depart || t >= p.arrival) continue;
    const route = routes[p.o + p.target],
      f = (t - p.depart) / (p.arrival - p.depart);
    const [x, y] = position(route, f);
    if (eye) {
      const depth = -(x - eye.x) * Math.sin(eye.angle) - (y - eye.y) * Math.cos(eye.angle);
      if (depth < 1.8 || depth > 80 || Math.hypot(x - eye.x, y - eye.y) > depth * 1.7 + 1) continue;
    } else if (x < 6583 || x > 6658 || y < 7729 || y > 7756) continue;
    const ahead = position(route, f + 0.5 / route.metres),
      behind = position(route, f - 0.5 / route.metres);
    const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);
    const d = f * route.metres;
    const lane = (((p.id * 17) % 11) - 5) * 0.165 * Math.min(1, (route.metres - d) / 2);
    walkers.push({
      x: x - lane * Math.sin(angle),
      y: y + lane * Math.cos(angle),
      angle,
      id: p.id,
      detail: eye ? Math.hypot(x - eye.x, y - eye.y) < 14 : true,
      d,
    });
  }
  return walkers;
}

// A single rig for walking and seated postures. Knees and elbows are
// articulated independently. The seated pose is anchored at the chair.
export function student(vertex, person, elevation, sun, section, layers) {
  const { x, y, id, angle, d = 0, seated = false } = person;
  const co = Math.cos(angle),
    si = Math.sin(angle);
  const scale = 0.94 + ((id * 47) % 13) * 0.009;
  const z = elevation(x, y),
    phase = (d * 2 * Math.PI) / (1.46 + (id % 5) * 0.019) + id;
  const lift = seated ? -0.36 : 0.032 * Math.sin(phase) ** 2;
  const sway = seated ? 0 : 0.024 * Math.sin(phase);
  const jacket = [
    0x235786, 0x405e56, 0x9d462d, 0xc18939, 0x354963, 0x29466a, 0x668496, 0xb7ae9e, 0x7e6256,
    0x393d43, 0x537375,
  ][id % 11];
  const { skin, hair } = features(id);
  const denim = [0x505565, 0x263346, 0x383a3f, 0x294361][id % 4];
  const bag = [0x222836, 0x554435, 0x53615c, 0x513744, 0x343b47][id % 5];
  const detailed = seated || person.detail !== false;
  const count = seated ? 16 : detailed ? 12 : 8;
  function world(a, b, h) {
    const shift = seated ? Math.max(0, h - 0.64) * (0.11 + 0.023 * (id % 5)) : 0;
    a += shift;
    b += sway * Math.min(1, h);
    // Seat and keyboard heights stay fixed as the student's stature varies.
    const height = seated ? h + (scale - 1) * Math.max(0, h - 0.84) : scale * h;
    return [x + scale * (a * co - b * si), y + scale * (a * si + b * co), z + height];
  }
  let part = body.fixed;
  function loft(color, rings, forearm = false) {
    let last;
    for (const [a, b, h, rx, ry] of rings) {
      const current = [];
      for (let i = 0; i < count; i++) {
        const theta = (i * 2 * Math.PI) / count;
        const cloth = color === jacket || color === denim;
        const wrinkle = cloth
          ? 0.035 * Math.sin(7 * theta + h * 23 + id) + 0.022 * Math.cos(4 * theta - h * 29)
          : 0;
        const r = rx * (1 + wrinkle) * Math.cos(theta),
          q = ry * (1 + wrinkle) * Math.sin(theta);
        current.push(forearm ? world(a, b + q, h - r) : world(a + r, b + q, h));
      }
      if (last && section) section(color, last, current);
      else if (last)
        for (let i = 0; i < count; i++) {
          const j = (i + 1) % count;
          const shade = 0.91 + 0.115 * Math.sin(((i + 0.5) * 2 * Math.PI) / count + angle);
          const cloth = color === jacket || color === denim || color === bag;
          const material = seated
            ? cloth
              ? layers?.knit
              : color === hair
                ? layers?.hair
                : 0
            : cloth
              ? 9
              : color === hair
                ? 10
                : 1;
          const emit = (v, u) => {
            const height = forearm ? v[1] : v[2];
            const fold = cloth
              ? 0.053 * Math.sin(35 * height + 2 * Math.sin((u / count) * 12.566) + id)
              : 0;
            vertex(
              ...v,
              color,
              (shade + fold) * (seated && cloth ? 1.19 : 1.04),
              u / count,
              height * 2.4,
              material,
              part,
            );
          };
          emit(last[i], i);
          emit(last[j], i + 1);
          emit(current[i], i);
          emit(current[i], i);
          emit(last[j], i + 1);
          emit(current[j], i + 1);
        }
      last = current;
    }
  }
  const ellipsoid = (color, a, b, h, rx, ry, rz) =>
    loft(
      color,
      [-1, -0.65, 0, 0.65, 1].map((t) => [
        a,
        b,
        h + t * rz,
        rx * Math.sqrt(1 - t * t),
        ry * Math.sqrt(1 - t * t),
      ]),
    );
  for (const side of [-1, 1]) {
    part = body.fixed;
    const stride = side * Math.cos(phase);
    const swing = Math.max(0, side * Math.sin(phase));
    const ankle = seated ? 0.34 : 0.32 * stride - 0.115 * swing;
    const h = seated ? 0.106 : 0.105 + 0.125 * swing;
    const knee = seated ? 0.416 : 0.15 * stride + 0.132 * swing + 0.04;
    const b = side * 0.095;
    if (seated) {
      loft(denim, [
        [ankle, b, h, 0.06, 0.056],
        [0.385, b, 0.365, 0.071, 0.071],
        [knee, b, 0.492, 0.086, 0.084],
        [knee - 0.02, b, 0.563, 0.064, 0.071],
      ]);
      ellipsoid(denim, 0.198, b, 0.52, 0.294, 0.099, 0.098);
    } else {
      loft(denim, [
        [ankle, b, h, 0.061, 0.059],
        [ankle * 0.6 + knee * 0.4, b, 0.27 + 0.45 * (h - 0.105), 0.069, 0.065],
        [knee, b, 0.492 + lift, 0.082, 0.073],
        [0.59 * knee, b, 0.69 + lift, 0.096, 0.088],
        [0, b, 0.88 + lift, 0.111, 0.095],
      ]);
    }
    const shoe = id % 3 === 0 ? 0xd4cabe : 0x282c33;
    loft(0xe5e0d7, [
      [ankle + 0.05, b, h - 0.1, 0.139, 0.063],
      [ankle + 0.05, b, h - 0.073, 0.149, 0.068],
    ]);
    loft(shoe, [
      [ankle + 0.05, b, h - 0.074, 0.149, 0.068],
      [ankle + 0.046, b, h - 0.046, 0.144, 0.069],
      [ankle, b, h + 0.014, 0.08, 0.063],
    ]);
    const arm = seated ? 0.029 : -0.205 * stride;
    const elbow = seated
      ? [0.053, side * 0.226, 0.8, 0.087, 0.078]
      : [arm * 0.62, side * 0.248, 1.139 + lift, 0.072, 0.077];
    if (seated) {
      part = body.sleeve;
      // Bend the sleeve at the elbow and taper the knit cuff toward the keyboard.
      const tone = id % 2 === 0 ? 0.017 : 0;
      loft(
        jacket,
        [
          [-0.015, side * 0.226, 0.786, 0.008, 0.021],
          [0.018, side * 0.227, 0.795, 0.065, 0.067],
          [0.078, side * 0.218, 0.808, 0.078, 0.073],
          [0.143, side * 0.2, 0.824, 0.07, 0.07],
          [0.192, side * 0.185, 0.822, 0.074, 0.071],
          [0.204, side * 0.18, 0.82, 0.066, 0.066],
          [0.266, side * 0.155, 0.821, 0.067, 0.061],
          [0.33, side * 0.125, 0.818, 0.055, 0.057],
          [0.342, side * 0.12, 0.818, 0.058, 0.056],
          [0.355, side * 0.115, 0.817, 0.043, 0.045],
          [0.392, side * 0.102, 0.816, 0.041, 0.045],
          [0.393, side * 0.102, 0.816, 0.023, 0.032],
        ],
        true,
      );
      part = body.palm;
      loft(
        skin,
        [
          [0.363, side * 0.106, 0.812, 0.025, 0.033],
          [0.41, side * 0.095, 0.812, 0.027, 0.039],
          [0.456 + tone, side * 0.089, 0.813, 0.023, 0.045],
          [0.484 + tone, side * 0.088, 0.807, 0.015, 0.037],
          [0.494 + tone, side * 0.088, 0.8, 0.008, 0.03],
        ],
        true,
      );
      for (let k = 0; k < 4; k++) {
        part = body.finger + k;
        const b = side * (0.061 + 0.018 * k);
        const tip = 0.55 + tone - 0.012 * Math.abs(k - 1);
        loft(
          skin,
          [
            [0.464 + tone, b, 0.808, 0.011, 0.009],
            [tip - 0.042, b, 0.81, 0.011, 0.0088],
            [tip - 0.023, b, 0.805, 0.009, 0.0084],
            [tip - 0.006, b, 0.798, 0.0076, 0.0078],
            [tip, b, 0.797, 0.0056, 0.0058],
            [tip + 0.003, b, 0.797, 0.001, 0.001],
          ],
          true,
        );
      }
      part = body.palm;
      ellipsoid(skin, 0.455, side * 0.048, 0.799, 0.036, 0.012, 0.014);
    } else {
      loft(skin, [
        [arm + 0.177, side * 0.239, 0.816 + lift, 0, 0],
        [arm + 0.164, side * 0.24, 0.853 + lift, 0.039, 0.028],
        [arm + 0.133, side * 0.244, 0.952 + lift, 0.039, 0.029],
      ]);
    }
    part = body.torso;
    loft(jacket, [
      ...(seated
        ? [
            [0.039, side * 0.224, 0.733, 0.025, 0.019],
            [0.041, side * 0.227, 0.753, 0.068, 0.062],
          ]
        : [
            [arm + 0.14, side * 0.244, 0.921 + lift, 0.048, 0.045],
            [arm + 0.125, side * 0.244, 0.979 + lift, 0.057, 0.058],
          ]),
      elbow,
      ...(seated
        ? [
            [0.019, side * 0.23, 0.865, 0.081, 0.071],
            [0.018, side * 0.221, 0.882, 0.076, 0.073],
            [0.013, side * 0.223, 0.913, 0.081, 0.071],
          ]
        : []),
      [0.015, side * 0.221, 1.328 + lift, 0.081, 0.078],
      ...(seated
        ? [
            [0.026, side * 0.203, 1.385 + lift, 0.099, 0.085],
            [0.04, side * 0.187, 1.422 + lift, 0.102, 0.083],
            [0.04, side * 0.181, 1.448 + lift, 0.088, 0.071],
            [0.04, side * 0.171, 1.464 + lift, 0.062, 0.051],
          ]
        : [[0.04, side * 0.182, 1.438 + lift, 0.105, 0.075]]),
      [0.04, side * 0.149, 1.478 + lift, 0.01, 0.01],
    ]);
  }
  loft(jacket, [
    [0, 0, 0.791 + lift, 0.142, 0.186],
    [0.004, 0, 0.836 + lift, 0.15, 0.19],
    [0.008, 0, 0.899 + lift, 0.151, 0.202],
    [0.002, 0, 0.933 + lift, 0.141, 0.182],
    [0.003, 0, 0.966 + lift, 0.151, 0.187],
    [0.012, 0, 1.055 + lift, 0.126, 0.172],
    [0.014, 0, 1.085 + lift, 0.132, 0.179],
    [0.025, 0, 1.217 + lift, 0.138, 0.187],
    [0.04, 0, 1.401 + lift, 0.135, 0.211],
    [0.04, 0, 1.473 + lift, 0.102, 0.127],
    [0.04, 0, 1.49 + lift, 0.084, 0.093],
    [0.052, 0, 1.495 + lift, 0.046, 0.048],
  ]);
  if (id % 3 === 0 || (seated && id % 2 === 0)) {
    loft(jacket, [
      [-0.097, 0, 1.259 + lift, 0.021, 0.063],
      [-0.089, 0, 1.325 + lift, 0.081, 0.167],
      [-0.059, 0, 1.405 + lift, 0.103, 0.188],
      [-0.017, 0, 1.476 + lift, 0.109, 0.147],
      [0.026, 0, 1.492 + lift, 0.091, 0.111],
    ]);
  } else if (detailed) {
    loft(jacket, [
      [0.037, 0, 1.467 + lift, 0.107, 0.117],
      [0.046, 0, 1.496 + lift, 0.103, 0.107],
      [0.051, 0, 1.504 + lift, 0.063, 0.071],
    ]);
  }
  if (!seated && id % 5 !== 0) {
    loft(bag, [
      [-0.17, 0, 0.922 + lift, 0, 0],
      [-0.18, 0, 0.953 + lift, 0.098, 0.157],
      [-0.158, 0, 1.19 + lift, 0.11, 0.162],
      [-0.138, 0, 1.341 + lift, 0.089, 0.148],
      [-0.099, 0, 1.412 + lift, 0.06, 0.092],
      [-0.08, 0, 1.421 + lift, 0, 0],
    ]);
    if (detailed) {
      for (const side of [-1, 1])
        loft(bag, [
          [0.073, side * 0.153, 1.06 + lift, 0.022, 0.021],
          [0.129, side * 0.133, 1.319 + lift, 0.017, 0.024],
          [0.049, side * 0.129, 1.472 + lift, 0.04, 0.027],
          [-0.051, side * 0.115, 1.463 + lift, 0.065, 0.028],
          [-0.099, side * 0.091, 1.33 + lift, 0.024, 0.021],
        ]);
      loft(0x282e37, [
        [-0.239, 0, 0.958 + lift, 0, 0],
        [-0.254, 0, 0.978 + lift, 0.049, 0.123],
        [-0.243, 0, 1.118 + lift, 0.045, 0.128],
        [-0.243, 0, 1.133 + lift, 0.02, 0.109],
      ]);
      loft(0xb69b77, [
        [-0.268, 0, 1.22 + lift, 0.008, 0.035],
        [-0.265, 0, 1.269 + lift, 0.009, 0.034],
      ]);
    }
  }
  loft(skin, [
    [0.054, 0, 1.437 + lift, 0.061, 0.056],
    [0.067, 0, 1.56 + lift, 0.063, 0.056],
  ]);
  if (seated && layers?.faces?.length) {
    portrait(
      id,
      world,
      (a, b, c, color, lit, u, v, tex, closed) =>
        vertex(a, b, c, color, lit, u, v, tex, body.head, closed),
      layers,
    );
    return;
  }
  loft(skin, [
    [0.13, 0, 1.525 + lift, 0.034, 0.038],
    [0.102, 0, 1.568 + lift, 0.088, 0.074],
    [0.084, 0, 1.657 + lift, 0.108, 0.089],
    [0.077, 0, 1.717 + lift, 0.054, 0.04],
  ]);
  loft(hair, [
    [-0.007, 0, 1.531 + lift, 0, 0],
    [0.018, 0, 1.581 + lift, 0.074, 0.095],
    [0.048, 0, 1.65 + lift, 0.107, 0.099],
    [0.078, 0, 1.693 + lift, 0.128, 0.108],
    [0.066, 0, 1.752 + lift, 0.089, 0.086],
    [0.06, 0, 1.78 + lift, 0, 0],
  ]);
  if (detailed) {
    for (const side of [-1, 1]) {
      ellipsoid(skin, 0.072, side * 0.086, 1.606 + lift, 0.021, 0.014, 0.032);
      ellipsoid(0x3c3028, 0.183, side * 0.034, 1.636 + lift, 0.006, 0.011, 0.006);
    }
    ellipsoid(skin, 0.189, 0, 1.603 + lift, 0.019, 0.016, 0.026);
    if (id % 4 === 1) ellipsoid(hair, -0.056, 0, 1.451 + lift, 0.047, 0.067, 0.16);
    if (id % 4 === 2) ellipsoid(hair, -0.037, 0, 1.708 + lift, 0.068, 0.071, 0.064);
    if (id % 7 === 0) ellipsoid(0x3b4146, 0.053, 0, 1.734 + lift, 0.132, 0.115, 0.082);
  }
  if (seated) return;
  // Project a soft footprint down the light direction on the local slope.
  const length = sun[2] === 2 ? 0.29 : 1.55;
  const a = -sun[0] * length,
    b = -sun[1] * length;
  for (const [t, u] of [
    [-0.17, -0.22],
    [1.08, -0.22],
    [1.08, 0.22],
    [-0.17, -0.22],
    [1.08, 0.22],
    [-0.17, 0.22],
  ]) {
    const norm = Math.hypot(a, b),
      px = x + t * a - (u * b) / norm,
      py = y + t * b + (u * a) / norm;
    vertex(px, py, elevation(px, py) + 0.028, 0x404552, 1, t, u, 8);
  }
}

// Start just ahead of the busiest second on the outdoor approach. Only
// simulated replay events are used here, never the independent forecast.
export function arrivalStart(plan, routes) {
  const people = plan.people.filter((p) => p.target === "UB");
  if (!people.length) return null;
  let peak = 0,
    start = null;
  const end = Math.ceil(Math.max(...people.map((p) => p.arrival)));
  for (let t = 0; t <= end; t++) {
    const n = onSquare(people, routes, t).length;
    if (n > peak) {
      peak = n;
      start = Math.max(0, t - 3);
    }
  }
  return start;
}
