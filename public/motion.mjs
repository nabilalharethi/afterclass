import { castShadows } from "./daylight.mjs";

// The same simulation instant must give the same pose, even after a seek.
// Part IDs are only stored with the reusable seated mesh, never in the map.
export const body = { fixed: 0, torso: 1, head: 2, sleeve: 3, palm: 4, finger: 5 };
const clip = (x) => Math.max(0, Math.min(1, x));
function ease(x) {
  x = clip(x);
  return x * x * (3 - 2 * x);
}

export function studyPose(id, time) {
  const phase = id * 2.39996;
  const breath = Math.sin(time * (1.45 + (id % 4) * 0.069) + phase);
  const cycle = (time + id * 2.61) % (9.4 + (id % 5) * 0.63);
  const reading = ease((cycle - 5.2) / 0.86) * (1 - ease((cycle - 7.3) / 1.24));
  const glance = Math.sin(phase + time * 0.77);
  // A fast close and more gradual reopening, with varying intervals.
  const beat =
    time * (0.214 + (id % 9) * 0.008) + id * 0.356 + 0.082 * Math.sin(time * 0.92 + phase);
  const elapsed = (beat - Math.floor(beat)) * 4;
  const blink = ease(elapsed / 0.085) * (1 - ease((elapsed - 0.11) / 0.145));
  const tilt = 0.042 * Math.sin(time * 1.42 + phase) - reading * 0.149 + 0.02 * breath;
  const yaw = 0.075 * glance + 0.092 * reading * Math.sign(Math.cos(id));
  const hands = [];
  for (const sign of [-1, 1]) {
    const beat = time * (2.27 + (id % 7) * 0.085) + sign * 0.235 + phase;
    const activity = (1 - reading) * ease((Math.cos(0.97 * beat) + 1.1) * 2.5);
    const taps = [];
    // Four offset keystrokes, with a shorter contact than release.
    for (let k = 0; k < 4; k++) {
      const t = (beat + [0, 2, 1, 3][k]) % 4;
      taps.push(activity * ease(t / 0.24) * (1 - ease((t - 0.31) / 0.38)));
    }
    hands.push({
      dx: 0.012 * Math.sin(0.99 * beat) + sign * 0.009 * reading,
      dy: 0.009 * Math.cos(beat * 1.31) - 0.014 * reading,
      lift: 0.002 + 0.0025 * Math.sin(beat * 3.14) * activity,
      taps,
    });
  }
  return {
    blink,
    hands,
    dx: 0.017 * Math.sin(phase + 0.81 * time) + reading * 0.022 * Math.sin(id),
    dy: 0.01 * breath + 0.012 * glance - reading * 0.058,
    dz: 0.0045 * breath + 0.009 * reading,
    cy: Math.cos(yaw),
    sy: Math.sin(yaw),
    c: Math.cos(tilt),
    s: Math.sin(tilt),
  };
}

export function poseRoom(scene, time) {
  if (scene.time === time) return false;
  scene.time = time;
  const out = scene.vertices,
    n = scene.normals;
  for (const { id, x, y, start, raw, parts, lids, normals } of scene.actors) {
    const p = studyPose(id, time);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      const j = i * 8,
        k = start + i * 9;
      let a = raw[j],
        b = raw[j + 1],
        z = raw[j + 2];
      if (part === body.head) {
        // Lids are curved strips attached to the face, under the glasses.
        const l = (i - lids.first) * 3;
        if (l >= 0 && l < lids.deltas.length) {
          a += p.blink * lids.deltas[l];
          b += p.blink * lids.deltas[l + 1];
          z += p.blink * lids.deltas[l + 2];
        }
        const f = (b - 0.14) * p.c + (z - 1.16) * p.s;
        z = 1.16 + (z - 1.16) * p.c - (b - 0.14) * p.s + p.dz;
        b = 0.14 + f * p.cy + a * p.sy + p.dy;
        a = a * p.cy - f * p.sy + p.dx;
        const u = i * 3,
          v = k / 3;
        const h = normals[u + 1] * p.c + normals[u + 2] * p.s;
        n[v] = normals[u] * p.cy - h * p.sy;
        n[v + 1] = h * p.cy + normals[u] * p.sy;
        n[v + 2] = normals[u + 2] * p.c - normals[u + 1] * p.s;
      } else {
        const reach = part === body.torso ? 0 : ease((b - 0.1) / 0.31);
        const lean = clip((z - 0.5) / 0.63) * (1 - reach);
        a += p.dx * lean;
        b += p.dy * lean;
        z += p.dz * lean;
        if (reach) {
          const hand = p.hands[raw[j] > 0 ? 0 : 1];
          a += hand.dx * reach;
          b += hand.dy * reach;
          z += hand.lift * reach;
          if (part >= body.finger) {
            const tap = hand.taps[part - body.finger];
            const tip = clip((raw[j + 1] - 0.46) / 0.067);
            z -= (0.0104 + hand.lift) * tap * tip;
            b -= 0.004 * tap * tip;
          }
        }
      }
      out[k] = x + a;
      out[k + 1] = y + b;
      out[k + 2] = z;
    }
  }
  castShadows(scene);
  return scene.actors.length > 0;
}
