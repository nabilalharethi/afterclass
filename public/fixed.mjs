// Fixed-camera alternative for browsers without WebGL 2. Only the empty
// architecture is baked. Walkers and counts come from the current replay.
import { walkingGroup, student } from "./walkers.mjs";

export function fitBackdrop(w, h, aspect) {
  const width = Math.max(w, h * aspect);
  return {
    x: (w - width) / 2,
    y: (h - width / aspect) / 2,
    width,
    height: width / aspect,
    span: (61 * w) / width,
  };
}

// Convex hull of a projected pair of rings, used to draw one limb at a time.
function silhouette(points) {
  const turn = ([x, y], [a, b], [u, v]) => (a - x) * (v - y) - (b - y) * (u - x);
  function side(points) {
    const chain = [];
    for (const p of points) {
      while (chain.length >= 2 && turn(chain.at(-2), chain.at(-1), p) <= 0) chain.pop();
      chain.push(p);
    }
    return chain.slice(0, -1);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return side(points).concat(side(points.reverse()));
}

export function paintFigures(ctx, cam, z, people, routes, time, w, h, eye) {
  const group = walkingGroup(people, routes, time, eye);
  const depth = ({ x, y }) => cam.si * x + cam.co * y;
  group.sort((a, b) => depth(a) - depth(b));
  const paint = (points, color) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  // The baked square uses low sun. Combine all projected sections into a
  // single fill so overlapping limbs cast only one layer of shade.
  const sun = [-1.83, 0.92, 1];
  const walkers = [];
  ctx.beginPath();
  for (const person of group) {
    const [x, y] = cam.project(person.x, person.y);
    if (
      eye?.hidden(person.x, person.y, x) ||
      !Number.isFinite(x) ||
      x < -100 ||
      x > w + 100 ||
      y < 0 ||
      y > h + 430
    )
      continue;
    const sections = [],
      shadow = [];
    const project = (p) => cam.project(...p);
    const ground = z(person.x, person.y);
    const cast = ([x, y, h]) => {
      const px = x - sun[0] * (h - ground),
        py = y - sun[1] * (h - ground);
      return cam.project(px, py, z(px, py));
    };
    let previous, projected;
    student(
      (a, b, c) => shadow.push(cam.project(a, b, c)),
      person,
      z,
      sun,
      (col, a, b) => {
        const lower = a === previous ? projected : a.map(cast);
        previous = b;
        projected = b.map(cast);
        const outline = lower.concat(projected);
        if (outline.every(([u, v]) => Number.isFinite(u + v))) {
          const hull = silhouette(outline);
          ctx.moveTo(hull[0][0], hull[0][1]);
          for (let j = 1; j < hull.length; j++) ctx.lineTo(hull[j][0], hull[j][1]);
          ctx.closePath();
        }
        const points = a.concat(b);
        const distance = points.reduce(
          (s, [x, y, z]) => s + depth({ x, y }) * cam.st + z * cam.ct,
          0,
        );
        sections.push({ col, distance, shape: silhouette(points.map(project)) });
      },
    );
    walkers.push({ sections, shadow });
  }
  ctx.fillStyle = "#29314752";
  ctx.fill();
  for (const { sections, shadow } of walkers) {
    const [[x0, y0], [x1, y1], [x2, y2]] = shadow;
    if (shadow.flat().every(Number.isFinite)) {
      ctx.save();
      ctx.transform(
        (x1 - x0) * 0.5,
        (y1 - y0) * 0.5,
        (x2 - x1) * 0.5,
        (y2 - y1) * 0.5,
        (x0 + x2) * 0.5,
        (y0 + y2) * 0.5,
      );
      const blur = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.08);
      blur.addColorStop(0, "#20233160");
      blur.addColorStop(0.65, "#20233141");
      blur.addColorStop(1, "#20233100");
      ctx.fillStyle = blur;
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.restore();
    }
    sections.sort((a, b) => a.distance - b.distance);
    for (const { col, shape } of sections) {
      const color = "#" + col.toString(16).padStart(6, "0");
      const xs = shape.map((p) => p[0]);
      const left = Math.min(...xs),
        right = Math.max(...xs);
      if (!Number.isFinite(left + right)) continue;
      const tint = ctx.createLinearGradient(left, 0, right + 0.1, 0);
      tint.addColorStop(0, color);
      const RGB = [col >> 16, (col >> 8) & 255, col & 255];
      tint.addColorStop(1, "rgb(" + RGB.map((n) => Math.round(n * 0.74)).join(",") + ")");
      paint(shape, tint);
      ctx.strokeStyle = tint;
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }
  }
}

export function backdrops(repaint, onFailure) {
  const scenes = new Map();
  return (name) => {
    if (!scenes.has(name)) {
      const image = new Image();
      scenes.set(name, image);
      image.onload = repaint;
      image.onerror = () => onFailure(name);
      image.src = name + ".webp";
    }
    return scenes.get(name);
  };
}
