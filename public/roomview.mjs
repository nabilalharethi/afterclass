import { previewSeats } from "./breaks.mjs";
import { stops, names } from "./simulation.mjs";
import {
  studyRoom,
  roomNames,
  approach,
  previewCamera,
  clamp,
  stepCamera,
  depth,
} from "./rooms.mjs";
import { materials, loadSurfaces, surfacesLoaded } from "./materials.mjs";
import { poseRoom } from "./motion.mjs";
import { roomScene } from "./roomscene.mjs";
import { roomRenderer } from "./raster.mjs";

const $ = (id) => document.getElementById(id);
function locator(room, c, selected) {
  const g = $("locator").getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 300, 260);
  g.translate(150, 243);
  g.scale(23, -23);
  const rect = (x, y, w, h, fill) => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
  };
  const h = room.half;
  rect(-h, 0, h * 2, depth, "#e7e3dd");
  rect(-h, depth - 0.18, 2 * h, 0.18, "#90bdcc");
  rect(-h, 0.4, 0.46, depth - 0.95, "#987e63");
  for (const [i, p] of room.desks.entries()) {
    rect(p.x - 0.643, p.y - 0.35, 1.286, 0.7, "#c9a67c");
    rect(
      p.x - 0.37,
      p.y - 0.99,
      0.74,
      0.57,
      i === selected || room.suggested?.includes(i)
        ? "#df8a15"
        : { open: "#087961", closed: "#969b99", prior: "#626b77", new: "#2a5c9d" }[p.state],
    );
  }
  g.translate(c.x, c.y);
  g.rotate(-c.yaw);
  g.beginPath();
  g.moveTo(0, 0.66);
  g.lineTo(0.46, -0.46);
  g.lineTo(0, -0.27);
  g.lineTo(-0.46, -0.46);
  g.closePath();
  g.lineWidth = 0.2;
  g.strokeStyle = "white";
  g.stroke();
  g.fillStyle = "#132f4d";
  g.fill();
}

export function createRoomView(redraw) {
  const canvas = $("roomWorld"),
    zone = $("zone"),
    light = $("roomLight");
  let requested = surfacesLoaded(),
    preset = "",
    previewSize = 0,
    target = 0;
  let render,
    room,
    cam,
    scene,
    textures,
    materialKey,
    sceneKey,
    selected = -1,
    follow = 0;
  let active = false,
    drag,
    moveFrame = 0,
    still = 0,
    last = 0;
  const keys = new Set();
  for (const d of stops) {
    const group = document.createElement("optgroup");
    group.label = names[d];
    roomNames(d).forEach((label, i) =>
      group.append(new Option((d === "UB" ? "UB" : d) + " · " + label, d + "/" + i)),
    );
    zone.append(group);
  }
  function paint(moving = false) {
    if (!active || !scene) return;
    render ??= roomRenderer(canvas);
    render(scene, cam, moving);
    locator(room, cam, selected);
    clearTimeout(still);
    if (moving) still = setTimeout(() => paint(), 160);
  }
  function update(plan, t, playing = false) {
    const [d, n] = zone.value.split("/");
    if (!requested) {
      requested = true;
      if (!surfacesLoaded())
        loadSurfaces().then(() => {
          materialKey = sceneKey = null;
          if (active) redraw();
        });
    }
    const next = studyRoom(plan, d, +n, t);
    if (follow > plan.people.length) follow = 0;
    const key = [d, n, light.value].join("/");
    const changed = !room || room.d !== d || room.index !== +n;
    if (materialKey !== key) {
      materialKey = key;
      textures = materials(next, light.value);
    }
    if (previewSize) next.suggested = previewSeats(next.desks, previewSize);
    const focus = next.desks.findIndex((p) => p.id === follow);
    const recenter = !cam || changed;
    if (recenter) {
      if (changed || follow) selected = focus;
      if (focus < 0) preset = "";
      cam = previewSize ? previewCamera(next) : approach(next, selected, preset);
    } else if (follow) selected = focus;
    else if (next.desks[selected]?.state !== "open") selected = -1;
    room = next;
    const token = [
      key,
      selected,
      follow,
      previewSize,
      ...room.desks.map((p) => p.id ?? p.state),
    ].join("/");
    if (token === sceneKey && active && !recenter) {
      if (poseRoom(scene, t)) paint(playing);
      return;
    }
    // From the entrance, focus the most recent seated arrival in this area.
    target =
      focus >= 0
        ? follow
        : (plan.people.findLast((p) => room.desks.some((s) => s.id === p.id))?.id ?? 0);
    $("across").hidden = !target || preset === "across";
    $("detail").hidden = focus < 0 || preset !== "across";
    $("typing").hidden = focus < 0 || preset === "typing";
    $("roomHelp").textContent =
      focus >= 0
        ? "Play at 1× to watch Student #" + follow + " study · Drag to look around"
        : "Drag to look around · Walk with WASD or arrow keys";
    if (previewSize) {
      const match =
        previewSize === 2 ? "adjacent seats" : previewSize === 3 ? "desks in this room" : "desk";
      $("roomHelp").textContent = room.suggested.length
        ? "Replay · " +
          (previewSize === 1 ? "One free desk" : previewSize + " free " + match) +
          " marked in gold. No reservation."
        : "Replay · " +
          (previewSize === 1
            ? "No free desk"
            : previewSize === 2
              ? "No adjacent pair available"
              : "Fewer than three desks free") +
          ".";
    }
    $("across").textContent = focus >= 0 ? "Across desk" : "View #" + target;
    $("across").title = "Look across the desk at simulated Student #" + target;

    active = true;
    if (token !== sceneKey) scene = roomScene(room, textures, light.value, selected);
    sceneKey = token;
    poseRoom(scene, t);
    const seats = room.closed
      ? "Closed in this simulation"
      : room.free + " of " + room.desks.length + " desks free";
    $("roomName").textContent = room.name + " · " + room.kind;
    $("roomFree").textContent = seats + (focus >= 0 ? " · #" + follow : "");
    $("backBreak").hidden = !previewSize;
    $("findSeat").hidden = !!previewSize || (focus < 0 && !room.free);
    $("findSeat").textContent =
      focus >= 0
        ? preset
          ? "Chair side"
          : "Find #" + follow
        : selected < 0 || room.free < 2
          ? "Find free desk"
          : "Next free desk";
    $("legend").textContent = names[d] + " · " + room.name;
    $("tip").textContent = "Illustrative room · Simulated seats";
    canvas.setAttribute(
      "aria-label",
      names[d] +
        ", " +
        room.name +
        ". " +
        seats +
        ". " +
        (focus >= 0 ? "Gold chair marks Student #" + follow + "." : ""),
    );
    paint(playing);
  }
  function stop() {
    drag = null;
    keys.clear();
    cancelAnimationFrame(moveFrame);
    moveFrame = 0;
    clearTimeout(still);
  }
  function leave() {
    stop();
    active = false;
  }
  function enter(d, index, student = 0, lighting = "day", view = "", group = 0) {
    leave();
    previewSize = group;
    zone.value = d + "/" + index;
    light.value = lighting;
    follow = student;
    selected = -1;
    preset = view;
    cam = null;
  }
  function move(now) {
    if (!active || !keys.size) {
      moveFrame = 0;
      paint();
      return;
    }
    const dt = clamp((now - last) / 1000, 0.001, 0.084);
    last = now;
    const key = (n) => Number(keys.has(n));
    const forward =
      Number(keys.has("KeyW") || keys.has("ArrowUp")) -
      Number(keys.has("KeyS") || keys.has("ArrowDown"));
    const right = key("KeyD") - key("KeyA");
    cam.yaw += (key("ArrowRight") - key("ArrowLeft")) * dt * 1.72;
    const s = (dt * 2.15) / Math.max(1, Math.hypot(forward, right));
    stepCamera(room, cam, right * s, forward * s);
    paint(true);
    moveFrame = requestAnimationFrame(move);
  }
  function push(code) {
    if (!active) return;
    keys.add(code);
    if (!moveFrame) {
      last = performance.now() - 30;
      move(last + 30);
    }
  }
  canvas.onkeydown = (e) => {
    if (
      !["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown"].includes(
        e.code,
      ) ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return;
    e.preventDefault();
    if (!e.repeat) push(e.code);
  };
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", stop);
  canvas.onblur = stop;
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    cam.yaw -= (e.clientX - drag.x) * 0.006;
    cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.005, -1.13, 0.97);
    drag.x = e.clientX;
    drag.y = e.clientY;
    paint(true);
  };
  canvas.onlostpointercapture = () => (drag = null);
  for (const b of document.querySelectorAll("#pad button")) {
    const code = b.dataset.move;
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      push(code);
    };
    b.onlostpointercapture = b.onpointercancel = b.onpointerup = () => keys.delete(code);
    b.onclick = (e) => {
      if (e.detail === 0) {
        push(code);
        keys.delete(code);
      }
    };
  }
  function focusDesk(view) {
    if (!target) return;
    previewSize = 0;
    follow = target;
    preset = view;
    cam = null;
    redraw();
    canvas.focus({ preventScroll: true });
  }
  $("across").onclick = () => focusDesk("across");
  $("detail").onclick = () => focusDesk("close");
  $("typing").onclick = () => focusDesk("typing");
  $("entrance").onclick = () => {
    preset = "";
    $("detail").hidden = true;
    $("typing").hidden = !follow || selected < 0;
    $("across").hidden = !target;
    if (follow && selected >= 0) $("findSeat").textContent = "Find #" + follow;
    cam = approach(room);
    paint();
    canvas.focus({ preventScroll: true });
  };
  $("findSeat").onclick = () => {
    preset = "";
    if (!room.desks.some((p) => p.id === follow)) {
      follow = 0;
      for (let j = 1; j <= room.desks.length; j++) {
        const i = (selected + j) % room.desks.length;
        if (room.desks[i].state === "open") {
          selected = i;
          break;
        }
      }
    }
    cam = null;
    redraw();
    canvas.focus({ preventScroll: true });
  };
  zone.onchange = () => {
    previewSize = 0;
    preset = "";
    follow = 0;
    cam = null;
    redraw();
  };
  light.onchange = redraw;
  new ResizeObserver(() => paint()).observe(canvas);
  const view = () => (selected >= 0 && follow > 0 ? preset : "");
  return {
    enter,
    leave,
    update,
    stop,
    isPreview: () => previewSize > 0,
    version: () => ({ close: "v8/", typing: "v7/", across: "v6/" })[view()] ?? "v5/",
    settle: () => paint(),
    params: () => [...zone.value.split("/"), light.value, follow, ...(view() ? [view()] : [])],
    capture() {
      paint();
      return canvas.toDataURL("image/jpeg", 0.92);
    },
    caption: () =>
      [
        names[room.d],
        room.name,
        $("roomFree").textContent,
        light.selectedOptions[0].textContent,
        "Illustrative room",
      ].join(" · "),
  };
}
