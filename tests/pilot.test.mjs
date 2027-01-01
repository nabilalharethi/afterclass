import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pilotRows, render } from "../scripts/pilot.mjs";
import { score, csv } from "../pilot/scoring.mjs";
const rows = pilotRows();
test("field sheet is reproducible and includes no network resources", () => {
  const html = render();
  assert.equal(html, readFileSync(new URL("../public/pilot.html", import.meta.url), "utf8"));
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\/|fetch\(|localStorage|<script src=/i);
  assert.equal(rows.length, 33);
  for (const area of ["UB", "B", "G"]) {
    const series = rows.filter((r) => r.area === area);
    assert.deepEqual(
      series.map((r) => r.second),
      Array.from({ length: 11 }, (_, i) => (i + 1) * 30),
    );
    assert.equal(series.at(-1).median, 6);
    assert.ok(series.every((r) => r.low <= r.median && r.median <= r.high && r.high <= 6));
  }
});
test("blank counts do not enter the denominator, true zeros do", () => {
  const record = Array(rows.length).fill("");
  record[0] = "0";
  record[6] = "2";
  const result = score(rows, record);
  assert.equal(result.n, 2);
  assert.equal(result.mae, (rows[0].median + Math.abs(rows[6].median - 2)) / 2);
  assert.equal(result.fixed, (rows[0].baseline + Math.abs(rows[6].baseline - 2)) / 2);
  assert.equal(result.scored[3].count, null);
  assert.equal(result.scored[3].error, undefined);
  assert.ok(
    csv(result, false)
      .split("\r\n")
      .slice(1, -1)
      .every((s) => s.startsWith("manual_unverified,")),
  );
});
test("reject empty, excessive, decreasing or non-numeric entries", () => {
  const record = Array(rows.length).fill("");
  assert.throws(() => score(rows, []));
  assert.throws(() => score(rows, record));
  for (const bad of ["7", "=1", "-1", "1.5", "N/A", "2,3"]) {
    record[0] = bad;
    assert.throws(() => score(rows, record));
  }
  record[0] = "4";
  record[6] = "3";
  assert.throws(() => score(rows, record), /cumulative/);
});
test("practice export retains its source on every line", () => {
  const result = score(
    rows,
    rows.map((r) => String(r.example)),
  );
  assert.equal(result.n, 33);
  assert.ok(result.coverage >= 0 && result.coverage <= 1);
  assert.ok(
    csv(result, true)
      .split("\r\n")
      .slice(1, -1)
      .every((s) => s.startsWith("synthetic_practice,")),
  );
});
