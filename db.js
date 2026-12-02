// IndexedDB: un registro por perfil (todo su progreso junto). Pocos cientos de KB por perfil.
window.DB = (function () {
  'use strict';
  let conexion = null;
  function abrir() {
    if (!conexion) conexion = new Promise((ok, mal) => {
      const r = indexedDB.open('mi-ingles', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('perfiles', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    return conexion;
  }
  async function op(modo, fn) {
    const db = await abrir();
    return new Promise((ok, mal) => {
      const tx = db.transaction('perfiles', modo), st = tx.objectStore('perfiles');
      const r = fn(st);
      tx.oncomplete = () => ok(r && r.result);
      tx.onerror = () => mal(tx.error);
    });
  }
  return {
    listar: () => op('readonly', s => s.getAll()),
    guardar: p => op('readwrite', s => s.put(JSON.parse(JSON.stringify(p)))),
    borrar: id => op('readwrite', s => s.delete(id)),
  };
})();
