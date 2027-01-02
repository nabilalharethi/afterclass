// Occupancy forecast made at noon. The only per-student inputs are origin
// and recommendation. Never pass eventual targets or observed times to fit().
import { stops, starts } from "./simulation.mjs";
export const step = 5,
  horizon = 450,
  trials = 256;
const ticks = horizon / step + 1;
function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
export function trainingWalks() {
  const rand = random(730425);
  return Array.from({ length: 4096 }, () => {
    const metres = 20 + 380 * rand(),
      pace = 60 + 30 * rand(),
      wait = 45 * rand();
    return { metres, seconds: wait + (60 * metres) / pace };
  });
}
// Nonparametric conditional distribution. Retain the travel times of the
// nearest measured walks instead of reducing a route to one average speed.
export function fit(walks, k = 128) {
  if (
    !Array.isArray(walks) ||
    !Number.isInteger(k) ||
    k < 1 ||
    k > walks.length ||
    walks.some(
      (w) =>
        !Number.isFinite(w?.metres) ||
        w.metres <= 0 ||
        !Number.isFinite(w.seconds) ||
        w.seconds < 0,
    )
  )
    throw Error("Invalid training walks");
  const cache = new Map();
  return (metres) => {
    if (!Number.isFinite(metres) || metres <= 0) throw Error("Invalid route distance");
    if (!cache.has(metres)) {
      const similar = walks
        .slice()
        .sort((a, b) => Math.abs(a.metres - metres) - Math.abs(b.metres - metres))
        .slice(0, k);
      cache.set(
        metres,
        similar.map((w) => w.seconds),
      );
    }
    return cache.get(metres);
  };
}
export function inputs(run, policy) {
  return {
    seats: run.seats,
    followers: run.followers,
    // Remove arrival order as well as future observations.
    advice: run.plans[policy].people
      .map(({ id, o, advice }) => ({ id, o, advice }))
      .sort((a, b) => a.id - b.id),
  };
}
export function forecaster(routes, learned = fit(trainingWalks())) {
  const times = Object.fromEntries(Object.entries(routes).map(([k, r]) => [k, learned(r.metres)]));
  return ({ seats, followers, advice }, keepSamples = false) => {
    const rand = random(834729);
    const open = stops.filter((d) => seats[d]);
    const nearest = Object.fromEntries(
      starts.map((o) => [
        o,
        open.reduce((a, b) => (routes[o + a].metres <= routes[o + b].metres ? a : b)),
      ]),
    );
    const order = advice.slice();
    const draws = Object.fromEntries(
      stops.map((d) => [d, Array.from({ length: ticks }, () => new Uint16Array(trials))]),
    );
    const bins = Object.fromEntries(stops.map((d) => [d, new Uint16Array(ticks)]));
    for (let n = 0; n < trials; n++) {
      for (const d of stops) bins[d].fill(0);
      // Choose exactly the requested number of followers without replacement.
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (let i = 0; i < order.length; i++) {
        const a = order[i],
          d = i < followers ? a.advice : nearest[a.o];
        const sample = times[a.o + d];
        const bin = Math.ceil(sample[Math.floor(rand() * sample.length)] / step);
        if (bin < ticks) bins[d][bin]++;
      }
      for (const d of stops) {
        let count = 0;
        for (let i = 0; i < ticks; i++) {
          count += bins[d][i];
          draws[d][i][n] = Math.min(seats[d], count);
        }
      }
    }
    return Object.fromEntries(
      stops.map((d) => [
        d,
        draws[d].map((samples, i) => {
          samples.sort();
          const q = (f) => samples[Math.ceil(f * trials) - 1];
          return {
            // The break planner needs the full empirical distribution to
            // evaluate room-specific capacity thresholds. Keep the public
            // forecast and API summaries unchanged by default.
            ...(keepSamples ? { samples } : {}),
            second: i * step,
            low: q(0.1),
            median: q(0.5),
            high: q(0.9),
            full: seats[d]
              ? samples.reduce((a, b) => a + Number(b === seats[d]), 0) / trials
              : null,
          };
        }),
      ]),
    );
  };
}
export function forecastAt(series, time) {
  return series[Math.min(series.length - 1, Math.max(0, Math.floor(time / step)))];
}
