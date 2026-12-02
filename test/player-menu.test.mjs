// Menú ⋮ de un jugador (src/online/player-menu.js): opciones según el contexto, confirmaciones, denuncia y llamadas al Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ME = 'AAAAAAAAAA', OTHER = 'BBBBBBBBBB', FID = 'FFFFFFFFFF';
const tick = () => new Promise((r) => setTimeout(r, 0));

function load({ moderation = true, profile = true, fail = {} } = {}) {
  const calls = [], toasts = [], confirms = [], changes = [], viewed = [], els = {};
  const el = (id) => ({ id, style: { display: 'none' }, innerHTML: '', textContent: '', disabled: false, firstChild: null, setAttribute() {}, addEventListener() {}, querySelectorAll: () => [] });
  const document = { getElementById: (id) => (els[id] ||= el(id)), createElement: () => el(''), body: { appendChild() {} }, addEventListener() {}, activeElement: null };
  const H = { call: (m, p, b) => { calls.push([m, p, b]); const key = p.split('/').pop(); return fail[key] ? Promise.reject({ code: fail[key] }) : Promise.resolve({}); }, errText: (e) => 'error:' + e.code, say() {} };
  const c = {
    console, document, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
    SEQOnline: { session: () => ({ id: ME }) }, SEQModeration: { enabled: () => moderation },
    SEQDuels: { _h: H, playerChanged: (id, a) => changes.push([id, a]) },
    showInfoToast: (m) => toasts.push(m), showAppConfirm: (o) => confirms.push(o),
  };
  if (profile) c.SEQProfile = { open: (id) => viewed.push(id) };
  c.window = c; vm.createContext(c);
  vm.runInContext(read('src/online/player-menu.js'), c);
  const P = c.SEQPlayerMenu;
  const btn = (html) => ({ dataset: Object.fromEntries([...html.matchAll(/data-pm-([a-z]+)="([^"]*)"/g)].map((m) => ['pm' + m[1][0].toUpperCase() + m[1].slice(1), m[2]])), setAttribute() {}, getBoundingClientRect: () => ({ right: 0, top: 0, bottom: 0 }) });
  const openFor = (p) => { const html = P.button(p); P.open(btn(html)); return els['seq-pm'].innerHTML; };
  return { P, calls, toasts, confirms, changes, viewed, els, openFor };
}
const labels = (html) => [...html.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
const friend = { id: OTHER, name: 'Beto', fid: FID, view: true };

test('opciones según el contexto, con separador antes de las de seguridad', () => {
  const t = load();
  const h = t.openFor(friend);
  assert.deepEqual(labels(h), ['Ver ficha de jugador', 'Eliminar amigo', 'Denunciar jugador', 'Bloquear jugador']);
  assert.match(h, /Eliminar amigo<\/span><\/button><div class="seq-pm-sep" role="separator">/);
  assert.equal((h.match(/seq-pm-warn/g) || []).length, 2);
  assert.match(h, /role="menu"/); assert.match(h, /data-autofocus/); assert.match(h, /data-modal-cancel/);
  assert.deepEqual(labels(t.openFor({ id: OTHER, name: 'Beto', view: true })), ['Ver ficha de jugador', 'Denunciar jugador', 'Bloquear jugador'], 'sin amistad no se ofrece eliminar');
  assert.deepEqual(labels(t.openFor({ id: OTHER, name: 'Beto', fid: FID })), ['Eliminar amigo', 'Denunciar jugador', 'Bloquear jugador'], 'en la ficha no se ofrece «Ver ficha»');
  assert.deepEqual(labels(t.openFor({ id: OTHER, name: 'Beto', blocked: true })), ['Denunciar jugador', 'Desbloquear jugador']);
  assert.deepEqual(labels(load({ moderation: false }).openFor(friend)), ['Ver ficha de jugador', 'Eliminar amigo'], 'Worker sin moderación: nada de denunciar ni bloquear');
});

test('sin botón: uno mismo, cuentas borradas, ids raros o nada que ofrecer', () => {
  const { P } = load();
  for (const id of [ME, 'UBCDEFGHJK', '', 'x', "BBBBBBBBB'", null]) assert.equal(P.button({ id, name: 'X', view: true }), '', String(id));
  assert.equal(load({ moderation: false, profile: false }).P.button({ id: OTHER, name: 'X', view: true }), '');
  assert.match(P.button(friend), /^<button type="button" class="seq-pm-btn" aria-haspopup="menu" aria-label="Acciones sobre Beto"/);
  assert.match(P.button(friend), /event\.stopPropagation\(\)/, 'no activa la fila que lo contiene');
});

test('los nombres hostiles se escapan en el botón, el menú y el diálogo', () => {
  const t = load();
  const name = '<img src=x onerror=alert(1)>"\'';
  const b = t.P.button({ id: OTHER, name, view: true });
  assert.ok(!b.includes('<img') && b.includes('&lt;img') && b.includes('&quot;') && b.includes('&#39;'));
  t.P.openReport({ id: OTHER, name });
  assert.ok(!t.els['seq-report'].innerHTML.includes('<img src=x'));
});

test('ver ficha no pide confirmación; eliminar y bloquear sí, y solo entonces llaman al servidor', async () => {
  const t = load();
  t.openFor(friend); t.P.act('view');
  assert.deepEqual(t.viewed, [OTHER]);
  t.openFor(friend); t.P.act('remove');
  t.openFor(friend); t.P.act('block');
  assert.equal(t.calls.length, 0);
  assert.deepEqual(t.confirms.map((c) => [c.title, c.confirmLabel]), [['¿Eliminar amigo?', 'Eliminar'], ['¿Bloquear a Beto?', 'Bloquear']]);
  t.confirms[0].onConfirm(); await tick();
  t.confirms[1].onConfirm(); await tick();
  assert.deepEqual(t.calls.map((c) => c.slice(0, 2)), [['POST', '/friends/' + FID + '/remove'], ['POST', '/players/' + OTHER + '/block']]);
  assert.deepEqual(t.changes, [[OTHER, 'remove'], [OTHER, 'block']]);
  assert.deepEqual(t.toasts, ['Ya no sois amigos.', 'Jugador bloqueado.']);
});

test('menú cerrado: una acción suelta no hace nada', () => {
  const t = load();
  t.openFor(friend); t.P.close(); t.P.act('block');
  assert.equal(t.confirms.length, 0);
});

test('denunciar: exige motivo, sin texto libre, privada, y puede bloquear a la vez', async () => {
  const t = load();
  t.openFor(friend); t.P.act('report');
  const h = t.els['seq-report'].innerHTML;
  for (const m of ['Nombre inapropiado', 'Acoso', 'Suplantación', 'Trampas', 'Otros', 'Bloquear también', 'no sabrá quién la envió']) assert.ok(h.includes(m), m);
  assert.doesNotMatch(h, /<textarea|type="text"/);
  assert.match(h, /id="seq-pf-send" disabled/);
  assert.equal(t.els['seq-report'].style.display, 'flex');
  t.P.report(); assert.equal(t.calls.length, 0, 'sin motivo no se envía');
  t.P.pickReason('acoso'); t.P.alsoBlock(true); t.P.report(); t.P.report(); await tick(); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(t.calls)).map((c) => c.slice(0, 2)), [['POST', '/players/' + OTHER + '/report'], ['POST', '/players/' + OTHER + '/block']], 'un doble toque no duplica');
  assert.equal(t.calls[0][2].motivo, 'acoso');
  assert.equal(t.els['seq-report'].style.display, 'none');
  assert.deepEqual(t.toasts, ['Denuncia enviada y jugador bloqueado.']);
  assert.deepEqual(t.changes, [[OTHER, 'block']]);
});

test('denunciar: si el servidor la rechaza, el diálogo sigue abierto con el motivo y lo explica', async () => {
  const t = load({ fail: { report: 'too_many_reports' } });
  t.P.openReport({ id: OTHER, name: 'Beto' }); t.P.pickReason('otros'); t.P.report(); await tick();
  assert.equal(t.els['seq-report'].style.display, 'flex');
  assert.equal(t.els['seq-report-err'].textContent, 'error:too_many_reports');
  assert.equal(t.els['seq-pf-send'].disabled, false);
});

test('el menú está en amigos, búsqueda, solicitudes, elección de rival e invitaciones; el archivo se carga y se cachea', () => {
  const d = read('src/online/duels.js');
  assert.equal((d.match(/menu\(x\.player\)/g) || []).length, 2, 'recibidas y enviadas');
  assert.match(d, /menu\(x\) \+ '<\/div><\/div>'/, 'búsqueda');
  assert.match(d, /b \+ menu\(x\.player, \{ fid: x\.friendship_id \}\)/, 'amigos');
  assert.equal((d.match(/return pickRow\(/g) || []).length, 3, 'elegir rival: en línea, sin conexión y retos');
  assert.equal((read('src/online/multi-duels.js').match(/H\.menu\(f\.player/g) || []).length, 2);
  assert.match(read('src/online/duel-invites.js'), /H\.menu\(f\.player/);
  assert.match(read('index.html'), /src\/online\/player-menu\.js/);
  assert.match(read('sw.js'), /'\.\/src\/online\/player-menu\.js'/);
  assert.match(read('styles/online.css'), /\.seq-pm-btn::before \{ content: ''; position: absolute; inset: -6px; \}/, 'superficie táctil ampliada');
});
