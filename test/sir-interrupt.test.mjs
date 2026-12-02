// 2.5 Preguntas de Sir Edwards: datos, motor (adaptación, bloques, pendientes), bolsa, sincronización y corrección.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(read('src/utils/matching.js') + ';' + read('src/utils/answer-alias.js') + ';this.MATCH=isMatchWithAlias;', ctx);
vm.runInContext(read('src/data/sir-questions.js') + ';this.Q=SIR_QUESTIONS;', ctx);
vm.runInContext(read('src/utils/sir-interrupt.js') + ';this.C=SEQSirInterruptCore;', ctx);
const Q = Array.from(ctx.Q), C = ctx.C;

function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const game = (mode = 'play', total = 20) => ({ mode, total });

test('datos: ids únicos, opciones y reacciones completas, textos cortos', () => {
  assert.ok(Q.length >= 20);
  assert.equal(new Set(Q.map((q) => q.id)).size, Q.length);
  for (const q of Q) {
    assert.ok(['trap', 'opinion'].includes(q.kind), q.id);
    assert.ok(q.q.length <= 90, q.id + ' enunciado largo');
    if (q.kind === 'trap') {
      assert.ok(q.a && q.a.length <= 40 && Array.isArray(q.alias) && q.alias.length >= 1 && Array.isArray(q.rj) && q.rj.length >= 2, q.id + ' trampa escrita');
      assert.ok(!q.options, q.id + ' las trampas no llevan opciones a la vista');
      assert.ok(q.right && q.wrong && q.right.length <= 90 && q.wrong.length <= 90, q.id + ' reacciones');
    } else {
      assert.ok(q.options.length >= 2 && q.options.length <= 4, q.id);
      assert.equal(new Set(q.options).size, q.options.length, q.id + ' opciones repetidas');
      for (const o of q.options) assert.ok(o.length <= 40, q.id + ' opción larga: ' + o);
      assert.equal(q.reactions.length, q.options.length, q.id);
      for (const r of q.reactions) assert.ok(r && r.length <= 90, q.id);
    }
  }
  assert.ok(Q.filter((q) => q.kind === 'trap').length >= 12, 'suficientes con respuesta correcta para el logro de 20');
});

test('datos: tuteo, sin «usted» ni emojis ni «Otra ronda»', () => {
  const all = JSON.stringify(Q);
  assert.ok(!/\busted\b|\bse lo\b/i.test(all));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all));
});

// Una partida de un jugador simulado contra el motor puro.
function jugar(p, rng, { ve = true, termina = true, mode = 'play', total = 20 } = {}) {
  const played = C.games(p);
  p.sirGames = played;
  const r = C.startGame(p.sirq, game(mode, total), played, rng);
  if (r.state.b) p.sirq = r.state;
  const due = r.at !== null;
  const shown = due && ve && C.isDue(p.sirq, played, p.sirq.b);
  if (shown) p.sirq = C.markShown(p.sirq);
  if (termina) { if (mode === 'play') p.standardGamesCount = (p.standardGamesCount || 0) + 1; p.sirGames = C.afterGame(p); }
  return { due, shown, at: r.at, n: played + 1, block: p.sirq ? p.sirq.b : 0 };
}

test('adaptación: las 5 primeras partidas finalizadas no llevan pregunta; la 6.ª, 7.ª y 8.ª son el primer bloque', () => {
  const pos = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const rng = mulberry(seed), p = {};
    const hits = [];
    for (let g = 1; g <= 32; g++) { const r = jugar(p, rng); if (r.shown) { hits.push(g); assert.ok(r.at >= 3 && r.at <= 14, 'hueco ' + r.at); } }
    assert.ok(hits.every((g) => g > 5), 'seed ' + seed + ': ' + hits);
    assert.equal(hits.length, 9, 'una por bloque (6-8, 9-11 … 30-32)');
    for (let b = 0; b < 9; b++) assert.equal(hits.filter((g) => Math.floor((g - 6) / 3) === b).length, 1, 'seed ' + seed + ' bloque ' + b);
    pos.add(hits[0]);
  }
  assert.deepEqual([...pos].sort(), [6, 7, 8], 'la partida del bloque se sortea');
});

test('adaptación: los abandonos no cuentan y las derrotas sí (una derrota llega a finishGame como cualquier final)', () => {
  const rng = () => 0, p = {};
  for (let i = 0; i < 20; i++) assert.equal(jugar(p, rng, { termina: false }).due, false, 'abandonando nunca se completa la adaptación');
  assert.equal(p.sirGames, 0);
  for (let g = 1; g <= 5; g++) assert.equal(jugar(p, rng, { mode: g % 2 ? 'survival' : 'sudden_death' }).due, false);
  assert.equal(p.sirGames, 5);
  assert.equal(jugar(p, rng).due, true);
});

test('pendiente: si no se ve, pasa a la partida siguiente sin volver a sortear, y nunca se acumulan dos', () => {
  const p = { sirGames: 5 };
  const rng = () => 0.5;                                   // sortea la 2.ª partida del bloque
  assert.equal(jugar(p, rng).due, false, '6.ª: no es la sorteada');
  assert.equal(p.sirq.h, 1);
  const hit = p.sirq.h;
  assert.equal(jugar(p, rng, { ve: false, termina: false }).due, true, '7.ª abandonada sin verla');
  assert.equal(jugar(p, () => 0.99, { ve: false }).due, true, '7.ª terminada sin verla (derrota antes de llegar)');
  for (let i = 0; i < 9; i++) assert.equal(jugar(p, () => 0.99, { ve: false }).due, true, 'sigue pendiente varias partidas seguidas');
  assert.deepEqual([p.sirq.b, p.sirq.h, p.sirq.d], [1, hit, false], 'mismo bloque y mismo sorteo: no se reinicia');
  const r = jugar(p, rng);
  assert.equal(r.shown, true);
  assert.equal(p.sirq.b, 1, 'el bloque no cambia a mitad de la partida en que se ve');
  const next = jugar(p, () => 0.99);
  assert.deepEqual([next.block, next.due], [2, false], 'vista tarde: bloque nuevo en la partida siguiente, sin otra pegada');
  let vistas = 0;
  for (let i = 0; i < 2; i++) vistas += jugar(p, () => 0.99).shown ? 1 : 0;
  assert.equal(vistas, 1, 'el bloque 2 tiene una sola, no las atrasadas');
});

test('cierre de bloque: exige 3 partidas cumplidas Y la intervención vista', () => {
  const p = { sirGames: 5 };
  assert.equal(jugar(p, () => 0).shown, true, 'sorteada la 1.ª');
  assert.equal(jugar(p, () => 0).due, false);
  assert.equal(p.sirq.b, 1);
  assert.equal(jugar(p, () => 0, { termina: false }).due, false, '3.ª abandonada: el bloque sigue abierto');
  assert.equal(p.sirq.b, 1);
  assert.equal(jugar(p, () => 0).block, 1);
  assert.equal(jugar(p, () => 0).block, 2, 'con las 3 cumplidas nace el siguiente al empezar otra');
  // Vista en la 3.ª pero la partida se abandona: no reaparece al repetirla
  const q = { sirGames: 7, sirq: { ...C.newState(), b: 1, s: 5, h: 2 } };
  assert.equal(jugar(q, () => 0, { termina: false }).shown, true);
  assert.deepEqual([jugar(q, () => 0).due, q.sirq.b], [false, 1]);
});

test('plan: modos no elegibles, Duelos y partidas cortas no la llevan ni gastan el bloque', () => {
  const rng = mulberry(5), st = C.newState();
  for (const m of ['timetrial', 'mental_calc', 'lucidez_mental', 'review']) { const r = C.startGame(st, game(m), 20, rng); assert.equal(r.at, null); assert.deepEqual(r.state, st); }
  const d = C.startGame(st, { mode: 'play', total: 20, isDuel: true }, 20, rng); assert.equal(d.at, null); assert.deepEqual(d.state, st);
  for (const m of ['play', 'survival', 'sudden_death']) assert.ok(C.eligible(m, false), m);
  assert.ok(!C.eligible('review', false), 'Repaso no lleva pregunta de Sir Edwards');
  const p = { sirGames: 5 };
  assert.equal(jugar(p, () => 0, { total: 4 }).due, false, 'una partida corta no puede alojarla');
  assert.equal(jugar(p, () => 0).shown, true, 'la deuda pasa a la siguiente');
});

test('plan: sale entre la 4.ª pregunta y la penúltima; en partidas largas, pronto; al reanudar, nunca hacia atrás', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const total = [6, 8, 25, 40][seed % 4];
    const r = C.startGame(C.newState(), game('survival', total), 5, mulberry(seed));
    if (r.at !== null) assert.ok(r.at >= 3 && r.at <= total - 2 && r.at <= 14, total + ':' + r.at);
    const res = C.startGame(r.state, { mode: 'survival', total, from: 7 }, 9, mulberry(seed + 1));
    if (res.at !== null) assert.ok(res.at >= 7 && res.at <= total - 2 && res.at <= 14, 'reanudada ' + res.at);
  }
  assert.equal(C.startGame(C.newState(), { mode: 'play', total: 20, from: 15 }, 9, () => 0).at, null, 'pasada la ventana queda para otra partida');
});

test('jugadores actuales: sus datos demuestran las partidas ya jugadas, sin inventar', () => {
  assert.equal(C.games({}), 0);
  assert.equal(C.games({ standardGamesCount: 3 }), 3);
  assert.equal(C.games({ standardGamesCount: 5, survivalHumanoWins: 2, suddenWins: 1 }), 8);
  assert.equal(C.games({ suddenBestSurvived: 9 }), 1);
  assert.equal(C.games({ sirAnswered: 1 }), 5, 'quien ya conoce las preguntas no repite la adaptación');
  assert.equal(C.games({ gamesPlayed: 90, xp: 9000 }), 0, 'las partidas de otros modos no cuentan');
  assert.equal(C.games({ gameHistory: [{ mode: 'Supervivencia' }, { mode: 'Contrarreloj' }, { mode: 'Muerte Súbita' }] }), 2);
  assert.equal(C.games({ sirGames: 40, standardGamesCount: 12 }), 40);
  assert.equal(C.afterGame({ sirGames: 0, standardGamesCount: 30 }), 30);
  assert.equal(C.afterGame({ sirGames: 30, standardGamesCount: 30 }), 31);
});

test('estado antiguo del dispositivo: se conserva bolsa, última y la intervención en curso', () => {
  const s = C.fromLegacy({ n: 2, hit: 1, done: false, bag: ['sq01', 'sq14'], last: 'sq14' }, 20);
  assert.deepEqual([s.b, s.s, s.h, s.d, s.last, Array.from(s.bag)], [1, 18, 1, false, 'sq14', ['sq01', 'sq14']]);
  assert.equal(C.isDue(s, 20, 1), true, 'estaba pendiente y lo sigue estando');
  const closed = C.fromLegacy({ n: 0, hit: -1, done: false, bag: ['sq02'], last: 'sq02' }, 20);
  assert.equal(closed.b, 0);
  assert.equal(C.fromLegacy({ n: 1, hit: 0, done: true, bag: [], last: null }, 2), null, 'en adaptación no se arrastra bloque');
  assert.equal(C.fromLegacy(null, 20), null);
  assert.equal(C.fromLegacy({ nada: 1 }, 20), null);
});

test('bolsa: no repite hasta agotar todas y recomienza sin repetir la última', () => {
  const rng = mulberry(9); let st = C.newState(); const seen = [];
  for (let i = 0; i < Q.length; i++) { const r = C.pick(st, Q, rng); st = r.state; seen.push(r.question.id); }
  assert.equal(new Set(seen).size, Q.length);
  const last = seen[seen.length - 1];
  const next = C.pick(st, Q, rng); assert.notEqual(next.question.id, last);
  // ids retirados del banco desaparecen de la bolsa sin romper nada
  const small = Q.slice(0, 3); const r = C.pick({ n: 0, hit: -1, done: false, bag: ['sq01', 'zzz'], last: 'sq01' }, small, rng);
  assert.ok(['sq02', 'sq03'].includes(r.question.id));
});

test('opciones: las de opinión se muestran en el orden escrito; las trampas no llevan opciones (se escriben)', () => {
  const trap = Q.find((q) => q.kind === 'trap'), op = Q.find((q) => q.kind === 'opinion');
  assert.deepEqual(Array.from(C.order(trap, mulberry(1))), []);
  assert.deepEqual(Array.from(C.order(op, mulberry(1))), Array.from(op.options, (_, i) => i));
});

test('corrección: opinión no tiene mala; índice raro no rompe; las trampas ya no se corrigen por índice', () => {
  const op = Q.find((q) => q.id === 'sq14'), trap = Q.find((q) => q.id === 'sq29');
  assert.deepEqual({ ...C.grade(op, 2) }, { correct: null, reaction: op.reactions[2] });
  assert.equal(C.grade(op, 9), null);
  assert.equal(C.grade(trap, 0), null);
  assert.equal(C.grade(null, 0), null);
});

// Respuestas escritas: lo que un jugador teclearía de verdad (corrector de Lucidez Mental).
const OK = {
  sq01: ['Doce', 'doce', '12', 'Todos', 'todos los meses'],
  sq02: ['En ninguna parte', 'en ningun sitio', 'No se entierran', 'Nadie', 'a los vivos no se les entierra'],
  sq03: ['Ninguno', 'ninguna', 'cero', '0', 'ningún animal'],
  sq07: ['Los gallos no ponen huevos', 'no ponen huevos', 'un gallo no pone huevos', 'los gallos no ponen'],
  sq10: ['Diez', '10', 'diez letras'],
  sq21: ['Uno', 'uno', '1', 'solo uno', 'Un huevo'],
  sq22: ['Juan', 'juan', 'Se llama Juan'],
  sq23: ['No echa humo', 'no echa', 'a ninguna parte', 'es electrico', 'no tiene humo'],
  sq24: ['Como tú', 'como tu', 'como yo', 'yo', 'soy yo'],
  sq25: ['Mal', 'mal', '«mal»', 'la palabra mal'],
  sq26: ['Ocho', '8', 'ocho dias', 'en 8 días'],
  sq29: ['La letra «d»', 'la d', 'D', 'una d', 'la letra d'],
  sq30: ['Una hora', 'una hora', '1 hora', '60 minutos', '60 min', 'sesenta minutos', '1 h'],
  sq32: ['Un agujero', 'agujero', 'el agujero', 'hoyo', 'un hoyo', 'el hoyo'],
  sq33: ['Jueves', 'jueves', 'el jueves']
};
const KO = {
  sq01: ['Febrero', 'solo febrero', 'ninguno', 'cuatro', '28', 'siete'],
  sq02: ['en españa', 'En Francia', 'la frontera', 'en el mar'],
  sq03: ['dos', 'Uno', 'siete', 'Moisés', 'Noé', 'fue Noe', 'Dos de cada'],
  sq07: ['a la izquierda', 'derecha', 'rueda hasta el suelo', 'cae al suelo'],
  sq10: ['27', 'veintisiete', '8', '12', 'doce'],
  sq21: ['dos', 'tres', 'los que quieras', 'ninguno'],
  sq22: ['Santiago', 'mateo', 'no se sabe', 'Pablo'],
  sq23: ['al norte', 'al sur', 'norte', 'este', 'al este'],
  sq24: ['Pedro', 'Sir Edwards', 'se ignora', 'no se sabe'],
  sq25: ['equivocacion', 'ortografia', 'ninguna', 'bien'],
  sq26: ['siete', 'diez', '10', 'cinco', '7'],
  sq29: ['El Retiro', 'la puerta del sol', 'un oso y un madroño', 'la a', 'la m'],
  sq30: ['media hora', 'hora y media', 'dos horas', '30 minutos', '90 minutos', 'tres horas', 'una'],
  sq32: ['una deuda', 'una bola de nieve', 'un montón', 'un pozo grande', 'una montaña'],
  sq33: ['lunes', 'martes', 'miércoles', 'viernes', 'sábado', 'domingo']
};
test('corrección escrita: cada trampa acepta sus formas y rechaza los cebos', () => {
  const traps = Q.filter((q) => q.kind === 'trap');
  assert.equal(traps.length, Object.keys(OK).length);
  for (const q of traps) {
    for (const t of OK[q.id]) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, true, q.id + ' debería valer: ' + t);
    for (const t of KO[q.id]) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, false, q.id + ' NO debería valer: ' + t);
    for (const t of q.rj) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, false, q.id + ' cebo aceptado: ' + t);
    for (const t of q.alias) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, true, q.id + ' alias roto: ' + t);
  }
});

test('corrección escrita: reacción, vacío, tipo equivocado y nombre del jugador', () => {
  const q = Q.find((x) => x.id === 'sq24'), q2 = Q.find((x) => x.id === 'sq01');
  assert.deepEqual({ ...C.gradeText(q2, 'doce', ctx.MATCH) }, { correct: true, reaction: q2.right });
  assert.deepEqual({ ...C.gradeText(q2, 'febrero', ctx.MATCH) }, { correct: false, reaction: q2.wrong });
  assert.equal(C.gradeText(q2, '   ', ctx.MATCH), null);
  assert.equal(C.gradeText(Q.find((x) => x.kind === 'opinion'), 'hola', ctx.MATCH), null);
  assert.equal(C.gradeText(q2, 'doce', null), null);
  assert.equal(C.gradeText(q, 'Eduardo', ctx.MATCH, ['Eduardo']).correct, true);
  assert.equal(C.gradeText(q2, 'Eduardo', ctx.MATCH, ['Eduardo']).correct, false, 'el nombre solo vale en la del conductor');
});

// ---- Solapes: la interrupción cede ante eventos, hitos, avisos y modales; y los demás ceden ante ella ----
function makeUI(over = {}) {
  const stub = () => ({ addEventListener() {}, removeEventListener() {}, style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, textContent: '', innerHTML: '', hidden: true, setAttribute() {}, getAttribute() { return '0'; }, focus() {}, contains() { return false; }, querySelector() { return stub(); }, querySelectorAll() { return []; } });
  const st = { busySel: false, modals: [], results: null, el: null };
  const doc = {
    body: { appendChild() {}, contains() { return true; } },
    activeElement: null,
    createElement() { const e = stub(); e.style = { display: 'none' }; st.el = e; return e; },
    querySelector(sel) { return st.busySel && sel.includes('.sir-hito') ? {} : null; },
    querySelectorAll() { return st.modals; },
    getElementById(id) { return id === 'results-card' ? st.results : id === 'view-game' ? { style: {} } : null; },
    addEventListener() {}, removeEventListener() {}
  };
  const c = { console, document: doc, getComputedStyle: (e) => ({ display: (e && e.style && e.style.display) || 'block' }), setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, localStorage: { getItem() { return null; }, setItem() {} }, store: {}, saveStore() {}, Math, JSON, Array, Number, Object, ...over };
  vm.createContext(c);
  vm.runInContext(read('src/data/sir-questions.js') + ';' + read('src/utils/sir-interrupt.js') + ';' + read('src/ui/sir-interrupt.js') + ';this.U=SEQSirInterrupt;this.SIRQ=SIR_QUESTIONS;', c);
  return { U: c.U, st, c };
}

// Azar fijado a 0: sorteada la 1.ª partida del bloque, ante la 4.ª pregunta (índice 3) y primera pregunta del catálogo.
const rng0 = () => ({ Math: { random: () => 0, floor: Math.floor, min: Math.min, max: Math.max, imul: Math.imul }, store: { sirGames: 5 }, Date });
const partida = (total = 20, mode = 'play') => ({ mode, isDuel: false, totalQuestionsToPlay: total, queue: new Array(total).fill(0), currentIdx: 0 });

test('solapes: aplazamiento exacto (hito en la pregunta, aviso visible, sin siguiente)', () => {
  const { U, st, c } = makeUI(rng0());
  const g = partida();
  U.plan(g);
  g.currentIdx = 3; st.busySel = true;
  assert.equal(U.maybe(g, () => {}), false, 'aviso a la vista: cede');
  g.currentIdx = 3; st.busySel = false;
  assert.equal(U.maybe(g, () => {}), false, 'ya no es su pregunta: se aplazó a la 4');
  assert.equal(c.store.sirq.d, false, 'planificar o aplazar no consume la intervención');
  g.currentIdx = 4;
  assert.equal(U.maybe(g, () => {}), true, 'en la 4, libre: sale');
  assert.equal(U.isOpen(), true);
  assert.equal(c.store.sirq.d, true);
  assert.equal(c.store.sirq.bag.length, 1);
  assert.equal(c.store.sirq.last, c.store.sirq.bag[0]);
});

test('solapes: una pregunta con hito de Sir Edwards no lleva interrupción delante', () => {
  const { U } = makeUI({ ...rng0(), SEQHitos: { hitoFor: (m, i) => (i === 3 ? { n: 3 } : null) } });
  const g = partida();
  U.plan(g);
  g.currentIdx = 3;
  assert.equal(U.maybe(g, () => {}), false);
  g.currentIdx = 4;
  assert.equal(U.maybe(g, () => {}), true);
});

test('solapes: si no queda pregunta siguiente, queda pendiente para la partida siguiente', () => {
  const { U, st, c } = makeUI(rng0());
  const g = partida(6);
  U.plan(g); g.currentIdx = 3; st.busySel = true;
  assert.equal(U.maybe(g, () => {}), false);
  g.currentIdx = 4; assert.equal(U.maybe(g, () => {}), false);
  g.currentIdx = 5; assert.equal(U.maybe(g, () => {}), false);
  st.busySel = false;
  U.finished(g);
  assert.equal(c.store.sirq.d, false);
  assert.equal(c.store.sirq.bag.length, 0, 'ninguna pregunta gastada');
  const g2 = partida();
  U.plan(g2); g2.currentIdx = 3;
  assert.equal(U.maybe(g2, () => {}), true);
});

test('partidas: finalizar cuenta una vez; abandonar, no; y la reanudada puede alojar la pendiente', () => {
  const { U, st, c } = makeUI(rng0());
  const abandonada = partida();
  U.plan(abandonada);
  assert.equal(c.store.sirGames, 5);
  const reanudada = partida(); reanudada.currentIdx = 8;
  assert.equal(U.maybe(reanudada, () => {}), false, 'sin planificar, la partida reanudada no la lleva');
  U.plan(reanudada, 9);
  reanudada.currentIdx = 9;
  assert.equal(U.maybe(reanudada, () => {}), true, 'planificada desde la pregunta siguiente');
  st.el.style.display = 'none';
  U.finished(reanudada); U.finished(reanudada);
  assert.equal(c.store.sirGames, 6, 'cerrar dos veces no cuenta dos');
  U.finished({ mode: 'timetrial' }); U.finished({ mode: 'play', isDuel: true }); U.finished({ mode: 'review' });
  assert.equal(c.store.sirGames, 6);
});

test('sin duplicados: si otro dispositivo ya la cumplió entre planificar y llegar, no se repite', () => {
  const { U, c } = makeUI(rng0());
  const g = partida();
  U.plan(g);
  c.store.sirq = { ...c.store.sirq, d: true };
  g.currentIdx = 3;
  assert.equal(U.maybe(g, () => {}), false);
});

test('migración del estado antiguo: solo si es de esta cuenta, una vez, sin borrar el original', () => {
  const old = JSON.stringify({ n: 1, hit: 0, done: false, bag: ['sq01'], last: 'sq01' });
  const run = (owner) => {
    const ls = { siredwards_quiz_v2_5_sirq: old };
    const x = makeUI({ localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } }, store: { standardGamesCount: 12, sirAnswered: 1 }, window: { SEQOnline: { enabled: true, localStateOwner: () => owner } } });
    return { ...x, ls };
  };
  const own = run('own');
  assert.equal(own.U.migrate(), true);
  assert.deepEqual([own.c.store.sirq.b, own.c.store.sirq.s, own.c.store.sirq.h], [1, 11, 0]);
  assert.equal(own.ls.siredwards_quiz_v2_5_sirq, old, 'el dato antiguo se conserva');
  own.c.store.sirq = { ...own.c.store.sirq, d: true };
  assert.equal(own.U.migrate(), false, 'no se repite');
  assert.equal(own.c.store.sirq.d, true);
  const mixed = run('mixed');
  assert.equal(mixed.U.migrate(), false);
  assert.equal(mixed.c.store.sirq, undefined, 'otra cuenta no hereda nada');
  assert.equal(mixed.ls.siredwards_quiz_v2_5_sirq_migrated, '1');
  const unknown = run('unknown');
  assert.equal(unknown.U.migrate(), false);
  assert.equal(unknown.ls.siredwards_quiz_v2_5_sirq_migrated, undefined, 'sin saber de quién es, se decide más tarde');
});

test('solapes: cede ante evento visible, evento pendiente, modal abierto y «última pregunta»', () => {
  const g = { mode: 'play', isDuel: false, totalQuestionsToPlay: 20, queue: new Array(20).fill(0), currentIdx: 7 };
  assert.equal(makeUI({ SEQSirEventsUI: { isVisible: () => true } }).U.busy(g), true, 'evento visible');
  assert.equal(makeUI({ sirEventsPending: () => true }).U.busy(g), true, 'evento en su espera de 450 ms');
  assert.equal(makeUI({ SEQRewardToast: { busy: () => true } }).U.busy(g), true, 'aviso de logro');
  assert.equal(makeUI({ SEQEncargosUI: { busy: () => true } }).U.busy(g), true, 'aviso de Encargo');
  assert.equal(makeUI({ SEQLucidezUnlock: { active: () => true } }).U.busy(g), true, 'solemne de Lucidez');
  const m = makeUI(); m.st.modals = [{ style: {} }];
  assert.equal(m.U.busy(g), true, 'modal abierto');
  const r = makeUI(); r.st.results = { style: { display: 'block' } };
  assert.equal(r.U.busy(g), true, 'tarjeta de resultados');
  assert.equal(makeUI().U.busy({ ...g, mode: 'survival', currentIdx: 19 }), true, 'última pregunta de Supervivencia');
  assert.equal(makeUI().U.busy({ ...g, mode: 'sudden_death', currentIdx: 19 }), true, 'última pregunta de Muerte Súbita');
  assert.equal(makeUI().U.busy(g), false, 'nada: libre');
});

test('solapes: con la tarjeta abierta, eventos, Encargos, bandeja y nextQuestion esperan (cableado)', () => {
  assert.match(read('src/state/sir-events.js'), /SEQSirInterrupt\.isOpen\(\)\) return true/);
  assert.match(read('src/state/sir-events.js'), /sirEventsPendingN\+\+/);
  assert.match(read('src/ui/encargos-ui.js'), /SEQSirInterrupt\.isOpen\(\)\) return true/);
  assert.match(read('src/online/inbox.js'), /SEQSirInterrupt\.isOpen\(\)/);
  assert.match(read('index.html'), /function nextQuestion\(\) \{\n  if \(SEQSirInterrupt\.isOpen\(\)\) return;/);
});

// ---- Parche 2.5: foco, aviso de conexión, tope de carga de Google y contadores enteros ----
test('foco: la tarjeta de Sir Edwards se registra en a11y.js (foco dentro, Tab atrapado, foco devuelto)', () => {
  assert.match(read('src/ui/a11y.js'), /window\.SEQA11y = \{[^}]*watch: watch/);
  assert.match(read('src/ui/sir-interrupt.js'), /SEQA11y\.watch\(el\)/);
  // simulación: a11y.js vigila el overlay creado tras la carga y lo trata como el modal de arriba
  let observed = null;
  const mk = () => ({ style: { display: 'none' }, classList: { contains: () => false }, querySelector: () => null, querySelectorAll: () => [], contains: () => false, hasAttribute: () => false, setAttribute() {} });
  const m = mk();
  const c = {
    console, getComputedStyle: (e) => ({ display: e.style.display }),
    MutationObserver: function (cb) { this.observe = (n) => { observed = n; }; },
    document: { readyState: 'complete', querySelectorAll: () => [], addEventListener() {}, activeElement: null, contains: () => true, body: {} }
  };
  c.window = c; vm.createContext(c);
  vm.runInContext(read('src/ui/a11y.js'), c);
  c.SEQA11y.watch(m);
  assert.equal(observed, m, 'el overlay nuevo se observa');
});

test('conexión: el aviso y «Reintentar» se limpian si vuelve la red con el botón ya pintado; Google tiene tope de carga; el Worker sin red no culpa a Google', () => {
  const src = read('src/online/online.js');
  assert.match(src, /clearGateNotice\(\); return; \}/);
  assert.match(src, /function clearGateNotice\(\) \{[\s\S]*?showGateRetry\(false\);/);
  assert.match(src, /GIS_TIMEOUT_MS = 12000/);
  assert.match(src, /err && err\.network \? MSG_NET : err && err\.status \? MSG_SERVER : MSG_LOAD/);
  assert.doesNotMatch(src.match(/var MSG_NET = '([^']*)'/)[1], /Google/);
});

test('contadores de Sir Edwards: enteros ≥ 0 (sin decimales, negativos ni NaN)', () => {
  const c = { console, localStorage: { getItem() { return null; }, setItem() {} } };
  vm.createContext(c); vm.runInContext(read('src/utils/store.js'), c);
  const out = (a, b) => Array.from(vm.runInContext('(()=>{const s=getDefaultStore();s.sirAnswered=' + a + ';s.sirCorrect=' + b + ';sanitizeStore(s);return [s.sirAnswered,s.sirCorrect]})()', c));
  assert.deepEqual(out('4.7', '-3'), [4, 0]);
  assert.deepEqual(out('NaN', "'7.9'"), [0, 7]);
  assert.deepEqual(out('5', '20'), [5, 20]);
});

test('desenlace: escena en grande con sello y frase; sonido propio en audio.js', () => {
  const ui = read('src/ui/sir-interrupt.js');
  for (const id of ['sir-int-stage', 'sir-int-verdict', 'sir-int-say', 'sir-int-go']) assert.ok(ui.includes(id), id);
  assert.match(ui, /prefers-reduced-motion/);
  assert.match(read('src/audio/audio.js'), /function playSirVerdictSound\(kind\)/);
  assert.match(read('src/audio/audio.js'), /function startQuillSound\(seconds\)/);
  assert.match(ui, /startQuillSound\(/);
  assert.match(ui, /stopQuillSound\(/);
  assert.match(read('styles/sir-interrupt.css'), /\.sir-int\.stage-on/);
});

test('respuesta resaltada: cada trampa tiene un fragmento `hl` que aparece en su frase de acierto y en la de fallo', () => {
  for (const q of Q.filter((x) => x.kind === 'trap')) {
    assert.ok(Array.isArray(q.hl) && q.hl.length >= 1, q.id);
    for (const text of [q.right, q.wrong]) {
      assert.ok(q.hl.some((h) => text.toLowerCase().includes(h.toLowerCase())), q.id + ' sin respuesta resaltable en: ' + text);
    }
  }
});

test('cada vez que se abre una pregunta con opciones se limpia el «is-done» de la anterior (si no, la segunda de la sesión no admitía respuesta)', () => {
  assert.match(read('src/ui/sir-interrupt.js'), /opts\.classList\.remove\('is-done'\);[^\n]*\n\s*opts\.classList\.add\('is-wait'\)/);
});

// ---- Ampliación a 40 preguntas especiales (20 originales sq01-sq29 intactas + 20 nuevas sq30-sq49) ----
const ORIGINAL_IDS = ['sq01', 'sq02', 'sq03', 'sq07', 'sq10', 'sq14', 'sq15', 'sq16', 'sq17', 'sq18', 'sq20', 'sq21', 'sq22', 'sq23', 'sq24', 'sq25', 'sq26', 'sq27', 'sq28', 'sq29'];
const NEW_IDS = Array.from({ length: 20 }, (_, i) => 'sq' + (30 + i));
const NEW_TRAPS = { sq30: 'Una hora', sq32: 'Un agujero', sq33: 'Jueves' };
const REQUIRED_TRAP = ['id', 'kind', 'q', 'a', 'alias', 'rj', 'hl', 'right', 'wrong'];
const REQUIRED_OP = ['id', 'kind', 'q', 'options', 'reactions'];

test('ampliación: 40 preguntas especiales, 20 originales intactas y 20 nuevas (3 trampas y 17 opiniones)', () => {
  assert.equal(Q.length, 40);
  assert.deepEqual(Q.filter((q) => ORIGINAL_IDS.includes(q.id)).map((q) => q.id).sort(), [...ORIGINAL_IDS].sort());
  const nuevas = Q.filter((q) => NEW_IDS.includes(q.id));
  assert.equal(nuevas.length, 20);
  assert.equal(Q.filter((q) => !ORIGINAL_IDS.includes(q.id) && !NEW_IDS.includes(q.id)).length, 0, 'no hay ids fuera de los dos grupos');
  assert.equal(nuevas.filter((q) => q.kind === 'trap').length, 3);
  assert.equal(nuevas.filter((q) => q.kind === 'opinion').length, 17);
  assert.equal(Q.filter((q) => q.kind === 'trap').length, 15);
  assert.equal(Q.filter((q) => q.kind === 'opinion').length, 25);
  assert.equal(new Set(Q.map((q) => q.id)).size, 40);
});

test('ampliación: las 20 originales conservan su texto exacto (huella)', () => {
  const orig = Q.filter((q) => ORIGINAL_IDS.includes(q.id));
  const byId = Object.fromEntries(orig.map((q) => [q.id, q]));
  assert.equal(byId.sq01.q, '¿Cuántos meses tienen 28 días?');
  assert.equal(byId.sq29.a, 'La letra «d»');
  assert.deepEqual(Array.from(byId.sq28.options), ['Muchísimo', 'Un poco', 'Ni lo notaría']);
  assert.equal(byId.sq24.right, 'Como tú. Eres el conductor. Impecable.');
});

test('ampliación: campos obligatorios en las nuevas y comillas españolas, sin emojis', () => {
  for (const q of Q.filter((x) => NEW_IDS.includes(x.id))) {
    for (const f of q.kind === 'trap' ? REQUIRED_TRAP : REQUIRED_OP) assert.ok(q[f] && (!Array.isArray(q[f]) || q[f].length), q.id + ' falta ' + f);
    const textos = [q.q, q.right, q.wrong, ...(q.options || []), ...(q.reactions || [])].filter(Boolean).join(' ');
    assert.ok(!/["“”]/.test(textos), q.id + ' comillas no españolas');
  }
});

test('ampliación: las tres trampas nuevas validan su respuesta y rechazan las erróneas', () => {
  for (const [id, a] of Object.entries(NEW_TRAPS)) {
    const q = Q.find((x) => x.id === id);
    assert.equal(q.a, a);
    assert.equal(C.gradeText(q, a, ctx.MATCH).correct, true, id);
    for (const t of q.alias) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, true, id + ' alias: ' + t);
    for (const t of q.rj) assert.equal(C.gradeText(q, t, ctx.MATCH).correct, false, id + ' cebo: ' + t);
    assert.ok(!q.alias.some((t) => q.rj.includes(t)), id + ' alias y cebo se solapan');
  }
  const pastillas = Q.find((x) => x.id === 'sq30');
  assert.deepEqual(Array.from(pastillas.alias), ['1 hora', '60 minutos', '60 min', 'Sesenta minutos', '1 h']);
});

test('ampliación: cada opción de opinión muestra su reacción y nunca es correcta ni incorrecta', () => {
  const ops = Q.filter((x) => NEW_IDS.includes(x.id) && x.kind === 'opinion');
  for (const q of ops) {
    assert.equal(q.options.length, 3, q.id);
    assert.equal(q.reactions.length, 3, q.id);
    assert.deepEqual(Array.from(C.order(q, mulberry(3))), [0, 1, 2], q.id + ' orden escrito');
    for (let i = 0; i < q.options.length; i++) assert.deepEqual({ ...C.grade(q, i) }, { correct: null, reaction: q.reactions[i] }, q.id + ' opción ' + i);
    assert.equal(C.gradeText(q, q.options[0], ctx.MATCH), null, q.id + ' no se escribe');
  }
});

test('ampliación: las opiniones no tocan vidas, XP, ELO, precisión ni rachas (solo sirAnswered/sirCorrect)', () => {
  const ui = read('src/ui/sir-interrupt.js');
  assert.ok(!/(lives|xp|elo|streak|accuracy|totalCorrect|totalAnswered)/i.test(ui.replace(/\/\/.*$/gm, '').replace(/streak-banner|fx-streak/g, '')), 'la interrupción no menciona vidas/XP/ELO/racha');
  assert.match(ui, /if \(g\.correct === true\) store\.sirCorrect/);
  for (const q of Q.filter((x) => x.kind === 'opinion')) assert.equal(C.grade(q, 0).correct, null, q.id);
});

test('ampliación: la bolsa recorre las 40 sin repetir y las nuevas pueden salir', () => {
  const rng = mulberry(21); let st = C.newState(); const seen = [];
  for (let i = 0; i < 40; i++) { const r = C.pick(st, Q, rng); st = r.state; seen.push(r.question.id); }
  assert.equal(new Set(seen).size, 40);
  for (const id of NEW_IDS) assert.ok(seen.includes(id), id + ' no salió');
  // una bolsa guardada con las 20 antiguas solo ofrece ya las nuevas
  const old = { n: 0, hit: -1, done: false, bag: [...ORIGINAL_IDS], last: 'sq29' };
  const r = C.pick(old, Q, mulberry(4));
  assert.ok(NEW_IDS.includes(r.question.id));
});

test('ampliación: sin duplicados entre las nuevas y el resto de bancos', () => {
  const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  const bancos = ['src/data/questions.js', 'src/data/lucidez.js', 'src/data/questions-retired.js'].map(read).join('\n');
  const bancoN = norm(bancos);
  const nuevas = Q.filter((x) => NEW_IDS.includes(x.id));
  for (const q of nuevas) assert.ok(!bancoN.includes(norm(q.q)), q.id + ' repite un enunciado de otro banco');
  const originales = Q.filter((x) => ORIGINAL_IDS.includes(x.id)).map((x) => norm(x.q));
  for (const q of nuevas) assert.ok(!originales.includes(norm(q.q)), q.id + ' repite una original');
  // las cuatro descartadas por coincidir con Lucidez Mental no vuelven
  const todo = norm(JSON.stringify(Q.map((x) => x.q)));
  for (const frag of ['adelantas al corredor', 'cinco maquinas', 'cuatro hijas', 'retrato']) assert.ok(!todo.includes(frag), 'reincorporada: ' + frag);
});

test('ampliación: sq31 es la opinión del botón «No pulsar» y no conserva campos de trampa', () => {
  const q = Q.find((x) => x.id === 'sq31');
  assert.equal(q.kind, 'opinion');
  assert.equal(q.q, 'Si encontraras un botón que dice «No pulsar», ¿qué harías?');
  assert.deepEqual(Array.from(q.options), ['Lo pulsaría', 'Me alejaría', 'Preguntaría por qué']);
  assert.deepEqual(Array.from(q.reactions), ['Una curiosidad admirable. Y una esperanza de vida preocupante.', 'La prudencia. Una virtud que rara vez protagoniza aventuras.', 'Qué detalle tan inusual: informarse antes del desastre.']);
  for (const f of ['a', 'alias', 'rj', 'hl', 'right', 'wrong']) assert.ok(!(f in q), 'sobra el campo ' + f);
  for (let i = 0; i < 3; i++) assert.deepEqual({ ...C.grade(q, i) }, { correct: null, reaction: q.reactions[i] });
});

// ---- Sincronización con la cuenta (campo `sirq` y contador `sirGames`) ----
const syncCtx = vm.createContext({});
vm.runInContext(read('src/utils/sync-merge.js') + ';this.M=SEQSyncMerge;', syncCtx);
const M = syncCtx.M;
const plain = (x) => JSON.parse(JSON.stringify(x));
const doc = (sirq, sirGames = 0) => ({ v: 1, f: { sirq, sirGames }, g: {} });

test('sincronización: conmutativa, asociativa e idempotente con estados cualesquiera', () => {
  const rng = mulberry(77), pickN = (n) => Math.floor(rng() * n);
  const rand = () => {
    const bag = []; for (let i = pickN(5); i > 0; i--) bag.push('sq' + (30 + pickN(8)));
    const last = rng() < 0.7 ? 'sq' + (30 + pickN(8)) : null;
    return doc(rng() < 0.15 ? null : { b: pickN(3), s: 5 + pickN(6), h: pickN(3), d: rng() < 0.5, c: pickN(2), bag, last, t: pickN(4) }, pickN(20));
  };
  for (let i = 0; i < 600; i++) {
    const a = rand(), b = rand(), c = rand();
    assert.ok(M.docsEqual(M.mergeDocs(a, b), M.mergeDocs(b, a)), 'conmutativa ' + i);
    assert.ok(M.docsEqual(M.mergeDocs(M.mergeDocs(a, b), c), M.mergeDocs(a, M.mergeDocs(b, c))), 'asociativa ' + i);
    assert.ok(M.docsEqual(M.mergeDocs(a, a), M.sanitizeDoc(a)), 'idempotente ' + i);
  }
});

test('sincronización entre dispositivos sin conexión: no se pierde lo visto ni se retrocede', () => {
  const base = { b: 2, s: 8, h: 1, d: false, c: 0, bag: ['sq01'], last: 'sq01', t: 100 };
  const movil = doc({ ...base, d: true, bag: ['sq01', 'sq02'], last: 'sq02', t: 200 }, 10);
  const tablet = doc({ ...base, bag: ['sq01'], }, 12);
  const m = plain(M.mergeDocs(movil, tablet)).f;
  assert.deepEqual([m.sirGames, m.sirq.b, m.sirq.d, m.sirq.bag, m.sirq.last], [12, 2, true, ['sq01', 'sq02'], 'sq02']);
  const adelantado = plain(M.mergeDocs(movil, doc({ ...base, b: 3, s: 11, h: 2 }, 11))).f.sirq;
  assert.deepEqual([adelantado.b, adelantado.s, adelantado.h, adelantado.d], [3, 11, 2, false], 'gana el bloque más avanzado');
  assert.deepEqual(adelantado.bag, ['sq01', 'sq02'], 'la bolsa se une aunque cambie el bloque');
  const vuelta = plain(M.mergeDocs(doc({ ...base, bag: ['sq01', 'sq02', 'sq03'] }), doc({ ...base, c: 1, bag: ['sq07'] }))).f.sirq;
  assert.deepEqual([vuelta.c, vuelta.bag], [1, ['sq07']], 'una bolsa ya recomenzada no resucita la vuelta anterior');
});

test('sincronización: saneado de basura y aplicación sobre el store sin retroceder', () => {
  const dirty = plain(M.sanitizeDoc(doc({ b: -3, s: 'x', h: 9, d: 'true', c: 1.9, bag: ['sq01', 'sq01', 'DROP', 5, 'sq999999'], last: '<b>', t: 1e30 }, 3))).f.sirq;
  assert.deepEqual(dirty, { b: 0, s: 0, h: 0, d: false, c: 1, bag: ['sq01'], last: null, t: 0 });
  assert.equal('sirq' in M.sanitizeDoc(doc(null)).f, false);
  assert.equal('sirq' in M.sanitizeDoc(doc({ b: 0, bag: [] })).f, false);
  const store = { sirGames: 9, sirq: { b: 3, s: 9, h: 0, d: true, c: 0, bag: ['sq02'], last: 'sq02', t: 50 } };
  assert.equal(M.applyDoc(store, M.mergeDocs(M.extractDoc(store, {}), doc({ b: 2, s: 6, h: 1, d: false, c: 0, bag: ['sq01'], last: 'sq01', t: 10 }, 4))), true);
  assert.deepEqual([store.sirGames, store.sirq.b, store.sirq.d, plain(store.sirq.bag), store.sirq.last], [9, 3, true, ['sq01', 'sq02'], 'sq02']);
  assert.equal(M.applyDoc(store, M.extractDoc(store, {})), false, 'aplicar lo propio no cambia nada');
  const nuevo = { sirGames: 0, sirq: null };
  M.applyDoc(nuevo, M.extractDoc(store, {}));
  assert.deepEqual([nuevo.sirGames, nuevo.sirq.b, nuevo.sirq.last], [9, 3, 'sq02'], 'instalación nueva: recupera todo');
});

test('cableado: finalizar y reanudar partida avisan al módulo; el estado ya no vive en una clave suelta', () => {
  const html = read('index.html').replace(/\r\n/g, '\n');
  assert.match(html, /SEQSirInterrupt\.finished\(currentGame\)/);
  assert.match(html, /SEQSirInterrupt\.plan\(currentGame, currentGame\.currentIdx \+ 1\)/);
  assert.match(read('src/online/online.js'), /SEQSirInterrupt\.migrate\(\)/);
  assert.match(read('src/online/online.js'), /store\.sirq = null; store\.sirGames = 0/);
  assert.match(read('src/utils/store.js'), /sirGames: 0, sirq: null/);
});
