// Eliminación de la cuenta (A3.2b), parte del cliente: la limpieza local solo toca datos de la cuenta borrada y claves de Quiz,
// no afecta a otros proyectos del dominio, bloquea reescrituras y la sincronización olvida a los rivales eliminados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MOD = read('src/online/account-cleanup.js');
const SCOPE = 'https://siredwards88.github.io/sir-edwards-quiz/';
const A = 'AAAAAAAAAA', B = 'BBBBBBBBBB';

function browser(initial = {}, { registrations } = {}) {
  class Storage {
    constructor() { this.map = new Map(); }
    get length() { return this.map.size; }
    key(i) { return [...this.map.keys()][i] ?? null; }
    getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
    setItem(k, v) { this.map.set(k, String(v)); }
    removeItem(k) { this.map.delete(k); }
  }
  const localStorage = new Storage();
  for (const [k, v] of Object.entries(initial)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  const log = { unsubscribed: [], closed: [], reloads: 0 };
  const reg = (scope) => ({
    scope,
    getNotifications: async () => [{ close: () => log.closed.push(scope) }],
    pushManager: { getSubscription: async () => ({ unsubscribe: async () => { log.unsubscribed.push(scope); return true; } }) },
  });
  const regs = (registrations || [SCOPE]).map(reg);
  const listeners = {};
  const w = {
    Storage, localStorage, setTimeout, clearTimeout,
    // Como el navegador: devuelve el registro cuyo ámbito cubre la URL pedida (el más largo).
    navigator: { serviceWorker: { getRegistration: async (url) => regs.filter((r) => url.startsWith(r.scope)).sort((x, y) => y.scope.length - x.scope.length)[0] } },
    location: { reload: () => log.reloads++ },
    addEventListener: (n, fn) => { listeners[n] = fn; },
  };
  w.window = w;
  vm.createContext(w);
  vm.runInContext(MOD, w);
  return { w, ls: localStorage, log, listeners, api: w.SEQAccountCleanup, keys: () => [...localStorage.map.keys()].sort() };
}
const data = (id) => ({
  siredwards_quiz_v1_0_data: { xp: 10 },
  siredwards_quiz_v1_0_data_corrupto_1: 'x',
  siredwards_quiz_v1_4_account: { token: 't.t.t', player: { id } },
  siredwards_quiz_v1_4_sync: { v: 1, playerId: id },
  siredwards_quiz_v2_0_datasync: { v: 1, playerId: id },
  siredwards_quiz_push_on: '1',
  siredwards_quiz_duel_link_own: { token: 'z' },
  siredwards_notes_algo: 'de otro proyecto',
  survivors_save: 'de otro proyecto',
  'seq-otra': 'x',
});
const OTHERS = ['seq-otra', 'siredwards_notes_algo', 'survivors_save'];

test('cuenta propia: se borran TODAS las claves de Quiz y solo esas; se anula su push y se cierran sus avisos', async () => {
  const b = browser(data(A));
  assert.equal(await b.api.forget(A, SCOPE), 'wiped');
  assert.deepEqual(b.keys(), [...OTHERS, b.api.MARK].sort());
  assert.deepEqual(b.log.unsubscribed, [SCOPE]);
  assert.deepEqual(b.log.closed, [SCOPE]);
});

test('el borrado local ocurre antes de devolver la promesa y nada puede volver a escribir claves de Quiz', async () => {
  const b = browser(data(A));
  const p = b.api.forget(A, SCOPE);
  assert.equal(b.ls.getItem('siredwards_quiz_v1_0_data'), null);
  b.ls.setItem('siredwards_quiz_v1_0_data', '{"xp":10}');   // pagehide, un temporizador, una respuesta tardía…
  b.ls.setItem('siredwards_quiz_v1_4_sync', '{}');
  b.ls.setItem('survivors_save', 'sigue funcionando');
  await p;
  assert.equal(b.ls.getItem('siredwards_quiz_v1_0_data'), null);
  assert.equal(b.ls.getItem('siredwards_quiz_v1_4_sync'), null);
  assert.equal(b.ls.getItem('survivors_save'), 'sigue funcionando');
});

test('otra cuenta activa en este navegador: no se toca nada ni se anula ningún aviso', async () => {
  for (const initial of [data(B), { ...data(B), siredwards_quiz_v1_4_sync: { v: 1, playerId: A } }, { siredwards_quiz_v1_4_sync: { v: 1, playerId: B }, siredwards_quiz_v1_0_data: { xp: 3 } }]) {
    const b = browser(initial);
    const before = [...b.ls.map.entries()];
    assert.equal(await b.api.forget(A, SCOPE), 'other');
    assert.deepEqual([...b.ls.map.entries()], before);
    assert.deepEqual(b.log.unsubscribed, []);
    b.ls.setItem('siredwards_quiz_v1_0_data', '{"xp":4}');
    assert.equal(b.ls.getItem('siredwards_quiz_v1_0_data'), '{"xp":4}', 'se puede seguir guardando');
  }
});

test('sin constancia de a quién pertenece: no se borra nada', async () => {
  const b = browser({ siredwards_quiz_v1_0_data: { xp: 3 } });
  assert.equal(await b.api.forget(A, SCOPE), 'unknown');
  assert.deepEqual(b.keys(), ['siredwards_quiz_v1_0_data']);
});

test('sin sesión abierta pero con la sincronización de la cuenta borrada: se limpia', async () => {
  const b = browser({ siredwards_quiz_v1_4_sync: { v: 1, playerId: A }, siredwards_quiz_v1_0_data: { xp: 3 }, siredwards_quiz_v2_0_datasync: { playerId: B } });
  assert.equal(b.api.ownership(A), 'own', 'manda el estado de sincronización sobre el resto antiguo');
  assert.equal(await b.api.forget(A, SCOPE), 'wiped');
});

test('un service worker de otro proyecto que cubra la URL (raíz del dominio) no se toca', async () => {
  const b = browser(data(A), { registrations: ['https://siredwards88.github.io/'] });
  assert.equal(await b.api.forget(A, SCOPE), 'wiped');
  assert.deepEqual([b.log.unsubscribed, b.log.closed], [[], []]);
});

test('otra pestaña: al recibir la marca limpia, bloquea escrituras y recarga', () => {
  const b = browser(data(A));
  b.listeners.storage({ key: 'survivors_save', newValue: '1' });
  assert.equal(b.log.reloads, 0);
  b.listeners.storage({ key: b.api.MARK, newValue: null });
  assert.equal(b.log.reloads, 0);
  b.listeners.storage({ key: b.api.MARK, newValue: '123' });
  assert.equal(b.log.reloads, 1);
  b.ls.setItem('siredwards_quiz_v1_0_data', 'vieja');
  assert.deepEqual(b.keys(), OTHERS);
});

test('la marca se retira al arrancar y no guarda datos de la cuenta', async () => {
  const b = browser({ ...data(A), siredwards_quiz_account_deleted: '1' });
  assert.equal(b.ls.getItem(b.api.MARK), null);
  await b.api.forget(A, SCOPE);
  assert.match(b.ls.getItem(b.api.MARK), /^\d+$/);
});

test('todas las claves locales que escribe el juego empiezan por el prefijo que se limpia', () => {
  const files = ['index.html', ...fs.readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => String(f).endsWith('.js')).map((f) => 'src/' + String(f).replace(/\\/g, '/'))];
  const bad = [];
  for (const f of files) {
    const t = read(f);
    for (const m of t.matchAll(/(?:_KEY|KEY_[A-Z]+|\bKEY|\bOWN|\bK_[A-Z]+)\s*=\s*'([^']+)'/g)) {
      if (!m[1].startsWith('siredwards_quiz_') && !['timetrial_vistas', 'lucidez_vistas'].includes(m[1])) bad.push(f + ': ' + m[1]);
    }
    for (const m of t.matchAll(/localStorage\.setItem\(\s*'([^']+)'/g)) if (!m[1].startsWith('siredwards_quiz_')) bad.push(f + ': ' + m[1]);
  }
  assert.deepEqual(bad, []);
  // Esas dos no son claves de almacenamiento: viven dentro de store.questionBags.
  assert.match(read('src/state/timetrial-bag.js'), /questionBags/);
});

test('la app usa la limpieza: al eliminar la cuenta y al saber que se eliminó en otro sitio', () => {
  const online = read('src/online/online.js'), html = read('index.html'), sw = read('sw.js');
  assert.match(online, /if \(err\.code === 'account_deleted' && asPlayer\) accountGone\(asPlayer\);[^\n]*\n\s*throw err;/);
  // La confirmación explica el límite real en otros dispositivos.
  assert.match(online, /En otros, lo guardado solo se borra si abres allí el juego con conexión antes de que caduque su sesión \(30 días/);
  assert.ok(!online.includes('próximas dos semanas'));
  assert.match(online, /api\('DELETE', '\/me', \{ confirm: id \}\)\.then\(function \(\) \{[\s\S]{0,300}return accountGone\(id\)\.then\(/);
  assert.match(html, /<script src="src\/online\/account-cleanup\.js\?v=\d+"><\/script>[\s\S]*<script src="src\/online\/online\.js/);
  assert.ok(sw.includes("'./src/online/account-cleanup.js'"));
});

test('sincronización: los rivales eliminados desaparecen también de este dispositivo y queda al día', async () => {
  const ctx = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  ctx.window = ctx;
  ctx.store = { theme: 'dark', suddenWins: 1, duelStats: { rivals: { [A]: { wins: 2, losses: 0 }, [B]: { wins: 1, losses: 1 } }, bestWinsVsRival: 2 } };
  vm.createContext(ctx);
  vm.runInContext(read('src/utils/sync-merge.js') + ';this.SEQSyncMerge = SEQSyncMerge;', ctx);
  vm.runInContext(read('src/online/data-sync.js'), ctx);
  let saved = 0, calls = 0;
  const env = {
    playerId: 'CCCCCCCCCC',
    withApplying: (fn) => fn(),
    afterApply: () => saved++,
    // Como el Worker: guarda sin el borrado, lo devuelve como eco y lo nombra en removed_rivals.
    api: async (m, p, body) => { calls++; const d = JSON.parse(JSON.stringify(body.data)); return d.f['duelStats.rivals'][A] ? { data: d, rev: 1, removed_rivals: [A] } : { data: d, rev: 1 }; },
  };
  assert.equal(await ctx.SEQDataSync.run(env, 'manual'), 'ok');
  assert.deepEqual(Object.keys(ctx.store.duelStats.rivals), [B]);
  assert.equal(ctx.store.duelStats.bestWinsVsRival, 2, 'el logro conseguido se conserva');
  assert.ok(saved >= 1 && calls <= 2);
});

// ---- Página externa (repositorio raíz, hermano de este) -------------------------------------------------------------
const rootDir = new URL('../../siredwards88.github.io/', import.meta.url);
const withRoot = { skip: !fs.existsSync(new URL('eliminar-cuenta.html', rootDir)) && 'el repositorio raíz no está junto a este' };
const rootRead = (f) => fs.readFileSync(new URL(f, rootDir), 'utf8').replace(/\r\n/g, '\n');

test('página externa: usa una copia idéntica de la limpieza', withRoot, () => {
  assert.equal(rootRead('eliminar-cuenta-limpieza.js'), MOD);
});

test('página externa: no crea cuentas, no guarda el permiso, apunta a la misma API y lleva CSP', withRoot, () => {
  const js = rootRead('eliminar-cuenta.js'), page = rootRead('eliminar-cuenta.html');
  const cfg = read('src/online/config.js');
  for (const k of ['https://sir-edwards-quiz-api.sir-edwards-quiz.workers.dev', cfg.match(/GOOGLE_CLIENT_ID: '([^']+)'/)[1]]) assert.ok(js.includes(k));
  assert.match(js, /'\/auth\/google\/existing'/);
  assert.ok(!/'\/auth\/google'/.test(js), 'nunca la ruta que crea cuentas');
  assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB|innerHTML/.test(js));
  assert.match(js, /location\.origin \+ '\/sir-edwards-quiz\/'/);
  assert.match(page, /Content-Security-Policy" content="default-src 'none'/);
  assert.ok(!/<script(?![^>]*src=)[^>]*>/.test(page), 'sin scripts en línea');
  assert.match(page, /siredwardsquiz@gmail\.com/);
});
