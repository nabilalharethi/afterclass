import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network, compare, defaults, stops } from "../public/simulation.mjs";
import { approach, canStand, studyRoom, roomNames } from "../public/rooms.mjs";
import { body } from "../public/motion.mjs";
import { student } from "../public/walkers.mjs";
import { terrainPlane } from "../public/model.mjs";

test("Every close-up stands clear of furniture and aims at seated eye height", () => {
  const data = JSON.parse(
    gunzipSync(readFileSync(new URL("../public/campus.bin", import.meta.url))),
  );
  const plan = compare(network(data), defaults).plans.coordinated;
  let count = 0;
  for (const d of stops)
    for (const i of roomNames(d).keys()) {
      const room = studyRoom(plan, d, i, 228);
      for (const [seat, desk] of room.desks.entries()) {
        const c = approach(room, seat, "close");
        assert.ok(canStand(room, c.x, c.y), room.name + " " + seat);
        const dx = desk.x - c.x,
          dy = desk.y - 0.56 - c.y;
        const along = dx * Math.sin(c.yaw) + dy * Math.cos(c.yaw);
        assert.ok(along > 0 && Math.abs(dx * Math.cos(c.yaw) - dy * Math.sin(c.yaw)) < 0.04);
        assert.ok(Math.abs(1.59 + along * Math.tan(c.pitch) - 1.21) < 0.04);
        assert.ok(c.lens > approach(room, seat, "across").lens);
        count++;
      }
    }
  assert.equal(count, 120);
});

const layers = { hair: 1, knit: 2, rib: 3, skin: 4, metal: 5, faces: [6, 7, 8, 9] };
function figure(id, close) {
  const parts = new Set(),
    textures = new Set();
  let count = 0;
  student(
    (x, y, z, color, shade, u, v, tex, part) => {
      assert.ok(Number.isFinite(x + y + z + shade + u + v + color + tex + part));
      count++;
      textures.add(tex);
      if (part >= body.palm) {
        parts.add(Math.sign(x) * part);
        if (part >= body.finger) assert.ok(z > 0.78 && z < 0.85);
      }
      if (part === body.sleeve && tex === layers.rib) parts.add(Math.sign(x) * part);
    },
    { x: 0, y: 0, id, angle: Math.PI / 2, seated: true, close },
    () => 0,
    undefined,
    null,
    layers,
  );
  assert.equal(count % 3, 0);
  return { count, parts, textures };
}
test("Each seated style keeps two cuffs, palms and eight moving fingers above the keys", () => {
  for (const id of [1, 2, 3, 4, 31]) {
    const { parts, textures, count } = figure(id, true);
    for (const side of [-1, 1])
      for (let part = body.sleeve; part <= body.finger + 3; part++)
        assert.ok(parts.has(side * part));
    for (const tex of [layers.knit, layers.rib, layers.hair, layers.skin])
      assert.ok(textures.has(tex));
    const background = figure(id, false);
    assert.deepEqual(parts, background.parts);
    assert.ok(count > background.count);
  }
});

test("Sunlight meets both terrain triangles and stays continuous at the diagonal", () => {
  // The far corner is one metre higher. A bilinear sample at the cell
  // centre would put a shadow 25 cm below the rendered triangle.
  const height = (x, y) => ((x - 5600) * (y - 6760)) / 1600;
  for (const [dx, dy, sx, sy] of [
    [30, 10, 0, 0.025],
    [10, 30, 0.025, 0],
  ]) {
    const plane = terrainPlane(5600 + dx, 6760 + dy, height);
    assert.equal(plane.z, 0.25);
    assert.equal(plane.sx, sx);
    assert.equal(plane.sy, sy);
    const [u, v] = [-1.83, 0.92];
    const distance = 1.75 / (1 - u * sx - v * sy);
    const cast = terrainPlane(plane.x - u * distance, plane.y - v * distance, height);
    assert.ok(Math.abs(cast.z - (plane.z + 1.75 - distance)) < 1e-10);
  }
  assert.equal(terrainPlane(5620, 6780, height).z, 0.5);
  assert.equal(terrainPlane(5640, 6800, height).z, 1);
});
