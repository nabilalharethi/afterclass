import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, stops, frame } from "../public/simulation.mjs";
import { journeys } from "../public/journey.mjs";
import { approach, canStand, stepCamera, studyRoom, depth, roomNames } from "../public/rooms.mjs";
import { roomScene } from "../public/roomscene.mjs";
import { roomRenderer, size } from "../public/raster.mjs";
import { illumination, windowDepth, visibility } from "../public/daylight.mjs";
import { features, portrait } from "../public/portrait.mjs";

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
  const keys =
    "white oak used empty floor ceiling felt books wall sky sign display art metal lamp knit hair f0 f1 f2 f3".split(
      " ",
    );
  const textures = {
    maps: keys,
    faces: [17, 18, 19, 20],
    ...Object.fromEntries(keys.map((k, i) => [k, i])),
  };
  for (const light of ["warm", "evening", "day"]) {
    const { vertices, maps, normals } = roomScene(all[0], textures, light, 2);
    assert.ok(vertices.length > 27000);
    assert.equal(vertices.length % 27, 0);
    assert.ok(vertices.every(Number.isFinite));
    assert.equal(normals.length, vertices.length / 3);
    assert.ok(normals.every(Number.isFinite));
    assert.ok(normals.some((n) => Math.abs(n) > 0.7));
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

test("All 120 opposite viewpoints are clear of obstacles and face the occupied chair", () => {
  for (const room of all)
    for (const [index, p] of room.desks.entries()) {
      const cam = approach(room, index, true);
      assert.ok(canStand(room, cam.x, cam.y));
      const dx = p.x - cam.x,
        dy = p.y - 0.73 - cam.y;
      const forward = (Math.sin(cam.yaw) * dx + Math.cos(cam.yaw) * dy) / Math.hypot(dx, dy);
      assert.ok(forward > 0.99 && cam.pitch < 0 && cam.lens > 1);
    }
});

test("An occluder blocks sunlight only behind it in the light direction", () => {
  const slope = [0.4, 0.248],
    half = 5;
  const vertex = (x, y, z, t = 0) => [x, y, z, 1, 1, 1, 0, 0, t];
  const band = [...vertex(-1, 8, 0.6), ...vertex(1, 8, 0.6), ...vertex(0, 8, 2.4)];
  const sheet = new Float32Array(band);
  const field = windowDepth(sheet, slope, half, 9);
  const light = { field, half, slope };
  assert.equal(visibility(light, -0.4, 7, 1.1 - 0.248), 0);
  assert.equal(visibility(light, 0, 8, 1.1), 1);
  assert.equal(visibility(light, 0.4, 9, 1.1 + 0.248), 1);
  assert.equal(visibility(light, -2, 7, 1.1), 1);
  assert.equal(visibility(light, 8, 6, 1), 0);
  assert.equal(visibility(light, 0, 6, 4), 0);
  assert.deepEqual(field, windowDepth(sheet, slope, half, 9));
  assert.equal(
    visibility({ ...light, field: windowDepth(sheet, slope, half, 0) }, -0.4, 7, 1.1 - 0.248),
    1,
  );
});
test("Lighting presets respect roughness, metallic and emission values and remove direct sun at night", () => {
  const m = { maps: [0, 1, 2, 3, 4], oak: 0, metal: 1, knit: 2, display: 3, lamp: 4 };
  const room = { half: 5 };
  const warm = illumination([], m, room, "warm"),
    day = illumination([], m, room, "day"),
    night = illumination([], m, room, "evening");
  assert.ok(warm.slope[1] < day.slope[1]);
  assert.equal(night.field, null);
  assert.equal(visibility(night, 0, 7, 1), 0);
  assert.ok(day.surfaces[0] < day.surfaces[8]);
  assert.ok(day.surfaces[5] > 0.7);
  assert.equal(day.surfaces[18], 1);
  assert.ok(day.surfaces[14] > 0.9);
});

test("The four fictional portraits use finite, repeatable 3D surfaces and valid texture coordinates", () => {
  const layer = { hair: 1, metal: 2, faces: [3, 4, 5, 6] };
  const used = new Set();
  for (const id of [1, 2, 3, 4, 31, 77, 92, 200]) {
    const face = layer.faces[features(id).index];
    const draw = () => {
      const result = [];
      portrait(
        id,
        (x, y, z) => [x, y, z],
        (x, y, z, col, lit, u, v, tex) => {
          if (tex >= 3) {
            assert.equal(tex, face);
            assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
            used.add(tex);
            result.push(x, y, z);
          }
        },
        layer,
      );
      return result;
    };
    const front = draw();
    assert.ok(front.length > 1000 && front.every(Number.isFinite));
    assert.deepEqual(front, draw());
    const depth = front.filter((_, k) => k % 3 === 0);
    assert.ok(Math.max(...depth) - Math.min(...depth) > 0.08);
  }
  assert.equal(used.size, 4);
});
