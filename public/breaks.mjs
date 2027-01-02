import { starts, stops } from "./simulation.mjs";
import { seating } from "./interior.mjs";
import { forecastAt } from "./forecast.mjs";

// A separate visitor considers the same campus at noon. No reservation,
// additional arrival or future observation is fed back to the cohort.
export const needs = {
  any: "Any desk",
  quiet: "Quiet or silent",
  silent: "Silent only",
  pair: "Discuss · 2 people",
  three: "Discuss · 3 people",
};
export const lengths = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120];
export const paces = [60, 75, 90];
export const buffers = [0, 2, 5, 10];
export const initialBreak = ["K", "D", "30", "any", "75", "2", "auto"];
export function validBreak(args) {
  if (!Array.isArray(args) || args.length !== 7) return false;
  const [from, next, minutes, need, pace, buffer, choice] = args;
  return (
    args.every((x) => typeof x === "string") &&
    starts.includes(from) &&
    starts.includes(next) &&
    lengths.map(String).includes(minutes) &&
    Object.hasOwn(needs, need) &&
    paces.map(String).includes(pace) &&
    buffers.map(String).includes(buffer) &&
    (choice === "auto" || stops.includes(choice))
  );
}
export function fits(kind, need) {
  if (need === "any") return true;
  if (need === "quiet") return kind === "Quiet" || kind === "Silent";
  if (need === "silent") return kind === "Silent";
  return kind === "Social";
}
// Desks on either side of the central aisle are separate banks. Match
// a pair within a bank. A team of three shares a social room, where
// a continuous bank of three does not exist in this illustrative layout.
// For each possible set, its first seat to fill sets the cutoff.
export function bestSeats(order, group) {
  const desks = order.map((rank, i) => ({ rank, i })).sort((a, b) => b.rank - a.rank);
  if (group !== 2) return desks.slice(0, group).map((d) => d.i);
  const width = order.length / 2,
    aisle = Math.floor(width / 2);
  let best = [],
    cutoff = -Infinity;
  for (let i = 1; i < order.length; i++) {
    if (i % width === 0 || i % width === aisle) continue;
    const rank = Math.min(order[i], order[i - 1]);
    if (rank > cutoff) {
      best = [i - 1, i];
      cutoff = rank;
    }
  }
  return best;
}
export function lastOpening(order, group) {
  const indices = bestSeats(order, group);
  return indices.length !== group ? -1 : Math.min(...indices.map((i) => order[i]));
}
export function previewSeats(desks, group) {
  const indices = bestSeats(
    desks.map((d) => Number(d.state === "open")),
    group,
  );
  return indices.length === group && indices.every((i) => desks[i].state === "open") ? indices : [];
}
export function clock(minute) {
  return 12 + Math.floor(minute / 60) + ":" + String(minute % 60).padStart(2, "0");
}
export function planBreak(routes, seats, forecast, args) {
  if (!validBreak(args)) throw Error("Invalid break settings");
  const [from, next, length, need, speed, margin, choice] = args;
  const minutes = +length,
    pace = +speed,
    buffer = +margin;
  const group = { pair: 2, three: 3 }[need] ?? 1;
  const rows = stops.map((d) => {
    // The campus graph is undirected. Reverse the second path for travel
    // from the study building to the next lecture.
    const first = routes[from + d],
      second = routes[next + d];
    const walkIn = Math.ceil(first.metres / pace),
      walkOut = Math.ceil(second.metres / pace);
    const leave = minutes - buffer - walkOut;
    const study = Math.max(0, leave - walkIn);
    const areas = seating(d, seats[d], 0)
      .flat()
      .map((room, index) => ({
        index,
        name: room.name,
        kind: room.kind,
        threshold: lastOpening(room.order, group),
      }))
      .filter((r) => fits(r.kind, need))
      .sort((a, b) => b.threshold - a.threshold || a.index - b.index);
    const room = areas[0];
    const { samples, second: stamp } = forecastAt(forecast[d], walkIn * 60);
    if (stamp !== walkIn * 60 || !samples?.length) throw Error("Missing arrival forecast");
    const hits =
      room && seats[d] ? samples.reduce((n, taken) => n + Number(taken <= room.threshold), 0) : 0;
    const chance = hits / samples.length;
    const reason = !seats[d]
      ? "Closed"
      : !room
        ? "No matching area"
        : !study
          ? "Too little time"
          : !hits
            ? "No space forecast"
            : null;
    return {
      d,
      room,
      walkIn,
      walkOut,
      leave,
      study,
      metres: first.metres + second.metres,
      hits,
      runs: samples.length,
      chance,
      expected: study * chance,
      reason,
    };
  });
  const eligible = rows
    .filter((r) => !r.reason)
    .sort((a, b) => b.expected - a.expected || b.chance - a.chance || a.metres - b.metres);
  const best = eligible[0];
  const selected = eligible.find((r) => r.d === choice) ?? best;
  return { from, next, minutes, need, pace, buffer, group, rows, best, selected };
}
