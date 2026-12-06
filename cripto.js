// PIN (PBKDF2) y archivo de respaldo (suma SHA-256 y cifrado opcional AES-GCM con el PIN). Funciona en el navegador y en node.
(function (raiz) {
  'use strict';
  const sub = () => globalThis.crypto.subtle;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
  const deHex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const b64 = u8 => { let s = ''; new Uint8Array(u8).forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
  const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const VUELTAS = 100000;

  async function derivar(pin, sal, uso) {
    const base = await sub().importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const p = { name: 'PBKDF2', salt: sal, iterations: VUELTAS, hash: 'SHA-256' };
    return uso ? sub().deriveKey(p, base, { name: 'AES-GCM', length: 256 }, false, [uso]) : sub().deriveBits(p, base, 256);
  }
  async function hashPin(pin, salHex) {
    const sal = salHex ? deHex(salHex) : globalThis.crypto.getRandomValues(new Uint8Array(16));
    return { sal: hex(sal), hash: hex(await derivar(pin, sal)) };
  }
  async function pinCorrecto(pin, perfil) { return (await hashPin(pin, perfil.sal)).hash === perfil.hash; }
  const suma = async texto => hex(await sub().digest('SHA-256', enc.encode(texto)));

  // datos = el perfil completo. Devuelve el texto del archivo.
  async function armarRespaldo(datos, resumen, pin) {
    let cuerpo = JSON.stringify(datos), cifrado = null;
    if (pin) {
      const sal = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const c = await sub().encrypt({ name: 'AES-GCM', iv }, await derivar(pin, sal, 'encrypt'), enc.encode(cuerpo));
      cifrado = { sal: hex(sal), iv: hex(iv) }; cuerpo = b64(c);
    }
    return JSON.stringify({ app: 'mi-ingles', version: 1, fecha: new Date().toISOString(), resumen, cifrado, datos: cuerpo, suma: await suma(cuerpo) });
  }
  // Lee y valida sin tocar nada. Lanza Error con un mensaje para el usuario si el archivo no sirve.
  function leerCabecera(texto) {
    let r; try { r = JSON.parse(texto); } catch { throw new Error('El archivo no es un respaldo válido.'); }
    if (!r || r.app !== 'mi-ingles' || typeof r.datos !== 'string') throw new Error('Este archivo no es un respaldo de Ciguapp (Mi Inglés).');
    if (r.version > 1) throw new Error('El respaldo es de una versión más nueva de la app. Actualiza la app.');
    return r;
  }
  async function abrirRespaldo(texto, pin) {
    const r = leerCabecera(texto);
    if (await suma(r.datos) !== r.suma) throw new Error('El archivo está dañado o incompleto. No se cambió nada.');
    let cuerpo = r.datos;
    if (r.cifrado) {
      if (!pin) throw new Error('Este respaldo está protegido con PIN.');
      try { cuerpo = dec.decode(await sub().decrypt({ name: 'AES-GCM', iv: deHex(r.cifrado.iv) }, await derivar(pin, deHex(r.cifrado.sal), 'decrypt'), deB64(cuerpo))); }
      catch { throw new Error('PIN incorrecto para este respaldo.'); }
    }
    const datos = JSON.parse(cuerpo);
    if (!datos || !datos.nombre || !datos.hash || typeof datos.tarjetas !== 'object') throw new Error('El respaldo no tiene un perfil completo. No se cambió nada.');
    return datos;
  }

  // Secreto corto (clave de API de «Mis IAs») cifrado con el PIN: {sal, iv, c}. Lanza Error si el PIN no corresponde.
  async function cifrarTexto(pin, texto) {
    const sal = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    return { sal: hex(sal), iv: hex(iv), c: b64(await sub().encrypt({ name: 'AES-GCM', iv }, await derivar(pin, sal, 'encrypt'), enc.encode(texto))) };
  }
  async function descifrarTexto(pin, o) {
    return dec.decode(await sub().decrypt({ name: 'AES-GCM', iv: deHex(o.iv) }, await derivar(pin, deHex(o.sal), 'decrypt'), deB64(o.c)));
  }

  const C = { hashPin, pinCorrecto, armarRespaldo, leerCabecera, abrirRespaldo, cifrarTexto, descifrarTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else raiz.Cripto = C;
})(this);
