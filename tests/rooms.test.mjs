import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, stops, frame } from "../public/simulation.mjs";
import { journeys } from "../public/journey.mjs";
import { approach, canStand, stepCamera, studyRoom, depth, roomNames } from "../public/rooms.mjs";
import { roomScene } from "../public/roomscene.mjs";
import { roomRenderer, size } from "../public/raster.mjs";

const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data);
const run = compare(routes, defaults);
function rooms(plan, time, building) {
  return roomNames(building).map((_, i) => studyRoom(plan, building, i, time));
}
const all = stops.flatMap((d) => rooms(run.plans.coordinated, 228, d));

test("Each of 120 desk viewpoints in 15 rooms is reachable on foot from the entrance", () => {
  assert.equal(all.length, 15);
  assert.equal(all.flatMap((r) => r.desks).length, 120);
  for (const room of all) {
    for (const [i, desk] of room.desks.entries()) {
      const cam = approach(room);
      const target = approach(room, i);
      assert.ok(canStand(room, cam.x, cam.y));
      assert.ok(canStand(room, target.x, target.y));
      assert.ok(!canStand(room, desk.x, desk.y));
      cam.yaw = 0;
      stepCamera(room, cam, -cam.x, 0);
      stepCamera(room, cam, 0, target.y - cam.y);
      stepCamera(room, cam, target.x - cam.x, 0);
      assert.ok(Math.hypot(cam.x - target.x, cam.y - target.y) < 1e-8, room.name + " " + i);
    }
  }
});

test("Even large movements stop at the desks, stacks, windows and walls", () => {
  for (const room of all) {
    const cam = { x: room.desks[0].x, y: 0.6, yaw: 0 };
    stepCamera(room, cam, 0, 20);
    assert.ok(cam.y > 1.7 && cam.y < 1.9);
    stepCamera(room, cam, 0, -20);
    assert.ok(cam.y > 0.21 && cam.y < 0.31);
    cam.x = 0;
    stepCamera(room, cam, 0, 20);
    assert.ok(cam.y > depth - 0.6 && cam.y < depth - 0.45);
    cam.y = 4.5;
    stepCamera(room, cam, -20, 0);
    assert.ok(cam.x > -room.half + 0.65 && cam.x < -room.half + 0.75);
    stepCamera(room, cam, 20, 0);
    assert.ok(canStand(room, cam.x, cam.y));
    assert.ok(cam.x < room.half - 0.37 && cam.x > room.half - 0.47);
  }
});

test("Room counts and IDs match the simulation across settings, plans, closures and rewinds", () => {
  for (const settings of [
    defaults,
    { ...defaults, students: 200, closed: "B", load: "exam", follow: 25 },
    { ...defaults, load: "quiet", students: 35, origin: "D" },
  ]) {
    const experiment = compare(routes, settings);
    for (const [policy, plan] of Object.entries(experiment.plans)) {
      for (const t of [0, 85, 228, experiment.duration, 90, 0]) {
        for (const d of stops) {
          const areas = rooms(plan, t, d);
          const desks = areas.flatMap((a) => a.desks);
          const taken = frame(plan, t).counts[d];
          const assigned = plan.people.filter((p) => p.target === d && p.seated && p.arrival <= t);
          assert.equal(
            areas.reduce((n, a) => n + a.free, 0),
            plan.totals[d].capacity - taken,
          );
          assert.equal(desks.filter((p) => p.state === "new").length, taken);
          assert.deepEqual(
            desks
              .filter((p) => p.id != null)
              .map((p) => p.id)
              .sort(),
            assigned.map((p) => p.id).sort(),
          );
          if (settings.closed === d)
            assert.ok(areas.every((a) => a.closed && a.desks.every((p) => p.state === "closed")));
          for (const p of assigned) {
            const desk = journeys(experiment, p.id)[policy].desk;
            assert.equal(areas.find((a) => a.name === desk.name).desks[desk.seat].id, p.id);
          }
        }
      }
    }
  }
});

test("A replay opens #31's exact chair at arrival, then frees it on rewind", () => {
  const p = journeys(run, 31).coordinated;
  const at = (t) => studyRoom(run.plans.coordinated, "UB", 0, t);
  const a = at(p.arrival);
  assert.equal(a.name, p.desk.name);
  assert.equal(a.desks[p.desk.seat].id, 31);
  assert.equal(a.free, 4);
  const b = at(p.arrival - 0.00001);
  assert.equal(b.desks[p.desk.seat].state, "open");
  assert.equal(b.free, 5);
  assert.deepEqual(a, at(p.arrival));
});

test("The shared scene contains finite triangles with valid material indices in every light", () => {
  const keys = "white oak used empty floor ceiling felt books wall sky sign display art".split(" ");
  const textures = { maps: keys, ...Object.fromEntries(keys.map((k, i) => [k, i])) };
  for (const light of ["warm", "evening", "day"]) {
    const { vertices, maps } = roomScene(all[0], textures, light, 2);
    assert.ok(vertices.length > 27000);
    assert.equal(vertices.length % 27, 0);
    assert.ok(vertices.every(Number.isFinite));
    for (let i = 8; i < vertices.length; i += 27) {
      assert.ok(
        maps[vertices[i]] && vertices[i] === vertices[i + 9] && vertices[i] === vertices[i + 18],
      );
    }
  }
});

test("Software projection clips triangles at the camera and keeps the nearest visible face", (t) => {
  const previous = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 1;
  t.after(() => {
    if (previous === undefined) delete globalThis.devicePixelRatio;
    else globalThis.devicePixelRatio = previous;
  });
  let pixels;
  const ctx = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (image) => {
      pixels = image.data;
    },
  };
  const render = roomRenderer({
    clientWidth: 64,
    clientHeight: 64,
    getContext: (n) => (n === "2d" ? ctx : null),
  });
  const maps = [new Uint8ClampedArray(size * size * 4).fill(255)];
  const triangle = (distance, color, tip = distance) => [
    -1,
    distance,
    0.6,
    ...color,
    0,
    0,
    0,
    1,
    distance,
    0.6,
    ...color,
    1,
    0,
    0,
    0,
    tip,
    2.6,
    ...color,
    0.5,
    1,
    0,
  ];
  function sample(...faces) {
    render({ maps, vertices: new Float32Array(faces.flat()) }, { x: 0, y: 0, yaw: 0, pitch: 0 });
    const start = (32 * 64 + 32) * 4;
    return [...pixels.slice(start, start + 3)];
  }
  const near = triangle(1, [0, 1, 0]),
    far = triangle(4, [1, 0, 0]);
  assert.deepEqual(sample(near, far), [0, 255, 0]);
  assert.deepEqual(sample(far, near), [0, 255, 0]);
  assert.deepEqual(sample(triangle(-1, [1, 0, 0])), [255, 255, 255]);
  assert.deepEqual(sample(triangle(2, [0, 0, 1], -0.1), far), [0, 0, 255]);
});
