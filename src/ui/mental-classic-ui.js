// SirEdwards Quiz — Cálculo de Fondo (2.3): arranque y final de partida.
// El modo reutiliza el bucle de Cálculo Turbo de index.html (currentGame.mode === 'mental_calc' con variant 'classic');
// aquí vive lo que es solo suyo: la comprobación de la variante, el arranque y la tarjeta final. Los logros de
// Cálculo mental (bestMentalCalcCorrect) cuentan las partidas de Turbo y de Fondo; cada partida de Fondo también suma
// a partidas jugadas, historial y Encargos (no a la XP ni a los récords de Turbo). Su récord vive en store.bestMentalClassicCorrect / bestMentalClassicScore
// (viajan por la sincronización y alimentan el ranking de Fondo); la marca antigua store.mentalClassicBest se sigue leyendo.
// Script clásico (scope global). Reglas puras en src/utils/mental-classic.js.
(function () {
  'use strict';
  function isClassic(g) { return !!g && g.mode === 'mental_calc' && g.variant === 'classic'; }

  // Mejor partida de Fondo: lo guardado en los campos nuevos o, si es mayor, la marca de la primera versión.
  function bestOf() {
    var old = (store && store.mentalClassicBest) || {};
    var oc = old.correct || 0, nc = store.bestMentalClassicCorrect || 0, ns = store.bestMentalClassicScore || 0;
    if (!oc && !nc) return null;
    if (nc > oc) return { correct: nc, score: ns };
    if (oc > nc) return { correct: oc, score: old.score || 0 };
    return { correct: nc, score: Math.max(ns, old.score || 0) };
  }

  // ---- pausa educativa: tras un fallo con truco, la partida espera a «Entendido» (sin límite de tiempo) ----
  // Mientras se lee: reloj parado de verdad (sin intervalo), sin cierres diferidos ni transiciones ocultas y sin que un toque suelto
  // en la tarjeta avance (solo el botón). `tipPending` hace que una doble pulsación no avance dos veces.
  var tipPending = null, tipFb = null;
  // Si el teclado virtual se abre o se cierra con el aviso a la vista, se vuelve a asegurar que «Entendido» queda visible.
  function revealTip() {
    if (!tipPending || !tipFb) return;
    try { SEQFeedbackScroll.reveal(tipFb); } catch (e) {}
    var b = document.getElementById('mental-tip-ok');   // y, pase lo que pase, el botón a la vista (el desplazamiento mínimo, sin animación)
    try { if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }
  // En un cambio de tamaño (teclado) la propia página reajusta el scroll después: se repite en el siguiente fotograma, sin temporizadores.
  // El manejador de teclado de la app recoloca la vista 80 ms después de cada cambio de tamaño: un último repaso a los 160 ms deja el botón visible tras ese ajuste (sin tocar ese manejador).
  var revealTimer = null;
  function onViewportChange() {
    revealTip();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(revealTip);
    if (!tipPending || typeof setTimeout !== 'function') return;
    if (revealTimer) clearTimeout(revealTimer);
    revealTimer = setTimeout(function () { revealTimer = null; revealTip(); }, 160);
  }
  if (typeof window.addEventListener === 'function') window.addEventListener('resize', onViewportChange);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') window.visualViewport.addEventListener('resize', onViewportChange);
  function pauseForTip(fb, lastLife) {
    tipFb = fb;
    if (mentalCalcTimer) { clearInterval(mentalCalcTimer); mentalCalcTimer = null; }
    clearTimeout(mentalCalcAutoCheckTimer);
    try { stopUrgencySound(); } catch (e) {}
    cancelPendingModeFinish();
    fb.onclick = null;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn btn-primary mental-tip-ok'; btn.id = 'mental-tip-ok'; btn.textContent = 'Entendido';
    btn.addEventListener('click', understood);
    fb.appendChild(btn);
    tipPending = { lastLife: !!lastLife, game: currentGame };
    // Última vida: si se sale al menú durante la lectura, exitGameToMenu() cierra y cuenta la partida (sin plazo ni temporizador).
    if (lastLife) pendingModeFinish = { callback: function () { tipPending = null; finishGame(false, false); }, deadline: Infinity };
    // El foco pasa al botón: cierra el teclado virtual (que taparía «Entendido») y deja la tecla Intro/espacio a mano.
    try { var inp = document.getElementById('ans-input'); if (inp && inp.blur) inp.blur(); } catch (e) {}
    try { btn.focus({ preventScroll: true }); } catch (e) {}
    revealTip();
  }
  function understood(ev) {
    var p = tipPending;
    if (!p || p.game !== currentGame || !isClassic(currentGame)) return;
    if (typeof tapTooSoon === 'function' && tapTooSoon(ev)) return;      // toque que llega justo tras contestar (p. ej. del teclado): se ignora
    var btn = document.getElementById('mental-tip-ok');
    tipPending = null;                                                   // consumido: la doble pulsación ya no avanza
    if (btn) btn.disabled = true;
    if (p.lastLife) { if (!flushPendingModeFinish()) finishGame(false, false); return; }
    if (!currentGame.answered) return;
    nextQuestion();                                                      // renderMentalCalcOp pone los 20 s completos de la operación nueva
    if (currentGame.answered) { tipPending = p; if (btn) btn.disabled = false; return; }   // no ha avanzado (p. ej. pregunta de Sir Edwards abierta): sigue a la espera
    runMentalCalcTimer(true);
  }

  function start() {
    try { SEQMentalTips.reset(); } catch (e) {}
    if (!(store.unlockedMedals || []).includes('tt_15')) {
      // Sin aviso: Fondo y Turbo se desbloquean con Cálculo mental, que es el único que muestra el candado.
      return;
    }
    confirmDiscardSavedGame(function () { startMentalCalcModeImpl('classic'); });
  }

  // Corazones del encabezado (hasta MAX_LIVES); con 0 vidas, la calavera de siempre.
  function livesHtml(lives) { return renderLivesHearts(lives, SEQMentalClassic.MAX_LIVES); }

  function finish() {
    tipPending = null;
    if (mentalCalcTimer) { clearInterval(mentalCalcTimer); mentalCalcTimer = null; }
    clearTimeout(mentalCalcAutoCheckTimer);
    mentalCalcEndTime = 0;
    var g = currentGame;
    var totalQ = g.total > 0 ? g.total : 1;
    var accuracy = Math.round((g.correct / totalQ) * 100);

    // Marca local exclusiva del Fondo: no se mezcla con la de Turbo, no sube a ningún ránking.
    var best = bestOf();
    var isRecord = SEQMentalClassic.isBetter(g.correct, g.score, best);
    if (isRecord) { store.bestMentalClassicCorrect = g.correct; store.bestMentalClassicScore = g.score; }
    // Los logros de Cálculo mental valen para ambos modos de cálculo.
    if (g.correct > (store.bestMentalCalcCorrect || 0)) store.bestMentalCalcCorrect = g.correct;
    // Cuenta como partida terminada, igual que Turbo: partidas jugadas, historial y Encargos (el récord sigue siendo propio).
    store.gamesPlayed++;
    store.lastGameAccuracy = accuracy;
    if (!store.gameHistory) store.gameHistory = [];
    pushCapped(store.gameHistory, {
      date: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      mode: 'Cálculo de Fondo', score: g.correct + '/' + totalQ, percentage: accuracy, ts: Date.now()
    }, 5);
    try { encargosOnGameEnd('mental_calc', g.correct, totalQ); } catch (e) {}
    try { SEQEncargosIntro.noteGame({ mode: 'mental_calc', score: g.correct, total: totalQ, failed: false }); } catch (e) {}
    var newMedals = checkMedalsAndGetNew();
    // Como en el resto de modos: modo nuevo (Lucidez, con su pantalla solemne), avisos de recompensa y hitos de Fragmentos.
    var newModes = checkModeUnlocksAndGetNew();
    try { SEQLucidezUnlock.gate(newModes); } catch (e) {}
    clearSavedGame();
    saveStore(false);
    updateResumeButton();

    // «Compartir resultado» también en el Fondo (tarjeta con su insignia; no sube nada a ningún ránking).
    lastResultShareData = { modeName: 'Cálculo de Fondo', scoreStr: g.correct + '/' + totalQ, accuracy: accuracy, streak: g.bestStreak || 0 };
    var shareBtn = document.getElementById('res-share-btn');
    if (shareBtn) { shareBtn.innerHTML = seqIco('compartir') + 'Compartir resultado'; shareBtn.style.display = ''; }
    var backBtn = document.getElementById('res-back-btn'); if (backBtn) backBtn.textContent = 'Volver a modos';

    document.getElementById('game-play-area').style.display = 'none';
    document.getElementById('results-card').style.display = 'block';
    SEQLevelUp.show();
    var grid = document.getElementById('results-metrics-grid'); if (grid) grid.style.display = '';
    var phrase = document.getElementById('results-phrase-container'); if (phrase) phrase.style.display = '';

    document.getElementById('res-main-title').textContent = 'CÁLCULO DE FONDO';
    document.getElementById('res-score-text').textContent = String(g.correct);
    document.getElementById('res-score-label').textContent = g.correct === 1 ? 'Acierto' : 'Aciertos';
    document.getElementById('res-percentage-text').textContent = String(g.score);
    document.getElementById('res-percentage-label').textContent = 'Puntos';

    var r = getModeEndPhrase(MENTAL_CALC_END_PHRASES, g.correct || 0, 'mentalcalc');
    document.getElementById('res-category-text').textContent = ({ mal: 'Las matemáticas ganan', normal: 'Tregua con los números', bien: 'Los números se rinden' })[r.category] || '';
    document.getElementById('res-phrase-text').textContent = r.phrase;
    setResultTone('mentalcalc', RESULT_MOOD_BY_CATEGORY.mentalcalc[r.category] || RESULT_MOOD_ICONS.mentalcalc, RESULT_CHARACTER_BY_CATEGORY[r.category] || null, RESULT_TIER_BY_CATEGORY[r.category]);
    renderLucidezStamp(null, 'ok');

    var avg = g.total > 0 ? (g.totalTimeMs / g.total / 1000).toFixed(1).replace('.', ',') : '0,0';
    renderModeChips([
      { icon: 'racha', label: 'Racha máxima', lead: 'Mejor racha:', value: String(g.bestStreak || 0) },
      { icon: 'tiempo', label: 'Tiempo medio por operación', value: avg + ' s de media' }
    ]);
    renderRecordBadge(isRecord ? seqIco('copa') + 'NUEVO RÉCORD' : null, 'gold');

    var m1 = document.getElementById('session-mode-unlock-box'); if (m1) m1.style.display = 'none';
    var m2 = document.getElementById('session-medals-box'), ml = document.getElementById('session-medals-list');
    if (m2 && ml && newMedals.length) {
      m2.style.display = 'block';
      ml.innerHTML = newMedals.map(function (m) {
        return '<div class="session-medal-item"><div class="session-medal-icon' + (window.SEQAchievements ? ' has-img' : '') + '">' +
          (window.SEQAchievements ? SEQAchievements.iconHTML(m) : '') + '</div><div><div class="session-medal-info">' + m.title +
          '</div><div class="session-medal-desc">' + m.desc + '</div></div></div>';
      }).join('');
    } else if (m2) m2.style.display = 'none';
    appendFragmentRewardToResults();
    if (!recordSoundPlayed && !newModes.length) playSound(r.category !== 'mal' ? 'win' : 'lose');
    if (newMedals.some(function (m) { return m.secret; })) playSound('eye');
    var afterReveal = function () {
      if (newModes.length) {
        showModeUnlockToast(newModes.map(function (m) { return { name: m.name, extra: SEQLucidezUnlock.isUnlock([m]) ? SEQLucidezUnlock.TOAST_EXTRA : '' }; }));
        launchConfetti();
        playSound('win');
      }
      try { SEQRewardToast.announce(newMedals, newModes.length > 0); } catch (e) {}
    };
    try { SEQLucidezUnlock.run(newModes, afterReveal); } catch (e) { afterReveal(); }
  }

  // Estadísticas > Récords personales: fila propia del Fondo (aciertos, no puntos), junto a la de Turbo.
  // Se crea aquí para no crecer index.html.
  function renderStat() {
    var best = store && bestOf();
    var box = document.getElementById('best-mentalclassic-box');
    if (!box) {
      var turbo = document.querySelector('#extra-stats .stat-mentalcalc');
      if (!turbo) return;
      box = document.createElement('div');
      box.id = 'best-mentalclassic-box';
      box.className = 'stat-extra stat-mentalcalc';
      box.innerHTML = '<span class="stat-extra-icon has-img" aria-hidden="true"><img class="mode-img mode-img-loose" src="assets/modes/suelto/calculo-clasico.webp" alt="" draggable="false"></span>' +
        '<div><span class="stat-extra-label">Mejor Cálculo de Fondo</span><span class="stat-extra-value" id="best-mentalclassic"></span><span class="stat-extra-context">aciertos</span></div>';
      turbo.parentNode.insertBefore(box, turbo); // Fondo, el principal, antes que Turbo
    }
    box.style.display = '';
    var v = document.getElementById('best-mentalclassic');
    var n = best ? best.correct : 0;
    if (v) v.textContent = String(n);
  }

  // «Continuar partida» del Fondo: el reloj de la operación vuelve con los segundos que quedaban al salir.
  function restore(saved) {
    var u = SEQMentalClassic.unpack(saved);
    currentGame = u.game;
    tipPending = null;
    try { SEQMentalTips.reset(); } catch (e) {}
    if (!SEQMentalClassic.isResumable(saved)) {
      // Sin vidas: la partida ya estaba perdida y su cierre no llegó a ejecutarse. Se cierra (y se cuenta) ahora.
      currentGame.lives = 0;
      mentalCalcSession = SEQMentalCalc.createSession();   // solo se cierra: no hay más operaciones
      currentMentalOp = null;
      clearCardThemeClasses();
      document.getElementById('main-card-container').classList.add('theme-mentalcalc');
      switchTab('game');
      finish();
      return true;
    }
    // La progresión y la memoria del generador siguen donde estaban (también en partidas guardadas antes: src/utils/mental-resume.js).
    mentalCalcSession = SEQMentalResume.unpack(saved.mentalSession, { total: saved.total, op: saved.currentMentalOp, answered: saved.answered });
    var hasOp = !!u.op;
    currentMentalOp = hasOp ? u.op : null;
    mentalCalcEndTime = Date.now() + u.remainingMs;
    mentalCalcSecondsLeft = Math.ceil(u.remainingMs / 1000);
    if (hasOp) currentMentalOp.startedAt = Date.now() - (SEQMentalClassic.OP_MS - u.remainingMs);

    clearCardThemeClasses();
    document.getElementById('main-card-container').classList.add('theme-mentalcalc');
    document.getElementById('results-card').style.display = 'none'; SEQLevelUp.mark();
    document.getElementById('game-play-area').style.display = 'block';

    switchTab('game');
    renderQuestion(hasOp);
    saveStore();
    runMentalCalcTimer(true);
    updateResumeButton();
    return true;
  }

  window.SEQMentalClassicUI = { bestOf: bestOf, isClassic: isClassic, start: start, finish: finish, livesHtml: livesHtml, pauseForTip: pauseForTip, understood: understood, renderStat: renderStat, restore: restore };
})();
