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
      d,
    });
  }
  return walkers;
}

// A simple articulated figure, built in metres in the direction of travel.
// Gait is a function of distance so pausing and seeking are deterministic.
export function student(vertex, person, elevation, sun, section) {
  const { x, y, id, angle, d } = person;
  const co = Math.cos(angle),
    si = Math.sin(angle),
    scale = 0.93 + ((id * 47) % 13) * 0.011;
  const z = elevation(x, y),
    phase = (d * 2 * Math.PI) / 1.49 + id;
  const lift = 0.034 * Math.sin(phase) ** 2;
  const jacket = [0x235786, 0x405e56, 0x9d462d, 0xc18939, 0x354963, 0x29466a, 0x668496][id % 7];
  const skin = [0xc78b66, 0xe3b48e, 0x8c5c43, 0xcf9676, 0xad7153][id % 5];
  const hair = [0x322624, 0x382a23, 0x211c1a, 0xb18a57][id % 4];
  const denim = id % 3 === 0 ? 0x505565 : 0x263346;
  const bag = id % 2 === 0 ? 0x242c38 : 0x554435;
  function world(a, b, h) {
    return [x + scale * (a * co - b * si), y + scale * (a * si + b * co), z + scale * h];
  }
  // Loft ellipses across the joints, with tapered sleeves and hems.
  function loft(color, rings) {
    let last;
    for (const [a, b, h, rx, ry] of rings) {
      const current = [];
      for (let i = 0; i < 8; i++) {
        const theta = (i * Math.PI) / 4;
        current.push(world(a + rx * Math.cos(theta), b + ry * Math.sin(theta), h));
      }
      if (last && section) section(color, last, current);
      else if (last)
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          for (const v of [last[i], last[j], current[i], current[i], last[j], current[j]])
            vertex(...v, color, 1);
        }
      last = current;
    }
  }
  for (const side of [-1, 1]) {
    const stride = side * Math.cos(phase);
    const swing = Math.max(0, side * Math.sin(phase));
    const ankle = 0.31 * stride - 0.1 * swing,
      h = 0.105 + 0.116 * swing;
    const knee = 0.15 * stride + 0.132 * swing + 0.04;
    const b = side * 0.095;
    loft(denim, [
      [ankle, b, h, 0.065, 0.059],
      [knee, b, 0.492 + lift, 0.082, 0.073],
      [0, b, 0.88 + lift, 0.111, 0.095],
    ]);
    loft(0x25272c, [
      [ankle + 0.05, b, h - 0.09, 0.147, 0.067],
      [ankle + 0.046, b, h - 0.05, 0.15, 0.068],
      [ankle, b, h + 0.014, 0.08, 0.063],
    ]);
    const arm = -0.205 * stride;
    loft(jacket, [
      [arm + 0.14, side * 0.244, 0.94 + lift, 0.051, 0.056],
      [arm * 0.62, side * 0.248, 1.139 + lift, 0.072, 0.077],
      [0.04, side * 0.182, 1.438 + lift, 0.103, 0.071],
      [0.04, side * 0.149, 1.478 + lift, 0.01, 0.01],
    ]);
    loft(skin, [
      [arm + 0.187, side * 0.241, 0.827 + lift, 0, 0],
      [arm + 0.17, side * 0.24, 0.872 + lift, 0.043, 0.039],
      [arm + 0.133, side * 0.244, 0.951 + lift, 0.041, 0.039],
    ]);
  }
  loft(jacket, [
    [0, 0, 0.78 + lift, 0.138, 0.184],
    [0.02, 0, 1.19 + lift, 0.128, 0.184],
    [0.046, 0, 1.4 + lift, 0.132, 0.209],
    [0.04, 0, 1.49 + lift, 0.084, 0.093],
  ]);
  loft(bag, [
    [-0.153, 0, 0.92 + lift, 0, 0],
    [-0.177, 0, 0.96 + lift, 0.095, 0.154],
    [-0.141, 0, 1.292 + lift, 0.09, 0.158],
    [-0.083, 0, 1.411 + lift, 0.061, 0.092],
    [-0.083, 0, 1.421 + lift, 0, 0],
  ]);
  loft(skin, [
    [0.065, 0, 1.435 + lift, 0.066, 0.059],
    [0.099, 0, 1.55 + lift, 0.094, 0.084],
    [0.084, 0, 1.654 + lift, 0.112, 0.091],
    [0.077, 0, 1.717 + lift, 0.054, 0.04],
  ]);
  loft(hair, [
    [-0.007, 0, 1.531 + lift, 0, 0],
    [0.018, 0, 1.58 + lift, 0.074, 0.095],
    [0.068, 0, 1.68 + lift, 0.128, 0.108],
    [0.066, 0, 1.755 + lift, 0.087, 0.085],
    [0.06, 0, 1.78 + lift, 0, 0],
  ]);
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
