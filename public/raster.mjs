// Both paths render the same textured mesh with a perspective depth test.
// UVs repeat within individual square layers. All lighting is in vertex RGB
// and baked material maps, so a software-only device sees the same room.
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
  layout(location=1) in vec3 color;
  layout(location=2) in vec3 data;
  uniform vec3 eye;
  uniform vec4 turn;
  uniform vec2 scale;
  out vec3 tint;
  out vec3 uv;
  void main(){
    vec3 a=p-eye;
    vec2 h=vec2(dot(a.xy,vec2(turn.x,-turn.y)),dot(a.xy,turn.yx));
    float z=h.y*turn.z+a.z*turn.w;
    gl_Position=vec4(scale*vec2(h.x,a.z*turn.z-h.y*turn.w),z-.11,z);
    tint=color;
    uv=data;
  }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
  precision highp float;
  precision highp sampler2DArray;
  uniform sampler2DArray layers;
  in vec3 tint;
  in vec3 uv;
  out vec4 col;
  void main(){col=vec4(texture(layers,uv).rgb*tint,1.);}
  `,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = (n) => gl.getUniformLocation(program, n);
  const eye = loc("eye"),
    turn = loc("turn"),
    scale = loc("scale");
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
  }
  const dest = gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(dest, gl.createTexture());
  gl.texParameteri(dest, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  let mesh, materials;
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
      mesh = scene.vertices;
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    }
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
  return ({ maps, vertices }, c, lens) => {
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
          for (let k = 0; k < 3; k++)
            pixels[i * 4 + k] = tex[q + k] * (a[k + 3] * fa + b[k + 3] * fb + d[k + 3] * fd);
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
    render(scene, cam, Math.max(canvas.width * 0.549, canvas.height * 0.678));
  };
}
