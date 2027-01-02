import { validBreak } from "./breaks.mjs";
import { createPlanner, method as breakMethod } from "./planner.mjs";
import { loadSurfaces } from "./materials.mjs";
import { createRoomView } from "./roomview.mjs";
import { roomNames } from "./rooms.mjs";
import { journeys, progress, equivalentTime, explanation } from "./journey.mjs";
import { forecaster, inputs, forecastAt, step } from "./forecast.mjs";
import { createInterior, layouts } from "./interior.mjs";
import { createChart, stamp } from "./outlook.mjs";
import { arrivalStart } from "./walkers.mjs";
import { setupMap } from "./map.mjs";
import {
  starts,
  stops,
  names,
  network,
  policies,
  defaults,
  compare,
  frame,
  valid,
} from "./simulation.mjs";
const $ = (id) => document.getElementById(id);
let roomView,
  planner,
  busiest,
  settings,
  run,
  map,
  routes,
  request,
  example = 0,
  raf = 0,
  t = 90;
const examples = [
  $("prompt").value.trim(),
  "Use the closest building during exam week.",
  "Only half of the students follow the recommendation.",
  "Låt 80 studenter gå från hus M.",
  "أغلق المكتبة ووزّع 60 طالباً على المباني المتاحة.",
];
const modelText = `<h3>How fast will the seats fill?</h3>
<p>At noon, before replay, the model knows only each starting building and recommendation, the starting seats and the total number following advice. It never uses the students’ eventual choices, walking times or arrival order.</p>
<p>The model learns from 4,096 synthetic walks. For each route, it draws times from the 128 closest walks by distance. Each of 256 replays samples who follows advice and how long each walk takes. Everyone else goes to the nearest open building.</p>
<p>Every five seconds the blue line gives the median number of newly occupied seats. The band spans the 10th to 90th percentiles. Full is the fraction of these replays with no free seats. The green line reveals the selected simulation as time passes.</p>
<p>These forecasts describe a simulated world. Training and evaluation share assumptions about speed and departure. No live data or measured forecast performance at Linnaeus University is available.</p>`;
const walkText = `<h3>Walk through a study area</h3>
<p>Drag to look around. With the room focused, use W and S to walk, A and D to move sideways, or the arrow keys to walk and turn. On touchscreens, hold the arrows. Entrance restores the starting view. Use the room menu to change areas.</p>
<p>The small plan shows your position. Green chairs are available. Blue chairs show arrivals and grey chairs were already occupied. Gold marks the selected desk. Find free desk moves the camera to an open desk without reserving it. Entering from a seated student's arrival shows their illustrative desk. View a numbered arrival or choose Across desk to face a seated student. From Across desk, choose Close-up to see the student’s face. Keyboard moves over the shoulder. Chair side brings you back. Press Play at 1× to watch students type, blink and shift in their chairs. Pausing freezes both movement and occupancy. Walking inside never changes the clock or the simulation.</p>
<p>The rooms, lighting and views through the windows are illustrative. The face textures depict fictional adults and repeat across the simulation. This is not a map for indoor navigation.</p>`;
const roomText = `<h3>Illustrative study areas</h3>
<p>The seven library names and their study types follow the <a href="https://www.lnu.se/globalassets/dokument---gemensamma/bibliotek/pa-biblioteket/aktivitetszoner-ubvaxjo.pdf">university’s study-zone overview</a>. Silent is for individual study. Quiet allows low conversation. Social permits discussion.</p>
<p>Each level is a schematic. Floor shapes, furniture, counts and layouts are invented. The spaces in B and G are entirely hypothetical. Select a level to enlarge it, then select it again to return.</p>
<p>The illustrative pools hold 50, 30 and 40 places. Grey chairs were already occupied, blue chairs show new arrivals and green chairs are still free. A fixed seating order distributes arrivals for display. It does not predict where a particular person will sit.</p>`;
let studentId = 31,
  trips,
  drawDesk,
  lastRun,
  lastId;
const selected = () => trips[settings.policy];
const shortName = (d) => (d === "UB" ? "Library" : "Building " + d);
const finished = () => mode === "journey" && t >= selected().arrival;
function prepareTrips() {
  studentId = Math.min(studentId, settings.students);
  if (lastRun === run && lastId === studentId) return;
  lastRun = run;
  lastId = studentId;
  trips = journeys(run, studentId);
  if ($("pupil").length !== settings.students) {
    $("pupil").replaceChildren(
      ...Array.from(
        { length: settings.students },
        (_, i) => new Option("Student #" + (i + 1), i + 1),
      ),
    );
  }
  $("pupil").value = String(studentId);
  if (!$("choices").children.length) {
    for (const policy of Object.keys(policies)) {
      const b = document.createElement("button");
      b.dataset.plan = policy;
      b.onclick = () => {
        if (policy === settings.policy) return;
        const seconds = equivalentTime(selected(), trips[policy], t);
        change({ ...settings, policy }, true, seconds);
      };
      $("choices").append(b);
    }
  }
  for (const b of $("choices").children) {
    const p = trips[b.dataset.plan];
    b.setAttribute("aria-pressed", p.policy === settings.policy);
    b.innerHTML = `<b>${policies[p.policy]}</b><span>${shortName(p.target)} · ${Math.round(p.metres)} m</span><span>${stamp(p.arrival)} · <em class="${p.seated ? "seated" : ""}">${p.seated ? "Seat" : "Full"}</em></span>`;
  }
  const p = selected(),
    why = explanation(trips, settings.policy);
  $("reason").textContent = why.order + " " + why.result + why.extra;
  $("priorCount").textContent = shortName(p.target) + " before #" + p.id + " arrives";
  $("freeCount").textContent = p.free + " of " + p.capacity + " free";
  $("freeCount").dataset.full = p.free === 0;
  $("vacancies").innerHTML =
    "<i></i>".repeat(p.capacity - p.free) + '<i class="open"></i>'.repeat(p.free);
}
function drawStudent() {
  const p = selected(),
    f = progress(p, t),
    done = finished();
  const stopped = t < p.depart;
  const place = shortName(p.target);
  const title = "Building " + p.o + " → " + place;
  const status = stopped
    ? "Leaves at " + stamp(p.depart)
    : Math.max(1, Math.round((1 - f) * p.metres)) + " m left";
  const label = done
    ? place + " · " + (p.seated ? "Seat found in " + p.desk.name : "No free seats")
    : title + " · " + status;
  $("routeReadout").textContent = label;
  $("routeReadout").dataset.arrived = done;
  $("walk").hidden = $("attribution").hidden = done;
  $("arrivalSeats").hidden = $("desk").hidden = !done;
  $("perspective").disabled = done;
  const taken = frame(plan(), t).counts[p.target];
  if (done) {
    drawDesk(p.target, String(p.desk?.level ?? 0), p.capacity, taken, p.desk);
  } else {
    $("walk").setAttribute("aria-label", "Student #" + p.id + ". " + label);
    map.track($("walk"), plan(), p, t, $("perspective").value);
  }
  $("legend").textContent = done
    ? "Student #" +
      p.id +
      " · " +
      (p.seated ? "Seated" : "Missed a seat") +
      " at " +
      stamp(p.arrival)
    : (stopped
        ? "Waiting at " + p.o
        : Math.floor(p.metres * f) + " of " + Math.round(p.metres) + " m walked") +
      " · Arrival " +
      stamp(p.arrival);
  $("tip").textContent = done
    ? "Illustrative study level · Simulated seats"
    : place + " · " + (p.capacity - taken) + " of " + p.capacity + " seats still free";
}
function startJourney() {
  if (mode === "journey") return;
  pause();
  prepareTrips();
  t = selected().depart;
  $("speed").value = "5";
  switchView("journey");
}
function initJourney() {
  drawDesk = createInterior($("desk"));
  $("pupil").onchange = () => {
    pause();
    const p = selected();
    studentId = +$("pupil").value;
    prepareTrips();
    at(equivalentTime(p, selected(), t));
  };
  $("perspective").onchange = drawStudent;
  $("enterDesk").onclick = () => {
    const p = selected(),
      index = Math.max(0, roomNames(p.target).indexOf(p.desk?.name));
    visit(p.target, index, p.seated ? p.id : 0);
  };
  $("allRooms").onclick = () => showInside(selected().target);
  $("depart").onclick = () => {
    pause();
    at(selected().depart);
  };
  $("arrive").onclick = () => {
    pause();
    at(selected().arrival);
  };
  $("why").onclick = () => {
    const p = selected(),
      why = explanation(trips, settings.policy);
    dialog(
      "Student #" + p.id + " · " + policies[p.policy],
      `<h3>Why this route?</h3><p>${why.rule} ${why.choice}${why.tradeoff}</p>
       <h3>What happens at ${stamp(p.arrival)}?</h3><p>${p.demand === 1 ? "One student heads" : p.demand + " students head"} to ${names[p.target]}. ${why.order} ${why.result}${why.extra}</p>
       <table><thead><tr><th>Plan</th><th>Walk to</th><th>Ahead</th><th>Free on arrival</th></tr></thead><tbody>
       ${Object.values(trips)
         .map(
           (q) =>
             `<tr class="${p === q ? "active" : ""}"><td>${policies[q.policy]}</td><td>${shortName(q.target)}</td><td>${q.ahead}</td><td>${q.free} / ${q.capacity}</td></tr>`,
         )
         .join("")}</tbody></table>
       <p>These are three replays of the same simulated group. A suggestion never reserves a seat. Seats go in arrival order, with lower student numbers first in a tie. Desks are illustrative.</p>`,
      [
        [
          "View arrival",
          () => {
            close();
            at(p.arrival);
          },
        ],
        ["Close", close],
      ],
    );
  };
}

let mode = "campus",
  predict,
  prediction,
  drawInterior,
  drawForecast;
const currentBuilding = () => $("building").value;
const levelNames = (d) => layouts[d].map((pair) => pair.map((a) => a[0]).join(" + "));
function chooseBuilding(building, level = "all") {
  $("building").value = building;
  $("level").replaceChildren(
    new Option("All levels", "all"),
    ...levelNames(building).map((text, i) => new Option(text, String(i))),
  );
  $("level").value = level;
}
let previousSpeed;
function visit(
  d,
  index = 0,
  id = 0,
  light = $("light").value === "warm" ? "warm" : "day",
  preset = "",
  previewSize = 0,
) {
  pause();
  if (mode !== "room") previousSpeed = $("speed").value;
  $("speed").value = "1";
  roomView.enter(d, index, id, light, preset, previewSize);
  switchView("room", d, "all");
  $("roomWorld").focus({ preventScroll: true });
  $("viewer").scrollIntoView({ block: "nearest" });
}
function switchView(next, building = currentBuilding(), level = $("level").value) {
  if (mode === "journey" && next !== "journey") {
    pause();
    map.track();
  }
  if (mode === "room" && next !== "room") {
    roomView.leave();
    if (next !== "journey") $("speed").value = previousSpeed;
  }
  if (next === "planner") {
    pause();
    $("planner").scrollTop = 0;
  }
  mode = next;
  $("planner").hidden = mode !== "planner";
  $("room").hidden = mode !== "room";
  $("journey").hidden = mode !== "journey";
  if (mode === "journey") prepareTrips();
  if (map) squareTools();
  $("viewer").dataset.mode = next;
  for (const el of document.querySelectorAll("#modes button"))
    el.setAttribute("aria-pressed", el.dataset.mode === (next === "room" ? "inside" : next));
  $("inside").hidden = mode !== "inside";
  $("forecast").hidden = mode !== "forecast";
  chooseBuilding(building, level);
  if (run) at(t);
}
function showInside(d) {
  close();
  switchView("inside", d, "all");
  $("viewer").scrollIntoView({ block: "nearest" });
}
function drawExtra() {
  if (!run || mode === "campus") return;
  if (mode === "journey") return drawStudent();
  if (mode === "room") return roomView.update(plan(), t, !!raf);
  prediction ??= predict(inputs(run, settings.policy), true);
  if (mode === "planner")
    return planner.update(run.seats, prediction, settings.policy, settings.students, run.duration);
  if (mode === "forecast") {
    drawForecast(run, plan(), prediction, t);
    $("legend").innerHTML =
      '<span><i class="swatch new"></i>Median</span><span><i class="swatch band"></i>10th–90th</span><span><i class="swatch"></i>Replay</span>';
    $("tip").textContent = "Simulated · forecast every 5 s";
  } else {
    const d = currentBuilding(),
      cap = run.seats[d],
      taken = frame(plan(), t).counts[d],
      p = forecastAt(prediction[d], t);
    drawInterior(d, $("level").value, cap, taken);
    $("remaining").textContent = cap
      ? cap - taken + " of " + cap + " initial seats still free"
      : "Closed for this simulation";
    $("estimate").textContent = cap
      ? "Forecast at " +
        stamp(p.second) +
        " · " +
        (cap - p.median) +
        " free (" +
        (cap - p.high) +
        "–" +
        (cap - p.low) +
        ")"
      : "No arrivals";
    $("legend").innerHTML = cap
      ? '<span><i class="swatch"></i>Free</span><span><i class="swatch prior"></i>Already taken</span><span><i class="swatch new"></i>New arrival</span>'
      : "No seats available";
    $("tip").textContent = "Illustrative layout · simulated seats";
  }
}
function initViews() {
  roomView = createRoomView(drawExtra);
  $("backBreak").onclick = () => switchView("planner");
  planner = createPlanner(
    routes,
    map.ground,
    (d, index, seconds, group, lighting) => {
      at(seconds);
      visit(d, index, 0, lighting, "", group);
    },
    dialog,
  );
  $("visit").onclick = () => visit(stops.includes($("view").value) ? $("view").value : "UB");
  $("visitArea").onclick = () =>
    visit(currentBuilding(), $("level").value === "all" ? 0 : 2 * Number($("level").value));
  $("planView").onclick = () => {
    const [building, n] = roomView.params();
    switchView("inside", building, String(Math.floor(+n / 2)));
  };
  $("roomInfo").onclick = () => dialog("Walk inside", walkText + roomText);
  initJourney();
  predict = forecaster(routes);
  drawInterior = createInterior($("cutaway"), (level) => {
    $("level").value = $("level").value === level ? "all" : level;
    drawExtra();
  });
  drawForecast = createChart($("chart"), (seconds) => {
    pause();
    at(seconds);
  });
  chooseBuilding("UB");
  for (const b of document.querySelectorAll("#modes button")) {
    b.disabled = false;
    b.onclick =
      b.dataset.mode === "journey"
        ? startJourney
        : () => {
            if (mode === "room" && b.dataset.mode === "inside") $("planView").click();
            else if (mode === "journey" && b.dataset.mode === "inside")
              switchView("inside", selected().target, "all");
            else switchView(b.dataset.mode);
          };
  }
  $("building").onchange = () => {
    chooseBuilding(currentBuilding());
    drawExtra();
  };
  $("level").onchange = drawExtra;
  $("modelInfo").onclick = () => dialog("Forecast method", modelText);
  $("layoutInfo").onclick = () => dialog("Study spaces", roomText);
  const observer = new ResizeObserver(drawExtra);
  for (const id of ["cutaway", "chart", "journeyScene"]) observer.observe($(id));
}
function outlookCSV() {
  prediction ??= predict(inputs(run, settings.policy), true);
  const rows = [
    [
      "scenario",
      "students",
      "origin",
      "load",
      "closed",
      "follow_percent",
      "area",
      "seconds_after_noon",
      "initial_seats",
      "low_p10",
      "median",
      "high_p90",
      "probability_full",
      "replay_taken",
      "simulated",
    ],
  ];
  for (let time = 0; time <= run.duration; time += step) {
    const count = frame(plan(), time).counts;
    for (const d of stops) {
      const f = forecastAt(prediction[d], time);
      rows.push([
        settings.policy,
        settings.students,
        settings.origin,
        settings.load,
        settings.closed,
        settings.follow,
        d,
        time,
        run.seats[d],
        f.low,
        f.median,
        f.high,
        f.full ?? "",
        count[d],
        true,
      ]);
    }
  }
  download("AfterClass-forecast.csv", rows.map((r) => r.join(",")).join("\r\n"), "text/csv");
}
function viewImage() {
  if (mode === "campus") return map.image();
  if (mode === "room") return roomView.capture();
  drawExtra();
  if (mode === "journey") return $(finished() ? "desk" : "walk").toDataURL("image/jpeg", 0.9);
  return $(mode === "inside" ? "cutaway" : "chart").toDataURL("image/png");
}
function caption() {
  if (mode === "room") return roomView.caption();
  if (mode === "journey")
    return (
      "Student #" +
      studentId +
      " · " +
      $("routeReadout").textContent +
      " · " +
      $("reason").textContent +
      " · Simulated walk and illustrative seating · © OpenStreetMap contributors"
    );
  if (mode === "campus")
    return [
      $("view").selectedOptions[0].textContent,
      $("layer").selectedOptions[0].textContent,
      map.isSquare() && !map.has3D
        ? "Fixed camera · low sun (illustrative)"
        : $("light").disabled || !map.has3D
          ? "2D"
          : $("light").selectedOptions[0].textContent + " (illustrative)",
      "© OpenStreetMap contributors",
    ].join(" · ");
  if (mode === "inside")
    return (
      names[currentBuilding()] +
      " · " +
      $("level").selectedOptions[0].textContent +
      " · " +
      $("remaining").textContent +
      " · " +
      $("estimate").textContent
    );
  return "Seats taken · blue forecast with 10th–90th percentile range · green simulated replay";
}

const sources = `<h3>AfterClass · Växjö campus</h3>
<p>Independent research prototype by Nabil Al-Harethi. No university affiliation is implied. Occupancy, departures and choices are simulated. No live bookings, class schedules or student records are used.</p>
<h3>Try the experiment</h3><p>Play the timeline from noon. Each dot is a simulated student. Select a building label to inspect the group or highlight its paths. The map shows seats taken so far out of starting vacancies. Final demand shows everyone sent there. Orange means someone misses a seat.</p>
<p>Drag to pan, Shift-drag to rotate and tilt, scroll or pinch to zoom. With the map focused, use arrow keys, Q/E and +/−. Use Study areas for a keyboard alternative to the labels.</p>
<h3>Follow a student</h3>
<p>Choose a simulated student. Play follows the mapped walk and pauses at arrival. Overhead shows the surrounding group. Use Arrival to skip the walk. A gold ring marks a successful arrival on an illustrative study level. A missed seat shows a full study area. The strip counts vacancies across the building just before the student arrives. The room illustration follows the clock.</p>
<p>Select a plan to compare the same fraction of the walk or the same student's arrival. Recommendations never reserve desks. The room and desk illustrate the order in which places filled. Walking around the illustrative room adds no time to the simulated journey. Without WebGL 2 the moving camera uses a simplified flat terrain and building model.</p>
<h3>Library square</h3>
<p>Choose Watch library arrivals for a 1× replay starting three seconds before the most students are on the final approach. Eye level lowers the camera to standing height. Drag or use the arrow keys to orbit. Without WebGL 2 the camera angles and low sun are fixed. The figures show only students headed for the library and the totals cover all buildings. Select Campus model to hide them. The animation uses the same route distances, departure times and arrivals as the map.</p>
<p>The library façade takes visual cues from <a href="https://commons.wikimedia.org/wiki/File:LNU_University_Library.JPG">an entrance photograph</a> and <a href="https://commons.wikimedia.org/wiki/File:LNU_Library_-_winter.jpg">a corner view</a>. Architectural details, furniture, student appearances and lighting are illustrative. Lighting is independent of the replay clock and actual weather.</p>
<h3>What changes?</h3>
<p>Most free seats sends everyone to the largest open pool. Nearest building uses each person's shortest walk. Coordinated matches students to slots to minimize total walking distance. If there are too few seats the extra students walk to their nearest open area. A suggestion never reserves a seat.</p>
<p>Everyone who ignores the suggestion goes to the nearest open building. Seats go to the first arrivals. No one leaves or tries again. Walking speeds vary between 60 and 90 m/min, with departures in the first 45 seconds. The same seeded group is used in each comparison.</p>
<p>Hypothetical free seats in the library, B and G respectively are 50/30/40 on quiet days, 35/21/28 on typical days and 20/12/16 in exam week. Closing a destination removes its capacity. All seats are modeled as interchangeable.</p>
${walkText}${roomText}${breakMethod}${modelText}
<p><a href="pilot.html" target="_blank" rel="noopener">Open the arrival worksheet</a> to test a proposed walk with synthetic practice data or aggregate counts.</p>
<h3>Data and limits</h3>
<p><a href="https://www.lnu.se/en/student/during-your-studies/bookable-work-places/">Linnaeus University study spaces</a> · <a href="https://www.lnu.se/en/library/about-the-library/study-environment/">Library study zones</a>. Consult university services for actual spaces and booking rules.</p>
<p>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, January 2027, <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>. <a href="campus.bin" download>Download the derived database</a>. The paths are shortest outdoor walks between approximate meeting points. Building details, heights and trees are illustrative. No indoor or accessibility routing.</p>
<p>Elevation produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The licensors and bodies responsible for the Copernicus programme have no liability for use of these data.</p>
<p>Review changes sends only the brief and six settings to DeepSeek via OrcaRouter. You can edit or discard the proposal. The browser independently calculates paths and outcomes.</p>`;
const close = () => $("dialog").close();
$("close").onclick = close;
function dialog(title, content, actions = [["Close", close]]) {
  roomView?.stop();
  pause();
  $("title").textContent = title;
  $("body").innerHTML = content;
  $("actions").replaceChildren();
  for (const [label, fn] of actions) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = fn;
    $("actions").append(b);
  }
  if (!$("dialog").open) $("dialog").showModal();
  $("dialog").scrollTop = 0;
}
$("about").onclick =
  $("dem").onclick =
  $("source").onclick =
    () => dialog("Data and method", sources);
const fields = {
  policy: ["Advice", policies],
  students: ["Students", null],
  origin: [
    "Leaving",
    {
      mixed: "Five buildings",
      ...Object.fromEntries(starts.map((n) => [n, "Building " + n])),
    },
  ],
  load: [
    "Initial seats",
    {
      typical: "Typical · 84",
      exam: "Exam week · 48",
      quiet: "Quiet day · 120",
    },
  ],
  closed: ["Closure", { none: "All open", ...names }],
  follow: ["Follow advice", Object.fromEntries([0, 25, 50, 75, 100].map((n) => [n, n + "%"]))],
};
function drawForm(el, s, onChange) {
  el.innerHTML = Object.entries(fields)
    .map(
      ([k, [label, opts]]) =>
        `<label class="field">${label}${
          opts
            ? `<select name="${k}">${Object.entries(opts)
                .map(([v, n]) => `<option value="${v}">${n}</option>`)
                .join("")}</select>`
            : '<input type="number" name="students" required min="1" max="200" step="1">'
        }</label>`,
    )
    .join("");
  for (const k in fields) el.elements[k].value = s[k];
  el.onsubmit = (e) => e.preventDefault();
  el.onchange = () => {
    if (!el.reportValidity()) return;
    onChange(readForm(el));
  };
}
function readForm(el) {
  const q = Object.fromEntries(new FormData(el));
  q.students = +q.students;
  q.follow = +q.follow;
  return q;
}
const plan = () => run.plans[settings.policy];
function stop() {
  request?.abort();
  request = null;
  $("status").textContent = "";
  $("send").disabled = false;
}
function pause() {
  if (raf && mode === "room") roomView.settle();
  cancelAnimationFrame(raf);
  raf = 0;
  $("play").textContent = run && (t >= run.duration || finished()) ? "Replay" : "Play";
}
function squareTools() {
  const square = map.isSquare();
  $("tour").hidden = mode !== "campus";
  $("visit").hidden = square;
  $("height").hidden = $("leaveSquare").hidden = $("enterLibrary").hidden = !square;
  $("height").textContent = $("view").value === "eye" ? "Elevated" : "Eye level";
  $("watch").hidden = busiest == null;
  $("watch").textContent = square ? "Watch arrivals" : "Watch library arrivals";
}
function watchArrivals() {
  if (busiest == null) return;
  pause();
  $("layer").value = "routes";
  $("speed").value = "1";
  map.highlight(null);
  if (!map.isSquare()) map.go("square");
  at(busiest);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) play();
}
function at(seconds) {
  t = Math.min(run.duration, Math.max(0, seconds));
  if (mode === "campus") map.setTime(t);
  $("time").value = Math.floor(t);
  $("clock").value = stamp(t);
  if (mode !== "campus") {
    drawExtra();
    if (!raf) pause();
    return;
  }
  const r = frame(plan(), t);
  const stat = (c, n, label) => `<span><i class="swatch ${c}"></i>${n} ${label}</span>`;
  const layer = $("layer").value;
  $("legend").innerHTML =
    layer === "plain"
      ? "Approximate building heights"
      : layer === "load"
        ? stat("", "", "Within capacity") + stat("lost", "", "Over capacity")
        : stat("new", r.walking, "walking") +
          stat("", r.seated, "seated") +
          stat("lost", r.missed, "missed");
  $("tip").textContent =
    layer === "plain"
      ? "Drag to pan · Shift + drag to rotate"
      : layer === "load"
        ? "Students sent / starting seats"
        : (r.waiting ? r.waiting + " waiting to leave · " : "") + "Seats taken / starting seats";
  if (map.isSquare())
    $("tip").textContent =
      layer === "routes"
        ? "Campus totals · Drag to orbit the library"
        : layer === "load"
          ? "Final demand / starting seats"
          : "Illustrative model · Drag to orbit";
  if (map.isSquare() && !map.has3D)
    $("tip").textContent =
      layer === "routes" ? "Campus totals · Fixed camera · Low sun" : "Fixed camera · Low sun";
  if (!raf) pause();
}
function play() {
  if (raf) return pause();
  if (finished()) at(selected().depart);
  else if (t >= run.duration) at(0);
  let start = performance.now();
  function tick(now) {
    const delta = (now - start) / 1000;
    if ((mode === "journey" || mode === "room") && delta < 1 / 30) {
      raf = requestAnimationFrame(tick);
      return;
    }
    start = now;
    const end = mode === "journey" ? selected().arrival : run.duration;
    at(Math.min(end, t + delta * Number($("speed").value)));
    if (t >= end) return pause();
    raf = requestAnimationFrame(tick);
  }
  $("play").textContent = "Pause";
  raf = requestAnimationFrame(tick);
}
function change(q, redraw = true, seconds) {
  if (!valid(q)) return;
  if (mode === "room" && roomView.isPreview()) switchView("planner");
  const previous = mode === "journey" && seconds === undefined ? selected() : null;
  pause();
  stop();
  settings = q;
  prediction = null;
  run = compare(routes, q);
  if (mode === "journey") prepareTrips();
  seconds ??= previous ? equivalentTime(previous, selected(), t) : t;
  if (redraw) drawForm($("settings"), q, (v) => change(v, false));
  const r = plan();
  busiest = arrivalStart(r, routes);
  squareTools();
  $("summary").innerHTML =
    "<h2>Seated on the first try</h2>" +
    Object.entries(run.plans)
      .map(([k, p]) => {
        const on = q.policy === k ? "selected" : "";
        return `<div class="row ${on}"><span>${policies[k]}</span><span><b>${p.seated}</b> / ${q.students}</span></div><div class="meter ${on}"><i style="width:${(100 * p.seated) / q.students}%"></i></div>`;
      })
      .join("") +
    `<p><b class="gain">${r.missed}</b> without a seat · ${Math.round(r.mean)} m average walk</p><p class="muted">Simulated · ${run.followers} follow advice</p>`;
  $("time").max = run.duration;
  map.update(run, r, seconds);
  at(seconds);
  if (location.hash && !restoring) history.replaceState(null, "", location.pathname);
}
function rank() {
  const sweep = [0, 25, 50, 75, 100]
    .map((follow) => {
      const r = follow === settings.follow ? run : compare(routes, { ...settings, follow });
      return `<tr class="${follow === settings.follow ? "active" : ""}"><td><button class="link" data-follow="${follow}">${follow}%</button></td>${Object.values(
        r.plans,
      )
        .map(
          (p) =>
            `<td class="sensitivity"><div>${p.seated}</div><div class="meter"><i style="width:${(100 * p.seated) / settings.students}%"></i></div></td>`,
        )
        .join("")}</tr>`;
    })
    .join("");
  const rows = Object.entries(run.plans)
    .map(
      ([key, p]) =>
        `<tr class="${key === settings.policy ? "active" : ""}"><td><button class="link" data-key="${key}">${policies[key]}</button></td><td>${p.seated}</td><td>${p.missed}</td><td>${Math.round(p.mean)} m</td></tr>`,
    )
    .join("");
  dialog(
    "Compare plans",
    `<p>First arrivals after a simulated lecture. Select a plan to replay it from noon.</p><table><thead><tr><th>Advice</th><th>Seated</th><th>Missed</th><th>Mean walk</th></tr></thead><tbody>${rows}</tbody></table><h3>What if fewer students follow the advice?</h3><p class="small">Each number shows how many of the ${settings.students} students get a seat. Choose a percentage to replay ${policies[settings.policy]}.</p>
    <table><thead><tr><th>Follow</th><th>Most free</th><th>Nearest</th><th>Coordinated</th></tr></thead><tbody>${sweep}</tbody></table>
    <p class="small">Same people, departure times, walking speeds and available seats. Everyone who ignores advice takes the nearest option.</p>`,
  );
  for (const b of $("body").querySelectorAll("[data-key],[data-follow]"))
    b.onclick = () => {
      close();
      $("layer").value = "routes";
      change(
        {
          ...settings,
          policy: b.dataset.key ?? settings.policy,
          follow: Number(b.dataset.follow ?? settings.follow),
        },
        true,
        0,
      );
      if (mode === "campus") {
        map.go("campus");
        at(0);
      }
      $("viewer").scrollIntoView({ block: "nearest" });
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) play();
    };
}
function inspect(key) {
  const byOrigin = starts.includes(key);
  const people = plan().people.filter((a) => !key || a.o === key || a.target === key);
  const rows = stops
    .filter((d) => !stops.includes(key) || key === d)
    .map((d) => {
      const group = people.filter((a) => a.target === d),
        got = group.filter((p) => p.seated).length;
      return `<tr class="${d === key ? "active" : ""}"><td><button class="link" data-area="${d}">${d === "UB" ? "Library" : names[d]}</button></td><td>${run.seats[d]}</td><td>${group.length}</td><td>${got}</td><td>${group.length - got}</td></tr>`;
    });
  dialog(
    key ? names[key] || "Leaving building " + key : "Study areas",
    `<p>${policies[settings.policy]} · ${people.length} simulated students${byOrigin ? " from " + key : key ? " sent here" : ""}. Seats are starting vacancies for the whole group.</p><table><thead><tr><th>Area</th><th>Seats</th><th>Sent</th><th>Seated</th><th>Missed</th></tr></thead><tbody>${rows.join("")}</tbody></table><p class="small">Select an area to isolate its routes. Tap empty map space to restore all routes.</p>`,
    key
      ? [
          ...(stops.includes(key) ? [["Go inside", () => showInside(key)]] : []),
          ["All areas", () => inspect()],
          ["Show routes", () => focus(key)],
        ]
      : [
          ["Go inside", () => showInside(currentBuilding())],
          ["Close", close],
        ],
  );
  for (const b of $("body").querySelectorAll("[data-area]"))
    b.onclick = () => focus(b.dataset.area);
}
function focus(key) {
  close();
  switchView("campus");
  $("layer").value = "routes";
  map.go("campus");
  map.highlight(key);
  at(75);
  $("viewer").scrollIntoView({ block: "nearest" });
}
function proposal(q) {
  dialog("Review changes", '<form id="draft" class="draft"></form><div id="preview"></div>', [
    ["Discard", close],
    [
      "Apply",
      () => {
        const f = $("draft");
        if (!f.reportValidity()) return;
        close();
        $("layer").value = "routes";
        change(readForm(f), true, 75);
        map.go("campus");
        at(75);
      },
    ],
  ]);
  function preview(v) {
    const r = compare(routes, v).plans[v.policy];
    const edits = Object.keys(fields)
      .filter((k) => settings[k] !== v[k])
      .map((k) => fields[k][0] + " · " + (fields[k][1]?.[v[k]] ?? v[k]));
    $("preview").textContent =
      (edits.join(" / ") || "No changes") +
      ". " +
      r.seated +
      " of " +
      v.students +
      " would find a seat on their first try.";
  }
  drawForm($("draft"), q, preview);
  preview(q);
}
$("prompt").oninput = stop;
$("example").onclick = () => {
  stop();
  $("prompt").value = examples[(example = (example + 1) % examples.length)];
};
$("ask").onsubmit = async (e) => {
  e.preventDefault();
  if (!map) return;
  const prompt = $("prompt").value.replace(/\s+/gu, " ").trim();
  if (!prompt) return;
  stop();
  const current = (request = new AbortController());
  const timeout = setTimeout(() => current.abort(), 29000);
  $("send").disabled = true;
  $("status").textContent = "Waiting for DeepSeek…";
  try {
    const res = await fetch("/api/research/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: current.signal,
      body: JSON.stringify({ task: "afterclass", current: settings, prompt }),
    });
    const result = res.ok ? await res.json() : null;
    if (request !== current) return;
    if (!valid(result)) {
      $("status").textContent =
        res.status === 422
          ? "Try a specific change to the number of students or study areas."
          : res.status === 429
            ? "Request limit reached. Try later."
            : "DeepSeek unavailable. Use the settings above.";
      return;
    }
    $("status").textContent = "";
    proposal(result);
  } catch {
    if (request === current)
      $("status").textContent = "DeepSeek unavailable. Use the settings above.";
  } finally {
    clearTimeout(timeout);
    if (request === current) {
      request = null;
      $("send").disabled = false;
    }
  }
};
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function save() {
  const url = new URL(location.pathname, location.origin);
  const checking = mode === "room" && roomView.isPreview();
  url.hash =
    (mode === "planner" || checking
      ? "v9/"
      : mode === "room"
        ? roomView.version()
        : mode === "journey"
          ? "v4/"
          : mode === "campus"
            ? "v3/"
            : "v2/") +
    [
      ...Object.keys(defaults).map((k) => settings[k]),
      $("view").value,
      $("layer").value,
      mode === "room" || mode === "journey" ? t : Math.floor(t),
      ...(checking
        ? [...planner.params(), "replay", $("roomLight").value]
        : mode === "planner"
          ? planner.params()
          : mode === "room"
            ? roomView.params()
            : mode === "journey"
              ? [studentId, $("perspective").value, $("speed").value, $("light").value]
              : mode === "campus"
                ? [$("light").value, $("speed").value]
                : [mode, currentBuilding(), $("level").value]),
    ]
      .map(encodeURIComponent)
      .join("/");
  const csv = () => {
    const rows = [
      [
        "policy",
        "area",
        "starting_free",
        "sent",
        "seated",
        "missed",
        "mean_walk_m_all",
        "students",
        "origin",
        "load",
        "closed",
        "follow_percent",
      ],
    ];
    for (const [k, p] of Object.entries(run.plans))
      for (const d of stops) {
        const a = p.totals[d];
        rows.push([
          k,
          d,
          a.capacity,
          a.sent,
          a.seated,
          a.sent - a.seated,
          p.mean.toFixed(2),
          settings.students,
          settings.origin,
          settings.load,
          settings.closed,
          settings.follow,
        ]);
      }
    download("AfterClass-simulation.csv", rows.map((r) => r.join(",")).join("\r\n"), "text/csv");
  };
  const report = () => {
    const rows = Object.entries(run.plans)
      .map(
        ([k, p]) =>
          `<tr><td>${policies[k]}</td><td>${p.seated}</td><td>${p.missed}</td><td>${p.mean.toFixed(1)} m</td></tr>`,
      )
      .join("");
    const params = Object.entries(fields)
      .map(([k, [n, opts]]) => n + " · " + (opts?.[settings[k]] ?? settings[k]))
      .join(" / ");
    download(
      "AfterClass-simulation.html",
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AfterClass · simulated study spaces</title>
 <style>body{max-width:920px;margin:12px auto;padding:10px;font:15px/1.5 system-ui;color:#172125}h1{font-size:21px}img{width:100%;margin-top:12px}table{border-collapse:collapse;width:100%}td,th{padding:5px;text-align:right;border-bottom:1px solid #ccc}th:first-child,td:first-child{text-align:left}</style>
 <h1>AfterClass · Växjö campus simulation</h1><p>${params}</p>
 <table><tr><th>Plan</th><th>Seated</th><th>Missed</th><th>Mean walk</th></tr>${rows}</table>
 ${mode === "planner" ? planner.report() : `<img src="${viewImage()}" alt="AfterClass simulation view"><p>${$("clock").value} · ${caption()}</p>`}
 ${sources.replace('href="pilot.html"', 'href="https://www.nabil.se/research/afterclass/pilot.html"').replace(/<a href="campus.bin".*?<\/a>\./, "")}</html>`,
      "text/html",
    );
  };
  dialog(
    "Export",
    '<p>Share the settings, time and location preset. Break links include both buildings, timing, space preference and chosen stop. Campus links include the lighting and replay speed. Student links include the student number and camera too. Room links open paused at 1× and preserve the selected desk view. Manual camera movements and the written request stay private.</p><input id="url" aria-label="Share link" readonly><button id="copy" class="link">Copy link</button>',
    [
      ["Plans (CSV)", csv],
      ["Forecast data", outlookCSV],
      ["Report (HTML)", report],
    ],
  );
  $("url").value = url.href;
  $("copy").onclick = async () => {
    $("url").select();
    try {
      await navigator.clipboard.writeText(url.href);
      $("copy").textContent = "Copied";
    } catch {
      $("copy").textContent = "Copy the selected link";
    }
  };
}
function reset() {
  planner.restore();
  studentId = 31;
  $("perspective").value = "walk";
  switchView("campus", "UB", "all");
  $("prompt").value = examples[(example = 0)];
  $("layer").value = "routes";
  $("speed").value = "15";
  $("light").value = "day";
  map.go("campus");
  change(defaults, true, 85);
}
let restoring = false;
function restore() {
  try {
    const [version, students, origin, load, closed, follow, policy, view, layer, time, ...extra] =
      location.hash.slice(1).split("/").map(decodeURIComponent);
    const q = {
      students: +students,
      origin,
      load,
      closed,
      follow: +follow,
      policy,
    };
    const exists = (id, v) => [...$(id).options].some((o) => o.value === v);
    if (
      ((version === "v1" && !extra.length) ||
        (version === "v9" &&
          (validBreak(extra) ||
            (extra.length === 9 &&
              validBreak(extra.slice(0, 7)) &&
              extra[7] === "replay" &&
              exists("roomLight", extra[8])))) ||
        (((version === "v5" && extra.length === 4) ||
          (extra.length === 5 &&
            +extra[3] > 0 &&
            ((version === "v6" && extra[4] === "across") ||
              (version === "v7" && extra[4] === "typing") ||
              (version === "v8" && extra[4] === "close")))) &&
          stops.includes(extra[0]) &&
          /^\d$/.test(extra[1]) &&
          +extra[1] < roomNames(extra[0]).length &&
          exists("roomLight", extra[2]) &&
          /^(0|[1-9]\d{0,2})$/.test(extra[3]) &&
          +extra[3] <= q.students) ||
        (version === "v4" &&
          extra.length === 4 &&
          /^[1-9]\d{0,2}$/.test(extra[0]) &&
          +extra[0] <= q.students &&
          exists("perspective", extra[1]) &&
          exists("speed", extra[2]) &&
          exists("light", extra[3])) ||
        (version === "v3" &&
          extra.length === 2 &&
          exists("light", extra[0]) &&
          exists("speed", extra[1])) ||
        (version === "v2" &&
          extra.length === 3 &&
          ["inside", "forecast"].includes(extra[0]) &&
          stops.includes(extra[1]) &&
          ["all", ...layouts[extra[1]].map((_, i) => String(i))].includes(extra[2]))) &&
      valid(q) &&
      exists("view", view) &&
      exists("layer", layer) &&
      (["v4", "v5", "v6", "v7", "v8", "v9"].includes(version)
        ? /^\d{1,4}(?:\.\d{1,20})?$/
        : /^\d{1,4}$/
      ).test(time)
    ) {
      $("layer").value = layer;
      $("light").value = version === "v3" ? extra[0] : "day";
      switchView("campus", "UB", "all");
      $("speed").value = version === "v3" ? extra[1] : "15";
      restoring = true;
      change(q, true, +time);
      restoring = false;
      map.go(view);
      if (version === "v9") {
        planner.restore(extra.slice(0, 7));
        switchView("planner");
        if (extra[7] === "replay") planner.preview(+time, extra[8]);
      } else if (["v5", "v6", "v7", "v8"].includes(version))
        visit(extra[0], +extra[1], +extra[3], extra[2], extra[4]);
      else if (version === "v4") {
        studentId = +extra[0];
        $("perspective").value = extra[1];
        $("speed").value = extra[2];
        $("light").value = extra[3];
        switchView("journey");
      } else if (version === "v2") switchView(...extra);
      else at(+time);
      return;
    }
  } catch {}
  reset();
}
async function start() {
  const buttons = [
    "play",
    "rank",
    "show",
    "send",
    "save",
    "reset",
    "time",
    "view",
    "light",
    "layer",
    "zoomIn",
    "zoomOut",
    "left",
    "right",
    "north",
    "flat",
  ];
  for (const id of buttons) $(id).disabled = true;
  const preview =
    /^#v[5678]\//.test(location.hash) || /^#v9\/.*\/replay\//.test(location.hash)
      ? loadSurfaces()
      : null;
  const res = await fetch("campus.bin");
  if (!res.ok) throw Error("Missing campus data");
  const data = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).json();
  routes = network(data);
  for (const id of buttons) $(id).disabled = false;
  map = setupMap(data, routes, inspect);
  initViews();
  $("time").oninput = () => {
    pause();
    at(+$("time").value);
  };
  $("play").onclick = play;
  $("watch").onclick = watchArrivals;
  $("leaveSquare").onclick = () => {
    map.go("campus");
    at(t);
  };
  $("height").onclick = () => {
    map.go($("view").value === "eye" ? "square" : "eye");
    at(t);
  };
  $("enterLibrary").onclick = () => {
    pause();
    showInside("UB");
  };
  $("view").addEventListener("change", () => at(t));
  $("view").addEventListener("locationchange", squareTools);
  $("flat").addEventListener("click", () => at(t));
  $("show").onclick = () => inspect();
  $("rank").onclick = rank;
  $("reset").onclick = reset;
  $("save").onclick = save;
  $("layer").addEventListener("change", () => {
    map.highlight(null);
    at(t);
  });
  if (preview) await Promise.race([preview, new Promise((r) => setTimeout(r, 1500))]);
  window.addEventListener("hashchange", restore);
  restore();
  $("loading").hidden = true;
}
start().catch((e) => {
  console.error(e);
  $("loading").textContent = "Campus unavailable. Reload the page.";
});
