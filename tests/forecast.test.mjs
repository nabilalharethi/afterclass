import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { compare, defaults, frame, network, stops, policies } from "../public/simulation.mjs";
import {
  trainingWalks,
  fit,
  forecaster,
  inputs,
  forecastAt,
  horizon,
  step,
  trials,
} from "../public/forecast.mjs";
import { layouts, seating } from "../public/interior.mjs";
const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data),
  predict = forecaster(routes);
test("learns an empirical travel-time distribution from the closest distances", () => {
  const examples = [
    { metres: 70, seconds: 84 },
    { metres: 20, seconds: 40 },
    { metres: 90, seconds: 130 },
  ];
  const nearest = fit(examples, 2);
  assert.deepEqual(nearest(67), [84, 130]);
  assert.deepEqual(nearest(21), [40, 84]);
  assert.throws(() => fit(examples, 0));
  assert.throws(() => fit(examples, 4));
  assert.throws(() => fit([{ metres: 1, seconds: -20 }], 1));
  assert.throws(() => nearest(NaN));
  const training = trainingWalks();
  assert.equal(training.length, 4096);
  assert.deepEqual(training, trainingWalks());
  assert.ok(Object.values(routes).every(({ metres }) => metres >= 20 && metres <= 400));
});
test("noon inputs exclude arrival times, outcomes, ordering and individual adoption", () => {
  const run = compare(routes, { ...defaults, follow: 50 });
  const sanitized = inputs(run, "coordinated");
  const expected = predict(sanitized);
  run.plans.coordinated.people
    .reverse()
    .forEach((p) =>
      Object.assign(p, {
        arrival: 0,
        depart: 0,
        seated: false,
        metres: 0,
        target: "UB",
        follows: true,
      }),
    );
  assert.deepEqual(Object.keys(sanitized.advice[0]), ["id", "o", "advice"]);
  assert.deepEqual(inputs(run, "coordinated"), sanitized);
  assert.deepEqual(predict(inputs(run, "coordinated")), expected);
});
test("forecast quantiles and full probabilities are bounded and non-decreasing", () => {
  for (const settings of [
    defaults,
    { ...defaults, origin: "K", students: 200, load: "exam", closed: "G", follow: 50 },
    { ...defaults, students: 1, follow: 0, load: "quiet", closed: "UB" },
  ]) {
    const run = compare(routes, settings);
    assert.ok(run.duration <= horizon);
    for (const key in policies) {
      const prediction = predict(inputs(run, key));
      const last = frame(run.plans[key], run.duration).counts;
      for (const d of stops) {
        const series = prediction[d],
          cap = run.seats[d];
        assert.equal(series.length, horizon / step + 1);
        assert.equal(series[0].high, 0);
        assert.equal(forecastAt(series, -5), series[0]);
        assert.equal(forecastAt(series, step * 2 - 0.1), series[1]);
        assert.equal(forecastAt(series, 999), series.at(-1));
        for (const [i, p] of series.entries()) {
          assert.equal(p.second, i * step);
          assert.ok(0 <= p.low && p.low <= p.median && p.median <= p.high && p.high <= cap);
          if (cap) assert.ok(p.full >= 0 && p.full <= 1 && Number.isInteger(p.full * trials));
          else assert.equal(p.full, null);
          if (i)
            for (const k of ["low", "median", "high", "full"]) assert.ok(p[k] >= series[i - 1][k]);
        }
        if (settings.follow === 100 || settings.follow === 0) {
          const p = series.at(-1);
          assert.deepEqual([p.low, p.median, p.high], [last[d], last[d], last[d]]);
          assert.equal(p.full, cap ? Number(last[d] === cap) : null);
        }
      }
    }
  }
});
test("arrivals go into the first 5-second bin at or after their travel time", () => {
  const forecast = forecaster(routes, () => [5.01]);
  const run = compare(routes, defaults);
  const ub = forecast(inputs(run, "shared")).UB;
  assert.equal(ub[1].high, 0);
  assert.equal(ub[2].low, 35);
  assert.equal(ub[2].full, 1);
});
test("desks preserve building totals for every possible seat count and rewind exactly", () => {
  for (const d of stops) {
    const max = layouts[d].flat().reduce((s, a) => s + a[2], 0);
    for (let cap = 0; cap <= max; cap++) {
      let previous;
      for (let n = 0; n <= cap; n++) {
        const areas = seating(d, cap, n).flat(),
          states = areas.flatMap((a) => a.states);
        assert.equal(states.length, max);
        assert.equal(states.filter((s) => s === "prior").length, cap ? max - cap : 0);
        assert.equal(states.filter((s) => s === "closed").length, cap ? 0 : max);
        assert.equal(
          areas.reduce((s, a) => s + a.arrivals, 0),
          n,
        );
        assert.equal(
          areas.reduce((s, a) => s + a.free, 0),
          cap - n,
        );
        if (n) {
          assert.equal(states.filter((s, i) => s !== previous[i]).length, 1);
          assert.deepEqual(
            seating(d, cap, n - 1)
              .flat()
              .flatMap((a) => a.states),
            previous,
          );
        }
        previous = states;
      }
    }
    assert.throws(() => seating(d, max + 1, 0));
    assert.throws(() => seating(d, max, max + 1));
    assert.throws(() => seating(d, 0, -1));
  }
});
