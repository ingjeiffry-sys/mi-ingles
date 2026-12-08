// Lógica pura de Mi Inglés (sin pantalla ni almacenamiento): se prueba con node (tests/logica.test.js).
(function (raiz) {
  'use strict';
  const DIA = 864e5, MIN = 6e4;
  const NIVELES = ['A1', 'A2', 'B1', 'B2', 'C1'];

  // ---- Repaso espaciado FSRS-4.5 (pesos por defecto, retención objetivo 90 %). q: 1 Otra vez, 3 Difícil, 4 Bien, 5 Fácil ----
  // Campos: s = estabilidad (días), d = dificultad (1-10), ult = último repaso. int/vence/reps/fallos/vistas se mantienen para la app.
  // Tarjetas viejas de SM-2 (sin s) se convierten al primer repaso: s = intervalo que tenían, d según su factor ef.
  const W = [0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616, 0.1544, 1.0824, 1.9813, 0.0953, 0.2975, 2.2042, 0.2407, 2.9466, 0.5034, 0.6567];
  const DECAY = -0.5, FACTOR = 19 / 81;
  const lim = (x, a, b) => Math.min(b, Math.max(a, x));
  const recuerdo = (dias, s) => Math.pow(1 + FACTOR * dias / s, DECAY);
  const d0 = g => lim(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
  function nuevaTarjeta(en, ahora) { return { en, ef: 2.5, reps: 0, int: 0, vence: ahora, fallos: 0, vistas: 0 }; }
  function desdeSM2(t) {
    if (t.s || !t.reps) return t;
    const int = Math.max(t.int || 1, 1);
    return Object.assign({}, t, { s: int, d: lim(10 - ((t.ef || 2.5) - 1.3) * (5 / 1.2), 1, 10), ult: (t.vence || 0) - int * DIA });
  }
  function repasar(t0, q, ahora) {
    const t = desdeSM2(t0), c = Object.assign({}, t), g = q < 3 ? 1 : q === 3 ? 2 : q === 4 ? 3 : 4;
    c.vistas = (c.vistas || 0) + 1;
    if (!c.s) { c.s = W[g - 1]; c.d = d0(g); }
    else {
      const r = recuerdo(Math.max(0, (ahora - (c.ult || ahora)) / DIA), c.s);
      const d = lim(W[7] * d0(4) + (1 - W[7]) * (c.d - W[6] * (g - 3)), 1, 10);
      c.s = g === 1
        ? Math.min(c.s, W[11] * Math.pow(c.d, -W[12]) * (Math.pow(c.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)))
        : c.s * (1 + Math.exp(W[8]) * (11 - c.d) * Math.pow(c.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
      c.d = d;
    }
    c.s = +c.s.toFixed(4); c.d = +c.d.toFixed(4); c.ult = ahora;
    if (g === 1) { c.reps = 0; c.int = 0; c.fallos = (c.fallos || 0) + 1; c.vence = ahora + 10 * MIN; return c; }
    c.reps = (c.reps || 0) + 1;
    c.int = lim(Math.round(c.s), 1, 36500); // con retención 0.9 el intervalo de FSRS-4.5 es igual a s
    c.vence = ahora + c.int * DIA;
    return c;
  }
  const dominada = t => t.int >= 21;
  const dificil = t => (t.fallos || 0) >= 3 && !dominada(t);

  // ---- Fechas locales del teléfono ----
  const fecha = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const menosDias = (f, n) => { const [y, m, d] = f.split('-').map(Number); return fecha(new Date(y, m - 1, d - n, 12).getTime()); };
  const semana = f => { const [y, m, d] = f.split('-').map(Number); const t = new Date(y, m - 1, d, 12); const lunes = new Date(t); lunes.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return fecha(lunes.getTime()); };

  // Racha: días seguidos con la meta cumplida. Un día sin cumplir por semana (lunes a domingo) no la rompe.
  // dias = {'2026-12-01': segundos, ...}; si hoy aún no se cumple, se cuenta desde ayer.
  function racha(dias, metaMin, hoy) {
    const ok = f => (dias[f] || 0) >= metaMin * 60;
    let f = ok(hoy) ? hoy : menosDias(hoy, 1), n = 0;
    const libres = {};
    for (let i = 0; i < 3660; i++, f = menosDias(f, 1)) {
      if (ok(f)) { n++; continue; }
      const s = semana(f);
      if (libres[s] || n === 0) break; // shortcut: no se arranca una racha con un día libre
      libres[s] = true;
    }
    return n;
  }

  // ---- Forma base de una palabra para el diccionario (went -> go, studies -> study) ----
  const IRREG_PLURAL = { children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse', geese: 'goose', lives: 'life', wives: 'wife', knives: 'knife', leaves: 'leaf' };
  function candidatos(w, irregulares) {
    w = w.toLowerCase().replace(/[’']s$/, '').replace(/^[^a-z]+|[^a-z'-]+$/g, '');
    const c = [w];
    if (IRREG_PLURAL[w]) c.push(IRREG_PLURAL[w]);
    if (irregulares && irregulares[w]) c.push(irregulares[w]);
    const add = x => { if (x && x.length > 1) c.push(x); };
    if (/ies$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/ied$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/(s|x|z|ch|sh|o)es$/.test(w)) add(w.slice(0, -2));
    if (/s$/.test(w) && !/ss$/.test(w)) add(w.slice(0, -1));
    if (/ed$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (/([b-df-hj-np-tv-z])\1ed$/.test(w)) add(w.slice(0, -3)); }
    if (/ing$/.test(w)) { add(w.slice(0, -3)); add(w.slice(0, -3) + 'e'); if (/([b-df-hj-np-tv-z])\1ing$/.test(w)) add(w.slice(0, -4)); }
    if (/ier$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/iest$/.test(w)) add(w.slice(0, -4) + 'y');
    if (/er$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    if (/est$/.test(w)) { add(w.slice(0, -3)); add(w.slice(0, -2)); }
    if (/ly$/.test(w)) add(w.slice(0, -2));
    return c;
  }
  // Busca primero en el glosario del texto (frases de varias palabras incluidas), luego en el diccionario.
  function buscar(w, dic, irregulares, glosario) {
    for (const k of candidatos(w, irregulares)) {
      if (glosario && glosario[k]) return { base: k, es: glosario[k] };
      if (dic[k]) return { base: k, es: dic[k].es, d: dic[k] };
    }
    return null;
  }

  // ---- Prueba de nivel: el más alto aprobado en orden (3 de 4 = 75 % ≥ 70 %) ----
  // Prueba de aventura (adaptativa): acierto = sube un nivel, fallo = baja uno. resp = [{nivel, ok}] en orden.
  // proximo = nivel de la siguiente pregunta; nivel = estimado (el de la última pregunta si acertó, uno menos si falló).
  function escalera(resp, inicio = 1) {
    let i = inicio;
    for (const r of resp) i = Math.max(0, Math.min(NIVELES.length - 1, NIVELES.indexOf(r.nivel) + (r.ok ? 1 : -1)));
    const u = resp[resp.length - 1];
    return { proximo: NIVELES[i], nivel: u ? NIVELES[Math.max(0, NIVELES.indexOf(u.nivel) - (u.ok ? 0 : 1))] : NIVELES[inicio] };
  }
  // Sopa de letras: coloca cada palabra en horizontal o vertical (sin cruces que choquen) y rellena el resto.
  // Devuelve { celdas: [lado*lado letras], puestas: [{w, i0, paso}] } (paso 1 = horizontal, lado = vertical). Las que no caben se omiten.
  function sopa(palabras, lado = 8, azar = Math.random) {
    const celdas = Array(lado * lado).fill(''), puestas = [];
    for (const w of palabras.map(x => x.toUpperCase()).filter(x => x.length <= lado)) {
      for (let intento = 0; intento < 80; intento++) {
        const horiz = azar() < 0.5, paso = horiz ? 1 : lado;
        const f = Math.floor(azar() * (horiz ? lado : lado - w.length + 1)), c = Math.floor(azar() * (horiz ? lado - w.length + 1 : lado)), i0 = f * lado + c;
        if ([...w].every((l, k) => celdas[i0 + k * paso] === '' || celdas[i0 + k * paso] === l)) { [...w].forEach((l, k) => { celdas[i0 + k * paso] = l; }); puestas.push({ w, i0, paso }); break; }
      }
    }
    const ABC = 'ABCDEFGHIJKLMNOPRSTUVWY';
    return { celdas: celdas.map(l => l || ABC[Math.floor(azar() * ABC.length)]), puestas };
  }
  function nivelPrueba(respuestas) { // [{nivel, ok}]
    let nivel = 'A1';
    for (const n of NIVELES) {
      const r = respuestas.filter(x => x.nivel === n);
      if (!r.length || r.filter(x => x.ok).length / r.length < 0.7) break;
      nivel = n;
    }
    return nivel;
  }

  // ---- Comparar respuestas escritas o dichas ----
  const normalizar = s => String(s).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Marca cada palabra del modelo como dicha (true) o no (false), en orden.
  function compararPalabras(modelo, dicho) {
    const d = normalizar(dicho).split(' ');
    let j = 0;
    return normalizar(modelo).split(' ').map(w => { const k = d.indexOf(w, j); if (k >= 0) { j = k + 1; return { w, ok: true }; } return { w, ok: false }; });
  }
  const parecido = (modelo, dicho) => { const r = compararPalabras(modelo, dicho); return r.filter(x => x.ok).length / r.length; };

  const mezclar = (a, rnd = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const palabrasPorMeta = m => ({ 5: 5, 10: 7, 15: 10, 20: 12 })[m] || 7;

  // ---- Subtítulos .srt / .vtt -> [{ini, fin, txt}] en segundos ----
  const segundos = s => { const m = String(s).match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0')) / 1000 : NaN; };
  function leerSubtitulos(texto) {
    const out = [];
    for (const bloque of String(texto).replace(/^﻿/, '').replace(/\r/g, '').split(/\n\s*\n/)) {
      const ls = bloque.split('\n'), k = ls.findIndex(l => l.includes('-->')); if (k < 0) continue;
      const [a, b] = ls[k].split('-->'), ini = segundos(a), fin = segundos(b);
      const txt = ls.slice(k + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
      if (!isNaN(ini) && !isNaN(fin) && txt) out.push({ ini, fin, txt });
    }
    return out.sort((x, y) => x.ini - y.ini);
  }
  // La línea de la otra lista que más se solapa en el tiempo (subtítulo en español de una línea en inglés).
  function solapada(linea, lista) {
    let mejor = null, max = 0;
    for (const x of lista || []) { const s = Math.min(linea.fin, x.fin) - Math.max(linea.ini, x.ini); if (s > max) { max = s; mejor = x; } }
    return mejor;
  }

  // ---- Recuerdo graduado (manos libres): cada frase vuelve a los 0, 2, 5 y 10 turnos de su presentación ----
  function secuenciaRecuerdo(n, saltos = [0, 2, 5, 10]) {
    const ev = [];
    for (let i = 0; i < n; i++) saltos.forEach((s, k) => ev.push({ i, k, t: i * 2 + s }));
    return ev.sort((a, b) => a.t - b.t || b.k - a.k);
  }

  // ---- Llamadas: ¿lo dicho vale como respuesta? 1 si trae todas las palabras clave de alguna respuesta; si no, el mejor parecido ----
  function cumpleRespuesta(dicho, respuestas) {
    const ws = new Set(normalizar(dicho).split(' ')); let mejor = 0;
    for (const r of respuestas) {
      const cl = (r.clave || []).map(normalizar).filter(Boolean);
      if (cl.length && cl.every(k => k.split(' ').every(x => ws.has(x)))) return 1;
      mejor = Math.max(mejor, parecido(r.en, dicho));
    }
    return mejor;
  }

  // ---- Corrige el error: palabras de la oración y cuáles forman el error ----
  function tokensError(mal, error) {
    const ini = mal.indexOf(error), fin = ini + error.length, tokens = [], malos = [];
    const re = /\S+/g; let m;
    while ((m = re.exec(mal))) { if (ini >= 0 && m.index < fin && m.index + m[0].length > ini) malos.push(tokens.length); tokens.push(m[0]); }
    return { tokens, malos };
  }
  // Lo que va en lugar del error: las palabras de «bien» que no coinciden al inicio ni al final con «mal» ('' si solo sobraba algo)
  function correccion(mal, bien) {
    const a = mal.split(/\s+/).filter(Boolean), b = bien.split(/\s+/).filter(Boolean); let p = 0, s = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    return b.slice(p, b.length - s).join(' ');
  }

  // Archivo de calendario (.ics): evento diario a la hora hh:mm (hora local, sin zona), duración = meta en minutos, con alarma.
  function ics(hora, meta, hoyMs) {
    const [h, m] = String(hora || '19:00').split(':').map(Number), d = new Date(hoyMs), p2 = n => String(n).padStart(2, '0');
    const dia = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()), sello = new Date(hoyMs).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ciguapp//ES', 'BEGIN:VEVENT', 'UID:practica-diaria@ciguapp', 'DTSTAMP:' + sello,
      `DTSTART:${dia}T${p2(h)}${p2(m)}00`, `DURATION:PT${Math.max(5, +meta || 10)}M`, 'RRULE:FREQ=DAILY', 'SUMMARY:Practicar inglés con Ciguapp',
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Cotí te espera', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }

  // Motor 1 con ramas: la respuesta esperada que más se parece a lo dicho → { k: índice, s: 0..1 } (1 = dijo todas sus palabras clave).
  function mejorRespuesta(dicho, respuestas) {
    const ws = new Set(normalizar(dicho).split(' ')); let k = 0, s = 0;
    respuestas.forEach((r, i) => {
      const cl = (r.clave || []).map(normalizar).filter(Boolean);
      const v = cl.length && cl.every(c => c.split(' ').every(x => ws.has(x))) ? 1 : parecido(r.en, dicho);
      if (v > s) { s = v; k = i; }
    });
    return { k, s };
  }
  // Errores típicos de hispanohablantes (sin IA): patrón → corrección y regla. Devuelve [{ dijiste, mejor, regla }].
  const PATRONES = [
    [/\bi have (\d+) years( old)?\b/i, (m, n) => `I'm ${n} years old`, 'La edad se dice con «be»: I am … years old.'],
    [/\bpeople is\b/i, () => 'people are', '«People» es plural: people are.'],
    [/(?<!\b(?:does|did|do|will|can|could|would|should|to|let|make|help|may|might|must)\s)\b(he|she|it) (go|have|do|want|like|need|live|work)\b/i, (m, p, v) => `${p} ${v === 'have' ? 'has' : v === 'do' ? 'does' : v === 'go' ? 'goes' : v + 's'}`, 'Tercera persona (he, she, it): el verbo lleva -s.'],
    [/\b(he|she|it) don'?t\b/i, (m, p) => `${p} doesn't`, 'Con he, she o it se usa «doesn\'t».'],
    [/\bi am agree\b/i, () => 'I agree', '«Agree» ya es verbo: I agree (sin «am»).'],
    [/\bmore (big|small|cheap|fast|easy|good|bad)\b/i, (m, a) => ({ big: 'bigger', small: 'smaller', cheap: 'cheaper', fast: 'faster', easy: 'easier', good: 'better', bad: 'worse' })[a.toLowerCase()], 'Adjetivos cortos: -er (bigger), no «more big».'],
    [/\bdepend of\b/i, () => 'depends on', 'Se dice «depend on».'],
    [/\b(yesterday|last (?:night|week|year)) i (go|eat|buy|have|see|do)\b/i, (m, t, v) => `${t} I ${({ go: 'went', eat: 'ate', buy: 'bought', have: 'had', see: 'saw', do: 'did' })[v.toLowerCase()]}`, 'Con yesterday o last … el verbo va en pasado.'],
    [/\bexplain me\b/i, () => 'explain to me', 'Se dice «explain to me».'],
    [/\bthe (life|nature|people) is\b/i, (m, n) => `${n} is`, 'En general, sin «the»: life is…'],
    [/\bi want that you\b/i, () => 'I want you to', '«Want» + persona + to: I want you to…'],
    [/\bcan you repeat me\b/i, () => 'can you repeat that', 'Se dice «Can you repeat that?».']
  ];
  function erroresTipicos(frases) {
    const vistos = new Set(), out = [];
    for (const f of frases) for (const [re, arreglo, regla] of PATRONES) {
      const m = String(f).match(re); if (!m) continue;
      const mejor = arreglo(...m); if (!mejor || vistos.has(m[0].toLowerCase())) continue;
      vistos.add(m[0].toLowerCase()); out.push({ dijiste: m[0], mejor, regla });
    }
    return out;
  }

  const L = { correccion, ics, mejorRespuesta, erroresTipicos, DIA, MIN, NIVELES, nuevaTarjeta, repasar, dominada, dificil, fecha, menosDias, racha, candidatos, buscar, nivelPrueba, escalera, sopa, normalizar, compararPalabras, parecido, mezclar, palabrasPorMeta, leerSubtitulos, solapada, secuenciaRecuerdo, cumpleRespuesta, tokensError };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else raiz.Logica = L;
})(this);
