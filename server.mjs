import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { researchAI } from "./ai.ts";
import { valid, network, compare } from "./public/simulation.mjs";
import { forecaster, inputs, step, horizon, trials } from "./public/forecast.mjs";
const types = {
  "index.html": "text/html",
  "pilot.html": "text/html",
  "eye.webp": "image/webp",
  "library.webp": "image/webp",
  "portraits.webp": "image/webp",
  "square.webp": "image/webp",
  "map.css": "text/css",
  "campus.bin": "application/octet-stream",
  ...Object.fromEntries(
    [
      "app",
      "breaks",
      "planner",
      "journey",
      "rooms",
      "roomview",
      "roomscene",
      "materials",
      "daylight",
      "surfaces",
      "raster",
      "tracking",
      "perspective",
      "map",
      "model",
      "architecture",
      "lighting",
      "walkers",
      "attire",
      "motion",
      "portrait",
      "fixed",
      "simulation",
      "streets",
      "forecast",
      "interior",
      "outlook",
    ].map((n) => [n + ".mjs", "text/javascript"]),
  ),
};
const asset = (n) => readFile(new URL("./public/" + n, import.meta.url));
const routes = network(JSON.parse(gunzipSync(await asset("campus.bin"))));
const predict = forecaster(routes);
const port = Number(process.env.PORT || 4173);
const origin = "http://127.0.0.1:" + port;
createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    if (req.headers.host !== new URL(origin).host) return res.writeHead(403).end();
    const path = new URL(req.url, origin).pathname;
    if (
      req.method === "POST" &&
      ["/api/simulate", "/api/forecast", "/api/research/ai"].includes(path)
    ) {
      if (
        req.headers.origin !== origin ||
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return res.writeHead(403).end();
      const chunks = [];
      let size = 0;
      for await (const data of req) {
        if ((size += data.length) > 12000) return res.writeHead(413).end();
        chunks.push(data);
      }
      const body = Buffer.concat(chunks);
      if (path === "/api/simulate" || path === "/api/forecast") {
        const scenario = JSON.parse(body);
        if (!valid(scenario)) return res.writeHead(400).end();
        const run = compare(routes, scenario);
        const { plans, duration, followers, seats } = run;
        if (path === "/api/forecast")
          return res
            .writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
            .end(
              JSON.stringify({
                simulated: true,
                policy: scenario.policy,
                seats,
                step,
                horizon,
                trials,
                forecast: predict(inputs(run, scenario.policy)),
              }),
            );
        const summary = Object.fromEntries(
          Object.entries(plans).map(([k, { people, ...plan }]) => [k, plan]),
        );
        return res
          .writeHead(200, {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          })
          .end(
            JSON.stringify({
              simulated: true,
              duration,
              followers,
              seats,
              plans: summary,
            }),
          );
      }
      const answer = await researchAI(
        new Request(origin + path, {
          method: "POST",
          headers: req.headers,
          body,
        }),
      );
      return res
        .writeHead(answer.status, Object.fromEntries(answer.headers))
        .end(await answer.text());
    }
    const name = path === "/" ? "index.html" : path.slice(1);
    if (req.method !== "GET" || !Object.hasOwn(types, name)) return res.writeHead(404).end();
    const file = await asset(name);
    res
      .writeHead(200, {
        "Content-Type":
          types[name] + (name.endsWith(".bin") || name.endsWith(".webp") ? "" : "; charset=utf-8"),
      })
      .end(file);
  } catch {
    res.writeHead(400).end();
  }
}).listen(port, "127.0.0.1", () => console.log("AfterClass running at " + origin));
