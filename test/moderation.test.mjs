// A3.2c — moderación y términos en la PWA: texto versionado y acceso previo, cuándo se pide la aceptación, que sin un
// Worker con moderación no se enseña nada, la ficha (menú, denuncia, bloqueo, ficha reducida) y los nombres que la abren.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ME = 'AAAAAAAAAA', OTHER = 'BBBBBBBBBB';
const tick = () => new Promise((r) => setTimeout(r, 0));

// DOM mínimo: los elementos se crean al pedirlos por ID.
function element(id) {
  const el = {
    id, style: { display: 'none' }, hidden: false, checked: false, disabled: false, textContent: '', innerHTML: '', className: '', childNodes: [],
    appendChild(c) { this.childNodes.push(c); return c; }, querySelector() { return null; },
  };
  return el;
}
function sandbox(files, extra = {}) {
  const els = {};
  const document = {
    getElementById: (id) => (els[id] ||= element(id)), body: { classList: { contains: () => false } },
    createElement: () => element(''), createTextNode: (t) => ({ textContent: t }),
  };
  const ctx = { document, console, setTimeout, clearTimeout, Date, JSON, Promise, ...extra };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return { ctx, els, el: document.getElementById };
}
const status = (over = {}) => ({ moderation: true, terms: { required: false, version: '', accepted: false }, restricted_until: null, suspended_until: null, ...over });
function app(account = status(), extra = {}) {
  const calls = [];
  const SEQOnline = {
    session: () => ({ id: ME, display_name: 'Yo', features: {}, account }),
    acceptTerms: () => { calls.push(['accept']); account.terms.accepted = true; return Promise.resolve(); },
    refreshStatus: () => Promise.resolve(),
    api: (m, p, b) => { calls.push([m, p, b]); return Promise.resolve(p === '/me/blocks' ? { blocks: [{ id: OTHER, display_name: '<b>Malo</b>', avatar: null }] } : {}); },
  };
  const s = sandbox(['src/ui/terms.js', 'src/online/moderation.js'], { SEQOnline, SEQProfile: {}, ...extra });
  return { ...s, calls, M: s.ctx.SEQModeration, T: s.ctx.SEQTerms, account };
}
const pending = () => status({ terms: { required: true, version: read('src/ui/terms.js').match(/var VERSION = '([^']+)'/)[1], accepted: false } });

test('invitación por enlace: mientras falta el nombre no se consulta ni se descarta', () => {
  for (const f of ['src/online/duel-invite-link.js', 'src/online/multi-invite-link.js']) {
    const src = read(f);
    assert.match(src, /SEQNamePrompt\.required\(\)\) return;/, f);
    assert.match(src, /e\.code === 'name_required'\)\) lsSet\(/, f);
  }
});

test('términos: la versión de la PWA es la que exige el Worker', () => {
  const worker = new URL('../../sir-edwards-quiz-backend/src/moderation.js', import.meta.url);
  const mine = read('src/ui/terms.js').match(/var VERSION = '([^']+)'/)[1];
  if (!fs.existsSync(worker)) return;
  assert.equal(mine, fs.readFileSync(worker, 'utf8').match(/export const TERMS_VERSION = '([^']+)'/)[1]);
});

test('términos: borrador señalado mientras lo sea, 16 años, sin medidas que no existen y sin innerHTML', () => {
  const src = read('src/ui/terms.js');
  assert.doesNotMatch(src, /innerHTML/);
  assert.equal(/Borrador pendiente de revisión legal ·/.test(src), /var VERSION = '[^']*borrador/.test(src), 'el rótulo va con la versión');
  assert.match(src, /16 años o más/);
  assert.match(src, /bloquearlo o denunciarlo/);
  assert.doesNotMatch(src, /retirar resultados|eliminar la cuenta de|⟦/);
  assert.match(src, /siredwardsquiz@gmail\.com/);
});

test('términos: el texto está a la vista antes de aceptar; la casilla empieza sin marcar y sin ella no se acepta', async () => {
  const t = app(pending());
  assert.equal(t.M.gate(), true);
  assert.equal(t.el('terms-modal').style.display, 'flex');
  assert.ok(t.el('terms-modal-body').childNodes.length > 10, 'texto pintado');
  assert.deepEqual([t.el('terms-modal-check').checked, t.el('terms-modal-ok').disabled, t.el('terms-modal-row').hidden], [false, true, false]);
  assert.equal(t.el('terms-modal-close').textContent, 'Ahora no');
  t.T.submit(); await tick();
  assert.deepEqual(t.calls, []);
  t.el('terms-modal-check').checked = true; t.T.toggle();
  assert.equal(t.el('terms-modal-ok').disabled, false);
  t.T.submit(); await tick(); await tick();
  assert.deepEqual(t.calls, [['accept']]);
  assert.equal(t.el('terms-modal').style.display, 'none');
  assert.equal(t.M.gate(), false);
});

test('términos: «Ahora no» no insiste al navegar, pero una acción que los exige vuelve a ofrecerlos', () => {
  const t = app(pending());
  t.M.onEnter('friends');
  t.T.close();
  t.M.onEnter('duels'); assert.equal(t.el('terms-modal').style.display, 'none');
  t.M.onApiError({ code: 'terms_required' }); assert.equal(t.el('terms-modal').style.display, 'flex');
});

test('términos: nunca durante una partida ni en la ficha, ni encima de la ventana del nombre; apagados, nada', () => {
  for (const screen of ['duel', 'multi', 'reto', 'mreto', 'profile', 'rankings']) {
    const t = app(pending());
    t.M.onEnter(screen);
    assert.equal(t.el('terms-modal').style.display, 'none', screen);
  }
  const t = app(pending());
  t.el('name-modal').style.display = 'flex';
  assert.equal(t.M.gate(), true);
  assert.equal(t.el('terms-modal').style.display, 'none');
  const off = app(status());
  assert.equal(off.M.gate(), false);
  off.M.onEnter('friends'); off.M.renderPrivacy();
  assert.equal(off.el('terms-modal').style.display, 'none');
  assert.doesNotMatch(off.el('seq-privacy-extra').innerHTML, /Términos/);
});

test('términos: al aceptar, introducción breve y texto completo a un toque; al leer, el texto directamente', () => {
  const t = app(pending());
  t.M.gate();
  assert.deepEqual([t.el('terms-modal-intro').hidden, t.el('terms-modal-more').hidden, t.el('terms-modal-body').hidden], [false, false, true]);
  t.T.more();
  assert.deepEqual([t.el('terms-modal-body').hidden, t.el('terms-modal-more').textContent], [false, 'Ocultar el texto completo']);
  t.T.more();
  assert.equal(t.el('terms-modal-body').hidden, true);
  t.T.close(); t.M.readTerms();
  assert.deepEqual([t.el('terms-modal-intro').hidden, t.el('terms-modal-more').hidden, t.el('terms-modal-body').hidden, t.el('terms-modal-row').hidden], [true, true, false, true]);
});

test('rankings sin aceptar: se consultan, con un aviso de que no se figura', () => {
  assert.match(app(pending()).M.rankingNote(), /No apareces en los rankings.*Leer y aceptar/);
  assert.equal(app(status()).M.rankingNote(), '');
  assert.match(read('src/online/duels-v21.js'), /SEQModeration\.rankingNote\(\)/);
});

test('bloqueados: plegado al entrar en Ajustes y con contador solo si hay alguno', async () => {
  const t = app();
  t.M.renderPrivacy();
  assert.match(t.el('seq-privacy-extra').innerHTML, /<summary>Jugadores bloqueados<\/summary>/);
  t.M.onSettings(); await tick();
  assert.match(t.el('seq-privacy-extra').innerHTML, /<details class="seq-manage seq-blocked" ontoggle="[^"]+"><summary>Jugadores bloqueados <span>\(1\)<\/span><\/summary>/);
  t.M.unblock(OTHER); await tick();
  assert.match(t.el('seq-privacy-extra').innerHTML, /<summary>Jugadores bloqueados<\/summary>/);
});

test('términos de otra versión: se informa y no se puede aceptar', () => {
  const t = app(status({ terms: { required: true, version: 'otra', accepted: false } }));
  t.M.gate();
  assert.deepEqual([t.el('terms-modal-row').hidden, t.el('terms-modal-ok').hidden], [true, true]);
  assert.match(t.el('terms-modal-error').textContent, /Los términos han cambiado/);
});

test('Worker anterior (sin moderación): ni bloqueados, ni fichas desde resultados, ni avisos', () => {
  const t = app(status({ moderation: false }));
  t.M.renderPrivacy();
  assert.equal(t.el('seq-privacy-extra').innerHTML, '');
  assert.equal(t.M.tap(OTHER), '');
  assert.equal(t.M.noticeHtml(), '');
});

test('nombres que abren ficha: nunca uno mismo ni una cuenta borrada', () => {
  const t = app();
  assert.match(t.M.tap(OTHER), /role="button" tabindex="0" data-seq-ficha onclick="SEQProfile\.open\('BBBBBBBBBB'\)"/);
  for (const id of [ME, 'U1234ABCDE', '', null, "x');alert(1)//"]) assert.equal(t.M.tap(id), '', String(id));
});

test('cuenta sancionada: aviso con fecha o sin ella, y desaparece al caducar', () => {
  const s = status({ restricted_until: Date.now() + 86_400_000 });
  const t = app(s);
  assert.match(t.M.noticeText(), /funciones sociales limitadas hasta el .+siredwardsquiz@gmail\.com/);
  s.restricted_until = null; s.suspended_until = 9_999_999_999_999;
  assert.equal(t.M.noticeText(), 'Tu cuenta está suspendida. Para pedir una revisión escribe a siredwardsquiz@gmail.com.');
  s.suspended_until = Date.now() - 1;
  assert.equal(t.M.noticeText(), '');
});

test('bloqueados en Ajustes: se cargan al abrir, con el nombre escapado, y se desbloquean', async () => {
  const t = app();
  t.M.renderPrivacy();
  assert.match(t.el('seq-privacy-extra').innerHTML, /<summary>Jugadores bloqueados<\/summary>/);
  assert.deepEqual(t.calls, [], 'sin peticiones hasta abrirlo');
  t.M.toggleBlocked(true); await tick();
  assert.match(t.el('seq-blocked-body').innerHTML, /&lt;b&gt;Malo&lt;\/b&gt;.*Desbloquear/);
  t.M.unblock(OTHER); await tick();
  assert.deepEqual(t.calls.map((c) => c[1]), ['/me/blocks', `/players/${OTHER}/unblock`]);
  assert.match(t.el('seq-blocked-body').innerHTML, /No has bloqueado a nadie/);
});

// ------------------------------------------------------------------- Ficha ---
function profile(data, { enabled = true, screen = 'friends', id = null, isMulti = false } = {}) {
  const calls = [], opened = [], said = [];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = {
    esc, num: (v) => Number(v) || 0, player: (p) => ({ name: esc(p.display_name), avatar: '', id: p.id }), header: () => '',
    call: (m, p, b) => { calls.push([m, p, b]); return Promise.resolve(m === 'GET' ? data : {}); }, say: (m) => said.push(m), errText: (e) => e.code,
  };
  const SEQDuels = { _h: H, _state: () => ({ screen, id, isMulti }), open: (s, i) => opened.push([s, i]), rerender() {} };
  const s = sandbox(['src/online/player-profile.js'], { SEQDuels, SEQModeration: { enabled: () => enabled }, SEQOnline: { session: () => ({}) } });
  const F = s.ctx.SEQProfile;
  F.open(OTHER); F.load();
  return { F, calls, opened, said, html: () => F.render() };
}
const full = (over = {}) => ({ id: OTHER, display_name: 'Beto', avatar: null, xp: 0, amistad: { estado: 'amigos', friendship_id: 'FFFFFFFFFF' }, progreso: null, pvp: null, multi: null, cara_a_cara: null, records: null, ...over });

test('ficha: menú discreto de tres puntos; sin moderación o en la propia ficha no aparece', async () => {
  const t = profile(full()); await tick();
  assert.match(t.html(), /class="seq-pf-more" aria-label="Más opciones"/);
  assert.doesNotMatch(t.html(), />Denunciar</);
  t.F.panel('menu');
  assert.match(t.html(), />Denunciar<\/button>.*>Bloquear<\/button>/);
  assert.doesNotMatch(t.html(), /Eliminar amigo/, 'con el menú abierto no se mezclan las acciones de amistad');
  t.F.panel('menu');
  assert.match(t.html(), /Eliminar amigo/);
  for (const o of [profile(full(), { enabled: false }), profile(full({ amistad: { estado: 'yo' } }))]) { await tick(); assert.doesNotMatch(o.html(), /seq-pf-more/); }
});

test('ficha: denunciar exige un motivo, no tiene texto libre y puede bloquear a la vez', async () => {
  const t = profile(full()); await tick();
  t.F.panel('menu'); t.F.panel('report');
  const h = t.html();
  for (const m of ['Nombre inapropiado', 'Acoso', 'Suplantación', 'Trampas', 'Otros', 'Bloquear también']) assert.ok(h.includes(m), m);
  assert.doesNotMatch(h, /<textarea|type="text"/);
  assert.match(h, /id="seq-pf-send" disabled/);
  t.F.report();
  assert.equal(t.calls.filter((c) => c[0] === 'POST').length, 0);
  t.F.pickReason('acoso'); t.F.alsoBlock(true); t.F.report(); await tick(); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(t.calls.filter((c) => c[0] === 'POST'))), [['POST', `/players/${OTHER}/report`, { motivo: 'acoso' }], ['POST', `/players/${OTHER}/block`, null]]);
  assert.equal(t.said.at(-1), 'Denuncia enviada y jugador bloqueado.');
});

test('ficha: bloquear pide confirmación; la ficha reducida ofrece desbloquear solo a quien bloqueó', async () => {
  const t = profile(full()); await tick();
  t.F.panel('menu'); t.F.panel('block');
  assert.match(t.html(), /¿Bloquear a este jugador\?/);
  assert.equal(t.calls.filter((c) => c[0] === 'POST').length, 0);
  t.F.block(); await tick();
  assert.equal(t.calls.find((c) => c[0] === 'POST')[1], `/players/${OTHER}/block`);

  const limited = (bloqueado) => profile({ id: OTHER, display_name: 'Beto', avatar: null, limitada: true, bloqueado, amistad: { estado: 'no_disponible' } });
  const mine = limited(true); await tick();
  assert.match(mine.html(), /Has bloqueado a este jugador.*Desbloquear/);
  assert.doesNotMatch(mine.html(), /Récords|Historial de duelos|NIVEL/);
  mine.F.panel('menu');
  assert.match(mine.html(), />Denunciar<\/button>.*>Desbloquear<\/button>/);
  const theirs = limited(false); await tick();
  assert.doesNotMatch(theirs.html(), /bloqueado|Desbloquear|solicitud/i);
  assert.match(theirs.html(), /seq-pf-more/);
});

test('ficha abierta desde una partida: «Volver» regresa a esa misma partida', async () => {
  for (const [screen, isMulti, expected] of [['duel', false, 'duel'], ['multi', false, 'multi'], ['reto', false, 'reto'], ['reto', true, 'mreto']]) {
    const t = profile(full(), { screen, isMulti, id: 'MMMMMMMMMM' });
    t.F.back();
    assert.deepEqual(t.opened.at(-1), [expected, 'MMMMMMMMMM']);
  }
  const f = profile(full(), { screen: 'friends' });
  f.F.back();
  assert.deepEqual(f.opened.at(-1), ['friends', undefined]);
});
