// Panel del administrador de la IA de prueba. El token vive solo en esta pestaña (sessionStorage).
(() => {
  const PROXY = 'https://ciguapp-ia.jeiffry.workers.dev';
  const $ = s => document.querySelector(s), msg = t => { $('#msg').textContent = t; };
  let tok = sessionStorage.getItem('ciguapp-admin') || '';

  async function pedir(cuerpo) {
    const r = await fetch(PROXY + '/admin', { method: cuerpo ? 'POST' : 'GET', headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { sessionStorage.removeItem('ciguapp-admin'); tok = ''; $('#panel').hidden = true; $('#f-entrar').hidden = false; throw new Error('Token incorrecto'); }
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }
  function pintar(c) {
    $('#f-entrar').hidden = true; $('#panel').hidden = false;
    $('#activa').checked = c.activa;
    $('#lista').innerHTML = c.claves.length ? c.claves.map((k, i) => `<div class="lista-item"><span>🔑 ${k}</span><button class="boton peligro" data-i="${i}" style="flex:0 0 auto;width:auto">Quitar</button></div>`).join('') : '<p class="suave">Sin claves todavía.</p>';
    document.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => accion({ accion: 'quitar', i: +b.dataset.i }, 'Clave quitada'); });
  }
  async function accion(cuerpo, ok) { try { pintar(await pedir(cuerpo)); msg(ok || ''); } catch (e) { msg(e.message); } }

  $('#f-entrar').onsubmit = ev => { ev.preventDefault(); tok = $('#tok').value.trim(); $('#tok').value = ''; sessionStorage.setItem('ciguapp-admin', tok); accion(null, 'Listo'); };
  $('#activa').onchange = e => accion({ accion: 'activar', valor: e.target.checked }, e.target.checked ? 'IA de prueba encendida' : 'IA de prueba apagada');
  $('#f-agregar').onsubmit = ev => { ev.preventDefault(); const k = $('#nueva').value.trim(); $('#nueva').value = ''; if (k) { msg('Probando la clave…'); accion({ accion: 'agregar', clave: k }, 'Clave agregada'); } };
  if (tok) accion(null);
})();
