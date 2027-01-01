import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, defaults, compare } from "../public/simulation.mjs";
const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data);
console.log("load,follow_percent,policy,students,seated,missed,mean_walk_m");
for (const load of ["quiet", "typical", "exam"]) {
  for (const follow of [0, 25, 50, 75, 100]) {
    const settings = { ...defaults, load, follow };
    const { plans } = compare(routes, settings);
    for (const [k, p] of Object.entries(plans)) {
      console.log(
        [load, follow, k, settings.students, p.seated, p.missed, p.mean.toFixed(2)].join(","),
      );
    }
  }
}
