// SirEdwards Quiz — Resumen de privacidad (pantalla dentro de la app, también sin conexión) con enlaces a los documentos completos.
// El texto vive aquí (no en index.html). El contenedor #privacy-modal sí está en index.html para que src/ui/a11y.js
// gestione su foco y su cierre con Escape como el resto de diálogos. Todo se pinta con textContent: nada de innerHTML.
// Si cambia lo que la app o el Worker guardan (datos nuevos, analíticas, anuncios…), hay que actualizar este texto.
// Script clásico (scope global).
var SEQPrivacy = (function () {
  'use strict';
  var UPDATED = '2 de diciembre de 2026';
  var CONTACT = 'siredwardsquiz@gmail.com';
  var SITE = 'https://siredwards88.github.io/';
  // Documentos completos (necesitan conexión). Fuera de /sir-edwards-quiz/: ni la app Android ni el service worker los capturan.
  var LINKS = [
    { text: 'Política de privacidad completa', href: SITE + 'privacidad-quiz.html' },
    { text: 'Términos de uso', href: SITE + 'terminos-quiz.html' },
    { text: 'Eliminar mi cuenta desde la web', href: SITE + 'eliminar-cuenta.html' }
  ];

  // Cada sección: h = título; b = bloques. Un bloque es un párrafo (cadena) o una lista (array de cadenas).
  // En el texto, **así** marca negrita.
  var SECTIONS = [
    { h: 'Responsable', b: [
      'Sir Edwards Quiz lo ofrece **Eduard Martínez Uribe**, desarrollador particular (marca Sir Edwards). Contacto: **' + CONTACT + '**. Para personas de **16 años o más**.'
    ] },
    { h: 'Qué guardamos', b: [
      [
        '**De Google:** solo el identificador de tu cuenta. No guardamos tu nombre, correo, foto ni contraseña de Google.',
        '**En el servidor:** perfil, progreso, estadísticas, actividad social y partidas. Si activas avisos, los datos de suscripción y tu zona horaria.',
        '**En tu dispositivo:** progreso, ajustes y sesión.',
        '**Términos y edad:** la versión de los Términos de uso que aceptas y la fecha. Al aceptarlos declaras tener 16 años o más, y ese registro deja constancia. No pedimos tu fecha de nacimiento.',
        '**Moderación:** bloqueos, denuncias y medidas. Quien es denunciado no sabe quién lo ha hecho.'
      ]
    ] },
    { h: 'Para qué', b: [
      'Para que el juego funcione, sincronizar tu progreso, ofrecer las funciones sociales, enviar los avisos que actives y proteger a los jugadores. Sin publicidad, analítica ni venta de datos.'
    ] },
    { h: 'Quién te ve', b: [
      'Otros jugadores pueden ver tu nombre, avatar, identificador, estadísticas, récords y posiciones. Tus amigos ven si estás en línea; los participantes de un duelo o reto, tus respuestas y resultados.'
    ] },
    { h: 'Proveedores', b: [
      'Google, Cloudflare, GitHub y, si activas avisos, el servicio de tu navegador o sistema. Pueden tratar datos fuera del Espacio Económico Europeo.'
    ] },
    { h: 'Borrar tu cuenta', b: [
      '**Ajustes → Cuenta → Eliminar mi cuenta online.** Las partidas compartidas se conservan con un alias distinto en cada una; no es una anonimización. Durante 31 días queda una huella de tu identificador y, si tenías una sanción, otra huella con clave hasta 12 meses.',
      'Se borran los datos de este dispositivo. Otros los borran al abrir el juego actualizado, con conexión y la sesión vigente. Las copias de recuperación caducan a los 7 días.'
    ] },
    { h: 'Tus derechos', b: [
      'Acceso, rectificación, supresión, limitación, oposición, portabilidad y retirada del consentimiento: escribe a **' + CONTACT + '**. También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).'
    ] }
  ];

  function inline(parent, text) {
    String(text).split('**').forEach(function (part, i) {
      if (!part) return;
      if (i % 2) { var s = document.createElement('strong'); s.textContent = part; parent.appendChild(s); }
      else parent.appendChild(document.createTextNode(part));
    });
  }
  function links(body) {
    var h = document.createElement('h3'); h.textContent = 'Documentos completos'; body.appendChild(h);
    var ul = document.createElement('ul');
    LINKS.forEach(function (l) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.textContent = l.text; a.href = l.href; a.target = '_blank'; a.rel = 'noopener'; a.className = 'privacy-link';
      li.appendChild(a); ul.appendChild(li);
    });
    body.appendChild(ul);
  }
  function build() {
    var body = document.getElementById('privacy-modal-body');
    if (!body || body.childNodes.length) return;
    var date = document.createElement('p'); date.className = 'privacy-date'; date.textContent = 'Última actualización: ' + UPDATED; body.appendChild(date);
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
    links(body);
  }
  function open() {
    var m = document.getElementById('privacy-modal'); if (!m) return;
    build();
    m.style.display = 'flex';
    var card = m.querySelector('.modal-card'); if (card) card.scrollTop = 0;
  }
  function close() { var m = document.getElementById('privacy-modal'); if (m) m.style.display = 'none'; }
  return { open: open, close: close, sections: SECTIONS, links: LINKS, contact: CONTACT, updated: UPDATED };
})();
