// SirEdwards Quiz — «Continuar» tras «← Volver a modos» con los relojes en pausa de verdad.
//
// Problema que corrige: exitGameToMenu() pausa los relojes (Contrarreloj, Cálculo Turbo, Cálculo de Fondo, y los de
// Fase III y enigma final de Lucidez), pero al pulsar «Continuar» en la misma sesión la partida seguía en memoria,
// no pasaba por restoreSavedGame() y NADIE volvía a armar el intervalo: el reloj quedaba parado (tiempo infinito).
//
// Qué hace: recuerda cuánto quedaba en cada reloj al salir y, cuando se vuelve a la pantalla de juego con esa misma
// partida, reanuda cada reloj con exactamente ese tiempo (el que pasó en el menú no se descuenta).
// También cubre lo que al salir quedaba «en el aire» (se hizo visible con el «atrás» de Android): el avance automático tras
// responder (no corre en el menú y se completa al volver), la autocorrección de Cálculo a medio escribir (se anula) y el
// «Memoriza» de la Fase II de Lucidez (se repinta con el tiempo que le quedara).
// No toca las reglas de ningún modo ni el guardado; usa por nombre, en tiempo de ejecución, las funciones y variables
// de index.html. Script clásico; se carga al final de index.html, cuando esas funciones ya existen.

(function () {
  'use strict';

  var paused = null; // { game, at, tt, mc, l3, lf } (ms restantes de cada reloj que estaba en marcha)
  var left = null;   // partida de la que se salió al menú
  var AUTO_MODES = ['timetrial', 'mental_calc', 'survival', 'sudden_death'];   // los que avanzan solos tras responder
  var ADVANCE_MS = 500;

  function $(id) { return document.getElementById(id); }
  function inGameView() { return $('view-game').classList.contains('active'); }
  function hidden(id) { var e = $(id); return !!e && e.style.display === 'none'; }

  // Respondida, sin botón para seguir y sin nada pendiente que vaya a moverla: se quedaría así para siempre.
  function stranded(g) {
    if (currentGame !== g || !inGameView() || !g.answered || AUTO_MODES.indexOf(g.mode) === -1) return false;
    if (g.survivalFailed || g.suddenDeathFailed || g.timeTrialFailed || pendingModeFinish) return false;
    if ($('results-card').style.display === 'block' || $('mental-tip-ok')) return false;
    if (typeof SEQSirInterrupt !== 'undefined' && SEQSirInterrupt.isOpen()) return false;
    return hidden('btn-next') && hidden('btn-check');
  }

  function unstick(g) {
    if (currentGame !== g) return;
    if (g.mode === 'lucidez_mental') {
      // Fase II: al salir se canceló el temporizador del revelado y el campo de respuesta no llegaría nunca.
      if (g.currentIdx >= 10 && g.currentIdx < 20 && !g.answered && !g.revealTimeout && hidden('ans-input') && hidden('btn-check')) renderLucidezQuestion(false, true);
      return;
    }
    if (!stranded(g)) return;
    setTimeout(function () {
      if (!stranded(g)) return;
      nextQuestion();
      // En Fondo, si el reloj de la operación ya estaba a cero al salir, la operación nueva necesita el suyo.
      if (g.mode === 'mental_calc' && !g.answered && !mentalCalcTimer) runMentalCalcTimer(isMentalClassicGame());
    }, ADVANCE_MS);
  }

  function snapshot() {
    var now = Date.now();
    var p = { game: currentGame, at: now };
    var any = false;
    if (timeTrialTimer) { p.tt = Math.max(0, timeTrialEndTime - now); any = true; }
    if (mentalCalcTimer) { p.mc = Math.max(0, mentalCalcEndTime - now); any = true; }
    if (lucidezPhase3Timer) { p.l3 = Math.max(0, lucidezPhase3EndTime - now); any = true; }
    if (lucidezFinalTimer) { p.lf = Math.max(0, lucidezFinalEndTime - now); any = true; }
    return any ? p : null;
  }

  function armTimeTrial(ms) {
    timeTrialEndTime = Date.now() + ms;
    var tick = function () {
      var remaining = Math.max(0, timeTrialEndTime - Date.now());
      timeTrialSecondsLeft = Math.ceil(remaining / 1000);
      updateTimeTrialHeader();
      updateUrgencySound(timeTrialSecondsLeft);
      if (remaining <= 0) {
        clearInterval(timeTrialTimer); timeTrialTimer = null; timeTrialEndTime = 0;
        finishGame(false, false);
      }
    };
    if (timeTrialTimer) clearInterval(timeTrialTimer);
    tick();
    if (timeTrialEndTime > 0) timeTrialTimer = setInterval(tick, 100);
  }

  function resume() {
    var p = paused;
    paused = null;
    if (!p || p.game !== currentGame) return;         // otra partida (nueva o restaurada): nada que reanudar
    if (!document.getElementById('view-game').classList.contains('active')) return;
    var now = Date.now(), away = now - p.at;
    try {
      if (p.tt !== undefined && !timeTrialTimer && currentGame.mode === 'timetrial' && p.tt > 0) armTimeTrial(p.tt);
      if (p.mc !== undefined && !mentalCalcTimer && currentGame.mode === 'mental_calc' && p.mc > 0) {
        mentalCalcEndTime = now + p.mc;
        // La velocidad de la operación en curso se mide desde que se mostró, sin contar el rato en el menú.
        if (currentMentalOp && Number.isFinite(currentMentalOp.startedAt)) currentMentalOp.startedAt += away;
        runMentalCalcTimer(isMentalClassicGame());
        // Una respuesta que quedó escrita sin comprobar vuelve a programarse.
        var inp = $('ans-input');
        if (!currentGame.answered && inp && inp.value) inp.dispatchEvent(new Event('input'));
      } else if (p.mc === 0 && !mentalCalcTimer && currentGame.mode === 'mental_calc' && !currentGame.answered) {
        // Se salió justo al agotarse el tiempo: se resuelve ahora (si no, quedaría sin reloj y sin límite).
        if (isMentalClassicGame()) { mentalCalcEndTime = now; runMentalCalcTimer(true); }
        else finishGame(false, false);
      }
      if (p.l3 !== undefined && !lucidezPhase3Timer && currentGame.mode === 'lucidez_mental' && p.l3 > 0) {
        lucidezPhase3EndTime = now + p.l3;
        startLucidezPhase3Timer(false);
      }
      if (p.lf !== undefined && !lucidezFinalTimer && currentGame.mode === 'lucidez_mental' && p.lf > 0) {
        lucidezFinalEndTime = now + p.lf;
        startLucidezFinalTimer(false);
      }
    } catch (e) {}
  }

  var origPause = window.pauseActiveGameTimers;
  var origSwitch = window.switchTab;
  if (typeof origPause !== 'function' || typeof origSwitch !== 'function') return;

  window.pauseActiveGameTimers = function () {
    var snap = null;
    try { snap = snapshot(); } catch (e) {}
    var r = origPause.apply(this, arguments);
    if (snap) paused = snap;
    try { left = currentGame; clearTimeout(mentalCalcAutoCheckTimer); } catch (e) {}
    return r;
  };

  window.switchTab = function (tabId) {
    var r = origSwitch.apply(this, arguments);
    if (tabId === 'game') {
      resume();
      var g = left;
      left = null;
      if (g && inGameView()) { try { unstick(g); } catch (e) {} }
    }
    return r;
  };

  // Un avance automático que vence con la partida ya fuera de pantalla no corre a escondidas: se hará al volver.
  var origNext = window.nextQuestion;
  if (typeof origNext === 'function') window.nextQuestion = function () {
    if (!inGameView()) return;
    return origNext.apply(this, arguments);
  };
})();
