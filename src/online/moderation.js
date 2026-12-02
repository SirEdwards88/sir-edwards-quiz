// SirEdwards Quiz — moderación en el juego (A3.2c): aceptación de los términos, aviso de cuenta sancionada, jugadores
// bloqueados (Ajustes → Privacidad y seguridad) y qué nombres abren una ficha. Las restricciones las aplica SIEMPRE el
// servidor; aquí solo se explican. La ficha con «Denunciar» y «Bloquear» está en src/online/player-profile.js.
// Sin `session().account.moderation` (Worker anterior) no se muestra nada nuevo.
// Script clásico; se carga después de online.js.
(function () {
  'use strict';
  var CONTACT = 'siredwardsquiz@gmail.com';
  var FOREVER_FROM = Date.UTC(2200, 0, 1); // a partir de aquí, «sin fecha de fin»
  // Pantallas de Duelo desde las que se empieza algo: al entrar se ofrecen los términos pendientes. Nunca en una partida
  // ('duel', 'multi', 'reto', 'mreto') ni en la ficha (denunciar y bloquear no los exigen).
  var ENTRY = { friends: 1, duels: 1, retos: 1, pick: 1, pickkind: 1, multipick: 1, invite: 1, invites: 1 };
  var dismissed = false;            // «Ahora no» en esta sesión: no se insiste hasta que intente algo que los exija
  var B = { open: false, list: null, err: '', loading: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function session() { try { return window.SEQOnline && window.SEQOnline.session ? window.SEQOnline.session() : null; } catch (e) { return null; } }
  function account() { var s = session(); return (s && s.account) || null; }
  function enabled() { var a = account(); return !!(a && a.moderation); }
  function termsRequired() { var a = account(); return !!(a && a.terms && a.terms.required); }
  function termsPending() { var a = account(); return !!(a && a.terms && a.terms.required && !a.terms.accepted); }
  function toast(msg, icon) { try { if (typeof showInfoToast === 'function') showInfoToast(msg, icon); } catch (e) {} }

  // ---- Términos ---------------------------------------------------------------
  function shown(id) { var m = $(id); return !!(m && m.style.display && m.style.display !== 'none'); }
  // Tras aceptar: se retoma lo que estuviera a medias (invitación pendiente o pantalla abierta).
  function resumeAfter() {
    try { if (window.SEQDuels21 && SEQDuels21.invalidate) SEQDuels21.invalidate(); } catch (e) {}
    try {
      var st = window.SEQDuels && SEQDuels._state ? SEQDuels._state() : null;
      if (st && (st.screen === 'rankings' || st.screen === 'friends' || st.screen === 'duels' || st.screen === 'retos')) SEQDuels.open(st.screen);
      else if (st && st.screen) SEQDuels.refreshSummary();
    } catch (e) {}
    try { if (window.SEQDuelLink) SEQDuelLink.resume(); } catch (e) {}
    try { if (window.SEQMultiLink && SEQMultiLink.resume) SEQMultiLink.resume(); } catch (e) {}
  }
  function acceptNow() { return window.SEQOnline.acceptTerms(); }
  function openAccept() {
    var a = account(); if (!window.SEQTerms || !a) return;
    dismissed = true;
    window.SEQTerms.open({ version: a.terms.version, accept: function () { return acceptNow().then(function () { setTimeout(resumeAfter, 0); }); } });
  }
  function readTerms() { if (window.SEQTerms) window.SEQTerms.open(); }
  // true = hay términos pendientes y lo que se iba a hacer debe esperar. Muestra el diálogo si procede.
  function needsName() { return !!(window.SEQNamePrompt && window.SEQNamePrompt.required && window.SEQNamePrompt.required()); }
  function gate() {
    if (!termsPending()) return false;
    // La bienvenida y el nombre van primero (la ventana del nombre ya lleva su casilla).
    if (!dismissed && !needsName() && !shown('name-modal') && !shown('welcome-modal') && !shown('auth-gate') && !shown('terms-modal')) openAccept();
    return true;
  }
  function onEnter(screen) {
    if (!ENTRY[screen]) return;
    // Sin nombre no hay nada social: su ventana pide nombre y aceptación a la vez (sin un segundo diálogo detrás).
    if (needsName()) { try { window.SEQNamePrompt.sync(); } catch (e) {} return; }
    try { if (window.SEQOnline.refreshStatus) window.SEQOnline.refreshStatus().then(function () { gate(); }); } catch (e) {}
    gate();
  }
  // Lo llama el cliente HTTP: una acción que se acaba de intentar los exige.
  function onApiError(err) {
    if (err && err.code === 'terms_required' && !shown('terms-modal') && !shown('name-modal')) openAccept();
  }

  // Los rankings se consultan sin aceptar; solo se avisa de que no se figura en ellos.
  function rankingNote() {
    return termsPending() ? '<div class="seq-v21-rk-note seq-rk-terms"><p>No apareces en los rankings hasta que aceptes los Términos de uso.</p>' +
      '<button type="button" class="btn btn-secondary seq-d-sm" onclick="SEQModeration.openAccept()">Leer y aceptar</button></div>' : '';
  }

  // ---- Cuenta restringida o suspendida ----------------------------------------
  function day(ms) { try { return new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
  function noticeText() {
    var a = account(); if (!a) return '';
    var until = a.suspended_until || a.restricted_until;
    if (!until || until <= Date.now()) return '';
    return (a.suspended_until ? 'Tu cuenta está suspendida' : 'Tu cuenta tiene las funciones sociales limitadas') +
      (until >= FOREVER_FROM ? '' : ' hasta el ' + day(until)) + '. Para pedir una revisión escribe a ' + CONTACT + '.';
  }
  function noticeHtml() { var t = noticeText(); return t ? '<p class="seq-status seq-warn seq-mod-notice">' + esc(t) + '</p>' : ''; }

  // ---- Ajustes → Privacidad y seguridad ---------------------------------------
  function row(p) {
    var id = /^[0-9A-Z]{10}$/.test(String(p.id)) ? p.id : '';
    var av = window.SEQAvatars ? window.SEQAvatars.avatarHTML(p.avatar) : '';
    return '<li class="seq-blocked-row"><span class="seq-pl-av" aria-hidden="true">' + av + '</span><span class="seq-blocked-name">' + esc(p.display_name) + '</span>' +
      '<button type="button" class="btn btn-secondary seq-d-sm" onclick="SEQModeration.unblock(\'' + id + '\')">Desbloquear</button></li>';
  }
  function blockedHtml() {
    if (B.err) return '<p class="settings-note">' + esc(B.err) + '</p>';
    if (!B.list) return '<p class="settings-note">Cargando…</p>';
    if (!B.list.length) return '<p class="settings-note">No has bloqueado a nadie.</p>';
    return '<ul class="seq-blocked-list">' + B.list.map(row).join('') + '</ul>';
  }
  function renderPrivacy() {
    var host = $('seq-privacy-extra'); if (!host) return;
    var h = '';
    if (termsRequired()) h += '<button type="button" class="btn btn-secondary settings-btn-center" onclick="SEQModeration.' + (termsPending() ? 'openAccept' : 'readTerms') + '()">Términos de uso</button>';
    var n = B.list ? B.list.length : 0;
    if (enabled()) h += '<details class="seq-manage seq-blocked"' + (B.open ? ' open' : '') + ' ontoggle="SEQModeration.toggleBlocked(this.open)"><summary>Jugadores bloqueados' + (n ? ' <span>(' + n + ')</span>' : '') + '</summary><div id="seq-blocked-body">' + blockedHtml() + '</div></details>';
    if (host._seqHtml !== h) { host.innerHTML = h; host._seqHtml = h; }
  }
  function paintBlocked() { var el = $('seq-blocked-body'); if (el) el.innerHTML = blockedHtml(); }
  function refreshList() { paintBlocked(); renderPrivacy(); } // la lista y el contador del encabezado
  function loadBlocked() {
    if (B.loading) return;
    var mine = B; B.loading = true; B.err = ''; paintBlocked();
    window.SEQOnline.api('GET', '/me/blocks').then(function (d) { if (mine !== B) return; B.loading = false; B.list = (d && d.blocks) || []; refreshList(); }, function (e) {
      if (mine !== B) return;
      B.loading = false; if (!B.list) B.err = e && e.network ? 'Sin conexión. Inténtalo de nuevo.' : 'No se ha podido cargar la lista.'; refreshList();
    });
  }
  function toggleBlocked(open) {
    var was = B.open; B.open = !!open;
    if (B.open && !was && !B.list) loadBlocked();
  }
  // Al entrar en Ajustes: plegado y con el contador al día.
  function onSettings() {
    B.open = false; renderPrivacy();
    var d = $('seq-privacy-extra'); d = d && d.querySelector ? d.querySelector('details') : null; if (d) d.open = false;
    if (enabled()) loadBlocked();
  }
  function unblock(id) {
    if (!/^[0-9A-Z]{10}$/.test(String(id))) return;
    window.SEQOnline.api('POST', '/players/' + id + '/unblock').then(function () {
      B.list = (B.list || []).filter(function (p) { return p.id !== id; }); refreshList();
      toast('Jugador desbloqueado.', 'correcto');
    }, function (e) { toast(e && e.network ? 'Necesitas conexión para desbloquear.' : 'No se ha podido desbloquear.', 'atencion'); });
  }
  // Cambió la cuenta: lo cargado era de otra.
  function reset() { B = { open: false, list: null, err: '', loading: false }; dismissed = false; }

  // ---- Nombres que abren una ficha (resultados y salas) ------------------------
  // Atributos para el elemento que contiene el nombre; '' si no hay ficha: uno mismo, cuentas borradas (alias «U…») o Worker anterior.
  function tap(id) {
    var s = session();
    if (!enabled() || !window.SEQProfile || !/^[0-9A-TV-Z]{10}$/.test(String(id)) || (s && s.id === id)) return '';
    return ' role="button" tabindex="0" data-seq-ficha onclick="SEQProfile.open(\'' + id + '\')"';
  }

  window.SEQModeration = {
    enabled: enabled, termsPending: termsPending, termsRequired: termsRequired, gate: gate, onEnter: onEnter, onApiError: onApiError,
    openAccept: openAccept, readTerms: readTerms, acceptNow: acceptNow, resume: resumeAfter, noticeHtml: noticeHtml, noticeText: noticeText,
    renderPrivacy: renderPrivacy, onSettings: onSettings, rankingNote: rankingNote, toggleBlocked: toggleBlocked, unblock: unblock, reset: reset, tap: tap, contact: CONTACT,
    _blocked: function () { return B; }
  };
})();
