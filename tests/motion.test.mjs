import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, stops } from "../public/simulation.mjs";
import { approach, canStand, studyRoom, roomNames } from "../public/rooms.mjs";
import { roomScene } from "../public/roomscene.mjs";
import { body, poseRoom, studyPose } from "../public/motion.mjs";
import { windowDepth } from "../public/daylight.mjs";

const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const plan = compare(network(data), defaults).plans.coordinated;
const room = studyRoom(plan, "UB", 0, 228);
const keys =
  "white oak used empty floor ceiling felt books wall sky sign display art metal lamp knit hair f0 f1 f2 f3".split(
    " ",
  );
const textures = {
  maps: keys,
  faces: [17, 18, 19, 20],
  ...Object.fromEntries(keys.map((k, i) => [k, i])),
};

test("All 120 keyboard cameras stand clear of furniture and aim at the keys", () => {
  let count = 0;
  for (const d of stops)
    for (const i of roomNames(d).keys()) {
      const r = studyRoom(plan, d, i, 228);
      for (const [j, p] of r.desks.entries()) {
        const c = approach(r, j, "typing");
        assert.ok(canStand(r, c.x, c.y), r.name + " " + j);
        const x = p.x - c.x,
          y = p.y - 0.22 - c.y;
        const forward = x * Math.sin(c.yaw) + y * Math.cos(c.yaw);
        assert.ok(forward / Math.hypot(x, y) > 0.999);
        assert.ok(Math.abs(1.59 + forward * Math.tan(c.pitch) - 0.78) < 0.05);
        count++;
      }
    }
  assert.equal(count, 120);
});

test("Hands alternate, pause for reading and blink timing varies between students", () => {
  const keys = new Set(),
    closed = new Set();
  for (let i = 0; i < 600; i++) {
    const p = studyPose(31, 228 + i / 60);
    if (p.blink > 0.95) closed.add(i);
    for (const [side, h] of p.hands.entries()) {
      h.taps.forEach((v, k) => {
        assert.ok(v >= 0 && v <= 1);
        if (v > 0.9) keys.add(4 * side + k);
      });
    }
  }
  assert.equal(keys.size, 8);
  assert.ok(closed.size > 1 && closed.size < 30);
  assert.ok(studyPose(31, 232).blink > 0.9);
  assert.notDeepEqual(studyPose(31, 232), studyPose(32, 232));
  for (const t of [236.1, 236.5, 237, 237.3])
    assert.ok(studyPose(31, t).hands.every((h) => h.taps.every((t) => t === 0)));
});

test("Seeking restores every vertex, normal and shadow, including the moving lids and fingers", () => {
  const scene = roomScene(room, textures, "warm", 5);
  assert.equal(scene.actors.length, 8);
  const a = scene.actors.find((a) => a.id === 31);
  assert.ok(a && a.lids.deltas.length > 0);
  assert.ok(poseRoom(scene, 228));
  const saved = scene.vertices.slice(),
    normals = scene.normals.slice(),
    shadow = scene.light.field.slice();
  assert.equal(poseRoom(scene, 228), false);
  assert.ok(poseRoom(scene, 232));
  const moved = new Set();
  for (let i = 0; i < a.parts.length; i++) {
    const j = a.start + i * 9;
    if (
      saved[j] !== scene.vertices[j] ||
      saved[j + 1] !== scene.vertices[j + 1] ||
      saved[j + 2] !== scene.vertices[j + 2]
    )
      moved.add(a.parts[i]);
  }
  assert.ok(!moved.has(body.fixed));
  for (const part of [body.head, body.torso, body.sleeve, body.palm, 5, 6, 7, 8])
    assert.ok(moved.has(part));
  const exact = (a, b) =>
    Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
      Buffer.from(b.buffer, b.byteOffset, b.byteLength),
    );
  assert.ok(!exact(shadow, scene.light.field));
  assert.ok(
    exact(
      scene.light.field,
      windowDepth(scene.vertices, scene.light.slope, room.half, textures.sky),
    ),
  );
  assert.ok(scene.vertices.every(Number.isFinite));
  poseRoom(scene, 236.125);
  poseRoom(scene, 228);
  assert.ok(exact(scene.vertices, saved));
  assert.ok(exact(scene.normals, normals));
  assert.ok(exact(scene.light.field, shadow));
});

test("An empty closed room needs no animation and evening skips the shadow pass", () => {
  const closed = studyRoom(
    { ...plan, totals: { ...plan.totals, UB: { capacity: 0 } }, people: [] },
    "UB",
    0,
    228,
  );
  const scene = roomScene(closed, textures, "day");
  assert.equal(poseRoom(scene, 228), false);
  const night = roomScene(room, textures, "evening");
  assert.ok(poseRoom(night, 228.1));
  assert.equal(night.light.field, null);
});
