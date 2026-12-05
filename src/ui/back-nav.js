// SirEdwards Quiz — Botón/gesto «atrás» del móvil (Android): navega por los menús en lugar de salir de la app.
//
// · Fuera de Inicio (cualquier otra pantalla) o con una ventana abierta, la app mantiene UNA entrada de historial de más: al
//   pulsar «atrás», el navegador la consume y aquí se decide qué hacer (decide) y se vuelve a poner si sigue haciendo falta.
// · «Atrás» vuelve a la pantalla anterior (Modos → Estadísticas → atrás → Modos → atrás → Inicio), no siempre a Inicio.
// · En Inicio y sin ventanas, no hay entrada extra: «atrás» sale de la app como siempre.
// · En Jugar con la dificultad o el tipo de cálculo abiertos, cierra ese submenú (como la flecha «←»).
// · En PARTIDA individual hace lo mismo que su botón «← Volver a modos» (exitGameToMenu: pausa, guarda y se puede continuar); en su
//   tarjeta de resultados, lo mismo que «Volver a modos». Durante una transición a pantalla completa de Lucidez no hace
//   nada (ahí tampoco se puede pulsar el botón) y, con un hito de Sir Edwards delante, primero lo cierra.
// · Duelos y Retos se juegan en la pantalla de Duelos: allí «atrás» sigue como siempre (sube un nivel).
// · Una ventana con data-modal-esc se cierra (igual que con Escape); las que obligan a decidir (cuenta, bienvenida, nombre,
//   migración) no se tocan.
// Script clásico, sin dependencias. No cambia pantallas ni datos: envuelve switchTab (index.html) y escucha popstate.
// La parte pura (decide) se prueba en test/back-nav.test.mjs.

(function (root) {
  'use strict';

  // s = { blocking: ¿ventana abierta que obliga a decidir?, esc: ¿ventana abierta que se puede cerrar?, inGame, onHome,
  //       view: id de la pantalla activa (sin «view-»), hasDuelBack: ¿hay función para subir un nivel en Duelo?,
  //       subMenu (dificultad o tipo de cálculo abierto en Jugar), y en partida: duelGame, transition (overlay de Lucidez), hito (aviso de Sir Edwards), results (tarjeta final) }
  // → 'none' | 'escape' | 'hito' | 'exit' | 'results' | 'duel' | 'submenu' | 'home'
  function decide(s) {
    if (s.blocking) return 'none';
    if (s.esc) return 'escape';
    if (s.inGame) {
      if (s.duelGame || s.transition) return 'none';
      if (s.hito) return 'hito';
      return s.results ? 'results' : 'exit';
    }
    if (s.onHome) return 'none';
    if (s.view === 'modes' && s.subMenu) return 'submenu';
    if (s.view === 'duelo' && s.hasDuelBack) return 'duel';
    return 'home';
  }

  if (typeof document === 'undefined') { root.SEQBackNav = { decide: decide }; return; }

  var guarded = false;   // ¿hay ahora mismo una entrada de historial puesta por nosotros?
  var pending = false;   // history.go(±1) lanzado por nosotros: su popstate no es un «atrás» del jugador
  var stack = [];        // pantallas por las que se ha pasado (sin Inicio ni partida): «atrás» vuelve a la anterior, no siempre a Inicio
  var byBack = false;    // el cambio de pantalla lo provoca el propio «atrás»: no se apila
  var holding = false;   // saliendo de la partida: la entrada extra la repone rearm(), no una nueva creada sin gesto

  function $(id) { return document.getElementById(id); }
  function isOpen(m) { return m.style.display !== 'none' && getComputedStyle(m).display !== 'none'; }
  function overlays() {
    var all = document.querySelectorAll('.modal-overlay'), blocking = false, esc = false;
    for (var i = 0; i < all.length; i++) {
      if (!isOpen(all[i])) continue;
      if (all[i].hasAttribute('data-modal-esc')) esc = true; else blocking = true;
    }
    return { blocking: blocking, esc: esc };
  }
  function onHome() { var v = $('view-home'); return !!(v && v.classList.contains('active')); }
  function activeView() {
    var v = document.querySelector('.view.active');
    return v && v.id ? v.id.replace(/^view-/, '') : '';
  }
  function duelGame() { try { return !!currentGame.isDuel; } catch (e) { return false; } }
  function resultsShown() { var c = $('results-card'); return !!c && c.style.display === 'block'; }
  function subMenu() { var m = $('menu-difficulty-modes'); return !!m && m.style.display === 'block'; }
  function state() {
    var o = overlays();
    return { blocking: o.blocking, esc: o.esc, inGame: document.body.classList.contains('in-game'), onHome: onHome(),
      view: activeView(), subMenu: subMenu(), hasDuelBack: typeof root.duelTopbarBack === 'function',
      duelGame: duelGame(), transition: !!document.querySelector('.lucidez-story-overlay.show'),
      hito: !!document.querySelector('.sir-hito:not(.is-leaving)'), results: resultsShown() };
  }

  // ¿Hace falta la entrada extra? Sí si no estamos en Inicio o hay una ventana que se pueda cerrar.
  function need() { return !onHome() || overlays().esc; }

  function ensure() {
    if (holding) return;
    if (pending) return;   // se espera al popstate de nuestro propio go(-1)
    var n = need();
    try {
      if (n && !guarded) { history.pushState({ seqBack: 1 }, '', location.href); guarded = true; }
      else if (!n && guarded) { pending = true; guarded = false; history.go(-1); }
    } catch (e) { pending = false; }
  }

  function onPop() {
    if (pending) { pending = false; ensure(); return; }
    if (!guarded) return;          // no es nuestra entrada (otro uso del historial): se deja pasar
    guarded = false;               // el navegador la consumió
    var a = 'none';
    try { a = decide(state()); } catch (e) {}
    try {
      if (a === 'escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      else if (a === 'duel') root.duelTopbarBack();
      else if (a === 'submenu') root.closeDifficultyMenu();
      else if (a === 'hito') root.SEQHitos.close();
      else if (a === 'exit' || a === 'results') {
        // Los mismos caminos que los botones de la pantalla. En resultados NUNCA exitGameToMenu(): volvería a guardar la partida.
        holding = true;
        try { root[a === 'exit' ? 'exitGameToMenu' : 'handleResultsBackButton'](); } finally { holding = false; }
      }
      else if (a === 'home' && typeof root.switchTab === 'function') {
        var t = stack.pop();
        if (!t || !$('view-' + t)) t = 'home';
        byBack = true;
        try { root.switchTab(t); } finally { byBack = false; }
      }
    } catch (e) {}
    rearm();
  }

  // Si sigue haciendo falta la entrada extra (otra pantalla, ventana o partida), se recupera con «adelante» en vez de crear
  // una nueva: Chrome omite al retroceder las entradas creadas sin gesto del jugador y la app se cerraría al segundo «atrás».
  function rearm() {
    if (guarded || pending) return;
    try {
      if (need()) { pending = true; guarded = true; history.go(1); }
    } catch (e) { pending = false; guarded = false; }
  }

  function init() {
    // Tras recargar la página en una pantalla interior, la entrada extra sigue ahí: se recoge como propia y, si ya no hace falta, se retira.
    try { if (history.state && history.state.seqBack) guarded = true; } catch (e) {}
    var orig = root.switchTab;
    if (typeof orig === 'function') root.switchTab = function () {
      var before = activeView(), r = orig.apply(this, arguments);
      try {
        var now = activeView();
        if (now === 'home') stack = [];
        else if (!byBack && now !== before) {
          if (stack.length && stack[stack.length - 1] === now) stack.pop();   // se vuelve con un botón de la pantalla
          else if (before && before !== 'home' && before !== 'game') stack.push(before);
        }
        ensure();
      } catch (e) {}
      return r;
    };
    window.addEventListener('popstate', onPop);
    if (typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function () { ensure(); }), all = document.querySelectorAll('.modal-overlay');
      for (var i = 0; i < all.length; i++) obs.observe(all[i], { attributes: true, attributeFilter: ['style', 'class'] });
    }
    ensure();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  root.SEQBackNav = { decide: decide };
})(typeof window !== 'undefined' ? window : globalThis);
