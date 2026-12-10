// Garage's 3D model drawn by the phone's graphics chip (WebGL): a depth buffer (every face where it truly is, none
// drawn over by one behind it), smooth shading across the body's curves (sharp at its creases), a highlight from the
// light, and edges smoothed (antialiased). The car's points are placed on screen the same way as before (projector()),
// so the part dots, picking and the camera are unchanged; the picture is copied into the model's canvas, under the dots.

const VS = `attribute vec3 p; attribute vec4 c; varying vec4 v; void main() { gl_Position = vec4(p, 1.0); v = c; }`;
const FS = `precision mediump float; varying vec4 v; void main() { gl_FragColor = v; }`;

/** A renderer, or null where WebGL isn't there (the drawing falls back to the canvas's own). */
export function glRenderer() {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(2, 2) : document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const pLoc = gl.getAttribLocation(prog, 'p'); const cLoc = gl.getAttribLocation(prog, 'c');
  const pBuf = gl.createBuffer(); const cBuf = gl.createBuffer();
  let smooth = null; let smoothFor = null;

  // (Each face's corners get a normal averaged with the faces around it that bend less than 50° from it: curves look
  // round, creases stay sharp. Glass, lights and wheels stay flat.)
  function normals(mesh) {
    const fn = mesh.map((f) => { const [a, b, c] = f.pts; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; return n.map((x) => x / l); });
    const at = new Map(); const key = (p) => p.map((x) => Math.round(x * 1000)).join(',');
    mesh.forEach((f, i) => { if (f.glass || f.light || f.wheel) return; for (const p of f.pts) { const k = key(p); (at.get(k) ?? at.set(k, []).get(k)).push(i); } });
    return mesh.map((f, i) => f.pts.map((p) => {
      if (f.glass || f.light || f.wheel) return fn[i];
      const n = [0, 0, 0]; const me = fn[i];
      for (const j of at.get(key(p)) ?? [i]) { const o = fn[j]; const d = Math.abs(o[0] * me[0] + o[1] * me[1] + o[2] * me[2]); if (d > 0.64) { const s = Math.sign(o[0] * me[0] + o[1] * me[1] + o[2] * me[2]) || 1; n[0] += o[0] * s; n[1] += o[1] * s; n[2] += o[2] * s; } }
      const l = Math.hypot(...n) || 1; return n.map((x) => x / l);
    }));
  }
  const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  /**
   * Draw `mesh` (faces: { pts, color, glass, light, wheel }) seen from `cam` ({ yaw, pitch }) with `proj` (screen
   * x, y and nearness for a point), `w` × `h` px at `dpr`; `seeThrough`: the body faint, the parts inside showing.
   * → the canvas drawn on (to copy from).
   */
  function render(mesh, cam, proj, w, h, dpr, seeThrough) {
    const W = Math.round(w * dpr); const H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (smoothFor !== mesh) { smooth = normals(mesh); smoothFor = mesh; }
    const cy = Math.cos(cam.yaw); const sy = Math.sin(cam.yaw); const cp = Math.cos(cam.pitch); const sp = Math.sin(cam.pitch);
    // (A normal turned as the camera turns the car: z toward the viewer.)
    const turn = ([x, y, z]) => { const x1 = x * cy - z * sy; const z1 = x * sy + z * cy; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
    const L = (() => { const l = [0.35, 0.75, 0.55]; const n = Math.hypot(...l); return l.map((x) => x / n); })(); const Hh = (() => { const v = [L[0], L[1], L[2] + 1]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
    const opaque = { p: [], c: [] }; const clear = [];
    mesh.forEach((f, i) => {
      const pts = f.pts.map(proj); const base = rgb(f.color);
      const alpha = seeThrough && !f.wheel && !f.light ? (f.glass ? 0.32 : 0.42) : f.glass ? 0.82 : 1;
      const col = smooth[i].map((n0) => {
        let n = turn(n0); if (n[2] < 0) n = n.map((x) => -x); // (two-sided: the side facing you)
        if (f.light) return [...base, 1];
        const diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        const spec = Math.pow(Math.max(0, n[0] * Hh[0] + n[1] * Hh[1] + n[2] * Hh[2]), f.glass ? 60 : f.wheel ? 12 : 36) * (f.wheel ? 0.15 : f.glass ? 0.7 : 0.45);
        const k = 0.38 + 0.62 * diff; return [Math.min(1, base[0] * k + spec), Math.min(1, base[1] * k + spec), Math.min(1, base[2] * k + spec), alpha];
      });
      const tri = { p: [], c: [], depth: pts.reduce((s, q) => s + q[2], 0) / pts.length };
      for (let t = 1; t + 1 < pts.length; t++) for (const k of [0, t, t + 1]) { const q = pts[k]; tri.p.push((q[0] / w) * 2 - 1, 1 - (q[1] / h) * 2, Math.max(-0.99, Math.min(0.99, -q[2] / 8))); tri.c.push(...col[k]); }
      if (alpha < 1) clear.push(tri); else { opaque.p.push(...tri.p); opaque.c.push(...tri.c); }
    });
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const drawSet = (p, c) => {
      if (!p.length) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, pBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STREAM_DRAW); gl.enableVertexAttribArray(pLoc); gl.vertexAttribPointer(pLoc, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, cBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(c), gl.STREAM_DRAW); gl.enableVertexAttribArray(cLoc); gl.vertexAttribPointer(cLoc, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, p.length / 3);
    };
    // (Solid first, with depth; then the see-through faces from the back forward, blended, not hiding each other.)
    gl.disable(gl.BLEND); gl.depthMask(true); drawSet(opaque.p, opaque.c);
    clear.sort((a, b) => a.depth - b.depth);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    drawSet(clear.flatMap((t) => t.p), clear.flatMap((t) => t.c));
    gl.depthMask(true);
    return canvas;
  }
  return { render, lost: () => gl.isContextLost() };
}
