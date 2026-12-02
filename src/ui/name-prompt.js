// SirEdwards Quiz — Pregunta del nombre (2.2; obligatoria desde A3.2c). Script clásico.
//
// Quien entra por primera vez (y quien sigue con el nombre genérico «Jugador-xxxx» que le puso el servidor) debe decir cómo
// quiere que le llamen antes de empezar: así Sir Edwards puede dirigirse a él por su nombre (presentación de los Encargos, etc.)
// y los amigos ven un nombre de verdad. Se puede cambiar luego en Ajustes → Cuenta. El servidor guarda el nombre con
// PATCH /me (SEQOnline.setDisplayName); este módulo solo valida, pregunta y avisa cuando termina.
// La llama src/ui/intro.js cuando la pantalla de cuenta se ha cerrado (SEQNamePrompt.maybeAsk).
//
// A3.2c: elegir un nombre válido es obligatorio; no se pone ninguno por el jugador y quien no quiera seguir puede cerrar sesión.
// No se pide a quien ya tiene un nombre propio, ni a una cuenta sancionada (no podría cambiarlo), ni sin conexión (no se podría
// guardar: se pide al volver). SEQNamePrompt.sync (lo llama online.js en cada cambio de cuenta) la reabre o la cierra.
//
// El nombre es contenido del jugador y no se publica sin haber aceptado antes las condiciones de uso: si faltan, la propia ventana
// lleva la casilla, sin marcar (aceptación y nombre en un paso; el Worker lo exige igual). Con ellas ya aceptadas, o si el
// servidor no las exige, no hay casilla.

const SEQNamePrompt = (function () {
  'use strict';

  var MIN = 2, MAX = 16;   // 16: el límite con el que Sir Edwards se dirige al jugador por su nombre (ver encargos-intro-core.js)

  // El nombre genérico que asigna el servidor al crear la cuenta («Jugador-» + 4 caracteres) o «Jugador» a secas.
  function isDefaultName(raw) {
    var s = String(raw == null ? '' : raw).trim();
    return s === '' || /^jugador(-[0-9a-z]{3,8})?$/i.test(s);
  }

  // → { ok: true, name } o { ok: false, msg } (msg con el tono de Sir Edwards). `max`: en Ajustes caben nombres más largos.
  function validate(raw, max) {
    var top = max || MAX;
    var s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!s) return { ok: false, msg: 'Un nombre, por favor. Aunque sea inventado.' };
    if (s.length < MIN) return { ok: false, msg: 'Eso es una inicial, no un nombre.' };
    if (s.length > top) return { ok: false, msg: 'Máximo ' + top + ' caracteres. Sir Edwards tiene memoria, no paciencia.' };
    if (!/[\p{L}]/u.test(s)) return { ok: false, msg: 'Incluye alguna letra, que esto no es una matrícula.' };
    if (/https?:|www\.|@|\.(com|es|net|org)\b|[<>{}\[\]\\\/]/i.test(s)) return { ok: false, msg: 'Eso no es un nombre, es un código. Prueba con algo que pueda pronunciar sin reírme.' };
    if (isDefaultName(s)) return { ok: false, msg: 'Ese nombre lo ha puesto el sistema, no tú. Prueba con uno que te represente, o al menos inventado con ganas.' };
    return { ok: true, name: s };
  }

  var busy = false;

  function el(id) { return document.getElementById(id); }
  function setErr(msg) { var e = el('name-error'); if (e) { e.textContent = msg || ''; e.hidden = !msg; } }

  var asked = false;   // el arranque ya ha llegado a la pregunta: desde entonces sync() puede abrirla
  var pending = null;  // lo que sigue cuando haya nombre
  function session() { try { return (window.SEQOnline && SEQOnline.session && SEQOnline.session()) || null; } catch (e) { return null; } }
  // ¿Hay que pedirlo ahora?
  function required() {
    var s = session(); if (!s || !isDefaultName(s.display_name)) return false;
    var a = s.account || {}, now = Date.now();
    if ((a.restricted_until || 0) > now || (a.suspended_until || 0) > now) return false;
    return !(window.navigator && window.navigator.onLine === false);
  }
  function isOpen() { var m = el('name-modal'); return !!(m && m.style.display === 'flex'); }
  function termsPending() { var s = session(); var t = s && s.account && s.account.terms; return !!(t && t.required && !t.accepted); }
  function paintTerms() { var box = el('name-terms'); if (box) box.hidden = !termsPending(); }
  function show() {
    var modal = el('name-modal'); if (!modal) return;
    paintTerms();
    if (isOpen()) return;
    var input = el('name-input'); if (input) input.value = '';
    var check = el('name-terms-check'); if (check) check.checked = false;
    setErr('');
    modal.style.display = 'flex';   // la casilla sale siempre sin marcar
  }
  function hide() { var m = el('name-modal'); if (m) m.style.display = 'none'; }
  function proceed() { var next = pending; pending = null; if (next) { try { next(); } catch (e) {} } }

  function maybeAsk(next) {
    asked = true;
    pending = typeof next === 'function' ? next : null;
    try { if (el('name-modal') && required()) { show(); return; } } catch (e) {}
    proceed();
  }
  function readTerms() { try { window.SEQTerms.open(); } catch (e) {} }

  // Cambió la cuenta o su estado. Nunca interrumpe una partida: se pedirá en el siguiente cambio.
  function sync() {
    if (!asked || busy || greeted) return;
    if (!session()) { if (isOpen()) hide(); return; }   // sesión cerrada: lo pendiente espera al próximo acceso
    if (required()) {
      var b = window.document.body, playing = !!(b && b.classList && b.classList.contains('in-game'));
      if (!playing) show();
      return;
    }
    if (isOpen()) hide();
    proceed();
  }

  function close() { hide(); proceed(); }
  // La ventana sigue puesta hasta que la sesión se cierra de verdad (si se cancela la confirmación, no pasa nada).
  function signOut() { try { window.SEQOnline.signOut(); } catch (e) {} }

  var greeted = null;
  function greet(name) {
    var modal = el('name-modal'); var t = el('name-title'); var form = modal && modal.querySelector('form');
    var lead = modal && modal.querySelector('.welcome-lead');
    if (!modal || !t || !form || !lead) { close(); retake(); return; }
    var hero = modal.querySelector('.name-hero');
    greeted = { t: t.textContent, l: lead.textContent, h: hero ? hero.getAttribute('src') : null };
    if (hero) { hero.setAttribute('src', 'assets/ui/sombrero-saludo.webp'); hero.classList.add('name-hero-greet'); }
    t.textContent = 'Encantado, ' + name + '.';
    lead.textContent = 'Intentaré recordarlo.';
    form.hidden = true;
    setTimeout(function () { restore(); close(); retake(); }, 1800);
  }
  // Con nombre (y términos) ya se puede: se retoma la invitación o la pantalla que esperaba.
  function retake() { try { if (window.SEQModeration && window.SEQModeration.resume) window.SEQModeration.resume(); } catch (e) {} }
  function restore() {
    var modal = el('name-modal'); if (!modal || !greeted) return;
    var t = el('name-title'), form = modal.querySelector('form'), lead = modal.querySelector('.welcome-lead');
    if (t) t.textContent = greeted.t; if (lead) lead.textContent = greeted.l; if (form) form.hidden = false;
    var hero = modal.querySelector('.name-hero');
    if (hero && greeted.h) { hero.setAttribute('src', greeted.h); hero.classList.remove('name-hero-greet'); }
    greeted = null;
  }

  function submit() {
    if (busy) return;
    var input = el('name-input');
    var v = validate(input ? input.value : '');
    if (!v.ok) { setErr(v.msg); if (input) { try { input.focus(); } catch (e) {} } return; }
    var needTerms = termsPending(), check = el('name-terms-check');
    if (needTerms && !(check && check.checked)) { setErr('Sin aceptar las condiciones no puedo anotar tu nombre. Marca la casilla.'); if (check) { try { check.focus(); } catch (e) {} } return; }
    busy = true; setErr('');
    var btn = el('name-btn'); if (btn) btn.disabled = true;
    var p;
    try {
      // Primero se registra la aceptación (de la versión que enseña este juego); solo entonces viaja el nombre.
      p = needTerms ? SEQOnline.acceptTerms().then(function () { return SEQOnline.setDisplayName(v.name); }) : SEQOnline.setDisplayName(v.name);
    } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(function () {
      busy = false; if (btn) btn.disabled = false;
      // Confirmación en la propia tarjeta (un toast se perdería bajo la bienvenida): se lee y se cierra sola.
      greet(v.name);
    }).catch(function (err) {
      busy = false; if (btn) btn.disabled = false;
      var offline = err && (err.network || err.code === 'network');
      var claro = err && (err.code === 'invalid_display_name' || err.code === 'account_restricted');
      var outdated = err && err.code === 'terms_outdated', missing = err && err.code === 'terms_required';
      setErr(offline ? 'Sin conexión, no puedo anotarte. Inténtalo de nuevo.' : claro ? err.message
        : outdated ? 'Las condiciones han cambiado. Cierra y vuelve a abrir el juego para leerlas.'
        : missing ? 'Antes de anotar tu nombre tienes que aceptar las condiciones de uso.' : 'No he podido guardar el nombre. Inténtalo de nuevo.');
      sync(); // p. ej. la cuenta acaba de quedar restringida, o faltan los términos y aún no se sabía
    });
  }

  return { validate: validate, isDefaultName: isDefaultName, maybeAsk: maybeAsk, sync: sync, required: required, submit: submit, signOut: signOut, readTerms: readTerms, MIN: MIN, MAX: MAX };
})();

window.SEQNamePrompt = SEQNamePrompt;
