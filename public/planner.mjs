import { starts, names, policies } from "./simulation.mjs";
import { initialBreak, needs, lengths, paces, buffers, clock, planBreak } from "./breaks.mjs";

const $ = (id) => document.getElementById(id);
const blue = "#1655ab",
  green = "#006859",
  rust = "#a44516";
const distance = (m) => Math.round(m) + " m";
const percent = (n) =>
  n > 0 && n < 0.01 ? "<1%" : n < 1 && n > 0.99 ? ">99%" : Math.round(n * 100) + "%";
const building = (d) => (d === "UB" ? "Library" : "Building " + d);

export const method = `<h3>Two walks and a study session</h3>
<p>Imagine leaving at noon, alongside the simulated crowd. The visitor or group is extra and takes no seats in the replay. The walking paths connect outdoor meeting points. Each walk rounds up to a whole minute at your chosen speed. Set an early arrival buffer for the next class. Allow extra time for finding rooms and getting inside.</p>
<h3>What counts as space?</h3>
<p>Any desk accepts all areas. Quiet includes silent rooms. Discussion pairs need side-by-side desks on the same side of an aisle. Three people need three open desks in the same social room, which can be in different rows. Only the library has labeled noise zones. The room layout and order in which people take desks are illustrative.</p>
<h3>Why this stop?</h3>
<p>At your arrival minute we check all 256 simulated forecasts for a suitable place. We show the room that stays suitable longest as that building fills. Expected study time equals the minutes you could study multiplied by the fraction of simulations with space. A failed visit counts as zero. Ties favor a better chance, then a shorter walk.</p>
<p>The room preview shows the separate replay at arrival, or its last frame if everyone has arrived. It can differ from the forecast. This experiment uses no live schedules, occupancy or reservations.</p>`;

// Both walks use the same path network and background as Campus. The
// second walk is dashed, keeping shared sections of both paths visible.
function createRouteMap(routes, ground) {
  const base = document.createElement("canvas");
  const canvas = $("breakMap"),
    ctx = canvas.getContext("2d");
  return ({ from, next, selected: r }) => {
    if (!r) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const one = routes[from + r.d],
      two = routes[next + r.d];
    const points = [...one.points, ...two.points];
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const scale = Math.min(
      (w - 106) / Math.max(1, Math.max(...xs) - Math.min(...xs)),
      (h - 100) / Math.max(1, Math.max(...ys) - Math.min(...ys)),
      3.2,
    );
    if (scale <= 0) return;
    const side = Math.max(w, h) / scale,
      ratio = Math.min(2, window.devicePixelRatio || 1);
    const xy = ([x, y]) => [w / 2 + (x - cx) * scale, h / 2 + (y - cy) * scale];
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.scale(ratio, ratio);
    ground(
      base,
      cx - side / 2,
      cy - side / 2,
      side,
      Math.min(1800, Math.ceil(Math.max(w, h) * 1.8)),
    );
    const px = side * scale;
    ctx.drawImage(base, (w - px) / 2, (h - px) / 2, px, px);
    ctx.fillStyle = "rgba(251,253,255,.32)";
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = "round";
    function stroke(path, color, size, dashed) {
      ctx.beginPath();
      for (const p of path) ctx.lineTo(...xy(p));
      ctx.lineWidth = size;
      ctx.strokeStyle = color;
      ctx.lineCap = dashed ? "butt" : "round";
      ctx.setLineDash(dashed ? [9, 5] : []);
      ctx.stroke();
    }
    const back = two.points.slice().reverse();
    stroke(one.points, "white", 8);
    stroke(back, "white", 8);
    stroke(one.points, blue, 4.7);
    stroke(back, rust, 4.7, true);
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 13px Arial";
    const labels = [];
    function tag(point, label, color) {
      const [x, y] = xy(point);
      const width = ctx.measureText(label).width + 18;
      const directions = [
        [0, -23],
        [0, 23],
        [width / 2 + 11, 0],
        [-width / 2 - 11, 0],
      ];
      const [dx, dy] =
        directions.find(
          ([a, b]) =>
            x + a - width / 2 >= 2 &&
            x + a + width / 2 < w - 2 &&
            y + b > 12 &&
            y + b < h - 22 &&
            labels.every(
              ([u, v, k]) => Math.abs(u - x - a) > (k + width) / 2 + 4 || Math.abs(v - y - b) > 27,
            ),
        ) ?? directions[0];
      labels.push([x + dx, y + dy, width]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillRect(x + dx - width / 2, y + dy - 11, width, 22);
      ctx.fillStyle = "white";
      ctx.fillText(label, x + dx, y + dy + 1);
    }
    tag(one.points.at(-1), r.d === "UB" ? "Library" : r.d, green);
    tag(one.points[0], from === next ? from + " · return" : from, blue);
    if (from !== next) tag(two.points[0], next, rust);
    canvas.setAttribute(
      "aria-label",
      `Walk from ${from} to ${names[r.d]}, ${distance(one.metres)}, then to ${next}, ${distance(two.metres)}.`,
    );
    $("breakKey").innerHTML =
      `<span>${from} to ${r.d} · ${distance(one.metres)}</span><span>${r.d} to ${next} · ${distance(two.metres)}</span>`;
  };
}

export function createPlanner(routes, ground, openRoom, describe) {
  const map = createRouteMap(routes, ground);
  const fields = ["From", "Next", "Length", "Need", "Pace", "Buffer"].map((k) => $("break" + k));
  const options = (xs, label) => xs.map((v) => [v, label(v)]);
  const buildings = options(starts, (x) => "Building " + x);
  const mins = (v) => v + " min";
  let choice = "auto",
    result,
    lastForecast;
  [
    buildings,
    buildings,
    options(lengths, mins),
    Object.entries(needs),
    options(paces, (v) => v + " m/min"),
    options(buffers, mins),
  ].forEach((list, i) => {
    fields[i].replaceChildren(...list.map(([v, label]) => new Option(label, v)));
    fields[i].onchange = () => {
      choice = "auto";
      redraw();
    };
  });
  const params = () => [...fields.map((f) => f.value), choice];
  function restore(args = initialBreak) {
    fields.forEach((f, i) => (f.value = args[i]));
    choice = args[6];
    lastForecast = null;
  }
  restore();
  let current;
  function redraw() {
    if (!current) return;
    const { seats, forecast, policy, students } = current;
    result = planBreak(routes, seats, forecast, params());
    const { selected: r, best, rows, group, buffer, minutes, from, next, need } = result;
    if (!r || r === best) choice = "auto";
    $("breakScenario").textContent = policies[policy] + " · " + students + " students";
    $("breakRoute").hidden = !r;
    $("breakMain").classList.toggle("noBreak", !r);
    const panel = $("itinerary");
    if (r) {
      const leg = (time, action, detail) =>
        `<li><time>${clock(time)}</time><span>${action}<small>${detail}</small></span></li>`;
      panel.innerHTML = `<div class="planStatus">${r === best ? "Recommended" : "Alternative"} · ${names[r.d]}</div>
        <h3>${r.study} min in ${r.room.name}</h3>
        <p>${group === 2 ? "Two adjacent seats" : group === 3 ? "Three desks in one room" : "A suitable desk"} in <strong>${r.hits} of ${r.runs}</strong> simulations.</p>
        <ol>
          ${leg(0, "Leave Building " + from, r.walkIn + " min walk")}
          ${leg(r.walkIn, "Study in " + r.room.name, r.room.kind + " area")}
          ${leg(r.leave, "Leave for Building " + next, r.walkOut + " min walk")}
          ${leg(minutes - buffer, "Arrive at " + next, "Class at " + clock(minutes))}
        </ol>
        <button id="previewBreak">${r.walkIn * 60 > current.duration ? "Check final replay" : "Check replay at " + clock(r.walkIn)}</button> <button class="link" id="whyBreak">Why this stop?</button>`;
      $("previewBreak").onclick = () => openRoom(r.d, r.room.index, r.walkIn * 60, group);
      $("whyBreak").onclick = () => {
        const other = rows
          .filter((x) => x !== r && !x.reason)
          .sort((a, b) => b.expected - a.expected)[0];
        const tradeoff = other
          ? `<p>${building(other.d)} offers ${other.study} minutes if you find space. It had a match in ${other.hits} of ${other.runs} runs, giving ${other.expected.toFixed(1)} expected minutes.</p>`
          : "<p>No other stop had a matching space and enough time in these simulations.</p>";
        describe(
          "Why " + r.room.name + "?",
          `<p>From a ${minutes} minute break, subtract ${r.walkIn} minutes to get there, ${r.walkOut} minutes to reach Building ${next} and a ${buffer} minute buffer. That leaves ${r.study} minutes to study.</p>
         <p>In ${r.hits} of ${r.runs} simulated runs, there was space at ${clock(r.walkIn)}. Counting visits without a space as zero gives <strong>${r.expected.toFixed(1)} expected minutes</strong> here.</p>` +
            tradeoff +
            `<p>${r === best ? "This is the recommended stop." : "You selected an alternative. The recommendation is " + best.room.name + "."} The 3D replay shows one outcome and may differ from the forecast.</p>`,
        );
      };
    } else {
      const eligible = rows.filter((x) => x.room && x.reason !== "Closed");
      const short = eligible.length && eligible.every((x) => !x.study);
      const title = short
        ? "No study time left"
        : !eligible.length
          ? "No matching area is open"
          : "No suitable space forecast";
      const tip = short
        ? "Both walks and your early arrival buffer use the whole break. Try a longer break."
        : !eligible.length
          ? "Only the library has labeled noise zones. It is closed in this simulation."
          : group > 1
            ? "None of the simulations had " +
              (group === 2 ? "two adjacent desks" : "three desks in one room") +
              " in a social area when you arrived."
            : "None of the simulations had a matching desk when you would arrive.";
      panel.innerHTML = `<div class="planStatus">No recommendation</div><h3>${title}</h3><p>${tip}</p><button id="tryBreak">${short ? "Try a 30 min break" : need === "any" ? "Try a faster walk" : group === 3 && eligible.length ? "Try a pair" : "Try any desk"}</button>`;
      const retry = $("tryBreak");
      if (!short && need === "any" && fields[4].value === "90") retry.hidden = true;
      retry.onclick = () => {
        if (short) fields[2].value = "30";
        else if (need === "any") fields[4].value = "90";
        else fields[3].value = group === 3 && eligible.length ? "pair" : "any";
        choice = "auto";
        redraw();
        fields[short ? 2 : need === "any" ? 4 : 3].focus();
      };
    }
    const root = $("breakList");
    const focus = document.activeElement?.dataset.stop;
    root.innerHTML = `<div class="stopRow stopHead"><span>Stop</span><span>Walk</span><span>Study</span><span>Space on arrival</span><span>Expected study</span></div>`;
    for (const row of rows) {
      const b = document.createElement("button");
      b.className = "stopRow";
      b.dataset.stop = row.d;
      b.disabled = !!row.reason;
      b.setAttribute("aria-pressed", String(row === r));
      const match = row.room && row.reason !== "Closed";
      b.innerHTML = `<span><b>${building(row.d)}</b><small>${row.reason ?? row.room.name}</small></span>
       <span>${distance(row.metres)}</span>
       <span>${match ? mins(row.study) : "–"}</span>
       <span class="stopProb">${match ? percent(row.chance) : "–"}${match ? '<i><i style="width:' + 100 * row.chance + '%"></i></i>' : ""}</span>
       <span>${match ? mins(row.expected.toFixed(1)) : "–"}${row === best ? "<small>Best choice</small>" : ""}</span>`;
      b.onclick = () => {
        choice = row === best ? "auto" : row.d;
        redraw();
      };
      root.append(b);
      if (focus === row.d && !b.disabled) b.focus({ preventScroll: true });
    }
    $("breakNote").textContent =
      (group === 3
        ? "Groups of three share a social room. Desks may be in different rows. "
        : group === 2
          ? "Pairs sit side by side in a social area. "
          : "") +
      (rows.filter((x) => !x.reason).length > 1 ? "Select a stop to compare routes. " : "") +
      "Expected study time counts a visit without space as zero. " +
      (need !== "any" ? "Only the library has labeled noise zones. " : "") +
      "Outdoor walks and illustrative rooms. Simulated availability only. No bookings.";
    map(result);
  }
  $("breakMethod").onclick = () => describe("How the planner works", method);
  new ResizeObserver(() => {
    if (result && !$("planner").hidden) map(result);
  }).observe($("breakDrawing"));
  return {
    params,
    restore,
    preview(time, light) {
      if (result.selected)
        openRoom(result.selected.d, result.selected.room.index, time, result.group, light);
    },
    update(seats, forecast, policy, students, duration) {
      if (forecast === lastForecast) return;
      if (lastForecast) choice = "auto";
      lastForecast = forecast;
      current = { seats, forecast, policy, students, duration };
      redraw();
    },
    report() {
      const r = result.selected;
      const comparison = result.rows
        .map(
          (x) =>
            `<tr><td>${building(x.d)}</td><td>${distance(x.metres)}</td><td>${x.reason ?? x.room.name}</td><td>${x.reason ? "–" : percent(x.chance)}</td><td>${x.reason ? "–" : x.expected.toFixed(1) + " min"}</td></tr>`,
        )
        .join("");
      return `<h2>Between classes · ${result.from} to ${result.next}</h2>
      <p>${result.minutes} min from noon · ${needs[result.need]} · ${result.pace} m/min · ${result.buffer} min early</p>
      ${$("itinerary")
        .innerHTML.replace(/<button[^>]*>.*?<\/button>/g, "")
        .replaceAll("<small>", " · <small>")
        .replaceAll("</time>", "</time> ")}
      ${r ? '<img alt="Proposed walks" src="' + $("breakMap").toDataURL("image/jpeg", 0.92) + '"><p>' + Array.from($("breakKey").children, (x) => x.textContent).join(" / ") + " · © OpenStreetMap contributors</p>" : ""}
      <table><tr><th>Stop</th><th>Walk</th><th>Room or issue</th><th>Space on arrival</th><th>Expected study</th></tr>${comparison}</table>
      <p>${$("breakNote").textContent.replace("Select a stop to compare routes. ", "")}</p>`;
    },
  };
}
