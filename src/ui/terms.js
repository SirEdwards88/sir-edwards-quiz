// SirEdwards Quiz — Términos de uso (A3.2c). Versión publicada el 29 de noviembre de 2026: no se muestra a nadie mientras el
// servidor no los exija (TERMS_REQUIRED="false").
//
// Diálogo #terms-modal (index.html) con dos usos: leerlos, o leerlos y aceptarlos. La aceptación es explícita (casilla sin
// marcar) y va ligada a VERSION, que debe coincidir con TERMS_VERSION del Worker (src/moderation.js): si no coinciden, no se
// puede aceptar hasta actualizar el juego, porque se estaría aceptando un texto distinto del que se ha leído.
// Todo se pinta con textContent. Script clásico (scope global).
var SEQTerms = (function () {
  'use strict';
  var VERSION = '1.0-2026-11-29';
  var CONTACT = 'siredwardsquiz@gmail.com';

  var SECTIONS = [
    { h: '1. Quién ofrece el juego', b: [
      'Sir Edwards Quiz lo ofrece Eduard Martínez Uribe, desarrollador particular que publica con la marca Sir Edwards. Contacto: siredwardsquiz@gmail.com.'
    ] },
    { h: '2. El servicio', b: [
      'Sir Edwards Quiz es un juego de preguntas, disponible en la web y en Android, con modos de un jugador y funciones sociales: amigos, duelos, retos, fichas de jugador y rankings. La versión 1.0 es gratuita, sin publicidad ni compras dentro de la aplicación. Tu operador puede cobrarte por el uso de datos.'
    ] },
    { h: '3. Edad y aceptación', b: [
      'La edad mínima es de 16 años: para usar el juego debes tener **16 años o más**. Para elegir tu nombre de jugador, usar las funciones sociales y aparecer en los rankings debes además aceptar estos términos.',
      'Si todavía no tienes nombre de jugador, el juego te pide elegirlo y aceptar estos términos para continuar; si no quieres, puedes cerrar sesión. Si ya tenías nombre y no los aceptas, puedes jugar en solitario, guardar tu progreso, consultar los rankings, terminar las partidas ya empezadas, gestionar tu privacidad, cerrar sesión y eliminar tu cuenta. No apareces en rankings ni en búsquedas y no recibes invitaciones nuevas.'
    ] },
    { h: '4. Tu cuenta', b: [
      'Entras con tu cuenta de Google. Cuida su acceso y avísanos si detectas un uso no autorizado. La cuenta es personal.'
    ] },
    { h: '5. Tu nombre de jugador', b: [
      'Debes elegir un nombre válido. Sin él no puedes iniciar interacciones sociales ni aparecer en los rankings. El nombre es visible para otras personas, no tiene por qué ser el tuyo real y no es exclusivo.'
    ] },
    { h: '6. Normas de conducta', b: [
      'No está permitido:',
      [
        'usar nombres ofensivos, de odio, sexuales, violentos o ilegales;',
        'acosar o amenazar, incluidas las solicitudes o invitaciones insistentes;',
        'suplantar a otras personas o al equipo del juego;',
        'publicar datos personales propios o ajenos en el nombre;',
        'hacer trampas, falsear resultados, automatizar el uso o explotar fallos;',
        'atacar el servicio o intentar acceder sin permiso a él o a otras cuentas.'
      ]
    ] },
    { h: '7. Duelos, retos y rankings', b: [
      'Los duelos y retos siguen las reglas que muestra el juego. Las partidas compartidas forman parte del historial de todos sus participantes. Parte de las cifras de los rankings y las fichas las declara cada dispositivo y no están verificadas. La experiencia, las apuestas, los logros y las posiciones son elementos del juego: no tienen valor económico ni pueden canjearse o venderse.'
    ] },
    { h: '8. Bloquear y denunciar', b: [
      'Desde la ficha de un jugador puedes bloquearlo o denunciarlo. Con un bloqueo no podéis retaros, invitaros ni enviaros solicitudes; las partidas ya empezadas terminan con normalidad. La persona denunciada no sabrá quién la ha denunciado. Usa las denuncias de buena fe. También puedes comunicarnos un contenido o una conducta ilícita en siredwardsquiz@gmail.com.'
    ] },
    { h: '9. Moderación', b: [
      'Ante un incumplimiento, y en proporción a su gravedad y repetición, podemos:',
      [
        '**cambiar tu nombre**, para que elijas otro;',
        '**limitar tus funciones sociales** durante 7 días, 30 días o sin fecha de fin: no podrás iniciar ni recibir interacciones nuevas ni cambiar el nombre;',
        '**suspender tu cuenta** durante 7 días, 30 días o sin fecha de fin: solo podrás ver su estado, sincronizar tu progreso, gestionar bloqueos y avisos, cerrar sesión y eliminarla; no aparecerás en rankings, búsquedas ni fichas.'
      ],
      'Al aplicar una limitación o suspensión se cancela lo que no haya empezado. Las denuncias las revisa una persona: no hay medidas automáticas por número de denuncias.',
      'El juego te indica que tienes una medida y hasta cuándo. Si no estás de acuerdo, puedes pedir su revisión escribiendo a siredwardsquiz@gmail.com e indicando tu identificador de jugador; también puedes preguntar por sus motivos.'
    ] },
    { h: '10. Dejar de jugar y eliminar tu cuenta', b: [
      'Puedes dejar de usar el juego y eliminar tu cuenta en cualquier momento, desde el juego o desde https://siredwards88.github.io/eliminar-cuenta.html. Qué se borra y qué se conserva se explica en la Política de privacidad. Si la cuenta tiene una sanción en vigor, registrarte de nuevo con la misma cuenta de Google no la anula durante un máximo de 12 meses.'
    ] },
    { h: '11. Cambios y disponibilidad', b: [
      'El juego puede cambiar, sufrir interrupciones, tener errores o dejar de ofrecer funciones, por ejemplo por mantenimiento, seguridad, requisitos legales o cambios en los servicios de terceros. No garantizamos que esté disponible sin interrupciones. Si dejáramos de ofrecerlo o hiciéramos un cambio que te perjudique de forma relevante, lo anunciaremos en el juego o en la web cuando sea posible, sin perjuicio de los derechos que te reconozca la ley.'
    ] },
    { h: '12. Propiedad intelectual', b: [
      'El juego, su nombre, sus textos, preguntas, ilustraciones, sonidos y programas están protegidos por los derechos de propiedad intelectual e industrial de sus respectivos titulares. Puedes usar el juego para tu disfrute personal conforme a estos términos; eso no te transfiere ningún derecho sobre él. No puedes copiarlo, distribuirlo ni explotarlo sin autorización, salvo en los casos que la ley permita. Los componentes de terceros se rigen por sus propias licencias. Compartir tus resultados con las opciones del juego está permitido.'
    ] },
    { h: '13. Responsabilidad', b: [
      'Eres responsable del uso que hagas del juego y de lo que muestres con tu nombre. Respondemos de los daños en los términos que establezca la ley. En la medida en que la ley lo permita, no respondemos de los daños causados por tu incumplimiento de estos términos, por tu dispositivo o conexión, por servicios de terceros ajenos a nuestro control o por causas de fuerza mayor.',
      'Nada de estos términos excluye ni limita los derechos que la ley te reconoce como persona consumidora, incluidos los relativos a la conformidad de los contenidos y servicios digitales, ni la responsabilidad que no pueda excluirse o limitarse, como la derivada de dolo o de daños a la vida o a la integridad de las personas.'
    ] },
    { h: '14. Ley aplicable y reclamaciones', b: [
      'Estos términos se rigen por la legislación española y la europea. Si resides en otro país, conservas las protecciones que su ley te reconozca y que no puedan excluirse por acuerdo. Escríbenos primero a siredwardsquiz@gmail.com; esto no te impide acudir a las autoridades de consumo ni a los tribunales que te correspondan según la ley.'
    ] },
    { h: '15. Cambios en estos términos', b: [
      'Publicaremos cada versión con su fecha. Si los cambios son relevantes, el juego te pedirá que los aceptes de nuevo antes de seguir usando las funciones sociales. Si no los aceptas, puedes seguir en las condiciones del apartado 3 o eliminar tu cuenta.'
    ] },
    { h: '16. Contacto', b: [
      'siredwardsquiz@gmail.com'
    ] }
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
    var note = document.createElement('p'); note.className = 'privacy-date'; note.textContent = 'Versión ' + VERSION; body.appendChild(note);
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
    // Solo estilo: al leer, «Cerrar» se ve como el botón de la privacidad; al aceptar, el principal es «Aceptar».
    if (close) { close.textContent = accept ? 'Ahora no' : 'Cerrar'; close.className = 'btn ' + (accept ? 'btn-secondary' : 'btn-primary'); }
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
