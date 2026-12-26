// The three.js side of the medal. Loaded only when someone looks at one.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LatheGeometry, CircleGeometry, PlaneGeometry, ExtrudeGeometry, BoxGeometry, SphereGeometry, Shape, Path, Vector2, Color,
  MeshStandardMaterial, MeshBasicMaterial, PMREMGenerator, CanvasTexture, SRGBColorSpace, ACESFilmicToneMapping, DoubleSide, BackSide, DirectionalLight,
} from 'three';
import { METALS } from '@/lib/medal';

// Softened heights: the slope at the edge of a letter is what catches the light.
function heights(cv) {
  const n = cv.width, d = cv.getContext('2d').getImageData(0, 0, n, n).data;
  let a = new Float32Array(n * n), b = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
  for (const step of [1, n, 1, n]) {
    for (let i = 0; i < a.length; i++) b[i] = (a[i - step] ?? 0) * 0.25 + a[i] * 0.5 + (a[i + step] ?? 0) * 0.25;
    [a, b] = [b, a];
  }
  return a;
}

// The three pictures a face needs from its heights: colour (sunk parts darkened, as on a struck medal), slope and polish.
function maps(cv, [high, low]) {
  const n = cv.width, h = heights(cv), hi = new Color(high).convertLinearToSRGB(), lo = new Color(low).convertLinearToSRGB();
  return ['color', 'normal', 'rough'].map((kind) => {
    const out = document.createElement('canvas'), x = out.getContext('2d'), img = x.createImageData(n, n), p = img.data;
    out.width = n; out.height = n;
    for (let i = 0; i < h.length; i++) {
      const j = i * 4, k = h[i];
      if (kind === 'color') { const t = Math.min(1, 0.12 + k); p[j] = 255 * (lo.r + (hi.r - lo.r) * t); p[j + 1] = 255 * (lo.g + (hi.g - lo.g) * t); p[j + 2] = 255 * (lo.b + (hi.b - lo.b) * t); }
      else if (kind === 'normal') {
        const dx = ((h[i - 1] ?? 0) - (h[i + 1] ?? 0)) * 2.2, dy = ((h[i + n] ?? 0) - (h[i - n] ?? 0)) * 2.2, l = Math.hypot(dx, dy, 1);
        p[j] = 127.5 + (127.5 * dx) / l; p[j + 1] = 127.5 + (127.5 * dy) / l; p[j + 2] = 127.5 + 127.5 / l;
      } else p[j] = p[j + 1] = p[j + 2] = 255 * (0.52 - 0.28 * k);
      p[j + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const t = new CanvasTexture(out);
    if (kind === 'color') t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

function cloth(color) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = 256; cv.height = 256;
  x.fillStyle = color; x.fillRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(255,255,255,.92)'; x.fillRect(26, 0, 14, 256); x.fillRect(216, 0, 14, 256);
  for (let y = 0; y < 256; y += 4) { x.fillStyle = `rgba(0,0,0,${y % 8 ? 0.13 : 0.04})`; x.fillRect(0, y, 256, 2); }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace; t.wrapT = 1000; t.repeat.set(1, 14); t.anisotropy = 8;
  return t;
}

// A dark studio with strips of light: a turning face sweeps through them, and that is the shine.
function studio(gl) {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: new Color(0.22, 0.23, 0.25), side: BackSide })));
  const lamp = (w, h, x, y, z, power) => { const m = new Mesh(new BoxGeometry(w, h, 0.1), new MeshBasicMaterial({ color: new Color(power, power, power * 0.95) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  lamp(16, 9, 0, 1, 14, 1.15); lamp(16, 9, 0, 1, -14, 1.15); lamp(5, 12, -9, 4, 9, 7); lamp(2.5, 14, 8, 2, 10, 6); lamp(14, 3, 0, 13, 5, 6); lamp(9, 5, 1, -10, 9, 1.6);
  lamp(5, 12, 9, 4, -9, 7); lamp(2.5, 14, -8, 2, -10, 6);
  const pm = new PMREMGenerator(gl), env = pm.fromScene(room, 0.02);
  pm.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return env;
}

export function medalScene(canvas) {
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true }); // throws where there is no WebGL
  gl.toneMapping = ACESFilmicToneMapping;
  const world = new Scene(), eye = new PerspectiveCamera(26, 1, 0.1, 60), whole = new Group(), env = studio(gl);
  world.environment = env.texture;
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 4, 6);
  world.add(key, whole);

  const edge = new MeshStandardMaterial({ metalness: 1, roughness: 0.2 });
  const sides = [0, Math.PI].map((turn) => {
    const m = new Mesh(new CircleGeometry(0.9, 128), new MeshStandardMaterial({ metalness: 1 }));
    // Lit as if slightly domed, so light slides across it instead of filling it at once.
    const { position: q, normal: up } = m.geometry.attributes;
    for (let i = 0; i < q.count; i++) up.setXYZ(i, q.getX(i) * 0.24, q.getY(i) * 0.24, 1);
    m.geometry.normalizeNormals();
    m.rotation.y = turn; m.position.z = turn ? -0.05 : 0.05;
    return m;
  });
  // The rim, turned on a lathe: up from the face, over a rounded lip, down the other side.
  const lip = [[0.895, 0.05], [0.905, 0.078]];
  for (let i = 0; i <= 14; i++) { const a = Math.PI / 2 - (i * Math.PI) / 14; lip.push([0.93 + Math.cos(a) * 0.07, Math.sin(a) * 0.092]); }
  lip.push([0.905, -0.078], [0.895, -0.05]);
  const rim = new Mesh(new LatheGeometry(lip.reverse().map(([a, b]) => new Vector2(a, b)), 160), edge);
  rim.rotation.x = Math.PI / 2;
  // The slot the ribbon runs through.
  const box = (s, w, h, r) => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s; };
  const frame = box(new Shape(), 0.42, 0.15, 0.08);
  frame.holes.push(box(new Path(), 0.33, 0.06, 0.03));
  const slot = new Mesh(new ExtrudeGeometry(frame, { depth: 0.05, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), edge);
  slot.position.set(0, 1.09, -0.025);
  // One ribbon: down behind, under the bar, up in front, the two halves drifting apart.
  const strip = new PlaneGeometry(1, 1, 1, 240), at = strip.attributes.position, bar = 1.195;
  for (let i = 0; i < at.count; i++) {
    const s = at.getY(i) * 2, far = Math.abs(s), side = Math.sign(s), turn = Math.min(1, far / 0.02) * (Math.PI / 2), up = Math.max(0, far - 0.02) * 4.6;
    at.setXYZ(i, at.getX(i) * 0.6 + side * 0.34 * up ** 1.25 * 0.42, bar - Math.cos(turn) * 0.055 + up, side * Math.sin(turn) * (0.058 + 0.012 * up));
  }
  strip.computeVertexNormals();
  const ribbon = new Mesh(strip, new MeshStandardMaterial({ roughness: 0.82, side: DoubleSide, envMapIntensity: 0.55 }));
  whole.add(...sides, rim, slot, ribbon);

  return {
    metal(faces, name) {
      edge.color.set(name === 'black' ? '#3a3c43' : METALS[name][0]);
      sides.forEach(({ material: m }, i) => {
        [m.map, m.normalMap, m.roughnessMap].forEach((t) => t?.dispose());
        [m.map, m.normalMap, m.roughnessMap] = maps(faces[i], METALS[name]);
        m.needsUpdate = true;
      });
    },
    ribbon(color) { ribbon.material.map?.dispose(); ribbon.material.map = cloth(color); ribbon.material.needsUpdate = true; },
    size(W, H) {
      gl.setSize(W, H, false);
      eye.aspect = W / H;
      const tall = H / W > 1.5; // a post is shorter: smaller and higher, clear of the time
      eye.position.set(0, tall ? 0.12 : -0.12, (tall ? 1.24 : 1.56) / (Math.tan((eye.fov * Math.PI) / 360) * eye.aspect));
      eye.updateProjectionMatrix();
    },
    draw(turn, tip = 0) { whole.rotation.set(tip, turn, 0); gl.render(world, eye); },
    stop() {
      whole.traverse((o) => { o.geometry?.dispose(); if (o.material) { [o.material.map, o.material.normalMap, o.material.roughnessMap].forEach((t) => t?.dispose()); o.material.dispose(); } });
      env.dispose(); gl.dispose();
    },
  };
}
