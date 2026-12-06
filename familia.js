// Perfiles de familia: un adulto (tutor) crea o agrega perfiles de niño, ve su progreso y les cambia el PIN.
// El niño guarda tutor = id del adulto. Pasar el niño a perfil de adulto pide el PIN del tutor (app.js). Todo local, sin servidor.
window.registrarFamilia = function (api, PANT) {
  'use strict';
  const { vista, en, esc, aviso, dialogo, confirmar, DB, Cripto, L, hoy, perfil, perfilNuevo, AVATARES } = api;
  const MAX = 5;

  const pedirPinNuevo = async (titulo, quien) => {
    const r = await dialogo(titulo, `<form><p>Nuevo PIN de ${esc(quien)} (4 a 6 números).</p><input name="a" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="PIN nuevo">
      <input name="b" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="Repite el PIN" placeholder="Repite el PIN"></form>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Guardar', clase: 'primario' }]);
    if (r.id !== 'si') return null;
    if (!/^\d{4,6}$/.test(r.valores.a)) { aviso('El PIN debe tener de 4 a 6 números'); return null; }
    if (r.valores.a !== r.valores.b) { aviso('Los dos PIN no coinciden'); return null; }
    return r.valores.a;
  };

  // Resumen del progreso de un niño (solo lectura de su registro).
  function resumen(k) {
    const d = hoy(), min = n => Math.round([...Array(n)].reduce((s, _, j) => s + ((k.dias || {})[L.menosDias(d, j)] || 0), 0) / 60);
    const dias = Object.keys(k.dias || {}).filter(f => k.dias[f] > 0).sort(), ult = dias[dias.length - 1];
    return { racha: L.racha(k.dias || {}, k.meta, d), hoyMin: min(1), semana: min(7), dominadas: Object.values(k.tarjetas || {}).filter(L.dominada).length,
      ult: !ult ? 'todavía no practica' : ult === d ? 'practicó hoy' : ult === L.menosDias(d, 1) ? 'practicó ayer' : 'practicó el ' + ult.split('-').reverse().join('/') };
  }

  PANT.familia = async () => {
    const P = perfil(), todos = await DB.listar();
    const mios = todos.filter(k => k.tutor === P.id), sueltos = todos.filter(k => k.modo === 'nino' && !k.tutor && k.id !== P.id);
    vista('Familia', `<p class="suave">Crea perfiles para tus niños, mira cómo van y cámbiales el PIN si lo olvidan. Sus datos se quedan en este teléfono.</p>
      ${mios.length ? mios.map(k => { const r = resumen(k); return `<div class="caja familia-nino">
        <div class="fila" style="align-items:center"><span style="font-size:2rem;flex:none">${esc(k.avatar)}</span><div style="flex:1"><b>${esc(k.nombre)}</b><br><span class="suave chico">Nivel ${esc(k.nivel)} · ${esc(r.ult)}</span></div></div>
        <div class="rejilla-datos"><div><b>${r.hoyMin}</b><span>min hoy</span></div><div><b>${r.semana}</b><span>min en 7 días</span></div><div><b>🔥 ${r.racha}</b><span>días seguidos</span></div><div><b>${r.dominadas}</b><span>palabras dominadas</span></div><div><b>🪙 ${k.monedas || 0}</b><span>monedas</span></div><div><b>${k.meta}</b><span>min de meta</span></div></div>
        <div class="fila"><button class="boton" data-pin="${esc(k.id)}">Cambiar PIN</button><button class="boton" data-quitar="${esc(k.id)}">Quitar</button></div></div>`; }).join('')
        : '<div class="caja centro"><p>Todavía no tienes niños en tu familia.</p></div>'}
      ${todos.length < MAX ? '<button class="boton primario" id="f-crear">➕ Crear perfil de niño</button>' : `<p class="suave chico">Ya hay ${MAX} perfiles en este teléfono, el máximo.</p>`}
      ${sueltos.length ? `<h3>Perfiles de niño sin tutor</h3>${sueltos.map(k => `<button class="lista-item" data-sumar="${esc(k.id)}"><span style="font-size:1.6rem">${esc(k.avatar)}</span><b style="flex:1">${esc(k.nombre)}</b><span class="etiqueta">Agregar</span></button>`).join('')}` : ''}`);

    const buscar = id => todos.find(k => k.id === id);
    en('#f-crear', async () => {
      const r = await dialogo('Perfil de niño', `<form><label>Nombre</label><input name="nom" maxlength="30" autocomplete="off" aria-label="Nombre">
        <label>Avatar</label><select name="av" aria-label="Avatar">${AVATARES.map(a => `<option>${a}</option>`).join('')}</select>
        <label>Minutos por día</label><select name="meta" aria-label="Minutos por día">${[5, 10, 15].map(m => `<option value="${m}" ${m === 10 ? 'selected' : ''}>${m} min</option>`).join('')}</select>
        <label>PIN del niño (4 a 6 números)</label><input name="a" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="PIN">
        <input name="b" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="Repite el PIN" placeholder="Repite el PIN"></form>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Crear', clase: 'primario' }]);
      if (r.id !== 'si') return;
      const v = r.valores, nom = (v.nom || '').trim();
      if (!nom) return aviso('Escribe el nombre');
      if (!/^\d{4,6}$/.test(v.a)) return aviso('El PIN debe tener de 4 a 6 números');
      if (v.a !== v.b) return aviso('Los dos PIN no coinciden');
      if ((await DB.listar()).length >= MAX) return aviso(`Ya hay ${MAX} perfiles en este teléfono.`);
      const k = perfilNuevo(nom, v.av || AVATARES[0], await Cripto.hashPin(v.a), +v.meta || 10, []);
      Object.assign(k, { modo: 'nino', tutor: P.id, inicioPend: true }); // al entrar por primera vez hace la prueba de nivel
      await DB.guardar(k); aviso(`Perfil de ${nom} creado`); PANT.familia();
    });
    en('[data-pin]', async b => {
      const k = buscar(b.dataset.pin), pin = await pedirPinNuevo('Cambiar PIN', k.nombre); if (!pin) return;
      Object.assign(k, await Cripto.hashPin(pin), { fallosPin: 0, bloqueo: 0 }); await DB.guardar(k); aviso(`PIN de ${k.nombre} cambiado`);
    });
    en('[data-quitar]', async b => {
      const k = buscar(b.dataset.quitar);
      if (!(await confirmar('Quitar de la familia', `${k.nombre} sigue con su perfil y su progreso, pero ya no estará a tu cargo.`, 'Quitar'))) return;
      delete k.tutor; await DB.guardar(k); PANT.familia();
    });
    en('[data-sumar]', async b => { // agregar un niño que ya tenía perfil: pide SU PIN, para que nadie se lo lleve sin saberlo
      const k = buscar(b.dataset.sumar);
      const r = await dialogo(`Agregar a ${k.nombre}`, `<form><p>Escribe el PIN de ${esc(k.nombre)}.</p><input name="pin" type="password" inputmode="numeric" class="pin" maxlength="6" autocomplete="off" aria-label="PIN"></form>`, [{ id: 'no', t: 'Cancelar' }, { id: 'si', t: 'Agregar', clase: 'primario' }]);
      if (r.id !== 'si') return;
      if (!(await Cripto.pinCorrecto(r.valores.pin, k))) return aviso('PIN incorrecto');
      k.tutor = P.id; await DB.guardar(k); aviso(`${k.nombre} está en tu familia`); PANT.familia();
    });
  };

  // Tutor de un perfil (o null si no tiene o ya no existe en el teléfono).
  const tutorDe = async k => (k && k.tutor ? (await DB.listar()).find(x => x.id === k.tutor) || null : null);
  return { tutorDe, resumen };
};
