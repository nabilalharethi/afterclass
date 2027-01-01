import { camera } from "./model.mjs";
import { position } from "./simulation.mjs";
import { tracking, progress } from "./journey.mjs";
import { perspective } from "./perspective.mjs";

const region = [6370, 7450, 620];
const texture = (ground, flat) => ground(document.createElement("canvas"), ...region, 1792, flat);

export function createTracking(data, ground, gl, canvas, z, routes) {
  let atlas,
    walk,
    software,
    active = false;
  function draw(target, plan, p, time, style, light) {
    const w = target.clientWidth,
      h = target.clientHeight;
    if (!w || !h) return;
    const pixel = Math.min(devicePixelRatio || 1, 1.5);
    if (target.width !== Math.round(w * pixel)) target.width = Math.round(w * pixel);
    if (target.height !== Math.round(h * pixel)) target.height = Math.round(h * pixel);
    const ctx = target.getContext("2d");
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    const route = routes[p.o + p.target],
      f = progress(p, time);
    const eye = { ...tracking(route, f), id: p.id };
    atlas ??= texture(ground, true);
    if (style === "above") {
      chart(ctx, atlas, eye, route, p, plan, routes, time, w, h, false);
      return;
    }
    walk ??= texture(ground, false);
    if (gl) {
      if (!active) {
        gl.texture(0, walk);
        gl.texture(1, walk);
        gl.setPatch(region);
        active = true;
      }
      const si = Math.sin(eye.angle),
        co = Math.cos(eye.angle);
      const c = {
        angle: eye.angle,
        tilt: Math.PI / 2,
        span: Math.min(67, Math.max(41, (w / h) * 36)),
        x: eye.x - si * 32,
        y: eye.y - co * 32,
        eyeZ: z(eye.x, eye.y) + 1.62,
        square: true,
        light,
      };
      const cam = camera(w, h, c, z);
      gl.draw(c, cam, w, h);
      gl.walkers(plan.people, routes, time, eye);
      ctx.drawImage(canvas, 0, 0, w, h);
    } else {
      software ??= perspective(data.blocks, ground.trees, walk, region);
      software(ctx, w, h, eye, plan.people, routes, time);
    }
    const size = Math.round(Math.min(w < 500 ? 103 : 186, h * 0.39, w * 0.24));
    ctx.save();
    ctx.translate(12, h - size - 12);
    chart(ctx, atlas, eye, route, p, plan, routes, time, size, size, true);
    ctx.restore();
  }
  return {
    draw,
    release() {
      active = false;
    },
  };
}

// Keep the route north-up in both the inset and full map. The arrow shows
// the moving camera's heading even while it rounds a corner.
function chart(g, atlas, eye, route, p, plan, routes, time, w, h, inset) {
  const scale = inset ? w / 115 : Math.min(w / 165, h / 133);
  const x = (a) => w / 2 + (a - eye.x) * scale,
    y = (b) => h / 2 + (b - eye.y) * scale;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.fillStyle = "#eaece5";
  g.fillRect(0, 0, w, h);
  g.drawImage(atlas, x(region[0]), y(region[1]), region[2] * scale, region[2] * scale);
  const stroke = (color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };
  g.lineJoin = g.lineCap = "round";
  g.beginPath();
  for (const [a, b] of route.points) g.lineTo(x(a), y(b));
  stroke("white", inset ? 5 : 9);
  stroke("#678098", inset ? 2 : 5);
  g.beginPath();
  g.moveTo(w / 2, h / 2);
  for (const [a, b, d] of route.points)
    if (d > route.metres * progress(p, time)) g.lineTo(x(a), y(b));
  stroke("#165bb8", inset ? 2.5 : 5);
  if (!inset) {
    for (const q of plan.people) {
      if (q.id === p.id || time < q.depart || time >= q.arrival) continue;
      const [a, b] = position(routes[q.o + q.target], progress(q, time));
      g.fillStyle = "#274666";
      g.beginPath();
      g.arc(x(a) + (q.id % 5) - 2, y(b) + (q.id % 7) - 3, 4, 0, 2 * Math.PI);
      stroke("white", 3);
      g.fill();
    }
    g.textAlign = "center";
    g.font = "bold 13px Arial";
    for (const [[a, b], label] of [
      [route.points[0], p.o],
      [route.points.at(-1), p.target === "UB" ? "Library" : p.target],
    ]) {
      const size = g.measureText(label).width + 18;
      g.fillStyle = "#213d4f";
      g.fillRect(x(a) - size / 2, y(b) - 43, size, 23);
      g.fillStyle = "white";
      g.fillText(label, x(a), y(b) - 27);
    }
  }
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(-eye.angle);
  if (!inset) g.scale(1.45, 1.45);
  g.beginPath();
  g.moveTo(0, -11);
  g.lineTo(7, 7);
  g.lineTo(0, 4);
  g.lineTo(-7, 7);
  g.closePath();
  stroke("white", 4);
  g.fillStyle = "#143f89";
  g.fill();
  g.restore();
  if (inset) {
    g.strokeStyle = "white";
    g.lineWidth = 5;
    g.strokeRect(0, 0, w, h);
  }
  g.restore();
}
