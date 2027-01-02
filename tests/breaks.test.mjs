import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, starts, stops, supply } from "../public/simulation.mjs";
import { forecaster, inputs } from "../public/forecast.mjs";
import { seating } from "../public/interior.mjs";
import { studyRoom, previewCamera, canStand } from "../public/rooms.mjs";
import {
  initialBreak,
  planBreak,
  validBreak,
  clock,
  bestSeats,
  lastOpening,
  previewSeats,
  paces,
} from "../public/breaks.mjs";

const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data),
  predict = forecaster(routes);
const run = compare(routes, defaults),
  cohort = inputs(run, defaults.policy),
  forecast = predict(cohort, true);
const plan = (settings = initialBreak) => planBreak(routes, run.seats, forecast, settings);
test("The break planner consumes the noon forecast without altering the API or cohort", () => {
  const ordinary = predict(cohort);
  for (const d of stops)
    for (const [i, { samples, ...summary }] of forecast[d].entries()) {
      assert.deepEqual(summary, ordinary[d][i]);
      assert.equal(samples.length, 256);
    }
  const before = JSON.stringify(run);
  const { best, rows } = plan();
  assert.equal(best.d, "UB");
  assert.equal(best.room.name, "Lugnet");
  assert.equal(best.hits, 256);
  assert.deepEqual([best.walkIn, best.study, best.leave, best.walkOut], [4, 22, 26, 2]);
  assert.equal(rows[1].hits, 82);
  assert.ok(rows[1].metres < best.metres);
  assert.equal(JSON.stringify(run), before);
  assert.equal(plan(initialBreak.with(1, "M")).best.d, "G");
  const alt = plan(initialBreak.with(6, "B"));
  assert.equal(alt.best.d, "UB");
  assert.equal(alt.selected.d, "B");
});
test("Walk rounding, safe departure and expected minutes hold across all building pairs", () => {
  for (const a of starts)
    for (const b of starts)
      for (const speed of paces) {
        const { rows, best } = plan([a, b, "45", "any", String(speed), "5", "auto"]);
        for (const row of rows) {
          assert.equal(row.walkIn, Math.ceil(routes[a + row.d].metres / speed));
          assert.equal(row.walkOut, Math.ceil(routes[b + row.d].metres / speed));
          assert.equal(row.study + row.walkIn, row.leave);
          assert.equal(row.leave + row.walkOut + 5, 45);
          assert.equal(row.expected, row.chance * row.study);
          assert.ok((best?.expected ?? 0) >= row.expected);
          assert.equal(1 - row.chance, forecast[row.d][row.walkIn * 12].full);
        }
      }
  assert.equal(clock(120), "14:00");
  assert.equal(clock(75), "13:15");
  assert.equal(plan(initialBreak.with(2, "5")).best, undefined);
});
test("A pair cannot straddle a row boundary or cross the central aisle", () => {
  assert.ok(lastOpening([-1, 1, 1, -1, -1, -1], 2) >= 0);
  assert.ok(lastOpening([1, 1, -1, -1, -1, -1], 2) < 0);
  assert.ok(lastOpening([-1, -1, 1, 1, -1, -1], 2) < 0);
  assert.deepEqual(bestSeats([-1, 1, 1, 0, -1, -1], 2), [1, 2]);
  const { best } = plan(initialBreak.with(3, "pair"));
  assert.equal(best.room.name, "Entrén");
  assert.equal(best.hits, 208);
  const room = studyRoom(run.plans.coordinated, best.d, best.room.index, 240);
  room.suggested = previewSeats(room.desks, 2);
  assert.deepEqual(room.suggested, [1, 2]);
  const cam = previewCamera(room);
  assert.ok(canStand(room, cam.x, cam.y));
  assert.equal(
    previewSeats(studyRoom(run.plans.coordinated, best.d, best.room.index, 300).desks, 2).length,
    0,
  );
});
test("Every forecast cutoff agrees with actual room geometry at every occupancy", () => {
  for (const load of ["exam", "typical", "quiet"]) {
    const seats = supply({ ...defaults, load });
    const sim = compare(routes, { ...defaults, load }).plans.coordinated;
    for (const d of stops) {
      const orders = seating(d, seats[d], 0).flat();
      for (let taken = 0; taken <= seats[d]; taken++) {
        const areas = seating(d, seats[d], taken).flat();
        for (const [i, area] of areas.entries()) {
          const room = studyRoom(sim, d, i, 0);
          room.desks.forEach((p, j) => (p.state = area.states[j]));
          for (const group of [1, 2, 3]) {
            const adjacent = room.desks.some((a, j) =>
              room.desks
                .slice(j + 1)
                .some(
                  (b) =>
                    a.state === "open" &&
                    b.state === "open" &&
                    a.y === b.y &&
                    Math.abs(a.x - b.x) < 1.4,
                ),
            );
            const fits = group === 2 ? adjacent : area.free >= group;
            assert.equal(taken <= lastOpening(orders[i].order, group), fits);
            room.suggested = previewSeats(room.desks, group);
            assert.equal(room.suggested.length, fits ? group : 0);
            const c = previewCamera(room);
            assert.ok(canStand(room, c.x, c.y));
          }
        }
      }
    }
  }
});
test("Closed, crowded and unmatched rooms never silently relax preferences", () => {
  const closed = compare(routes, { ...defaults, closed: "UB" });
  const fc = predict(inputs(closed, "coordinated"), true);
  for (const need of ["quiet", "silent", "pair", "three"]) {
    const args = initialBreak.with(3, need);
    const result = planBreak(routes, closed.seats, fc, args);
    assert.equal(result.best, undefined);
    assert.deepEqual(
      result.rows.map((r) => r.reason),
      ["Closed", "No matching area", "No matching area"],
    );
  }
  assert.equal(plan(initialBreak.with(3, "three")).best, undefined);
  assert.equal(plan(initialBreak.with(3, "silent")).best.room.kind, "Silent");
  assert.ok(["Quiet", "Silent"].includes(plan(initialBreak.with(3, "quiet")).best.room.kind));
});
test("Planner links accept only the documented controls", () => {
  assert.ok(validBreak(initialBreak));
  for (const [k, v] of ["X", "UB", "005", "constructor", "1", "-1", "<script>"].entries()) {
    const args = initialBreak.with(k, v);
    assert.equal(validBreak(args), false);
    assert.throws(() => plan(args));
  }
  assert.equal(validBreak([...initialBreak, "extra"]), false);
  assert.equal(validBreak(null), false);
});
