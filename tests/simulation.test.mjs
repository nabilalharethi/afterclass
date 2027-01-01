import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  valid,
  defaults,
  compare,
  starts,
  stops,
  position,
  network,
  frame,
  match,
} from "../public/simulation.mjs";
import { createResearchService } from "../ai.ts";
const data = JSON.parse(gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))));
const routes = network(data);
test("Campus snapshot retains the expected network and 15 connected walks", () => {
  assert.equal(data.nodes.length / 2, 2509);
  assert.equal(data.blocks.length, 892);
  assert.equal(data.links.length, 3063);
  assert.equal(Object.keys(routes).length, 15);
  for (const a of starts)
    for (const d of stops) {
      const route = routes[a + d],
        xy = (k) => data.nodes.slice(2 * data.labels[k][2], 2 * data.labels[k][2] + 2);
      assert.deepEqual(position(route, 0), xy(a));
      assert.deepEqual(position(route, 1), xy(d));
      assert.ok(route.metres > 0 && route.metres < 500);
      // Independently relax all edges to check shortest walks.
      const dist = new Float64Array(2509).fill(Infinity);
      dist[data.labels[a][2]] = 0;
      let changed = true;
      while (changed) {
        changed = false;
        for (const [u, v, w] of data.links)
          for (const [i, j] of [
            [u, v],
            [v, u],
          ])
            if (dist[i] + w < dist[j]) {
              dist[j] = dist[i] + w;
              changed = true;
            }
      }
      assert.equal(route.metres, dist[data.labels[d][2]] / 10);
    }
});
test("Seat assignment optimizes the whole group, including rectangular and tied cases", () => {
  let seed = 381;
  const next = () => (seed = (seed * 16807) % 2147483647) % 13;
  for (let size = 1; size <= 5; size++)
    for (let n = 0; n < 10; n++) {
      const cost = Array.from({ length: size }, () => Array.from({ length: size + (n % 2) }, next));
      const result = match(cost);
      const brute = (i, remaining) =>
        i === size
          ? 0
          : Math.min(
              ...remaining.map(
                (j) =>
                  cost[i][j] +
                  brute(
                    i + 1,
                    remaining.filter((x) => x !== j),
                  ),
              ),
            );
      assert.equal(new Set(result).size, size);
      assert.equal(
        result.reduce((s, j, i) => s + cost[i][j], 0),
        brute(
          0,
          cost[0].map((_, j) => j),
        ),
      );
    }
});
test("Same cohort and total under all policies, with reproducible default estimates", () => {
  const r = compare(routes, defaults);
  assert.deepEqual(r, compare(routes, defaults));
  assert.deepEqual(
    Object.values(r.plans).map((p) => p.seated),
    [35, 66, 84],
  );
  const start = (plan) => plan.people.map((a) => [a.id, a.o, a.depart]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(start(r.plans.coordinated), start(r.plans.nearest));
  assert.deepEqual(start(r.plans.shared), start(r.plans.nearest));
});
test("Timeline conserves people and places, including closures and excess demand", () => {
  for (const closed of ["none", ...stops])
    for (const load of ["exam", "typical", "quiet"])
      for (const origin of ["mixed", ...starts]) {
        const r = compare(routes, { ...defaults, closed, load, origin, students: 64 });
        assert.equal(
          r.plans.coordinated.seated,
          Math.min(
            64,
            Object.values(r.seats).reduce((a, b) => a + b),
          ),
        );
        for (const p of Object.values(r.plans)) {
          assert.ok(!p.people.some((a) => a.target === closed));
          for (let t = 0; t <= r.duration; t += 30) {
            const f = frame(p, t);
            assert.equal(f.waiting + f.walking + f.seated + f.missed, 64);
            for (const d of stops) assert.ok(f.counts[d] <= r.seats[d]);
          }
          assert.equal(frame(p, r.duration).seated, p.seated);
        }
      }
});
test("Ignoring suggestions gives identical outcomes and respects the follow setting", () => {
  const r = compare(routes, { ...defaults, follow: 0, students: 200 });
  for (const p of Object.values(r.plans)) assert.deepEqual(p.totals, r.plans.nearest.totals);
  for (const follow of [25, 50, 75]) {
    const c = compare(routes, { ...defaults, follow });
    assert.equal(
      c.plans.coordinated.people.filter((a) => a.follows).length,
      Math.round((defaults.students * follow) / 100),
    );
  }
});
test("Malformed scenarios fail before solving", () => {
  for (const d of [
    { students: -1 },
    { students: 0 },
    { students: 201 },
    { students: 1.5 },
    { students: "50" },
    { policy: "__proto__" },
    { follow: "75" },
    { closed: "K" },
    { load: "exams" },
    { origin: ["M"] },
    { extra: true },
  ]) {
    assert.equal(valid({ ...defaults, ...d }), false);
    assert.throws(() => compare(routes, { ...defaults, ...d }));
  }
});
const request = (origin = "http://127.0.0.1:4173", extra = {}) =>
  new Request("http://127.0.0.1:4173/api/research/ai", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ task: "afterclass", current: defaults, prompt: "Close G", ...extra }),
  });
test("Review accepts a bounded edit and sends only the brief and current settings", async () => {
  const answer = { ...defaults, closed: "G" };
  const go = createResearchService("test", async (url, init) => {
    if (url.endsWith("/models"))
      return Response.json({
        data: [{ id: "deepseek/deepseek-v4.1-flash-1214-free", pricing: { request: "0" } }],
      });
    const call = JSON.parse(init.body);
    assert.deepEqual(JSON.parse(call.messages[1].content), {
      prompt: "Close G",
      current: defaults,
    });
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }],
    });
  });
  assert.deepEqual(await (await go(request())).json(), answer);
  answer.closed = "Z";
  assert.equal((await go(request())).status, 422);
});
test("No key, invalid origin, changed model price and extra inputs stop the request", async () => {
  const go = createResearchService(undefined, () => assert.fail());
  assert.equal((await go(request())).status, 503);
  assert.equal((await go(request("https://example.org"))).status, 403);
  assert.equal((await go(request(undefined, { position: [0, 0] }))).status, 400);
  const price = createResearchService("test", async (url) => {
    assert.ok(url.endsWith("/models"));
    return Response.json({
      data: [{ id: "deepseek/deepseek-v4.1-flash-1214-free", pricing: { request: "1" } }],
    });
  });
  assert.equal((await price(request())).status, 503);
});
test("The shared recommendation can backfire as more students adopt it", () => {
  const rows = [0, 25, 50, 75, 100].map((follow) => compare(routes, { ...defaults, follow }).plans);
  assert.deepEqual(
    rows.map((p) => p.shared.seated),
    [66, 74, 69, 52, 35],
  );
  assert.deepEqual(
    rows.map((p) => p.coordinated.seated),
    [66, 69, 74, 77, 84],
  );
});
