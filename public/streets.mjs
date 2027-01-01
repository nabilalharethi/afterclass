import { libraryPoint } from "./architecture.mjs";
// The same projected paths drive both the 3D terrain material and flat mode.
export function streetMap(data, blocks) {
  const xy = (n) => [data.nodes[n * 2], data.nodes[n * 2 + 1]];
  const lines = (parts, close) => {
    const p = new Path2D();
    for (const a of parts) {
      p.moveTo(a[0], a[1]);
      for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
      if (close) p.closePath();
    }
    return p;
  };
  const res = lines(data.land, true),
    parks = lines(data.parks, true),
    water = lines(data.water, true);
  const streets = [0, 1, 2].map(() => new Path2D());
  for (const [a, b, , k] of data.links) {
    const line = streets[k];
    line.moveTo(...xy(a));
    line.lineTo(...xy(b));
  }
  let seed = 2178;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trees = [];
  const mask = document.createElement("canvas");
  mask.width = mask.height = 1040;
  const temp = mask.getContext("2d");
  temp.scale(0.5, 0.5);
  temp.translate(-5600, -6760);
  temp.fillStyle = "#633";
  temp.fill(parks, "evenodd");
  temp.fillStyle = "#416";
  temp.fill(res, "evenodd");
  temp.fillStyle = "#233";
  temp.fill(water, "evenodd");
  temp.strokeStyle = "#233";
  temp.lineWidth = 13;
  for (const road of streets) temp.stroke(road);
  for (const [, , , , pts] of blocks) {
    temp.beginPath();
    for (let i = 0; i < pts.length; i += 2) temp.lineTo(pts[i], pts[i + 1]);
    temp.closePath();
    temp.fill();
    temp.lineWidth = 7;
    temp.stroke();
  }

  const pixels = temp.getImageData(0, 0, 1040, 1040).data;
  for (let i = 0; i < 34000; i++) {
    const x = rand() * 2080 + 5600,
      y = rand() * 2080 + 6760;
    const n = pixels[4 * (Math.floor((x - 5600) / 2) + 1040 * Math.floor((y - 6760) / 2))];
    const dense = n === 102;
    if (dense || (n === 68 && rand() < 0.25) || (n === 0 && rand() < 0.135))
      trees.push([x, y, 3 + rand() * (dense ? 5 : 3), Math.floor(rand() * 5)]);
  }
  // Keep the new plaza clear and add a planted border outside its paths.
  for (let i = trees.length - 1; i >= 0; i--) {
    const [x, y] = trees[i];
    if (x >= 6584 && x <= 6657 && y >= 7724 && y < 7758) trees.splice(i, 1);
  }
  for (const [x, y, r, k] of [
    [-8, -10, 3.8, 1],
    [3.5, -13, 2.85, 0],
    [56, -21, 3, 2],
    [49, -12, 3.6, 1],
    [56, -11, 3.6, 2],
    [67, -12, 3, 0],
    [74, -12, 3.7, 2],
    [-7, 6, 3, 2],
  ])
    trees.push([...libraryPoint(x, y), r, k]);
  const choices = ["#779261", "#849f68", "#809862", "#6e8962", "#91a673"];
  const cached = new WeakMap();
  function surface(target, x, y, size, px, flat = true) {
    if (target.width !== px || target.height !== px) target.width = target.height = px;
    const g = target.getContext("2d", { alpha: false }),
      unit = size / px;
    const inside = (a, b) => a > x - 100 && a < x + size + 100 && b > y - 100 && b < y + size + 100;
    const fill = (p, c) => {
      g.fillStyle = c;
      g.fill(p, "evenodd");
    };
    const stroke = (p, c, w) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke(p);
    };
    g.resetTransform();
    const old = cached.get(target),
      id = [x, y, size, px, flat].join(",");
    if (old?.id === id) {
      g.drawImage(old.texture, 0, 0);
      g.scale(1 / unit, 1 / unit);
      g.translate(-x, -y);
    } else {
      g.fillStyle = flat ? "#d8dec9" : "#b2c38a";
      g.fillRect(0, 0, px, px);
      g.scale(1 / unit, 1 / unit);
      g.translate(-x, -y);
      g.lineJoin = "round";
      g.lineCap = "round";
      fill(res, flat ? "#e8e4d8" : "#c2c6aa");
      fill(parks, "#94ac7e");
      if (!flat) {
        g.save();
        g.transform(1, -0.125, 0.125, 1, 6591, 7731);
        g.fillStyle = "#c6c2b9";
        g.fillRect(-7, -3, 75, 31);
        for (const [x, y, w, h] of [
          [1, 10, 14, 6],
          [4, 18, 15, 4],
          [32, 16, 24, 7],
          [50, 8, 11, 7],
        ]) {
          g.fillStyle = "#d8d5ca";
          g.fillRect(x - 0.28, y - 0.28, w + 0.56, h + 0.56);
          g.fillStyle = "#849e5b";
          g.fillRect(x, y, w, h);
        }
        g.restore();
      }
      if (flat)
        for (const [a, b, r, k] of trees) {
          if (!inside(a, b)) continue;
          if (unit > 3) {
            g.fillStyle = choices[k];
            g.fillRect(a - r, b - r, r * 2, r * 2);
            continue;
          }
          g.fillStyle = "rgba(34,58,43,.23)";
          g.beginPath();
          g.arc(a + 5, b + 3, r, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = choices[k];
          g.beginPath();
          g.arc(a, b, r, 0, Math.PI * 2);
          g.fill();
        }
      stroke(water, "#b5c3a5", 17);
      fill(water, "#87b8c5");
      stroke(water, "#79acb8", 5);
      for (let k = 0; k < 3; k++) {
        const w = [2.5, 5.3, 9][k];
        stroke(
          streets[k],
          flat ? "#acaca4" : "#aeaba1",
          w + Math.max(flat ? 1.7 : 0.6, unit * 0.7),
        );
        stroke(
          streets[k],
          flat ? (k === 0 ? "#f6f2e7" : "#fffdf9") : ["#e6e1d7", "#c9c7c1", "#91979a"][k],
          w,
        );
      }
      let shade = new Path2D(),
        roofs = new Path2D(),
        count = 0;
      function flush() {
        if (flat) fill(shade, "rgba(39,44,52,.37)");
        stroke(roofs, "rgba(58,58,51,.13)", 3);
        if (flat) fill(roofs, "#b4afa4");
        shade = new Path2D();
        roofs = new Path2D();
        count = 0;
      }
      for (const [a, b, dm, , pts, ends] of blocks) {
        if (!inside(a, b)) continue;
        if (++count > 120) flush();
        let start = 0;
        for (const n of ends) {
          for (const [p, dx, dy] of [
            [shade, dm * 0.065, dm * 0.043],
            [roofs, 0, 0],
          ]) {
            p.moveTo(pts[start * 2] + dx, pts[start * 2 + 1] + dy);
            for (let i = start + 1; i < n; i++) p.lineTo(pts[i * 2] + dx, pts[i * 2 + 1] + dy);
            p.closePath();
          }
          start = n;
        }
      }
      flush();
      const texture = old?.texture ?? document.createElement("canvas");
      texture.width = texture.height = px;
      texture.getContext("2d", { alpha: false }).drawImage(target, 0, 0);
      cached.set(target, { id, texture });
    }
    return target;
  }
  surface.trees = trees;
  return surface;
}
