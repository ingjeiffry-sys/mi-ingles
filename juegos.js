// Ciguapp: islas de juegos, monedas, estrellas, partida diaria y cofres. Juegos cortos con ilustraciones y voz.
// app.js llama a registrarJuegos(api, PANT) y le pasa sus utilidades; aquí no se guarda nada fuera del perfil.
window.registrarJuegos = function (api, PANT) {
  'use strict';
  const { vista, en, $, esc, voz, guardar, ir, atras, aviso, ilus, ILUS, VOCAB, L, registrar, hoy } = api;
  const P = () => api.perfil();

  const ISLAS = [
    { id: 'coti', t: 'Isla Cotí', nivel: 'A1', e: '🏝️', pide: 0 },
    { id: 'arena', t: 'Cayo Arena', nivel: 'A2', e: '🐚', pide: 20 },
    { id: 'palmas', t: 'Isla de las Palmas', nivel: 'B1', e: '🌴', pide: 45 },
    { id: 'viento', t: 'Bahía del Viento', nivel: 'B2', e: '⛵', pide: 75 },
    { id: 'pico', t: 'Montaña del Pico', nivel: 'C1', e: '⛰️', pide: 110 }
  ];
  const JUEGOS = [
    { id: 'globos', t: 'Revienta el globo', e: '🎈', d: 'Toca el globo con la palabra correcta' },
    { id: 'memoria', t: 'Memoria', e: '🃏', d: 'Encuentra las parejas' },
    { id: 'escucha', t: 'Escucha y toca', e: '👂', d: 'Oye la palabra y elige' },
    { id: 'letras', t: 'Letras revueltas', e: '🔤', d: 'Ordena las letras' },
    { id: 'rapido', t: '¿Sí o no?', e: '⚡', d: '30 segundos: ¿coincide?' }
  ];

  // ---- Estado en el perfil ----
  const estado = () => { const p = P(); p.monedas = p.monedas || 0; p.juegos = p.juegos || {}; return p; };
  const estrellasTotales = () => Object.values(estado().juegos).reduce((s, j) => s + Object.values(j).reduce((a, b) => a + b, 0), 0);
  const estrellasDe = (isla, juego) => ((estado().juegos[isla] || {})[juego]) || 0;
  const abierta = isla => estrellasTotales() >= isla.pide;
  function diaria() {
    const p = estado();
    if (!p.diaria || p.diaria.f !== hoy()) { // 3 juegos del día, siempre los mismos ese día
      const semilla = hoy().split('-').reduce((a, n) => a * 31 + +n, 7);
      const orden = JUEGOS.map((j, i) => [((semilla * (i + 3)) % 97), j.id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      p.diaria = { f: hoy(), juegos: orden.slice(0, 3), hechos: [], cofre: false };
    }
    return p.diaria;
  }

  // ---- Palabras para jugar: del nivel de la isla; con dibujo primero cuando el juego lo necesita ----
  function palabras(isla, n, op = {}) {
    let ws = VOCAB.filter(w => w.nivel === isla.nivel && w.en && w.es && (!op.unaPalabra || /^[a-z]{3,9}$/i.test(w.en)));
    if (op.conDibujo) { const d = VOCAB.filter(w => ILUS.has(w.en.toLowerCase())); if (d.length >= n) ws = d; }
    const vistos = new Set();
    return L.mezclar(ws).filter(w => !vistos.has(w.en.toLowerCase()) && vistos.add(w.en.toLowerCase())).slice(0, n);
  }
  const pista = w => ILUS.has(w.en.toLowerCase()) ? ilus(w.en, 'ilus juego-ilus') : `<div class="pista-es">${esc(w.es)}</div>`;
  const otras = (w, pool, n) => L.mezclar(pool.filter(x => x.en.toLowerCase() !== w.en.toLowerCase())).slice(0, n);
  const barra = (i, n) => `<div class="barra-prog"><div style="width:${i / n * 100}%"></div></div>`;

  // ---- Final de un juego: estrellas, monedas, cofre de la partida diaria ----
  function terminar(isla, juego, aciertos, total) {
    const pct = total ? aciertos / total : 0, est = pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : pct >= 0.4 ? 1 : 0;
    const p = estado(), j = p.juegos[isla.id] = p.juegos[isla.id] || {};
    const nuevas = Math.max(0, est - (j[juego.id] || 0)); j[juego.id] = Math.max(j[juego.id] || 0, est);
    const monedas = aciertos + est * 5; p.monedas += monedas;
    const d = diaria(); if (d.juegos.includes(juego.id) && !d.hechos.includes(juego.id) && est > 0) d.hechos.push(juego.id);
    const cofreListo = d.hechos.length >= 3 && !d.cofre;
    guardar();
    if (est >= 2) api.Coti.celebrar(); else api.Coti.sonar('paso');
    vista(juego.t, `<div class="centro"><img src="${api.Coti.pose(est >= 2 ? 'celebra' : est ? 'saluda' : 'animo')}" class="coti-mediano" alt=""><div class="estrellas" aria-label="${est} de 3 estrellas">${'★'.repeat(est)}<span>${'★'.repeat(3 - est)}</span></div>
      <h2>${aciertos} de ${total}</h2><p>${est === 3 ? '¡Perfecto! Cotí está orgulloso.' : est ? '¡Bien hecho! Juega otra vez para más estrellas.' : 'Casi. ¡Inténtalo de nuevo!'}</p>
      <p class="monedas-ganadas">+${monedas} 🪙${nuevas ? ` · +${nuevas} ★ nuevas` : ''}</p></div>
      ${cofreListo ? '<button class="boton primario" id="cofre">🎁 ¡Abrir el cofre del día!</button>' : ''}
      <button class="boton ${cofreListo ? '' : 'primario'}" id="otra">Jugar otra vez</button><button class="boton" id="volver">Volver a la isla</button>`, { menu: 'practicar' });
    en('#otra', () => api.reemplazar('juego', { isla: isla.id, juego: juego.id }));
    en('#volver', () => atras());
    en('#cofre', () => ir('cofre'));
  }

  // ---- Mapa de islas ----
  PANT.islas = () => {
    const p = estado(), d = diaria(), tot = estrellasTotales();
    vista('Islas', `<div class="caja fila islas-cabeza"><div><div class="dato">🪙 ${p.monedas}</div><span class="suave chico">monedas</span></div><div><div class="dato">★ ${tot}</div><span class="suave chico">estrellas</span></div></div>
      <div class="caja diaria"><h3 style="margin-top:0">🎯 Partida del día</h3><p class="suave chico">Gana al menos 1 estrella en estos 3 juegos y abre el cofre.</p>
        <div class="chips">${d.juegos.map(id => { const j = JUEGOS.find(x => x.id === id); return `<button class="chip ${d.hechos.includes(id) ? 'si' : ''}" data-d="${id}">${d.hechos.includes(id) ? '✓' : j.e} ${j.t}</button>`; }).join('')}</div>
        ${d.cofre ? '<p class="chico">🎁 Cofre de hoy abierto. ¡Vuelve mañana!</p>' : d.hechos.length >= 3 ? '<button class="boton primario" id="cofre" style="margin-top:10px">🎁 Abrir el cofre</button>' : ''}</div>
      <div class="mapa">${ISLAS.map((is, k) => { const ok = abierta(is); return `<button class="isla ${ok ? '' : 'cerrada'}" data-isla="${is.id}" ${ok ? '' : 'aria-disabled="true"'} style="--k:${k}">
        <span class="isla-e" aria-hidden="true"><img src="img/islas/${is.id}.webp" class="isla-img" alt="">${ok ? '' : '<span class="candado">🔒</span>'}</span><b>${esc(is.t)}</b><span class="suave chico">${is.nivel}${ok ? ` · ${JUEGOS.reduce((s, j) => s + estrellasDe(is.id, j.id), 0)}/${JUEGOS.length * 3} ★` : ` · necesitas ${is.pide} ★`}</span></button>`; }).join('')}</div>`, { menu: 'practicar' });
    en('[data-isla]', b => { const is = ISLAS.find(x => x.id === b.dataset.isla); abierta(is) ? ir('isla', is.id) : aviso(`Junta ${is.pide - tot} estrellas más para abrir ${is.t}.`); });
    en('[data-d]', b => ir('juego', { isla: islaDelNivel().id, juego: b.dataset.d }));
    en('#cofre', () => ir('cofre'));
  };
  const islaDelNivel = () => ISLAS.filter(abierta).reverse().find(is => L.NIVELES.indexOf(is.nivel) <= L.NIVELES.indexOf(P().nivel)) || ISLAS[0];

  PANT.isla = id => {
    const is = ISLAS.find(x => x.id === id) || ISLAS[0];
    vista(is.t, `<div class="centro"><div class="grande">${is.e}</div><p class="suave">Palabras de nivel ${is.nivel}</p></div>
      <div class="rejilla caminos">${JUEGOS.map(j => { const s = estrellasDe(is.id, j.id); return `<button class="acceso camino" data-j="${j.id}"><span class="emoji" aria-hidden="true">${j.e}</span><b>${j.t}</b><span>${j.d}</span><span class="mini-estrellas" aria-label="${s} de 3 estrellas">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span></button>`; }).join('')}</div>`, { menu: 'practicar' });
    en('[data-j]', b => ir('juego', { isla: is.id, juego: b.dataset.j }));
  };

  PANT.cofre = () => {
    const d = diaria();
    if (d.cofre || d.hechos.length < 3) return atras();
    vista('Cofre del día', `<div class="centro"><button class="cofre" id="abrir" aria-label="Abrir el cofre">🎁</button><p>Toca el cofre para abrirlo</p></div>`, { menu: 'practicar' });
    en('#abrir', b => {
      const premio = 30 + Math.floor(Math.random() * 31); d.cofre = true; estado().monedas += premio; guardar();
      b.classList.add('abierto'); b.textContent = '🪙'; api.Coti.celebrar();
      b.insertAdjacentHTML('afterend', `<h2>+${premio} monedas</h2><p>¡Partida del día completa! Mañana hay otro cofre.</p><button class="boton primario" id="ok">Seguir</button>`);
      en('#ok', () => atras());
    });
  };

  // ---- Un juego ----
  PANT.juego = arg => {
    const is = ISLAS.find(x => x.id === arg.isla) || ISLAS[0], j = JUEGOS.find(x => x.id === arg.juego) || JUEGOS[0];
    ({ globos, memoria, escucha, letras, rapido })[j.id](is, j);
  };

  function globos(is, j) {
    const ronda = palabras(is, 8, { conDibujo: true }), pool = palabras(is, 40); let i = 0, ok = 0;
    const paso = () => {
      if (i >= ronda.length) return terminar(is, j, ok, ronda.length);
      const w = ronda[i], ops = L.mezclar([w, ...otras(w, pool, 3)]);
      vista(j.t, `${barra(i, ronda.length)}<div class="centro">${pista(w)}<p class="suave chico">¿Cómo se dice en inglés?</p></div>
        <div class="globos">${ops.map((o, k) => `<button class="globo-j" data-k="${k}" style="--k:${k}">${esc(o.en)}</button>`).join('')}</div>`, { menu: 'practicar' });
      en('[data-k]', b => {
        const bien = ops[+b.dataset.k] === w; registrar('vocabulario', bien); api.Coti.sonar(bien ? 'bien' : 'mal');
        app().querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (ops[+x.dataset.k] === w) x.classList.add('reventado'); });
        if (!bien) b.classList.add('mal'); else ok++;
        voz(w.en); i++; setTimeout(paso, bien ? 700 : 1400);
      });
    };
    paso();
  }

  function memoria(is, j) {
    const ws = palabras(is, 6, { conDibujo: true });
    const cartas = L.mezclar(ws.flatMap((w, k) => [{ k, lado: 'en', w }, { k, lado: 'pista', w }]));
    let abiertas = [], parejas = 0, intentos = 0, bloqueo = false;
    vista(j.t, `<p class="suave chico centro">Une cada palabra en inglés con su dibujo o traducción.</p><div class="memoria">${cartas.map((c, n) => `<button class="carta" data-n="${n}" aria-label="Carta ${n + 1}"><span class="cara">${c.lado === 'en' ? `<b>${esc(c.w.en)}</b>` : pista(c.w)}</span></button>`).join('')}</div>`, { menu: 'practicar' });
    en('.carta', b => {
      if (bloqueo || b.classList.contains('volteada')) return;
      const c = cartas[+b.dataset.n]; b.classList.add('volteada'); api.Coti.sonar('toque');
      if (c.lado === 'en') voz(c.w.en);
      abiertas.push([b, c]);
      if (abiertas.length < 2) return;
      intentos++; const [[b1, c1], [b2, c2]] = abiertas; abiertas = [];
      if (c1.k === c2.k && c1.lado !== c2.lado) { parejas++; registrar('vocabulario', true); api.Coti.sonar('bien'); b1.classList.add('lista'); b2.classList.add('lista'); if (parejas === ws.length) setTimeout(() => terminar(is, j, Math.max(1, Math.round(ws.length * Math.min(1, ws.length * 1.5 / intentos))), ws.length), 600); } // hasta 1,5 intentos por pareja = perfecto
      else { bloqueo = true; setTimeout(() => { b1.classList.remove('volteada'); b2.classList.remove('volteada'); bloqueo = false; }, 900); }
    });
  }

  function escucha(is, j) {
    const ronda = palabras(is, 8, { conDibujo: true }), pool = palabras(is, 40, { conDibujo: true }); let i = 0, ok = 0;
    const paso = () => {
      if (i >= ronda.length) return terminar(is, j, ok, ronda.length);
      const w = ronda[i], ops = L.mezclar([w, ...otras(w, pool, 3)]);
      vista(j.t, `${barra(i, ronda.length)}<div class="centro"><button class="icono grande-voz" id="oir" aria-label="Escuchar otra vez">🔊</button><p class="suave chico">Escucha y toca la correcta</p></div>
        <div class="opciones-dibujo">${ops.map((o, k) => `<button data-k="${k}">${ILUS.has(o.en.toLowerCase()) ? ilus(o.en, 'ilus op-ilus') : `<b>${esc(o.en)}</b>`}</button>`).join('')}</div>`, { menu: 'practicar' });
      voz(w.en); en('#oir', () => voz(w.en));
      en('[data-k]', b => {
        const bien = ops[+b.dataset.k] === w; registrar('escucha', bien); api.Coti.sonar(bien ? 'bien' : 'mal');
        app().querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (ops[+x.dataset.k] === w) x.classList.add('bien'); });
        if (!bien) b.classList.add('mal'); else ok++;
        i++; setTimeout(paso, bien ? 700 : 1500);
      });
    };
    paso();
  }

  function letras(is, j) {
    const ronda = palabras(is, 6, { conDibujo: true, unaPalabra: true }); let i = 0, ok = 0;
    const paso = () => {
      if (i >= ronda.length) return terminar(is, j, ok, ronda.length);
      const w = ronda[i], palabra = w.en.toLowerCase();
      let fichas = L.mezclar(palabra.split('').map((l, k) => ({ l, k }))); if (fichas.map(f => f.l).join('') === palabra && palabra.length > 2) fichas = fichas.reverse();
      const armado = [];
      vista(j.t, `${barra(i, ronda.length)}<div class="centro">${pista(w)}<div class="armado-letras" id="arm" aria-live="polite"></div></div>
        <div class="letras">${fichas.map((f, n) => `<button data-n="${n}">${esc(f.l)}</button>`).join('')}</div>
        <div class="fila"><button class="boton" id="borrar">Borrar</button><button class="boton" id="saltar">No sé</button></div>`, { menu: 'practicar' });
      const pintar = () => { $('#arm').textContent = armado.map(n => fichas[n].l).join('') || '·'; };
      pintar();
      const cerrar = bien => { registrar('vocabulario', bien); api.Coti.sonar(bien ? 'bien' : 'mal'); if (bien) ok++; $('#arm').textContent = palabra; $('#arm').classList.add(bien ? 'bien' : 'mal'); voz(w.en); i++; setTimeout(paso, bien ? 800 : 1600); };
      en('[data-n]', b => { if (b.disabled) return; armado.push(+b.dataset.n); b.disabled = true; api.Coti.sonar('toque'); pintar(); if (armado.length === palabra.length) cerrar(armado.map(n => fichas[n].l).join('') === palabra); });
      en('#borrar', () => { armado.length = 0; app().querySelectorAll('[data-n]').forEach(b => { b.disabled = false; }); pintar(); });
      en('#saltar', () => cerrar(false));
    };
    paso();
  }

  function rapido(is, j) {
    const pool = palabras(is, 60, { conDibujo: true }); let ok = 0, total = 0, fin = Date.now() + 30000, tic = null, w = null, coincide = false;
    const nueva = () => {
      if (Date.now() >= fin) { clearInterval(tic); return terminar(is, j, ok, Math.max(total, 1)); }
      w = pool[total % pool.length]; coincide = Math.random() < 0.5;
      const mostrada = coincide ? w : otras(w, pool, 1)[0] || w; if (mostrada === w) coincide = true;
      $('#rp').innerHTML = `${pista(w)}<div class="palabra-rapida">${esc(mostrada.en)}</div>`;
    };
    vista(j.t, `<div class="reloj-j" id="rj" aria-live="off">30</div><div class="centro" id="rp"></div>
      <div class="fila"><button class="boton no-btn" id="no">✗ No</button><button class="boton si-btn" id="si">✓ Sí</button></div>`, { menu: 'practicar' });
    const responder = dice => { const bien = dice === coincide; total++; if (bien) ok++; registrar('vocabulario', bien); api.Coti.sonar(bien ? 'bien' : 'mal'); nueva(); };
    en('#si', () => responder(true)); en('#no', () => responder(false));
    tic = setInterval(() => { const r = Math.max(0, Math.ceil((fin - Date.now()) / 1000)); const el = $('#rj'); if (!el) return clearInterval(tic); el.textContent = r; if (r <= 0) nueva(); }, 250);
    nueva();
  }

  const app = () => document.getElementById('app');
  return { ISLAS, JUEGOS, diaria, estrellasTotales };
};
