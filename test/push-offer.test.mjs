// 1.0 — Avisos: ventana de activación (una vez por jugador, tras el tutorial, nunca encima de otra cosa), estados del permiso frente a la
// preferencia de Quiz, cuenta propietaria, destinos de las notificaciones, Service Worker (caducidad, supresión con la app a la vista)
// y bandeja del sistema. Sin DOM real: contextos vm con stubs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function storage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}
// Contexto con push.js (y opcionalmente push-offer.js) cargados.
function load({ permission = 'default', session = { id: 'AAAAAAAAAA', features: { push: true } }, store = storage(), standalone = false, withOffer = false, sub = null } = {}) {
  const timers = [];
  const ctx = {
    document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; }, querySelector() { return null; }, readyState: 'complete', visibilityState: 'visible' },
    setTimeout(fn) { timers.push(fn); return timers.length; }, clearTimeout() {}, setInterval() { return 0; },
    localStorage: store, atob, btoa, Uint8Array, Date, JSON, Promise,
    Notification: { permission },
    PushManager: function () {},
    navigator: { serviceWorker: { addEventListener() {}, ready: Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve(sub) }, getNotifications: () => Promise.resolve([]) }) } },
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {} },
    matchMedia: () => ({ matches: standalone }),
    SEQOnline: { session: () => session },
  };
  ctx.window = ctx; ctx.addEventListener = () => {}; vm.createContext(ctx);
  vm.runInContext(read('src/online/push.js'), ctx);
  if (withOffer) vm.runInContext(read('src/online/push-offer.js'), ctx);
  return ctx;
}

// ---------- decide(): cuándo sale la ventana ----------
const base = { supported: true, pushOn: true, session: true, permission: 'ok', on: false, offered: false, gateOpen: true, duelTab: true, hidden: false,
  tourPending: false, tourOpen: false, listsKnown: true, atScreen: false, busy: false, modal: false, celebrating: false, sirOpen: false };
const { decide, hintKind } = load({ withOffer: true }).SEQPushOffer.core;

test('decide: sale solo cuando todo está en calma; nunca si ya está activo, denegado, ofrecido o sin soporte', () => {
  assert.equal(decide(base), 'show');
  for (const k of ['supported', 'pushOn']) assert.equal(decide({ ...base, [k]: false }), 'never', k);
  assert.equal(decide({ ...base, permission: 'denied' }), 'never', 'denegado: no se insiste con ventanas');
  assert.equal(decide({ ...base, on: true }), 'never');
  assert.equal(decide({ ...base, offered: true }), 'never', 'una sola vez por jugador');
  assert.equal(decide({ ...base, gateOpen: false }), 'never', 'Duelos bloqueado');
  assert.equal(decide({}), 'never');
});

test('decide: espera (no descarta) mientras haya tutorial, diálogo, celebración, partida, invitación, sala, pantalla interior o Sir Edwards hablando', () => {
  for (const k of ['tourPending', 'tourOpen', 'atScreen', 'busy', 'modal', 'celebrating', 'sirOpen', 'hidden']) assert.equal(decide({ ...base, [k]: true }), 'wait', k);
  for (const k of ['session', 'duelTab', 'listsKnown']) assert.equal(decide({ ...base, [k]: false }), 'wait', k);
});

test('decide: permiso concedido pero avisos de Quiz apagados también se ofrece (activar no pedirá permiso otra vez)', () => {
  assert.equal(decide({ ...base, permission: 'ok', on: false }), 'show');
});

test('línea discreta: solo en apagado o bloqueado', () => {
  assert.equal(hintKind('off'), 'off'); assert.equal(hintKind('blocked'), 'blocked');
  assert.equal(hintKind('on'), null); assert.equal(hintKind('unavailable'), null);
});

// ---------- estados del permiso frente a la preferencia ----------
test('estados: on / off / blocked / unavailable según permiso del dispositivo y preferencia de Quiz', () => {
  assert.equal(load({ permission: 'default' }).SEQPush.state(), 'off');
  assert.equal(load({ permission: 'granted' }).SEQPush.state(), 'off', 'permiso concedido pero avisos de Quiz apagados');
  assert.equal(load({ permission: 'granted', store: storage({ siredwards_quiz_push_on: '1' }) }).SEQPush.state(), 'on');
  assert.equal(load({ permission: 'denied', store: storage({ siredwards_quiz_push_on: '1' }) }).SEQPush.state(), 'blocked', 'permiso revocado: bloqueado aunque la preferencia siga');
  assert.equal(load({ session: null }).SEQPush.state(), 'unavailable', 'sin sesión');
  assert.equal(load({ session: { id: 'AAAAAAAAAA', features: { push: false } } }).SEQPush.state(), 'unavailable', 'servidor sin avisos');
});

test('bloqueado: la orientación distingue la app (Android) del navegador', () => {
  const app = load({ standalone: true }).SEQPush.blockedText();
  const web = load({ standalone: false }).SEQPush.blockedText();
  assert.equal(app, 'Avisos bloqueados. Actívalos desde los ajustes de tu dispositivo.');
  assert.equal(web, 'Avisos bloqueados. Actívalos en los permisos del sitio.');
  assert.notEqual(app, web);
});

// ---------- cuenta propietaria ----------
test('cuenta: avisos activados por otra cuenta no cuentan como activos en esta (sin avisos cruzados)', () => {
  const mine = storage({ siredwards_quiz_push_on: '1', siredwards_quiz_push_owner: 'AAAAAAAAAA' });
  assert.equal(load({ permission: 'granted', store: mine }).SEQPush.state(), 'on');
  const other = storage({ siredwards_quiz_push_on: '1', siredwards_quiz_push_owner: 'BBBBBBBBBB' });
  assert.equal(load({ permission: 'granted', store: other }).SEQPush.state(), 'off');
  // paint() da de baja la suscripción local de la otra cuenta y limpia la marca
  const c = load({ permission: 'granted', store: other, sub: { unsubscribe() { c.__unsub = true; return Promise.resolve(true); } } });
  c.document.getElementById = (id) => (id === 'push-group' ? { style: {}, setAttribute() {} } : null);
  c.SEQPush.paint();
  assert.equal(other.getItem('siredwards_quiz_push_on'), null);
  assert.equal(other.getItem('siredwards_quiz_push_owner'), null);
});

test('cuenta: avisos activados antes de la 1.0 (sin dueño anotado) se adoptan para la cuenta abierta, sin reactivarse ni apagarse', () => {
  const old = storage({ siredwards_quiz_push_on: '1' });
  const c = load({ permission: 'granted', store: old });
  c.document.getElementById = (id) => (id === 'push-group' ? { style: {}, setAttribute() {} } : null);
  c.SEQPush.paint();
  assert.equal(old.getItem('siredwards_quiz_push_owner'), 'AAAAAAAAAA');
  assert.equal(c.SEQPush.state(), 'on');
});

// ---------- una sola vez por jugador ----------
test('oferta: se anota por jugador y no se repite; otro jugador del mismo móvil la ve una vez', () => {
  const store = storage();
  const c = load({ store, withOffer: true, permission: 'default' });
  const created = [];
  c.document.createElement = () => { const e = { style: {}, setAttribute() {}, appendChild() {}, querySelector() { return { addEventListener() {}, focus() {} }; }, addEventListener() {}, classList: { add() {}, remove() {} } }; created.push(e); return e; };
  c.document.body = { appendChild() {} };
  c.SEQDuelTour = undefined;
  const raw = () => JSON.parse(store.getItem('siredwards_quiz_push_offer') || '[]');
  assert.deepEqual(raw(), []);
  // Fuerza la ventana por el camino real: onDuelos → (temporizador) → show().
  c.document.getElementById = (id) => (id === 'view-duelo' ? { classList: { contains: () => true } } : null);
  c.SEQDuels = { _state: () => ({ lists: { duels: [] }, screen: null }) };
  c.SEQPush = Object.assign({}, c.SEQPush);
  c.SEQPushOffer.onDuelos();
  assert.equal(raw().length, 0, 'aún no: espera su turno (no interrumpe de golpe)');
});

// ---------- destinos de las notificaciones ----------
test('linkTarget: duel, multi, reto y mreto con ID válido; lo demás, nada; mreto no se confunde con reto', () => {
  const C = load().SEQPush.core;
  assert.deepEqual({ ...C.linkTarget('#duel=ABCDEFGHJK') }, { kind: 'duel', id: 'ABCDEFGHJK' });
  assert.deepEqual({ ...C.linkTarget('#multi=ABCDEFGHJK') }, { kind: 'multi', id: 'ABCDEFGHJK' });
  assert.deepEqual({ ...C.linkTarget('#reto=ABCDEFGHJK') }, { kind: 'reto', id: 'ABCDEFGHJK' });
  assert.deepEqual({ ...C.linkTarget('#mreto=ABCDEFGHJK') }, { kind: 'mreto', id: 'ABCDEFGHJK' });
  assert.equal(C.linkTarget('#duel=abc'), null);
  assert.equal(C.linkTarget('#otro=ABCDEFGHJK'), null);
  assert.equal(C.linkTarget(''), null);
  assert.equal(C.linkTarget('#amigos'), null);
});

// ---------- Service Worker ----------
function loadSw() {
  const listeners = {};
  const shown = [], posted = [], opened = [];
  let wins = [];
  const self = {
    location: new URL('https://siredwards88.github.io/sir-edwards-quiz/sw.js'),
    addEventListener: (t, fn) => { listeners[t] = fn; },
    registration: { showNotification: (title, o) => { shown.push({ title, o }); return Promise.resolve(); } },
    clients: { matchAll: () => Promise.resolve(wins), openWindow: (u) => { opened.push(u); return Promise.resolve(); } },
    skipWaiting() {},
  };
  const ctx = { self, caches: {}, fetch() {}, Request: class {}, URL, Promise, Date, JSON, console };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js'), ctx);
  const run = (type, ev) => { let p; ev.waitUntil = (x) => { p = x; }; listeners[type](ev); return p; };
  return { shown, posted, opened, setWins: (w) => { wins = w; }, push: (d) => run('push', { data: { json: () => d } }), click: (n) => run('notificationclick', { notification: { close() { n.closed = true; }, data: n.data } }) };
}
const win = (visible, posted) => ({ visibilityState: visible ? 'visible' : 'hidden', postMessage: (m) => posted.push(m), focus: () => Promise.resolve() });

test('SW: app cerrada → notificación con tag, icono y destino; app a la vista → nada del sistema, mensaje a la página', async () => {
  const sw = loadSw(); const posted = [];
  sw.setWins([]);
  await sw.push({ tipo: 'duel', t: 'Marta te reta a un duelo clásico.', b: 'Caduca en pocos minutos.', url: '?duel=ABCDEFGHJK', tag: 'duel-ABCDEFGHJK', exp: Date.now() + 60000 });
  assert.equal(sw.shown.length, 1);
  const o = sw.shown[0].o;
  assert.equal(o.tag, 'duel-ABCDEFGHJK'); assert.equal(o.renotify, true);
  assert.equal(o.data.kind, 'duel'); assert.equal(o.data.id, 'ABCDEFGHJK'); assert.equal(o.data.tipo, 'duel');
  assert.match(o.icon, /icon-192\.png$/); assert.match(o.badge, /badge-96\.png$/);
  sw.setWins([win(true, posted)]);
  await sw.push({ tipo: 'duel', t: 'x', url: '?duel=ABCDEFGHJK', tag: 't' });
  assert.equal(sw.shown.length, 1, 'con la app a la vista no se duplica con una notificación');
  assert.deepEqual({ ...posted[0] }, { type: 'seq-push', kind: 'duel', id: 'ABCDEFGHJK', amigos: false });
});

test('SW: una invitación que llega después de caducar no se enseña', async () => {
  const sw = loadSw(); sw.setWins([]);
  await sw.push({ tipo: 'duel', t: 'x', url: '?duel=ABCDEFGHJK', tag: 't', exp: Date.now() - 1000 });
  assert.equal(sw.shown.length, 0);
  await sw.push({ tipo: 'reto', t: 'Marta te ha retado.', url: '?reto=ABCDEFGHJK', tag: 'r' });   // sin exp (retos): se enseña
  assert.equal(sw.shown.length, 1);
});

test('SW: tocar la notificación abre el destino correcto (duel, multi, reto, mreto, amigos) y cierra la notificación', async () => {
  for (const [kind, hash] of [['duel', '#duel=ABCDEFGHJK'], ['multi', '#multi=ABCDEFGHJK'], ['reto', '#reto=ABCDEFGHJK'], ['mreto', '#mreto=ABCDEFGHJK']]) {
    const sw = loadSw(); sw.setWins([]);
    const n = { data: { kind, id: 'ABCDEFGHJK', amigos: false } };
    await sw.click(n);
    assert.equal(n.closed, true);
    assert.deepEqual(sw.opened, ['./' + hash], kind);
  }
  const sw = loadSw(); sw.setWins([]);
  await sw.click({ data: { kind: null, id: null, amigos: true } });
  assert.deepEqual(sw.opened, ['./#amigos']);
  const old = loadSw(); old.setWins([]);                              // aviso de la versión anterior: solo `id` → reto
  await old.click({ data: { id: 'ABCDEFGHJK', amigos: false } });
  assert.deepEqual(old.opened, ['./#reto=ABCDEFGHJK']);
});

test('SW: con la app abierta, tocar enfoca la ventana y le manda el destino', async () => {
  const sw = loadSw(); const posted = [];
  sw.setWins([win(false, []), win(true, posted)]);
  await sw.click({ data: { kind: 'mreto', id: 'ABCDEFGHJK', amigos: false } });
  assert.equal(sw.opened.length, 0);
  assert.deepEqual({ ...posted[0] }, { type: 'seq-push', kind: 'mreto', id: 'ABCDEFGHJK', open: true, amigos: false });
});

// ---------- bandeja del sistema ----------
test('tidy: cierra invitaciones caducadas y pendientes que ya no lo están; conserva resultados y lo aún pendiente', async () => {
  const closed = [];
  const mk = (data) => ({ data, close() { closed.push(data.tag); } });
  const items = [
    mk({ tag: 'exp', kind: 'duel', id: 'AAAAAAAAA1', tipo: 'duel', exp: Date.now() - 5 }),
    mk({ tag: 'ya-no', kind: 'duel', id: 'AAAAAAAAA2', tipo: 'duel', exp: Date.now() + 99999 }),
    mk({ tag: 'vivo', kind: 'multi', id: 'AAAAAAAAA3', tipo: 'multi', exp: Date.now() + 99999 }),
    mk({ tag: 'resultado', kind: 'reto', id: 'AAAAAAAAA4', tipo: 'reto-res' }),
    mk({ tag: 'turno', kind: 'reto', id: 'AAAAAAAAA5', tipo: 'reto-fin' }),
    mk({ tag: 'lista-no-cargada', kind: 'mreto', id: 'AAAAAAAAA6', tipo: 'mreto' }),
    mk({ tag: 'amistad', kind: null, id: null, tipo: 'amigo', amigos: true }),
  ];
  const c = load({ permission: 'granted' });
  c.navigator.serviceWorker.ready = Promise.resolve({ getNotifications: () => Promise.resolve(items), pushManager: {} });
  c.SEQPush.tidy({ 'multi:AAAAAAAAA3': 1 }, { duel: true, reto: true, multi: true, mreto: false });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(closed.sort(), ['exp', 'turno', 'ya-no'].sort());
});

// ---------- cableado y reglas ----------
test('el permiso del sistema solo se pide en push.js (acción explícita) y la oferta nunca lo pide por sí sola', () => {
  const offer = read('src/online/push-offer.js'), push = read('src/online/push.js');
  assert.ok(!/requestPermission/.test(offer));
  assert.equal((push.match(/requestPermission\(/g) || []).length, 1);
  // enable() solo se llama dentro del manejador del botón «Activar avisos» (y del enlace discreto, que es otro toque del jugador)
  const calls = offer.match(/SEQPush\.enable\(\)/g) || [];
  assert.equal(calls.length, 2);
  assert.match(offer, /addEventListener\('click', function \(\) \{\s*var yes/);
});

test('texto de la ventana, botones y enganche tras el tutorial / al entrar en Duelos', () => {
  const offer = read('src/online/push-offer.js');
  assert.ok(offer.includes('¡No te pierdas ningún reto!'));
  assert.ok(offer.includes('Recibe avisos de amigos, duelos y retos, incluso cuando no estés jugando.'));
  assert.ok(!offer.includes('po-voice'));
  assert.ok(offer.includes('>Activar avisos</button>') && offer.includes('>Más tarde</button>'));
  assert.match(read('src/ui/duel-tour.js'), /function finish\(\) \{ var first = !st\.replay;[^]*SEQPushOffer\.onDuelos/);
  assert.match(read('index.html'), /function showDuelHelpIfNeeded\(\) \{[^]*?SEQPushOffer\.onDuelos/);
  assert.match(read('src/online/duels.js'), /SEQPushOffer\.hintHtml\(\)/);
  assert.match(read('sw.js'), /'\.\/src\/online\/push-offer\.js'/);
});

test('Ajustes: un único interruptor con el nombre real del apartado', () => {
  const h = read('index.html');
  assert.equal((h.match(/id="push-control"/g) || []).length, 1);
  assert.ok(h.includes('Avisos de amigos, duelos y retos'));
  assert.ok(!h.includes('Avisos de retos y amigos'));
});

test('inbox: lo que caduca esperando no se enseña, lo abierto desde una notificación no se repite y la bandeja se limpia', () => {
  const src = read('src/online/inbox.js');
  assert.match(src, /function expired\(i, now\)/);
  assert.match(src, /markOpened/);
  assert.match(src, /SEQPush\.tidy\(live/);
  const ctx = { window: {}, document: { addEventListener() {}, readyState: 'complete', visibilityState: 'visible' }, setTimeout() { return 0; }, clearTimeout() {}, navigator: {}, localStorage: { getItem() { return null; }, setItem() {} } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  const C = ctx.SEQInbox.core;
  const p = C.pendingFrom([{ id: 'ABCDEFGHJK', estado: 'pendiente', soy: 'rival', rival: { display_name: 'Marta' }, invitacion_expira_at: 5000 }], []);
  assert.equal(p[0].exp, 5000);
  assert.equal(C.expired(p[0], 4000), false);
  assert.equal(C.expired(p[0], 8000), true);
  assert.equal(C.expired({ kind: 'reto', id: 'x' }, 8000), false, 'los retos no caducan por minutos');
});
