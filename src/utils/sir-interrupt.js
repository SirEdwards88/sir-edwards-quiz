// SirEdwards Quiz 2.5 — Preguntas de Sir Edwards: motor PURO (sin DOM, sin store, sin reloj).
// Decide CUÁNDO interrumpe, CUÁL pregunta toca (bolsa sin repetición hasta agotarlas) y cómo se corrige.
// Quien lo usa (src/ui/sir-interrupt.js) guarda el estado en `store.sirq` / `store.sirGames` y pinta la interrupción.
//
// Reglas del ciclo:
//  · Adaptación: las 5 primeras partidas elegibles FINALIZADAS no llevan pregunta (abandonar no cuenta).
//  · Después, bloques de 3 partidas finalizadas (la 6.ª, 7.ª y 8.ª forman el primero) con una intervención en una de ellas al azar.
//  · Si no llega a verse, queda PENDIENTE: toda partida siguiente puede alojarla, sin volver a sortear.
//  · El bloque solo se cierra con sus 3 partidas cumplidas Y la intervención vista; el siguiente nace al empezar otra partida.
// Estado: { b: n.º de bloque (0 = ninguno), s: partidas finalizadas al crearlo, h: partida sorteada (0..2), d: ya se vio,
//           c: vuelta de la bolsa, bag: ids ya salidos en esta vuelta, last: última pregunta, t: cuándo salió }
// Se sincroniza con la cuenta (src/utils/sync-merge.js, campo `sirq`).
// Script clásico (scope global), sin dependencias.

const SEQSirInterruptCore = (function () {
  'use strict';

  var ELIGIBLE = ['play', 'survival', 'sudden_death'];   // Repaso no: es estudio de preguntas falladas, no puntúa y son partidas muy cortas
  var ADAPT = 5;            // partidas finalizadas sin interrupciones
  var BLOCK = 3;            // una interrupción por cada 3 partidas
  var FIRST_IDX = 3;        // nunca antes de la 4.ª pregunta (índice 3)…
  var MIN_TOTAL = 6;        // …ni en partidas cortas
  var LAST_WINDOW = 14;     // y en las partidas largas (Supervivencia/Súbita) sale pronto, no hacia el final que quizá no llegue
  var HISTORY_NAMES = ['Modo Estándar', 'Supervivencia', 'Muerte Súbita'];   // nombres con los que finishGame() anota el historial

  function num(v) { v = Math.floor(Number(v)); return isFinite(v) && v > 0 ? v : 0; }

  function newState() { return { b: 0, s: 0, h: 0, d: false, c: 0, bag: [], last: null, t: 0 }; }

  function copy(state) {
    var out = newState();
    if (state && typeof state === 'object') {
      out.b = num(state.b); out.s = num(state.s); out.h = Math.min(BLOCK - 1, num(state.h)); out.d = state.d === true;
      out.c = num(state.c); out.bag = Array.isArray(state.bag) ? state.bag.slice() : [];
      out.last = typeof state.last === 'string' ? state.last : null; out.t = num(state.t);
    }
    return out;
  }

  function rint(rng, n) { return Math.min(n - 1, Math.floor(rng() * n)); }

  function eligible(mode, isDuel) { return !isDuel && ELIGIBLE.indexOf(mode) !== -1; }

  // Partidas elegibles finalizadas que SE PUEDEN DEMOSTRAR con datos anteriores a este contador (cota inferior: no se inventa nada).
  function evidence(store) {
    var s = store && typeof store === 'object' ? store : {};
    var n = num(s.standardGamesCount) + num(s.survivalAmebaWins) + num(s.survivalHumanoWins) + num(s.survivalDerrameWins) +
      Math.max(num(s.suddenWins), num(s.suddenBestSurvived) ? 1 : 0);
    var recent = (Array.isArray(s.gameHistory) ? s.gameHistory : []).filter(function (e) { return e && HISTORY_NAMES.indexOf(e.mode) !== -1; }).length;
    n = Math.max(n, recent);
    if (num(s.sirAnswered)) n = Math.max(n, ADAPT);   // ya ha conocido las preguntas: no vuelve al periodo de adaptación
    return n;
  }
  // Partidas finalizadas del jugador: el contador propio, nunca por debajo de lo que demuestran sus datos.
  function games(store) { return Math.max(num(store && store.sirGames), evidence(store)); }
  // Valor del contador tras finalizar una partida elegible (con el store ya actualizado por esa partida).
  function afterGame(store) { return Math.max(num(store && store.sirGames) + 1, evidence(store)); }

  // Al empezar (o reanudar) una partida elegible. `played` = games(store). `game.from` = primer índice posible al reanudar.
  // Devuelve { state, at }: `at` es el índice de pregunta ANTE EL que interrumpe (o null). No muta el estado recibido.
  function startGame(state, game, played, rng) {
    var s = copy(state);
    played = num(played);
    if (!game || !eligible(game.mode, game.isDuel) || played < ADAPT) return { state: s, at: null };
    if (!s.b || s.s > played || (s.d && played - s.s >= BLOCK)) { s.b++; s.s = played; s.h = rint(rng, BLOCK); s.d = false; }
    var total = num(game.total);
    var at = null;
    if (isDue(s, played, s.b) && total >= MIN_TOTAL) {
      var lo = Math.max(FIRST_IDX, num(game.from)), hi = Math.min(total - 2, LAST_WINDOW);
      if (lo <= hi) at = lo + rint(rng, hi - lo + 1);
    }
    return { state: s, at: at };
  }

  // ¿Sigue sin verse la intervención del bloque `block`? (se vuelve a comprobar justo antes de pintar: otro dispositivo pudo cumplirlo)
  function isDue(state, played, block) {
    var s = copy(state);
    return !!s.b && s.b === block && !s.d && num(played) - s.s >= s.h;
  }

  // La interrupción llegó a mostrarse: el bloque queda cumplido.
  function markShown(state) {
    var s = copy(state);
    s.d = true;
    return s;
  }

  // Elige la pregunta: bolsa sin repetición hasta agotarlas; nunca la misma dos veces seguidas al recomenzar.
  function pick(state, questions, rng, now) {
    var s = copy(state);
    var ids = questions.map(function (q) { return q.id; });
    var bag = s.bag.filter(function (id) { return ids.indexOf(id) !== -1; });
    var left = questions.filter(function (q) { return bag.indexOf(q.id) === -1; });
    if (!left.length) { bag = []; s.c++; left = questions.filter(function (q) { return q.id !== s.last; }); if (!left.length) left = questions.slice(); }
    var q = left[rint(rng, left.length)];
    bag.push(q.id);
    s.bag = bag; s.last = q.id; s.t = num(now);
    return { state: s, question: q };
  }

  // Estado antiguo del dispositivo (2.5: { n, hit, done, bag, last }) convertido al actual. `played` = games(store).
  function fromLegacy(old, played) {
    var s = newState();
    if (!old || typeof old !== 'object' || !Array.isArray(old.bag)) return null;
    s.bag = old.bag.filter(function (id) { return typeof id === 'string'; });
    s.last = typeof old.last === 'string' ? old.last : null;
    var hit = Math.floor(Number(old.hit));
    if (num(played) >= ADAPT && hit >= 0 && hit < BLOCK && num(old.n) < BLOCK) {
      s.b = 1; s.s = Math.max(0, num(played) - num(old.n)); s.h = hit; s.d = old.done === true;
    }
    return s.b || s.bag.length || s.last ? s : null;
  }

  // Orden en que se muestran las opciones: en las de «trampa» se barajan (la correcta no va siempre en el mismo sitio);
  // en las de opinión se respeta el orden escrito. Devuelve un array de índices originales.
  function order(q, rng) {
    var idx = (q.options || []).map(function (_, i) { return i; });
    if (q.kind !== 'trap') return idx;
    for (var i = idx.length - 1; i > 0; i--) { var j = rint(rng, i + 1); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    return idx;
  }

  // Trampas (2.5): corrección de la respuesta ESCRITA. `matcher(texto, preguntaParaCorregir)` es isMatchWithAlias (answer-alias.js);
  // `extraAlias` admite formas extra (p. ej. el nombre del jugador en «¿cómo se llama el conductor?»).
  function gradeText(q, text, matcher, extraAlias) {
    if (!q || q.kind !== 'trap' || typeof matcher !== 'function') return null;
    var t = String(text == null ? '' : text).trim();
    if (!t) return null;
    var ok = false;
    try {
      ok = !!matcher(t, { q: q.q, a: q.a, alias: (q.alias || []).concat(q.id === 'sq24' && extraAlias ? extraAlias : []), rj: q.rj || [], strict: true });
    } catch (e) { ok = false; }
    return { correct: ok, reaction: ok ? q.right : q.wrong };
  }

  // Opinión: corrige la opción elegida (índice original). correct: null (no hay mala). Las trampas se corrigen con gradeText.
  function grade(q, optionIdx) {
    if (!q || q.kind !== 'opinion' || !q.options || optionIdx < 0 || optionIdx >= q.options.length) return null;
    return { correct: null, reaction: q.reactions[optionIdx] };
  }

  return { ELIGIBLE: ELIGIBLE, ADAPT: ADAPT, BLOCK: BLOCK, newState: newState, eligible: eligible, evidence: evidence, games: games, afterGame: afterGame, startGame: startGame, isDue: isDue, markShown: markShown, pick: pick, fromLegacy: fromLegacy, order: order, grade: grade, gradeText: gradeText };
})();
