// Pure functions shared by the standalone worksheet and Node tests.
export function score(rows, observations) {
  if (observations.length !== rows.length) throw Error("Unexpected number of observations.");
  const last = {};
  const scored = rows.map((row, i) => {
    const raw = observations[i].trim();
    if (raw === "") return { ...row, count: null };
    if (!/^[0-6]$/.test(raw))
      throw Error(row.area + " at " + row.second + " s needs a count from 0 to 6.");
    const count = Number(raw);
    if (count < (last[row.area] ?? 0))
      throw Error(
        row.area + " at " + row.second + " s is below its previous count. Use cumulative arrivals.",
      );
    last[row.area] = count;
    return {
      ...row,
      count,
      error: Math.abs(row.median - count),
      baselineError: Math.abs(row.baseline - count),
      covered: Number(count >= row.low && count <= row.high),
    };
  });
  const valid = scored.filter((r) => r.count !== null);
  if (!valid.length) throw Error("Enter at least one count or try the practice example.");
  const mean = (key) => valid.reduce((n, r) => n + r[key], 0) / valid.length;
  return {
    scored,
    n: valid.length,
    mae: mean("error"),
    fixed: mean("baselineError"),
    coverage: mean("covered"),
  };
}
export function csv(result, practice) {
  const header =
    "source,seconds,area,arrivals,p10,median,p90,fixed_speed,absolute_error,fixed_error,in_range";
  return (
    [
      header,
      ...result.scored.map((r) =>
        [
          practice ? "synthetic_practice" : "manual_unverified",
          r.second,
          r.area,
          r.count,
          r.low,
          r.median,
          r.high,
          r.baseline,
          r.error,
          r.baselineError,
          r.covered,
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
