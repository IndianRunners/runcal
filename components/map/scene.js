// The three.js side of the race map. Points only, no borders. Draws when something moves, then rests.
import { WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, InstancedMesh, CylinderGeometry, MeshLambertMaterial, Color, Matrix4, Vector3, Mesh, CircleGeometry } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const X = (lon) => (lon - 82) * 0.93, Z = (lat) => 22 - lat;
const HOME = { eye: new Vector3(0.07, 0.7, 0.71).normalize(), at: new Vector3(0, 0, 1) };
const LABELS = 8;

export function scene(box, cities, onPick) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = new WebGLRenderer({ antialias: true, alpha: true }); // throws where there is no WebGL
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  box.appendChild(gl.domElement);
  const world = new Scene(), eye = new PerspectiveCamera(42, 1, 0.1, 200);
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-8, 18, 10);
  world.add(new HemisphereLight(0xffffff, 0x8899aa, 1.7), sun);

  const css = (name) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
  const floor = new Mesh(new CircleGeometry(17, 72), new MeshLambertMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  const pillar = new CylinderGeometry(0.17, 0.17, 1, 14).translate(0, 0.5, 0);
  const bars = new InstancedMesh(pillar, new MeshLambertMaterial(), cities.length);
  bars.frustumCulled = false; // its bounds are those of the first frame, when every pillar is flat
  world.add(floor, bars);

  const spot = cities.map((c) => new Vector3(X(c.lon), 0, Z(c.lat)));
  const now = cities.map(() => 0), want = cities.map(() => 0);
  let chosen = null, raf = 0, last = 0, labels = [], goal = null, sized = false;

  const hand = new OrbitControls(eye, gl.domElement);
  hand.enableZoom = false; // the wheel and a finger moving up still scroll the page
  hand.enablePan = false;
  hand.enableDamping = !still;
  hand.minPolarAngle = 0.25;
  hand.maxPolarAngle = 1.25;
  gl.domElement.style.touchAction = 'pan-y';
  // Far enough back that the country fits the width: a phone needs more than a wide screen.
  const home = () => ({ at: HOME.at.clone(), eye: HOME.eye.clone().multiplyScalar(Math.max(31, 15.5 / (Math.tan(eye.fov * Math.PI / 360) * eye.aspect))).add(HOME.at) });
  hand.target.copy(HOME.at);

  const paint = () => {
    floor.material.color = css('--sunk');
    const on = css('--accent'), off = css('--line-2'), hot = css('--hot'), low = off.clone().lerp(on, 0.45);
    cities.forEach((_, i) => bars.setColorAt(i, i === chosen ? hot : want[i] ? low.clone().lerp(on, Math.min(1, want[i] / 6)) : off));
    bars.instanceColor.needsUpdate = true;
  };
  const screen = (i) => {
    const v = spot[i].clone().setY(now[i]).project(eye);
    return { x: (v.x + 1) / 2 * box.clientWidth, y: (1 - v.y) / 2 * box.clientHeight };
  };
  const write = () => {
    const taken = [];
    for (const l of labels) {
      const p = screen(l.i), w = l.el.offsetWidth / 2 + 4;
      const free = p.x > w && p.x < box.clientWidth - w && p.y > 26 && !taken.some((t) => Math.abs(t.x - p.x) < t.w + w && Math.abs(t.y - p.y) < 22);
      l.el.style.visibility = free ? 'visible' : 'hidden';
      l.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -130%)`;
      if (free) taken.push({ ...p, w });
    }
  };
  const name = () => {
    labels.forEach((l) => l.el.remove());
    const order = cities.map((_, i) => i).filter((i) => want[i] || i === chosen).sort((a, b) => (b === chosen) - (a === chosen) || want[b] - want[a]).slice(0, LABELS);
    labels = order.map((i) => {
      const el = document.createElement('span');
      el.className = `map-name${i === chosen ? ' on' : ''}`;
      el.textContent = cities[i].name;
      el.onclick = () => onPick(i);
      box.appendChild(el);
      return { i, el };
    });
  };

  const m = new Matrix4();
  function draw(t) {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    const k = still ? 1 : 1 - Math.exp(-6 * dt);
    let moving = false;
    now.forEach((h, i) => {
      const to = want[i] ? 0.55 * want[i] ** 0.75 : 0.06;
      now[i] = Math.abs(to - h) < 0.004 ? to : h + (to - h) * k;
      if (now[i] !== to) moving = true;
      const w = i === chosen ? 1.5 : 1;
      bars.setMatrixAt(i, m.makeScale(w, now[i], w).setPosition(spot[i]));
    });
    bars.instanceMatrix.needsUpdate = true;
    if (goal) {
      eye.position.lerp(goal.eye, k * 0.6);
      hand.target.lerp(goal.at, k * 0.6);
      if (still || eye.position.distanceTo(goal.eye) < 0.02) { eye.position.copy(goal.eye); hand.target.copy(goal.at); goal = null; } else moving = true;
    }
    if (hand.update()) moving = true;
    gl.render(world, eye);
    write();
    if (moving) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(draw); }

  hand.addEventListener('start', () => { goal = null; });
  hand.addEventListener('change', wake);
  let down = null;
  const press = (e) => { down = [e.clientX, e.clientY]; };
  // A tap takes the nearest pillar top or foot on the screen: a thumb is wider than a pillar.
  const lift = (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let near = null, best = 26;
    cities.forEach((_, i) => {
      const top = screen(i), foot = spot[i].clone().project(eye), fy = (1 - foot.y) / 2 * box.clientHeight;
      const d = Math.hypot(x - top.x, y - Math.max(top.y, Math.min(fy, y)));
      if (d < 26 && d - want[i] < best) { best = d - want[i]; near = i; } // of two in one place, the busier city
    });
    onPick(near);
  };
  gl.domElement.addEventListener('pointerdown', press);
  gl.domElement.addEventListener('pointerup', lift);

  const size = new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight;
    eye.aspect = w / h;
    eye.updateProjectionMatrix();
    gl.setSize(w, h);
    if (chosen === null) { goal = home(); if (!sized) { sized = true; eye.position.copy(goal.eye).applyAxisAngle(new Vector3(0, 1, 0), still ? 0 : -0.7); } }
    wake();
  });
  size.observe(box);
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const theme = () => { paint(); wake(); };
  dark.addEventListener('change', theme);

  return {
    counts(list) { list.forEach((n, i) => { want[i] = n; }); paint(); name(); wake(); },
    pick(i) {
      if (i === chosen) return;
      chosen = i;
      goal = i === null ? home() : { at: spot[i].clone(), eye: spot[i].clone().add(new Vector3(1.5, 12, 14)) };
      paint(); name(); wake();
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = -1; // nothing wakes it again
      size.disconnect();
      dark.removeEventListener('change', theme);
      hand.dispose(); pillar.dispose(); bars.dispose(); bars.material.dispose(); floor.geometry.dispose(); floor.material.dispose(); gl.dispose();
      labels.forEach((l) => l.el.remove());
      gl.domElement.remove();
    },
  };
}
