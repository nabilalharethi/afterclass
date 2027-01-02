import { layouts, seating } from "./interior.mjs";

export const roomNames = (d) => layouts[d].flat().map(([name]) => name);
export const depth = 9.6,
  ceiling = 3.55;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Two rows face the windows. The order matches the cutaway, where row zero
// is by the windows. IDs come from the actual arrivals, including tie breaks.
export function studyRoom(plan, d, index, time) {
  const capacity = plan.totals[d].capacity;
  const arrived = plan.people.filter((p) => p.target === d && p.seated && p.arrival <= time);
  const a = seating(d, capacity, arrived.length).flat()[index];
  const cols = a.states.length / 2,
    half = 1.94 + cols * 0.695;
  const obstacles = [];
  const desks = a.states.map((state, i) => {
    const col = i % cols;
    const x =
      (col - Math.floor(cols / 2) + 0.5) * 1.39 + (col < Math.floor(cols / 2) ? -0.72 : 0.72);
    const y = i < cols ? 6.62 : 3.18;
    obstacles.push([x - 0.68, y - 1.11, x + 0.68, y + 0.4]);
    return { x, y, state, id: state === "new" ? arrived[a.order[i]].id : null };
  });
  // Side stacks, wall panels, low window radiator and planters.
  obstacles.push(
    [-half, 0.35, -half + 0.44, depth - 0.5],
    [half - 0.16, 0, half, depth],
    [-half, depth - 0.26, half, depth],
    [-half, depth - 1.34, -half + 1.36, depth],
    [half - 1.36, depth - 1.34, half, depth],
  );
  return {
    d,
    index,
    name: a.name,
    kind: a.kind,
    free: a.free,
    closed: capacity === 0,
    desks,
    half,
    obstacles,
  };
}

export function canStand(room, x, y) {
  const r = 0.22;
  return (
    Math.abs(x) < room.half - r &&
    y > r &&
    y < depth - r &&
    !room.obstacles.some(([l, b, u, t]) => x > l - r && x < u + r && y > b - r && y < t + r)
  );
}
export function approach(room, seat = -1, view = false) {
  if (seat < 0) return { x: room.half - 1.18, y: 0.58, yaw: -0.76, pitch: -0.13 };
  const { x, y } = room.desks[seat];
  const side = Math.sign(x) || 1;
  if (view === "typing")
    return {
      x: x - side * 1.28,
      y: y - 1.36,
      yaw: side * 0.868,
      pitch: -0.442,
      lens: 3.8,
    };
  if (view === "close")
    return {
      x: x - side * 0.54,
      y: y + 0.73,
      yaw: Math.PI - side * 0.404,
      pitch: -0.27,
      lens: 2.45,
    };
  if (view)
    return {
      x: x - side * 0.64,
      y: y + 0.79,
      yaw: Math.PI - side * 0.433,
      pitch: -0.384,
      lens: 1.56,
    };
  return { x: x - side * 0.86, y: y - 2.56, yaw: side * 0.427, pitch: -0.32 };
}
// Stand in the aisle behind the proposed desks. Show both rows from
// the entrance when the suggested group is spread across the room.
export function previewCamera(room) {
  const seats = room.suggested?.map((i) => room.desks[i]) ?? [];
  if (!seats.length || seats.some((p) => p.y !== seats[0].y)) return approach(room);
  if (seats.length === 1) return approach(room, room.suggested[0]);
  const x = seats.reduce((s, p) => s + p.x, 0) / seats.length;
  const cam = {
    x: x * 0.83,
    y: seats[0].y - 2.67,
    yaw: Math.atan2(x * 0.17, 2.1),
    pitch: -0.42,
    lens: 0.91,
  };
  return canStand(room, cam.x, cam.y) ? cam : approach(room);
}
export function stepCamera(room, cam, right, forward) {
  const co = Math.cos(cam.yaw),
    si = Math.sin(cam.yaw);
  const count = Math.ceil(Math.hypot(right, forward) / 0.08) || 1;
  const dx = (co * right + si * forward) / count,
    dy = (co * forward - si * right) / count;
  for (let i = 0; i < count; i++) {
    if (canStand(room, cam.x + dx, cam.y)) cam.x += dx;
    if (canStand(room, cam.x, cam.y + dy)) cam.y += dy;
  }
}
