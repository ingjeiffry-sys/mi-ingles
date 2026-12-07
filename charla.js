// «Mis IAs» y «Conversar con IA»: conversación libre con IA, gratis. Solo perfiles de adulto.
// Motores: 3 = Gemini con la clave gratis del propio usuario (cifrada con su PIN); 2 = Gemini Nano dentro de Chrome (sin clave, sin internet).
// Si ninguno está, se ofrecen las Llamadas con guion (motor 1, ya existente). Prompts: docs/conversacion-ia/prompts.md.
window.registrarCharla = function (api, PANT) {
  'use strict';
  const { vista, en, $, esc, ir, atras, aviso, guardar, registrar, confirmar, fmt, palabras, Cripto, Nativo } = api;
  const P = () => api.perfil();
  const URL_G = 'https://generativelanguage.googleapis.com/v1beta/models/';
  // IA compartida de prueba (Worker ciguapp-ia del docente). La usa quien no tiene clave propia; nunca perfiles de niños.
  const PROXY = 'https://ciguapp-ia.jeiffry.workers.dev', COMPARTIDA = '__compartida__';
  let compartidaActiva = null; // se consulta una vez por sesión
  async function iaCompartida() {
    if (compartidaActiva === null) { try { const r = await fetch(PROXY + '/estado'); compartidaActiva = r.ok && (await r.json()).activa === true; } catch (e) { compartidaActiva = false; } }
    return compartidaActiva;
  }
  const MODELOS = ['gemini-flash-lite-latest', 'gemini-flash-latest']; // alias de Google: siguen al modelo gratis más nuevo
  const esNino = () => P().modo === 'nino';

  const ESCENAS = [
    { id: 'libre', e: '💬', t: 'Charla libre', quien: 'Sam', desc: 'a friendly, curious person from Miami who loves to chat', escena: 'a relaxed catch-up call about the learner\'s day, plans and interests' },
    { id: 'colmado', e: '🛒', t: 'En el colmado', quien: 'Rafa', desc: 'the cheerful owner of a small Dominican corner store (colmado) who speaks English with tourists', escena: 'the learner calls to order groceries for delivery and asks about prices' },
    { id: 'aeropuerto', e: '✈️', t: 'En el aeropuerto', quien: 'Karen', desc: 'an airline check-in agent at Miami airport', escena: 'airport check-in: passport, luggage, seat choice, a delayed flight' },
    { id: 'entrevista', e: '💼', t: 'Entrevista de trabajo', quien: 'Mr. Clark', desc: 'a polite but demanding hiring manager at a hotel company', escena: 'a job interview for a front-desk position: experience, strengths, availability' },
    { id: 'medico', e: '🩺', t: 'En el médico', quien: 'Dr. Patel', desc: 'a kind family doctor', escena: 'a medical appointment: symptoms, how long, advice and medicine' },
    { id: 'hotel', e: '🏨', t: 'En el hotel', quien: 'Mia', desc: 'a hotel receptionist in New York', escena: 'the learner calls to book a room and asks about breakfast, Wi-Fi and late check-out' },
    { id: 'restaurante', e: '🍽️', t: 'En el restaurante', quien: 'Tony', desc: 'a funny waiter at an Italian restaurant', escena: 'ordering dinner, asking about the menu, a small problem with the order' },
    { id: 'viaje', e: '🗺️', t: 'Planear un viaje', quien: 'Jess', desc: 'a travel agent who loves the Caribbean', escena: 'planning a one-week trip: places, budget, activities' }
  ];
  const DEBATES = [
    { id: 'celular', t: 'Los celulares en la escuela', tema: 'Should phones be allowed in schools?', ia: 'phones should be banned during class', yo: 'phones should be allowed' },
    { id: 'ciudad', t: 'Vivir en la ciudad o en el campo', tema: 'Is life better in the city or in the countryside?', ia: 'the countryside is better', yo: 'the city is better' },
    { id: 'redes', t: 'Las redes sociales', tema: 'Do social media do more harm than good?', ia: 'social media do more harm than good', yo: 'social media do more good than harm' },
    { id: 'remoto', t: 'Trabajar desde casa', tema: 'Is working from home better than working at the office?', ia: 'the office is better', yo: 'working from home is better' }
  ];

  // ---------- Prompts (copiados de docs/conversacion-ia/prompts.md, sin datos personales: no se envía el nombre) ----------
  function sistema(c) {
    const comun = `You are ${c.quien}, ${c.desc}. You are on a live voice call with a Spanish-speaking learner of English at CEFR level ${P().nivel}.
Speaking rules for a voice call:
- Speak like a real person on the phone: short turns (1-3 sentences, max ~35 words), contractions, natural fillers only when they sound human.
- Never use lists, markdown, emojis or stage directions. Everything you write is spoken aloud.
- Adapt to the level: A1/A2 very common words, present/past simple, one idea per sentence, rephrase more simply if the learner is lost (never switch to Spanish unless they say "help" or "en español"); B1 everyday vocabulary and follow-up questions; B2 natural speed, some idioms, ask for opinions and reasons; C1 fully natural and nuanced.
- Do NOT correct mistakes during the call. Do not mention grammar. The learner gets a written report after the call.
- If you did not understand, react like a person ("Sorry, the line cut out, what did you say about...?").
- Keep the learner talking more than you.
- Stay in character. If asked whether you are an AI, say yes briefly and return to the conversation.
- Safety: keep content appropriate for teenagers and adults. Never ask for personal data (address, phone, school, passwords). If the learner shares any, do not repeat it and change the subject.
- Each learner message ends with a timer note like [3 minutes left]. Never mention it. When it says [0 minutes left], wrap up naturally in one or two turns and say goodbye.`;
    if (c.debate) return comun + `
MODE: DEBATE. Topic: ${c.tema}. You defend: ${c.ia}. The learner defends: ${c.yo}. Resistance level: ${c.resistencia} (1 = easy-going; 2 = polite but pushes back with one counter-argument per turn; 3 = tough, asks for evidence, plays devil's advocate).
- Hold your position with real arguments suited to the level. Concede a point only when the learner gives a good reason, and say why it convinced you.
- One argument per turn, then hand the floor back with a direct question. If the learner is stuck, summarize their last idea and ask a simpler question.
- At the end, ask them for a one-sentence closing statement, then give yours in one sentence and say goodbye.`;
    return comun + `
MODE: SILENT TUTOR. Scenario: ${c.escena}.
- Let the learner finish; never complete their sentence.
- Recast instead of correcting: if they say "Yesterday I go to the beach", reply naturally with the correct form ("Oh, you went to the beach yesterday? Which one?").
- Naturally reuse these target words when it fits: ${(c.metas || []).join(', ') || 'none'}.
- Ask open questions (why, how, what happened) to make them speak more.`;
  }
  const PIDE_INFORME = (c, trans, seg, nPal) => `You are an expert English teacher for Spanish speakers. Analyze ONLY the learner's turns in this call transcript.
Learner level declared: ${P().nivel}. Mode: ${c.debate ? 'debate' : 'conversation'}. Duration: ${Math.round(seg)} s. Learner words: ${nPal}.
Return ONLY JSON with this shape: {"errores":[{"dijiste":"exact quote","mejor":"natural correction","regla":"short explanation in Spanish"}],"fluidez":{"puntos":0-100,"comentario":"Spanish"},"vocabulario":[{"en":"word or phrase","es":"Spanish meaning","ejemplo":"example from this context"}],"nivel":"A1-C2","fortalezas":["Spanish"],"metas":["Spanish"]}
Rules: up to 8 most important errors (ignore speech-recognition noise when unsure); 5-8 vocabulary items that would have helped; 2-3 strengths and 2-3 goals. Simple, encouraging Spanish. Never include personal data from the transcript.
TRANSCRIPT:
${trans}`;

  // ---------- Motores ----------
  async function gemini(clave, cuerpo) {
    let estado = 0;
    if (clave === COMPARTIDA) {
      let r;
      try { r = await fetch(PROXY + '/gemini', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); }
      catch (e) { throw Object.assign(new Error('red'), { estado: 0 }); }
      if (r.ok) { const j = await r.json(); return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('').trim(); }
      if (r.status === 503) compartidaActiva = false;
      throw Object.assign(new Error('compartida ' + r.status), { estado: r.status, compartida: true });
    }
    for (const m of MODELOS) {
      let r;
      try { r = await fetch(URL_G + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave }, body: JSON.stringify(cuerpo) }); }
      catch (e) { throw Object.assign(new Error('red'), { estado: 0 }); }
      if (r.ok) { const j = await r.json(); return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('').trim(); }
      estado = r.status;
      if (estado === 400 || estado === 401 || estado === 403) break; // clave mala: otro modelo no ayuda
    }
    throw Object.assign(new Error('gemini ' + estado), { estado });
  }
  const mensajeError = e => e.compartida && e.estado === 503 ? 'La IA de prueba está apagada por ahora. Conecta tu propia clave gratis en Mis IAs.'
    : e.compartida && e.estado === 429 ? 'La IA de prueba está muy usada ahora mismo. Espera un minuto o conecta tu propia clave gratis en Mis IAs.'
    : e.estado === 0 ? 'Sin internet. Prueba las Llamadas con guion: funcionan sin conexión.'
    : (e.estado === 400 || e.estado === 401 || e.estado === 403) ? 'Google no aceptó la clave. Revísala en Mis IAs.'
      : e.estado === 429 ? 'Llegaste al límite gratis de Google por ahora. Espera un rato o usa las Llamadas con guion.'
        : 'La IA no respondió (' + (e.estado || e.message) + '). Prueba otra vez en un momento.';

  async function nanoDisponible() {
    try { return window.LanguageModel ? await LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }] }) : 'unavailable'; }
    catch (e) { return 'unavailable'; }
  }
  // Devuelve { nombre, decir(texto) -> respuesta, informe(prompt) -> texto }
  async function crearMotor(c, clave) {
    if (clave) {
      const hist = [];
      const cfg = { system_instruction: { parts: [{ text: sistema(c) }] }, generationConfig: { temperature: 0.9, maxOutputTokens: 200 } };
      return {
        nombre: clave === COMPARTIDA ? 'IA de prueba de Ciguapp' : 'Gemini (tu clave gratis)',
        decir: async t => { hist.push({ role: 'user', parts: [{ text: t }] }); try { const r = await gemini(clave, Object.assign({ contents: hist }, cfg)); hist.push({ role: 'model', parts: [{ text: r || '...' }] }); return r; } catch (e) { hist.pop(); throw e; } },
        informe: t => gemini(clave, { contents: [{ role: 'user', parts: [{ text: t }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } })
      };
    }
    const s = await LanguageModel.create({ initialPrompts: [{ role: 'system', content: sistema(c) }], expectedInputs: [{ type: 'text', languages: ['en'] }] });
    return { nombre: 'Cotí local (Gemini Nano en Chrome)', decir: t => s.prompt(t), informe: async t => { const s2 = await LanguageModel.create(); try { return await s2.prompt(t); } finally { s2.destroy(); } } };
  }

  // ---------- Clave guardada ----------
  async function clave() {
    const g = P().ias && P().ias.gemini;
    if (!g) return !esNino() && await iaCompartida() ? COMPARTIDA : null;
    try { return await Cripto.descifrarTexto(api.pin(), g); }
    catch (e) { aviso('Tu clave de Gemini se guardó con otro PIN. Vuelve a pegarla en Mis IAs.'); return null; }
  }
  // Al cambiar el PIN la clave se vuelve a cifrar con el PIN nuevo.
  async function recifrar(viejo, nuevo) {
    const g = P().ias && P().ias.gemini; if (!g) return;
    try { P().ias.gemini = await Cripto.cifrarTexto(nuevo, await Cripto.descifrarTexto(viejo, g)); } catch (e) { delete P().ias.gemini; }
  }

  const soloAdultos = titulo => {
    vista(titulo, `<div class="centro"><img src="img/coti/saluda.webp" class="coti-mediano" alt=""><p>Las conversaciones con IA son para perfiles de jóvenes y adultos.</p><p class="suave">Cotí te espera en las Llamadas con guion: son seguras y funcionan sin internet.</p></div><button class="boton primario" id="ll">📞 Ir a Llamadas</button>`, { menu: 'practicar' });
    en('#ll', () => ir('llamadas'));
  };

  // ---------- Pantalla «Mis IAs» ----------
  PANT.misias = async () => {
    if (esNino()) return soloAdultos('Mis IAs');
    const tiene = !!(P().ias && P().ias.gemini), nano = await nanoDisponible(), comp = !tiene && await iaCompartida();
    vista('Mis IAs', `<p class="suave">Conecta una IA gratis para conversar en inglés sin guion. Ciguapp no cobra ni guarda tus conversaciones en ningún servidor.</p>
      <div class="caja"><h3 style="margin-top:0">✨ Gemini de Google (gratis)</h3>
      <p>${tiene ? '✅ Clave guardada en este equipo, cifrada con tu PIN.' : comp ? '🧪 Mientras Ciguapp está en prueba puedes conversar con la IA de prueba sin clave. Si está muy usada o se apaga, conecta tu propia clave gratis.' : 'Sin clave todavía.'}</p>
      <details${tiene ? '' : ' open'}><summary><b>Cómo conseguir tu clave gratis (2 minutos)</b></summary><ol class="chico">
        <li>Abre <b>aistudio.google.com/apikey</b> con tu cuenta de Google.</li><li>Toca <b>Create API key</b> (crear clave) y cópiala.</li>
        <li>Pégala aquí abajo. No actives la facturación: así nunca te cobran.</li></ol></details>
      <form id="g-f"><label for="g-k">${tiene ? 'Cambiar la clave' : 'Pega tu clave'}</label><input id="g-k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AIza…">
      <button class="boton primario">Probar y guardar</button></form>
      ${tiene ? '<button class="boton peligro" id="g-borrar">Quitar la clave</button>' : ''}
      <p class="suave chico">⚠️ En el plan gratis, Google puede usar lo que escribes y dices para mejorar sus productos. No compartas datos personales en las conversaciones.</p></div>
      <div class="caja"><h3 style="margin-top:0">💻 Cotí local (Gemini Nano dentro de Chrome)</h3>
      <p>${nano === 'available' ? '✅ Listo en este equipo: funciona sin clave y sin internet.' : nano === 'downloadable' || nano === 'downloading' ? 'Este Chrome puede descargarlo (unos 4 GB, una sola vez, mejor con Wi-Fi).' : 'No disponible en este navegador. Funciona en Chrome para computadora con buena memoria.'}</p>
      ${nano === 'downloadable' || nano === 'downloading' ? '<button class="boton" id="n-bajar">⬇️ Descargar Cotí local</button>' : ''}</div>
      <button class="boton primario" id="ir-charla">🤖 Conversar con IA</button>`, { menu: '' });
    en('#g-f', async (f, ev) => {
      ev.preventDefault(); const k = $('#g-k').value.trim(); if (!k) return;
      const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Probando…';
      try {
        await gemini(k, { contents: [{ role: 'user', parts: [{ text: 'Say OK.' }] }], generationConfig: { maxOutputTokens: 5 } });
        P().ias = P().ias || {}; P().ias.gemini = await Cripto.cifrarTexto(api.pin(), k); await guardar(true);
        aviso('✅ Clave guardada'); PANT.misias();
      } catch (e) { b.disabled = false; b.textContent = 'Probar y guardar'; aviso(mensajeError(e)); }
    }, 'submit');
    en('#g-borrar', async () => { if (await confirmar('Quitar la clave', 'Se borra de este equipo. Puedes pegarla otra vez cuando quieras.', 'Quitar')) { delete P().ias.gemini; await guardar(true); PANT.misias(); } });
    en('#n-bajar', async b => {
      if (!(await confirmar('Descargar Cotí local', 'Chrome descargará unos 4 GB una sola vez. Usa Wi-Fi.', 'Descargar'))) return;
      b.disabled = true;
      try { await LanguageModel.create({ monitor: m => m.addEventListener('downloadprogress', ev => { b.textContent = `Descargando… ${Math.round(ev.loaded * 100)} %`; }) }); aviso('Listo: Cotí local ya funciona'); PANT.misias(); }
      catch (e) { b.disabled = false; aviso('No se pudo descargar: ' + e.message); }
    });
    en('#ir-charla', () => ir('charla'));
  };

  // ---------- Elegir conversación ----------
  PANT.charla = async () => {
    if (esNino()) return soloAdultos('Conversar con IA');
    const tiene = !!(P().ias && P().ias.gemini), nano = await nanoDisponible(), comp = !tiene && await iaCompartida();
    if (!tiene && !comp && nano !== 'available') {
      vista('Conversar con IA', `<div class="centro"><img src="img/coti/piensa.webp" class="coti-mediano" alt=""><p>Para conversar sin guion necesitas conectar una IA gratis.</p></div>
        <button class="boton primario" id="m">🤖 Conectar en Mis IAs</button><button class="boton" id="ll">📞 Mientras tanto: Llamadas con guion</button>`, { menu: 'practicar' });
      en('#m', () => ir('misias')); en('#ll', () => ir('llamadas')); return;
    }
    let min = 5, res = 2;
    vista('Conversar con IA', `<p class="suave">Habla o escribe en inglés. La IA no te corrige durante la charla: al final recibes un informe con tus errores y palabras nuevas.</p>
      <label>Duración</label><div class="chips" id="min">${[3, 5, 10].map(m => `<button class="chip ${m === min ? 'si' : ''}" data-v="${m}">${m} min</button>`).join('')}</div>
      <h3 class="seccion">Situaciones</h3><div class="rejilla caminos">${ESCENAS.map(s => `<button class="acceso camino" data-s="${s.id}"><span class="emoji" aria-hidden="true">${s.e}</span><b>${esc(s.t)}</b><span>con ${esc(s.quien)}</span></button>`).join('')}</div>
      <h3 class="seccion">Debates</h3><label>Qué tan difícil de convencer</label><div class="chips" id="res">${[[1, 'Fácil'], [2, 'Normal'], [3, 'Duro']].map(([v, t]) => `<button class="chip ${v === res ? 'si' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
      ${DEBATES.map(d => `<button class="lista-item" data-d="${d.id}"><span>⚖️ <b>${esc(d.t)}</b><br><span class="suave chico">Tú defiendes: ${esc(d.yo)}</span></span><span>▶</span></button>`).join('')}
      <p class="suave chico">Motor: ${tiene ? 'Gemini con tu clave gratis' : comp ? 'IA de prueba de Ciguapp' : 'Cotí local en Chrome'} · <a href="#" id="m">Mis IAs</a></p>`, { menu: 'practicar' });
    const chips = (sel, fn) => en(sel + ' [data-v]', b => { document.querySelectorAll(sel + ' .chip').forEach(x => x.classList.toggle('si', x === b)); fn(+b.dataset.v); });
    chips('#min', v => { min = v; }); chips('#res', v => { res = v; });
    en('[data-s]', b => ir('enCharla', Object.assign({ min }, ESCENAS.find(s => s.id === b.dataset.s))));
    en('[data-d]', b => { const d = DEBATES.find(x => x.id === b.dataset.d); ir('enCharla', Object.assign({ min, debate: true, resistencia: res, e: '⚖️', quien: 'Alex', desc: 'a sharp, friendly debate partner' }, d)); });
    en('#m', (a, ev) => { ev.preventDefault(); ir('misias'); });
  };

  // ---------- La conversación ----------
  PANT.enCharla = async arg => {
    const c = Object.assign({ metas: palabras() }, arg), mia = api.tope(), vivo = () => api.tope() === mia;
    const k = await clave();
    let motor;
    try { motor = await crearMotor(c, k); } catch (e) { aviso(mensajeError(e)); return atras(); }
    const t0 = Date.now(), fin = t0 + c.min * 60000, trans = [], VOZ = { acento: P().acento, voz: 1 };
    let terminado = false, ocupado = false;
    vista('Conversar con IA', `<div class="llamada"><div class="llamada-cab"><span class="avatar-chico" aria-hidden="true">${c.e}</span><div style="flex:1"><b>${esc(c.quien)}</b> · <span class="suave chico">${esc(c.t)}</span><div class="suave chico"><span id="c-t">${fmt(c.min * 60)}</span> · ${esc(motor.nombre)}</div></div><button class="redondo rojo chico-btn" id="c-colgar" aria-label="Terminar">✕</button></div>
      <div class="chat" id="chat" aria-live="polite"></div><div id="c-ctrl"></div></div>`, { menu: 'practicar' });
    const quedan = () => Math.max(0, Math.ceil((fin - Date.now()) / 60000));
    const tick = setInterval(() => { if (!vivo() || terminado) return clearInterval(tick); const el = $('#c-t'); if (el) el.textContent = fmt(Math.max(0, (fin - Date.now()) / 1000)); api.vivo(); }, 1000);
    const burbuja = (cl, html) => { const d = document.createElement('div'); d.className = 'burbuja ' + cl; d.innerHTML = html; $('#chat').appendChild(d); d.scrollIntoView({ block: 'end', behavior: 'smooth' }); return d; };
    en('#c-colgar', () => { Nativo.callar(); terminar(); });
    const recOk = await Nativo.hayReconocimiento();
    function controles() {
      $('#c-ctrl').innerHTML = `<div class="fila">${recOk ? '<button class="boton primario" id="c-mic">🎤 Hablar</button>' : ''}<button class="boton" id="c-rep">🔁 Repetir</button></div>
        <form id="c-f" class="fila"><input id="c-in" autocomplete="off" autocapitalize="off" placeholder="O escribe en inglés" aria-label="Tu respuesta"><button class="boton ${recOk ? '' : 'primario'}" style="flex:0 0 96px;margin:4px 0 12px">Enviar</button></form>`;
      $('#c-f').onsubmit = ev => { ev.preventDefault(); const v = $('#c-in').value.trim(); if (v) { $('#c-in').value = ''; turno(v); } };
      $('#c-rep').onclick = () => { const u = trans.filter(x => x.q === 'ia').pop(); if (u) Nativo.hablar(u.t, VOZ); };
      const mic = $('#c-mic');
      if (mic) mic.onclick = async () => {
        mic.disabled = true; mic.textContent = '🎤 Te escucho…'; Nativo.callar();
        const d = await Nativo.reconocer(P().acento);
        if (!vivo() || terminado) return;
        mic.disabled = false; mic.textContent = '🎤 Hablar';
        if (d) turno(d); else aviso('No te escuché. Prueba otra vez o escribe.');
      };
    }
    async function turno(texto, oculto) {
      if (ocupado || terminado) return; ocupado = true;
      if (!oculto) { burbuja('yo', esc(texto)); trans.push({ q: 'yo', t: texto }); registrar('conversacion', true); }
      const pensando = burbuja('ella', '<span class="suave">…</span>');
      try {
        const r = await motor.decir(texto + ` [${quedan()} minutes left]`);
        if (!vivo() || terminado) return;
        pensando.textContent = r; trans.push({ q: 'ia', t: r });
        ocupado = false;
        await Nativo.hablar(r, VOZ);
        if (quedan() === 0 && trans.filter(x => x.q === 'ia').length > 1 && /\b(bye|goodbye|take care|see you)\b/i.test(r)) terminar();
      } catch (e) { pensando.remove(); ocupado = false; if (vivo()) burbuja('nota', esc(mensajeError(e))); }
    }
    controles();
    turno('(The call starts now. Greet the learner and open the conversation.)', true);

    async function terminar() {
      if (terminado || !vivo()) return; terminado = true; clearInterval(tick); Nativo.callar();
      const seg = (Date.now() - t0) / 1000, mios = trans.filter(x => x.q === 'yo'), nPal = mios.reduce((s, x) => s + x.t.split(/\s+/).filter(Boolean).length, 0);
      P().charlas = (P().charlas || []).concat({ f: Date.now(), id: c.id, seg: Math.round(seg), turnos: mios.length, palabras: nPal }).slice(-30); guardar();
      if (!mios.length) return atras();
      vista('Tu informe', '<div class="centro"><img src="img/coti/piensa.webp" class="coti-mediano" alt=""><p>Cotí está revisando tu conversación…</p></div>', { menu: 'practicar' });
      let inf = null;
      try { const t = await motor.informe(PIDE_INFORME(c, trans.map((x, i) => `${i} ${x.q === 'yo' ? 'LEARNER' : 'AI'}: ${x.t}`).join('\n'), seg, nPal)); inf = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()); }
      catch (e) { console.warn('informe', e); }
      if (!vivo()) return;
      informe(c, inf, seg, mios.length, nPal);
    }
  };

  function informe(c, inf, seg, turnos, nPal) {
    const lst = (xs, f) => (Array.isArray(xs) ? xs : []).map(f).join('');
    const errs = inf && Array.isArray(inf.errores) ? inf.errores.filter(e => e && e.dijiste && e.mejor) : [];
    vista('Tu informe', `<div class="centro"><div class="grande">${!inf ? '📞' : (inf.fluidez && inf.fluidez.puntos >= 70) ? '🌟' : '💪'}</div><h2>${turnos} turnos · ${nPal} palabras · ${fmt(seg)}</h2>${inf && inf.nivel ? `<p>Nivel estimado en esta charla: <b>${esc(inf.nivel)}</b></p>` : ''}</div>
      ${!inf ? '<p class="suave">No se pudo preparar el informe esta vez (la IA no respondió). Tu práctica sí quedó registrada.</p>' : `
      ${inf.fluidez ? `<div class="caja"><b>Fluidez: ${esc(inf.fluidez.puntos)} / 100</b><p class="suave chico">${esc(inf.fluidez.comentario || '')}</p></div>` : ''}
      ${errs.length ? `<h3>Para mejorar</h3>${lst(errs, e => `<div class="caja error-nota"><p class="mal-texto">✗ ${esc(e.dijiste)}</p><p class="bien-texto">✓ ${esc(e.mejor)} <button class="icono" data-voz="${esc(e.mejor)}" aria-label="Escuchar">🔊</button></p><p class="suave chico">${esc(e.regla || '')}</p></div>`)}
        <button class="boton" id="cuad">📒 Anotar en mi cuaderno de errores</button>` : ''}
      ${inf.vocabulario && inf.vocabulario.length ? `<h3>Palabras que te habrían ayudado</h3>${lst(inf.vocabulario, v => `<div class="caja"><b>${esc(v.en)}</b> — ${esc(v.es || '')} <button class="icono" data-voz="${esc(v.en)}" aria-label="Escuchar">🔊</button>${v.ejemplo ? `<p class="suave chico">${esc(v.ejemplo)}</p>` : ''}</div>`)}` : ''}
      ${inf.fortalezas && inf.fortalezas.length ? `<h3>Lo hiciste bien</h3><ul>${lst(inf.fortalezas, t => `<li>${esc(t)}</li>`)}</ul>` : ''}
      ${inf.metas && inf.metas.length ? `<h3>Para la próxima</h3><ul>${lst(inf.metas, t => `<li>${esc(t)}</li>`)}</ul>` : ''}`}
      <button class="boton primario" id="ok">Continuar</button><button class="boton" id="otra">Otra conversación</button>`, { menu: 'practicar' });
    en('[data-voz]', b => Nativo.hablar(b.dataset.voz, { acento: P().acento }));
    en('#cuad', b => {
      const cu = P().cuaderno = P().cuaderno || [];
      errs.forEach(e => { if (!cu.some(x => x.t === e.dijiste && x.c === e.mejor)) cu.unshift({ f: Date.now(), p: 'En una conversación (' + c.t + ') dijiste:', t: String(e.dijiste).slice(0, 200), c: String(e.mejor).slice(0, 200), x: e.regla || '', en: '', n: 1 }); });
      cu.length = Math.min(cu.length, 150); guardar(); b.disabled = true; b.textContent = '✅ Anotado en tu cuaderno';
    });
    en('#ok', () => atras()); en('#otra', () => { atras(); });
    if (inf && inf.fluidez && inf.fluidez.puntos >= 70 && window.Coti) Coti.celebrar();
  }

  return { recifrar, ESCENAS, DEBATES, gemini, clave, mensajeError };
};
