// Cotí: sonidos (Web Audio, sin archivos) y confeti (canvas, sin librerías). Todo local.
// Respeta «reducir movimiento» del sistema y el ajuste de sonidos del perfil (Coti.activo).
window.Coti = (function () {
  'use strict';
  let ctx = null;
  const api = { activo: true };
  const quieto = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function audio() {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // Una nota con subida de tono (el «pío» de la cotorra). t: segundos desde ahora.
  function nota(f1, f2, t, dur, vol = 0.18, tipo = 'triangle') {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + t;
    o.type = tipo; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const SONIDOS = {
    bien: () => { nota(1200, 1900, 0, 0.09); nota(1500, 2400, 0.09, 0.12); },                 // pío-pío alegre
    mal: () => { nota(420, 300, 0, 0.18, 0.12, 'sine'); },                                        // «uh» suave, sin castigar
    paso: () => { nota(880, 1320, 0, 0.1); nota(1320, 1760, 0.1, 0.14); },
    logro: () => { [523, 659, 784, 1047].forEach((f, i) => nota(f, f * 1.01, i * 0.11, 0.22, 0.16, 'square')); nota(1600, 2600, 0.5, 0.18); }, // fanfarria + pío
    toque: () => { nota(1400, 1800, 0, 0.05, 0.08); },
    moneda: () => { nota(1800, 1800, 0, 0.06, 0.1, 'square'); nota(2700, 2700, 0.06, 0.16, 0.1, 'square'); },
    racha: () => { [784, 988, 1175, 1568].forEach((f, i) => nota(f, f * 1.02, i * 0.07, 0.1, 0.12, 'square')); },
    redoble: () => { for (let i = 0; i < 22; i++) nota(140, 110, i * 0.075, 0.06, 0.04 + i * 0.006, 'square'); }   // tambores antes del resultado
  };
  // Música que sube: una nota más aguda en cada reto de la aventura (n = 0, 1, 2…).
  api.subida = n => { if (!api.activo) return; try { const f = 392 * Math.pow(2, n / 6); nota(f, f, 0, 0.16, 0.12, 'square'); nota(f * 1.5, f * 1.5, 0.12, 0.2, 0.1, 'square'); } catch (e) { /* sin audio */ } };
  api.sonar = nombre => { if (!api.activo || !SONIDOS[nombre]) return; try { SONIDOS[nombre](); } catch (e) { /* sin audio: no pasa nada */ } };

  // Confeti que cae por toda la pantalla con los colores de Cotí. Con «reducir movimiento» solo suena.
  const COLORES = ['#5b3ff5', '#b13cf2', '#2fbf5a', '#ffd23f', '#ff8a3d', '#fff4c7'];
  api.confeti = (seg = 3) => {
    if (quieto() || document.getElementById('confeti')) return;
    const c = document.createElement('canvas'); c.id = 'confeti'; c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const g = c.getContext('2d'), dpr = window.devicePixelRatio || 1;
    const medir = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    medir(); addEventListener('resize', medir);
    const N = Math.min(160, Math.round(innerWidth / 4)), fin = performance.now() + seg * 1000;
    const p = Array.from({ length: N }, () => ({
      x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.6, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
      vx: -1.5 + Math.random() * 3, vy: 2 + Math.random() * 3, r: Math.random() * 6.28, vr: -0.2 + Math.random() * 0.4,
      c: COLORES[(Math.random() * COLORES.length) | 0]
    }));
    (function cuadro(t) {
      g.clearRect(0, 0, innerWidth, innerHeight);
      let vivos = 0;
      for (const q of p) {
        if (t < fin && q.y > innerHeight + 20) { q.y = -20; q.x = Math.random() * innerWidth; } // sigue cayendo mientras dure
        q.x += q.vx + Math.sin(q.r) * 0.6; q.y += q.vy; q.r += q.vr;
        if (q.y < innerHeight + 20) vivos++;
        g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c; g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.r))); g.restore();
      }
      if (vivos) requestAnimationFrame(cuadro); else { removeEventListener('resize', medir); c.remove(); }
    })(performance.now());
  };
  // Cotí en poses (arte de Canva, src/img/coti): celebra, piensa, animo, vuela, duerme, saluda.
  api.pose = n => 'img/coti/' + n + '.webp';
  api.celebrar = (seg) => { api.sonar('logro'); api.confeti(seg); };
  // Chispas que salen de un botón (acierto). Con «reducir movimiento» no hay chispas.
  api.chispas = el => {
    if (quieto() || !el) return; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (let n = 0; n < 14; n++) {
      const s = document.createElement('span'), a = n / 14 * 6.28, d = 50 + Math.random() * 40; s.className = 'chispa'; s.setAttribute('aria-hidden', 'true');
      s.style.cssText = `left:${x}px;top:${y}px;background:${COLORES[n % COLORES.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
      document.body.appendChild(s); setTimeout(() => s.remove(), 800);
    }
  };
  // Texto que sube desde un elemento («+10 🪙»).
  api.flotar = (el, texto) => {
    if (!el) return; const r = el.getBoundingClientRect(), s = document.createElement('span'); s.className = 'flota'; s.textContent = texto; s.setAttribute('aria-hidden', 'true');
    s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = r.top + 'px'; document.body.appendChild(s); setTimeout(() => s.remove(), 1100);
  };
  // Cuenta de 0 a n en un elemento (monedas del resultado), con «ding».
  api.contar = (el, n) => {
    if (!el) return; if (quieto() || !n) { el.textContent = n; return; } const t0 = performance.now(), dur = 900;
    (function paso(t) { const f = Math.min(1, (t - t0) / dur); el.textContent = Math.round(n * f); if (f < 1) requestAnimationFrame(paso); else api.sonar('moneda'); })(t0);
  };
  return api;
})();
