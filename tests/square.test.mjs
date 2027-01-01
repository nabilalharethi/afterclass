import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, position, frame } from "../public/simulation.mjs";
import { libraryPoint } from "../public/architecture.mjs";
import { camera, elevation, tile } from "../public/model.mjs";
import { onSquare, arrivalStart, student } from "../public/walkers.mjs";

const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data);
const z = elevation(data.grid);
const run = compare(routes, defaults);

test("Library façade meets the two mapped corners and has finite glazing and roof geometry", () => {
  const block = data.blocks.find((b) => b[3] === 5);
  assert.deepEqual(libraryPoint(0, 0), block[4].slice(-2));
  assert.deepEqual(libraryPoint(48, 0), block[4].slice(0, 2));
  const mesh = tile([block], z);
  assert.equal(mesh.length % 27, 0);
  assert.ok(mesh.every(Number.isFinite));
  const kinds = new Set(mesh.filter((_, i) => i % 9 === 8));
  for (const k of [4, 5, 6]) assert.ok(kinds.has(k));
});

test("Every mapped building produces complete triangle data, including courtyard rings", () => {
  const mesh = tile(data.blocks, z);
  assert.equal(mesh.length % 27, 0);
  assert.ok(mesh.every(Number.isFinite));
  for (let i = 8; i < mesh.length; i += 27) {
    assert.equal(mesh[i], mesh[i + 9]);
    assert.equal(mesh[i], mesh[i + 18]);
  }
});

test("Both plaza cameras frame their target and preserve perspective on narrow screens", () => {
  for (const [w, h] of [
    [320, 400],
    [1120, 720],
  ])
    for (const tilt of [1.518, 1.7]) {
      const c = {
        square: true,
        x: 6617,
        y: 7727,
        span: 61 * Math.min(1, w / h),
        tilt,
        angle: -0.3,
      };
      const cam = camera(w, h, c, z);
      assert.deepEqual(cam.project(c.x, c.y, cam.z0), [w / 2, h / 2]);
      for (const p of [
        [6617, 7727],
        [6639, 7730],
      ])
        assert.ok(cam.project(...p).every(Number.isFinite));
      const [x, y] = cam.project(6617, 7727, cam.z0 + 8);
      assert.ok(x > 0 && x < w && y > 0 && y < h);
    }
});

test("The campus camera still maps screen points back to the terrain", () => {
  const cam = camera(960, 640, { x: 6650, y: 7788, angle: -0.24, tilt: 0.89, span: 535 }, z);
  for (const [x, y] of [
    [6617, 7727],
    [6659, 7791],
    [6703, 7702],
  ]) {
    const [u, v] = cam.ground(...cam.project(x, y));
    assert.ok(Math.hypot(u - x, v - y) < 0.01);
  }
});

test("The walking replay finds the first peak in each plan, independent of forecast values", () => {
  for (const plan of Object.values(run.plans)) {
    const counts = Array.from(
      { length: run.duration + 1 },
      (_, t) => onSquare(plan.people, routes, t).length,
    );
    assert.equal(arrivalStart(plan, routes), Math.max(0, counts.indexOf(Math.max(...counts)) - 3));
  }
  assert.equal(arrivalStart(run.plans.coordinated, routes), 39);
  // At 40 seconds all 16 active H → UB walks are on the approach.
  // Students from K are still too far away to be visible here.
  const people = run.plans.coordinated.people;
  const fromH = people.filter(
    (p) => p.o === "H" && p.target === "UB" && p.depart <= 40 && p.arrival > 40,
  );
  assert.equal(fromH.length, 16);
  assert.deepEqual(
    onSquare(people, routes, 40).map((p) => p.id),
    fromH.map((p) => p.id),
  );
});

test("The shortcut disappears when the library is closed or receives no students", () => {
  for (const settings of [{ closed: "UB" }, { origin: "M", follow: 0 }]) {
    const plan = compare(routes, { ...defaults, ...settings }).plans.coordinated;
    assert.equal(plan.totals.UB.sent, 0);
    assert.equal(arrivalStart(plan, routes), null);
    assert.deepEqual(onSquare(plan.people, routes, 40), []);
  }
});

test("Only active library walkers appear, within their lanes and never after arrival", () => {
  for (const plan of Object.values(run.plans)) {
    const people = new Map(plan.people.map((p) => [p.id, p]));
    for (let t = 0; t <= run.duration; t += 2) {
      const shown = onSquare(plan.people, routes, t);
      assert.ok(shown.length <= frame(plan, t).walking);
      assert.equal(new Set(shown.map((p) => p.id)).size, shown.length);
      for (const w of shown) {
        const p = people.get(w.id);
        assert.equal(p.target, "UB");
        assert.ok(p.depart <= t && t < p.arrival);
        const [u, v] = position(routes[p.o + "UB"], (t - p.depart) / (p.arrival - p.depart));
        assert.ok(Math.hypot(w.x - u, w.y - v) <= 0.826);
      }
    }
    for (const p of plan.people.filter((p) => p.target === "UB")) {
      assert.equal(onSquare([p], routes, p.arrival - 0.001).length, 1);
      assert.equal(onSquare([p], routes, p.arrival).length, 0);
    }
  }
});

test("Rewinding reproduces each articulated pose without changing the solver", () => {
  const plan = run.plans.coordinated;
  const before = structuredClone(plan);
  function vertices(time) {
    const points = [];
    for (const p of onSquare(plan.people, routes, time))
      student((...v) => points.push(...v), p, z, [-0.64, 0.86, 0]);
    assert.ok(points.length > 0 && points.every(Number.isFinite));
    return points;
  }
  const first = vertices(40);
  assert.notDeepEqual(first, vertices(40.2));
  assert.deepEqual(first, vertices(40));
  assert.deepEqual(before, plan);
});

test("Fixed camera and animated projection align after portrait and wide crops", async () => {
  const { fitBackdrop } = await import("../public/fixed.mjs");
  const c = { square: true, x: 6617, y: 7727, span: 61, tilt: 1.7, angle: -0.3 };
  const source = camera(1415, 1080, c, z);
  for (const [w, h] of [
    [320, 420],
    [1150, 600],
    [420, 420],
  ]) {
    const fit = fitBackdrop(w, h, 1415 / 1080);
    const target = camera(w, h, { ...c, span: fit.span }, z);
    for (const [x, y] of [
      [6617, 7727],
      [6639, 7730],
      [6627, 7731],
      [6625, 7756],
    ]) {
      const [u, v] = source.project(x, y),
        [a, b] = target.project(x, y);
      assert.ok(Math.abs(a - (fit.x + (u * fit.width) / 1415)) < 1e-7);
      assert.ok(Math.abs(b - (fit.y + (v * fit.height) / 1080)) < 1e-7);
    }
  }
});
test("Fixed view draws the same body sections as the WebGL mesh", () => {
  const figure = onSquare(run.plans.coordinated.people, routes, 40)[0];
  const sun = [-1.83, 0.92, 1];
  const mesh = [],
    rings = [];
  student((a, b, c) => mesh.push([a, b, c]), figure, z, sun);
  student(
    () => {},
    figure,
    z,
    sun,
    (_, a, b) => rings.push([a, b]),
  );
  const surface = rings.flatMap(([a, b]) =>
    a.flatMap((p, i) => {
      const j = (i + 1) % a.length;
      return [p, a[j], b[i], b[i], a[j], b[j]];
    }),
  );
  assert.deepEqual(surface, mesh.slice(0, -6));
});
