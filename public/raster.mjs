import { roomFragment } from "./surfaces.mjs";
import { resolution, visibility } from "./daylight.mjs";
// The two paths share geometry, material maps and an orthographic shadow map.
// The software renderer uses a cheaper approximation of the diffuse lighting.
export const size = 512;
const near = 0.055;
const eyeZ = 1.59;

function hardware(canvas, gl) {
  const program = gl.createProgram();
  function shader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, "#version 300 es\n" + src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
  }
  shader(
    gl.VERTEX_SHADER,
    `
  layout(location=0) in vec3 p;
  layout(location=3) in vec3 normal;
  out vec3 softNormal;
  layout(location=1) in vec3 color;
  layout(location=2) in vec3 data;
  uniform vec3 eye;
  uniform vec4 turn;
  uniform vec2 scale;
  out vec3 world;
  out vec3 tint;
  out vec3 uv;
  void main(){
    vec3 a=p-eye;
    vec2 h=vec2(dot(a.xy,vec2(turn.x,-turn.y)),dot(a.xy,turn.yx));
    float z=h.y*turn.z+a.z*turn.w;
    gl_Position=vec4(scale*vec2(h.x,a.z*turn.z-h.y*turn.w),z-.11,z);
    softNormal=normal;
    world=p;
    tint=color;
    uv=data;
  }`,
  );
  shader(gl.FRAGMENT_SHADER, roomFragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = (n) => gl.getUniformLocation(program, n);
  const eye = loc("eye"),
    turn = loc("turn"),
    scale = loc("scale");
  gl.enable(gl.DEPTH_TEST);
  const positions = gl.createBuffer(),
    normals = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, normals);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
  const dest = gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(dest, gl.createTexture());
  gl.texParameteri(dest, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const glass = loc("glass"),
    surfaces = loc("surfaces[0]");
  gl.uniform1i(loc("sunDepth"), 1);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  let mesh, materials, poseTime;
  return (scene, c, lens) => {
    if (materials !== scene.maps) {
      materials = scene.maps;
      gl.texImage3D(
        dest,
        0,
        gl.RGBA8,
        size,
        size,
        materials.length,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      materials.forEach((v, i) =>
        gl.texSubImage3D(dest, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, v),
      );
      gl.generateMipmap(dest);
    }
    if (scene.vertices !== mesh) {
      const { half, mode, field, slope, surfaces: values } = scene.light;
      gl.uniform4f(glass, slope[0], slope[1], half, mode);
      gl.uniform4fv(surfaces, values);
      gl.activeTexture(gl.TEXTURE1);
      const n = field ? resolution : 1;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, n, n, 0, gl.RED, gl.FLOAT, field);
      gl.activeTexture(gl.TEXTURE0);
      mesh = scene.vertices;
      gl.bindBuffer(gl.ARRAY_BUFFER, normals);
      gl.bufferData(gl.ARRAY_BUFFER, scene.normals, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    } else if (poseTime !== scene.time) {
      // Keep furniture and materials resident while the clock advances.
      if (scene.light.fixed) {
        gl.activeTexture(gl.TEXTURE1);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          resolution,
          resolution,
          gl.RED,
          gl.FLOAT,
          scene.light.field,
        );
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      for (const { start, parts } of scene.actors)
        gl.bufferSubData(gl.ARRAY_BUFFER, start * 4, mesh, start, parts.length * 9);
      gl.bindBuffer(gl.ARRAY_BUFFER, normals);
      for (const { start, parts } of scene.actors)
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          (start / 3) * 4,
          scene.normals,
          start / 3,
          parts.length * 3,
        );
    }
    poseTime = scene.time;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(eye, c.x, c.y, eyeZ);
    gl.uniform4f(turn, Math.cos(c.yaw), Math.sin(c.yaw), Math.cos(c.pitch), Math.sin(c.pitch));
    gl.uniform2f(scale, (2 * lens) / canvas.width, (2 * lens) / canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 9);
  };
}

// Average small details before the software renderer samples distant surfaces.
// Cache the levels with each texture so scrubbing never regenerates them.
function pyramid(map) {
  const levels = [map];
  for (let w = size; w > 32; w >>= 1) {
    const next = new Uint8ClampedArray(w * w);
    const stride = 4 * w;
    for (let y = 0, dest = 0; y < w; y += 2) {
      for (let x = 0, src = y * stride; x < w; x += 2, dest += 4, src += 8) {
        for (let k = src; k < src + 3; k++)
          next[dest + k - src] = (map[k] + map[k + 4] + map[k + stride] + map[k + stride + 4]) / 4;
      }
    }
    levels.push(next);
    map = next;
  }
  return levels;
}

// Perspective-correct software scan conversion. Clip in view space, then
// linearly interpolate reciprocal depth, UV/depth and colour/depth.
function software(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  let image, zbuf, materials, layers;
  const points = Array.from({ length: 6 }, () => new Float64Array(8));
  return ({ maps, vertices, light, normals }, c, lens) => {
    const w = canvas.width,
      h = canvas.height;
    if (!image || image.width !== w || image.height !== h) {
      image = ctx.createImageData(w, h);
      zbuf = new Float32Array(w * h);
    }
    if (materials !== maps) {
      materials = maps;
      layers = maps.map(pyramid);
    }
    const pixels = image.data;
    pixels.fill(255);
    zbuf.fill(0);
    const co = Math.cos(c.yaw),
      si = Math.sin(c.yaw),
      ct = Math.cos(c.pitch),
      st = Math.sin(c.pitch);
    let diffuse = 1,
      beam = 0,
      strength = 0;
    const night = light?.mode === 2,
      warm = light?.mode === 1;
    // Keep the triangle's geometric normal in room space even when clipped.
    function shade(i) {
      const p = vertices;
      const ux = p[i + 9] - p[i],
        uy = p[i + 10] - p[i + 1],
        uz = p[i + 11] - p[i + 2];
      const vx = p[i + 18] - p[i],
        vy = p[i + 19] - p[i + 1],
        vz = p[i + 20] - p[i + 2];
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const side = nx * (c.x - p[i]) + ny * (c.y - p[i + 1]) + nz * (eyeZ - p[i + 2]) < 0 ? -1 : 1;
      const inv = side / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      if (
        normals &&
        normals[i / 3] ** 2 + normals[i / 3 + 1] ** 2 + normals[i / 3 + 2] ** 2 > 0.5
      ) {
        const j = i / 3;
        const sign = nx * normals[j] + ny * normals[j + 1] + nz * normals[j + 2] < 0 ? -1 : 1;
        nx = (sign * (normals[j] + normals[j + 3] + normals[j + 6])) / 3;
        ny = (sign * (normals[j + 1] + normals[j + 4] + normals[j + 7])) / 3;
        nz = (sign * (normals[j + 2] + normals[j + 5] + normals[j + 8])) / 3;
      }
      const prop = p[i + 8] * 4;
      const opaque = 1 - light.surfaces[prop + 2];
      const sky = Math.max(0, ny + 0.34 * nz),
        top = Math.max(0, nz);
      diffuse =
        1 + opaque * (night ? -0.23 + 0.24 * top + 0.18 * sky : -0.22 + 0.16 * top + 0.25 * sky);
      beam = night ? 0 : opaque * Math.max(0, nx * light.slope[0] + ny + nz * light.slope[1]);
      strength = (warm ? 1.54 : 0.79) * (light.surfaces[prop + 3] < 0 ? 0.38 : 1);
    }
    function project(a) {
      const f = 1 / a[2];
      a[0] = w * 0.5 + a[0] * lens * f;
      a[1] = h * 0.5 - a[1] * lens * f;
      a[2] = f;
      for (let j = 3; j < 8; j++) a[j] *= f;
    }
    function triangle(a, b, d, levels) {
      const minY = Math.max(0, Math.ceil(Math.min(a[1], b[1], d[1]))),
        maxY = Math.min(h, Math.ceil(Math.max(a[1], b[1], d[1])));
      const minX = Math.max(0, Math.ceil(Math.min(a[0], b[0], d[0]))),
        maxX = Math.min(w, Math.ceil(Math.max(a[0], b[0], d[0])));
      if (minY >= maxY || minX >= maxX) return;
      const bx = b[0] - a[0],
        by = b[1] - a[1],
        dx = d[0] - a[0],
        dy = d[1] - a[1];
      const det = bx * dy - by * dx;
      if (Math.abs(det) < 0.001) return;
      const du = dy / det,
        dv = -by / det;
      const dd = du * (b[2] - a[2]) + dv * (d[2] - a[2]);
      // Projected texels per pixel vary with the cube of reciprocal depth.
      const area = Math.abs(
        ((a[2] * (b[6] * d[7] - d[6] * b[7]) +
          b[2] * (d[6] * a[7] - a[6] * d[7]) +
          d[2] * (a[6] * b[7] - b[6] * a[7])) *
          size *
          size) /
          det,
      );
      for (let y = minY; y < maxY; y++) {
        const py = y - a[1];
        const e0 = py / by,
          e1 = py / dy,
          e2 = (py - by) / (dy - by);
        let l = maxX,
          r = minX;
        if (e0 >= 0 && e0 <= 1) {
          const x = a[0] + bx * e0;
          l = Math.min(x, l);
          r = Math.max(x, r);
        }
        if (e1 >= 0 && e1 <= 1) {
          const x = a[0] + dx * e1;
          l = Math.min(x, l);
          r = Math.max(x, r);
        }
        if (e2 >= 0 && e2 <= 1) {
          const x = b[0] + (dx - bx) * e2;
          l = Math.min(x, l);
          r = Math.max(x, r);
        }
        const x0 = Math.max(minX, Math.ceil(l - 0.0001)),
          x1 = Math.min(maxX, Math.ceil(r + 0.0001));
        const px = x0 - a[0];
        let u = (px * dy - py * dx) / det,
          v = (py * bx - px * by) / det;
        let z = a[2] + u * (b[2] - a[2]) + v * (d[2] - a[2]);
        const mid = z + (x1 - x0) * dd * 0.5;
        let level = 0,
          threshold = 3 * mid * mid * mid;
        while (level < levels.length - 1 && area > threshold) {
          level++;
          threshold *= 4;
        }
        const tex = levels[level],
          width = size >> level,
          mask = width - 1;
        for (let x = x0, i = y * w + x0; x < x1; x++, i++, u += du, v += dv, z += dd) {
          if (z <= zbuf[i]) continue;
          zbuf[i] = z;
          const fa = (1 - u - v) / z,
            fb = u / z,
            fd = v / z;
          const tx = (a[6] * fa + b[6] * fb + d[6] * fd) * width,
            ty = (a[7] * fa + b[7] * fb + d[7] * fd) * width;
          const q = 4 * ((Math.floor(ty) & mask) * width + (Math.floor(tx) & mask));
          let direct = 0;
          if (beam > 0.001) {
            const f = 1 / z,
              side = ((x - w * 0.5) * f) / lens,
              up = ((h * 0.5 - y) * f) / lens;
            const along = ct * f - st * up;
            const sky = visibility(
              light,
              c.x + co * side + si * along,
              c.y - si * side + co * along,
              eyeZ + ct * up + st * f,
            );
            direct = sky * beam * strength;
          }
          for (let k = 0; k < 3; k++) {
            const base = tex[q + k] * (a[k + 3] * fa + b[k + 3] * fb + d[k + 3] * fd);
            const intensity = diffuse + direct * (1 - k * (warm ? 0.24 : 0.04));
            const value = base * intensity;
            pixels[i * 4 + k] =
              value > 200 && direct > 0 ? 200 + (55 * (value - 200)) / (value - 145) : value;
          }
        }
      }
    }
    for (let i = 0; i < vertices.length; i += 27) {
      let visible = 0;
      for (let j = 0; j < 3; j++) {
        const v = points[j],
          off = i + j * 9;
        const x = vertices[off] - c.x,
          y = vertices[off + 1] - c.y,
          z = vertices[off + 2] - eyeZ,
          t = si * x + co * y;
        v[0] = co * x - si * y;
        v[1] = ct * z - st * t;
        v[2] = ct * t + st * z;
        if (v[2] >= near) visible++;
        for (let k = 3; k < 8; k++) v[k] = vertices[off + k];
      }
      if (!visible) continue;
      if (light) shade(i);
      const map = layers[vertices[i + 8]];
      if (visible === 3) {
        project(points[0]);
        project(points[1]);
        project(points[2]);
        triangle(points[0], points[1], points[2], map);
      } else {
        const clipped = [];
        let next = 3;
        for (let j = 0; j < 3; j++) {
          const a = points[j],
            b = points[(j + 1) % 3];
          if (a[2] >= near) clipped.push(a);
          if (a[2] >= near !== b[2] >= near) {
            const ratio = (near - a[2]) / (b[2] - a[2]),
              v = points[next++];
            for (let k = 0; k < 8; k++) v[k] = a[k] + (b[k] - a[k]) * ratio;
            clipped.push(v);
          }
        }
        clipped.forEach(project);
        triangle(clipped[0], clipped[1], clipped[2], map);
        if (clipped.length === 4) triangle(clipped[0], clipped[2], clipped[3], map);
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}
export function roomRenderer(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const render = gl ? hardware(canvas, gl) : software(canvas);
  return (scene, cam, moving = false) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(
      devicePixelRatio || 1,
      gl ? 1.6 : 1.25,
      Math.sqrt((gl ? 2400000 : moving ? 210000 : 1050000) / (w * h)),
    );
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    render(scene, cam, (cam.lens ?? 1) * Math.max(canvas.width * 0.549, canvas.height * 0.678));
  };
}
