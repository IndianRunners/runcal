'use client';
// Small delights: a confetti burst and a haptic tap. Both are skipped for
// people who ask for reduced motion.
const COLORS = ['#17694c', '#e39a3b', '#2f5bb7', '#f0b429', '#121417'];

export function buzz(ms = 12) {
  try { navigator.vibrate?.(ms); } catch {}
}

export function celebrate(origin) {
  buzz(18);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('runcal:cheer')); // the pets join in
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = origin?.getBoundingClientRect?.();
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:200;overflow:hidden';
  document.body.appendChild(layer);
  for (let i = 0; i < 28; i++) {
    const p = document.createElement('i');
    const size = 5 + Math.random() * 5;
    p.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size * (Math.random() > .5 ? 1 : .45)}px;background:${COLORS[i % COLORS.length]};border-radius:${Math.random() > .6 ? '50%' : '1px'}`;
    layer.appendChild(p);
    const angle = Math.random() * Math.PI * 2, reach = 70 + Math.random() * 130;
    p.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * reach}px), calc(-50% + ${Math.sin(angle) * reach - 60}px)) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: .6 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * reach * 1.15}px), calc(-50% + ${Math.sin(angle) * reach + 90}px)) rotate(${Math.random() * 720}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
  }
  setTimeout(() => layer.remove(), 1500);
}
