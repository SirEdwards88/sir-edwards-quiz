// Cálculo Mental (Turbo y Fondo): guardado, reanudación, temporizadores pendientes y validación de la respuesta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('index.html');
const ctx = vm.createContext({});
vm.runInContext(read('src/utils/mental-calc.js') + ';' + read('src/utils/mental-resume.js') + ';this.M=SEQMentalCalc;this.R=SEQMentalResume;', ctx);
const { M, R } = ctx;
const plain = v => JSON.parse(JSON.stringify(v));
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

test('respuesta: solo vale la cadena entera como número (la misma validación al autocomprobar y al puntuar)', () => {
  assert.equal(R.parseAnswer(' 25 '), 25);
  assert.equal(R.parseAnswer('007'), 7);
  assert.equal(R.parseAnswer('2,5'), 2.5);
  for (const bad of ['', '  ', '-', '25abc', '12.', '1.2.3', '12-', '1 2', null, undefined]) assert.ok(Number.isNaN(R.parseAnswer(bad)), String(bad));
  assert.ok(!/parseFloat\(raw\)/.test(html) && !/digitsExpected/.test(html), 'sin la validación laxa ni el nº de cifras de la solución');
  assert.equal(html.split('SEQMentalResume.parseAnswer(').length - 1, 2);
});

test('la sesión del generador viaja entera y, restaurada, produce las mismas operaciones', () => {
  const a = M.createSession(mulberry(5));
  for (let i = 0; i < 37; i++) { const o = M.nextOperation(a, { streak: i % 12 }); M.recordResult(a, o, i % 5 !== 0, 3000 + i * 10); }
  const saved = plain(R.pack(a));
  assert.ok(!('rng' in saved));
  assert.ok(JSON.stringify(saved).length < 3000, 'compacta');
  const b = R.unpack(saved, { total: 37 });
  for (const k of ['n', 'bag', 'types', 'carry', 'lastD', 'perf']) assert.deepEqual(plain(b[k]), plain(a[k]), k);
  assert.deepEqual(plain(b.recent), plain(a.recent.slice(-24)));
  a.rng = mulberry(99); b.rng = mulberry(99);
  for (let i = 0; i < 40; i++) assert.equal(M.nextOperation(b, { streak: i }).text, M.nextOperation(a, { streak: i }).text);
});

test('partidas guardadas antes (sin sesión): no se vuelve al calentamiento; datos rotos no rompen nada', () => {
  const op = { text: '48 × 25', a: 48, b: 25, sign: '×', family: 'x25', difficulty: 31, answer: 1200 };
  const s = R.unpack(undefined, { total: 20, op, answered: false });
  assert.equal(s.n, 21);
  assert.deepEqual(plain(s.types), ['×']);
  assert.equal(s.recent[0].text, '48 × 25');
  assert.equal(R.unpack(undefined, { total: 20, op, answered: true }).n, 20, 'contestada: ya cuenta en total');
  assert.equal(R.unpack(null, {}).n, 0);
  const broken = R.unpack({ n: 'x', bag: 'no', types: [1, '+'], recent: [null, { text: '2 + 2' }], perf: [{}, { ok: 1, ms: 5, d: 9 }] }, { total: 8 });
  assert.equal(broken.n, 8);
  assert.deepEqual(plain(broken.types), ['+']);
  assert.equal(broken.recent.length, 1);
  assert.equal(broken.perf.length, 1);
  assert.ok(M.nextOperation(broken, { streak: 3 }).text);
});

test('las secuencias de los Retos no cambian: el generador (copiado en el Worker) no se ha tocado', () => {
  const seq = M.buildSequence(20, mulberry(1234), 64);
  assert.equal(seq.length, 20);
  assert.ok(!/SEQMentalResume/.test(read('src/utils/mental-calc.js')));
});

// ---- index.html: las funciones reales del juego, en un entorno mínimo --------------------------
function slice(from, to) { const i = html.indexOf(from), j = html.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return html.slice(i, j); }

function game(variant) {
  const timers = []; let now = 1_000_000, seq = 0;
  const els = {};
  const el = id => els[id] || (els[id] = { id, value: '', style: {}, handlers: {}, textContent: '', innerHTML: '', className: '', classList: { contains: () => true, remove() {}, add() {} }, setAttribute() {}, focus() {}, addEventListener(t, f) { this.handlers[t] = f; } });
  const env = {
    Date: { now: () => now }, Math, Number, String, JSON, Infinity, console,
    document: { getElementById: el },
    setTimeout: (f, ms) => { timers.push({ f, at: now + (ms || 0), id: ++seq, ms }); return seq; },
    clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval: () => 1, clearInterval() {},
    store: {}, answered: [], nexts: 0, finished: 0,
    SEQFeedbackScroll: { reveal() {} }, SEQMentalClassic: { lifeGain: () => 0, FAIL_AUTO_MS: 1200, TICK_FROM_S: 5, OP_MS: 20000 }, SEQMentalClassicUI: {},
    playCorrectSound() {}, playSound() {}, playMentalCalcChangeFX() {}, updateUrgencySound() {}, updateMentalCalcHeader() {}, seqIco: () => '',
    saveStore() { env.store.saved = { end: env.mentalCalcEndTime, answered: env.currentGame.answered }; },
    scheduleModeFinish(f) { env.pending = f; }, finishGame() { env.finished++; }, nextQuestion() { env.nexts++; }, tapTooSoon: () => false
  };
  const c = vm.createContext(env);
  vm.runInContext(read('src/utils/mental-calc.js') + ';' + read('src/utils/mental-resume.js'), c);
  vm.runInContext([
    'var MENTALCALC_BONUS_MS = 4000, MENTALCALC_MAX_MS = 90000, mentalCalcTimer = 1, mentalCalcEndTime = 0, mentalCalcSecondsLeft = 0, mentalCalcSession = null, mentalCalcAutoCheckTimer = null, lastGameActionTs = 0, currentMentalOp = null, currentGame = null;',
    "function isMentalClassicGame() { return currentGame.variant === 'classic'; }",
    slice('function checkMentalCalcAnswer(', '\nfunction startMode('),
    slice("document.getElementById('ans-input').addEventListener('input'", '\nloadStore();')
  ].join('\n'), c);
  env.currentGame = { mode: 'mental_calc', variant, answered: false, score: 0, correct: 0, total: 0, streak: 0, bestStreak: 0, totalTimeMs: 0, lives: 1 };
  env.currentMentalOp = { answer: 125, difficulty: 20, startedAt: now };
  env.mentalCalcEndTime = now + 30000;
  const type = v => { el('ans-input').value = v; el('ans-input').handlers.input.call(el('ans-input')); };
  const run = ms => { const until = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > until) break; timers.shift(); now = t.at; t.f(); } now = until; };
  return { env, type, run, el, now: () => now };
}

test('autocomprobación: correcta a los 250 ms; incorrecta o a medias a los 1200 ms; corregir o borrar la anula', () => {
  let t = game(); t.type('125'); t.run(249); assert.equal(t.env.currentGame.total, 0); t.run(1); assert.equal(t.env.currentGame.correct, 1);
  t = game(); t.type('12'); t.run(1100); t.type('125'); t.run(250); assert.equal(t.env.currentGame.correct, 1); assert.equal(t.env.currentGame.total, 1);
  t = game(); t.type('126'); t.run(1199); assert.equal(t.env.currentGame.total, 0); t.type(''); t.run(5000); assert.equal(t.env.currentGame.total, 0);
  t = game(); t.type('12-'); t.run(5000); assert.equal(t.env.currentGame.total, 0, 'texto no válido: se espera a que se corrija');
  t = game(); t.type('9'); t.run(1200); assert.equal(t.env.currentGame.total, 1); assert.equal(t.env.currentGame.correct, 0);
});

test('autocomprobación: no la anula el antirrebote y una respuesta correcta al filo del reloj cuenta', () => {
  let t = game(); t.env.lastGameActionTs = t.now(); t.type('125'); t.run(250); assert.equal(t.env.currentGame.correct, 1);
  t = game(); t.env.mentalCalcEndTime = t.now() + 120; t.type('125'); t.run(120); assert.equal(t.env.currentGame.correct, 1);
});

test('Intro con el campo vacío o con texto no válido no cuenta como fallo; el tiempo agotado sí', () => {
  const t = game();
  for (const v of ['', '-', '25abc']) { t.el('ans-input').value = v; vm.runInContext('checkMentalCalcAnswer()', t.env); }
  assert.equal(t.env.currentGame.total, 0);
  const f = game('classic'); vm.runInContext('checkMentalCalcAnswer(true)', f.env);
  assert.equal(f.env.currentGame.total, 1); assert.equal(f.env.currentGame.lives, 0);
});

test('temporizadores viejos: ni la comprobación ni el avance pendientes afectan a otra partida, otra operación o al menú', () => {
  let t = game(); t.type('125'); t.env.currentGame = { ...t.env.currentGame, total: 0 }; t.run(2000); assert.equal(t.env.currentGame.total, 0);
  t = game(); t.type('125'); t.env.currentMentalOp = { answer: 125, difficulty: 20, startedAt: t.now() }; t.run(2000); assert.equal(t.env.currentGame.total, 0);
  t = game(); t.type('125'); t.el('view-game').classList.contains = () => false; t.run(2000); assert.equal(t.env.currentGame.total, 0);
  t = game(); t.type('125'); t.run(250); t.env.currentGame = { mode: 'mental_calc', answered: true }; t.run(2000); assert.equal(t.env.nexts, 0);
  t = game(); t.type('125'); t.run(2000); assert.equal(t.env.nexts, 1);
});

test('Turbo: el fallo que agota el reloj queda guardado como partida terminada (cerrar la app en esa espera no la repite)', () => {
  const t = game(); t.env.mentalCalcEndTime = t.now() + 2000; t.type('9'); t.run(1200);
  assert.equal(t.env.store.saved.answered, true);
  assert.ok(t.env.store.saved.end > 0 && t.env.store.saved.end <= t.now(), 'reloj agotado → savedGameNeedsSettling');
  assert.equal(t.env.mentalCalcEndTime, 0);
  assert.equal(typeof t.env.pending, 'function');
  vm.runInContext('checkMentalCalcAnswer()', t.env); assert.equal(t.env.currentGame.total, 1);
});

test('reanudar Turbo: una operación ya contestada no se repite y la sesión del generador se conserva', () => {
  const r = slice("  if (saved.mode === 'mental_calc') {\n    currentGame = {", '\n  currentGame = {\n    mode: saved.mode');
  assert.match(r, /const answered = !!saved\.answered;\n\s*currentMentalOp = hasValidOp && !answered \? savedOp : null;/);
  assert.match(r, /SEQMentalResume\.unpack\(saved\.mentalSession,/);
  assert.match(r, /renderQuestion\(!!currentMentalOp\);\n\s*saveStore\(\);/);
  assert.match(html, /mentalSession: SEQMentalResume\.pack\(mentalCalcSession\)/);
  assert.match(html, /store\.savedGame\.mentalSession = SEQMentalResume\.pack\(mentalCalcSession\)/);
  assert.match(read('src/ui/mental-classic-ui.js'), /mentalCalcSession = SEQMentalResume\.unpack\(saved\.mentalSession,/);
  assert.match(html, /if \(!classic && !mentalCalcEndTime\) return;[^\n]*\n\s*mentalCalcTimer = setInterval/);
  assert.match(html, /src\/utils\/mental-resume\.js\?v=\d+/);
  assert.ok(read('sw.js').includes("'./src/utils/mental-resume.js'"));
});
