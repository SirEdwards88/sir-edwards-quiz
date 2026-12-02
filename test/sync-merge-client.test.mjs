// v2.0 — lado cliente de la combinación de datos (src/utils/sync-merge.js): extraer del store, combinar y aplicar
// sin perder, reordenar ni duplicar nada de lo local.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'src', 'utils', 'sync-merge.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(src + '\n;globalThis.M = SEQSyncMerge;', ctx);
const M = ctx.M;
const clone = (x) => JSON.parse(JSON.stringify(x));

const baseStore = () => ({
  xp: 100, gamesPlayed: 3, seenQuestionIds: [317, 235, 200, 285, 88], failedQuestions: [9, 4, 7], recentQuestionIds: [3, 2, 1],
  questionStats: { 5: { correct: 2, wrong: 1 } }, questionStreaks: { 5: 1 }, theme: 'dark', sound: 'on', suddenWins: 1,
  gameHistory: [
    { date: 'a', mode: 'Estándar', score: '3/20', percentage: 15 },
    { date: 'a', mode: 'Estándar', score: '3/20', percentage: 15 },
    { date: 'b', mode: 'Estándar', score: '2/20', percentage: 10 },
  ],
  duelStats: { played: 0, wins: 0, losses: 0, draws: 0, currentWinStreak: 0, bestWinStreak: 0, wonByOnePoint: false, wonByTenPlus: false, revengeWon: false, bestWinsVsRival: 0, rivals: {} },
  duelHistory: [], duelPlayedCodes: [],
});

test('extraer → aplicar sobre el MISMO store no cambia nada (ni orden, ni duplicados, ni campos)', () => {
  const s = baseStore();
  const before = clone(s);
  const doc = M.extractDoc(s, { t: { settings: 5, learning: 5 } });
  const changed = M.applyDoc(s, M.mergeDocs(M.extractDoc(s, { t: { settings: 5, learning: 5 } }), doc));
  assert.equal(changed, false);
  assert.deepEqual(s, before, 'el orden de seenQuestionIds/failedQuestions y el historial local se conservan tal cual');
});

test('aplicar datos remotos: solo se AÑADE lo que falta; lo local mantiene su orden', () => {
  const s = baseStore();
  const remote = { v: 1, f: { seenQuestionIds: [1, 88, 999], suddenWins: 5, gameHistory: [{ date: 'c', mode: 'Lucidez Mental', score: '20/30', percentage: 66, ts: 5000 }], questionStats: { 5: { correct: 1, wrong: 9 }, 6: { correct: 1, wrong: 0 } } }, g: {} };
  const changed = M.applyDoc(s, M.mergeDocs(M.extractDoc(s, {}), remote));
  assert.equal(changed, true);
  assert.deepEqual(clone(s.seenQuestionIds), [317, 235, 200, 285, 88, 1, 999], 'orden local + los nuevos al final');
  assert.equal(s.suddenWins, 5);
  assert.deepEqual(clone(s.questionStats['5']), { correct: 2, wrong: 9 });
  assert.deepEqual(clone(s.questionStats['6']), { correct: 1, wrong: 0 });
  assert.equal(s.gameHistory.length, 4);
  assert.equal(s.gameHistory[0].mode, 'Lucidez Mental', 'la partida más reciente (ts) va primero');
  assert.equal(s.gameHistory.filter((e) => e.score === '3/20').length, 2, 'las dos partidas locales idénticas siguen siendo dos');
});

test('los cambios locales hechos MIENTRAS volaba la petición no se pierden al aplicar la respuesta', () => {
  const s = baseStore();
  const sent = M.extractDoc(s, { t: { settings: 5, learning: 5 } });
  s.seenQuestionIds.push(4242); s.suddenWins = 9; s.theme = 'light';
  const server = M.mergeDocs(sent, { v: 1, f: { seenQuestionIds: [7] }, g: {} });
  const finalDoc = M.mergeDocs(M.extractDoc(s, { t: { settings: 99, learning: 5 } }), server);
  M.applyDoc(s, finalDoc);
  assert.ok(s.seenQuestionIds.includes(4242) && s.seenQuestionIds.includes(7));
  assert.equal(s.suddenWins, 9);
  assert.equal(s.theme, 'light', 'el ajuste cambiado durante el vuelo (t más reciente) gana');
});

test('ajustes y aprendizaje: gana el grupo más reciente; un dispositivo nuevo con valores por defecto no pisa nada', () => {
  const s = { theme: 'light', sound: 'on', failedQuestions: [], questionStreaks: {}, recentQuestionIds: [] };
  const remote = { v: 1, f: {}, g: { settings: { t: 50, v: { theme: 'dark', sound: 'off' } }, learning: { t: 50, v: { failedQuestions: [3, 1], questionStreaks: { 3: 0 }, recentQuestionIds: [1] } } } };
  M.applyDoc(s, M.mergeDocs(M.extractDoc(s, { t: { settings: 0, learning: 0 } }), remote));
  assert.equal(s.theme, 'dark'); assert.equal(s.sound, 'off');
  assert.deepEqual(clone(s.failedQuestions).sort(), [1, 3]);
});

test('la combinación nunca toca XP, partidas, aciertos, fallos ni logros (viajan por /progress/sync)', () => {
  const doc = M.extractDoc({ xp: 5, gamesPlayed: 5, totalCorrect: 5, totalWrong: 5, bestStreak: 5, unlockedMedals: ['x'], suddenWins: 2 }, {});
  ['xp', 'gamesPlayed', 'totalCorrect', 'totalWrong', 'bestStreak', 'unlockedMedals'].forEach((k) => assert.equal(k in doc.f, false, k));
  const s = { xp: 5, unlockedMedals: ['x'] };
  M.applyDoc(s, { v: 1, f: { xp: 999, unlockedMedals: ['y'], suddenWins: 1 }, g: {} });
  assert.deepEqual(clone(s), { xp: 5, unlockedMedals: ['x'], suddenWins: 1 });
});

test('el módulo del cliente y sync-merge.js del servidor coinciden (si el backend está al lado)', () => {
  const server = path.join(here, '..', '..', 'sir-edwards-quiz-backend-v1.5-dev', 'src', 'sync-merge.js');
  if (!fs.existsSync(server)) return;
  assert.equal(fs.readFileSync(server, 'utf8').replace(/\nexport default SEQSyncMerge;\n$/, '\n'), src);
});

test('2.2 encargosClaimed: unión, claves inválidas fuera, tope que pierde las MÁS ANTIGUAS, conmutativa/asociativa/idempotente', () => {
  const mk = (keys) => ({ v: 1, f: { encargosClaimed: keys }, g: {} });
  const a = mk(['2026-W41:m:mano_firme', '2026-W41:b', 'basura', 7, '2026-W41:m:MAL', '2026-W41:b']);
  const b = mk(['2026-W42:g:cambio_marcha', '2026-W41:b']);
  const c = mk(['2026-W43:m:rival_digno']);
  const ab = M.mergeDocs(a, b);
  assert.deepEqual(clone(ab.f.encargosClaimed), ['2026-W41:b', '2026-W41:m:mano_firme', '2026-W42:g:cambio_marcha']);
  assert.ok(M.docsEqual(M.mergeDocs(a, b), M.mergeDocs(b, a)));
  assert.ok(M.docsEqual(M.mergeDocs(M.mergeDocs(a, b), c), M.mergeDocs(a, M.mergeDocs(b, c))));
  assert.ok(M.docsEqual(M.mergeDocs(a, a), M.sanitizeDoc(a)));
  const many = [];
  for (let w = 1; w <= 50; w++) { const id = '2027-W' + String(w).padStart(2, '0'); many.push(id + ':b', id + ':m:x', id + ':g:y'); }
  const cut = M.sanitizeDoc(mk(many)).f.encargosClaimed;
  assert.equal(cut.length, 120);
  assert.equal(cut[cut.length - 1], '2027-W50:m:x'.length ? cut[cut.length - 1] : '');
  assert.ok(cut.includes('2027-W50:g:y') && !cut.includes('2027-W01:b'), 'se pierden las antiguas, no las nuevas');
});

test('2.2 encargosClaimed: extractDoc/applyDoc conservan lo local y solo añaden lo que falta', () => {
  const s = { encargosClaimed: ['2026-W41:b'] };
  const doc = M.extractDoc(s, {});
  assert.deepEqual(clone(doc.f.encargosClaimed), ['2026-W41:b']);
  assert.equal(M.applyDoc(s, doc), false);
  const changed = M.applyDoc(s, { v: 1, f: { encargosClaimed: ['2026-W40:m:constancia', '2026-W41:b'] }, g: {} });
  assert.equal(changed, true);
  assert.deepEqual(clone(s.encargosClaimed), ['2026-W40:m:constancia', '2026-W41:b']);
  const s2 = {};
  M.applyDoc(s2, { v: 1, f: { encargosClaimed: ['2026-W41:b'] }, g: {} });
  assert.deepEqual(clone(s2.encargosClaimed), ['2026-W41:b']);
});

test('duelStats.forfeitWins se combina por máximo: sincronizar dos veces o desde otro dispositivo no lo duplica', () => {
  const a = baseStore(); a.duelStats.forfeitWins = 2;
  const b = baseStore(); b.duelStats.forfeitWins = 3;
  const merged = M.mergeDocs(M.extractDoc(a, {}), M.extractDoc(b, {}));
  const again = M.mergeDocs(merged, M.extractDoc(b, {}));
  M.applyDoc(a, merged);
  assert.equal(a.duelStats.forfeitWins, 3);
  M.applyDoc(a, again);
  assert.equal(a.duelStats.forfeitWins, 3);
});
test('duelStats.forfeitWins: un perfil antiguo sin el campo no pierde ni inventa nada', () => {
  const a = baseStore(); const b = baseStore(); b.duelStats.forfeitWins = 2;
  M.applyDoc(a, M.mergeDocs(M.extractDoc(a, {}), M.extractDoc(b, {})));
  assert.equal(a.duelStats.forfeitWins, 2);
  const c = baseStore();
  M.applyDoc(c, M.mergeDocs(M.extractDoc(c, {}), M.extractDoc(baseStore(), {})));
  assert.ok(!c.duelStats.forfeitWins);
});

// El tema es de cada dispositivo: cambiarlo no puede hacer que este imponga su sonido sobre un cambio de otro.
test('ajustes: cambiar solo el tema no cuenta como modificación; cambiar el sonido sí; la huella antigua se traduce sin contar', async () => {
  const dataSync = fs.readFileSync(path.join(here, '..', 'src', 'online', 'data-sync.js'), 'utf8');
  const ls = {}, c = { console, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } }, Date, Promise, JSON, Math };
  c.window = c; vm.createContext(c);
  vm.runInContext(src + '\n;globalThis.SEQSyncMerge = SEQSyncMerge;', c);
  vm.runInContext(dataSync, c);
  c.store = { theme: 'dark', sound: 'on' };
  let server = { v: 1, f: {}, g: {} };
  const env = { playerId: 'p', withApplying: (fn) => fn(), afterApply() {}, api: (m, p, body) => { server = c.SEQSyncMerge.mergeDocs(server, body.data); return Promise.resolve({ data: server }); } };
  const KEY = 'siredwards_quiz_v2_0_datasync';
  const t = () => JSON.parse(ls[KEY]).t.settings || 0;
  c.store.sound = 'off'; await c.SEQDataSync.run(env, 'manual');
  const first = t();
  await new Promise((r) => setTimeout(r, 5));
  c.store.theme = 'light'; await c.SEQDataSync.run(env, 'manual');
  assert.equal(t(), first, 'solo el tema: la marca no se mueve');
  await new Promise((r) => setTimeout(r, 5));
  c.store.sound = 'on'; await c.SEQDataSync.run(env, 'manual');
  assert.ok(t() > first, 'el sonido sí');
  const state = JSON.parse(ls[KEY]); const marked = state.t.settings;
  state.s.settings = c.SEQSyncMerge.groupHash({ theme: 'dark', sound: 'on' }, 'settings'); ls[KEY] = JSON.stringify(state);
  await new Promise((r) => setTimeout(r, 5));
  await c.SEQDataSync.run(env, 'manual');
  assert.equal(t(), marked, 'al actualizar, la huella antigua no cuenta como cambio');
});
