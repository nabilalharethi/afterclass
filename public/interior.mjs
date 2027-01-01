// Explanatory models. Only the UB area names and study categories are from
// the university. Coordinates, furniture, counts and seating order are synthetic.
export const layouts = {
  UB: [
    [
      ["Lugnet", "Silent", 12],
      ["Balkongen", "Quiet", 8],
    ],
    [
      ["Torget", "Social", 6],
      ["Paradiset", "Quiet", 6],
    ],
    [
      ["Entrén", "Social", 6],
      ["Magasinet", "Quiet", 6],
    ],
    [["Underlandet", "Quiet", 6]],
  ],
  B: [
    [
      ["West tables", "Study", 8],
      ["East tables", "Study", 8],
    ],
    [
      ["Reading desks", "Study", 8],
      ["Work tables", "Study", 6],
    ],
  ],
  G: [
    [
      ["North tables", "Study", 10],
      ["South tables", "Study", 10],
    ],
    [
      ["West tables", "Study", 10],
      ["East tables", "Study", 10],
    ],
  ],
};
const colors = { Silent: "#316ca3", Quiet: "#28735e", Social: "#b0543c", Study: "#555f6a" };
const seats = { open: "#088263", prior: "#69747c", new: "#1858c1", closed: "#aaaead" };
export function seating(building, capacity, taken) {
  const areas = layouts[building].map((floor) =>
    floor.map(([name, kind, n]) => ({
      name,
      kind,
      states: Array(n),
      order: Array(n),
      free: 0,
      arrivals: 0,
    })),
  );
  const slots = areas.flat().flatMap((a) => a.states.fill(null).map((_, i) => ({ a, i })));
  if (
    !Number.isInteger(capacity) ||
    capacity < 0 ||
    capacity > slots.length ||
    !Number.isInteger(taken) ||
    taken < 0 ||
    taken > capacity
  )
    throw Error("Invalid occupancy");
  let seed = 873;
  for (let j = slots.length - 1; j > 0; j--) {
    seed = (seed * 16807) % 2147483647;
    const k = seed % (j + 1);
    [slots[k], slots[j]] = [slots[j], slots[k]];
  }
  slots.forEach(({ a, i }, j) => {
    const status =
      capacity === 0
        ? "closed"
        : j < slots.length - capacity
          ? "prior"
          : j < slots.length - capacity + taken
            ? "new"
            : "open";
    a.states[i] = status;
    a.order[i] = j - (slots.length - capacity);
    a.free += Number(status === "open");
    a.arrivals += Number(status === "new");
  });
  return areas;
}
export function createInterior(canvas, onSelect) {
  const ctx = canvas.getContext("2d");
  let hits = [],
    key = "";
  const poly = (points, fill) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  function circle(x, y, r, c) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  }
  const project = (x, y, z) => [x - 0.56 * y, 0.072 * x + 0.4 * y - z];
  function box(x, y, z, w, d, h, top, front, side) {
    const a = project(x, y, z + h),
      b = project(x + w, y, z + h),
      c = project(x + w, y + d, z + h),
      e = project(x, y + d, z + h);
    poly([e, c, project(x + w, y + d, z), project(x, y + d, z)], front);
    poly([b, c, project(x + w, y + d, z), project(x + w, y, z)], side);
    poly([a, b, c, e], top);
  }
  function plant(x, y) {
    box(x, y, 0, 14, 14, 13, "#6a664d", "#ad7c5c", "#996a48");
    for (const [dx, dy, r, c] of [
      [-2, 1, 7, "#40674f"],
      [6, 2, 7, "#588054"],
      [2, 9, 7, "#729362"],
      [2, 13, 6, "#58834e"],
    ]) {
      const [u, v] = project(x + 6 + dx, y + 6, 21 + dy);
      circle(u, v, r, c);
    }
  }
  function shelf(x, y, n) {
    box(x, y, 0, n, 8, 27, "#ebd1af", "#aa8259", "#a88153");
    for (let j = 0; j < 2; j++)
      for (let i = 2; i < n - 2; i += 4) {
        box(
          x + i,
          y + 8,
          2 + 13 * j,
          3,
          1,
          7 + ((i * 3 + j) % 5),
          ["#d9b795", "#e3c991"][j],
          ["#536b73", "#dce1dc", "#b57755", "#dec5a1", "#7e9485"][(i + j) % 5],
          "#aa9785",
        );
      }
  }
  function desk(x, y, status, index) {
    const color = seats[status];
    box(x + 1, y + 1, 0, 28, 21, 0.2, "#d7d2c7", "#cac8be", "#cac8be");
    for (const dx of [0, 25]) box(x + dx, y + 2, 0, 2, 17, 13, "#959691", "#748080", "#8f9698");
    box(x, y, 13, 28, 18, 2, "#e6c598", "#b08f6b", "#c9a67c");
    box(x + 6, y + 20, 0, 15, 12, 9, "#496569", "#545f63", "#697373");
    box(x + 6, y + 21, 9, 15, 12, 3, color, color, color);
    if (status === "prior" || status === "new") {
      box(x + 6, y + 6, 15, 13, 8, 0.8, "#767f84", "#434f5d", "#414b50");
      box(x + 6, y + 5, 16, 13, 1.5, 8, "#c9d3dd", "#324957", "#677b8c");
      const [u, v] = project(x + 14, y + 23, 19);
      const skin = ["#dbac81", "#965d46", "#c38762", "#edc097"][index % 4];
      circle(u, v, 8, color);
      for (const dir of [-1, 1]) circle(u + dir * 6 + 4, v - 1, 2.4, skin);
      circle(u + 1, v - 8, 5.9, skin);
      circle(u, v - 9, 5.4, ["#49362d", "#936749", "#573a28", "#292927"][index % 4]);
    } else if (status === "open") {
      box(x + 8, y + 5, 15, 12, 7, 0.6, "#fefbf3", "#e1d9cb", "#e1d9cb");
      box(x + 18, y + 5, 16, 2, 7, 0.6, color, color, color);
    }
    box(x + 6, y + 32, 9, 15, 2, 11, color, color, color);
  }
  function room(a, index, wide, focus) {
    const { kind, states } = a;
    const tint = colors[kind];
    box(0, 0, -10, 276, 138, 10, "#eeeae1", "#b2b6b5", "#9fa8aa");
    box(0, 136, -9, 276, 2, 4, tint, tint, tint);
    box(0, 0, 0, 276, 5, 39, "#fff", "#e0e1dc", "#b1bab9");
    box(0, 0, 0, 5, 138, 38, "#f9faf7", "#acb4b1", "#d2d7d3");
    for (let n = 0; n < 6; n++) {
      box(8 + n * 44, 5, 7, 40, 1, 26, "#aac1cc", "#9fbcca", "#829faa");
      box(9 + n * 44, 6, 7, 18, 1, 25, "#d8e6e9", "#ccdee2", "#9db8c1");
    }
    if (index % 2 === 0) shelf(11, 10, 75);
    else plant(11, 8);
    if (index % 2 === 1) shelf(183, 8, 75);
    else plant(250, 9);
    const count = states.length / 2;
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < count; col++) {
        const k = row * count + col;
        desk(24 + ((col + 0.5) * 229) / count - 14, 38 + row * 49, states[k], k + index);
      }
    if (index % 2 === 0) plant(10, 110);
    if (wide) plant(251, 114);
    if (focus?.name === a.name) {
      const col = focus.seat % count,
        row = Math.floor(focus.seat / count);
      const [x, y] = project(24 + ((col + 0.5) * 229) / count, 61 + row * 49, 19);
      ctx.beginPath();
      ctx.arc(x, y - 3, 16, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#202d37";
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffcf4d";
      ctx.stroke();
      const label = "#" + focus.id;
      ctx.font = "bold 13px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = "#202d37";
      ctx.fillRect(x - 21, y - 44, 42, 21);
      ctx.fillStyle = "white";
      ctx.fillText(label, x, y - 29);
    }
  }
  function draw(building, level, capacity, taken, focus) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const id = [
      w,
      h,
      dpr,
      building,
      level,
      capacity,
      taken,
      focus?.id,
      focus?.name,
      focus?.seat,
    ].join("/");
    if (!w || !h || id === key) return;
    key = id;
    hits = [];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#f3f5f5";
    ctx.fillRect(0, 0, w, h);
    const floors = seating(building, capacity, taken);
    const narrow = w < 665;
    const floor = floors[Number(level)];
    // Use the entire width for the selected room on small screens.
    const single = !onSelect && narrow && level !== "all";
    const items =
      level === "all"
        ? floors
        : [single ? [floor.find((a) => a.name === focus?.name) ?? floor[0]] : floor];
    const gap = h / items.length;
    const first = (h - gap * items.length) / 2;
    const accessible = [];
    for (const [i, pair] of items.entries()) {
      const n = level === "all" ? i : Number(level);
      const right = pair.length > 1;
      const space = right ? 648 : 354;
      const scale = Math.min(
        (w - (narrow ? 14 : 288)) / space,
        (gap - (narrow ? 42 : 9)) / 145,
        level === "all" ? 1.55 : 2.55,
      );
      const x0 = w / 2 - (right ? 245 : 99) * scale;
      const cy = first + gap * (i + 0.5);
      const y0 = cy - 31 * scale + (narrow ? 19 : 0);
      ctx.save();
      ctx.translate(x0, y0);
      ctx.scale(scale, scale);
      if (right) box(274, 6, -9, 22, 126, 8, "#c7cdcc", "#a4a8a6", "#9fa8aa");
      for (let side = 0; side < pair.length; side++) {
        ctx.save();
        ctx.translate(side * 294, side * 21);
        room(pair[side], n + (single ? floor.indexOf(pair[side]) : side), level !== "all", focus);
        ctx.restore();
      }
      ctx.restore();
      for (let side = 0; side < pair.length; side++) {
        const a = pair[side];
        const label = capacity ? a.free + " of " + a.states.length + " free" : "Closed";
        accessible.push(a.name + " · " + a.kind + ", " + label);
        const x = narrow
          ? right
            ? w * (side ? 0.75 : 0.25)
            : w * 0.5
          : side
            ? x0 + 580 * scale + 12
            : x0 - 80 * scale - 12;
        const y = narrow
          ? cy - (single ? Math.min(gap * 0.5, 85 * scale + 28) : gap * 0.5) + 14
          : cy + (side ? 10 : -10) * scale;
        ctx.textAlign = narrow ? "center" : side ? "left" : "right";
        ctx.fillStyle = "#212a2e";
        ctx.font = "bold " + (w < 470 ? 12 : 14) + "px Arial";
        ctx.fillText(a.name, x, y);
        ctx.font = (w < 470 ? 11 : 12) + "px Arial";
        ctx.fillStyle = "#39494e";
        ctx.fillText(a.kind + " · " + label, x, y + 15);
        const start = right ? (side ? w / 2 : 0) : 0;
        hits.push({
          x: start,
          y: cy - gap * 0.5,
          w: right ? w / 2 : w,
          h: gap,
          level: n,
          name: a.name,
          free: a.free,
        });
      }
    }
    if (focus) accessible.push("Student #" + focus.id + " seated in " + focus.name);
    canvas.setAttribute("aria-label", "Illustrative study areas. " + accessible.join(". "));
  }
  if (!onSelect) return draw;
  const find = (e) =>
    hits.find(
      (r) => e.offsetX >= r.x && e.offsetX < r.x + r.w && e.offsetY >= r.y && e.offsetY < r.y + r.h,
    );
  canvas.onclick = (e) => {
    const a = find(e);
    if (a) onSelect(String(a.level));
  };
  canvas.onpointermove = (e) => {
    const a = find(e);
    canvas.style.cursor = a ? "pointer" : "default";
    canvas.title = a ? a.name + " · " + a.free + " free seats" : "";
  };
  return draw;
}
