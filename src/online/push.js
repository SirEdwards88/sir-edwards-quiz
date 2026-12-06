// SirEdwards Quiz 1.0 — Avisos en el móvil (notificaciones push): amistad, duelos y retos.
//
// Es opt-in y de una sola preferencia (un interruptor en Ajustes → Avisos):
//  · El permiso del sistema solo se pide tras un toque tuyo («Activados» en Ajustes o «Activar avisos» en la ventana de
//    src/online/push-offer.js). Nunca salta solo.
//  · Dos cosas distintas: el PERMISO del dispositivo (Notification.permission: lo da o lo bloquea Android / el navegador) y la
//    PREFERENCIA de Quiz (ON_KEY, de esta cuenta en este dispositivo). Estados: on · off · blocked (permiso denegado en el dispositivo).
//  · Cada suscripción tiene dueño (OWNER_KEY = jugador): con otra cuenta en el mismo móvil se descarta, así no llegan avisos cruzados.
//    Cerrar sesión la da de baja. Con permiso concedido pero avisos de Quiz apagados, activarlos no vuelve a pedir permiso.
//  · Solo aparece si el servidor lo tiene encendido (session.features.push) y el navegador lo soporta (Android/Chrome y la app de
//    Play; en iPhone, con la app instalada).
//  · Sin horario de silencio propio: de noche manda el «No molestar» de tu móvil.
//  · Nada de esto toca la clave local de datos del juego.
// La parte pura (urlKey, tzMinutes, linkId, linkTarget) se prueba en test/push.test.mjs.

(function () {
  'use strict';

  var ON_KEY = 'siredwards_quiz_push_on';
  var OWNER_KEY = 'siredwards_quiz_push_owner';
  var SYNC_KEY = 'siredwards_quiz_push_sync';
  var DAY = 86400000;
  var ID_RE = /^[0-9A-Z]{10}$/;
  var KINDS = ['reto', 'duel', 'multi', 'mreto'];

  // ---- Lógica pura ------------------------------------------------------------------------
  function urlKey(b64) {   // clave pública VAPID (base64url) → Uint8Array
    var s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function tzMinutes(d) { return -(d || new Date()).getTimezoneOffset(); }   // minutos al este de UTC
  function linkId(hash) { var m = /reto=([0-9A-Z]{10})/.exec(String(hash || '')); return m && ID_RE.test(m[1]) ? m[1] : null; }
  // Destino de un enlace de notificación: #reto=ID, #duel=ID, #multi=ID o #mreto=ID → { kind, id }; cualquier otra cosa, null.
  function linkTarget(hash) {
    var m = /(?:^|[#&?])(mreto|reto|duel|multi)=([0-9A-Z]{10})/.exec(String(hash || ''));
    return m && ID_RE.test(m[2]) ? { kind: m[1], id: m[2] } : null;
  }
  function b64u(buf) {
    var u = new Uint8Array(buf), s = '';
    for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // ---- Estado -----------------------------------------------------------------------------
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function session() { try { return window.SEQOnline && SEQOnline.session ? SEQOnline.session() : null; } catch (e) { return null; } }
  function supported() { return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window; }
  function available() { var s = session(); return supported() && !!(s && s.features && s.features.push); }
  function sessionId() { var s = session(); return s && s.id ? String(s.id) : null; }
  // ¿La suscripción de este dispositivo es de la cuenta abierta? Sin dueño anotado (activada antes de la 1.0) se da por suya.
  function owned() { var o = ls(OWNER_KEY), id = sessionId(); return !o || !id || o === id; }
  function isOn() { return ls(ON_KEY) === '1' && supported() && Notification.permission === 'granted' && owned(); }
  // 'unavailable' (sin soporte, sin sesión o servidor sin avisos) · 'blocked' (permiso denegado en el dispositivo) · 'on' · 'off'.
  function state() {
    if (!available()) return 'unavailable';
    if (Notification.permission === 'denied') return 'blocked';
    return isOn() ? 'on' : 'off';
  }
  function standalone() { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } }
  // Cómo recuperar un permiso denegado: en la app (Play / instalada) se cambia en Android; en el navegador, en los permisos del sitio.
  function blockedText() {
    return standalone()
      ? 'Avisos bloqueados. Actívalos desde los ajustes de tu dispositivo.'
      : 'Avisos bloqueados. Actívalos en los permisos del sitio.';
  }
  var busy = false;
  function ownerStamp() { var id = sessionId(); if (id) ls(OWNER_KEY, id); }
  // Otra cuenta ha entrado en este móvil: la suscripción de la anterior se da de baja aquí (el servidor la limpia al primer 404/410).
  function reconcile() {
    var id = sessionId();
    if (!id || !supported() || busy) return;
    var o = ls(OWNER_KEY);
    if (ls(ON_KEY) === '1' && !o) { ls(OWNER_KEY, id); return; }
    if (o && o !== id) {
      ls(ON_KEY, null); ls(OWNER_KEY, null); ls(SYNC_KEY, null);
      subscription().then(function (x) { return x.sub ? x.sub.unsubscribe() : null; }).catch(function () {}).then(paint);
    }
  }

  function subscription() {
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription().then(function (sub) { return { reg: reg, sub: sub }; }); });
  }
  function post(sub) {
    var j = sub.toJSON ? sub.toJSON() : {}, k = j.keys || {};
    return SEQOnline.api('POST', '/me/push', {
      endpoint: sub.endpoint, p256dh: k.p256dh || b64u(sub.getKey('p256dh')), auth: k.auth || b64u(sub.getKey('auth')), tz: tzMinutes()
    });
  }

  function setNote(t) { var n = document.getElementById('push-note'); if (n) n.textContent = t || ''; }
  function paint() {
    var g = document.getElementById('push-group');
    if (!g) return;
    reconcile();
    var st = state();
    g.style.display = st === 'unavailable' ? 'none' : '';
    g.setAttribute('data-state', st);
    if (st === 'unavailable') return;
    Array.prototype.forEach.call(document.querySelectorAll('#push-control .segmented-btn'), function (b) {
      var active = st !== 'blocked' && (b.getAttribute('data-value') === 'on') === (st === 'on');   // bloqueado: ninguno marcado
      b.setAttribute('aria-pressed', active ? 'true' : 'false'); b.classList.toggle('active', active);
    });
    if (!busy) setNote(st === 'blocked' ? blockedText() : '');   // sin frase de apoyo fija: solo se explica cuando hay algo que decir
  }

  // ---- Activar / desactivar ---------------------------------------------------------------
  function enable() {
    if (busy || !available()) return Promise.resolve(false);
    if (Notification.permission === 'denied') {   // ya bloqueado en el dispositivo: no hay diálogo posible, se explica
      setNote(blockedText());
      return Promise.resolve(false);
    }
    busy = true; setNote('Un momento…');
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('denied');
      return SEQOnline.api('GET', '/push/key').then(function (k) {
        return subscription().then(function (x) {
          return x.sub || x.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(k.key) });
        });
      });
    }).then(function (sub) { return post(sub); }).then(function () {
      ls(ON_KEY, '1'); ownerStamp(); ls(SYNC_KEY, String(Date.now())); busy = false; paint(); offerRefresh(); return true;
    }).catch(function (e) {
      busy = false; ls(ON_KEY, null); ls(OWNER_KEY, null);
      paint();
      setNote(e && e.message === 'denied' ? '' : 'No se han podido activar los avisos ahora. Inténtalo de nuevo más tarde.');   // rechazar el permiso no es un fallo: sin frase
      return false;
    });
  }
  function disable() {
    if (busy) return Promise.resolve(false);
    busy = true;
    ls(ON_KEY, null); ls(OWNER_KEY, null);
    return subscription().then(function (x) {
      if (!x.sub) return null;
      var ep = x.sub.endpoint;
      return x.sub.unsubscribe().then(function () { return SEQOnline.api('DELETE', '/me/push', { endpoint: ep }).catch(function () {}); });
    }).catch(function () {}).then(function () { busy = false; paint(); offerRefresh(); return true; });
  }
  function offerRefresh() { try { if (window.SEQPushOffer) SEQPushOffer.refresh(); } catch (e) {} }

  // Una vez al día, si están activados, se vuelve a registrar (zona horaria, o el servidor la había purgado).
  function resync() {
    if (!available() || !isOn()) return;
    if (Date.now() - (Number(ls(SYNC_KEY)) || 0) < DAY) return;
    subscription().then(function (x) {
      if (!x.sub) {
        // Suscripción caducada o rotada por el navegador: con el permiso aún concedido se renueva (auditoría 6, 10); solo se apaga si no hay manera.
        if (Notification.permission !== 'granted') { ls(ON_KEY, null); paint(); return; }
        return SEQOnline.api('GET', '/push/key').then(function (k) { return x.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(k.key) }); })
          .then(function (sub) { return post(sub); }).then(function () { ls(SYNC_KEY, String(Date.now())); })
          .catch(function () { ls(ON_KEY, null); paint(); });
      }
      return post(x.sub).then(function () { ls(SYNC_KEY, String(Date.now())); });
    }).catch(function () {});
  }

  // Auditoría 6 (10): el navegador rotó la suscripción: se vuelve a registrar la que haya ahora (sin esperar al reintento diario).
  function resubscribe() {
    if (!available() || !isOn()) return;
    subscription().then(function (x) {
      if (!x.sub) return;
      return post(x.sub).then(function () { ls(SYNC_KEY, String(Date.now())); });
    }).catch(function () {});
  }

  // ---- Abrir el destino de la notificación -----------------------------------------------
  // Duelo o reto (1 contra 1 o todos contra todos): SEQDuels.open lee su estado real, así que una invitación caducada, cancelada o ya
  // respondida se abre en su pantalla de resultado («Caducado», «Cancelado»…), no en un error. Con un duelo en directo en marcha pide confirmar.
  function openTarget(kind, id) {
    if (KINDS.indexOf(kind) < 0 || !ID_RE.test(String(id))) return;
    try { if (window.SEQInbox) SEQInbox.markOpened(kind, id); } catch (e) {}   // lo abres tú: el aviso interno no lo repite
    try {
      if (window.SEQDuels && SEQDuels.openGuarded) SEQDuels.openGuarded(function () { SEQDuels.open(kind, id); });
      else { if (typeof switchTab === 'function') switchTab('duelo'); if (window.SEQDuels && SEQDuels.open) SEQDuels.open(kind, id); }
    } catch (e) {}
  }
  function openAmigos() {
    try { if (window.SEQDuels && SEQDuels.openGuarded) SEQDuels.openGuarded(function () { SEQDuels.open('friends'); }); } catch (e) {}
  }
  function fromHash() {
    if (/^#amigos$/.test(location.hash || '')) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} var t0 = 0; (function w() { if (session() && window.SEQDuels) openAmigos(); else if (++t0 < 40) setTimeout(w, 500); })(); return; }
    var t = linkTarget(location.hash);
    if (!t) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    try { if (window.SEQInbox) SEQInbox.markOpened(t.kind, t.id); } catch (e) {}   // antes de la primera consulta de la bandeja (a los 4 s)
    var tries = 0;
    (function wait() { if (session() && window.SEQDuels) openTarget(t.kind, t.id); else if (++tries < 40) setTimeout(wait, 500); })();
  }

  // ---- Bandeja del sistema: avisos que ya no valen ------------------------------------------
  // Se cierran los de invitaciones caducadas (`exp`) y, con la lista ya cargada, los de duelos o retos que dejaron de estar pendientes
  // (aceptados, rechazados, cancelados, vencidos). Los resultados de reto se quedan hasta que los toques. Solo toca avisos de esta app.
  function tray(pred) {
    try {
      if (!supported()) return;
      navigator.serviceWorker.ready.then(function (reg) { return reg.getNotifications(); }).then(function (list) {
        (list || []).forEach(function (n) { try { if (pred(n)) n.close(); } catch (e) {} });
      }).catch(function () {});
    } catch (e) {}
  }
  function tidy(live, loaded) {
    tray(function (n) {
      var d = n.data || {};
      if (d.exp && Date.now() > d.exp) return true;
      if (!d.kind || !d.id || d.tipo === 'reto-res' || d.tipo === 'mreto-res') return false;
      return !!(loaded && loaded[d.kind]) && !(live && live[d.kind + ':' + d.id]);
    });
  }

  var paintT = null;
  function start() {
    paint(); paintT = setInterval(paint, 4000);
    setTimeout(resync, 6000);
    fromHash();
    window.addEventListener('hashchange', fromHash);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') tidy(null, null); });
    setTimeout(function () { tidy(null, null); }, 3000);
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', function (ev) {
        var d = ev && ev.data;
        if (!d || d.type !== 'seq-push') return;
        if (d.open && d.id && ID_RE.test(String(d.id))) openTarget(KINDS.indexOf(d.kind) >= 0 ? d.kind : 'reto', d.id);
        else if (d.open && d.amigos) openAmigos();
        else if (window.SEQInbox) SEQInbox.check(true);         // app a la vista: que lo recoja el aviso interno
      });
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }

  window.SEQPush = {
    resubscribe: resubscribe, enable: enable, disable: disable, paint: paint, tidy: tidy,
    state: function () { try { return state(); } catch (e) { return 'unavailable'; } },
    supported: function () { try { return supported(); } catch (e) { return false; } },
    blockedText: blockedText,
    core: { urlKey: urlKey, tzMinutes: tzMinutes, linkId: linkId, linkTarget: linkTarget }
  };
})();
