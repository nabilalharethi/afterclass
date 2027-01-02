import { size } from "./raster.mjs";
import { depth } from "./rooms.mjs";

// A repeatable set of small surface maps. The floor includes soft contact
// shadows under furniture and light projected through the window bays.
let request,
  loaded = false;
export const surfacesLoaded = () => loaded;
const images = {};
export function loadSurfaces() {
  return (request ??= Promise.all(
    ["library", "portraits"].map(async (key) => {
      const image = new Image();
      image.src = key + ".webp";
      try {
        await image.decode();
        images[key] = image;
      } catch {
        // The procedural maps and plain skin still work when an asset fails.
      }
    }),
  ).then(() => {
    loaded = true;
  }));
}
export function materials(room, light) {
  const sun = light === "warm",
    night = light === "evening";
  let seed = 2178 + room.index;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const maps = [];
  function layer(fill, paint = () => {}, grain = 0) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
    paint(g);
    const bytes = g.getImageData(0, 0, size, size).data;
    if (grain)
      for (let i = 0; i < bytes.length; i += 4) {
        const noise = (rand() - 0.5) * grain;
        bytes[i] += noise;
        bytes[i + 1] += noise;
        bytes[i + 2] += noise;
      }
    return maps.push(bytes) - 1;
  }
  function sample(g, image, x, y, w, h) {
    const s = image.naturalWidth;
    g.imageSmoothingQuality = "high";
    g.drawImage(image, x * s, y * s, w * s, h * s, 0, 0, size, size);
  }
  const white = layer("white");
  const lamp = layer("white"),
    metal = layer("white");
  const knit = layer(
    "#e8e8e8",
    (g) => {
      for (let i = 0; i < 512; i += 4) {
        g.fillStyle = "#7c7c7c3d";
        g.fillRect(i, 0, 1.3, 512);
        for (let j = 0; j < 512; j += 7) {
          g.fillStyle = rand() < 0.5 ? "#fff6" : "#7b716b36";
          g.fillRect(i + 1, j + ((i / 4) % 2) * 3, 2, 3);
        }
      }
    },
    26,
  );
  // Corded neckline and cuffs use a tighter repeat than the main knit.
  const rib = layer(
    "#d4d2d0",
    (g) => {
      for (let i = 0; i < 512; i += 8) {
        g.fillStyle = "#939494";
        g.fillRect(i, 0, 1.6, 512);
        g.fillStyle = "#fff";
        g.fillRect(i + 3, 0, 1.6, 512);
        g.fillStyle = "#ffffff55";
        for (let j = 0; j < 512; j += 5) g.fillRect(i + 2, j, 4, 2);
      }
    },
    20,
  );
  const skin = layer("#f8f3f1", () => {}, 6);
  const hair = layer(
    "#cecbc9",
    (g) => {
      for (let i = 0; i < 640; i++) {
        const x = rand() * 512;
        g.strokeStyle = i % 3 ? "#372b2678" : "#ffffffd0";
        g.lineWidth = rand() * 2.2;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + rand() * 65, 166, x - 30, 348, x, 512);
        g.stroke();
      }
    },
    14,
  );
  const faces = images.portraits
    ? Array.from({ length: 4 }, (_, i) =>
        layer("#c18763", (g) => {
          sample(
            g,
            images.portraits,
            0.002 + (i % 2) * 0.5,
            0.002 + Math.floor(i / 2) * 0.5,
            0.496,
            0.496,
          );
        }),
      )
    : [];

  const oak = layer(
    "#d8b484",
    (g) => {
      if (images.library) return sample(g, images.library, 0.504, 0.505, 0.493, 0.493);
      for (let i = 0; i < 2000; i++) {
        const y = rand() * 512;
        g.strokeStyle = i % 2 ? "#77452122" : "#fff2c522";
        g.lineWidth = rand() * 1.7;
        g.beginPath();
        g.moveTo(0, y);
        const bend = Math.sin(y * 0.04) * 16;
        g.bezierCurveTo(180, y + bend, 305, y - bend, 512, y);
        g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? "#63402113" : "#fff9d60d";
        g.fillRect(0, i * 85, 512, 85);
      }
    },
    10,
  );
  const table = (occupied) =>
    layer("#d8b27f", (g) => {
      g.putImageData(new ImageData(maps[oak], size, size), 0, 0);
      const grad = g.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, "#fff4d53d");
      grad.addColorStop(0.68, "#fffaf105");
      grad.addColorStop(0.918, "#38271968");
      grad.addColorStop(1, "#3d291b83");
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 512);
      if (occupied) {
        g.shadowColor = "#2921237a";
        g.shadowBlur = 21;
        g.shadowOffsetX = -4;
        g.shadowOffsetY = -10;
        g.fillStyle = "#3d332f85";
        g.fillRect(185, 38, 141, 163);
        g.shadowBlur = 12;
        g.shadowOffsetX = 4;
        g.shadowOffsetY = 3;
        g.beginPath();
        g.ellipse(397, 234, 19, 32, 0, 0, Math.PI * 2);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#9070491c";
        g.fillRect(176, 0, 155, 34);
      }
    });
  const used = table(true),
    empty = table(false);
  const ceiling = layer(
    "#efede6",
    (g) => {
      g.fillStyle = "#aaa79f";
      g.fillRect(0, 0, 512, 3);
      g.fillRect(0, 0, 3, 512);
      g.fillStyle = "#6159492a";
      for (let i = 4; i < 512; i += 8) for (let j = 4; j < 512; j += 8) g.fillRect(i, j, 1.8, 1.8);
    },
    9,
  );
  const felt = layer(
    "#eeeef1",
    (g) => {
      g.fillStyle = "#34363d19";
      for (let i = 0; i < 512; i += 4) g.fillRect(0, i, 512, 1);
    },
    26,
  );
  const floor = layer(
    room.d === "UB" ? "#a59d90" : "#959a9a",
    (g) => {
      const W = 2 * room.half;
      g.scale(512 / W, 512 / depth);
      g.translate(room.half, 0);
      for (let i = -6; i < 7; i++)
        for (let j = 0; j < 10; j++) {
          g.fillStyle = rand() < 0.5 ? "#fff9d709" : "#191b2a09";
          g.fillRect(i, j, 1, 1);
          g.strokeStyle = "#28323b20";
          g.lineWidth = 0.014;
          g.strokeRect(i, j, 1, 1);
        }
      function shade(x, y, rx, ry, col) {
        g.save();
        g.translate(x, y);
        g.scale(rx, ry);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        grad.addColorStop(0, col);
        grad.addColorStop(0.58, col.slice(0, 7) + "34");
        grad.addColorStop(1, col.slice(0, 7) + "00");
        g.fillStyle = grad;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
      for (const { x, y } of room.desks) {
        shade(x, y - 0.2, 1.28, 1, "#34282288");
        shade(x, y - 0.72, 0.52, 0.49, "#1d222587");
        for (const i of [-0.61, 0.61])
          for (const j of [-0.3, 0.3]) shade(x + i, y + j, 0.15, 0.15, "#34282299");
        for (const dx of [-0.198, 0.198]) shade(x + dx, y - 0.714, 0.075, 0.29, "#181717dd");
        shade(x, y - 0.72, 0.45, 0.39, "#1d1b18d0");
      }
      for (const side of [-1, 1])
        shade(side * (room.half - 0.88), depth - 0.84, 0.93, 0.87, "#302b218c");
      for (let i = 0; i < 4; i++) {
        const dist = i % 2 ? depth : W;
        g.save();
        g.translate(-room.half, 0);
        if (i === 1) {
          g.translate(W, 0);
          g.rotate(Math.PI / 2);
        }
        if (i === 2) {
          g.translate(W, depth);
          g.rotate(Math.PI);
        }
        if (i === 3) {
          g.translate(0, depth);
          g.rotate(-Math.PI / 2);
        }
        const grad = g.createLinearGradient(0, 0, 0, 0.7);
        grad.addColorStop(0, "#261d1e90");
        grad.addColorStop(1, "#33272500");
        g.fillStyle = grad;
        g.fillRect(0, 0, dist, 0.7);
        g.restore();
      }
    },
    13,
  );
  const titles = ["LITTERATUR", "TECHNOLOGY", "DESIGN", "VÄXJÖ", "EKOLOGI", "HISTORY", "SPRÅK"];
  const books = layer(
    "#514138",
    (g) => {
      if (images.library) return sample(g, images.library, 0.001, 0.501, 0.497, 0.498);
      const colors = [
        "#9d573d",
        "#982f27",
        "#7c9079",
        "#486d7b",
        "#d8bd77",
        "#c7cac0",
        "#263d54",
        "#a89e91",
        "#d3aa88",
        "#e9e2d4",
        "#7b4840",
        "#cbb054",
      ];
      for (let j = 0; j < 4; j++) {
        const y = (j + 1) * 128 - 6;
        for (let x = 0; x < 512;) {
          const w = Math.round(6 + rand() * 11),
            h = 72 + Math.round(rand() * 45);
          g.fillStyle = colors[Math.floor(rand() * colors.length)];
          g.fillRect(x, y - h, w - 1, h);
          g.fillStyle = "#ffffff55";
          g.fillRect(x + 1, y - h, 1, h);
          g.fillRect(x + 2, y - 14, w - 4, 9);
          g.fillStyle = "#241a1875";
          g.fillRect(x + w - 2, y - h, 1.5, h);
          g.save();
          g.translate(x + w * 0.7, y - h + 5);
          g.rotate(Math.PI / 2);
          g.font = "bold 5px Arial";
          g.fillStyle = rand() < 0.5 ? "#fef4d4" : "#1d2b37";
          g.fillText(titles[Math.floor(rand() * titles.length)], 0, 0);
          g.restore();
          x += w;
        }
        const grad = g.createLinearGradient(0, y - 122, 0, y);
        grad.addColorStop(0, "#160f08ac");
        grad.addColorStop(0.6, "#29190d00");
        grad.addColorStop(1, "#261e1336");
        g.fillStyle = grad;
        g.fillRect(0, y - 122, 512, 122);
        g.fillStyle = "#cfab79";
        g.fillRect(0, y, 512, 6);
      }
    },
    5,
  );
  const wall = layer(
    "#efeee9",
    (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, "#5a55513b");
      grad.addColorStop(0.2, "#aaaaaa00");
      grad.addColorStop(0.8, "#a9a7a300");
      grad.addColorStop(1, "#473c3539");
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 512);
    },
    9,
  );
  const sky = layer("white", (g) => {
    if (images.library) {
      sample(g, images.library, 0.002, 0.001, 0.996, 0.496);
      g.fillStyle = night ? "#0f2039ce" : sun ? "#ffe2ae42" : "#ddecff3b";
      g.fillRect(0, 0, 512, 512);
      if (night) {
        for (let i = 0; i < 80; i++) {
          const x = rand() * 512;
          if (x < 57 || x > 451 || Math.abs(x - 256) < 41) {
            g.fillStyle = "#ffe5a07a";
            g.fillRect(x, 246 + Math.floor(rand() * 3) * 36, 3, 13);
          }
        }
      }
      return;
    }
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, night ? "#172335" : sun ? "#859fbc" : "#75acd7");
    grad.addColorStop(0.6, night ? "#687499" : sun ? "#ffe6b4" : "#eef8fc");
    grad.addColorStop(1, night ? "#313b43" : "#b9be96");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9; i++) {
      const y = 261 + rand() * 69,
        x = i * 64 - 32;
      g.fillStyle = night ? "#263442" : i % 2 ? "#b6ad98" : "#c88a6e";
      g.fillRect(x, y, 70, 200);
      g.fillStyle = "#616366";
      g.fillRect(x, y, 70, 3);
      for (let j = 0; j < 6; j++)
        for (let k = 0; k < 9; k++) {
          g.fillStyle = night ? (rand() > 0.64 ? "#ffd99b" : "#1a2a3e") : "#6d808c";
          g.fillRect(x + 3 + 11 * j, y + 6 + k * 17, 8, 11);
        }
    }
    for (let i = 0; i < 18; i++) {
      const x = rand() * 512,
        y = 318 + rand() * 121,
        r = 27 + rand() * 40;
      g.fillStyle = "#54473a";
      g.fillRect(x - 2, y, 4, 512 - y);
      for (let j = 0; j < 490; j++) {
        const a = rand() * 6.28,
          d = Math.sqrt(rand()) * r;
        const l = (night ? 13 : 43) + rand() * 17 - Math.sin(a) * 8;
        g.fillStyle = "hsl(" + (64 + i * 3) + ",31%," + l + "%)";
        g.beginPath();
        g.arc(x + d * Math.cos(a), y + d * Math.sin(a) * 1.24, 2 + rand() * 4, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = night ? "#2932425a" : sun ? "#ffecbd45" : "#f5faff32";
    g.fillRect(0, 0, 512, 512);
  });
  const sign = layer("#233d45", (g) => {
    g.fillStyle = "#faf9f2";
    g.font = "bold 55px Arial";
    g.fillText(room.name, 40, 204, 440);
    g.font = "38px Arial";
    g.fillText(room.kind, 40, 336);
    g.fillStyle = "#e6c470";
    g.fillRect(40, 245, 140, 6);
  });
  const display = layer("#263b4a", (g) => {
    g.fillStyle = "#e8eff3";
    g.fillRect(20, 33, 472, 455);
    g.fillStyle = "#fff";
    g.fillRect(89, 45, 338, 443);
    g.fillStyle = "#395264";
    g.fillRect(116, 80, 156, 15);
    for (let k = 0; k < 17; k++) g.fillRect(116, 130 + k * 18, 140 + rand() * 135, 4);
    g.fillStyle = "#629291";
    g.fillRect(249, 202, 158, 91);
  });
  const art = layer(
    "#e7e2d3",
    (g) => {
      g.fillStyle = "#d68c54";
      g.beginPath();
      g.arc(280, 186, 91, 0, Math.PI * 2);
      g.fill();
      for (let k = 0; k < 4; k++) {
        g.fillStyle = ["#adc0b3", "#738f84", "#415b5c", "#233d45"][k];
        g.beginPath();
        g.moveTo(0, 512);
        for (let i = 0; i <= 512; i += 4)
          g.lineTo(i, 256 + k * 42 + Math.sin(k * 7 + i * 0.013) * 47 + rand() * 9);
        g.lineTo(512, 512);
        g.fill();
      }
    },
    10,
  );
  return {
    maps,
    white,
    lamp,
    metal,
    knit,
    rib,
    skin,
    hair,
    faces,
    oak,
    used,
    empty,
    floor,
    ceiling,
    felt,
    books,
    wall,
    sky,
    sign,
    display,
    art,
  };
}
