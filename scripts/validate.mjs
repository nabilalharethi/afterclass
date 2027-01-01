// Fixed holdout seeds, disjoint from training. Include every 30-second
// observation, then separately report when buildings are still filling.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, frame, stops, policies, defaults } from "../public/simulation.mjs";
import { forecaster, inputs, forecastAt } from "../public/forecast.mjs";
const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data),
  predict = forecaster(routes);

function metrics() {
  let n = 0,
    knn = 0,
    baseline = 0,
    inside = 0;
  return {
    add({ low, median, high }, obs, fixed) {
      knn += Math.abs(median - obs);
      baseline += Math.abs(fixed - obs);
      inside += Number(obs >= low && obs <= high);
      n++;
    },
    report() {
      return {
        buildingTimePoints: n,
        medianMAE: knn / n,
        fixedSpeedMAE: baseline / n,
        intervalCoverage: inside / n,
      };
    },
  };
}
function evaluate(follow) {
  const all = metrics(),
    filling = metrics();
  let runs = 0;
  for (let i = 0; i < 36; i++) {
    const current = {
      ...defaults,
      follow,
      load: ["quiet", "typical", "exam"][i % 3],
      students: [48, 96, 144, 192][Math.floor(i / 3) % 4],
    };
    const run = compare(routes, current, 292913 + i * 2029);
    const nearest = inputs(run, "nearest").advice;
    for (const policy in policies) {
      const init = inputs(run, policy),
        prediction = predict(init),
        replay = run.plans[policy];
      runs++;
      for (let t = 30; t <= 300; t += 30) {
        const f = frame(replay, t);
        for (const d of stops) {
          const obs = f.counts[d];
          const arrived = (group) =>
            group.filter((a) => a.advice === d && 22.5 + (routes[a.o + d].metres * 60) / 75 <= t)
              .length;
          const share = run.followers / current.students;
          const fixed = Math.min(
            run.seats[d],
            Math.round(share * arrived(init.advice) + (1 - share) * arrived(nearest)),
          );
          const point = forecastAt(prediction[d], t);
          all.add(point, obs, fixed);
          if (obs > 0 && obs < replay.totals[d].seated) filling.add(point, obs, fixed);
        }
      }
    }
  }
  return { follow, runs, all: all.report(), filling: filling.report() };
}
console.log(JSON.stringify({ synthetic: true, results: [100, 50].map(evaluate) }, null, 2));
