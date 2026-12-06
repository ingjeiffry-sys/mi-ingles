// Mi Inglés: pantallas y flujo. Todo local: el perfil vive en IndexedDB (db.js) y el contenido en contenido.js.
(function () {
  'use strict';
  const APP_VERSION = '3.7.0';
  const L = window.Logica, K = window.CONTENIDO || { palabras: [], textos: [], lecciones: [], prueba: [], pares: [], irregulares: [] };
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sinTildes = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ahora = () => Date.now();
  const hoy = () => L.fecha(ahora());

  // ---------- Diccionario ----------
  const DIC = {};
  K.palabras.forEach(p => { const k = p.en.toLowerCase(); if (!DIC[k]) DIC[k] = p; });
  K.textos.forEach(t => Object.entries(t.glosario || {}).forEach(([k, v]) => { k = k.toLowerCase(); if (!DIC[k]) DIC[k] = { en: k, es: v, glosario: true }; }));
  const IRR = {};
  K.irregulares.forEach(v => [v.pasado, v.participio].forEach(f => String(f || '').split('/').forEach(x => { x = x.trim().toLowerCase(); if (x && x !== v.base && !IRR[x]) IRR[x] = v.base; })));
  const VOCAB = K.palabras; // solo las de los mazos (sin las del glosario)
  const INTERESES = ['tecnología', 'viajes', 'trabajo', 'educación', 'salud', 'cultura'];
  const AVATARES = ['🙂', '😎', '🦊', '🐼', '🦉', '🐬', '🌟', '🚀'];

  // ---------- Estado ----------
  let P = null, PIN = null, pila = [], tGuardar = null, ultimaAccion = ahora();
  function guardar(ya) { clearTimeout(tGuardar); if (!P) return; if (ya) return DB.guardar(P); tGuardar = setTimeout(() => DB.guardar(P), 400); }
  const info = en => (P && P.propias[en]) ? Object.assign({ en, propia: true }, P.propias[en]) : DIC[en];
  const vencidas = () => Object.entries(P.tarjetas).filter(([en, t]) => t.vence <= ahora() && info(en)).sort((a, b) => a[1].vence - b[1].vence).map(x => x[0]);
  const dominadas = () => Object.values(P.tarjetas).filter(L.dominada).length;
  const segHoy = () => P.dias[hoy()] || 0;
  const registrar = (h, ok) => { P.hist.push({ f: hoy(), h, ok: ok ? 1 : 0 }); if (P.hist.length > 4000) P.hist.splice(0, P.hist.length - 4000); };

  function perfilNuevo(nombre, avatar, h, meta, intereses) {
    return { id: 'p' + ahora().toString(36) + Math.random().toString(36).slice(2, 6), version: 1, nombre, avatar, sal: h.sal, hash: h.hash, creado: ahora(),
      nivel: 'A1', meta, intereses, nuevasDia: L.palabrasPorMeta(meta), repasosMax: 100, modos: ['en-es', 'es-en', 'escuchar'],
      acento: 'en-US', vel: 1, autoVoz: true, tema: 'auto', letra: 1, aviso: '19:00', cifrar: true, ultimaCopia: 0,
      fallosPin: 0, bloqueo: 0, tarjetas: {}, propias: {}, hist: [], dias: {}, leidos: {}, gram: {}, rachaMax: 0, mejorReloj: 0, plan: null, metaAvisada: '' };
  }

  // ---------- Utilidades de pantalla ----------
  function aviso(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove('ver'), 2600); }
  function vista(titulo, html, op = {}) {
    $('#titulo').textContent = titulo;
    $('#barra').hidden = !!op.sinBarra;
    $('#btn-atras').style.visibility = pila.length > 1 ? 'visible' : 'hidden';
    $('#btn-ajustes').style.visibility = P && !op.sinAjustes ? 'visible' : 'hidden';
    $('#menu').hidden = !P || !!op.sinMenu;
    document.querySelectorAll('#menu button').forEach(b => b.classList.toggle('activo', b.dataset.ir === op.menu));
    app.innerHTML = html;
    app.scrollTop = 0; window.scrollTo(0, 0);
  }
  const en = (sel, fn, ev = 'click') => app.querySelectorAll(sel).forEach(el => el.addEventListener(ev, e => fn(el, e)));
  const voz = t => Nativo.hablar(t, { acento: P ? P.acento : 'en-US', vel: P ? P.vel : 1 });
  const botonVoz = (t, etq = 'Escuchar') => `<button class="icono" data-voz="${esc(t)}" aria-label="${esc(etq)}">🔊</button>`;
  const ILUS = new Set(window.ILUS || []); // ilustraciones de vocabulario (img/v/<palabra>.webp)
  const ilus = (en, clase = 'ilus') => ILUS.has(String(en).toLowerCase()) ? `<img class="${clase}" src="img/v/${encodeURIComponent(String(en).toLowerCase())}.webp" alt="" width="160" height="160">` : '';
  function enlazarVoz(raiz = app) { raiz.querySelectorAll('[data-voz]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); voz(b.dataset.voz); })); }

  function dialogo(titulo, html, botones) { // botones: [{id, t, clase}] -> {id, valores}
    return new Promise(ok => {
      const fondo = document.createElement('div');
      fondo.style.cssText = 'position:fixed;inset:0;z-index:20;background:rgba(0,0,0,.45);display:grid;place-items:center;padding:16px';
      fondo.innerHTML = `<div class="caja" role="dialog" aria-modal="true" style="width:100%;max-width:420px;margin:0"><h3 style="margin-top:0">${esc(titulo)}</h3>${html}
        <div class="fila">${botones.map(b => `<button class="boton ${b.clase || ''}" data-b="${b.id}">${esc(b.t)}</button>`).join('')}</div></div>`;
      document.body.appendChild(fondo);
      const prim = fondo.querySelector('input,select,textarea') || fondo.querySelector('[data-b]'); if (prim) prim.focus();
      const cerrar = id => { const v = {}; fondo.querySelectorAll('[name]').forEach(i => { v[i.name] = i.type === 'checkbox' ? i.checked : i.value; }); fondo.remove(); ok({ id, valores: v }); };
      fondo.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', () => cerrar(b.dataset.b)));
      fondo.querySelector('form') && fondo.querySelector('form').addEventListener('submit', e => { e.preventDefault(); cerrar(botones[botones.length - 1].id); });
    });
  }
  const confirmar = async (t, msg, si = 'Sí') => (await dialogo(t, `<p>${esc(msg)}</p>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: si, clase: 'primario' }])).id === 'si';
  async function pedirPin(t, msg = 'Escribe tu PIN para continuar.') {
    const r = await dialogo(t, `<form><p>${esc(msg)}</p><input name="pin" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="PIN"></form>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Aceptar', clase: 'primario' }]);
    return r.id === 'si' ? r.valores.pin : null;
  }
  async function verificarPin(t) {
    const pin = await pedirPin(t); if (pin == null) return null;
    if (await Cripto.pinCorrecto(pin, P)) return pin;
    aviso('PIN incorrecto'); return null;
  }

  // ---------- Navegación ----------
  const PANT = {};
  function ir(nombre, arg, raiz) { Nativo.callar(); cerrarGlobo(); if (raiz) pila = []; pila.push([nombre, arg]); pintar(); }
  function reemplazar(nombre, arg) { Nativo.callar(); cerrarGlobo(); pila.pop(); pila.push([nombre, arg]); pintar(); }
  function atras() { Nativo.callar(); cerrarGlobo(); if (pila.length > 1) { pila.pop(); pintar(); return true; } return false; }
  function pintar() { const [n, a] = pila[pila.length - 1]; try { PANT[n](a); } catch (e) { console.error(e); vista('Error', `<p>Algo salió mal: ${esc(e.message)}</p><button class="boton" id="vi">Ir al inicio</button>`); en('#vi', () => ir('inicio', null, true)); } }
  $('#btn-atras').addEventListener('click', atras);
  $('#btn-ajustes').addEventListener('click', () => ir('ajustes'));
  document.querySelectorAll('#menu button').forEach(b => b.addEventListener('click', () => ir(b.dataset.ir, null, true)));
  if (window.Capacitor && window.Capacitor.Plugins.App) window.Capacitor.Plugins.App.addListener('backButton', () => { if (document.querySelector('[role=dialog]')) return; if (!atras()) window.Capacitor.Plugins.App.exitApp(); });

  function aplicarApariencia() {
    const r = document.documentElement;
    if (P && P.tema !== 'auto') r.dataset.tema = P.tema; else delete r.dataset.tema;
    r.style.setProperty('--letra', P ? P.letra : 1);
    Coti.activo = !P || P.sonidos !== false;
    if (P && P.modo === 'nino') r.dataset.modo = 'nino'; else delete r.dataset.modo;
  }

  // ---------- Entrada, PIN y creación ----------
  PANT.entrada = async () => {
    P = null; PIN = null; aplicarApariencia();
    const perfiles = await DB.listar();
    const bor = BIENV ? BIENV.borrador() : null; // bienvenida a medias (cerró la app antes de crear la cuenta)
    if (!perfiles.length) {
      vista('Ciguapp', `<div class="centro"><img src="${Coti.pose('saluda')}" class="coti-grande" alt="Cotí, la cotorra de Ciguapp"><h2>${bor && bor.nombre ? `¡Hola de nuevo, ${esc(bor.nombre)}!` : '¡Hola! Soy Cotí'}</h2><p class="lema">Inglés que se juega, se canta y se habla</p>
        <p class="suave">${bor ? 'Seguimos donde quedamos.' : 'Practica inglés 10 a 20 minutos al día. Todo se queda en tu teléfono: no necesitas internet ni correo.'}</p></div>
        ${bor ? '<button class="boton primario" id="seguir">Seguir</button><button class="boton" id="nuevo">Empezar de nuevo</button>' : '<button class="boton primario" id="empezar">¡Empezar!</button>'}
        <button class="boton" id="restaurar">Restaurar un respaldo</button><button class="boton enlace" id="crear">Crear cuenta sin tutorial</button>`, { sinBarra: true });
    } else {
      vista('Ciguapp', `<div class="centro"><img src="${Coti.pose('saluda')}" class="coti-mediano" alt=""></div><h2>¿Quién va a practicar?</h2>${perfiles.map(p => `<button class="lista-item" data-id="${esc(p.id)}"><span style="font-size:1.6rem">${esc(p.avatar)}</span><b style="flex:1">${esc(p.nombre)}</b><span class="etiqueta">${esc(p.nivel)}</span></button>`).join('')}
        <div style="height:16px"></div>${perfiles.length < 5 ? (bor && bor.nombre ? `<button class="boton primario" id="seguir">Seguir la bienvenida de ${esc(bor.nombre)}</button>` : '') + '<button class="boton" id="nuevo">Soy nuevo: crear otro perfil</button><button class="boton enlace" id="crear">Crear perfil sin tutorial</button>' : '<p class="suave chico">Ya tienes 5 perfiles, el máximo.</p>'}
        <button class="boton" id="restaurar">Restaurar un respaldo</button>`, { sinBarra: true });
      en('[data-id]', b => ir('pin', perfiles.find(p => p.id === b.dataset.id)));
    }
    en('#crear', () => ir('crear'));
    en('#empezar', () => ir('bienvenida', { nuevo: true }));
    en('#seguir', () => ir('bienvenida'));
    en('#nuevo', () => ir('bienvenida', { nuevo: true }));
    en('#restaurar', () => importar());
  };

  PANT.pin = perfil => {
    vista(perfil.nombre, `<div class="centro"><div class="grande">${esc(perfil.avatar)}</div><h2>Hola, ${esc(perfil.nombre)}</h2></div>
      <form id="f"><label for="pin">PIN</label><input id="pin" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" autofocus>
      <p id="msg" class="suave chico" role="alert"></p><button class="boton primario">Entrar</button></form>
      <button class="boton" id="olvido">Olvidé mi PIN</button>`, { sinAjustes: true });
    const msg = $('#msg');
    const bloqueado = () => perfil.bloqueo > ahora() ? Math.ceil((perfil.bloqueo - ahora()) / 1000) : 0;
    if (bloqueado()) msg.textContent = `Demasiados intentos. Espera ${bloqueado()} segundos.`;
    en('#f', async (f, e) => {
      e.preventDefault();
      if (bloqueado()) { msg.textContent = `Demasiados intentos. Espera ${bloqueado()} segundos.`; return; }
      const pin = $('#pin').value;
      if (await Cripto.pinCorrecto(pin, perfil)) { perfil.fallosPin = 0; P = perfil; PIN = pin; await guardar(true); abrirSesion(); return; }
      perfil.fallosPin = (perfil.fallosPin || 0) + 1;
      if (perfil.fallosPin >= 5) { perfil.fallosPin = 0; perfil.bloqueo = ahora() + 60000; msg.textContent = 'Demasiados intentos. Espera 60 segundos.'; }
      else msg.textContent = `PIN incorrecto. Te quedan ${5 - perfil.fallosPin} intentos.`;
      $('#pin').value = ''; await DB.guardar(perfil);
    }, 'submit');
    en('#olvido', async () => { const tu = FAM && await FAM.tutorDe(perfil); if (tu) return dialogo('PIN olvidado', `<p>Pide a <b>${esc(tu.nombre)}</b> que te ponga un PIN nuevo en Ajustes → Familia.</p>`, [{ id: 'c', t: 'Entendido', clase: 'primario' }]); return dialogo('PIN olvidado', '<p>El PIN no se puede recuperar porque no hay servidor. Puedes restaurar un respaldo (con el PIN que tenía) o borrar este perfil desde la pantalla de inicio de sesión de otro perfil.</p>', [{ id: 'r', t: 'Restaurar respaldo', clase: 'primario' }, { id: 'c', t: 'Cerrar' }]).then(r => { if (r.id === 'r') importar(); }); });
  };

  // Crea el perfil desde la bienvenida (el nivel ya viene de la aventura). Devuelve false si no se pudo.
  async function crearCuenta(d, pin) {
    if ((await DB.listar()).length >= 5) { aviso('Ya hay 5 perfiles en este teléfono.'); return false; }
    P = perfilNuevo(d.nombre, d.avatar, await Cripto.hashPin(pin), d.meta, []);
    Object.assign(P, { modo: d.modo, nivel: d.nivel, monedas: d.monedas || 0 });
    PIN = pin; await guardar(true); aviso(`¡Bienvenido, ${d.nombre}!`); abrirSesion(); return true;
  }

  PANT.crear = () => {
    const sel = { avatar: AVATARES[0], meta: 10, intereses: [], modo: 'adulto' };
    vista('Crear cuenta', `<form id="f">
      <label for="nom">Tu nombre</label><input id="nom" maxlength="30" required autocomplete="off">
      <label>¿Quién va a practicar?</label><div class="chips" id="mo"><button type="button" class="chip si" data-mo="adulto">🧑 Joven o adulto (13+)</button><button type="button" class="chip" data-mo="nino">🧒 Niño o niña</button></div>
      <label>Avatar</label><div class="chips" id="av">${AVATARES.map((a, i) => `<button type="button" class="chip ${i ? '' : 'si'}" data-a="${a}" style="font-size:1.3rem">${a}</button>`).join('')}</div>
      <label for="p1">PIN de 4 a 6 números</label><input id="p1" type="password" inputmode="numeric" class="pin" maxlength="6" pattern="[0-9]{4,6}" required autocomplete="off">
      <label for="p2">Repite el PIN</label><input id="p2" type="password" inputmode="numeric" class="pin" maxlength="6" required autocomplete="off">
      <label>Meta diaria</label><div class="chips" id="me">${[5, 10, 15, 20].map(m => `<button type="button" class="chip ${m === 10 ? 'si' : ''}" data-m="${m}">${m} min</button>`).join('')}</div>
      <label>Temas que te interesan</label><div class="chips" id="in">${INTERESES.map(t => `<button type="button" class="chip" data-i="${t}">${t}</button>`).join('')}</div>
      <p id="msg" class="chico" role="alert" style="color:var(--mal)"></p>
      <button class="boton primario">Crear cuenta</button></form>
      <p class="suave chico">Tu cuenta y tu progreso se guardan solo en este teléfono. Haz respaldos desde Ajustes.</p>`, { sinAjustes: true });
    en('#mo [data-mo]', b => { sel.modo = b.dataset.mo; app.querySelectorAll('#mo .chip').forEach(c => c.classList.toggle('si', c === b)); });
    en('#av [data-a]', b => { sel.avatar = b.dataset.a; app.querySelectorAll('#av .chip').forEach(c => c.classList.toggle('si', c === b)); });
    en('#me [data-m]', b => { sel.meta = +b.dataset.m; app.querySelectorAll('#me .chip').forEach(c => c.classList.toggle('si', c === b)); });
    en('#in [data-i]', b => { b.classList.toggle('si'); sel.intereses = [...app.querySelectorAll('#in .si')].map(c => c.dataset.i); });
    en('#f', async (f, e) => {
      e.preventDefault();
      const nom = $('#nom').value.trim(), p1 = $('#p1').value, p2 = $('#p2').value, msg = $('#msg');
      if (!nom) return (msg.textContent = 'Escribe tu nombre.');
      if (!/^\d{4,6}$/.test(p1)) return (msg.textContent = 'El PIN debe tener de 4 a 6 números.');
      if (p1 !== p2) return (msg.textContent = 'Los dos PIN no coinciden.');
      if ((await DB.listar()).length >= 5) return (msg.textContent = 'Ya hay 5 perfiles en este teléfono.');
      P = perfilNuevo(nom, sel.avatar, await Cripto.hashPin(p1), sel.meta, sel.intereses); P.modo = sel.modo; P.inicioPend = true; // falta elegir nivel: si cierra la app, al volver sigue aquí
      PIN = p1; await guardar(true);
      ir('nivel', null, true);
    }, 'submit');
  };

  PANT.nivel = () => {
    vista('Tu nivel', `<h2>¿Cuánto inglés sabes?</h2><p>Haz la prueba de 20 preguntas y la app te sugiere un nivel, o elígelo tú.</p>
      <button class="boton primario" id="prueba">Hacer la prueba de nivel</button>
      <h3>O elige tu nivel</h3>${[['A1', 'Principiante: casi no sé inglés'], ['A2', 'Básico: frases sencillas'], ['B1', 'Intermedio: me defiendo en temas conocidos'], ['B2', 'Intermedio alto: leo noticias y artículos'], ['C1', 'Avanzado: casi todo, con matices']].map(([n, t]) => `<button class="lista-item" data-n="${n}"><b>${n}</b><span class="suave" style="flex:1;padding-left:10px">${t}</span></button>`).join('')}`, { sinMenu: true });
    en('#prueba', () => ir('prueba'));
    en('[data-n]', b => { P.nivel = b.dataset.n; delete P.inicioPend; delete P.pruebaAv; guardar(true); abrirSesion(); });
  };

  PANT.prueba = arg => {
    const examen = arg && arg.examen, av = !examen && P.pruebaAv; // avance guardado de la prueba inicial
    const preguntas = K.prueba.slice(), resp = av ? av.resp.slice() : []; let i = av ? av.i : 0;
    if (!preguntas.length) { aviso('La prueba no está disponible'); return abrirSesion(); }
    const paso = () => {
      if (i >= preguntas.length) {
        const n = L.nivelPrueba(resp), antes = P.nivel, sube = L.NIVELES.indexOf(n) > L.NIVELES.indexOf(antes);
        if (!examen || sube) P.nivel = n;
        if (!examen) { delete P.inicioPend; delete P.pruebaAv; }
        guardar(true);
        const html = `<h2>Tu nivel: ${esc(P.nivel)}</h2><div class="insignia">🏅 ${examen && sube ? `¡Subiste de ${esc(antes)} a ${esc(n)}!` : 'Nivel ' + esc(P.nivel)}</div><p class="premios"><span>⭐ <b data-contar="${resp.filter(r => r.ok).length}">0</b> de ${resp.length}</span></p>
          ${examen ? (sube ? '' : '<p>Sigue practicando en tu nivel y vuelve a intentarlo en unas semanas.</p>') : '<p class="suave">Puedes cambiarlo cuando quieras en Ajustes.</p>'}</div>
          <button class="boton primario" id="ok">¡Empezar!</button><div>`;
        if (BIENV) BIENV.revelar(P.nivel, html, { sinMenu: true }, () => en('#ok', () => abrirSesion()));
        else { vista('Resultado', `<div class="centro">${html}</div>`, { sinMenu: true }); en('#ok', () => abrirSesion()); }
        return;
      }
      const q = preguntas[i];
      if (!examen) { P.pruebaAv = { i, resp: resp.slice() }; guardar(true); } // al instante: puede recargar en cualquier momento
      const barra = `<div class="barra-prog mar-barra"><div style="width:${i / preguntas.length * 100}%"></div></div>`, ult = resp[i - 1];
      const frase = !BIENV ? '' : i === 0 ? BIENV.coti('¡Vamos a descubrir tu isla! Si no sabes, toca «No lo sé».', 'piensa') : i === preguntas.length - 1 ? BIENV.coti('¡Última pregunta! 🏁', 'vuela') : i % 5 === 0 ? BIENV.coti(ult.ok ? BIENV.azar(BIENV.BIEN) : BIENV.azar(BIENV.ANIMO), ult.ok ? 'celebra' : 'animo') : '';
      vista('Prueba de nivel', `${BIENV ? BIENV.mar(q.nivel, i ? preguntas[i - 1].nivel : q.nivel, barra) : barra}${frase}<p class="suave chico">Pregunta ${i + 1} de ${preguntas.length}</p>
        <h2>${esc(q.p)}</h2>${q.op.map((o, k) => `<button class="opcion" data-k="${k}">${esc(o)}</button>`).join('')}
        <button class="boton" id="nose" style="margin-top:12px">No lo sé</button>`, { sinMenu: true });
      const m = document.querySelector('.mar'); if (m) requestAnimationFrame(() => requestAnimationFrame(() => m.style.setProperty('--k', m.dataset.k)));
      if (i && i % 5 === 0) Coti.sonar('paso');
      const buena = document.querySelector(`[data-k="${q.r}"]`), sigue = () => { i++; paso(); };
      const contestar = (ok, b) => { resp.push({ nivel: q.nivel, ok }); if (BIENV) BIENV.festejar(b, ok, buena, '⭐', sigue); else sigue(); };
      en('[data-k]', b => contestar(+b.dataset.k === q.r, b));
      en('#nose', () => contestar(false, null));
    };
    paso();
  };

  async function abrirSesion() {
    aplicarApariencia();
    if (P.inicioPend) { // no terminó de elegir nivel (cerró la app o recargó): retoma la prueba o la elección
      if (P.pruebaAv) aviso(`Seguimos tu prueba en la pregunta ${P.pruebaAv.i + 1}`);
      return ir(P.pruebaAv ? 'prueba' : 'nivel', null, true);
    }
    ir('inicio', null, true);
    reprogramarAvisos();
    copiaAutomatica();
  }

  // ---------- Plan diario ----------
  function nuevasPalabras(n) {
    const intereses = (P.intereses || []).map(sinTildes);
    const gusta = p => intereses.some(i => sinTildes(p.tema || '').includes(i.slice(0, 5)));
    for (let k = L.NIVELES.indexOf(P.nivel); k < L.NIVELES.length; k++) {
      const libres = VOCAB.filter(p => p.nivel === L.NIVELES[k] && !P.tarjetas[p.en.toLowerCase()]);
      if (libres.length) return libres.filter(gusta).concat(libres.filter(p => !gusta(p))).slice(0, n).map(p => p.en.toLowerCase());
    }
    return [];
  }
  const textosNivel = () => K.textos.filter(t => t.nivel === P.nivel);
  const siguienteTexto = () => { const t = textosNivel().find(x => !P.leidos[x.id]) || K.textos.find(x => !P.leidos[x.id] && L.NIVELES.indexOf(x.nivel) >= L.NIVELES.indexOf(P.nivel)); return t ? t.id : null; };
  const leccionHecha = id => P.gram[id] && P.gram[id].ok >= 4;
  const siguienteLeccion = () => { const l = K.lecciones.find(x => x.nivel === P.nivel && !leccionHecha(x.id)) || K.lecciones.find(x => !leccionHecha(x.id) && L.NIVELES.indexOf(x.nivel) >= L.NIVELES.indexOf(P.nivel)); return l ? l.id : null; };
  function planHoy() {
    if (P.plan && P.plan.fecha === hoy()) return P.plan;
    const pasos = [];
    const venc = vencidas().slice(0, P.repasosMax); if (venc.length) pasos.push({ id: 'repaso', t: `Repasar ${venc.length} palabras`, cola: venc });
    const nuevas = nuevasPalabras(P.nuevasDia); if (nuevas.length) pasos.push({ id: 'nuevas', t: `Aprender ${nuevas.length} palabras nuevas`, cola: nuevas });
    const tx = siguienteTexto(); if (tx) pasos.push({ id: 'lectura', t: 'Lectura corta', texto: tx });
    pasos.push({ id: 'ejercicio', t: 'Ejercicio de 10 preguntas' });
    const cam = caminoDeHoy(); if (cam) pasos.push(cam);
    const lc = siguienteLeccion(), ultima = Math.max(0, ...Object.values(P.gram).map(g => g.fecha || 0));
    if (lc && ahora() - ultima > 1.5 * L.DIA) pasos.push({ id: 'gramatica', t: 'Una regla de gramática', leccion: lc });
    P.plan = { fecha: hoy(), pasos, hechos: {} }; guardar();
    return P.plan;
  }
  function correrPaso(id) {
    const plan = planHoy(), s = plan.pasos.find(x => x.id === id);
    const fin = { plan: id };
    if (id === 'repaso') ir('tarjetas', Object.assign({ cola: s.cola.filter(en => P.tarjetas[en]), titulo: 'Repaso' }, fin));
    if (id === 'nuevas') ir('tarjetas', Object.assign({ cola: s.cola, titulo: 'Palabras nuevas', nuevas: true }, fin));
    if (id === 'lectura') ir('leer', Object.assign({ id: s.texto }, fin));
    if (id === 'ejercicio') ir('ejercicios', Object.assign({ modo: 'mixta', n: 10 }, fin));
    if (id === 'gramatica') ir('leccion', Object.assign({ id: s.leccion }, fin));
    if (id === 'camino') irCamino(s.camino, id, s.ref);
  }
  function pasoHecho(id) {
    if (!id) return false;
    const plan = planHoy(); plan.hechos[id] = true; guardar();
    const sig = plan.pasos.find(s => !plan.hechos[s.id]);
    if (sig) { Coti.sonar('paso'); aviso('¡Paso completado!'); correrPaso(sig.id); }
    else { P.monedas = (P.monedas || 0) + 20; guardar(); aviso('¡Terminaste el plan de hoy! +20 🪙'); ir('inicio', null, true); Coti.celebrar(); }
    return true;
  }

  PANT.inicio = () => {
    const plan = planHoy(), r = L.racha(P.dias, P.meta, hoy()), pct = Math.min(100, Math.round(segHoy() / (P.meta * 60) * 100));
    const sig = plan.pasos.find(s => !plan.hechos[s.id]), venc = vencidas().length;
    const pideRespaldo = !Nativo.esApk() && ahora() - (P.ultimaCopia || P.creado) > 7 * L.DIA; // en la web no hay copia automática: se recuerda
    vista('Ciguapp', `${pideRespaldo ? '<div class="caja fila" style="border-color:var(--acento)"><span class="chico">💾 Haz tu respaldo semanal para no perder tu progreso.</span><button class="boton primario" id="resp" style="margin:0;flex:0 0 110px">Respaldar</button></div>' : ''}
      ${instalable() ? '<button class="boton" id="instalar">📲 Instalar Ciguapp en este equipo</button>' : ''}
      ${P.modo === 'nino' ? `<div class="saludo-coti"><img src="${Coti.pose(sig ? 'saluda' : 'celebra')}" class="coti-mediano" alt="Cotí"><div class="globo-coti">${sig ? `¡Vamos, ${esc(P.nombre)}! Hoy toca: ${esc(sig.t)}` : `¡Lo lograste, ${esc(P.nombre)}! 🎉`}</div></div>` : ''}
      <div class="caja fila"><div class="anillo" style="--p:${pct}" aria-label="${pct} por ciento de la meta de hoy"><div>${pct}%</div></div>
      <div><p style="margin:0" class="suave chico">Hola, ${esc(P.nombre)} ${esc(P.avatar)}</p><div class="dato">🔥 ${r} ${r === 1 ? 'día' : 'días'}</div>
      <p class="suave chico" style="margin:0">${Math.floor(segHoy() / 60)} de ${P.meta} min hoy · Nivel ${esc(P.nivel)} · ⭐ ${xp()} XP · 🪙 ${P.monedas || 0}</p></div></div>
      ${JUEGOS ? `<button class="acceso islas-boton" data-islas><span class="emoji" aria-hidden="true">🏝️</span><b>Islas de juegos</b><span>${JUEGOS.diaria().cofre ? 'Cofre de hoy abierto ✓' : `Partida del día: ${JUEGOS.diaria().hechos.length} de 3 · 🎁 cofre`}</span></button>` : ''}
      <div class="caja"><h3 style="margin-top:0">Plan de hoy</h3><ul class="pasos">${plan.pasos.map(s => `<li class="${plan.hechos[s.id] ? 'hecho' : ''}"><span>${esc(s.t)}</span><span>${plan.hechos[s.id] ? '✓' : ''}</span></li>`).join('')}</ul>
      <div style="height:12px"></div>${sig ? `<button class="boton primario" id="seguir">${Object.keys(plan.hechos).length ? 'Continuar' : 'Empezar'}: ${esc(sig.t)}</button>` : '<p class="centro">✅ ¡Plan de hoy completo! Practica lo que quieras.</p>'}</div>
      <h3 class="seccion">Caminos para aprender</h3>
      <div class="rejilla caminos">
        <button class="acceso camino" data-ir="repaso"><span class="emoji" aria-hidden="true">🔁</span><b>Repasar</b><span>${venc} pendientes</span></button>
        ${CAMINOS.slice(0, 5).map(tarjetaCamino).join('')}
      </div>`, { menu: 'inicio' });
    en('#seguir', () => correrPaso(sig.id));
    en('[data-c]', b => irCamino(b.dataset.c));
    en('[data-islas]', () => ir('islas'));
    en('#resp', () => exportar());
    en('#instalar', () => instalar());
    en('[data-ir]', b => {
      if (b.dataset.ir === 'repaso') { const v = vencidas(); return v.length ? ir('tarjetas', { cola: v.slice(0, P.repasosMax), titulo: 'Repaso' }) : aviso('No tienes repasos pendientes ahora.'); }
      ir(b.dataset.ir);
    });
  };

  // ---------- Tarjetas ----------
  const textoIntervalo = (t, q) => { const n = L.repasar(t, q, ahora()); const d = (n.vence - ahora()) / L.DIA; return d < 1 ? '10 min' : d < 30 ? Math.round(d) + ' d' : Math.round(d / 30) + ' m'; };
  PANT.tarjetas = arg => {
    const cola = arg.cola.slice(); let hechas = 0, ok = 0;
    const total = cola.length;
    if (!total) { aviso('No hay tarjetas para estudiar.'); return atras(); }
    const paso = () => {
      if (!cola.length) {
        guardar();
        vista(arg.titulo, `<div class="centro"><div class="grande">🎉</div><h2>¡Listo!</h2><p>${ok} palabras repasadas${hechas > ok ? ` (${hechas - ok} repeticiones por «Otra vez»)` : ''}.</p></div>
          <button class="boton primario" id="fin">Continuar</button>`, { menu: 'vocabulario' });
        en('#fin', () => { if (!pasoHecho(arg.plan)) atras(); }); return;
      }
      const clave = cola[0], d = info(clave);
      if (!d) { cola.shift(); return paso(); }
      const t = P.tarjetas[clave] || L.nuevaTarjeta(clave, ahora());
      const modos = (P.modos && P.modos.length ? P.modos : ['en-es']).filter(m => m !== 'escuchar' || Nativo.hayVoz());
      const modo = arg.nuevas && !P.tarjetas[clave] ? 'en-es' : modos[Math.floor(Math.random() * modos.length)];
      const frente = modo === 'es-en' ? `${ilus(d.en)}<p class="suave chico">¿Cómo se dice en inglés?</p><div class="palabra">${esc(d.es)}</div>`
        : modo === 'escuchar' ? `<p class="suave chico">Escucha y recuerda la palabra</p><button class="icono" style="font-size:3rem;width:96px;height:96px" data-voz="${esc(d.en)}" aria-label="Escuchar">🔊</button>`
          : `<p class="suave chico">${arg.nuevas && !P.tarjetas[clave] ? 'Palabra nueva' : '¿Qué significa?'}</p><div class="palabra">${esc(d.en)}</div>${d.ipa ? `<div class="ipa">${esc(d.ipa)}</div>` : ''}`;
      vista(arg.titulo, `<div class="barra-prog"><div style="width:${(total - cola.length) / total * 100}%"></div></div>
        <div class="caja flash" id="fr">${frente}</div><button class="boton primario" id="ver">Mostrar respuesta</button>`, { menu: 'vocabulario' });
      enlazarVoz();
      if (modo !== 'es-en' && P.autoVoz) voz(d.en);
      en('#ver', () => {
        $('#fr').innerHTML = `${ilus(d.en)}<div class="palabra">${esc(d.en)} ${botonVoz(d.en)}</div>${d.ipa ? `<div class="ipa">${esc(d.ipa)}</div>` : ''}
          <div style="font-size:1.3rem;font-weight:600;margin-top:6px">${esc(d.es)}</div>${d.pos ? `<div class="suave chico">${esc(d.pos)}</div>` : ''}
          ${d.ej ? `<div class="ejemplo">${esc(d.ej)} ${botonVoz(d.ej, 'Escuchar ejemplo')}</div><div class="suave chico">${esc(d.ej_es || '')}</div>` : ''}
          ${d.fam ? `<div class="suave chico" style="margin-top:8px">Familia: ${esc(d.fam)}</div>` : ''}`;
        enlazarVoz();
        if (modo === 'es-en' && P.autoVoz) voz(d.en);
        $('#ver').outerHTML = `<div class="botones4">${[[1, 'Otra vez'], [3, 'Difícil'], [4, 'Bien'], [5, 'Fácil']].map(([q, n]) => `<button data-q="${q}">${n}<small>${textoIntervalo(t, q)}</small></button>`).join('')}</div>`;
        en('[data-q]', b => {
          const q = +b.dataset.q;
          P.tarjetas[clave] = L.repasar(t, q, ahora());
          registrar('vocabulario', q >= 3);
          cola.shift(); hechas++;
          if (q < 3) cola.push(clave); else ok++;
          guardar(); paso();
        });
      });
    };
    paso();
  };

  // ---------- Vocabulario ----------
  PANT.vocabulario = () => {
    const ts = Object.entries(P.tarjetas), dif = ts.filter(([, t]) => L.dificil(t)).map(x => x[0]);
    const temas = [...new Set(VOCAB.map(p => p.tema).filter(Boolean))];
    vista('Palabras', `<div class="rejilla" style="margin-bottom:12px">
        <div class="caja centro" style="margin:0"><div class="dato">${ts.length - dominadas()}</div><span class="suave chico">aprendiendo</span></div>
        <div class="caja centro" style="margin:0"><div class="dato">${dominadas()}</div><span class="suave chico">dominadas</span></div></div>
      <input id="buscar" type="search" placeholder="Buscar una palabra en inglés o español" aria-label="Buscar palabra"><div id="res"></div>
      <button class="boton primario" id="rep">Repasar pendientes (${vencidas().length})</button>
      <button class="boton" id="dif">Palabras difíciles (${dif.length})</button>
      <button class="boton" id="mio">Mi mazo (${Object.keys(P.propias).length})</button>
      <h3>Mazos por nivel</h3>${L.NIVELES.map(n => { const ws = VOCAB.filter(p => p.nivel === n), s = ws.filter(p => P.tarjetas[p.en.toLowerCase()]).length; return `<button class="lista-item" data-nivel="${n}"><b>${n}</b><span class="suave" style="flex:1;padding-left:10px">${s} de ${ws.length} estudiadas</span><span>›</span></button>`; }).join('')}
      <h3>Mazos por tema</h3><div class="chips">${temas.map(t => `<button class="chip" data-tema="${esc(t)}">${esc(t)}</button>`).join('')}</div>`, { menu: 'vocabulario' });
    en('#rep', () => { const v = vencidas(); v.length ? ir('tarjetas', { cola: v.slice(0, P.repasosMax), titulo: 'Repaso' }) : aviso('No tienes repasos pendientes ahora.'); });
    en('#dif', () => dif.length ? ir('tarjetas', { cola: dif, titulo: 'Palabras difíciles' }) : aviso('No tienes palabras difíciles. ¡Bien!'));
    en('#mio', () => ir('mazo', { propio: true }));
    en('[data-nivel]', b => ir('mazo', { nivel: b.dataset.nivel }));
    en('[data-tema]', b => ir('mazo', { tema: b.dataset.tema }));
    en('#buscar', inp => {
      const q = sinTildes(inp.value.trim());
      if (q.length < 2) { $('#res').innerHTML = ''; return; }
      const r = Object.values(DIC).concat(Object.entries(P.propias).map(([k, v]) => Object.assign({ en: k }, v))).filter(p => sinTildes(p.en).startsWith(q) || sinTildes(p.es).includes(q)).slice(0, 12);
      $('#res').innerHTML = r.map(p => `<button class="lista-item" data-p="${esc(p.en.toLowerCase())}"><b>${esc(p.en)}</b><span class="suave" style="flex:1;padding-left:10px">${esc(p.es)}</span></button>`).join('') || '<p class="suave chico">Sin resultados.</p>';
      $('#res').querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => ir('palabra', b.dataset.p)));
    }, 'input');
  };

  PANT.mazo = arg => {
    const lista = arg.propio ? Object.keys(P.propias) : VOCAB.filter(p => arg.nivel ? p.nivel === arg.nivel : p.tema === arg.tema).map(p => p.en.toLowerCase());
    const titulo = arg.propio ? 'Mi mazo' : arg.nivel ? 'Nivel ' + arg.nivel : arg.tema;
    const nuevas = lista.filter(k => !P.tarjetas[k]), est = lista.filter(k => P.tarjetas[k]);
    const estado = k => { const t = P.tarjetas[k]; return !t ? '' : L.dominada(t) ? '✓' : L.dificil(t) ? '⚠' : '•'; };
    vista(titulo, `${arg.propio ? '<button class="boton primario" id="agregar">Agregar una palabra</button>' : ''}
      ${nuevas.length ? `<button class="boton ${arg.propio ? '' : 'primario'}" id="nuevas">Aprender ${Math.min(10, nuevas.length)} nuevas</button>` : ''}
      ${est.length ? `<button class="boton" id="repasar">Repasar este mazo (${est.length})</button>` : ''}
      <p class="suave chico">• aprendiendo · ✓ dominada · ⚠ difícil</p>
      ${lista.map(k => { const d = info(k); return d ? `<button class="lista-item" data-p="${esc(k)}"><b>${esc(d.en)}</b><span class="suave" style="flex:1;padding-left:10px">${esc(d.es)}</span><span>${estado(k)}</span></button>` : ''; }).join('') || '<p class="suave">Todavía no hay palabras aquí. Agrégalas desde el lector o con el botón de arriba.</p>'}`, { menu: 'vocabulario' });
    en('#agregar', () => ir('agregar'));
    en('#nuevas', () => ir('tarjetas', { cola: nuevas.slice(0, 10), titulo, nuevas: true }));
    en('#repasar', () => ir('tarjetas', { cola: L.mezclar(est), titulo }));
    en('[data-p]', b => ir('palabra', b.dataset.p));
  };

  PANT.palabra = clave => {
    const d = info(clave);
    if (!d) return atras();
    const t = P.tarjetas[clave];
    const re = new RegExp('\\b' + escRe(clave) + '\\b', 'i');
    const enTextos = K.textos.filter(x => re.test(x.texto)).slice(0, 5);
    vista(d.en, `<div class="caja">${ilus(d.en, 'ilus centrada')}<div class="fila"><div><div class="dato">${esc(d.en)}</div>${d.ipa ? `<div class="suave">${esc(d.ipa)}</div>` : ''}</div>${botonVoz(d.en)}</div>
      <p style="font-size:1.2rem;margin-top:8px"><b>${esc(d.es)}</b> ${d.pos ? `<span class="suave chico">(${esc(d.pos)})</span>` : ''}</p>
      ${d.ej ? `<p><i>${esc(d.ej)}</i> ${botonVoz(d.ej, 'Escuchar ejemplo')}<br><span class="suave chico">${esc(d.ej_es || '')}</span></p>` : ''}
      ${d.fam ? `<p class="suave chico">Familia y sinónimos: ${esc(d.fam)}</p>` : ''}
      ${d.nivel ? `<span class="etiqueta">${esc(d.nivel)}</span> ` : ''}${d.tema ? `<span class="etiqueta">${esc(d.tema)}</span>` : ''}</div>
      ${t ? `<p class="suave chico">Próximo repaso: ${new Date(t.vence).toLocaleDateString('es-DO')} · ${t.vistas || 0} repasos · ${t.fallos || 0} fallos</p>` : ''}
      ${t ? '<button class="boton" id="quitar">Quitar de mis tarjetas</button>' : '<button class="boton primario" id="estudiar">Agregar a mis tarjetas</button>'}
      ${d.propia ? '<button class="boton peligro" id="borrar">Borrar de mi mazo</button>' : ''}
      ${enTextos.length ? `<h3>Aparece en</h3>${enTextos.map(x => `<button class="lista-item" data-t="${esc(x.id)}"><span>${esc(x.titulo)}</span><span class="etiqueta">${esc(x.nivel)}</span></button>`).join('')}` : ''}`, { menu: 'vocabulario' });
    enlazarVoz();
    en('#estudiar', () => { P.tarjetas[clave] = L.nuevaTarjeta(clave, ahora()); guardar(); aviso('Agregada a tus tarjetas'); pintar(); });
    en('#quitar', async () => { if (await confirmar('Quitar palabra', 'Se pierde su historial de repaso.')) { delete P.tarjetas[clave]; guardar(); pintar(); } });
    en('#borrar', async () => { if (await confirmar('Borrar palabra', `¿Borrar "${d.en}" de tu mazo?`, 'Borrar')) { delete P.propias[clave]; delete P.tarjetas[clave]; guardar(); atras(); } });
    en('[data-t]', b => ir('leer', { id: b.dataset.t }));
  };

  PANT.agregar = () => {
    vista('Agregar palabra', `<form id="f"><label for="en">En inglés</label><input id="en" required autocomplete="off" autocapitalize="none">
      <label for="es">En español</label><input id="es" required autocomplete="off"><label for="ej">Oración de ejemplo (opcional)</label><input id="ej" autocomplete="off">
      <button class="boton primario">Guardar</button></form>`, { menu: 'vocabulario' });
    en('#en', i => { const r = L.buscar(i.value, DIC, IRR); if (r && !$('#es').value) $('#es').placeholder = r.es; }, 'input');
    en('#f', (f, e) => {
      e.preventDefault();
      const k = $('#en').value.trim().toLowerCase(), es = $('#es').value.trim() || $('#es').placeholder;
      if (!k || !es) return;
      if (P.tarjetas[k]) { aviso('Esa palabra ya está en tus tarjetas'); return; }
      if (!DIC[k] || DIC[k].es !== es) P.propias[k] = { es, ej: $('#ej').value.trim() };
      P.tarjetas[k] = L.nuevaTarjeta(k, ahora()); guardar(); aviso('Palabra guardada'); atras();
    }, 'submit');
  };

  // ---------- Biblioteca y lector ----------
  PANT.biblioteca = arg => {
    const nivel = (arg && arg.nivel) || P.nivel;
    const lista = K.textos.filter(t => t.nivel === nivel);
    vista('Biblioteca', `<div class="chips">${L.NIVELES.map(n => `<button class="chip ${n === nivel ? 'si' : ''}" data-n="${n}">${n}</button>`).join('')}</div>
      ${lista.map(t => `<button class="lista-item" data-t="${esc(t.id)}"><span><b>${esc(t.titulo)}</b><br><span class="suave chico">${esc(t.titulo_es || '')} · ${esc(t.tipo || '')}</span></span><span>${P.leidos[t.id] ? '✓' : '›'}</span></button>`).join('') || '<p class="suave">No hay textos de este nivel todavía.</p>'}
      <div style="height:16px"></div><button class="boton" id="propio">Leer un texto mío</button>`, { menu: 'biblioteca' });
    en('[data-n]', b => reemplazar('biblioteca', { nivel: b.dataset.n }));
    en('[data-t]', b => ir('leer', { id: b.dataset.t }));
    en('#propio', async () => {
      const r = await dialogo('Tu texto', '<p class="suave chico">Pega un texto en inglés. Se traducen las palabras que estén en el diccionario de la app.</p><textarea name="t" rows="8" aria-label="Texto en inglés"></textarea>', [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Leer', clase: 'primario' }]);
      if (r.id === 'si' && r.valores.t.trim()) ir('leer', { propio: r.valores.t.trim().slice(0, 20000) });
    });
  };

  let globo = null;
  function cerrarGlobo() { if (globo) { globo.remove(); globo = null; } }
  function abrirGlobo(html) { cerrarGlobo(); globo = document.createElement('div'); globo.className = 'globo'; globo.innerHTML = html + '<button class="icono" style="position:absolute;top:4px;right:4px;font-size:1.1rem" aria-label="Cerrar" id="g-x">✕</button>'; document.body.appendChild(globo); globo.querySelector('#g-x').addEventListener('click', cerrarGlobo); enlazarVoz(globo); return globo; }
  // Globo de una palabra tocada (lector, series, llamadas): traducción, voz y agregar a tarjetas.
  function globoPalabra(palabra, oracion, glos = {}, alAgregar) {
    const r = L.buscar(palabra, DIC, IRR, glos), base = r ? r.base : palabra.toLowerCase(), d = DIC[base], ya = !!P.tarjetas[base];
    const g = abrirGlobo(`${ilus(base, 'ilus chica')}<div class="fila" style="margin-right:32px"><div><b style="font-size:1.25rem">${esc(palabra)}</b>${r && r.base !== palabra.toLowerCase() ? ` <span class="suave chico">(${esc(r.base)})</span>` : ''}
      ${d && d.ipa ? `<div class="suave chico">${esc(d.ipa)}</div>` : ''}</div>${botonVoz(palabra)}</div>
      <p style="font-size:1.1rem;margin:6px 0 10px">${r ? esc(r.es) : '<span class="suave">No está en el diccionario de la app.</span>'}</p>
      ${r ? `<button class="boton ${ya ? '' : 'primario'}" id="g-add" ${ya ? 'disabled' : ''} style="margin:0">${ya ? 'Ya está en tus tarjetas' : 'Agregar a mis tarjetas'}</button>` : ''}`);
    voz(palabra);
    const b = g.querySelector('#g-add');
    if (b) b.addEventListener('click', () => {
      if (!DIC[base] || DIC[base].glosario || glos[base]) P.propias[base] = { es: r.es, ej: oracion };
      P.tarjetas[base] = L.nuevaTarjeta(base, ahora()); guardar();
      b.textContent = 'Agregada ✓'; b.disabled = true; if (alAgregar) alAgregar(base);
    });
  }
  const marcar = (txt, clase) => txt.split(/([A-Za-z][A-Za-z'’-]*)/).map((s, i) => i % 2 ? `<span class="w ${clase(s)}" data-w="${esc(s)}">${esc(s)}</span>` : esc(s)).join('');

  PANT.leer = arg => {
    const tx = arg.id ? K.textos.find(t => t.id === arg.id) : { id: null, titulo: 'Mi texto', texto: arg.propio, glosario: {}, preguntas: [] };
    if (!tx) return atras();
    const glos = {}; Object.entries(tx.glosario || {}).forEach(([k, v]) => { glos[k.toLowerCase()] = v; });
    const agregadas = [];
    const buscarW = w => L.buscar(w, DIC, IRR, glos);
    const clase = w => {
      const r = buscarW(w); if (!r) return '';
      const t = P.tarjetas[r.base]; if (t) return L.dominada(t) ? '' : 'aprendiendo';
      const d = DIC[r.base];
      return glos[r.base] || (d && d.nivel && L.NIVELES.indexOf(d.nivel) >= L.NIVELES.indexOf(P.nivel)) ? 'nueva' : '';
    };
    const parrafos = String(tx.texto).split(/\n+/).filter(s => s.trim());
    let n = 0;
    // Diálogos "Ana: ...": cada personaje con su voz (historias con voces)
    const hablantes = [], quien = par => { const m = par.match(/^([A-Z][\w .'-]{0,20}):\s/); if (!m) return -1; if (!hablantes.includes(m[1])) hablantes.push(m[1]); return hablantes.indexOf(m[1]); };
    const trad = tx.texto_es ? String(tx.texto_es).split(/\n+/).filter(s => s.trim()) : [];
    const html = parrafos.map((par, k) => { const h = quien(par); return `<p>${par.split(/(?<=[.!?])\s+/).map(o => `<span class="o" data-o="${n++}" data-h="${h}">${marcar(o, clase)}</span>`).join(' ')}</p>${trad[k] ? `<p class="trad">${esc(trad[k])}</p>` : ''}`; }).join('');
    const velocidades = [1, 0.8, 0.6]; let vel = 0;
    const opVoz = o => { const h = +o.dataset.h; return h < 0 ? { acento: P.acento, vel: velocidades[vel] } : { acento: P.acento, vel: velocidades[vel], voz: h, tono: [1, 0.85, 1.2][h % 3] }; };
    const decir = o => o.textContent.replace(/^[A-Z][\w .'-]{0,20}:\s/, '');
    vista(tx.titulo, `${tx.titulo_es ? `<p class="suave chico">${esc(tx.titulo_es)} · ${esc(tx.nivel)} · ${esc(tx.tipo || '')}</p>` : ''}
      ${hablantes.length > 1 ? `<p class="chico">🎭 Historia con voces: ${hablantes.map(esc).join(' y ')}</p>` : ''}
      <div class="fila" style="margin-bottom:8px"><button class="boton" id="play" style="margin:0">▶ Escuchar</button>${trad.length ? '<button class="boton" id="ver-es" style="margin:0;flex:0 0 96px">🇪🇸 Ver</button>' : ''}<button class="boton" id="vel" style="margin:0;flex:0 0 84px">1×</button></div>
      <p class="suave chico">Toca una palabra para traducirla. Mantén presionada una oración para escucharla.</p>
      <div class="caja lectura" id="txt">${html}</div>
      <button class="boton primario" id="fin">Terminé de leer</button>`, { menu: 'biblioteca' });
    const oraciones = [...app.querySelectorAll('.o')];
    let leyendo = false;
    const pararLectura = () => { leyendo = false; Nativo.callar(); oraciones.forEach(o => o.classList.remove('leyendo')); const b = $('#play'); if (b) b.textContent = '▶ Escuchar'; };
    async function leerDesde(i) {
      leyendo = true; $('#play').textContent = '■ Detener';
      for (; i < oraciones.length && leyendo; i++) {
        oraciones.forEach(o => o.classList.remove('leyendo')); oraciones[i].classList.add('leyendo');
        oraciones[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
        const ok = await Nativo.hablar(decir(oraciones[i]), opVoz(oraciones[i]));
        if (!ok) break;
      }
      if (leyendo) pararLectura();
    }
    en('#play', () => leyendo ? pararLectura() : leerDesde(0));
    en('#vel', b => { vel = (vel + 1) % velocidades.length; b.textContent = velocidades[vel] + '×'; });
    en('#ver-es', b => { const t = $('#txt').classList.toggle('con-trad'); b.textContent = t ? '🇪🇸 Ocultar' : '🇪🇸 Ver'; });
    let presion = null, largo = false;
    en('.o', (o, e) => { largo = false; clearTimeout(presion); presion = setTimeout(() => { largo = true; leerOracion(o); }, 550); }, 'pointerdown');
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => en('.o', () => clearTimeout(presion), ev));
    en('.o', (o, e) => e.preventDefault(), 'contextmenu');
    function leerOracion(o) {
      pararLectura(); o.classList.add('leyendo');
      Nativo.hablar(decir(o), opVoz(o)).then(() => o.classList.remove('leyendo'));
      const ws = [...new Set([...o.querySelectorAll('.w')].map(w => w.dataset.w))].map(w => [w, buscarW(w)]).filter(x => x[1] && (glos[x[1].base] || clase(x[0])));
      abrirGlobo(`<p style="margin-right:32px"><b>${esc(o.textContent)}</b> ${botonVoz(o.textContent)}</p>${ws.length ? `<p class="chico">${ws.map(([w, r]) => `<b>${esc(w)}</b>: ${esc(r.es)}`).join(' · ')}</p>` : '<p class="suave chico">Todas las palabras de esta oración son básicas.</p>'}`);
    }
    en('.w', (w, e) => {
      if (largo) { largo = false; return; }
      e.stopPropagation();
      globoPalabra(w.dataset.w, w.closest('.o').textContent, glos, base => { agregadas.push(base); w.classList.remove('nueva'); w.classList.add('aprendiendo'); });
    });
    en('#fin', () => { pararLectura(); cerrarGlobo(); preguntas(); });
    function preguntas() {
      const qs = tx.preguntas || []; let i = 0, ok = 0;
      const paso = () => {
        if (i >= qs.length) {
          if (tx.id) P.leidos[tx.id] = { f: hoy(), ok, n: qs.length };
          guardar();
          vista(tx.titulo, `<div class="centro"><div class="grande">📖</div><h2>¡Lectura terminada!</h2>${qs.length ? `<p>Comprensión: ${ok} de ${qs.length}.</p>` : ''}</div>
            ${agregadas.length ? `<div class="caja"><b>Palabras nuevas que agregaste:</b><p>${agregadas.map(k => `${esc(k)} = ${esc(info(k).es)}`).join('<br>')}</p></div>` : ''}
            <button class="boton primario" id="ok">Continuar</button>`, { menu: 'biblioteca' });
          en('#ok', () => { if (!pasoHecho(arg.plan)) atras(); }); return;
        }
        const q = qs[i];
        vista(tx.titulo, `<div class="barra-prog"><div style="width:${i / qs.length * 100}%"></div></div><p class="suave chico">Pregunta ${i + 1} de ${qs.length}</p><h2>${esc(q.p)}</h2>
          ${q.op.map((o, k) => `<button class="opcion" data-k="${k}">${esc(o)}</button>`).join('')}<div id="r"></div>`, { menu: 'biblioteca' });
        en('[data-k]', b => {
          const bien = +b.dataset.k === q.r; if (bien) ok++;
          registrar('lectura', bien);
          app.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === q.r) x.classList.add('bien'); });
          if (!bien) b.classList.add('mal');
          $('#r').innerHTML = `<div class="respuesta ${bien ? 'bien' : 'mal'}"><b>${bien ? '¡Correcto!' : 'No es correcto'}</b></div><button class="boton primario" id="sig">Continuar</button>`;
          en('#sig', () => { i++; paso(); });
        });
      };
      paso();
    }
  };

  // ---------- Ejercicios ----------
  function opciones(correcta, otras) { const op = L.mezclar([correcta, ...otras.slice(0, 3)]); return { op, r: op.indexOf(correcta) }; }
  function distractores(p, campo) {
    const val = String(p[campo]).toLowerCase();
    let pool = VOCAB.filter(x => String(x[campo]).toLowerCase() !== val && x.nivel === p.nivel && x.pos === p.pos);
    if (pool.length < 3) pool = VOCAB.filter(x => String(x[campo]).toLowerCase() !== val);
    return [...new Set(L.mezclar(pool).map(x => x[campo]))].slice(0, 3);
  }
  function crearEjercicio(tipo, p) {
    const k = p.en.toLowerCase();
    switch (tipo) {
      case 'es': return Object.assign({ tipo: 'opcion', hab: 'vocabulario', en: k, preg: `¿Qué significa <b>${esc(p.en)}</b>?`, voz: p.en, correcta: p.es }, opciones(p.es, distractores(p, 'es')));
      case 'en': return Object.assign({ tipo: 'opcion', hab: 'vocabulario', en: k, preg: `¿Cómo se dice <b>${esc(p.es)}</b> en inglés?`, correcta: p.en }, opciones(p.en, distractores(p, 'en')));
      case 'escucha': return Object.assign({ tipo: 'opcion', hab: 'escucha', en: k, preg: 'Escucha y elige la palabra que oíste', voz: p.en, autoVoz: true, correcta: p.en }, opciones(p.en, distractores(p, 'en')));
      case 'completar': {
        if (!p.ej) return null;
        const re = new RegExp('\\b' + escRe(p.en) + '\\b', 'i');
        if (!re.test(p.ej)) return null;
        return Object.assign({ tipo: 'opcion', hab: 'gramatica', en: k, preg: `Completa: <b>${esc(p.ej.replace(re, '_____'))}</b>`, sub: p.ej_es, correcta: p.en }, opciones(p.en, distractores(p, 'en')));
      }
      case 'ordenar': { if (!p.ej || p.ej.split(' ').length > 11 || p.ej.split(' ').length < 3) return null; return { tipo: 'ordenar', hab: 'gramatica', en: k, preg: 'Ordena la oración', sub: p.ej_es, modelo: p.ej }; }
      case 'traducir': return p.ej && p.ej_es ? { tipo: 'escribir', hab: 'escritura', en: k, preg: `Traduce al inglés: <b>${esc(p.ej_es)}</b>`, modelo: p.ej, minimo: 0.8 } : null;
      case 'dictado': return p.ej ? { tipo: 'escribir', hab: 'escucha', en: k, preg: 'Escucha y escribe la oración', voz: p.ej, autoVoz: true, modelo: p.ej, minimo: 0.9 } : null;
    }
    return null;
  }
  function ejerciciosGramatica(lecciones, n) {
    return L.mezclar(lecciones.flatMap(l => (l.ejercicios || []).map(e => e.tipo === 'ordenar'
      ? { tipo: 'ordenar', hab: 'gramatica', leccion: l.id, preg: esc(e.p || 'Ordena la oración'), modelo: e.r, exp: e.exp }
      : Object.assign({ tipo: 'opcion', hab: 'gramatica', leccion: l.id, preg: esc(e.p), op: e.op, r: e.r, correcta: e.op[e.r], exp: e.exp }))));
  }
  function sesionMixta(n, palabras) {
    const tipos = ['es', 'completar', 'en', 'ordenar', 'traducir'].concat(Nativo.hayVoz() ? ['escucha', 'dictado'] : []);
    const pool = L.mezclar(palabras), out = [];
    for (let i = 0; out.length < n && i < n * 3 && pool.length; i++) {
      const p = pool[i % pool.length];
      const e = crearEjercicio(tipos[(i + out.length) % tipos.length], p) || crearEjercicio('es', p);
      if (e) out.push(e);
    }
    const unicos = pool.filter((p, i, a) => a.findIndex(x => x.es === p.es || x.en === p.en) === i); // dos palabras con la misma traducción harían el par ambiguo
    if (unicos.length >= 5 && n >= 6) out.splice(3, 0, { tipo: 'emparejar', hab: 'vocabulario', preg: 'Une cada palabra con su traducción', pares: unicos.slice(0, 5).map(p => [p.en, p.es]) });
    return out;
  }
  function palabrasEnEstudio() {
    let ks = Object.keys(P.tarjetas).filter(k => info(k) && info(k).es);
    if (ks.length < 6) ks = ks.concat(VOCAB.filter(p => p.nivel === P.nivel).slice(0, 20).map(p => p.en.toLowerCase()));
    return [...new Set(ks)].map(info).filter(Boolean);
  }

  PANT.practicar = () => {
    vista('Practicar', `<button class="acceso islas-boton" data-islas><span class="emoji" aria-hidden="true">🏝️</span><b>Islas de juegos</b><span>5 juegos · monedas, estrellas y cofres</span></button>
      <h3 class="seccion">Caminos para aprender</h3><div class="rejilla caminos">${CAMINOS.filter(c => c.id !== 'charla' || P.modo !== 'nino').map(tarjetaCamino).join('')}</div>
      <h3 class="seccion">Ejercicios</h3><div class="rejilla caminos">
      <button class="acceso camino" data-m="mixta"><span class="emoji" aria-hidden="true">🎯</span><b>Sesión mixta</b><span>12 ejercicios variados</span></button>
      <button class="acceso camino" data-m="reloj"><span class="emoji" aria-hidden="true">⏱️</span><b>Contra reloj</b><span>60 s · récord ${P.mejorReloj || 0}</span></button>
      <button class="acceso camino" data-ir="cuaderno"><span class="emoji" aria-hidden="true">📒</span><b>Cuaderno de errores</b><span>${(P.cuaderno || []).length} anotados</span></button>
      <button class="acceso camino" data-m="conjugar"><span class="emoji" aria-hidden="true">🔤</span><b>Conjugar verbos</b><span>Irregulares</span></button>
      <button class="acceso camino" data-ir="gramatica"><span class="emoji" aria-hidden="true">✏️</span><b>Gramática</b><span>${K.lecciones.length} reglas</span></button>
      <button class="acceso camino" data-ir="frases"><span class="emoji" aria-hidden="true">⭐</span><b>Mis frases</b><span>${lista('frases', []).length} guardadas</span></button>
      <button class="acceso camino" data-ir="examen"><span class="emoji" aria-hidden="true">🎓</span><b>Examen de nivel</b><span>¿Listo para subir?</span></button>
    </div>`, { menu: 'practicar' });
    en('[data-c]', b => irCamino(b.dataset.c));
    en('[data-islas]', () => ir('islas'));
    en('[data-m]', b => ir('ejercicios', { modo: b.dataset.m, n: 12 }));
    en('[data-ir]', b => b.dataset.ir === 'examen' ? ir('prueba', { examen: true }) : ir(b.dataset.ir));
  };

  PANT.ejercicios = arg => {
    let lista;
    if (arg.modo === 'mixta') lista = sesionMixta(arg.n || 12, palabrasEnEstudio()).concat(ejerciciosGramatica(K.lecciones.filter(l => l.nivel === P.nivel && P.gram[l.id]), 2).slice(0, 2));
    if (arg.modo === 'errores') { const claves = [...new Set([...(P.cuaderno || []).map(x => x.en).filter(Boolean), ...Object.entries(P.tarjetas).filter(([, t]) => t.fallos).sort((a, b) => b[1].fallos - a[1].fallos).map(x => x[0])])]; const ps = claves.filter(k => info(k)).slice(0, 10).map(info); if (!ps.length) { aviso('Todavía no tienes errores para repasar.'); return atras(); } lista = sesionMixta(Math.min(12, ps.length * 2), ps); }
    if (arg.modo === 'conjugar') lista = L.mezclar(K.irregulares).slice(0, 10).map(v => { const f = Math.random() < 0.5 ? 'pasado' : 'participio'; return { tipo: 'escribir', hab: 'gramatica', preg: `Escribe el <b>${f === 'pasado' ? 'pasado simple' : 'participio'}</b> de <b>${esc(v.base)}</b> (${esc(v.es)})`, modelo: v[f], exacto: true, voz: v.base }; });
    if (arg.modo === 'gram') { const l = K.lecciones.find(x => x.id === arg.id); lista = ejerciciosGramatica([l], 6); }
    if (arg.modo === 'reloj') return contraReloj();
    lista = (lista || []).filter(Boolean);
    if (!lista.length) { aviso('No hay ejercicios disponibles.'); return atras(); }
    let i = 0, aciertos = 0;
    const paso = () => {
      if (i >= lista.length) {
        if (arg.modo === 'gram') { P.gram[arg.id] = { ok: aciertos, n: lista.length, fecha: ahora() }; }
        guardar();
        vista('Resultado', `<div class="centro"><div class="grande">${aciertos / lista.length >= 0.7 ? '🏆' : '💪'}</div><h2>${aciertos} de ${lista.length}</h2>
          <p>${aciertos / lista.length >= 0.7 ? '¡Muy bien!' : 'Sigue practicando: las palabras falladas volverán pronto al repaso.'}</p></div>
          <button class="boton primario" id="ok">Continuar</button>${arg.plan ? '' : '<button class="boton" id="otra">Otra vez</button>'}`, { menu: 'practicar' });
        if (aciertos / lista.length >= 0.7) Coti.celebrar();
        en('#ok', () => { if (!pasoHecho(arg.plan)) atras(); });
        en('#otra', () => reemplazar('ejercicios', arg));
        return;
      }
      mostrarEjercicio(lista[i], `${i + 1} de ${lista.length}`, i / lista.length, ok => { if (ok) aciertos++; i++; paso(); });
    };
    paso();
  };

  // Cuaderno de errores: cada fallo queda con la pregunta, lo que respondió y la forma correcta (máx. 150; repetidos suben con contador)
  function anotarError(e, correcta, tuya) {
    if (e.tipo === 'emparejar') return; // su «correcta» es un conteo, no una respuesta
    const div = document.createElement('div'); div.innerHTML = e.preg || ''; const p = div.textContent.trim(); if (!p) return;
    const bien = String(correcta || e.modelo || e.correcta || '').slice(0, 200); // misma pregunta + misma respuesta = mismo error
    const c = P.cuaderno = P.cuaderno || [], i = c.findIndex(x => x.p === p && x.c === bien), viejo = i >= 0 ? c.splice(i, 1)[0] : null;
    c.unshift({ f: ahora(), p, t: tuya ? String(tuya).slice(0, 200) : '', c: bien, x: e.exp || '', en: e.en || '', n: viejo ? viejo.n + 1 : 1 });
    c.length = Math.min(c.length, 150);
    guardar(); // se guarda ya: si sale a mitad de la sesión no se pierde
  }
  PANT.cuaderno = () => {
    const c = P.cuaderno || [];
    vista('Cuaderno de errores', `<p class="suave">Aquí queda cada respuesta que fallaste. Léela, escúchala y márcala cuando ya la entiendas.</p>
      ${c.length ? `<button class="boton primario" id="pr">Practicar mis errores</button>` : '<div class="centro"><img src="' + Coti.pose('celebra') + '" class="coti-mediano" alt=""><p>¡Tu cuaderno está vacío! Cuando falles algo, Cotí lo anota aquí.</p></div>'}
      ${c.map((x, k) => `<div class="caja error-nota"><div class="fila" style="align-items:flex-start"><b style="flex:1">${esc(x.p)}</b>${x.n > 1 ? `<span class="etiqueta">${x.n} veces</span>` : ''}</div>
        ${x.t ? `<p class="mal-texto">✗ ${esc(x.t)}</p>` : ''}${x.c ? `<p class="bien-texto">✓ ${esc(x.c)} ${botonVoz(x.c)}</p>` : ''}${x.x ? `<p class="suave chico">${esc(x.x)}</p>` : ''}
        <button class="boton" data-ok="${k}" style="margin:6px 0 0">Ya lo entendí</button></div>`).join('')}`, { menu: 'practicar' });
    enlazarVoz();
    en('#pr', () => ir('ejercicios', { modo: 'errores', n: 12 }));
    en('[data-ok]', b => { c.splice(+b.dataset.ok, 1); guardar(); Coti.sonar('toque'); pintar(); });
  };

  function mostrarEjercicio(e, etiqueta, avance, listo, rapido) {
    const cab = `<div class="barra-prog"><div style="width:${avance * 100}%"></div></div><p class="suave chico">${etiqueta}</p>`;
    const vozBtn = e.voz ? `<div class="fila" style="justify-content:flex-start;gap:4px">${botonVoz(e.voz)}${e.tipo === 'escribir' && e.autoVoz ? '<button class="icono" id="lento" aria-label="Escuchar lento" style="font-size:1rem">🐢</button>' : ''}</div>` : '';
    const titulo = `<h2>${e.preg}</h2>${e.sub ? `<p class="suave">${esc(e.sub)}</p>` : ''}${vozBtn}`;
    const responder = (ok, correcta, tuya) => {
      registrar(e.hab, ok); Coti.sonar(ok ? 'bien' : 'mal');
      if (!ok) anotarError(e, correcta, tuya);
      if (!ok && e.en && P.tarjetas[e.en]) { const t = P.tarjetas[e.en]; t.vence = Math.min(t.vence, ahora()); t.fallos = (t.fallos || 0) + 1; }
      if (rapido) { setTimeout(() => listo(ok), ok ? 250 : 900); return; }
      const r = $('#r');
      r.innerHTML = `<div class="respuesta ${ok ? 'bien' : 'mal'}"><b>${ok ? '¡Correcto!' : 'Respuesta correcta:'}</b>${!ok && correcta ? ` ${esc(correcta)}` : ''}${e.exp ? `<p>${esc(e.exp)}</p>` : ''}</div><button class="boton primario" id="sig">Continuar</button>`;
      $('#sig').focus(); en('#sig', () => listo(ok));
      if (!ok && e.voz && e.tipo !== 'escribir') voz(e.voz);
    };
    if (e.tipo === 'opcion') {
      vista('Ejercicios', `${cab}${titulo}${e.op.map((o, k) => `<button class="opcion" data-k="${k}">${esc(o)}</button>`).join('')}<div id="r"></div>`, { menu: 'practicar' });
      en('[data-k]', b => { const ok = +b.dataset.k === e.r; app.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === e.r) x.classList.add('bien'); }); if (!ok) b.classList.add('mal'); responder(ok, e.correcta, e.op[+b.dataset.k]); });
    } else if (e.tipo === 'ordenar') {
      const fichas = L.mezclar(e.modelo.split(/\s+/)), armado = [];
      vista('Ejercicios', `${cab}${titulo}<div class="armado ficha-palabra" id="arm"></div><div class="ficha-palabra" id="fi">${fichas.map((w, k) => `<button data-f="${k}">${esc(w)}</button>`).join('')}</div>
        <div style="height:12px"></div><div class="fila"><button class="boton" id="borrar">Borrar</button><button class="boton primario" id="comp">Comprobar</button></div><div id="r"></div>`, { menu: 'practicar' });
      const pintarArm = () => { $('#arm').innerHTML = armado.map(k => `<button data-a="${k}">${esc(fichas[k])}</button>`).join(''); $('#arm').querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { armado.splice(armado.indexOf(+b.dataset.a), 1); app.querySelector(`[data-f="${b.dataset.a}"]`).classList.remove('usada'); pintarArm(); })); };
      en('[data-f]', b => { if (b.classList.contains('usada')) return; armado.push(+b.dataset.f); b.classList.add('usada'); pintarArm(); });
      en('#borrar', () => { armado.length = 0; app.querySelectorAll('[data-f]').forEach(b => b.classList.remove('usada')); pintarArm(); });
      en('#comp', b => { if (!armado.length) return; b.disabled = true; $('#borrar').disabled = true; responder(L.normalizar(armado.map(k => fichas[k]).join(' ')) === L.normalizar(e.modelo), e.modelo, armado.map(k => fichas[k]).join(' ')); if (e.voz !== false) voz(e.modelo); });
    } else if (e.tipo === 'escribir') {
      vista('Ejercicios', `${cab}${titulo}<form id="f"><input id="resp" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Tu respuesta"><button class="boton primario">Comprobar</button></form><div id="r"></div>`, { menu: 'practicar' });
      $('#resp').focus();
      en('#lento', () => Nativo.hablar(e.voz, { acento: P.acento, vel: 0.6 }));
      en('#f', (f, ev) => {
        ev.preventDefault(); const v = $('#resp').value; if (!v.trim()) return;
        f.querySelector('button').disabled = true; $('#resp').disabled = true;
        const ok = e.exacto ? String(e.modelo).split('/').some(m => L.normalizar(m) === L.normalizar(v)) : L.parecido(e.modelo, v) >= e.minimo;
        responder(ok, ok && L.normalizar(v) === L.normalizar(e.modelo) ? '' : e.modelo, v);
        if (ok && L.normalizar(v) !== L.normalizar(e.modelo)) $('#r .respuesta').insertAdjacentHTML('beforeend', `<p>Forma modelo: ${esc(e.modelo)}</p>`);
      }, 'submit');
    } else if (e.tipo === 'emparejar') {
      const izq = L.mezclar(e.pares.map((p, k) => [k, p[0]])), der = L.mezclar(e.pares.map((p, k) => [k, p[1]]));
      let sel = null, errores = 0, hechos = 0;
      vista('Ejercicios', `${cab}<h2>${e.preg}</h2><div class="pares">${izq.map((x, j) => `<button data-l="i" data-k="${x[0]}" style="grid-row:${j + 1};grid-column:1">${esc(x[1])}</button>`).join('')}${der.map((x, j) => `<button data-l="d" data-k="${x[0]}" style="grid-row:${j + 1};grid-column:2">${esc(x[1])}</button>`).join('')}</div><div id="r"></div>`, { menu: 'practicar' });
      en('.pares button', b => {
        if (!sel || sel.dataset.l === b.dataset.l) { app.querySelectorAll('.pares .sel').forEach(x => x.classList.remove('sel')); sel = b; b.classList.add('sel'); if (b.dataset.l === 'i') voz(b.textContent); return; }
        if (sel.dataset.k === b.dataset.k) { sel.classList.add('listo'); b.classList.add('listo'); hechos++; if (hechos === e.pares.length) responder(errores <= 1, errores ? `${errores} errores` : ''); }
        else { errores++; b.classList.add('mal'); setTimeout(() => b.classList.remove('mal'), 400); sel.classList.remove('sel'); }
        sel = null;
      });
    }
    enlazarVoz();
    if (e.autoVoz) voz(e.voz);
  }

  function contraReloj() {
    const pool = palabrasEnEstudio(), mia = pila[pila.length - 1]; let aciertos = 0, fin = ahora() + 60000, n = 0;
    const tick = setInterval(() => { if (pila[pila.length - 1] !== mia) { clearInterval(tick); terminado = true; return; } const s = Math.max(0, Math.ceil((fin - ahora()) / 1000)); const el = $('#seg'); if (el) el.textContent = s + ' s'; if (s <= 0) terminar(); }, 250);
    let terminado = false;
    function terminar() {
      if (terminado) return; terminado = true; clearInterval(tick);
      const record = aciertos > (P.mejorReloj || 0); if (record) P.mejorReloj = aciertos; guardar();
      vista('Contra reloj', `<div class="centro"><div class="grande">⏱</div><h2>${aciertos} correctas</h2><p>${record ? '¡Nuevo récord!' : `Tu récord: ${P.mejorReloj}`}</p></div>
        <button class="boton primario" id="otra">Otra vez</button><button class="boton" id="ok">Volver</button>`, { menu: 'practicar' });
      en('#otra', () => reemplazar('ejercicios', { modo: 'reloj' })); en('#ok', atras);
    }
    const paso = () => {
      if (terminado) return;
      if (ahora() >= fin) return terminar();
      const e = crearEjercicio(Math.random() < 0.5 ? 'es' : 'en', pool[Math.floor(Math.random() * pool.length)]);
      mostrarEjercicio(e, `<span id="seg">${Math.ceil((fin - ahora()) / 1000)} s</span> · ${aciertos} correctas`, 1 - (fin - ahora()) / 60000, ok => { if (ok) aciertos++; n++; paso(); }, true);
    };
    paso();
  }

  // ---------- Gramática ----------
  PANT.gramatica = () => {
    vista('Gramática', L.NIVELES.map(n => { const ls = K.lecciones.filter(l => l.nivel === n); return ls.length ? `<h3>${n}</h3>${ls.map(l => `<button class="lista-item" data-l="${esc(l.id)}"><span>${esc(l.titulo)}</span><span>${leccionHecha(l.id) ? '✓' : P.gram[l.id] ? `${P.gram[l.id].ok}/${P.gram[l.id].n}` : '›'}</span></button>`).join('')}` : ''; }).join('')
      + `<h3>Consulta</h3><button class="lista-item" id="irr"><span>Tabla de verbos irregulares (${K.irregulares.length})</span><span>›</span></button>`, { menu: 'practicar' });
    en('[data-l]', b => ir('leccion', { id: b.dataset.l }));
    en('#irr', () => ir('irregulares'));
  };
  PANT.leccion = arg => {
    const l = K.lecciones.find(x => x.id === arg.id); if (!l) return atras();
    vista(l.titulo, `<span class="etiqueta">${esc(l.nivel)}</span><div class="caja" style="margin-top:8px"><p>${esc(l.explicacion)}</p>${l.chuleta ? `<p style="margin:0"><b>Fórmula:</b> ${esc(l.chuleta)}</p>` : ''}</div>
      <h3>Ejemplos</h3>${(l.ejemplos || []).map(x => `<div class="caja fila"><div><b>${esc(x.en)}</b><br><span class="suave chico">${esc(x.es)}</span></div>${botonVoz(x.en)}</div>`).join('')}
      ${l.comparacion ? `<h3>Comparado con el español</h3><p>${esc(l.comparacion)}</p>` : ''}${l.error ? `<h3>Error típico</h3><p>${esc(l.error)}</p>` : ''}
      <button class="boton primario" id="prac">Practicar (${(l.ejercicios || []).length} ejercicios)</button>`, { menu: 'practicar' });
    enlazarVoz();
    en('#prac', () => reemplazar('ejercicios', { modo: 'gram', id: l.id, plan: arg.plan }));
  };
  PANT.irregulares = () => {
    vista('Verbos irregulares', `<p class="suave chico">Toca un verbo para escuchar sus tres formas.</p>${K.irregulares.map(v => `<button class="lista-item" data-v="${esc(`${v.base}, ${v.pasado}, ${v.participio}`)}"><span><b>${esc(v.base)}</b> · ${esc(v.pasado)} · ${esc(v.participio)}</span><span class="suave chico">${esc(v.es)}</span></button>`).join('')}`, { menu: 'practicar' });
    en('[data-v]', b => Nativo.hablar(b.dataset.v.replace(/\//g, ', '), { acento: P.acento, vel: 0.8 }));
  };

  // ---------- Escucha y pronunciación ----------
  PANT.escucha = () => {
    vista('Escucha y voz', `${Nativo.hayVoz() ? '' : '<div class="caja"><b>Este equipo no tiene voz en inglés.</b><p class="chico">En Android: Ajustes → Idiomas → Texto a voz → Google → instala «Inglés (Estados Unidos)».</p></div>'}
      <button class="acceso" style="width:100%;margin-bottom:10px" data-ir="pares"><b>Sonidos difíciles</b><span>Pares mínimos: ship / sheep, very / berry…</span></button>
      <button class="acceso" style="width:100%;margin-bottom:10px" data-ir="sombra"><b>Repetir en voz alta</b><span>La app te escucha y marca cada palabra</span></button>
      <button class="acceso" style="width:100%;margin-bottom:10px" data-ir="grabar"><b>Grabar y comparar</b><span>Escucha tu voz junto al modelo</span></button>
      <button class="acceso" style="width:100%;margin-bottom:10px" data-ir="acento"><b>Sílaba fuerte</b><span>PHOtograph, phoTOgraphy</span></button>`, { menu: 'practicar' });
    en('[data-ir]', b => ir(b.dataset.ir));
  };
  PANT.pares = () => {
    const rondas = L.mezclar(K.pares).slice(0, 10); let i = 0, ok = 0;
    if (!rondas.length) return atras();
    const paso = () => {
      if (i >= rondas.length) { guardar(); vista('Sonidos difíciles', `<div class="centro"><div class="grande">👂</div><h2>${ok} de ${rondas.length}</h2></div><button class="boton primario" id="ok">Volver</button>`, { menu: 'practicar' }); en('#ok', atras); return; }
      const pr = rondas[i], dice = Math.random() < 0.5 ? 'a' : 'b';
      vista('Sonidos difíciles', `<div class="barra-prog"><div style="width:${i / rondas.length * 100}%"></div></div><p class="suave chico">${esc(pr.sonido || '')}</p>
        <h2>¿Qué palabra oíste?</h2><div class="centro">${botonVoz(pr[dice])}</div>
        <button class="opcion" data-x="a"><b>${esc(pr.a)}</b> <span class="suave">${esc(pr.a_es)}</span></button><button class="opcion" data-x="b"><b>${esc(pr.b)}</b> <span class="suave">${esc(pr.b_es)}</span></button><div id="r"></div>`, { menu: 'practicar' });
      enlazarVoz(); voz(pr[dice]);
      en('[data-x]', b => {
        const bien = b.dataset.x === dice; if (bien) ok++; registrar('pronunciacion', bien);
        app.querySelectorAll('[data-x]').forEach(x => { x.disabled = true; if (x.dataset.x === dice) x.classList.add('bien'); }); if (!bien) b.classList.add('mal');
        $('#r').innerHTML = `<div class="fila" style="margin:12px 0"><button class="boton" data-voz="${esc(pr.a)}">🔊 ${esc(pr.a)}</button><button class="boton" data-voz="${esc(pr.b)}">🔊 ${esc(pr.b)}</button></div><button class="boton primario" id="sig">Continuar</button>`;
        enlazarVoz($('#r')); en('#sig', () => { i++; paso(); });
      });
    };
    paso();
  };
  function frasesPractica() {
    const ps = palabrasEnEstudio().filter(p => p.ej && p.ej.split(' ').length <= 12);
    return L.mezclar(ps.length ? ps : VOCAB.filter(p => p.ej && p.nivel === P.nivel)).slice(0, 8).map(p => p.ej);
  }
  PANT.sombra = async () => {
    const frases = frasesPractica(); let i = 0;
    const puede = await Nativo.hayReconocimiento();
    const paso = () => {
      if (i >= frases.length) { vista('Repetir en voz alta', '<div class="centro"><div class="grande">🗣</div><h2>¡Buen trabajo!</h2></div><button class="boton primario" id="ok">Volver</button>', { menu: 'practicar' }); en('#ok', atras); return; }
      const f = frases[i];
      vista('Repetir en voz alta', `<div class="barra-prog"><div style="width:${i / frases.length * 100}%"></div></div><p class="suave chico">Escucha la oración y repítela.</p>
        <div class="caja"><h2 style="margin:0">${esc(f)}</h2><div class="fila" style="justify-content:flex-start;gap:4px">${botonVoz(f)}<button class="icono" id="lento" style="font-size:1rem" aria-label="Escuchar lento">🐢</button></div></div>
        ${puede ? '<button class="boton primario" id="hablar">🎤 Hablar</button>' : '<div class="caja chico">Este teléfono no tiene reconocimiento de voz sin conexión. Usa <b>Grabar y comparar</b>, o instala el paquete de inglés en Ajustes → Google → Voz → Reconocimiento sin conexión.</div>'}
        <div id="r"></div><button class="boton" id="sig">Siguiente</button>`, { menu: 'practicar' });
      enlazarVoz(); voz(f);
      en('#lento', () => Nativo.hablar(f, { acento: P.acento, vel: 0.6 }));
      en('#sig', () => { i++; paso(); });
      en('#hablar', async b => {
        b.disabled = true; b.textContent = '🎤 Escuchando…'; Nativo.callar();
        const dicho = await Nativo.reconocer(P.acento);
        b.disabled = false; b.textContent = '🎤 Hablar otra vez';
        if (!dicho) { $('#r').innerHTML = '<p class="suave">No te escuché. Inténtalo otra vez.</p>'; return; }
        const r = L.compararPalabras(f, dicho), pct = r.filter(x => x.ok).length / r.length;
        registrar('pronunciacion', pct >= 0.8);
        $('#r').innerHTML = `<div class="caja"><p>${r.map(x => `<span class="palabra-dicha ${x.ok ? 'ok' : 'no'}">${esc(x.w)}</span>`).join('')}</p><p class="suave chico">Entendí: «${esc(dicho)}» · ${Math.round(pct * 100)} %</p></div>`;
      });
    };
    paso();
  };
  PANT.grabar = () => {
    const frases = frasesPractica(); let i = 0, url = null;
    const paso = () => {
      const f = frases[i % frases.length];
      vista('Grabar y comparar', `<div class="caja"><h2 style="margin:0">${esc(f)}</h2>${botonVoz(f)}</div>
        <button class="boton primario" id="rec">⏺ Grabar mi voz</button><div id="r"></div><button class="boton" id="sig">Otra oración</button>`, { menu: 'practicar' });
      enlazarVoz();
      en('#sig', () => { i++; paso(); });
      en('#rec', async b => {
        if (b.dataset.on) {
          delete b.dataset.on; b.textContent = '⏺ Grabar otra vez';
          if (url) URL.revokeObjectURL(url);
          url = await Nativo.pararGrabacion();
          $('#r').innerHTML = `<div class="caja"><p class="chico">Tu voz:</p><audio controls src="${url}" style="width:100%"></audio><button class="boton" id="ambos" style="margin-top:8px">▶ Modelo y luego mi voz</button></div>`;
          en('#ambos', async () => { await voz(f); const a = app.querySelector('audio'); a.currentTime = 0; a.play(); });
          registrar('pronunciacion', true);
          return;
        }
        try { await Nativo.grabar(); b.dataset.on = '1'; b.textContent = '⏹ Detener'; }
        catch { aviso('No hay permiso para usar el micrófono.'); }
      });
    };
    paso();
  };
  const ACENTO = [['PHO-to-graph', 'photograph'], ['pho-TO-gra-phy', 'photography'], ['ho-TEL', 'hotel'], ['VEG-e-ta-ble', 'vegetable'], ['com-PU-ter', 'computer'], ['e-CO-no-my', 'economy'], ['e-co-NO-mic', 'economic'], ['DE-sert', 'desert (desierto)'], ['de-SSERT', 'dessert (postre)'], ['RE-cord', 'record (sustantivo)'], ['re-CORD', 'record (verbo)'], ['in-TER-est-ing', 'interesting'], ['COM-for-ta-ble', 'comfortable'], ['ba-NA-na', 'banana'], ['ho-TEL', 'hotel'], ['CHOC-o-late', 'chocolate']];
  PANT.acento = () => {
    vista('Sílaba fuerte', `<p>En inglés una sílaba suena más fuerte que las demás. Escucha y fíjate en la parte en mayúsculas.</p>
      ${ACENTO.filter((x, k, a) => a.findIndex(y => y[1] === x[1]) === k).map(([s, w]) => `<button class="lista-item" data-voz="${esc(w.split(' (')[0])}"><span><b>${esc(s)}</b></span><span class="suave">${esc(w)}</span></button>`).join('')}
      <h3>Entonación de preguntas</h3><button class="lista-item" data-voz="Are you ready?"><span>Are you ready? ↗</span><span class="suave chico">sí/no: sube al final</span></button>
      <button class="lista-item" data-voz="Where do you live?"><span>Where do you live? ↘</span><span class="suave chico">wh-: baja al final</span></button>`, { menu: 'practicar' });
    enlazarVoz();
  };

  // ---------- Caminos para aprender (series, manos libres, llamadas, voces, errores) ----------
  const lista = (k, def) => P[k] || (P[k] = def);
  const nivelOk = x => L.NIVELES.indexOf(x.nivel) <= L.NIVELES.indexOf(P.nivel);
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ES = { acento: 'es-US', voz: 0 };
  const CAMINOS = [
    { id: 'llamadas', e: '📞', t: 'Llamadas', s: 'Conversa por teléfono' },
    { id: 'charla', e: '🤖', t: 'Conversar con IA', s: 'Sin guion · gratis' },
    { id: 'cuentalo', e: '📝', t: 'Lee y cuéntalo', s: 'Tu tema, tus palabras' },
    { id: 'series', e: '🎬', t: 'Series y videos', s: 'Subtítulos dobles' },
    { id: 'manos', e: '🎧', t: 'Manos libres', s: 'Escucha y responde' },
    { id: 'voces', e: '🎭', t: 'Historias con voces', s: 'Diálogos actuados' },
    { id: 'corregir', e: '🧩', t: 'Corrige el error', s: 'Errores típicos' },
    { id: 'lectura', e: '📖', t: 'Lectura', s: 'Textos por nivel' },
    { id: 'pron', e: '🗣️', t: 'Pronunciación', s: 'Escucha y repite' },
    { id: 'palabras', e: '🃏', t: 'Palabras', s: 'Repaso espaciado' },
  ];
  const CAMINOS_PLAN = ['llamadas', 'manos', 'voces', 'corregir', 'series'];
  const tarjetaCamino = c => `<button class="acceso camino" data-c="${c.id}"><span class="emoji" aria-hidden="true">${c.e}</span><b>${c.t}</b><span>${c.s}</span></button>`;
  function irCamino(id, plan, ref) {
    const f = plan ? { plan } : {};
    if (id === 'series') return ir('series', f);
    if (id === 'manos') return ir('manos', f);
    if (id === 'charla') return ir('charla');
    if (id === 'cuentalo') return ir('cuentalo');
    if (id === 'llamadas') return plan && ref ? ir('llamada', Object.assign({ id: ref }, f)) : ir('llamadas');
    if (id === 'voces') return plan && ref ? ir('leer', Object.assign({ id: ref }, f)) : ir('voces');
    if (id === 'corregir') return ir('corregir', f);
    if (id === 'lectura') return ir('biblioteca');
    if (id === 'pron') return ir('escucha');
    if (id === 'palabras') return ir('vocabulario');
  }
  const esDialogo = t => (String(t.texto).match(/^[A-Z][\w .'-]{0,20}:\s/gm) || []).length >= 3;
  const siguienteDialogo = () => { const xs = K.textos.filter(esDialogo), t = xs.find(x => x.nivel === P.nivel && !P.leidos[x.id]) || xs.find(x => !P.leidos[x.id] && nivelOk(x)); return t ? t.id : null; };
  const siguienteLlamada = () => { const h = lista('llamadasHechas', {}), xs = K.llamadas || [], c = xs.find(x => x.nivel === P.nivel && !h[x.id]) || xs.find(x => !h[x.id] && nivelOk(x)) || xs.find(x => x.nivel === P.nivel); return c ? c.id : null; };
  function caminoDeHoy() {
    const disp = { series: lista('series', []).length > 0, manos: palabrasEnEstudio().some(p => p.ej && p.ej_es), llamadas: !!siguienteLlamada(), voces: !!siguienteDialogo(), corregir: (K.errores || []).some(nivelOk) };
    const elegidos = (P.caminos || CAMINOS_PLAN).filter(c => disp[c]); if (!elegidos.length) return null;
    const c = elegidos[Math.floor(ahora() / L.DIA) % elegidos.length];
    if (c === 'llamadas') { const id = siguienteLlamada(); return { id: 'camino', camino: c, ref: id, t: '📞 Llamada: ' + K.llamadas.find(x => x.id === id).titulo }; }
    if (c === 'voces') { const id = siguienteDialogo(); return { id: 'camino', camino: c, ref: id, t: '🎭 Historia con voces: ' + K.textos.find(x => x.id === id).titulo }; }
    return { id: 'camino', camino: c, t: { series: '🎬 10 minutos de tu serie', manos: '🎧 Audio manos libres (8 frases)', corregir: '🧩 Corrige 10 errores' }[c] };
  }
  const xp = () => P.hist.reduce((s, h) => s + (h.ok ? 10 : 3), 0);
  const CHARLA = window.registrarCharla ? window.registrarCharla({ vista, en, $, esc, ir, atras, aviso, guardar, registrar, confirmar, fmt, Cripto, Nativo, perfil: () => P, pin: () => PIN, tope: () => pila[pila.length - 1], vivo: () => { ultimaAccion = ahora(); }, palabras: () => palabrasEnEstudio().slice(0, 6).map(p => p.en) }, PANT) : null;
  const JUEGOS = window.registrarJuegos ? window.registrarJuegos({ vista, en, $, esc, voz, guardar, ir, atras, reemplazar, aviso, ilus, ILUS, VOCAB, L, registrar, hoy, K, Coti: window.Coti, perfil: () => P }, PANT) : null;
  const CUENTA = window.registrarCuentalo ? window.registrarCuentalo({ vista, en, $, esc, ir, atras, reemplazar, aviso, guardar, registrar, voz, Nativo, K, L, Coti: window.Coti, IA: CHARLA, perfil: () => P, tope: () => pila[pila.length - 1] }, PANT) : null;
  const FAM = window.registrarFamilia ? window.registrarFamilia({ vista, en, esc, aviso, dialogo, confirmar, DB, Cripto, L, hoy, perfil: () => P, perfilNuevo, AVATARES }, PANT) : null;
  const BIENV = window.registrarBienvenida ? window.registrarBienvenida({ vista, en, $, esc, ir, aviso, voz, ilus, ILUS, VOCAB, L, K, Coti: window.Coti, AVATARES, crearCuenta, islas: () => (JUEGOS ? JUEGOS.ISLAS : []) }, PANT) : null;

  // --- Series y videos: video propio + subtítulos .srt/.vtt (inglés y, si hay, español). Nada sale del equipo. ---
  let VIDEO = { id: null, url: null };
  PANT.series = arg => {
    arg = arg || {};
    const ss = lista('series', []);
    vista('Series y videos', `<div class="caja"><p><b>🎬 Aprende con tus series, películas o videos.</b></p><p class="suave chico">Elige el video (opcional) y su archivo de subtítulos en inglés (.srt o .vtt). Si tienes los subtítulos en español, agrégalos para verlos debajo. Todo se queda en tu equipo.</p>
      <label for="s-nom">Nombre</label><input id="s-nom" placeholder="Ej.: Mi serie, capítulo 1" maxlength="60">
      <label for="s-vid">Video o audio (opcional)</label><input id="s-vid" type="file" accept="video/*,audio/*">
      <label for="s-en">Subtítulos en inglés</label><input id="s-en" type="file" accept=".srt,.vtt">
      <label for="s-es">Subtítulos en español (opcional)</label><input id="s-es" type="file" accept=".srt,.vtt">
      <button class="boton primario" id="s-ok">Empezar</button></div>
      ${ss.length ? `<h3>Seguir viendo</h3>${ss.map((s, k) => `<button class="lista-item" data-k="${k}"><span><b>${esc(s.nombre)}</b><br><span class="suave chico">línea ${s.pos + 1} de ${s.en.length}${s.es ? ' · con español' : ''}</span></span><span>▶</span></button>`).join('')}` : ''}
      <button class="boton" id="s-fr">⭐ Mis frases guardadas (${lista('frases', []).length})</button>
      <p class="suave chico">Usa solo videos y subtítulos que tengas derecho a ver. Se recuerdan tus 3 últimos (el video hay que volver a elegirlo cada vez).</p>`, { menu: 'practicar' });
    en('#s-ok', async () => {
      const fen = $('#s-en').files[0]; if (!fen) return aviso('Elige el archivo de subtítulos en inglés.');
      const lin = L.leerSubtitulos(await fen.text()); if (!lin.length) return aviso('Ese archivo no tiene subtítulos válidos (.srt o .vtt).');
      const fes = $('#s-es').files[0], les = fes ? L.leerSubtitulos(await fes.text()) : [], fv = $('#s-vid').files[0];
      const s = { id: 's' + ahora(), nombre: $('#s-nom').value.trim() || (fv || fen).name.replace(/\.[^.]+$/, ''), en: lin, es: les.length ? les : null, pos: 0, f: ahora() };
      ss.unshift(s); ss.splice(3); guardar();
      if (fv) { if (VIDEO.url) URL.revokeObjectURL(VIDEO.url); VIDEO = { id: s.id, url: URL.createObjectURL(fv) }; }
      ir('ver', { id: s.id, plan: arg.plan });
    });
    en('[data-k]', b => ir('ver', { id: ss[+b.dataset.k].id, plan: arg.plan }));
    en('#s-fr', () => ir('frases'));
  };
  PANT.ver = arg => {
    const s = lista('series', []).find(x => x.id === arg.id); if (!s) return atras();
    const conVideo = VIDEO.id === s.id, ls = s.en, mia = pila[pila.length - 1], vivo = () => pila[pila.length - 1] === mia;
    let cur = -1, auto = true, verEs = true, vel = 1, pausado = -1, corrida = 0;
    vista(s.nombre, `${conVideo ? '<video id="vid" class="video" playsinline controls></video>' : '<div class="caja centro chico"><p>🎧 Sin video: la app lee cada línea con su voz.</p><label class="boton" style="margin:0">🎬 Elegir el video<input type="file" id="v-file" accept="video/*,audio/*" hidden></label></div>'}
      <div class="caja subs"><div id="sub-en" class="lectura sub-en"></div><div id="sub-es" class="suave sub-es"></div></div>
      <div class="controles"><button class="icono" id="c-ant" aria-label="Línea anterior">⏮</button><button class="icono" id="c-rep" aria-label="Repetir línea">🔁</button><button class="icono grande-btn" id="c-play" aria-label="Reproducir o pausar">▶</button><button class="icono" id="c-sig" aria-label="Línea siguiente">⏭</button></div>
      <div class="chips"><button class="chip si" id="c-auto">⏸ Pausa en cada línea</button>${s.es ? '<button class="chip si" id="c-es">🇪🇸 Español</button>' : ''}<button class="chip" id="c-vel">Velocidad 1×</button></div>
      <button class="boton" id="c-guardar">⭐ Guardar esta frase</button>
      ${arg.plan ? '<button class="boton primario" id="c-fin">✓ Terminé por hoy</button>' : ''}
      <h3>Todas las líneas</h3><div class="lineas">${ls.map((l, k) => `<button class="linea" data-l="${k}"><span class="suave chico">${fmt(l.ini)}</span> ${esc(l.txt)}</button>`).join('')}</div>`, { menu: 'practicar' });
    const vid = $('#vid');
    const tradDe = k => s.es ? (L.solapada(ls[k], s.es) || {}).txt || '' : '';
    function mostrar(k) {
      if (k === cur || k < 0 || k >= ls.length) return;
      cur = k; s.pos = k; guardar();
      $('#sub-en').innerHTML = marcar(ls[k].txt, () => '');
      $('#sub-es').textContent = verEs ? tradDe(k) : '';
      $('#sub-en').querySelectorAll('.w').forEach(w => w.addEventListener('click', () => { if (vid) vid.pause(); else { corrida++; Nativo.callar(); } globoPalabra(w.dataset.w, ls[k].txt); }));
      app.querySelectorAll('.linea.act').forEach(x => x.classList.remove('act'));
      const li = app.querySelector(`[data-l="${k}"]`); if (li) { li.classList.add('act'); li.scrollIntoView({ block: 'nearest' }); }
    }
    async function leer(k) { // sin video: voz del sistema; con «pausa en cada línea» lee una sola
      const yo = ++corrida; $('#c-play').textContent = '⏸';
      for (; k < ls.length && yo === corrida && vivo(); k++) {
        mostrar(k); ultimaAccion = ahora();
        if (!(await Nativo.hablar(ls[k].txt, { acento: P.acento, vel })) || auto) break;
      }
      if (yo === corrida && vivo()) $('#c-play').textContent = '▶';
    }
    function irA(k) {
      k = Math.max(0, Math.min(ls.length - 1, k)); mostrar(k);
      if (vid) { vid.currentTime = ls[k].ini + 0.01; pausado = -1; vid.play().catch(() => {}); } else { Nativo.callar(); leer(k); }
    }
    if (vid) {
      vid.src = VIDEO.url;
      vid.addEventListener('loadedmetadata', () => { if (s.pos) vid.currentTime = ls[s.pos].ini; }, { once: true });
      vid.addEventListener('timeupdate', () => {
        const t = vid.currentTime; ultimaAccion = ahora();
        if (auto && cur >= 0 && pausado !== cur && !vid.paused && t >= ls[cur].fin - 0.05 && t < ls[cur].fin + 1) { vid.pause(); pausado = cur; return; }
        let k = -1; for (let j = 0; j < ls.length && ls[j].ini <= t + 0.05; j++) k = j;
        if (k >= 0) mostrar(k);
      });
      vid.addEventListener('play', () => { $('#c-play').textContent = '⏸'; });
      vid.addEventListener('pause', () => { $('#c-play').textContent = '▶'; });
    }
    en('#v-file', inp => { const f = inp.files[0]; if (!f) return; if (VIDEO.url) URL.revokeObjectURL(VIDEO.url); VIDEO = { id: s.id, url: URL.createObjectURL(f) }; reemplazar('ver', arg); }, 'change');
    en('#c-play', () => { if (vid) return vid.paused ? vid.play().catch(() => {}) : vid.pause(); if ($('#c-play').textContent === '⏸') { corrida++; Nativo.callar(); $('#c-play').textContent = '▶'; } else leer(Math.max(cur, 0)); });
    en('#c-ant', () => irA(cur - 1)); en('#c-sig', () => irA(cur + 1)); en('#c-rep', () => irA(cur));
    en('#c-auto', b => { auto = !auto; b.classList.toggle('si', auto); });
    en('#c-es', b => { verEs = !verEs; b.classList.toggle('si', verEs); $('#sub-es').textContent = verEs && cur >= 0 ? tradDe(cur) : ''; });
    en('#c-vel', b => { vel = vel === 1 ? 0.75 : vel === 0.75 ? 0.5 : 1; b.textContent = `Velocidad ${vel}×`; if (vid) vid.playbackRate = vel; });
    en('#c-guardar', () => {
      if (cur < 0) return aviso('Primero reproduce una línea.');
      const fr = lista('frases', []);
      if (!fr.some(x => x.en === ls[cur].txt)) { fr.unshift({ en: ls[cur].txt, es: tradDe(cur), de: s.nombre, f: ahora() }); guardar(); }
      aviso('⭐ Frase guardada: la practicarás en Manos libres');
    });
    en('#c-fin', () => { if (vid) vid.pause(); pasoHecho(arg.plan); });
    en('.linea', b => irA(+b.dataset.l));
    mostrar(Math.min(s.pos || 0, ls.length - 1));
  };
  PANT.frases = () => {
    const fr = lista('frases', []);
    vista('Mis frases', fr.length ? `<p class="suave chico">Frases que guardaste de series y llamadas. Se practican en Manos libres (las que tienen traducción).</p>
      ${fr.map((f, k) => `<div class="caja fila"><div><b>${esc(f.en)}</b>${f.es ? `<div class="suave chico">${esc(f.es)}</div>` : ''}<div class="suave chico">${esc(f.de || '')}</div></div><div style="flex:0 0 auto">${botonVoz(f.en)}<button class="icono" data-x="${k}" aria-label="Quitar frase">🗑</button></div></div>`).join('')}
      <button class="boton primario" id="f-manos">🎧 Practicar en manos libres</button>` : '<div class="centro"><div class="grande">⭐</div><p>Todavía no tienes frases. Guárdalas mientras ves una serie o al terminar una llamada.</p></div>', { menu: 'practicar' });
    enlazarVoz();
    en('[data-x]', b => { fr.splice(+b.dataset.x, 1); guardar(); pintar(); });
    en('#f-manos', () => ir('manos', { fuente: 'frases' }));
  };

  // --- Manos libres: recuerdo graduado (español -> pausa para decirlo -> modelo en inglés) ---
  PANT.manos = arg => {
    arg = arg || {};
    const fr = lista('frases', []).filter(f => f.es);
    const mazo = palabrasEnEstudio().filter(p => p.ej && p.ej_es && p.ej.split(' ').length <= 14).map(p => ({ en: p.ej, es: p.ej_es }));
    let fuente = arg.fuente || (fr.length >= 4 ? 'frases' : 'mazo'), verTexto = true, micro = false;
    vista('Manos libres', `<div class="caja centro"><div class="grande">🎧</div><p><b>Escucha, responde en voz alta y comprueba.</b></p><p class="suave chico">Oirás una frase en español: di en voz alta cómo se dice en inglés antes de que la app te dé la respuesta. Cada frase vuelve varias veces, cada vez más espaciada. Puedes usar audífonos y no mirar la pantalla.</p></div>
      <label>¿Qué frases?</label><div class="chips" id="m-f"><button class="chip" data-f="mazo">De mis palabras (${mazo.length})</button><button class="chip" data-f="frases">Mis frases guardadas (${fr.length})</button></div>
      <div class="chips"><button class="chip si" id="m-txt">👀 Mostrar el inglés al presentarla</button><button class="chip" id="m-mic" hidden>🎤 Comprobar con micrófono</button></div>
      <button class="boton primario" id="m-ir">▶ Empezar (8 frases · unos 6 minutos)</button>`, { menu: 'practicar' });
    const marcarF = () => app.querySelectorAll('#m-f .chip').forEach(c => c.classList.toggle('si', c.dataset.f === fuente));
    marcarF();
    Nativo.hayReconocimiento().then(v => { const b = $('#m-mic'); if (v && b) b.hidden = false; });
    en('#m-f [data-f]', b => { fuente = b.dataset.f; marcarF(); });
    en('#m-txt', b => { verTexto = !verTexto; b.classList.toggle('si', verTexto); });
    en('#m-mic', b => { micro = !micro; b.classList.toggle('si', micro); });
    en('#m-ir', () => {
      const base = fuente === 'frases' ? fr : mazo;
      if (base.length < 2) return aviso(fuente === 'frases' ? 'Guarda al menos 2 frases con traducción, o usa «De mis palabras».' : 'Aprende algunas palabras primero.');
      sesionManos(L.mezclar(base).slice(0, 8), { verTexto, micro }, arg.plan);
    });
  };
  function sesionManos(items, op, plan) {
    const seq = L.secuenciaRecuerdo(items.length), mia = pila[pila.length - 1], vivo = () => pila[pila.length - 1] === mia;
    let pausa = false, saltar = false;
    vista('Manos libres', `<div class="barra-prog"><div id="m-bar" style="width:0"></div></div>
      <div class="caja centro manos"><p class="suave chico" id="m-fase"></p><div class="palabra" id="m-es"></div><div class="manos-en" id="m-en"></div><div id="m-dicho"></div></div>
      <div class="controles"><button class="icono grande-btn" id="m-pausa" aria-label="Pausar">⏸</button><button class="icono" id="m-sig" aria-label="Saltar">⏭</button></div>
      <button class="boton" id="m-salir">Terminar</button>`, { menu: 'practicar' });
    const alternar = () => { pausa = !pausa; if (pausa) Nativo.callar(); const b = $('#m-pausa'); if (b) b.textContent = pausa ? '▶' : '⏸'; };
    const siguiente = () => { saltar = true; Nativo.callar(); };
    en('#m-pausa', alternar); en('#m-sig', siguiente); en('#m-salir', () => atras());
    try { if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Ciguapp · Manos libres' }); navigator.mediaSession.setActionHandler('pause', alternar); navigator.mediaSession.setActionHandler('play', alternar); navigator.mediaSession.setActionHandler('nexttrack', siguiente); } } catch (e) { /* opcional */ }
    const esperar = async ms => { for (let t = 0; vivo() && !saltar && t < ms;) { await sleep(100); if (!pausa) t += 100; } };
    const decir = async (t, o) => { while (vivo() && !saltar) { while (pausa && vivo()) await sleep(150); ultimaAccion = ahora(); if (await Nativo.hablar(t, o) || !pausa) return; } };
    const pon = (id, t) => { const el = $('#' + id); if (el) el.textContent = t; };
    (async () => {
      for (let p = 0; p < seq.length && vivo(); p++) {
        saltar = false;
        const e = seq[p], it = items[e.i], bar = $('#m-bar');
        if (bar) bar.style.width = p / seq.length * 100 + '%';
        pon('m-es', it.es); pon('m-en', ''); const md = $('#m-dicho'); if (md) md.innerHTML = '';
        if (e.k === 0) {
          pon('m-fase', '🆕 Frase nueva: escucha y repite');
          await decir(it.es, ES); await esperar(500);
          if (op.verTexto) pon('m-en', it.en);
          await decir(it.en, { acento: P.acento, vel: 0.8 }); await esperar(1500 + it.en.length * 40);
          pon('m-en', it.en); await decir(it.en, { acento: P.acento, vel: 1 }); await esperar(1200 + it.en.length * 40);
        } else {
          pon('m-fase', '🧠 ¿Cómo se dice en inglés? Dilo en voz alta');
          await decir(it.es, ES);
          if (op.micro && vivo() && !saltar) {
            pon('m-fase', '🎤 Dilo ahora…');
            const d = await Nativo.reconocer(P.acento);
            if (d && vivo()) { const r = L.compararPalabras(it.en, d); const el = $('#m-dicho'); if (el) el.innerHTML = r.map(x => `<span class="palabra-dicha ${x.ok ? 'ok' : 'no'}">${esc(x.w)}</span>`).join(' '); registrar('escucha', L.parecido(it.en, d) >= 0.7); }
          } else { await esperar(2500 + it.en.length * 60); registrar('escucha', true); }
          pon('m-en', it.en); await decir(it.en, { acento: P.acento, vel: 1 }); await esperar(1200);
        }
      }
      if (!vivo()) return;
      guardar();
      vista('Manos libres', `<div class="centro"><div class="grande">🎧</div><h2>¡Sesión terminada!</h2><p>Practicaste ${items.length} frases, ${seq.length} veces en total.</p></div>
        <button class="boton primario" id="ok">Continuar</button><button class="boton" id="otra">Otra sesión</button>`, { menu: 'practicar' });
      en('#ok', () => { if (!pasoHecho(plan)) atras(); }); en('#otra', () => reemplazar('manos', {}));
    })();
  }

  // --- Llamadas simuladas: te contestan con voz; respondes hablando o escribiendo ---
  PANT.llamadas = () => {
    const h = lista('llamadasHechas', {}), xs = K.llamadas || [];
    vista('Llamadas', `<div class="caja"><p><b>📞 Conversaciones como llamadas reales.</b></p><p class="suave chico">Te contestan con voz. Respondes hablando (si tu navegador reconoce la voz) o escribiendo. Si te trabas, toca 💡 Ayuda.</p></div>
      ${L.NIVELES.map(n => { const ys = xs.filter(c => c.nivel === n); return ys.length ? `<h3>${n}${n === P.nivel ? ' · tu nivel' : ''}</h3>${ys.map(c => `<button class="lista-item" data-c="${esc(c.id)}"><span><span class="avatar-chico">${esc(c.avatar || '📞')}</span> <b>${esc(c.titulo)}</b><br><span class="suave chico">${esc(c.quien || '')}</span></span><span>${h[c.id] ? `✓ ${h[c.id].ok}/${h[c.id].n}` : '▶'}</span></button>`).join('')}` : ''; }).join('') || '<p class="suave">Todavía no hay llamadas.</p>'}`, { menu: 'practicar' });
    en('[data-c]', b => ir('llamada', { id: b.dataset.c }));
  };
  PANT.llamada = arg => {
    const c = (K.llamadas || []).find(x => x.id === arg.id); if (!c) return atras();
    const mia = pila[pila.length - 1], vivo = () => pila[pila.length - 1] === mia, ELLA = { acento: P.acento, voz: 1, tono: 1.05 };
    let subt = true, recOk = false;
    Nativo.hayReconocimiento().then(v => { recOk = v; });
    vista('Llamada', `<div class="llamada timbre"><div class="avatar-grande pulso" aria-hidden="true">${esc(c.avatar || '📞')}</div><h2>${esc(c.quien || c.titulo)}</h2><p class="suave">${esc(c.titulo)} · ${esc(c.nivel)}</p><p class="chico">${esc(c.contexto || '')}</p>
      <div class="chips" style="justify-content:center"><button class="chip si" id="l-sub">💬 Ver lo que dice</button></div>
      <div class="llamar"><button class="redondo rojo" id="l-no" aria-label="Colgar">✕</button><button class="redondo verde" id="l-si" aria-label="Contestar">📞</button></div></div>`, { menu: 'practicar' });
    en('#l-sub', b => { subt = !subt; b.classList.toggle('si', subt); });
    en('#l-no', () => atras());
    en('#l-si', () => enLlamada());
    function enLlamada() {
      const t0 = ahora(), dichos = []; let i = 0, ok = 0, fallos = 0, ayudado = false, terminado = false, vistos = 0;
      vista('Llamada', `<div class="llamada"><div class="llamada-cab"><span class="avatar-chico" aria-hidden="true">${esc(c.avatar || '📞')}</span><div style="flex:1"><b>${esc(c.quien || '')}</b><div class="suave chico" id="l-t">0:00</div></div><button class="redondo rojo chico-btn" id="l-colgar" aria-label="Colgar">✕</button></div>
        <div class="chat" id="chat"></div><div id="l-ctrl"></div></div>`, { menu: 'practicar' });
      const tick = setInterval(() => { if (!vivo() || terminado) return clearInterval(tick); const el = $('#l-t'); if (el) el.textContent = fmt((ahora() - t0) / 1000); ultimaAccion = ahora(); }, 1000);
      en('#l-colgar', () => { Nativo.callar(); fin(); });
      const burbuja = (cl, html) => { const d = document.createElement('div'); d.className = 'burbuja ' + cl; d.innerHTML = html; $('#chat').appendChild(d); d.scrollIntoView({ block: 'end', behavior: 'smooth' }); return d; };
      async function turno() {
        if (!vivo() || terminado) return;
        if (i >= c.turnos.length) { $('#l-ctrl').innerHTML = ''; if (c.cierre) { burbuja('ella', esc(c.cierre)); await Nativo.hablar(c.cierre, ELLA); } return fin(); }
        const u = c.turnos[i]; fallos = 0; ayudado = false; vistos++;
        const b = burbuja('ella', `<span class="dice ${subt ? '' : 'oculto'}">${marcar(u.dice, () => '')}</span>${u.dice_es ? `<div class="trad-l suave chico" hidden>${esc(u.dice_es)}</div>` : ''}`);
        b.addEventListener('click', () => b.querySelector('.dice').classList.remove('oculto'));
        b.querySelectorAll('.w').forEach(w => w.addEventListener('click', ev => { if (b.querySelector('.dice.oculto')) return; ev.stopPropagation(); globoPalabra(w.dataset.w, u.dice); }));
        controles(u, b);
        await Nativo.hablar(u.dice, ELLA);
      }
      function controles(u, b) {
        $('#l-ctrl').innerHTML = `<div class="fila">${recOk ? '<button class="boton primario" id="l-mic">🎤 Hablar</button>' : ''}<button class="boton ${recOk ? '' : 'primario'}" id="l-esc">⌨️ Escribir</button></div>
          <div class="fila"><button class="boton" id="l-rep">🔁 Repetir</button><button class="boton" id="l-es">🇪🇸 Traducir</button><button class="boton" id="l-ayuda">💡 Ayuda</button></div><div id="l-extra"></div>`;
        $('#l-rep').onclick = () => Nativo.hablar(u.dice, ELLA);
        $('#l-es').onclick = () => { b.querySelector('.dice').classList.remove('oculto'); const t = b.querySelector('.trad-l'); if (t) t.hidden = !t.hidden; else aviso('Esta línea no tiene traducción.'); };
        $('#l-ayuda').onclick = () => ayuda(u);
        $('#l-esc').onclick = () => {
          $('#l-extra').innerHTML = '<form id="l-f" class="fila"><input id="l-in" autocomplete="off" autocapitalize="off" placeholder="Escribe tu respuesta en inglés" aria-label="Tu respuesta"><button class="boton primario" style="flex:0 0 96px;margin:4px 0 12px">Enviar</button></form>';
          $('#l-in').focus();
          $('#l-f').onsubmit = ev => { ev.preventDefault(); const v = $('#l-in').value.trim(); if (v) responder(u, v); };
        };
        const mic = $('#l-mic');
        if (mic) mic.onclick = async () => {
          mic.disabled = true; mic.textContent = '🎤 Te escucho…'; Nativo.callar();
          const d = await Nativo.reconocer(P.acento);
          if (!vivo() || terminado) return;
          mic.disabled = false; mic.textContent = '🎤 Hablar';
          if (d) responder(u, d); else aviso('No te escuché. Prueba otra vez o escribe.');
        };
      }
      function ayuda(u) {
        ayudado = true;
        $('#l-extra').innerHTML = `<p class="suave chico">💡 ${esc(u.pista || 'Puedes decir:')}</p>${u.respuestas.map((r, k) => `<button class="opcion" data-r="${k}"><b>${esc(r.en)}</b>${r.es ? `<br><span class="suave chico">${esc(r.es)}</span>` : ''}</button>`).join('')}<p class="suave chico">Toca una vez para escucharla y dila tú. Tócala otra vez para usarla.</p>`;
        $('#l-extra').querySelectorAll('[data-r]').forEach(x => { let veces = 0; x.onclick = () => { const r = u.respuestas[+x.dataset.r]; if (++veces >= 2) return responder(u, r.en); Nativo.hablar(r.en, { acento: P.acento, vel: 0.9 }); }; });
      }
      function responder(u, texto) {
        if (terminado) return;
        const m = L.mejorRespuesta(texto, u.respuestas), bien = m.s >= 0.6, r = u.respuestas[m.k];
        burbuja('yo ' + (bien ? 'bien' : 'mal'), `${esc(texto)}${bien ? ' ✓' : ''}`); dichos.push(texto);
        registrar('conversacion', bien && !ayudado);
        if (bien) { // con ramas: la respuesta elegida decide el paso siguiente (va) y el personaje reacciona (responde)
          if (!ayudado) ok++; $('#l-ctrl').innerHTML = '';
          const sig = r.va === 'fin' ? c.turnos.length : r.va ? c.turnos.findIndex(t => t.id === r.va) : i + 1;
          i = sig < 0 ? i + 1 : sig;
          if (r.responde) setTimeout(async () => { if (!vivo() || terminado) return; burbuja('ella', `${esc(r.responde)}${r.responde_es ? `<div class="suave chico">${esc(r.responde_es)}</div>` : ''}`); await Nativo.hablar(r.responde, ELLA); turno(); }, 500);
          else setTimeout(turno, 700);
          return;
        }
        fallos++;
        burbuja('nota', fallos >= 2 ? 'Mira estas ideas 👇' : `Casi. ${esc(u.pista || 'Intenta decirlo de otra forma.')}`);
        if (fallos >= 2) ayuda(u);
      }
      function fin() {
        if (terminado || !vivo()) return; terminado = true; clearInterval(tick);
        const n = Math.max(1, vistos), h = lista('llamadasHechas', {}); h[c.id] = { ok, n, f: ahora() }; guardar();
        const errs = L.erroresTipicos(dichos), pal = dichos.join(' ').split(/\s+/).filter(Boolean).length, ramas = c.turnos.some(t => t.respuestas.some(r => r.va || r.responde));
        vista('Llamada terminada', `<div class="centro"><div class="grande">${ok / n >= 0.7 ? '🌟' : '📞'}</div><h2>${ok} de ${n} respuestas sin ayuda</h2><p>Duración: ${fmt((ahora() - t0) / 1000)} · ${pal} palabras tuyas</p><p class="suave">${ok / n >= 0.7 ? '¡Excelente conversación!' : 'Repite la llamada: cada vez te saldrá más fácil.'}${ramas ? ' Esta llamada cambia según lo que respondas: prueba otras respuestas.' : ''}</p></div>
          ${errs.length ? `<h3>Para mejorar</h3>${errs.map(e => `<div class="caja error-nota"><p class="mal-texto">✗ ${esc(e.dijiste)}</p><p class="bien-texto">✓ ${esc(e.mejor)}</p><p class="suave chico">${esc(e.regla)}</p></div>`).join('')}<button class="boton" id="cuad">📒 Anotar en mi cuaderno de errores</button>` : ''}
          <button class="boton primario" id="ok">Continuar</button><button class="boton" id="otra">Repetir llamada</button>`, { menu: 'practicar' });
        en('#cuad', b => { const cu = P.cuaderno = P.cuaderno || []; errs.forEach(e => { if (!cu.some(x => x.t === e.dijiste && x.c === e.mejor)) cu.unshift({ f: ahora(), p: 'En la llamada «' + c.titulo + '» dijiste:', t: e.dijiste, c: e.mejor, x: e.regla, en: '', n: 1 }); }); cu.length = Math.min(cu.length, 150); guardar(); b.disabled = true; b.textContent = '✅ Anotado en tu cuaderno'; });
        en('#ok', () => { if (!pasoHecho(arg.plan)) atras(); }); en('#otra', () => reemplazar('llamada', { id: c.id }));
      }
      turno();
    }
  };

  // --- Corrige el error: toca la palabra incorrecta ---
  PANT.corregir = arg => {
    arg = arg || {};
    const pool = (K.errores || []).filter(nivelOk); if (!pool.length) { aviso('Todavía no hay ejercicios de este tipo.'); return atras(); }
    const ronda = L.mezclar(pool).slice(0, 10); let i = 0, ok = 0;
    const paso = () => {
      if (i >= ronda.length) {
        P.corregidos = (P.corregidos || 0) + ok; guardar();
        vista('Corrige el error', `<div class="centro"><div class="grande">${ok / ronda.length >= 0.7 ? '🏆' : '💪'}</div><h2>${ok} de ${ronda.length}</h2><p>${ok / ronda.length >= 0.7 ? '¡Tienes buen ojo!' : 'Estos errores son muy comunes: repítelo otro día.'}</p></div>
          <button class="boton primario" id="ok">Continuar</button><button class="boton" id="otra">Otra ronda</button>`, { menu: 'practicar' });
        if (ok / ronda.length >= 0.7) Coti.celebrar();
        en('#ok', () => { if (!pasoHecho(arg.plan)) atras(); }); en('#otra', () => reemplazar('corregir', {}));
        return;
      }
      const e = ronda[i], { tokens, malos } = L.tokensError(e.mal, e.error); let intentos = 0;
      vista('Corrige el error', `<div class="barra-prog"><div style="width:${i / ronda.length * 100}%"></div></div><p class="suave chico">${i + 1} de ${ronda.length} · ${esc(e.nivel)}</p>
        <h2>🧩 Toca la palabra que está mal</h2><div class="ficha-palabra tokens">${tokens.map((t, k) => `<button data-t="${k}">${esc(t)}</button>`).join('')}</div><div id="r"></div>`, { menu: 'practicar' });
      en('[data-t]', b => {
        const bien = malos.includes(+b.dataset.t);
        if (!bien && ++intentos < 2) { b.classList.add('mal-t'); b.disabled = true; aviso('Esa no. Busca otra.'); return; }
        if (bien && !intentos) ok++;
        registrar('gramatica', bien && !intentos);
        app.querySelectorAll('[data-t]').forEach(x => { x.disabled = true; if (malos.includes(+x.dataset.t)) x.classList.add('error-t'); });
        $('#r').innerHTML = `<div class="respuesta ${bien ? 'bien' : 'mal'}"><b>${bien ? '¡Bien visto!' : 'El error estaba aquí'}</b><p>✅ ${esc(e.bien)} ${botonVoz(e.bien)}</p>${e.exp ? `<p class="chico">${esc(e.exp)}</p>` : ''}</div><button class="boton primario" id="sig">Continuar</button>`;
        enlazarVoz($('#r')); voz(e.bien); en('#sig', () => { i++; paso(); });
      });
    };
    paso();
  };

  // --- Historias con voces: diálogos de la biblioteca, cada personaje con su voz ---
  PANT.voces = () => {
    const xs = K.textos.filter(esDialogo);
    vista('Historias con voces', `<div class="caja"><p><b>🎭 Diálogos leídos con una voz para cada personaje.</b></p><p class="suave chico">Toca ▶ Escuchar. Mantén presionada una línea para oírla sola y toca una palabra para traducirla. Si tu equipo tiene varias voces en inglés, cada personaje suena distinto.</p></div>
      ${L.NIVELES.map(n => { const ys = xs.filter(t => t.nivel === n); return ys.length ? `<h3>${n}</h3>${ys.map(t => `<button class="lista-item" data-t="${esc(t.id)}"><span><b>${esc(t.titulo)}</b><br><span class="suave chico">${esc(t.titulo_es || '')}</span></span><span>${P.leidos[t.id] ? '✓' : '▶'}</span></button>`).join('')}` : ''; }).join('') || '<p class="suave">Todavía no hay diálogos.</p>'}`, { menu: 'practicar' });
    en('[data-t]', b => ir('leer', { id: b.dataset.t }));
  };

  // ---------- Progreso ----------
  function logros() {
    const d = dominadas(), rm = Math.max(P.rachaMax || 0, L.racha(P.dias, P.meta, hoy())), lei = Object.keys(P.leidos).length, gr = K.lecciones.filter(l => leccionHecha(l.id)).length;
    return [['📗', '100 palabras', d >= 100], ['📘', '500 palabras', d >= 500], ['📕', '1 000 palabras', d >= 1000], ['🔥', 'Racha de 7', rm >= 7], ['🔥', 'Racha de 30', rm >= 30], ['🏅', 'Racha de 100', rm >= 100],
      ['📖', 'Primera lectura', lei >= 1], ['📚', '10 lecturas', lei >= 10], ['✏️', '10 reglas', gr >= 10], ['⏱', '20 contra reloj', (P.mejorReloj || 0) >= 20],
      ['📞', 'Primera llamada', Object.keys(lista('llamadasHechas', {})).length >= 1], ['☎️', '10 llamadas', Object.keys(lista('llamadasHechas', {})).length >= 10],
      ['🎬', 'Primera serie', lista('series', []).length >= 1], ['⭐', '20 frases', lista('frases', []).length >= 20], ['🧩', '50 errores corregidos', (P.corregidos || 0) >= 50]];
  }
  PANT.progreso = () => {
    const r = L.racha(P.dias, P.meta, hoy()); P.rachaMax = Math.max(P.rachaMax || 0, r);
    const dias7 = [...Array(7)].map((_, k) => L.menosDias(hoy(), 6 - k)), max7 = Math.max(P.meta * 60, ...dias7.map(f => P.dias[f] || 0));
    const sumar = n => Math.round([...Array(n)].reduce((s, _, k) => s + (P.dias[L.menosDias(hoy(), k)] || 0), 0) / 60);
    const desde = L.menosDias(hoy(), 30), h30 = P.hist.filter(x => x.f >= desde);
    const habs = [['vocabulario', 'Vocabulario'], ['gramatica', 'Gramática'], ['escucha', 'Escucha'], ['lectura', 'Lectura'], ['escritura', 'Escritura'], ['pronunciacion', 'Pronunciación'], ['conversacion', 'Conversación']];
    const enNivel = VOCAB.filter(p => p.nivel === P.nivel), domNivel = enNivel.filter(p => { const t = P.tarjetas[p.en.toLowerCase()]; return t && L.dominada(t); }).length;
    const semanas = 26, inicio = L.menosDias(hoy(), semanas * 7 - 1 + ((new Date().getDay() + 6) % 7) - 6);
    const celdas = [...Array(semanas * 7)].map((_, k) => { const f = L.menosDias(inicio, -k); const s = P.dias[f] || 0; return f > hoy() ? '<i style="visibility:hidden"></i>' : `<i class="${s >= P.meta * 60 ? 'n2' : s > 0 ? 'n1' : ''}" title="${f}"></i>`; }).join('');
    vista('Progreso', `<div class="rejilla" style="margin-bottom:12px">
        <div class="caja centro" style="margin:0"><div class="dato">${dominadas()}</div><span class="suave chico">palabras dominadas</span></div>
        <div class="caja centro" style="margin:0"><div class="dato">🔥 ${r}</div><span class="suave chico">racha · récord ${P.rachaMax}</span></div></div>
      <div class="caja"><b>Nivel ${esc(P.nivel)}</b> <span class="suave chico">${enNivel.length ? Math.round(domNivel / enNivel.length * 100) : 0} % de las palabras del nivel dominadas</span>
        <div class="medidor"><div style="width:${enNivel.length ? domNivel / enNivel.length * 100 : 0}%"></div></div>
        ${L.NIVELES.map(n => { const ws = VOCAB.filter(p => p.nivel === n), dm = ws.filter(p => { const t = P.tarjetas[p.en.toLowerCase()]; return t && L.dominada(t); }).length; return `<div class="fila chico"><span style="flex:0 0 32px">${n}</span><div class="medidor" style="margin:4px 0"><div style="width:${ws.length ? dm / ws.length * 100 : 0}%"></div></div><span style="flex:0 0 64px;text-align:right">${dm}/${ws.length}</span></div>`; }).join('')}</div>
      <div class="caja"><b>Minutos por día</b> <span class="suave chico">semana: ${sumar(7)} min · mes: ${sumar(30)} min</span>
        <div class="barras" style="margin-top:10px">${dias7.map(f => `<div><i style="height:${(P.dias[f] || 0) / max7 * 100}%"></i>${'DLMMJVS'[new Date(f + 'T12:00').getDay()]}</div>`).join('')}</div></div>
      <div class="caja"><b>Aciertos por habilidad</b> <span class="suave chico">últimos 30 días</span><div style="height:8px"></div>
        ${habs.map(([k, n]) => { const xs = h30.filter(x => x.h === k), p = xs.length ? Math.round(xs.filter(x => x.ok).length / xs.length * 100) : null; return `<div class="fila chico"><span style="flex:0 0 110px">${n}</span><div class="medidor" style="margin:4px 0"><div style="width:${p || 0}%"></div></div><span style="flex:0 0 48px;text-align:right">${p == null ? '—' : p + ' %'}</span></div>`; }).join('')}</div>
      <div class="caja"><b>Días practicados</b><div style="height:8px"></div><div class="calor">${celdas}</div></div>
      <h3>Logros</h3><div class="logros">${logros().map(([i, t, ok]) => `<div class="logro ${ok ? 'si' : ''}"><b>${i}</b>${esc(t)}</div>`).join('')}</div>`, { menu: 'progreso' });
    guardar();
  };

  // ---------- Ajustes ----------
  PANT.ajustes = () => {
    const sel = (id, ops, v) => `<select id="${id}">${ops.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    vista('Ajustes', `<h3>Perfil</h3><label for="a-nom">Nombre</label><input id="a-nom" value="${esc(P.nombre)}" maxlength="30">
      <label>Avatar</label><div class="chips" id="a-av">${AVATARES.map(a => `<button class="chip ${a === P.avatar ? 'si' : ''}" data-a="${a}" style="font-size:1.3rem">${a}</button>`).join('')}</div>
      <label for="a-modo">Tipo de perfil</label>${sel('a-modo', [['adulto', 'Joven o adulto (13+)'], ['nino', 'Niño o niña']], P.modo || 'adulto')}
      <label for="a-niv">Nivel</label>${sel('a-niv', L.NIVELES.map(n => [n, n]), P.nivel)}
      <label for="a-meta">Meta diaria</label>${sel('a-meta', [5, 10, 15, 20].map(m => [m, m + ' minutos']), P.meta)}
      <label>Intereses</label><div class="chips" id="a-in">${INTERESES.map(t => `<button class="chip ${P.intereses.includes(t) ? 'si' : ''}" data-i="${t}">${t}</button>`).join('')}</div>
      <button class="boton" id="a-pin">Cambiar PIN</button>
      ${P.modo !== 'nino' && FAM ? '<button class="boton" id="a-fam">👨‍👩‍👧 Familia: perfiles de mis niños</button>' : ''}
      ${P.modo !== 'nino' ? '<h3>Inteligencia artificial</h3><button class="boton" id="a-ias">🤖 Mis IAs (conversar sin guion, gratis)</button>' : ''}
      <h3>Estudio</h3><label for="a-nue">Palabras nuevas por día</label><input id="a-nue" type="number" min="0" max="50" value="${P.nuevasDia}">
      <label for="a-rep">Repasos máximos por día</label><input id="a-rep" type="number" min="10" max="500" value="${P.repasosMax}">
      <label>Tipos de tarjeta</label><div class="chips" id="a-mod">${[['en-es', 'Inglés → español'], ['es-en', 'Español → inglés'], ['escuchar', 'Escuchar']].map(([k, t]) => `<button class="chip ${P.modos.includes(k) ? 'si' : ''}" data-m="${k}">${t}</button>`).join('')}</div>
      <label>Caminos en el plan diario <span class="suave chico">(uno distinto cada día, desde mañana)</span></label><div class="chips" id="a-cam">${CAMINOS.filter(c => CAMINOS_PLAN.includes(c.id)).map(c => `<button class="chip ${(P.caminos || CAMINOS_PLAN).includes(c.id) ? 'si' : ''}" data-c="${c.id}">${c.e} ${c.t}</button>`).join('')}</div>
      <h3>Voz</h3><label for="a-ac">Acento</label>${sel('a-ac', [['en-US', 'Estados Unidos'], ['en-GB', 'Reino Unido']], P.acento)}
      <label for="a-vel">Velocidad</label>${sel('a-vel', [[0.6, 'Lenta (0.6×)'], [0.8, 'Media (0.8×)'], [1, 'Normal (1×)']], P.vel)}
      <button class="boton" id="a-voces">⬇️ Guardar las voces humanas para usar sin internet (${(self.VOCES || []).length} grabaciones, unos ${Math.round((self.VOCES || []).length * 15 / 1024)} MB)</button>
      <label><input type="checkbox" id="a-auto" style="width:auto" ${P.autoVoz ? 'checked' : ''}> Leer cada tarjeta en voz alta</label>
      <button class="boton" id="a-probar" style="margin-top:8px">🔊 Probar la voz</button>
      <h3>Pantalla</h3><label for="a-tema">Tema</label>${sel('a-tema', [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']], P.tema)}
      <label><input type="checkbox" id="a-son" style="width:auto" ${P.sonidos !== false ? 'checked' : ''}> Sonidos de Cotí</label>
      <label for="a-let">Tamaño de letra</label>${sel('a-let', [[0.9, 'Pequeña'], [1, 'Normal'], [1.15, 'Grande'], [1.3, 'Muy grande']], P.letra)}
      <h3>Recordatorio</h3>${Nativo.esApk() ? `<label><input type="checkbox" id="a-av-on" style="width:auto" ${P.aviso ? 'checked' : ''}> Avisarme si no he practicado</label>
      <input id="a-hora" type="time" value="${esc(P.aviso || '19:00')}" aria-label="Hora del aviso">` : `<label><input type="checkbox" id="a-avw" style="width:auto" ${P.avisoWeb ? 'checked' : ''}> Avisarme si no he practicado</label>
      <input id="a-hora" type="time" value="${esc(P.aviso || '19:00')}" aria-label="Hora del aviso"><p class="suave chico" id="a-avn"></p>
      <button class="boton" id="a-ics">📅 Agregar a mi calendario (aviso diario seguro)</button>`}
      <h3>Datos y copia de seguridad</h3>
      <p class="suave chico">${Nativo.esApk() ? `Última copia automática: ${P.ultimaCopia ? new Date(P.ultimaCopia).toLocaleDateString('es-DO') : 'ninguna'}. Se guardan en Documentos/MiIngles (las 4 más nuevas).` : `Último respaldo: ${P.ultimaCopia ? new Date(P.ultimaCopia).toLocaleDateString('es-DO') : 'ninguno'}. En la web el archivo va a Descargas; la app te lo recuerda cada semana.`}</p>
      <label><input type="checkbox" id="a-cif" style="width:auto" ${P.cifrar ? 'checked' : ''}> Proteger los respaldos con mi PIN</label>
      <button class="boton primario" id="a-exp" style="margin-top:8px">Exportar respaldo</button>
      <button class="boton" id="a-comp">Compartir respaldo (Drive, WhatsApp, correo)</button>
      <button class="boton" id="a-imp">Importar respaldo</button>
      <button class="boton" id="a-salir">Cambiar de perfil</button>
      <button class="boton peligro" id="a-borrar">Borrar este perfil</button>
      <p class="suave chico centro">Ciguapp v${APP_VERSION} · ${VOCAB.length} palabras · ${K.textos.length} textos · ${K.lecciones.length} reglas · sin internet</p>`, { menu: '', sinAjustes: true });
    const cambio = (id, fn, ev = 'change') => en('#' + id, el => { fn(el); guardar(); aplicarApariencia(); }, ev);
    en('#a-ias', () => ir('misias'));
    en('#a-fam', () => ir('familia'));
    cambio('a-son', el => { P.sonidos = el.checked; if (el.checked) Coti.sonar('bien'); });
    en('#a-voces', async b => {
      b.disabled = true; const ks = self.VOCES || [], c = await caches.open('mi-ingles-voces'); // la misma caché que usa sw.js
      let n = 0;
      for (let i = 0; i < ks.length; i += 8) { // de 8 en 8 para no saturar la conexión
        await Promise.all(ks.slice(i, i + 8).map(async k => { const u = 'voz/' + k + '.mp3'; if (!(await c.match(u))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (e) { /* sin internet: se intenta otro día */ } } n++; }));
        b.textContent = `Guardando voces… ${Math.round(n / ks.length * 100)} %`;
      }
      b.textContent = '✅ Voces guardadas en este equipo'; aviso('Listo: las voces funcionan sin internet');
    });
    cambio('a-nom', el => { if (el.value.trim()) P.nombre = el.value.trim(); }, 'input');
    en('#a-av [data-a]', b => { P.avatar = b.dataset.a; app.querySelectorAll('#a-av .chip').forEach(c => c.classList.toggle('si', c === b)); guardar(); });
    en('#a-modo', async el => { // pasar de niño a adulto pide el PIN del tutor (o el propio si no tiene tutor)
      if (el.value === 'adulto' && P.modo === 'nino') {
        const tu = FAM && await FAM.tutorDe(P), pin = tu ? await pedirPin('Cambiar a perfil de adulto', `Escribe el PIN de ${tu.nombre} (tutor).`) : null;
        const ok = tu ? pin != null && await Cripto.pinCorrecto(pin, tu) : await verificarPin('Cambiar a perfil de adulto');
        if (!ok) { if (tu && pin != null) aviso('PIN incorrecto'); el.value = 'nino'; return; }
      }
      P.modo = el.value; guardar(); aplicarApariencia();
    }, 'change');
    cambio('a-niv', el => { P.nivel = el.value; P.plan = null; });
    cambio('a-meta', el => { P.meta = +el.value; reprogramarAvisos(); });
    en('#a-in [data-i]', b => { b.classList.toggle('si'); P.intereses = [...app.querySelectorAll('#a-in .si')].map(c => c.dataset.i); guardar(); });
    cambio('a-nue', el => { P.nuevasDia = Math.max(0, Math.min(50, +el.value || 0)); });
    cambio('a-rep', el => { P.repasosMax = Math.max(10, Math.min(500, +el.value || 100)); });
    en('#a-mod [data-m]', b => { b.classList.toggle('si'); const m = [...app.querySelectorAll('#a-mod .si')].map(c => c.dataset.m); if (!m.length) { b.classList.add('si'); return; } P.modos = m; guardar(); });
    en('#a-cam [data-c]', b => { b.classList.toggle('si'); const m = [...app.querySelectorAll('#a-cam .si')].map(c => c.dataset.c); if (!m.length) { b.classList.add('si'); return; } P.caminos = m; guardar(); });
    cambio('a-ac', el => { P.acento = el.value; });
    cambio('a-vel', el => { P.vel = +el.value; });
    cambio('a-auto', el => { P.autoVoz = el.checked; });
    en('#a-probar', () => voz('Hello! Practice a little every day and you will improve.'));
    cambio('a-tema', el => { P.tema = el.value; });
    cambio('a-let', el => { P.letra = +el.value; });
    cambio('a-av-on', el => { P.aviso = el.checked ? ($('#a-hora').value || '19:00') : ''; reprogramarAvisos(); });
    cambio('a-hora', el => { if (P.aviso || !Nativo.esApk()) { P.aviso = el.value || '19:00'; reprogramarAvisos(); } });
    const NOTA = { ok: '✅ Cotí te avisará después de esa hora si no has practicado (con la app instalada en la pantalla de inicio).', 'sin-permiso': 'Permite las notificaciones de Ciguapp en tu navegador para recibir el aviso.', 'sin-periodico': 'Este navegador no permite avisos automáticos. Usa «Agregar a mi calendario»: el calendario te avisa todos los días.', off: '' };
    const notaAviso = async pedir => { const n = $('#a-avn'); if (n) n.textContent = NOTA[await avisosWeb(pedir)] || ''; };
    if ($('#a-avw')) notaAviso(false);
    en('#a-avw', async el => { P.avisoWeb = el.checked; if (el.checked && !P.aviso) P.aviso = $('#a-hora').value || '19:00'; guardar(true); notaAviso(true); }, 'change');
    en('#a-ics', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.ics(P.aviso || $('#a-hora').value, P.meta, ahora())], { type: 'text/calendar' })); a.download = 'ciguapp-practica.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); aviso('Abre el archivo para agregarlo a tu calendario'); });
    cambio('a-cif', el => { P.cifrar = el.checked; });
    en('#a-pin', async () => {
      const r = await dialogo('Cambiar PIN', '<form><label>PIN actual</label><input name="a" type="password" inputmode="numeric" class="pin" maxlength="6"><label>PIN nuevo (4 a 6 números)</label><input name="b" type="password" inputmode="numeric" class="pin" maxlength="6"><label>Repite el PIN nuevo</label><input name="c" type="password" inputmode="numeric" class="pin" maxlength="6"></form>', [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Cambiar', clase: 'primario' }]);
      if (r.id !== 'si') return;
      if (!(await Cripto.pinCorrecto(r.valores.a, P))) return aviso('El PIN actual no es correcto');
      if (!/^\d{4,6}$/.test(r.valores.b) || r.valores.b !== r.valores.c) return aviso('El PIN nuevo no es válido o no coincide');
      if (CHARLA) await CHARLA.recifrar(r.valores.a, r.valores.b); // la clave de Mis IAs pasa al PIN nuevo
      Object.assign(P, await Cripto.hashPin(r.valores.b)); PIN = r.valores.b; await guardar(true); aviso('PIN cambiado');
    });
    en('#a-exp', () => exportar());
    en('#a-comp', async () => { const pin = await verificarPin('Compartir respaldo'); if (pin == null) return; try { if (!(await Nativo.compartir(nombreRespaldo(false), await textoRespaldo(pin)))) aviso('Compartir no está disponible aquí. Usa Exportar.'); } catch (e) { if (!/cancel/i.test(e.message)) aviso('No se pudo compartir'); } });
    en('#a-imp', () => importar());
    en('#a-salir', async () => { await guardar(true); ir('entrada', null, true); });
    en('#a-borrar', async () => {
      const pin = await verificarPin('Borrar perfil'); if (pin == null) return;
      if (!(await confirmar('Borrar perfil', `Se borrará todo el progreso de ${P.nombre} en este teléfono. No se puede deshacer. Haz un respaldo antes si lo quieres conservar.`, 'Borrar todo'))) return;
      await DB.borrar(P.id); P = null; aviso('Perfil borrado'); ir('entrada', null, true);
    });
  };

  // ---------- Respaldo ----------
  const slug = () => sinTildes(P.nombre).replace(/[^a-z0-9]+/g, '') || 'perfil';
  const nombreRespaldo = auto => `MiIngles_${slug()}_${auto ? 'auto_' : ''}${hoy()}${auto ? '' : '_' + new Date().toTimeString().slice(0, 5).replace(':', '')}.json`;
  function textoRespaldo(pin) {
    return Cripto.armarRespaldo(P, { nombre: P.nombre, palabras: Object.keys(P.tarjetas).length, dominadas: dominadas(), racha: L.racha(P.dias, P.meta, hoy()), nivel: P.nivel }, P.cifrar ? pin : null);
  }
  async function exportar() {
    const pin = await verificarPin('Exportar respaldo'); if (pin == null) return;
    try { const ruta = await Nativo.guardarArchivo(nombreRespaldo(false), await textoRespaldo(pin)); P.ultimaCopia = ahora(); guardar(); aviso('Guardado en ' + ruta); if (pila[pila.length - 1][0] === 'inicio') pintar(); }
    catch (e) { aviso('No se pudo guardar: ' + e.message); }
  }
  // Instalar la PWA: Chrome/Edge/Android dan el aviso del navegador; en iPhone se explica cómo hacerlo.
  let avisoInstalar = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); avisoInstalar = e; if (P && pila.length && pila[pila.length - 1][0] === 'inicio') pintar(); });
  window.addEventListener('appinstalled', () => { avisoInstalar = null; });
  const enApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const esIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalable = () => !Nativo.esApk() && !enApp() && (!!avisoInstalar || esIos());
  async function instalar() {
    if (avisoInstalar) { avisoInstalar.prompt(); await avisoInstalar.userChoice; avisoInstalar = null; pintar(); return; }
    dialogo('Instalar en iPhone o iPad', '<p>1. Toca el botón <b>Compartir</b> (cuadro con flecha) de Safari.<br>2. Elige <b>Agregar a pantalla de inicio</b>.<br>3. Abre Ciguapp desde el ícono nuevo.</p>', [{ id: 'ok', t: 'Entendido', clase: 'primario' }]);
  }
  async function copiaAutomatica() {
    if (!PIN || ahora() - (P.ultimaCopia || 0) < 7 * L.DIA || !Nativo.esApk()) return; // shortcut: en la PC no hay copia automática (sería una descarga sin pedirla)
    try {
      await Nativo.guardarArchivo(nombreRespaldo(true), await textoRespaldo(PIN));
      await Nativo.limpiarCopias(`MiIngles_${slug()}_auto_`, 4);
      P.ultimaCopia = ahora(); guardar(); aviso('Copia de seguridad semanal guardada');
    } catch (e) { console.warn('copia', e); }
  }
  function importar() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const texto = await f.text(), cab = Cripto.leerCabecera(texto), rs = cab.resumen || {};
        const r = await dialogo('Importar respaldo', `<p><b>${esc(rs.nombre || 'Perfil')}</b> · nivel ${esc(rs.nivel || '?')}</p><p class="chico">Fecha: ${esc(new Date(cab.fecha).toLocaleString('es-DO'))}<br>${esc(rs.palabras || 0)} palabras · ${esc(rs.dominadas || 0)} dominadas · racha de ${esc(rs.racha || 0)} días</p>
          ${cab.cifrado ? '<form><label>PIN que tenía ese perfil</label><input name="pin" type="password" inputmode="numeric" class="pin" maxlength="6"></form>' : ''}<p class="suave chico">Si ya existe este perfil en el teléfono, se reemplaza.</p>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Importar', clase: 'primario' }]);
        if (r.id !== 'si') return;
        const datos = await Cripto.abrirRespaldo(texto, r.valores.pin);
        const todos = await DB.listar(), existe = todos.some(p => p.id === datos.id);
        if (!existe && todos.length >= 5) throw new Error('Ya hay 5 perfiles. Borra uno antes de importar.');
        if (existe && !(await confirmar('Reemplazar perfil', `Ya existe "${datos.nombre}" en este teléfono. ¿Reemplazarlo por el respaldo?`, 'Reemplazar'))) return;
        datos.fallosPin = 0; datos.bloqueo = 0;
        await DB.guardar(datos);
        aviso('Respaldo importado. Entra con el PIN de ese perfil.');
        P = null; ir('entrada', null, true);
      } catch (e) { dialogo('No se pudo importar', `<p>${esc(e.message)}</p>`, [{ id: 'ok', t: 'Entendido', clase: 'primario' }]); }
    };
    inp.click();
  }

  // ---------- Tiempo, meta y recordatorios ----------
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { ultimaAccion = ahora(); }, true));
  setInterval(() => {
    if (!P || document.visibilityState !== 'visible' || ahora() - ultimaAccion > 120000) return;
    const f = hoy(), antes = P.dias[f] || 0; P.dias[f] = antes + 15;
    if (antes < P.meta * 60 && P.dias[f] >= P.meta * 60 && P.metaAvisada !== f) {
      P.metaAvisada = f; P.rachaMax = Math.max(P.rachaMax || 0, L.racha(P.dias, P.meta, f));
      aviso(`🎉 ¡Meta del día cumplida! Racha: ${L.racha(P.dias, P.meta, f)} días`); reprogramarAvisos();
    }
    guardar();
  }, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { Nativo.callar(); guardar(true); } });

  function reprogramarAvisos() {
    if (!P) return;
    if (!P.aviso) { Nativo.programarAvisos([]); return; }
    const [h, m] = P.aviso.split(':').map(Number), lista = [], cumplida = segHoy() >= P.meta * 60, r = L.racha(P.dias, P.meta, hoy());
    for (let k = 0; k < 7; k++) {
      const d = new Date(); d.setDate(d.getDate() + k); d.setHours(h, m, 0, 0);
      if (d.getTime() <= ahora() || (k === 0 && cumplida)) continue;
      lista.push({ at: d.getTime(), titulo: 'Ciguapp', cuerpo: r > 1 ? `Unos minutos de inglés y mantienes tu racha de ${r} días.` : '¿Practicamos unos minutos de inglés hoy?' });
    }
    Nativo.programarAvisos(lista);
  }

  // Recordatorio web sin servidor: permiso de notificaciones + sincronización periódica (Chrome con la app instalada). El service worker revisa si falta practicar.
  async function avisosWeb(pedir) {
    if (!P || !P.avisoWeb) return 'off';
    if (!('Notification' in window)) return 'sin-periodico';
    if (pedir && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { /* sin permiso */ } }
    if (Notification.permission !== 'granted') return 'sin-permiso';
    const reg = 'serviceWorker' in navigator && location.protocol !== 'file:' ? await navigator.serviceWorker.getRegistration() : null;
    if (!reg || !reg.periodicSync) return 'sin-periodico';
    try { await reg.periodicSync.register('recordatorio', { minInterval: 6 * 3600 * 1000 }); return 'ok'; } catch (e) { return 'sin-periodico'; }
  }

  // PWA: sin internet (service worker) y pedir que el navegador no borre los datos para liberar espacio.
  if (!Nativo.esApk()) {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  ir('entrada', null, true);
})();
