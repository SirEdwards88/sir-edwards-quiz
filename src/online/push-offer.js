// SirEdwards Quiz 1.0 — Ventana para activar los avisos (una vez por jugador) y opción discreta en Duelos. Script clásico: expone window.SEQPushOffer.
//
// Cuándo sale la ventana (decide() lo resume; se prueba en test/push-offer.test.mjs):
//  · En la primera entrada a Duelos DESPUÉS del tutorial (cuentas nuevas) o, si ya lo habían visto, en la primera entrada tras actualizar
//    (cuentas existentes). No en el desbloqueo: ahí ya hay una celebración y el tutorial.
//  · Una sola vez por jugador en este dispositivo (se anota al mostrarla). «Más tarde», Escape o tocar fuera = ya no se repite.
//  · Solo con sesión, el servidor con avisos encendidos, soporte del dispositivo, permiso NO denegado y avisos de Quiz apagados
//    (incluye «permiso concedido pero avisos de Quiz desactivados»: entonces activar no abre diálogo del sistema).
//  · Nunca encima de otra cosa: tutorial, diálogos, celebraciones, partida, invitación o sala activas, pantallas interiores de Duelos,
//    presentación de Sir Edwards. Si no es buen momento espera (hasta ~40 s); si no llega, se intenta en la siguiente entrada a Duelos.
//  · El permiso del sistema se pide SOLO al pulsar «Activar avisos» (SEQPush.enable).
// Si el permiso está denegado no hay ventana: queda la línea discreta del hub de Duelos («Cómo activarlos») y Ajustes → Avisos.
// No toca la clave de datos del juego ni el Worker.

(function () {
  'use strict';

  var KEY = 'siredwards_quiz_push_offer';   // ids de jugador a quienes ya se les ofreció (como mucho MAX)
  var MAX = 12;
  var TRIES = 40, STEP_MS = 1000, FIRST_MS = 1200;
  var mem = null, waitT = null, tries = 0, root = null;

  // ---- Lógica pura ------------------------------------------------------------------------
  // e: instantánea del entorno. → 'show' | 'wait' | 'never'
  function decide(e) {
    e = e || {};
    if (!e.supported || !e.pushOn) return 'never';
    if (e.permission === 'denied' || e.on || e.offered) return 'never';
    if (e.gateOpen === false) return 'never';                       // Duelos sigue bloqueado: aún no hay nada que avisar
    if (!e.session || !e.duelTab || e.hidden || e.tourPending || e.tourOpen || !e.listsKnown || e.atScreen || e.busy ||
        e.modal || e.celebrating || e.sirOpen) return 'wait';
    return 'show';
  }
  function hintKind(state) { return state === 'off' ? 'off' : state === 'blocked' ? 'blocked' : null; }

  // ---- Estado -----------------------------------------------------------------------------
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function list() {
    if (mem) return mem;
    try { var a = JSON.parse(ls(KEY)); mem = Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { mem = []; }
    return mem;
  }
  function offered(id) { return !!id && list().indexOf(id) >= 0; }
  function markOffered(id) { if (!id || offered(id)) return; list().push(id); mem = list().slice(-MAX); ls(KEY, JSON.stringify(mem)); }

  function session() { try { return window.SEQOnline && SEQOnline.session ? SEQOnline.session() : null; } catch (e) { return null; } }
  function pushState() { try { return window.SEQPush && SEQPush.state ? SEQPush.state() : 'unavailable'; } catch (e) { return 'unavailable'; } }
  function el(id) { return document.getElementById(id); }
  function duelState() { try { return window.SEQDuels && SEQDuels._state ? SEQDuels._state() : null; } catch (e) { return null; } }
  function v2On() { var s = session(); return !!(s && s.features && s.features.classic_duel && s.features.duel_links && s.features.duel_invites_v2); }
  function modalOpen() {
    try { var l = document.querySelectorAll('.modal-overlay'); for (var i = 0; i < l.length; i++) { if (l[i].getClientRects().length > 0) return true; } } catch (e) {}
    return false;
  }
  var CELEBRATIONS = '.mode-unlock-toast.show, .reward-toast.show, .info-toast.show, #inbox-banner.show, .lucidez-unlock-overlay.show, .sir-hito.show';
  function celebrating() { try { return !!document.querySelector(CELEBRATIONS); } catch (e) { return false; } }

  function snapshot() {
    var s = session(), st = pushState(), ds = duelState(), tour = window.SEQDuelTour, own = false;
    var gate = null; try { gate = window.SEQDuelIntro ? SEQDuelIntro.gate(typeof store === 'object' ? store : null) : null; } catch (e) {}
    var busy = false;
    try { busy = !!(tour && tour._pure && ds && tour._pure.isBusy(ds, own)); } catch (e) { busy = false; }
    var tv = el('view-duelo');
    return {
      supported: !!(window.SEQPush && SEQPush.supported && SEQPush.supported()),
      pushOn: !!(s && s.features && s.features.push),
      session: !!s,
      permission: st === 'blocked' ? 'denied' : 'ok',
      on: st === 'on',
      offered: !!(s && offered(s.id)),
      gateOpen: gate ? gate.open : true,
      duelTab: !!(tv && tv.classList.contains('active')),
      hidden: document.visibilityState === 'hidden',
      tourPending: !!(tour && !tour.seen() && v2On()),
      tourOpen: !!(tour && tour.isOpen()),
      listsKnown: !!(ds && ds.lists && ds.lists.duels !== undefined),
      atScreen: !!(ds && ds.screen),
      busy: busy,
      modal: modalOpen(),
      celebrating: celebrating(),
      sirOpen: !!(window.SEQSirInterrupt && SEQSirInterrupt.isOpen && SEQSirInterrupt.isOpen())
    };
  }

  // ---- Ventana ----------------------------------------------------------------------------
  function close() {
    if (root) {
      root.style.display = 'none';
      try { if (window.SEQA11y) SEQA11y.syncModals(); } catch (e) {}      // saca la ventana de la pila de foco/Escape antes de quitarla del DOM
      if (root.parentNode) root.parentNode.removeChild(root);
    }
    root = null;
  }
  function note(t) { var n = root && root.querySelector('.po-note'); if (n) n.textContent = t || ''; }
  function show() {
    var s = session(); if (!s || root) return;
    markOffered(s.id);                                              // se anota al mostrarla: una sola vez por jugador
    var ico = ''; try { ico = typeof seqIco === 'function' ? seqIco('sir-reto') : ''; } catch (e) {}
    var m = document.createElement('div');
    m.id = 'push-offer-modal'; m.className = 'modal-overlay'; m.style.display = 'flex';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'push-offer-title'); m.setAttribute('data-modal-esc', '');
    m.innerHTML = '<div class="modal-card dl-card po-card" tabindex="-1">' +
      (ico ? '<span class="po-ico" aria-hidden="true">' + ico + '</span>' : '') +
      '<h2 id="push-offer-title">¡No te pierdas ningún reto!</h2>' +
      '<p class="po-lead">Recibe avisos de amigos, duelos y retos, incluso cuando no estés jugando.</p>' +
      '<p class="po-note" role="status" aria-live="polite"></p>' +
      '<div class="po-acts"><button type="button" class="btn btn-primary po-yes" data-autofocus>Activar avisos</button>' +
      '<button type="button" class="btn btn-secondary po-later">Más tarde</button></div></div>';
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
    m.querySelector('.po-later').addEventListener('click', close);
    m.querySelector('.po-yes').addEventListener('click', function () {
      var yes = m.querySelector('.po-yes'), later = m.querySelector('.po-later');
      yes.disabled = true; later.disabled = true; note('Un momento…');
      var p = window.SEQPush && SEQPush.enable ? SEQPush.enable() : Promise.resolve(false);
      p.then(function (ok) {
        if (ok) { close(); refresh(); return; }
        // Rechazar el permiso no es un error: la ventana se cierra sin más (nada de insistir). Un fallo de red sí se dice y se puede reintentar desde Ajustes.
        var st = pushState();
        if (st === 'blocked' || st === 'off') { close(); refresh(); return; }
        yes.disabled = false; later.disabled = false; note('No se han podido activar los avisos ahora. Puedes hacerlo más tarde en Ajustes.');
      }, function () { close(); });
    });
    document.body.appendChild(m);
    root = m;
    try { if (window.SEQA11y) SEQA11y.watch(m); } catch (e) {}        // foco dentro, Tab atrapado y Escape (= «Más tarde», marcado con data-modal-esc)
    try { m.querySelector('.po-yes').focus(); } catch (e) {}
  }

  // ---- Disparador -------------------------------------------------------------------------
  function attempt() {
    waitT = null;
    var d = decide(snapshot());
    if (d === 'show') { show(); return; }
    if (d === 'wait' && tries++ < TRIES) {
      var tv = el('view-duelo');
      if (tv && tv.classList.contains('active')) waitT = setTimeout(attempt, STEP_MS);     // el jugador se fue de Duelos: no se insiste
    }
  }
  // Se llama al entrar en Duelos y al terminar el tutorial.
  function onDuelos() {
    if (root) return;
    clearTimeout(waitT); tries = 0;
    var d = decide(snapshot());
    if (d === 'never') return;
    waitT = setTimeout(attempt, FIRST_MS);
  }

  // ---- Opción discreta en el hub de Duelos --------------------------------------------------
  function hintHtml() {
    var k = hintKind(pushState());
    if (!k) return '';
    return '<p class="seq-push-hint" id="seq-push-hint">' + (k === 'off'
      ? 'Los avisos están desactivados. <button type="button" onclick="SEQPushOffer.hint()">Activar avisos</button>'
      : 'Los avisos están bloqueados en el dispositivo. <button type="button" onclick="SEQPushOffer.hint()">Cómo activarlos</button>') + '</p>';
  }
  function hint() {
    var st = pushState();
    if (st === 'blocked') { try { if (typeof showInfoToast === 'function') showInfoToast(SEQPush.blockedText(), 'atencion'); } catch (e) {} return; }
    if (st === 'off' && window.SEQPush) SEQPush.enable().then(function () { refresh(); });
  }
  // Pone al día la línea del hub sin recargar nada (tras activar o desactivar).
  function refresh() {
    var h = el('seq-push-hint');
    if (!h) return;
    var html = hintHtml();
    if (!html) { h.remove(); return; }
    var t = document.createElement('div'); t.innerHTML = html;
    h.replaceWith(t.firstChild);
  }

  window.SEQPushOffer = {
    onDuelos: onDuelos, hintHtml: hintHtml, hint: hint, refresh: refresh, close: close,
    isOpen: function () { return !!root; },
    core: { decide: decide, hintKind: hintKind, KEY: KEY }
  };
})();
