// «Continuar» tras «← Menú principal»: los relojes se reanudan con el tiempo que quedaba (src/ui/resume-clock.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('el módulo está en sw.js y se carga al final de index.html (después de las funciones que envuelve)', () => {
  assert.ok(read('sw.js').includes("'./src/ui/resume-clock.js'"));
  const html = read('index.html');
  const at = html.indexOf('src/ui/resume-clock.js');
  assert.ok(at > html.indexOf('function exitGameToMenu') && at > html.indexOf('function switchTab'));
  assert.ok(html.indexOf('</script>', html.lastIndexOf('function pauseActiveGameTimers')) < at);
});

// Banco de pruebas mínimo: simula las globales de index.html y comprueba que, tras pausar y volver a la partida,
// cada reloj se rearma con los ms que quedaban al salir (no con los que quedarían descontando el rato en el menú).
function setup() {
  const calls = [];
  let now = 1_000_000;
  const dateNow = () => now;
  const ctx = {
    Date: { now: dateNow }, Number, Math, setInterval: () => 1, clearInterval() {}, console,
    document: { getElementById: () => ({ classList: { contains: () => true } }) },
    currentGame: { mode: 'mental_calc' }, currentMentalOp: { startedAt: now - 2000 },
    timeTrialTimer: null, timeTrialEndTime: 0, timeTrialSecondsLeft: 0,
    mentalCalcTimer: 7, mentalCalcEndTime: now + 12000,
    lucidezPhase3Timer: null, lucidezPhase3EndTime: 0, lucidezFinalTimer: null, lucidezFinalEndTime: 0,
    isMentalClassicGame: () => true,
    runMentalCalcTimer: (c) => calls.push(['mc', c, ctx.mentalCalcEndTime - now]),
    startLucidezPhase3Timer() {}, startLucidezFinalTimer() {}, updateTimeTrialHeader() {}, updateUrgencySound() {}, finishGame() {},
  };
  ctx.window = ctx;
  ctx.pauseActiveGameTimers = () => { ctx.mentalCalcTimer = null; ctx.mentalCalcEndTime = now + 12000; };
  ctx.switchTab = () => {};
  vm.createContext(ctx);
  vm.runInContext(read('src/ui/resume-clock.js'), ctx);
  return { ctx, calls, advance: (ms) => { now += ms; } };
}

test('Cálculo (Turbo/Fondo): tras 5 s en el menú, el reloj vuelve con los 12 s que quedaban al salir', () => {
  const { ctx, calls, advance } = setup();
  ctx.pauseActiveGameTimers();
  advance(5000);
  ctx.switchTab('game');
  assert.deepEqual(calls, [['mc', true, 12000]]);
});

test('si entre medias se empieza otra partida, no se rearma nada', () => {
  const { ctx, calls, advance } = setup();
  ctx.pauseActiveGameTimers();
  ctx.currentGame = { mode: 'mental_calc' };
  advance(1000);
  ctx.switchTab('game');
  assert.deepEqual(calls, []);
});

test('sin pausa previa, volver a la pantalla de juego no hace nada', () => {
  const { ctx, calls } = setup();
  ctx.switchTab('game');
  assert.deepEqual(calls, []);
});

// Lo que quedaba pendiente al salir: avance automático, autocorrección a medio escribir y «Memoriza» de Lucidez.
function pending(game, shown = {}) {
  const calls = [];
  const el = (id) => ({ classList: { contains: () => ctx.onGame }, style: { display: shown[id] ?? 'none' } });
  const ctx = {
    Date, Number, Math, console, setInterval: () => 1, clearInterval() {}, onGame: true,
    setTimeout: (fn) => { fn(); return 1; }, clearTimeout: (t) => calls.push(['clearTimeout', t]),
    document: { getElementById: (id) => (id === 'mental-tip-ok' ? null : el(id)) },
    currentGame: game, mentalCalcAutoCheckTimer: 99, pendingModeFinish: null, mentalCalcTimer: 1,
    timeTrialTimer: null, lucidezPhase3Timer: null, lucidezFinalTimer: null,
    nextQuestion: () => calls.push(['next']), renderLucidezQuestion: (a, b) => calls.push(['lucidez', a, b]),
  };
  ctx.window = ctx;
  ctx.pauseActiveGameTimers = () => {};
  ctx.switchTab = (t) => { ctx.onGame = t === 'game'; };
  vm.createContext(ctx);
  vm.runInContext(read('src/ui/resume-clock.js'), ctx);
  const leaveAndReturn = () => { ctx.pauseActiveGameTimers(); ctx.switchTab('modes'); ctx.nextQuestion(); ctx.switchTab('game'); };
  return { ctx, calls: () => calls.filter((c) => c[0] !== 'clearTimeout'), all: calls, leaveAndReturn };
}

test('salir tras responder: el avance no corre en el menú y se hace una sola vez al volver', () => {
  for (const mode of ['survival', 'sudden_death', 'timetrial', 'mental_calc']) {
    const t = pending({ mode, answered: true });
    t.leaveAndReturn();
    assert.deepEqual(t.calls(), [['next']], mode);
  }
});

test('sin nada pendiente, volver no avanza (botón «Siguiente», sin responder o partida ya perdida)', () => {
  const cases = [[{ mode: 'play', answered: true }, { 'btn-next': 'inline-block' }], [{ mode: 'survival', answered: false }, {}],
    [{ mode: 'sudden_death', answered: true, suddenDeathFailed: true }, {}], [{ mode: 'survival', answered: true }, { 'btn-next': 'inline-block' }]];
  for (const [game, shown] of cases) {
    const t = pending(game, shown);
    t.leaveAndReturn();
    assert.deepEqual(t.calls(), [], game.mode);
  }
});

test('al salir se anula la autocorrección de Cálculo a medio escribir', () => {
  const t = pending({ mode: 'mental_calc', answered: false });
  t.ctx.pauseActiveGameTimers();
  assert.deepEqual(t.all, [['clearTimeout', 99]]);
});

test('Lucidez Fase II: salir durante «Memoriza» repinta la pregunta como reanudada', () => {
  const t = pending({ mode: 'lucidez_mental', currentIdx: 11, answered: false, revealTimeout: null });
  t.leaveAndReturn();
  assert.deepEqual(t.calls(), [['lucidez', false, true]]);
});

test('salir justo al agotarse el tiempo: al volver se resuelve (Fondo cuenta el fallo; Turbo cierra), nunca queda sin reloj', () => {
  for (const classic of [true, false]) {
    const { ctx, calls } = setup();
    let finished = 0;
    ctx.finishGame = () => { finished++; };
    ctx.isMentalClassicGame = () => classic;
    ctx.mentalCalcEndTime = ctx.Date.now() - 5;
    ctx.currentGame = { mode: 'mental_calc', answered: false };
    ctx.pauseActiveGameTimers();
    ctx.mentalCalcTimer = null; ctx.mentalCalcEndTime = 0;
    ctx.switchTab('game');
    if (classic) assert.deepEqual(calls, [['mc', true, 0]]); else assert.equal(finished, 1);
    ctx.switchTab('game');
    assert.equal(calls.length + finished, 1, 'una sola vez');
  }
});
