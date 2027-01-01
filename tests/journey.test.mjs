import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, position, frame } from "../public/simulation.mjs";
import { seating } from "../public/interior.mjs";
import { walkingGroup } from "../public/walkers.mjs";
import { journeys, tracking, progress, equivalentTime, explanation } from "../public/journey.mjs";

const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data);
const run = compare(routes, defaults);

test("Student 31 takes the same walk to a different crowd", () => {
  const all = journeys(run, 31);
  const { coordinated, shared, nearest } = all;
  assert.equal(coordinated.depart, shared.depart);
  assert.equal(coordinated.arrival, shared.arrival);
  assert.equal(coordinated.o, "K");
  assert.equal(coordinated.metres, 276.2);
  assert.equal(nearest.metres, 215.8);
  assert.deepEqual(
    Object.values(all).map((p) => [p.target, p.ahead, p.free, p.seated, p.demand]),
    [
      ["UB", 53, 0, false, 96],
      ["G", 29, 0, false, 58],
      ["UB", 22, 13, true, 35],
    ],
  );
  assert.equal(coordinated.desk.name, "Lugnet");
  assert.equal(shared.desk, null);
  assert.ok(shared.fullAt < shared.arrival);
  assert.match(explanation(all, "coordinated").extra, /53 students/);
  assert.match(explanation(all, "coordinated").tradeoff, /60 m longer/);
  assert.equal(explanation(all, "nearest").tradeoff, "");
  assert.throws(() => journeys(run, 0), RangeError);
  assert.throws(() => journeys(run, 97), RangeError);
});

test("Every successful arrival has the exact newly occupied desk, with no duplicates", () => {
  for (const settings of [
    defaults,
    { ...defaults, load: "exam", closed: "G", follow: 25 },
    { ...defaults, load: "quiet", students: 35, origin: "D" },
  ]) {
    const experiment = compare(routes, settings);
    const used = new Set();
    for (let id = 1; id <= settings.students; id++) {
      const all = journeys(experiment, id);
      for (const p of Object.values(all)) {
        assert.notEqual(p.target, settings.closed);
        const plan = experiment.plans[p.policy];
        assert.equal(frame(plan, p.arrival).counts[p.target], Math.min(p.ahead + 1, p.capacity));
        assert.equal(!!p.desk, p.seated);
        if (!p.seated) continue;
        const { level, name, seat } = p.desk;
        const key = [p.policy, p.target, name, seat].join("/");
        assert.ok(!used.has(key));
        used.add(key);
        const state = (n) =>
          seating(p.target, p.capacity, n)[level].find((a) => a.name === name).states[seat];
        assert.equal(state(p.ahead), "open");
        assert.equal(state(p.ahead + 1), "new");
      }
    }
  }
});

test("Non-followers walk to the nearest open building even when other advice differs", () => {
  const all = journeys(
    compare(routes, { ...defaults, closed: "UB", follow: 0, students: 200 }),
    200,
  );
  for (const p of Object.values(all)) {
    assert.equal(p.follows, false);
    assert.equal(p.target, all.nearest.target);
    assert.equal(p.ahead, all.nearest.ahead);
    assert.equal(p.free, all.nearest.free);
    assert.match(explanation(all, p.policy).choice, /nearest open building/);
  }
  const only = journeys(compare(routes, { ...defaults, students: 1 }), 1);
  assert.ok(Object.values(only).every((p) => p.seated && p.ahead === 0 && p.free === p.capacity));
});

test("A tie for the last place uses solver order rather than counting earlier timestamps", () => {
  const arrivals = [1, 2].map((id) => ({ id, target: "UB", seated: id === 1, arrival: 5 }));
  const tie = { seats: { UB: 1 }, plans: { shared: { people: arrivals } } };
  assert.equal(journeys(tie, 1).shared.free, 1);
  assert.equal(journeys(tie, 2).shared.free, 0);
  assert.equal(journeys(tie, 2).shared.fullAt, 5);
});

test("Policy and student switching preserve progress and exact arrival boundaries", () => {
  const a = journeys(run, 31).coordinated;
  for (const b of [journeys(run, 31).nearest, journeys(run, 4).shared]) {
    assert.equal(equivalentTime(a, b, 0), 0);
    assert.equal(equivalentTime(a, b, a.depart), b.depart);
    assert.equal(equivalentTime(a, b, a.arrival), b.arrival);
    assert.equal(equivalentTime(a, b, run.duration), b.arrival);
    for (const f of [0.1, 0.5, 0.9]) {
      const t = a.depart + f * (a.arrival - a.depart);
      assert.ok(Math.abs(progress(b, equivalentTime(a, b, t)) - f) < 1e-10);
    }
  }
});

test("Camera follows all 15 routes, including endpoints, and rewinds exactly", () => {
  for (const route of Object.values(routes)) {
    for (let i = 0; i <= 100; i++) {
      const eye = tracking(route, i / 100);
      assert.deepEqual([eye.x, eye.y], position(route, i / 100));
      assert.ok(Number.isFinite(eye.angle));
      assert.deepEqual(eye, tracking(route, i / 100));
      const [x, y] = position(route, i / 100 + 0.001);
      assert.ok((eye.x - x) * Math.sin(eye.angle) + (eye.y - y) * Math.cos(eye.angle) >= -1e-7);
    }
  }
});

test("The first-person crowd excludes the camera owner and only shows active walkers", () => {
  const plan = run.plans.coordinated;
  const p = journeys(run, 31).coordinated;
  const t = 39;
  const eye = { ...tracking(routes.KUB, progress(p, t)), id: p.id };
  const group = walkingGroup(plan.people, routes, t, eye);
  assert.ok(group.length > 1);
  for (const a of group) {
    assert.notEqual(a.id, p.id);
    const walker = plan.people.find((x) => x.id === a.id);
    assert.ok(walker.depart <= t && walker.arrival > t);
  }
  assert.deepEqual(group, walkingGroup(plan.people, routes, t, eye));
  assert.deepEqual(walkingGroup(plan.people, routes, run.duration, eye), []);
});
