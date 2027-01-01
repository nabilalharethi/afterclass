import { stops, names, frame } from "./simulation.mjs";
import { forecastAt, step } from "./forecast.mjs";
export const stamp = (t) =>
  "12:" +
  String(Math.floor(t / 60)).padStart(2, "0") +
  ":" +
  String(Math.floor(t % 60)).padStart(2, "0");
export function createChart(canvas, seek) {
  const g = canvas.getContext("2d");
  let axis,
    dragging = false,
    prev,
    cache;
  function line(x1, y1, x2, y2, c, w = 1) {
    g.lineWidth = w;
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  function text(s, x, y, align = "left", size = 12, bold = false, color = "#4b595c") {
    g.font = (bold ? "bold " : "") + size + "px Arial";
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, y);
  }
  function curve(rows, x, y, k, color) {
    g.beginPath();
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i];
      if (i > 0) g.lineTo(x(a.second), y(rows[i - 1][k]));
      g.lineTo(x(a.second), y(a[k]));
    }
    g.lineWidth = 2;
    g.strokeStyle = color;
    g.stroke();
  }
  function draw(run, plan, forecast, t) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      r = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    const a = frame(plan, t);
    const id = [w, h, r, Math.floor(t), a.seated].join("/");
    if (prev === plan && cache === id) return;
    prev = plan;
    cache = id;
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    const right = w - 25,
      left = w < 550 ? 34 : 49,
      span = run.duration;
    const x = (s) => left + ((right - left) * s) / span;
    axis = { left, right, span };
    const small = w < 600,
      band = (h - 24) / 3;
    // Keep a common time axis even when the last building is closed.
    const gap = ((right - left) / span) * 60 < 53 ? 120 : 60;
    for (let s = 0; s < span; s += gap) {
      if (right - x(s) >= (span % 60 ? 49 : 39))
        text(stamp(s).slice(0, 5), x(s), h - 9, "center", 11);
    }
    text(stamp(span).slice(0, span % 60 ? 8 : 5), right - (span % 60 ? 3 : 0), h - 9, "center", 11);
    const summary = [];
    for (const [i, d] of stops.entries()) {
      const top = i * band + 4,
        bottom = (i + 1) * band - 8;
      const cap = run.seats[d];
      const header = top + (small ? 43 : 32);
      const y = (v) => bottom - (v / Math.max(1, cap)) * (bottom - header);
      text(names[d], 12, top + 14, "left", small ? 13 : 15, true, "#20282b");
      const point = forecastAt(forecast[d], t);
      if (!cap) {
        text("Closed in this scenario", w - 14, top + 14, "right", 12);
        line(left, bottom, right, bottom, "#d7dcde");
        summary.push(names[d] + " closed");
        continue;
      }
      const forecastText =
        "Median " +
        point.median +
        "   ·   Range " +
        point.low +
        "–" +
        point.high +
        "   ·   Full " +
        Math.round(point.full * 100) +
        "%";
      const observed = a.counts[d] + " / " + cap + " taken";
      summary.push(names[d] + ", " + observed + ". " + forecastText);
      text(observed, w - 14, top + 14, "right", small ? 12 : 14, true, "#086554");
      text(
        forecastText,
        small ? 12 : (left + right) / 2,
        top + (small ? 31 : 14),
        small ? "left" : "center",
        small ? 11 : 12,
      );
      for (const v of [0, cap]) {
        line(left, y(v), right, y(v), "#cdd4d6");
        text(v, left - 7, y(v) + 4, "right", 11);
      }
      for (let s = 0; s < span; s += gap) line(x(s), header, x(s), bottom, "#e1e6e8");
      const rows = forecast[d].filter((p) => p.second <= span);
      g.beginPath();
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j];
        if (j) g.lineTo(x(row.second), y(rows[j - 1].high));
        g.lineTo(x(row.second), y(row.high));
      }
      for (let j = rows.length - 1; j >= 0; j--) {
        const row = rows[j];
        g.lineTo(x(row.second), y(row.low));
        if (j) g.lineTo(x(row.second), y(rows[j - 1].low));
      }
      g.closePath();
      g.fillStyle = "#d2e3fa";
      g.fill();
      g.setLineDash([6, 3]);
      curve(rows, x, y, "median", "#174fb0");
      g.setLineDash([]);
      const actual = [{ second: 0, n: 0 }];
      for (const p of plan.people)
        if (p.arrival <= t && p.target === d && p.seated)
          actual.push({ second: p.arrival, n: actual.length });
      actual.push({ second: t, n: a.counts[d] });
      curve(actual, x, y, "n", "#087461");
      line(x(t), header, x(t), bottom, "#34444b", 1.2);
      g.fillStyle = "#087461";
      g.beginPath();
      g.arc(x(t), y(a.counts[d]), 4, 0, Math.PI * 2);
      g.fill();
    }
    canvas.setAttribute("aria-label", "Seats taken at " + stamp(t) + ". " + summary.join(". "));
  }
  const set = (e) => {
    if (!axis) return;
    seek(
      Math.round(((e.offsetX - axis.left) * axis.span) / (axis.right - axis.left) / step) * step,
    );
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    dragging = true;
    set(e);
  };
  canvas.onpointermove = (e) => {
    if (dragging) set(e);
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      () => (dragging = false);
  return draw;
}
