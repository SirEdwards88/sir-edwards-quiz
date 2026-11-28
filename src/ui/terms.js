// SirEdwards Quiz — Términos de uso (A3.2c). BORRADOR pendiente de revisión legal: no se muestra a nadie mientras el
// servidor no los exija (TERMS_REQUIRED="false").
//
// Diálogo #terms-modal (index.html) con dos usos: leerlos, o leerlos y aceptarlos. La aceptación es explícita (casilla sin
// marcar) y va ligada a VERSION, que debe coincidir con TERMS_VERSION del Worker (src/moderation.js): si no coinciden, no se
// puede aceptar hasta actualizar el juego, porque se estaría aceptando un texto distinto del que se ha leído.
// Todo se pinta con textContent. Script clásico (scope global).
var SEQTerms = (function () {
  'use strict';
  var VERSION = '2026-11-borrador-1';
  var CONTACT = 'siredwardsquiz@gmail.com';

  var SECTIONS = [
    { h: 'El servicio', b: ['Sir Edwards Quiz es un juego de preguntas con funciones sociales, ofrecido por **Sir Edwards**. Puede cambiar o sufrir interrupciones.'] },
    { h: 'Edad y aceptación', b: ['Para las funciones sociales y para aparecer en los rankings debes tener **16 años o más** y aceptar estos términos. Sin aceptarlos puedes jugar en solitario, guardar tu progreso, consultar los rankings y terminar las partidas ya empezadas; no apareces en rankings ni en búsquedas y no recibes invitaciones nuevas.'] },
    { h: 'Tu cuenta', b: ['Cuida el acceso a tu cuenta de Google y avísanos si detectas un uso no autorizado.'] },
    { h: 'Normas de conducta', b: ['No está permitido:', [
      'usar nombres ofensivos, de odio, sexuales, violentos o ilegales;',
      'acosar o amenazar, incluidas las solicitudes o invitaciones insistentes;',
      'suplantar a otras personas o al equipo del juego;',
      'publicar datos personales propios o ajenos en el nombre;',
      'hacer trampas, falsear resultados, automatizar el uso o explotar fallos;',
      'atacar o intentar acceder sin permiso al servicio o a otras cuentas.'
    ]] },
    { h: 'Bloquear y denunciar', b: ['Desde la ficha de un jugador puedes bloquearlo o denunciarlo. La otra persona no sabrá quién la ha denunciado.'] },
    { h: 'Moderación', b: ['Ante un incumplimiento, según su gravedad, podemos cambiar tu nombre de jugador, limitar tus funciones sociales o suspender tu cuenta, de forma temporal o indefinida. Las denuncias las revisa una persona: no hay sanciones automáticas.'] },
    { h: 'Reclamaciones', b: ['Puedes pedir la revisión de una medida en **' + CONTACT + '**.'] },
    { h: 'Baja', b: ['Puedes eliminar tu cuenta en cualquier momento. Si tiene una sanción en vigor, conservamos como máximo 12 meses una huella cifrada de tu acceso para que registrarte de nuevo no la anule.'] },
    { h: 'Cambios', b: ['Si estos términos cambian de forma relevante, te pediremos que los aceptes de nuevo.'] },
    { h: 'Ley aplicable y responsabilidad', b: ['Pendiente de revisión legal.'] }
  ];

  function full(show) {
    var body = $('terms-modal-body'), more = $('terms-modal-more');
    if (body) body.hidden = !show;
    if (more) { more.textContent = show ? 'Ocultar el texto completo' : 'Leer los términos completos'; if (more.setAttribute) more.setAttribute('aria-expanded', String(!!show)); }
  }
  // Solo en el modo de aceptación: despliega o pliega el texto completo.
  function more() { var body = $('terms-modal-body'); full(!!(body && body.hidden)); }

  var accept = null; // función que registra la aceptación (devuelve una promesa); null = solo lectura
  var busy = false;

  function $(id) { return document.getElementById(id); }
  function inline(parent, text) {
    String(text).split('**').forEach(function (part, i) {
      if (!part) return;
      if (i % 2) { var s = document.createElement('strong'); s.textContent = part; parent.appendChild(s); }
      else parent.appendChild(document.createTextNode(part));
    });
  }
  function build() {
    var body = $('terms-modal-body');
    if (!body || body.childNodes.length) return;
    var note = document.createElement('p'); note.className = 'privacy-date'; note.textContent = 'Borrador pendiente de revisión legal · versión ' + VERSION; body.appendChild(note);
    SECTIONS.forEach(function (sec) {
      var h = document.createElement('h3'); h.textContent = sec.h; body.appendChild(h);
      sec.b.forEach(function (blk) {
        if (Array.isArray(blk)) {
          var ul = document.createElement('ul');
          blk.forEach(function (t) { var li = document.createElement('li'); inline(li, t); ul.appendChild(li); });
          body.appendChild(ul);
        } else { var p = document.createElement('p'); inline(p, blk); body.appendChild(p); }
      });
    });
  }
  function say(text) { var e = $('terms-modal-error'); if (e) { e.textContent = text || ''; e.hidden = !text; } }
  // `opts.accept`: función que acepta (modo aceptación). `opts.version`: la que exige el servidor.
  function open(opts) {
    var m = $('terms-modal'); if (!m) return;
    opts = opts || {};
    var stale = !!(opts.accept && opts.version && opts.version !== VERSION);
    accept = opts.accept && !stale ? opts.accept : null;
    build();
    var check = $('terms-modal-check'), row = $('terms-modal-row'), ok = $('terms-modal-ok'), close = $('terms-modal-close');
    if (check) check.checked = false;
    // Al aceptar: introducción breve y el texto completo a un toque. Al leer: el texto, sin más.
    var intro = $('terms-modal-intro'), link = $('terms-modal-more');
    if (intro) intro.hidden = !accept;
    if (link) link.hidden = !accept;
    full(!accept);
    if (row) row.hidden = !accept;
    if (ok) { ok.hidden = !accept; ok.disabled = true; }
    if (close) close.textContent = accept ? 'Ahora no' : 'Cerrar';
    say(stale ? 'Los términos han cambiado. Cierra y vuelve a abrir el juego para leer la versión nueva y aceptarla.' : '');
    m.style.display = 'flex';
    var card = m.querySelector('.modal-card'); if (card) card.scrollTop = 0;
  }
  function toggle() { var c = $('terms-modal-check'), ok = $('terms-modal-ok'); if (ok) ok.disabled = busy || !(c && c.checked); }
  function close() { var m = $('terms-modal'); if (m) m.style.display = 'none'; accept = null; }
  function submit() {
    var c = $('terms-modal-check');
    if (!accept || busy || !(c && c.checked)) return;
    busy = true; toggle(); say('');
    var fn = accept;
    Promise.resolve().then(fn).then(function () { busy = false; close(); }, function (e) {
      busy = false; toggle();
      say(e && e.network ? 'Sin conexión. Inténtalo de nuevo.' : (e && e.code === 'terms_outdated') ? 'Los términos han cambiado. Cierra y vuelve a abrir el juego.' : 'No se ha podido guardar. Inténtalo de nuevo.');
    });
  }
  return { VERSION: VERSION, sections: SECTIONS, open: open, close: close, more: more, toggle: toggle, submit: submit };
})();
window.SEQTerms = SEQTerms;
