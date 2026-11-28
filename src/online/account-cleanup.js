// SirEdwards Quiz — limpieza LOCAL tras eliminar la cuenta.
//
// Lo usan la PWA (src/online/online.js) y la página externa de eliminación (copia literal en el repositorio raíz:
// siredwards88.github.io/eliminar-cuenta-limpieza.js; si cambia aquí, hay que copiarlo allí).
//
// Reglas:
//  · Solo toca datos si los de este navegador son DE LA CUENTA BORRADA. Si pertenecen a otra cuenta (o no consta de quién
//    son), no se borra nada ni se anula ningún aviso.
//  · Solo claves de Quiz (prefijo «siredwards_quiz_»). El dominio se comparte con otros proyectos: ni sus claves, ni sus
//    cachés, ni sus service workers se tocan. La caché de Quiz solo guarda archivos del juego y se conserva.
//  · La suscripción push que se anula es exclusivamente la del service worker cuyo ámbito es EXACTAMENTE el de Quiz.
//  · Bloquea las escrituras posteriores en esta pestaña y avisa a las demás, para que ninguna vuelva a guardar el progreso.
//
// Script clásico: define `SEQAccountCleanup`.
(function (root) {
  'use strict';

  var PREFIX = 'siredwards_quiz_';
  var MARK = PREFIX + 'account_deleted';          // aviso a otras pestañas: solo una hora, ningún dato de la cuenta
  var ACCOUNT_KEY = PREFIX + 'v1_4_account';
  var SYNC_KEY = PREFIX + 'v1_4_sync';
  var DATASYNC_KEY = PREFIX + 'v2_0_datasync';
  var PUSH_TIMEOUT_MS = 3000;
  var frozen = false;

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  function read(key) { try { return JSON.parse(storage().getItem(key)); } catch (e) { return null; } }
  function str(v) { return typeof v === 'string' && v ? v : ''; }

  // ¿De quién son los datos de este navegador respecto a la cuenta `id`? 'own' | 'other' | 'unknown'.
  // Manda la sesión abierta; sin sesión, el estado de sincronización; en último término, el de los datos sincronizados.
  function ownership(id) {
    var a = read(ACCOUNT_KEY), s = read(SYNC_KEY), d = read(DATASYNC_KEY);
    var owner = str(a && a.player && a.player.id) || str(s && s.playerId) || str(d && d.playerId);
    return !owner ? 'unknown' : owner === id ? 'own' : 'other';
  }

  // A partir de aquí esta pestaña no vuelve a escribir ninguna clave de Quiz (pagehide, temporizadores, peticiones en vuelo…).
  function freeze() {
    if (frozen) return;
    frozen = true;
    try {
      var proto = root.Storage && root.Storage.prototype;
      if (!proto) return;
      var original = proto.setItem;
      proto.setItem = function (key, value) {
        if (this === storage() && String(key).indexOf(PREFIX) === 0 && String(key) !== MARK) return undefined;
        return original.call(this, key, value);
      };
    } catch (e) {}
  }

  function removeKeys() {
    var s = storage();
    if (!s) return;
    var keys = [];
    try { for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf(PREFIX) === 0 && k !== MARK) keys.push(k); } } catch (e) {}
    keys.forEach(function (k) { try { s.removeItem(k); } catch (e) {} });
  }

  // Anula la suscripción push y cierra los avisos visibles de Quiz. Nunca lanza ni se queda colgado.
  function unsubscribePush(scope) {
    var sw = root.navigator && root.navigator.serviceWorker;
    if (!sw || !sw.getRegistration || !scope) return Promise.resolve(false);
    var work = Promise.resolve(sw.getRegistration(scope)).then(function (reg) {
      // getRegistration devuelve el ámbito que «cubra» la URL: otro proyecto en la raíz del dominio no es Quiz.
      if (!reg || reg.scope !== scope) return false;
      var notes = reg.getNotifications ? Promise.resolve(reg.getNotifications()).then(function (list) { (list || []).forEach(function (n) { n.close(); }); }).catch(function () {}) : Promise.resolve();
      var sub = reg.pushManager ? Promise.resolve(reg.pushManager.getSubscription()).then(function (x) { return x ? x.unsubscribe() : false; }).catch(function () { return false; }) : Promise.resolve(false);
      return Promise.all([notes, sub]).then(function (r) { return !!r[1]; });
    }).catch(function () { return false; });
    return Promise.race([work, new Promise(function (resolve) { setTimeout(function () { resolve(false); }, PUSH_TIMEOUT_MS); })]);
  }

  // La cuenta `id` se ha eliminado. El borrado de claves ocurre ANTES de devolver la promesa (el llamador puede seguir
  // tocando la sesión sin que se pierda la comprobación de pertenencia). Resuelve 'wiped' | 'other' | 'unknown'.
  function forget(id, scope) {
    var whose = ownership(id);
    if (whose !== 'own') return Promise.resolve(whose);
    freeze();
    removeKeys();
    try { storage().setItem(MARK, String(Date.now())); } catch (e) {}
    return unsubscribePush(scope).then(function () { return 'wiped'; });
  }

  // Otra pestaña (o la página externa) acaba de limpiar: aquí se descarta lo que quede en memoria y se recarga.
  if (root.addEventListener) {
    root.addEventListener('storage', function (e) {
      if (!e || e.key !== MARK || !e.newValue) return;
      freeze();
      removeKeys();
      try { root.location.reload(); } catch (err) {}
    });
  }
  // La marca no hace falta después de arrancar.
  try { storage().removeItem(MARK); } catch (e) {}

  root.SEQAccountCleanup = { forget: forget, ownership: ownership, unsubscribePush: unsubscribePush, PREFIX: PREFIX, MARK: MARK };
})(typeof window !== 'undefined' ? window : globalThis);
