import { createTracking } from "./tracking.mjs";
import { backdrops, fitBackdrop, paintFigures } from "./fixed.mjs";
import { position, frame as snapshot, stops, starts } from "./simulation.mjs";
import { elevation, camera, renderer } from "./model.mjs";
import { streetMap } from "./streets.mjs";
const $ = (n) => document.getElementById(n);
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export function setupMap(data, routes, select) {
  const { blocks, grid } = data;
  let canvas = $("canvas"),
    labels = $("labels"),
    ctx = labels.getContext("2d");
  const z = elevation(grid),
    ground = streetMap(data, blocks);
  let gl;
  try {
    gl = renderer(canvas, blocks, z, ground.trees);
  } catch (error) {
    console.warn("3D campus unavailable", error);
    const fallbackCanvas = canvas.cloneNode();
    canvas.replaceWith(fallbackCanvas);
    canvas = fallbackCanvas;
  }
  const fallback = !gl && canvas.getContext("2d");
  if (!gl) {
    for (const id of ["flat", "left", "right", "north"]) $(id).disabled = true;
    $("flat").textContent = "2D";
    $("light").hidden = true;
  }
  const background = backdrops(
    () => schedule(true),
    (name) => {
      $("view").querySelector('[value="' + name + '"]').disabled = true;
      if ($("view").value === name) go("UB");
    },
  );
  const base = document.createElement("canvas"),
    local = document.createElement("canvas");

  let state,
    plan,
    cam,
    w,
    h,
    dpr,
    frame = 0,
    lastPatch = null,
    timer,
    time = 0,
    focus = null,
    targets = [];
  const c = { x: 6650, y: 7790, angle: 0, tilt: 0, span: 650 };
  const presets = () => ({
    campus: [6650, 7788, 535, 0.89, -0.24],
    all: [6650, 7795, 1000, 0.65, 0.1],
    square: [6617, 7727, 61, 1.518, -0.3],
    eye: [6617, 7727, 61, 1.7, -0.3],
    ...Object.fromEntries(
      Object.entries(data.labels).map(([name, [x, y]]) => [
        name,
        [x, y, name === "UB" ? 128 : 225, 1.02, -0.64],
      ]),
    ),
  });
  function resize() {
    const s = $("stage");
    w = s.clientWidth;
    h = s.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, Math.max(1, window.devicePixelRatio));
    for (const a of [canvas, labels]) {
      a.width = Math.round(w * dpr);
      a.height = Math.round(h * dpr);
    }
    schedule(true);
  }
  function go(name) {
    if (!gl && $("view").querySelector('[value="' + name + '"]')?.disabled) name = "UB";
    const [x, y, width, tilt, angle] = presets()[name];
    c.square = name === "square" || name === "eye";
    c.x = x;
    c.y = y;
    c.span = width * Math.max(name === "campus" ? 0.83 : 0.72, Math.min(1.7, (w / h) * 0.74));
    if (c.square) c.span = width * Math.min(1, Math.max(0.5, w / h));
    c.angle = gl || c.square ? angle : 0;
    c.tilt = gl || c.square ? tilt : 0;
    c.fixed = !gl && c.square;
    $("tools").hidden = c.fixed;
    if (c.fixed) $("light").value = "warm";
    labels.style.cursor = c.fixed ? "default" : "";
    labels.style.touchAction = c.fixed ? "pan-y" : "";
    $("view").value = name;
    $("flat").textContent = c.tilt ? "2D" : gl ? "3D" : "2D";
    $("labels").setAttribute(
      "aria-label",
      c.fixed
        ? "Illustrative library square, fixed camera. Use the timeline to replay the final approach."
        : c.square
          ? "Library square, illustrative 3D view. Drag or use arrows to orbit. Plus and minus zoom. Student routes shows the final approach to the library."
          : "Linnaeus University campus in Växjö. Arrow keys move the map, plus and minus zoom, Q and E rotate. Select a building label to inspect arrivals.",
    );
    $("view").dispatchEvent(new Event("locationchange"));
    schedule(true);
  }
  function annotate() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const layer = $("layer").value,
      info = snapshot(plan, time);
    if (c.fixed) {
      if (layer === "routes" && background($("view").value).naturalWidth)
        paintFigures(ctx, cam, z, plan.people, routes, time, w, h);
    } else if (c.square) gl.walkers(layer === "routes" ? plan.people : [], routes, time);
    targets = [];
    const destColor = (d) =>
      !plan.totals[d].capacity
        ? "#525a5c"
        : plan.totals[d].sent > plan.totals[d].capacity
          ? "#a53f18"
          : "#096857";
    const line = (route, color, width) => {
      ctx.beginPath();
      for (const [a, b] of route.points) ctx.lineTo(...cam.project(a, b));
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    if (layer === "routes" && !c.square) {
      const paths = new Map();
      for (const a of plan.people)
        if (!focus || a.target === focus || a.o === focus) {
          const key = a.o + a.target;
          paths.set(key, (paths.get(key) || 0) + 1);
        }
      for (const [id, n] of paths) line(routes[id], "#ffffffdc", 5 + Math.min(4, n * 0.11));
      for (const [id, n] of paths) line(routes[id], "#215aafa8", 2 + Math.min(4, n * 0.11));
      for (const a of plan.people) {
        if (time < a.depart || time >= a.arrival || (focus && a.target !== focus && a.o !== focus))
          continue;
        const [u, v] = position(routes[a.o + a.target], (time - a.depart) / (a.arrival - a.depart));
        const [x, y] = cam.project(u, v);
        const j = ((a.id * 73) % 9) - 4;
        ctx.beginPath();
        ctx.arc(x + j * 0.7, y + (a.id % 5) - 2, 3.8, 0, Math.PI * 2);
        ctx.strokeStyle = "white";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#1445a1";
        ctx.fill();
      }
    }
    const used = [];
    function mark(name, isTarget) {
      if (c.square && (name !== "UB" || layer === "plain")) return;
      const [a, b] = data.labels[name],
        high = gl && c.tilt;
      const [anchor, y] = c.square
        ? cam.project(6617, 7727, z(a, b) + 14.9)
        : cam.project(a, b, z(a, b) + (high ? 13 : 0));
      let x = anchor;
      let title = name === "UB" && w >= 600 ? "Library" : name;
      let bg = null;
      const active = starts.includes(name) && plan.people.some((p) => p.o === name);
      if (layer !== "plain") {
        if (isTarget) {
          const r = plan.totals[name];
          const count = layer === "load" ? r.sent : info.counts[name];
          title += r.capacity ? "  " + count + "/" + r.capacity : "  closed";
          bg = r.capacity && layer === "routes" ? "#066953" : destColor(name);
          if (
            r.capacity &&
            layer === "routes" &&
            plan.people.some((p) => p.target === name && p.arrival <= time && !p.seated)
          )
            bg = "#a53f18";
        } else if (active) bg = "#28343c";
      }
      ctx.font = (bg ? "bold " : "") + (w < 600 ? "12" : "13") + "px Arial";
      const width = ctx.measureText(title).width + (bg ? 16 : 6);
      let py = y - (bg ? 22 : 0);
      if (x < width / 2 + 1 || x > w - width / 2 - 1 || py < 15 || py > h - 20) return;
      const overlaps = () =>
        used.some(
          ([u, v, size]) => Math.abs(x - u) < (size + width) / 2 + 4 && Math.abs(py - v) < 27,
        );
      if (bg && overlaps()) {
        for (const [dx, dy] of [
          [0, -28],
          [-22, 0],
          [22, 0],
          [0, 28],
          [-20, -28],
          [20, -28],
          [0, -56],
        ]) {
          const left = anchor + dx;
          if (
            left < width / 2 + 1 ||
            left > w - width / 2 - 1 ||
            y - 22 + dy < 53 ||
            y - 22 + dy > h - 24
          )
            continue;
          x = left;
          py = y - 22 + dy;
          if (!overlaps()) break;
        }
      }
      if (overlaps() || py < 12) return;
      used.push([x, py, width]);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (bg) {
        ctx.beginPath();
        ctx.moveTo(anchor, y);
        ctx.lineTo(x, py);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "white";
        ctx.stroke();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = bg;
        ctx.stroke();
        ctx.fillStyle = focus === name ? "#173bbe" : bg;
        ctx.fillRect(x - width / 2, py - 11, width, 22);
        ctx.strokeStyle = "white";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x - width / 2, py - 11, width, 22);
        ctx.fillStyle = "white";
      } else {
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = "#fffffff2";
        ctx.strokeText(title, x, py);
        ctx.fillStyle = "#272e2c";
      }
      ctx.fillText(title, x, py);
      if (stops.includes(name) || starts.includes(name)) targets.push({ x, y: py, name, w: width });
    }
    for (const d of stops) mark(d, true);
    for (const d of starts) mark(d, false);
    for (const d of Object.keys(data.labels))
      if (!stops.includes(d) && !starts.includes(d)) mark(d, false);
    const len =
      [10, 20, 50, 100, 200, 500, 1000, 2000]
        .filter((n) => n * cam.scale <= Math.min(w * 0.22, 115))
        .pop() || 10;
    $("scale").hidden = c.square;
    $("scale").textContent = len >= 1000 ? len / 1000 + " km" : len + " m";
    $("scale").style.width = len * cam.scale + "px";
    $("north").firstElementChild.style.transform = "rotate(" + c.angle + "rad)";
    $("flat").textContent = c.tilt ? "2D" : gl ? "3D" : "2D";
  }
  const tracking = createTracking(data, ground, gl, canvas, z, routes);
  let onFoot = false;
  function track(...args) {
    if (args.length) {
      onFoot = true;
      tracking.draw(...args, $("light").value);
    } else if (onFoot) {
      tracking.release();
      onFoot = false;
      flatSurface = undefined;
      lastPatch = null;
      schedule(true);
    }
  }
  let flatSurface;
  function paint() {
    if (onFoot || !w || !state) return;
    if (c.fixed) {
      const image = background($("view").value);
      fallback.setTransform(dpr, 0, 0, dpr, 0, 0);
      fallback.fillStyle = "#e9ece8";
      fallback.fillRect(0, 0, w, h);
      if (!image.naturalWidth) {
        cam = undefined;
        targets = [];
        ctx.clearRect(0, 0, w, h);
        fallback.fillStyle = "#34485a";
        fallback.font = "14px Arial";
        fallback.fillText("Loading library square…", w / 2 - 77, h / 2);
        return;
      }
      const fit = fitBackdrop(w, h, image.naturalWidth / image.naturalHeight);
      c.span = fit.span;
      cam = camera(w, h, c, z);
      fallback.drawImage(image, fit.x, fit.y, fit.width, fit.height);
      annotate();
      return;
    }
    cam = camera(w, h, c, z, !gl);
    if (gl) {
      if (flatSurface !== !c.tilt) {
        flatSurface = !c.tilt;
        lastPatch = null;
        surface(base, 5600, 6760, 2080, 2048);
        gl.texture(0, base);
        gl.texture(1, base);
        gl.setPatch([-20000, -20000, 1]);
      }
      c.light = $("light").value;
      $("light").disabled = flatSurface;
      gl.draw(c, cam, w, h);
    } else {
      fallback.setTransform(
        dpr * cam.scale,
        0,
        0,
        dpr * cam.scale,
        dpr * (w / 2 - c.x * cam.scale),
        dpr * (h / 2 - c.y * cam.scale),
      );
      fallback.fillStyle = "#e9ece8";
      fallback.fillRect(-50000, -50000, 100000, 100000);
      fallback.drawImage(base, 5600, 6760, 2080, 2080);
      if (lastPatch) fallback.drawImage(local, ...lastPatch, lastPatch[2]);
    }
    annotate();
  }
  function surface(t, x, y, size, res) {
    ground(t, x, y, size, res, !gl || !c.tilt);
  }
  function detail() {
    if (onFoot || c.fixed || c.span >= 4600 || !state) return;
    const size = c.square ? 112 : Math.round(c.span * Math.max(1.7, (h / w) * 2.15));
    if (size > 8400) return;
    if (
      lastPatch &&
      Math.abs(lastPatch[2] - size) < size * 0.16 &&
      Math.hypot(lastPatch[0] + lastPatch[2] / 2 - c.x, lastPatch[1] + lastPatch[2] / 2 - c.y) <
        0.13 * size
    )
      return;
    lastPatch = [c.x - size / 2, c.y - size / 2, size];
    surface(local, ...lastPatch, w < 650 ? 1280 : 1920);
    gl?.texture(1, local);
    gl?.setPatch(lastPatch);
    paint();
  }
  function schedule(immediate = false) {
    clearTimeout(timer);
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
    timer = setTimeout(detail, immediate ? 40 : 190);
  }

  function update(run, p, t) {
    state = run;
    plan = p;
    time = t;
    focus = null;
    annotateIfReady();
  }
  function annotateIfReady() {
    if (onFoot || frame) return;
    if (cam && plan) annotate();
    else schedule(true);
  }
  function click(x, y) {
    const item = targets.find((a) => Math.abs(a.x - x) < a.w / 2 + 6 && Math.abs(a.y - y) < 20);
    if (item) select(item.name);
    else if (focus) {
      focus = null;
      annotate();
    }
  }
  function zoom(f, x = w / 2, y = h / 2) {
    if (!cam || c.fixed) return;
    if (c.square) {
      c.span = clamp(c.span * f, 20, 76);
      schedule();
      return;
    }
    const before = cam.ground(x, y);
    c.span = clamp(c.span * f, 65, 1460);
    const after = camera(w, h, c, z, !gl).ground(x, y);
    c.x = clamp(c.x + before[0] - after[0], 6180, 7140);
    c.y = clamp(c.y + before[1] - after[1], 7320, 8250);
    schedule();
  }
  function orbit(dx, dy) {
    c.angle += dx;
    if (c.square) c.angle = clamp(c.angle, -0.76, 0.66);
    c.tilt = clamp(c.tilt + dy, c.square ? 0.58 : 0, c.square ? 1.7 : 1.16);
    schedule();
  }
  function pan(dx, dy) {
    if (c.fixed) return;
    if (c.square) return orbit(dx * 0.006, dy * 0.005);
    const [x, y] = cam.ground(w / 2 - dx, h / 2 - dy);
    c.x = clamp(x, 6180, 7140);
    c.y = clamp(y, 7320, 8250);
    schedule();
  }
  const contacts = new Map();
  let moved = false;
  function span() {
    const [a, b] = [...contacts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  labels.oncontextmenu = (e) => e.preventDefault();
  labels.onpointerdown = (e) => {
    if (!cam) return;
    labels.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      rotate: e.shiftKey || e.button === 2,
    });
    moved = contacts.size > 1;
  };
  labels.onpointermove = (e) => {
    const prev = contacts.get(e.pointerId);
    if (!prev) return;
    const old = contacts.size === 2 ? span() : 0,
      dx = e.clientX - prev.x,
      dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    if (old) {
      zoom(old / Math.max(1, span()));
      return;
    }
    if (Math.hypot(prev.x - prev.startX, prev.y - prev.startY) > 4) moved = true;
    if (!moved) return;
    if (prev.rotate && gl) {
      orbit(dx * 0.009, dy * 0.006);
    } else pan(dx, dy);
  };
  labels.onpointerup = (e) => {
    if (contacts.has(e.pointerId) && !moved) click(e.offsetX, e.offsetY);
    contacts.delete(e.pointerId);
  };
  labels.onpointercancel = (e) => contacts.delete(e.pointerId);
  labels.addEventListener(
    "wheel",
    (e) => {
      if (c.fixed) return;
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * 0.0018, -0.4, 0.4)), e.offsetX, e.offsetY);
    },
    { passive: false },
  );
  labels.onkeydown = (e) => {
    if (!cam || c.fixed) return;
    const fn = {
      ArrowLeft: () => pan(70, 0),
      ArrowRight: () => pan(-70, 0),
      ArrowUp: () => pan(0, 70),
      ArrowDown: () => pan(0, -70),
      Enter: () => click(w / 2, h / 2),
      "+": () => zoom(0.7),
      "-": () => zoom(1.4),
      q: () => $("left").click(),
      e: () => $("right").click(),
    }[e.key];
    if (fn) {
      fn();
      e.preventDefault();
    }
  };
  $("zoomIn").onclick = () => zoom(0.65);
  $("zoomOut").onclick = () => zoom(1.54);
  $("flat").onclick = () => {
    if (c.square) go("UB");
    if (c.tilt) {
      c.tilt = 0;
      c.angle = 0;
    } else {
      c.tilt = 0.88;
      c.span = Math.min(c.span, 5200);
    }
    schedule();
  };
  for (const [id, d] of [
    ["left", -1],
    ["right", 1],
  ])
    $(id).onclick = () => {
      orbit(d * 0.35, 0);
    };
  $("north").onclick = () => {
    c.angle = 0;
    schedule();
  };
  $("light").onchange = () => schedule(true);
  $("view").onchange = () => go($("view").value);

  $("layer").onchange = annotateIfReady;
  if (!gl) surface(base, 5600, 6760, 2080, 2048);
  resize();
  new ResizeObserver(resize).observe($("stage"));
  function image() {
    paint();
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const g = out.getContext("2d");
    g.drawImage(canvas, 0, 0);
    g.drawImage(labels, 0, 0);
    return out.toDataURL("image/jpeg", 0.9);
  }
  return {
    go,
    ground,
    track,
    update,
    image,
    setTime(t) {
      time = t;
      annotateIfReady();
    },
    highlight(k) {
      focus = k;
      annotateIfReady();
    },
    isSquare: () => !!c.square,
    has3D: !!gl,
  };
}
