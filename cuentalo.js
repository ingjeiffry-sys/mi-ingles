// «Lee o escucha y cuéntalo» (idea del docente, 06/12/2026): el usuario elige tema y dificultad → texto largo a su nivel →
// preguntas de comprensión → «Cuéntalo»: dice o escribe lo que entendió y recibe un informe.
// Con IA (adultos con clave de Gemini) el texto y el informe los hace Gemini; sin IA (niños, sin clave o sin internet) usa un texto
// del lector y califica por palabras clave. Nunca se envía el nombre del usuario.
window.registrarCuentalo = function (api, PANT) {
  'use strict';
  const { vista, en, $, esc, ir, atras, aviso, guardar, registrar, voz, Nativo, K, L, Coti, IA } = api;
  const P = () => api.perfil();
  const LARGO = { A1: '120-160', A2: '160-220', B1: '250-350', B2: '350-450', C1: '450-600' };
  const MIN_PAL = { A1: 15, A2: 25, B1: 40, B2: 60, C1: 80 };
  const VACIAS = new Set('about after again also because before being could every first from going have their there these thing think those through today very were what when where which while would your with this that they them then than into just like make many more most much only other over said some such take tell time want well will year better yesterday really little always never something everyone people morning'.split(' ').filter(Boolean));
  const nivelDe = (base, d) => L.NIVELES[Math.max(0, Math.min(L.NIVELES.length - 1, L.NIVELES.indexOf(base) + d))];

  // Palabras clave de un texto sin IA: palabras largas, sin repetir, más frecuentes primero.
  function claves(texto, n = 8) {
    const f = {}, minus = new Set(texto.match(/\b[a-z]{5,}\b/g) || []); // solo palabras que aparecen en minúscula: fuera nombres propios y contracciones
    (texto.toLowerCase().match(/\b[a-z]{5,}\b/g) || []).filter(w => minus.has(w) && !VACIAS.has(w)).forEach(w => { f[w] = (f[w] || 0) + 1; });
    return Object.keys(f).sort((a, b) => f[b] - f[a] || b.length - a.length).slice(0, n);
  }
  const contiene = (dicho, w) => new RegExp('\\b' + w.slice(0, Math.max(4, w.length - 2)).replace(/[^a-z]/g, ''), 'i').test(dicho); // «worked» cuenta para «working»

  function deBiblioteca(tema, nivel) {
    const ts = K.textos.filter(t => t.nivel === nivel), q = tema.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    const t = ts.find(x => q.some(w => (x.titulo + ' ' + x.titulo_es + ' ' + x.texto).toLowerCase().includes(w))) || L.mezclar(ts)[0];
    return { ia: false, titulo: t.titulo, texto: t.texto, glosario: Object.entries(t.glosario || {}).map(([en, es]) => ({ en, es })), preguntas: (t.preguntas || []).slice(0, 4), claves: claves(t.texto), nivel };
  }

  const PIDE_TEXTO = (tema, nivel) => `You write graded reading texts for Spanish-speaking learners of English.
Write an original, interesting text about: "${tema}". CEFR level: ${nivel}. Length: ${LARGO[nivel]} words. Use vocabulary and grammar suited to ${nivel}. Paragraphs separated by a blank line. No markdown. Appropriate for teenagers and adults. If the topic is inappropriate, write about a safe related topic instead.
Return ONLY JSON: {"titulo":"English title","texto":"the text","glosario":[{"en":"word or phrase from the text","es":"Spanish"}],"preguntas":[{"p":"question in English","op":["a","b","c"],"r":0}],"ideas":["main idea 1 in simple English","..."]}
Rules: 5-8 glossary items; 4 comprehension questions (3 options each, r = index of the correct one, vary its position); 3-5 main ideas.`;
  const PIDE_INFORME = (x, dicho) => `You are an English teacher for Spanish speakers. The learner (CEFR ${x.nivel}) read or heard this text and then retold it in their own words.
TEXT:
${x.texto}
MAIN IDEAS: ${(x.ideas || []).join(' | ')}
LEARNER'S RETELLING (may come from speech recognition; ignore small recognition noise):
${dicho}
Return ONLY JSON: {"ideas":[{"idea":"main idea in Spanish","cubierta":true}],"puntos":0-100,"comentario":"2 encouraging sentences in Spanish","errores":[{"dijiste":"exact quote","mejor":"correction","regla":"short Spanish explanation"}],"usadas":["useful words from the text the learner used"],"modelo":"a model retelling in 3-4 simple sentences at level ${x.nivel}"}
Rules: puntos weighs idea coverage (60%) and clear English (40%); up to 6 most important errors; never include personal data.`;

  // ---------- 1. Elegir tema, dificultad y modo ----------
  PANT.cuentalo = async () => {
    const k = P().modo === 'nino' || !IA ? null : await IA.clave();
    const sel = { d: 0, modo: 'leer' }, base = P().nivel || 'A1';
    const ideas = (P().intereses || []).slice(0, 4).concat(['béisbol', 'cocina dominicana', 'viajes', 'tecnología', 'animales', 'música']).slice(0, 8);
    vista('Lee y cuéntalo', `<div class="saludo-coti"><img src="${Coti.pose('piensa')}" class="coti-mediano" alt=""><div class="globo-coti">Elige un tema. Te doy un texto, te pregunto y luego me cuentas con tus palabras lo que entendiste.</div></div>
      <form id="cf"><label for="c-tema">¿De qué quieres leer?</label><input id="c-tema" maxlength="60" autocomplete="off" placeholder="Ej.: béisbol, mi trabajo, el espacio">
      <div class="chips" id="c-ideas">${ideas.map(t => `<button type="button" class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <label>Dificultad</label><div class="chips" id="c-d">${[[-1, 'Fácil'], [0, 'Mi nivel'], [1, 'Avanzado']].map(([v, t]) => `<button type="button" class="chip ${v === 0 ? 'si' : ''}" data-v="${v}">${t} · ${nivelDe(base, v)}</button>`).join('')}</div>
      <label>¿Cómo?</label><div class="chips" id="c-m"><button type="button" class="chip si" data-m="leer">📖 Leer</button><button type="button" class="chip" data-m="escuchar">🎧 Escuchar sin ver</button></div>
      <button class="boton primario">✨ Crear mi texto</button></form>
      <p class="suave chico">${k ? 'Gemini (tu clave gratis) escribe un texto nuevo sobre tu tema. No compartas datos personales.' : P().modo === 'nino' ? 'Cotí busca en la biblioteca un texto parecido a tu tema.' : 'Sin IA conectada: Cotí busca un texto parecido en la biblioteca. Con tu clave gratis en <a href="#" id="c-ias">Mis IAs</a> el texto es nuevo y sobre tu tema.'}</p>`, { menu: 'practicar' });
    en('#c-ideas [data-t]', b => { $('#c-tema').value = b.dataset.t; });
    en('#c-d [data-v]', b => { sel.d = +b.dataset.v; document.querySelectorAll('#c-d .chip').forEach(x => x.classList.toggle('si', x === b)); });
    en('#c-m [data-m]', b => { sel.modo = b.dataset.m; document.querySelectorAll('#c-m .chip').forEach(x => x.classList.toggle('si', x === b)); });
    en('#c-ias', (a, e) => { e.preventDefault(); ir('misias'); });
    en('#cf', async (f, e) => {
      e.preventDefault();
      const tema = $('#c-tema').value.trim() || ideas[0], nivel = nivelDe(base, sel.d);
      f.querySelector('button.primario').disabled = true;
      let x = null;
      if (k) {
        vista('Lee y cuéntalo', `<div class="centro calcula"><img src="${Coti.pose('piensa')}" class="coti-grande" alt=""><h2>Cotí está escribiendo tu texto<span class="puntitos" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></h2></div>`, { menu: 'practicar' });
        try {
          const j = JSON.parse((await IA.gemini(k, { contents: [{ role: 'user', parts: [{ text: PIDE_TEXTO(tema, nivel) }] }], generationConfig: { temperature: 0.9, responseMimeType: 'application/json' } })).replace(/^```(json)?|```$/g, '').trim());
          if (j && j.texto && Array.isArray(j.preguntas)) x = { ia: true, titulo: j.titulo || tema, texto: String(j.texto), glosario: (j.glosario || []).filter(g => g && g.en), preguntas: j.preguntas.filter(q => q && q.p && Array.isArray(q.op)).slice(0, 4), ideas: j.ideas || [], claves: claves(String(j.texto)), nivel };
        } catch (er) { aviso(IA.mensajeError(er) + ' Usamos un texto de la biblioteca.'); }
      }
      if (!x) x = deBiblioteca(tema, nivel);
      x.tema = tema; x.modo = sel.modo;
      ir('cLeer', x);
    }, 'submit');
  };

  // ---------- 2. Leer o escuchar ----------
  PANT.cLeer = x => {
    const parr = x.texto.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean), mia = api.tope();
    const glos = x.glosario.length ? `<details><summary><b>Palabras útiles</b></summary><div class="chips">${x.glosario.map(g => `<span class="chip">${esc(g.en)} = ${esc(g.es)}</span>`).join('')}</div></details>` : '';
    const fuente = `<p class="suave chico">${x.ia ? '✨ Texto nuevo de Gemini' : '📚 Texto de la biblioteca'} · Nivel ${esc(x.nivel)} · ${x.texto.split(/\s+/).length} palabras</p>`;
    if (x.modo === 'escuchar') {
      let i = 0, sonando = false;
      vista(x.titulo, `${fuente}<div class="centro"><img src="${Coti.pose('saluda')}" class="coti-mediano" alt=""><p>Escucha con atención. Puedes repetir cada parte.</p>
        <p class="dato" id="c-parte" aria-live="polite">Parte 1 de ${parr.length}</p>
        <button class="icono grande-voz" id="c-play" aria-label="Escuchar esta parte">▶️</button></div>
        <div class="fila"><button class="boton" id="c-ant">⏮ Anterior</button><button class="boton" id="c-sig">Siguiente ⏭</button></div>
        <details id="c-ver"><summary>Ver el texto (si te perdiste)</summary>${parr.map(p => `<p>${esc(p)}</p>`).join('')}</details>${glos}
        <button class="boton primario" id="c-preg">Ya escuché: a las preguntas</button>`, { menu: 'practicar' });
      const marcar = () => { $('#c-parte').textContent = `Parte ${i + 1} de ${parr.length}`; };
      const tocar = async () => { if (sonando) { Nativo.callar(); sonando = false; return; } sonando = true; $('#c-play').textContent = '⏸'; await voz(parr[i]); if (api.tope() !== mia) return; sonando = false; $('#c-play').textContent = '▶️'; };
      en('#c-play', tocar);
      en('#c-sig', () => { Nativo.callar(); sonando = false; if (i < parr.length - 1) { i++; marcar(); tocar(); } });
      en('#c-ant', () => { Nativo.callar(); sonando = false; if (i > 0) { i--; marcar(); tocar(); } });
      registrar('escucha', true);
    } else {
      vista(x.titulo, `${fuente}<div class="caja texto-largo">${parr.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <button class="boton" id="c-oir">🔊 Escuchar el texto</button>${glos}<button class="boton primario" id="c-preg">Ya lo leí: a las preguntas</button>`, { menu: 'practicar' });
      en('#c-oir', () => voz(x.texto));
      registrar('lectura', true);
    }
    en('#c-preg', () => { Nativo.callar(); ir('cPreg', Object.assign(x, { i: 0, ok: 0 })); });
  };

  // ---------- 3. Preguntas de comprensión ----------
  PANT.cPreg = x => {
    if (x.i >= x.preguntas.length) return ir('cContar', x);
    const q = x.preguntas[x.i], hab = x.modo === 'escuchar' ? 'escucha' : 'lectura';
    vista('Preguntas', `<div class="barra-prog"><div style="width:${x.i / x.preguntas.length * 100}%"></div></div><p class="suave chico">Pregunta ${x.i + 1} de ${x.preguntas.length}</p>
      <h2>${esc(q.p)}</h2>${q.op.map((o, k) => `<button class="opcion" data-k="${k}">${esc(o)}</button>`).join('')}`, { menu: 'practicar' });
    en('[data-k]', b => {
      const ok = +b.dataset.k === q.r; registrar(hab, ok); if (ok) { x.ok++; P().monedas = (P().monedas || 0) + 2; }
      document.querySelectorAll('[data-k]').forEach(y => { y.disabled = true; if (+y.dataset.k === q.r) y.classList.add('bien'); });
      if (ok) { b.classList.add('pop'); Coti.sonar('bien'); Coti.chispas(b); Coti.flotar(b, '+2 🪙'); } else { b.classList.add('mal', 'sacudir'); Coti.sonar('mal'); }
      guardar(); x.i++; setTimeout(() => api.reemplazar('cPreg', x), ok ? 900 : 1400);
    });
  };

  // ---------- 4. Cuéntalo ----------
  PANT.cContar = async x => {
    const rec = await Nativo.hayReconocimiento(), min = MIN_PAL[x.nivel] || 20;
    vista('Cuéntalo', `<div class="saludo-coti"><img src="${Coti.pose('animo')}" class="coti-mediano" alt=""><div class="globo-coti">Ahora cuéntame <b>en inglés</b> lo que ${x.modo === 'escuchar' ? 'escuchaste' : 'leíste'}, con tus palabras. Intenta decir las ideas principales (mínimo ${min} palabras).</div></div>
      ${rec ? '<button class="boton primario" id="c-mic">🎤 Hablar</button>' : ''}
      <textarea id="c-dicho" rows="7" placeholder="${rec ? 'Lo que digas aparece aquí. También puedes escribir.' : 'Escribe aquí en inglés…'}" aria-label="Lo que entendiste"></textarea>
      <p class="suave chico centro" id="c-cuenta">0 palabras</p><button class="boton ${rec ? '' : 'primario'}" id="c-rev">Revisar</button>`, { menu: 'practicar' });
    const ta = $('#c-dicho'), n = () => ta.value.split(/\s+/).filter(Boolean).length, contar = () => { $('#c-cuenta').textContent = `${n()} palabras`; };
    ta.addEventListener('input', contar);
    en('#c-mic', async b => {
      b.disabled = true; b.textContent = '🎤 Te escucho…';
      const d = await Nativo.reconocer(P().acento); b.disabled = false; b.textContent = '🎤 Seguir hablando';
      if (d) { ta.value = (ta.value.trim() + ' ' + d).trim(); contar(); } else aviso('No te escuché. Prueba otra vez o escribe.');
    });
    en('#c-rev', async () => {
      const dicho = ta.value.trim();
      if (n() < Math.min(min, 8)) return aviso(`Cuéntame un poco más (al menos ${Math.min(min, 8)} palabras).`);
      registrar(rec ? 'conversacion' : 'escritura', true);
      let inf = null;
      const k = x.ia && IA ? await IA.clave() : null;
      if (k) {
        vista('Tu informe', `<div class="centro calcula"><img src="${Coti.pose('piensa')}" class="coti-grande" alt=""><h2>Cotí está revisando lo que contaste<span class="puntitos" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></h2></div>`, { menu: 'practicar' });
        try { inf = JSON.parse((await IA.gemini(k, { contents: [{ role: 'user', parts: [{ text: PIDE_INFORME(x, dicho) }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } })).replace(/^```(json)?|```$/g, '').trim()); }
        catch (er) { console.warn('cuentalo informe', er); }
      }
      api.reemplazar('cInforme', Object.assign(x, { dicho, inf, nPal: n() }));
    });
  };

  // ---------- 5. Informe ----------
  PANT.cInforme = x => {
    const inf = x.inf, usadas = x.claves.filter(w => contiene(x.dicho, w)), faltan = x.claves.filter(w => !usadas.includes(w));
    const largo = Math.min(1, x.nPal / (MIN_PAL[x.nivel] || 20));
    const puntos = inf && typeof inf.puntos === 'number' ? Math.round(inf.puntos) : Math.round(60 * (x.claves.length ? usadas.length / x.claves.length : 0) + 40 * largo);
    const errs = inf && Array.isArray(inf.errores) ? inf.errores.filter(e => e && e.dijiste && e.mejor) : [];
    const premio = 5 + Math.round(puntos / 10); P().monedas = (P().monedas || 0) + premio;
    P().cuentalos = (P().cuentalos || []).concat({ f: Date.now(), nivel: x.nivel, modo: x.modo, ia: !!x.ia, preguntas: x.ok + '/' + x.preguntas.length, puntos, palabras: x.nPal }).slice(-30);
    guardar();
    vista('Tu informe', `<div class="centro"><img src="${Coti.pose(puntos >= 70 ? 'celebra' : 'animo')}" class="coti-mediano" alt=""><h2>${puntos} / 100</h2>
      <div class="premios"><span>✅ ${x.ok} de ${x.preguntas.length}</span><span>🗣️ ${x.nPal} palabras</span><span>🪙 +${premio}</span></div></div>
      ${inf && inf.comentario ? `<p>${esc(inf.comentario)}</p>` : ''}
      ${inf && Array.isArray(inf.ideas) && inf.ideas.length ? `<h3>Ideas principales</h3>${inf.ideas.map(i => `<div class="caja">${i.cubierta ? '✅' : '⬜'} ${esc(i.idea)}</div>`).join('')}`
        : `<h3>Palabras clave del texto</h3><div class="chips">${usadas.map(w => `<span class="chip si">✅ ${esc(w)}</span>`).join('')}${faltan.map(w => `<span class="chip">${esc(w)}</span>`).join('')}</div>
        <p class="suave chico">Usaste ${usadas.length} de ${x.claves.length}. Las que faltan te ayudan a contar las ideas del texto.${x.ia ? '' : ' Con una IA conectada (Mis IAs) recibes un informe completo.'}</p>`}
      ${errs.length ? `<h3>Para mejorar</h3>${errs.map(e => `<div class="caja error-nota"><p class="mal-texto">✗ ${esc(e.dijiste)}</p><p class="bien-texto">✓ ${esc(e.mejor)} <button class="icono" data-voz="${esc(e.mejor)}" aria-label="Escuchar">🔊</button></p><p class="suave chico">${esc(e.regla || '')}</p></div>`).join('')}<button class="boton" id="cuad">📒 Anotar en mi cuaderno de errores</button>` : ''}
      ${inf && inf.modelo ? `<h3>Así lo podrías contar</h3><div class="caja"><p>${esc(inf.modelo)}</p><button class="icono" data-voz="${esc(inf.modelo)}" aria-label="Escuchar">🔊</button></div>` : ''}
      <details><summary>Lo que contaste</summary><p>${esc(x.dicho)}</p></details>
      <button class="boton primario" id="c-otro">Otro texto</button><button class="boton" id="c-fin">Terminar</button>`, { menu: 'practicar' });
    en('[data-voz]', b => voz(b.dataset.voz));
    en('#cuad', b => {
      const cu = P().cuaderno = P().cuaderno || [];
      errs.forEach(e => { if (!cu.some(c => c.t === e.dijiste && c.c === e.mejor)) cu.unshift({ f: Date.now(), p: 'Al contar «' + x.titulo + '» dijiste:', t: String(e.dijiste).slice(0, 200), c: String(e.mejor).slice(0, 200), x: e.regla || '', en: '', n: 1 }); });
      cu.length = Math.min(cu.length, 150); guardar(); b.disabled = true; b.textContent = '✅ Anotado en tu cuaderno';
    });
    en('#c-otro', () => ir('cuentalo', null, false));
    en('#c-fin', () => ir('practicar', null, true));
    if (puntos >= 70) Coti.celebrar();
  };

  return { claves };
};
