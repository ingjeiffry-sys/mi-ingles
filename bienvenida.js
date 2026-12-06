// Bienvenida jugando (primera vez): Cotí pregunta nombre y meta, primer minijuego, prueba de nivel como aventura (6 retos que se adaptan)
// y al final la cuenta con PIN. Cada paso se guarda en un BORRADOR local (localStorage, sin datos sensibles): si cierra la app, sigue donde quedó.
window.registrarBienvenida = function (api, PANT) {
  'use strict';
  const { vista, en, $, esc, ir, aviso, voz, ilus, ILUS, VOCAB, L, K, Coti, AVATARES, crearCuenta } = api;
  const CLAVE = 'ciguapp-bienvenida', CADUCA = 30 * L.DIA, RONDAS = 4, RETOS = 6;

  function borrador() {
    try { const b = JSON.parse(localStorage.getItem(CLAVE)); if (b && Date.now() - b.f < CADUCA) return b; } catch (e) { /* sin borrador */ }
    localStorage.removeItem(CLAVE); return null;
  }
  const guardarB = b => { b.f = Date.now(); try { localStorage.setItem(CLAVE, JSON.stringify(b)); } catch (e) { /* modo privado: sigue sin guardar */ } };
  const borrarB = () => localStorage.removeItem(CLAVE);

  const coti = (texto, pose = 'saluda') => `<div class="saludo-coti"><img src="${Coti.pose(pose)}" class="coti-mediano" alt="Cotí"><div class="globo-coti">${texto}</div></div>`;
  const puntos = (i, n) => `<div class="pasos-b" aria-label="Paso ${i + 1} de ${n}">${Array.from({ length: n }, (_, k) => `<span class="${k < i ? 'hecho' : k === i ? 'ahora' : ''}"></span>`).join('')}</div>`;
  const islaDe = n => (api.islas().find(x => x.nivel === n) || { t: 'Isla Cotí', e: '🏝️' });

  // Pantalla única que pinta el paso guardado. arg.nuevo = empezar de cero.
  PANT.bienvenida = arg => {
    let b = arg && arg.nuevo ? null : borrador();
    if (!b) { b = { paso: 'nombre', monedas: 0 }; guardarB(b); }
    const ir2 = paso => { b.paso = paso; guardarB(b); pintar(); };
    const pintar = () => ({ nombre, meta, juego, aventura, reto, resultado, pin })[b.paso]();

    function nombre() {
      vista('¡Hola!', `${puntos(0, 5)}${coti('¡Hola! Soy Cotí 🦜 Vamos a aprender inglés jugando. ¿Cómo te llamas?')}
        <form id="f"><input id="b-nom" maxlength="30" autocomplete="off" placeholder="Tu nombre" aria-label="Tu nombre" value="${esc(b.nombre || '')}">
        <div class="chips" id="mo" style="justify-content:center"><button type="button" class="chip ${b.modo !== 'nino' ? 'si' : ''}" data-mo="adulto">🧑 Joven o adulto</button><button type="button" class="chip ${b.modo === 'nino' ? 'si' : ''}" data-mo="nino">🧒 Niño o niña</button></div>
        <button class="boton primario">¡Listo!</button></form>`, { sinBarra: true });
      Coti.sonar('toque');
      b.modo = b.modo || 'adulto';
      en('#mo [data-mo]', x => { b.modo = x.dataset.mo; document.querySelectorAll('#mo .chip').forEach(c => c.classList.toggle('si', c === x)); });
      en('#f', (f, e) => { e.preventDefault(); const n = $('#b-nom').value.trim(); if (!n) { aviso('Escribe tu nombre'); return; } b.nombre = n; ir2('meta'); }, 'submit');
    }
    function meta() {
      vista('Tu meta', `${puntos(1, 5)}${coti(`¡Mucho gusto, ${esc(b.nombre)}! ¿Cuánto tiempo practicamos cada día?`, 'piensa')}
        ${[[5, '🌱', 'Suave'], [10, '🙂', 'Normal'], [15, '💪', 'En serio'], [20, '🔥', 'Intenso']].map(([m, e, t]) => `<button class="lista-item" data-m="${m}"><span style="font-size:1.6rem">${e}</span><b style="flex:1">${t}</b><span class="etiqueta">${m} min</span></button>`).join('')}`, { sinBarra: true });
      en('[data-m]', x => { b.meta = +x.dataset.m; Coti.sonar('paso'); ir2('juego'); });
    }
    // Primer minijuego: escucha y toca el dibujo (4 rondas, A1). Siempre termina en victoria.
    function juego() {
      const pool = VOCAB.filter(p => p.nivel === 'A1' && ILUS.has(p.en.toLowerCase()));
      if (pool.length < 4) return ir2('aventura'); // sin ilustraciones no hay juego
      b.juego = b.juego || { r: 0, ok: 0, ws: L.mezclar(pool).slice(0, RONDAS).map(p => p.en) };
      const g = b.juego;
      if (g.r >= RONDAS) {
        vista('¡Ganaste!', `${puntos(2, 5)}<div class="centro"><img src="${Coti.pose('celebra')}" class="coti-grande" alt="Cotí celebra"><h2>¡Ganaste tu primer juego!</h2><p>${g.ok} de ${RONDAS} · <b>+${b.monedas} 🪙</b></p></div>
          ${coti('¡Eres bueno en esto! Ahora vamos a una aventura para saber en qué isla empiezas.', 'celebra')}<button class="boton primario" id="sig">¡Vamos!</button>`, { sinBarra: true });
        Coti.celebrar(); en('#sig', () => ir2('aventura')); return;
      }
      const w = g.ws[g.r], ops = L.mezclar([w, ...L.mezclar(pool.filter(p => p.en !== w)).slice(0, 3).map(p => p.en)]);
      vista('Primer juego', `${puntos(2, 5)}${coti(g.r ? '¡Otra! Escucha y toca el dibujo.' : '¡Juguemos! Escucha la palabra y toca su dibujo.')}
        <div class="centro"><button class="icono grande-voz" id="oir" aria-label="Escuchar otra vez">🔊</button><p class="suave chico">Ronda ${g.r + 1} de ${RONDAS}</p></div>
        <div class="opciones-dibujo">${ops.map((o, k) => `<button data-k="${k}" aria-label="Opción ${k + 1}">${ilus(o, 'ilus op-ilus')}</button>`).join('')}</div>`, { sinBarra: true });
      voz(w); en('#oir', () => voz(w));
      en('[data-k]', x => {
        const bien = ops[+x.dataset.k] === w; Coti.sonar(bien ? 'bien' : 'mal');
        document.querySelectorAll('[data-k]').forEach(y => { y.disabled = true; if (ops[+y.dataset.k] === w) y.classList.add('bien'); });
        if (bien) { g.ok++; b.monedas += 5; } else x.classList.add('mal');
        g.r++; guardarB(b); setTimeout(pintar, bien ? 700 : 1500);
      });
    }
    function aventura() {
      vista('La aventura', `${puntos(3, 5)}${coti('Son 6 retos. Si aciertas, el siguiente es más difícil; si no, más fácil. Si no sabes, toca «No lo sé»: ¡no pasa nada!', 'vuela')}
        <div class="mapa-b">${Array.from({ length: RETOS }, (_, k) => `<span>${k === RETOS - 1 ? '🏁' : '🏝️'}</span>`).join('')}</div>
        <button class="boton primario" id="ya">¡Empezar la aventura!</button><button class="boton" id="se">Ya sé mi nivel</button>`, { sinBarra: true });
      en('#ya', () => { b.retos = b.retos || []; ir2('reto'); });
      en('#se', () => {
        vista('Tu nivel', `${puntos(3, 5)}${coti('¡Perfecto! ¿Cuál es tu nivel?', 'piensa')}${[['A1', 'Casi no sé inglés'], ['A2', 'Frases sencillas'], ['B1', 'Me defiendo en temas conocidos'], ['B2', 'Leo noticias y artículos'], ['C1', 'Casi todo, con matices']].map(([n, t]) => `<button class="lista-item" data-n="${n}"><b>${n}</b><span class="suave" style="flex:1;padding-left:10px">${t}</span></button>`).join('')}`, { sinBarra: true });
        en('[data-n]', x => { b.nivel = x.dataset.n; ir2('resultado'); });
      });
    }
    function reto() {
      const rs = b.retos || (b.retos = []);
      if (rs.length >= RETOS) { b.nivel = L.escalera(rs).nivel; return ir2('resultado'); }
      const quiero = L.escalera(rs).proximo, usadas = rs.map(r => r.q);
      const libres = K.prueba.map((q, k) => Object.assign({ k }, q)).filter(q => !usadas.includes(q.k));
      const cerca = n => Math.abs(L.NIVELES.indexOf(n) - L.NIVELES.indexOf(quiero));
      const q = libres.filter(x => x.nivel === quiero)[0] || libres.sort((a, c) => cerca(a.nivel) - cerca(c.nivel))[0];
      const i = rs.length;
      vista('La aventura', `<div class="mapa-b">${Array.from({ length: RETOS }, (_, k) => `<span class="${k < i ? 'hecho' : k === i ? 'ahora' : ''}">${k < i ? (rs[k].ok ? '⭐' : '☁️') : k === RETOS - 1 ? '🏁' : '🏝️'}</span>`).join('')}</div>
        <p class="suave chico centro">Reto ${i + 1} de ${RETOS}</p><h2>${esc(q.p)}</h2>${q.op.map((o, k) => `<button class="opcion" data-k="${k}">${esc(o)}</button>`).join('')}
        <button class="boton" id="nose" style="margin-top:12px">No lo sé</button>`, { sinBarra: true });
      Coti.subida(i);
      const contestar = ok => { Coti.sonar(ok ? 'bien' : 'mal'); rs.push({ q: q.k, nivel: q.nivel, ok }); guardarB(b); setTimeout(pintar, 350); };
      en('[data-k]', x => { document.querySelectorAll('[data-k]').forEach(y => { y.disabled = true; }); contestar(+x.dataset.k === q.r); });
      en('#nose', () => contestar(false));
    }
    function resultado() {
      const is = islaDe(b.nivel);
      vista('¡Lo lograste!', `${puntos(4, 5)}<div class="centro">${is.id ? `<img src="img/islas/${is.id}.webp" class="isla-img" alt="">` : `<div class="grande">${is.e}</div>`}<h2>¡Empiezas en ${esc(is.t)}!</h2><p>Nivel <b>${esc(b.nivel)}</b>${b.retos && b.retos.length ? ` · ${b.retos.filter(r => r.ok).length} de ${b.retos.length} retos` : ''} · ${b.monedas} 🪙</p></div>
        ${coti('Último paso: guarda tu progreso con un PIN secreto para que nadie más lo use.', 'celebra')}<button class="boton primario" id="sig">Guardar mi progreso</button>`, { sinBarra: true });
      Coti.celebrar(); en('#sig', () => ir2('pin'));
    }
    function pin() {
      b.avatar = b.avatar || AVATARES[0];
      vista('Tu PIN', `${puntos(4, 5)}${coti(`${esc(b.nombre)}, elige tu avatar y un PIN de 4 a 6 números.`)}
        <form id="f"><div class="chips" id="av">${AVATARES.map(a => `<button type="button" class="chip ${a === b.avatar ? 'si' : ''}" data-a="${a}" style="font-size:1.3rem">${a}</button>`).join('')}</div>
        <label for="p1">PIN de 4 a 6 números</label><input id="p1" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off">
        <label for="p2">Repite el PIN</label><input id="p2" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off">
        <p id="msg" class="chico" role="alert" style="color:var(--mal)"></p><button class="boton primario">Crear cuenta</button></form>
        <p class="suave chico">El PIN no se puede recuperar: no hay servidor. Tu progreso se queda solo en este teléfono.</p>`, { sinBarra: true });
      en('#av [data-a]', x => { b.avatar = x.dataset.a; guardarB(b); document.querySelectorAll('#av .chip').forEach(c => c.classList.toggle('si', c === x)); });
      en('#f', async (f, e) => {
        e.preventDefault();
        const p1 = $('#p1').value, p2 = $('#p2').value, msg = $('#msg');
        if (!/^\d{4,6}$/.test(p1)) return (msg.textContent = 'El PIN debe tener de 4 a 6 números.');
        if (p1 !== p2) return (msg.textContent = 'Los dos PIN no coinciden.');
        f.querySelector('button.primario').disabled = true;
        if (await crearCuenta({ nombre: b.nombre, modo: b.modo, meta: b.meta || 10, nivel: b.nivel || 'A1', avatar: b.avatar, monedas: b.monedas }, p1)) borrarB();
        else f.querySelector('button.primario').disabled = false;
      }, 'submit');
    }
    pintar();
  };

  return { borrador, borrarB };
};
