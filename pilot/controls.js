const el = (id) => document.getElementById(id);
let practice = false,
  result = null;
const counts = [];
let tr;
for (const r of rows) {
  if (r.area === "UB") {
    tr = el("counts").tBodies[0].insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = Math.floor(r.second / 60) + ":" + String(r.second % 60).padStart(2, "0");
    tr.append(th);
  }
  const input = document.createElement("input");
  input.setAttribute("aria-label", r.area + " at " + r.second + " seconds");
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.oninput = invalidate;
  counts.push(input);
  tr.insertCell().append(input);
}
function invalidate() {
  result = null;
  el("error").textContent = "";
  el("results").hidden = true;
  el("save").disabled = true;
}
function setMode(sample) {
  if (
    !practice &&
    counts.some((c) => c.value.trim()) &&
    !confirm("Discard the manual counts on this sheet?")
  )
    return;
  practice = sample;
  invalidate();
  el("source").textContent = practice
    ? "Practice · Simulated counts"
    : "Manual counts · Unverified";
  el("sample").disabled = sample;
  counts.forEach((c, i) => {
    c.value = practice ? rows[i].example : "";
    c.readOnly = practice;
  });
  if (sample) analyse();
}
function analyse() {
  invalidate();
  try {
    result = score(
      rows,
      counts.map((c) => c.value),
    );
  } catch (e) {
    el("error").textContent = e.message;
    return;
  }
  el("resultTitle").textContent = practice
    ? "Practice results · Synthetic"
    : "Manual results · Unverified";
  el("scoreline").textContent =
    "Forecast error " + result.mae.toFixed(2) + " · Fixed-speed error " + result.fixed.toFixed(2);
  el("stats").textContent =
    result.n +
    " of " +
    rows.length +
    " checks recorded. " +
    (100 * result.coverage).toFixed(1) +
    "% of counts fell within the forecast range.";
  const body = el("details").tBodies[0];
  body.replaceChildren();
  for (const r of result.scored) {
    const line = body.insertRow();
    if (r.covered === 0) line.className = "miss";
    for (const val of [
      r.second + " / " + r.area,
      r.count ?? "—",
      r.median,
      r.low + "–" + r.high,
      r.baseline,
    ])
      line.insertCell().textContent = val;
  }
  el("results").hidden = false;
  el("save").disabled = false;
  el("results").focus();
}
el("sample").onclick = () => setMode(true);
el("clear").onclick = () => setMode(false);
el("analyse").onclick = analyse;
el("print").onclick = () => window.print();
el("save").onclick = () => {
  if (!result) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv(result, practice)], { type: "text/csv;charset=utf-8" }),
  );
  a.download = practice ? "AfterClass-practice.csv" : "AfterClass-manual.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
