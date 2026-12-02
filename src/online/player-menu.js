// SirEdwards Quiz — menú de acciones sobre un jugador (⋮): ver ficha, eliminar amigo, denunciar, bloquear / desbloquear.
//
// Es el MISMO en Amigos, búsqueda, elección de rival y ficha, para no tener que entrar en el perfil de alguien para denunciarlo.
// Aquí solo se pregunta y se llama al Worker: quién puede hacer qué, y el efecto del bloqueo, lo decide el servidor.
// El menú y el diálogo de denuncia son `.modal-overlay` con data-modal-esc: heredan de a11y.js el foco, Tab y Escape, y de
// back-nav.js el «atrás» de Android. Por eso se crean al cargar el archivo (esos módulos observan los modales al arrancar).
// Script clásico; se carga después de duels.js. Estilos .seq-pm* en styles/online.css.
(function () {
  'use strict';

  var ID_RE = /^[0-9A-TV-Z]{10}$/;   // los alias «U…» son cuentas borradas: no hay a quién denunciar
  var MOTIVOS = [['nombre', 'Nombre inapropiado'], ['acoso', 'Acoso'], ['suplantacion', 'Suplantación'], ['trampas', 'Trampas'], ['otros', 'Otros']];
  var M = { who: null, btn: null };              // menú abierto
  var R = { who: null, motivo: '', also: false, busy: false, err: '' };   // diálogo de denuncia
  var busy = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function H() { return (window.SEQDuels && window.SEQDuels._h) || null; }
  function me() { try { var s = window.SEQOnline && window.SEQOnline.session && window.SEQOnline.session(); return s ? s.id : ''; } catch (e) { return ''; } }
  function moderation() { return !!(window.SEQModeration && window.SEQModeration.enabled()); }
  function toast(msg, icon) {
    try { if (typeof showInfoToast === 'function') { showInfoToast(msg, icon); return; } } catch (e) {}
    try { H().say(msg, icon === 'atencion'); } catch (e) {}
  }
  function errText(e) { try { return H().errText(e); } catch (x) { return 'No se ha podido completar. Inténtalo de nuevo.'; } }

  // Opciones según el contexto; las que no corresponden no se pintan. `sep` separa lo cotidiano de la seguridad.
  function items(who) {
    var out = [], safety = [];
    if (who.view) out.push({ a: 'view', icon: 'ficha', label: 'Ver ficha de jugador' });
    if (who.fid) out.push({ a: 'remove', icon: 'quitar', label: 'Eliminar amigo' });
    if (moderation()) {
      safety.push({ a: 'report', icon: 'denunciar', label: 'Denunciar jugador', warn: true });
      safety.push(who.blocked ? { a: 'unblock', icon: 'desbloquear', label: 'Desbloquear jugador' } : { a: 'block', icon: 'bloquear', label: 'Bloquear jugador', warn: true });
    }
    if (out.length && safety.length) out.push({ sep: true });
    return out.concat(safety);
  }

  // Iconos de línea propios (heredan el color del texto): funcionan igual en claro y oscuro, sin archivos nuevos que cachear.
  var PATHS = {
    ficha: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1-4 4-6 7.5-6s6.500 2 7.500 6"/>',
    quitar: '<circle cx="10" cy="8" r="4"/><path d="M3 20c1-4 3.500-6 7-6 1.500 0 2.800.300 3.800 1M16 15l5 5M21 15l-5 5"/>',   // usuario con X lateral
    denunciar: '<path d="M5 21V4M5 5h11l-2 4 2 4H5"/>',
    bloquear: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>',
    desbloquear: '<circle cx="12" cy="12" r="8.500"/><path d="M8 12.500l2.800 2.800L16.500 9.500"/>'
  };
  function icon(name) {
    return '<svg class="seq-pm-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (PATHS[name] || '') + '</svg>';
  }

  // Botón ⋮. `p`: { id, name (sin escapar), fid (amistad, si se puede eliminar), view (ofrecer «Ver ficha»), blocked }.
  function button(p) {
    p = p || {};
    var id = typeof p.id === 'string' && ID_RE.test(p.id) ? p.id : '';
    if (!id || id === me()) return '';
    var who = { id: id, fid: /^[0-9A-Z]{10}$/.test(String(p.fid || '')) ? String(p.fid) : '', view: p.view === true && !!window.SEQProfile, blocked: p.blocked === true };
    if (!items(who).length) return '';
    var name = String(p.name || 'Jugador').slice(0, 48);
    return '<button type="button" class="seq-pm-btn" aria-haspopup="menu" aria-label="Acciones sobre ' + esc(name) + '" data-pm-id="' + who.id + '" data-pm-name="' + esc(name) + '"' +
      (who.fid ? ' data-pm-fid="' + who.fid + '"' : '') + (who.view ? ' data-pm-view="1"' : '') + (who.blocked ? ' data-pm-blocked="1"' : '') +
      ' onclick="event.stopPropagation();SEQPlayerMenu.open(this)"><span class="seq-pm-dots" aria-hidden="true"><i></i><i></i><i></i></span></button>';
  }

  function overlay(id, cls) {
    var el = $(id);
    if (el) return el;
    el = document.createElement('div');
    el.id = id; el.className = 'modal-overlay ' + cls;
    el.style.display = 'none';
    el.setAttribute('data-modal-esc', '');
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) (id === 'seq-pm' ? close : closeReport)(); });
    return el;
  }

  // ---- Menú ----------------------------------------------------------------
  function open(btn) {
    var d = btn && btn.dataset;
    if (!d || !d.pmId) return;
    var who = { id: d.pmId, name: d.pmName || 'Jugador', fid: d.pmFid || '', view: d.pmView === '1', blocked: d.pmBlocked === '1' };
    var el = overlay('seq-pm', 'seq-pm-overlay'), first = true;
    el.innerHTML = '<div class="seq-pm-menu" role="menu" aria-label="Acciones sobre ' + esc(who.name) + '">' +
      '<div class="seq-pm-title" aria-hidden="true">' + esc(who.name) + '</div>' +
      items(who).map(function (it) {
        if (it.sep) return '<div class="seq-pm-sep" role="separator"></div>';
        var auto = first ? ' data-autofocus' : ''; first = false;
        return '<button type="button" role="menuitem" class="seq-pm-item' + (it.warn ? ' seq-pm-warn' : '') + '" data-pm-act="' + it.a + '"' + auto + ' onclick="SEQPlayerMenu.act(\'' + it.a + '\')">' + icon(it.icon) + '<span>' + it.label + '</span></button>';
      }).join('') +
      '<button type="button" class="sr-only" data-modal-cancel onclick="SEQPlayerMenu.close()">Cerrar menú</button></div>';
    M = { who: who, btn: btn };
    btn.setAttribute('aria-expanded', 'true');
    el.style.display = 'block';
    place(el.firstChild, btn);
    window.addEventListener('resize', close);
  }
  // Pegado al botón, alineado por su borde derecho; si no cabe debajo, encima. Nunca se sale de la pantalla.
  function place(menu, btn) {
    try {
      var r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = 4, m = 8;
      var left = Math.max(m, Math.min(r.right - w, vw - w - m));
      var top = r.bottom + gap + h <= vh - m ? r.bottom + gap : Math.max(m, r.top - gap - h);
      menu.style.left = left + 'px'; menu.style.top = top + 'px';
    } catch (e) {}
  }
  function close() {
    var el = $('seq-pm');
    if (el) el.style.display = 'none';
    if (M.btn && M.btn.setAttribute) M.btn.setAttribute('aria-expanded', 'false');
    window.removeEventListener('resize', close);
    M = { who: null, btn: null };
  }
  function onKey(e) {
    var el = $('seq-pm');
    if (!M.who || !el || el.style.display === 'none') return;
    var list = Array.prototype.slice.call(el.querySelectorAll('.seq-pm-item')), i = list.indexOf(document.activeElement), to = null;
    if (e.key === 'ArrowDown') to = list[(i + 1) % list.length];
    else if (e.key === 'ArrowUp') to = list[(i <= 0 ? list.length : i) - 1];
    else if (e.key === 'Home') to = list[0];
    else if (e.key === 'End') to = list[list.length - 1];
    if (to) { e.preventDefault(); to.focus(); }
  }

  function act(name) {
    var who = M.who;
    if (!who) return;
    close();
    if (name === 'view') { if (window.SEQProfile) window.SEQProfile.open(who.id); return; }
    if (name === 'report') { openReport(who); return; }
    if (name === 'unblock') { send('unblock', who, '/players/' + who.id + '/unblock', 'Jugador desbloqueado.'); return; }
    if (name === 'block') {
      confirm('¿Bloquear a ' + who.name + '?', 'No podréis retaros, invitaros ni enviaros solicitudes. Se quita la amistad y se cancela lo que no haya empezado; lo que esté en juego termina con normalidad.', 'Bloquear',
        function () { send('block', who, '/players/' + who.id + '/block', 'Jugador bloqueado.'); });
      return;
    }
    if (name === 'remove' && who.fid) {
      confirm('¿Eliminar amigo?', who.name + ' dejará de estar en tu lista de amigos. Las partidas y estadísticas se conservan.', 'Eliminar',
        function () { send('remove', who, '/friends/' + who.fid + '/remove', 'Ya no sois amigos.'); });
    }
  }
  function confirm(title, message, label, then) {
    if (typeof showAppConfirm === 'function') showAppConfirm({ title: title, message: message, confirmLabel: label, onConfirm: then });
  }
  // Tras la respuesta del servidor, las pantallas se ponen al día (src/online/duels.js).
  function changed(id, action) { try { window.SEQDuels.playerChanged(id, action); } catch (e) {} }
  function send(action, who, path, okMsg) {
    if (busy || !H()) return;
    busy = true;
    H().call('POST', path).then(function () { busy = false; toast(okMsg, 'correcto'); changed(who.id, action); },
      function (e) { busy = false; toast(errText(e), 'atencion'); changed(who.id, 'refresh'); });
  }

  // ---- Denunciar -------------------------------------------------------------
  // Motivos cerrados y sin texto libre. La respuesta del servidor es siempre la misma y el denunciado no recibe nada.
  function openReport(who) {
    R = { who: who, motivo: '', also: false, busy: false, err: '' };
    paintReport();
    overlay('seq-report', 'seq-pm-report').style.display = 'flex';
  }
  function paintReport() {
    var el = overlay('seq-report', 'seq-pm-report'), who = R.who;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'seq-report-title');
    el.innerHTML = '<div class="modal-card seq-modal-card seq-pm-card">' +
      '<h2 id="seq-report-title">Denunciar a ' + esc(who.name) + '</h2>' +
      '<p class="seq-pm-hint">La denuncia es privada: esa persona no sabrá quién la envió.</p>' +
      '<div class="seq-pf-reasons" role="radiogroup" aria-label="Motivo">' + MOTIVOS.map(function (m) {
        return '<label><input type="radio" name="seq-pf-motivo" value="' + m[0] + '"' + (R.motivo === m[0] ? ' checked' : '') + ' onchange="SEQPlayerMenu.pickReason(\'' + m[0] + '\')"> ' + m[1] + '</label>';
      }).join('') + (who.blocked ? '' : '<label class="seq-pf-also"><input type="checkbox"' + (R.also ? ' checked' : '') + ' onchange="SEQPlayerMenu.alsoBlock(this.checked)"> Bloquear también</label>') + '</div>' +
      '<p class="seq-pm-err" id="seq-report-err" role="alert">' + esc(R.err) + '</p>' +
      '<div class="seq-pm-actions"><button type="button" class="btn btn-secondary" data-modal-cancel onclick="SEQPlayerMenu.closeReport()">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="seq-pf-send"' + (R.motivo && !R.busy ? '' : ' disabled') + ' onclick="SEQPlayerMenu.report()">Enviar</button></div></div>';
  }
  function closeReport() { var el = $('seq-report'); if (el) el.style.display = 'none'; R = { who: null, motivo: '', also: false, busy: false, err: '' }; }
  function pickReason(m) { R.motivo = m; var b = $('seq-pf-send'); if (b) b.disabled = false; }
  function alsoBlock(on) { R.also = !!on; }
  function report() {
    if (R.busy || !R.who || !R.motivo || !H()) return;
    var mine = R, who = R.who, also = R.also;
    R.busy = true; R.err = '';
    var b = $('seq-pf-send'); if (b) b.disabled = true;
    function fail(e) {
      if (mine !== R) { toast(errText(e), 'atencion'); return; }
      R.busy = false; R.err = errText(e);
      var p = $('seq-report-err'); if (p) p.textContent = R.err;
      var s = $('seq-pf-send'); if (s) s.disabled = false;
    }
    function done(msg, action) { if (mine === R) closeReport(); toast(msg, 'correcto'); changed(who.id, action); }
    H().call('POST', '/players/' + who.id + '/report', { motivo: R.motivo }).then(function () {
      if (!also) { done('Denuncia enviada. La revisaremos.', 'report'); return null; }
      return H().call('POST', '/players/' + who.id + '/block').then(function () { done('Denuncia enviada y jugador bloqueado.', 'block'); },
        function (e) { done('Denuncia enviada, pero no se ha podido bloquear: ' + errText(e), 'report'); });
    }, fail);
  }

  if (typeof document !== 'undefined' && document.body && document.createElement) {
    try { overlay('seq-pm', 'seq-pm-overlay'); overlay('seq-report', 'seq-pm-report'); } catch (e) {}
    try { document.addEventListener('keydown', onKey); } catch (e) {}
  }

  window.SEQPlayerMenu = { button: button, items: items, open: open, close: close, act: act, openReport: openReport, closeReport: closeReport, pickReason: pickReason, alsoBlock: alsoBlock, report: report };
})();
