// Puente con el teléfono (Capacitor) y respaldo web para probar en la PC. Nada de esto usa internet.
window.Nativo = (function () {
  'use strict';
  const P = () => (window.Capacitor && window.Capacitor.Plugins) || {};
  const esApk = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const CARPETA = 'MiIngles';

  // ---- Voz: primero grabaciones humanas (Edge-TTS, voz/<clave>.mp3); si no hay, la voz más natural del equipo ----
  let token = 0, audio = null;
  const claveVoz = t => { let h = 0x811c9dc5; const s = String(t).trim().toLowerCase().replace(/\s+/g, ' '); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const GRAB = new Set(self.VOCES || []);
  const tieneGrabacion = t => GRAB.has(claveVoz(t));
  // Puntaje de una voz del sistema: las neuronales/naturales suenan humanas; las «compactas» o eSpeak, robóticas
  const puntaje = v => (/natural|neural|online|premium|enhanced|siri|wavenet/i.test(v.name) ? 10 : 0) + (/google/i.test(v.name) ? 5 : 0) + (v.localService ? 0 : 2) - (/espeak|compact|desktop|robot/i.test(v.name) ? 8 : 0);
  function grabacion(k, rate, mio) {
    return new Promise(ok => {
      audio = new Audio('voz/' + k + '.mp3'); audio.playbackRate = rate; audio.preservesPitch = true;
      audio.onended = () => ok(mio === token); audio.onerror = () => ok(null); // null = probar con la voz del sistema
      audio.play().catch(() => ok(null));
    });
  }
  async function hablar(texto, op = {}) {
    const lang = op.acento || 'en-US', rate = op.vel || 1, mio = ++token;
    if (audio) { audio.pause(); audio = null; }
    const k = claveVoz(op.voz != null ? op.voz + '|' + texto : texto); // personajes (op.voz = número) tienen su propia grabación
    if (lang === 'en-US' && GRAB.has(k)) { // shortcut: grabaciones solo en acento de EE. UU.; en-GB usa la mejor voz del equipo
      if (window.speechSynthesis) speechSynthesis.cancel();
      const r = await grabacion(k, rate, mio);
      if (r !== null) return r;
    }
    const T = P().TextToSpeech;
    if (T) { try { await T.speak({ text: texto, lang, rate, category: 'playback' }); } catch (e) { console.warn('voz', e); return false; } return mio === token; }
    if (!window.speechSynthesis) return false;
    return new Promise(ok => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = lang; u.rate = rate; u.pitch = op.tono || 1;
      const todas = speechSynthesis.getVoices().slice().sort((a, b) => puntaje(b) - puntaje(a)), mismo = todas.filter(x => x.lang.replace('_', '-') === lang);
      // op.voz = número de personaje: elige otra voz del idioma (cualquier acento) para diálogos y llamadas
      const vs = op.voz != null ? todas.filter(x => x.lang.toLowerCase().startsWith(lang.slice(0, 2))) : mismo;
      const v = vs.length ? vs[(op.voz || 0) % vs.length] : null;
      if (v) u.voice = v;
      u.onend = () => ok(mio === token); u.onerror = () => ok(false);
      speechSynthesis.speak(u);
    });
  }
  function callar() { token++; if (audio) { audio.pause(); audio = null; } const T = P().TextToSpeech; if (T) T.stop().catch(() => {}); else if (window.speechSynthesis) speechSynthesis.cancel(); }
  const hayVoz = () => !!(P().TextToSpeech || window.speechSynthesis);

  // ---- Reconocimiento de voz: devuelve el texto oído, o null ----
  async function hayReconocimiento() {
    const S = P().SpeechRecognition;
    if (S) { try { return (await S.available()).available; } catch { return false; } }
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  async function reconocer(lang = 'en-US') {
    const S = P().SpeechRecognition;
    if (S) {
      try {
        let p = await S.checkPermissions(); if (p.speechRecognition !== 'granted') p = await S.requestPermissions();
        if (p.speechRecognition !== 'granted') return null;
        const r = await S.start({ language: lang, maxResults: 1, partialResults: false, popup: false });
        return (r.matches || [])[0] || null;
      } catch (e) { console.warn('reconocer', e); return null; }
    }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return null;
    return new Promise(ok => {
      const r = new R(); r.lang = lang; r.maxAlternatives = 1;
      r.onresult = e => ok(e.results[0][0].transcript); r.onerror = () => ok(null); r.onnomatch = () => ok(null);
      r.start();
    });
  }

  // ---- Grabar la voz del usuario (para escucharla junto al modelo) ----
  let grab = null;
  async function grabar() {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    const partes = [], m = new MediaRecorder(s);
    m.ondataavailable = e => partes.push(e.data);
    const fin = new Promise(ok => { m.onstop = () => { s.getTracks().forEach(t => t.stop()); ok(URL.createObjectURL(new Blob(partes, { type: m.mimeType }))); }; });
    m.start(); grab = { m, fin };
  }
  async function pararGrabacion() { if (!grab) return null; const g = grab; grab = null; g.m.stop(); return g.fin; }

  // ---- Archivos: Documentos/MiIngles en el teléfono; descarga normal en la PC ----
  async function guardarArchivo(nombre, texto) {
    const F = P().Filesystem;
    if (F) {
      await F.writeFile({ path: CARPETA + '/' + nombre, data: texto, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
      return 'Documentos/' + CARPETA + '/' + nombre;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' })); a.download = nombre; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return 'Descargas/' + nombre;
  }
  // Deja solo las 'quedan' copias automáticas más nuevas de ese perfil.
  async function limpiarCopias(prefijo, quedan) {
    const F = P().Filesystem; if (!F) return;
    try {
      const r = await F.readdir({ path: CARPETA, directory: 'DOCUMENTS' });
      const viejas = r.files.map(f => f.name || f).filter(n => n.startsWith(prefijo)).sort().reverse().slice(quedan);
      for (const n of viejas) await F.deleteFile({ path: CARPETA + '/' + n, directory: 'DOCUMENTS' });
    } catch (e) { console.warn('copias', e); }
  }
  async function compartir(nombre, texto) {
    const F = P().Filesystem, S = P().Share;
    if (F && S) {
      const r = await F.writeFile({ path: nombre, data: texto, directory: 'CACHE', encoding: 'utf8' });
      await S.share({ title: nombre, url: r.uri, dialogTitle: 'Compartir respaldo' });
      return true;
    }
    if (navigator.share) { try { await navigator.share({ files: [new File([texto], nombre, { type: 'application/json' })] }); return true; } catch { return false; } }
    return false;
  }

  // ---- Recordatorio diario: [{at(ms), titulo, cuerpo}] reemplaza todo lo programado ----
  async function programarAvisos(lista) {
    const N = P().LocalNotifications;
    if (!N) return 'sin-plugin';
    try {
      const pend = await N.getPending();
      if (pend.notifications.length) await N.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
      if (!lista.length) return 'ok';
      let perm = await N.checkPermissions(); if (perm.display !== 'granted') perm = await N.requestPermissions();
      if (perm.display !== 'granted') return 'sin-permiso';
      await N.schedule({ notifications: lista.map((x, i) => ({ id: i + 1, title: x.titulo, body: x.cuerpo, schedule: { at: new Date(x.at), allowWhileIdle: true } })) });
      return 'ok';
    } catch (e) { console.warn('avisos', e); return 'error'; }
  }

  return { esApk, hablar, callar, claveVoz, tieneGrabacion, hayVoz, hayReconocimiento, reconocer, grabar, pararGrabacion, guardarArchivo, limpiarCopias, compartir, programarAvisos };
})();
