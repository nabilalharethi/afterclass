// Rebuild the portable worksheet from the exact forecast module used on campus.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, stops } from "../public/simulation.mjs";
import { forecaster, forecastAt } from "../public/forecast.mjs";
import { pathToFileURL } from "node:url";
const file = (name) => new URL("../" + name, import.meta.url);
export function pilotRows() {
  const routes = network(JSON.parse(gunzipSync(readFileSync(file("public/campus.bin")))));
  const groups = ["HUB", "HG", "DB", "DUB", "MG", "MB"];
  const advice = groups.flatMap((k) =>
    Array.from({ length: 3 }, () => ({ o: k[0], advice: k.slice(1) })),
  );
  const forecast = forecaster(routes)({
    seats: { UB: 6, B: 6, G: 6 },
    followers: advice.length,
    advice,
  });
  let seed = 25067;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const walks = advice.map((a) => {
    const metres = routes[a.o + a.advice].metres;
    return {
      d: a.advice,
      fixed: 22.5 + (metres * 60) / 75,
      practice: random() * 45 + (metres * 60) / (60 + 30 * random()),
    };
  });
  const rows = [];
  for (let second = 30; second <= 330; second += 30) {
    for (const area of stops) {
      const { low, median, high } = forecastAt(forecast[area], second);
      const count = (key) => walks.filter((w) => w.d === area && w[key] <= second).length;
      rows.push({
        area,
        second,
        low,
        median,
        high,
        baseline: count("fixed"),
        example: count("practice"),
      });
    }
  }
  return rows;
}
export function render() {
  const read = (name) => readFileSync(file("pilot/" + name), "utf8");
  return read("template.html")
    .replace("<!--ROWS-->", JSON.stringify(pilotRows()))
    .replace("<!--SCORING-->", () =>
      read("scoring.mjs").replaceAll("export function ", "function "),
    )
    .replace("<!--CONTROLS-->", () => read("controls.js"));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  writeFileSync(file("public/pilot.html"), render());
