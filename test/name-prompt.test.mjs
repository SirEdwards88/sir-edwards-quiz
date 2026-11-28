// 2.2 — Pregunta del nombre: validación, nombre genérico y encaje en el flujo de entrada.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read('src/ui/name-prompt.js').replace(/^const /m, 'var ') + ';\n' + read('src/data/encargos-intro-phrases.js').replace(/^const /m, 'var ') + '\n' + read('src/utils/encargos-intro-core.js').replace(/^const /m, 'var '), ctx);
const NP = ctx.SEQNamePrompt, CORE = ctx.SEQEncargosIntroCore;

test('el nombre genérico del servidor se reconoce (con y sin sufijo) y los demás no', () => {
  for (const n of ['Jugador', 'jugador', 'Jugador-a1b2', 'jugador-9z8y', '', '  ', null]) assert.equal(NP.isDefaultName(n), true, String(n));
  for (const n of ['Edwards', 'Jugadora', 'Jugador Uno', 'Ana']) assert.equal(NP.isDefaultName(n), false, n);
});

test('validate: acepta nombres normales y limpia espacios', () => {
  assert.deepEqual({ ...NP.validate('  Ana   María ') }, { ok: true, name: 'Ana María' });
  assert.equal(NP.validate('Sir Edwards').ok, true);
  assert.equal(NP.validate('Zoë').ok, true);
});

test('validate: rechaza vacío, inicial suelta, demasiado largo, sin letras, direcciones/símbolos y el nombre por defecto', () => {
  for (const n of ['', '   ', 'A', 'x'.repeat(17), '1234', '@ana', 'ana@correo.com', 'www.ejemplo.es', '<b>Ana</b>', 'a/b', 'Jugador', 'Jugador-ab12']) {
    const r = NP.validate(n); assert.equal(r.ok, false, n); assert.ok(r.msg && r.msg.length > 5, n);
  }
});

// ------------------------------------------------------- A3.2c: nombre obligatorio ---
function flow({ name = 'Jugador-ab12', account = {}, online = true, playing = false } = {}) {
  const els = {}, log = [];
  const el = (id) => (els[id] ||= { id, style: { display: 'none' }, hidden: false, value: '', textContent: '', disabled: false, focus() {}, querySelector: () => null, getAttribute: () => null, setAttribute() {}, classList: { add() {}, remove() {} } });
  const state = { session: { display_name: name, account }, online, playing };
  const c = {
    document: { getElementById: el, body: { classList: { contains: () => state.playing } } }, navigator: { get onLine() { return state.online; } }, setTimeout: (f) => f(), Date, Promise,
    SEQOnline: { session: () => state.session, setDisplayName: (n) => { log.push(['name', n]); state.session.display_name = n; return Promise.resolve(); }, signOut: () => log.push(['signOut']) },
  };
  c.window = c; vm.createContext(c);
  vm.runInContext(read('src/ui/name-prompt.js').replace(/^const /m, 'var '), c);
  let continued = 0;
  return { P: c.SEQNamePrompt, el, state, log, open: () => el('name-modal').style.display === 'flex', ask: () => c.SEQNamePrompt.maybeAsk(() => continued++), continued: () => continued };
}

test('obligatorio: no hay «Ahora no»; se ofrece cerrar sesión y no se asigna ningún nombre', () => {
  const html = read('index.html'), modal = html.slice(html.indexOf('id="name-modal"'), html.indexOf('Modal de "novedades'));
  assert.doesNotMatch(modal, /Ahora no|id="name-skip"|name-terms|checkbox|Aspirante/);
  assert.match(modal, /onclick="SEQNamePrompt\.signOut\(\)">Cerrar sesión</);
  assert.equal(NP.skip, undefined);
  const t = flow(); t.ask();
  assert.deepEqual([t.open(), t.continued(), t.el('name-input').value, t.log], [true, 0, '', []]);
  t.P.submit();
  assert.deepEqual([t.open(), t.log], [true, []], 'vacío: no se guarda ni se cierra');
});

test('con un nombre válido se guarda y se continúa; quien ya tiene nombre no ve la ventana', async () => {
  const t = flow(); t.ask(); t.el('name-input').value = '  Marta '; t.P.submit();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(t.log, [['name', 'Marta']]);
  const old = flow({ name: 'Un nombre antiguo y muy largo' }); old.ask();
  assert.deepEqual([old.open(), old.continued()], [false, 1]);
});

test('no se pide a una cuenta sancionada ni sin conexión; al volver la conexión sí, pero nunca en plena partida', () => {
  for (const o of [{ account: { restricted_until: Date.now() + 1000 } }, { account: { suspended_until: Date.now() + 1000 } }, { online: false }]) {
    const t = flow(o); t.ask();
    assert.deepEqual([t.open(), t.continued()], [false, 1], JSON.stringify(o));
  }
  const t = flow({ online: false }); t.ask();
  t.state.online = true; t.state.playing = true; t.P.sync(); assert.equal(t.open(), false);
  t.state.playing = false; t.P.sync(); assert.equal(t.open(), true);
});

test('cerrar sesión: la ventana se retira cuando la sesión se cierra y vuelve a pedirse al entrar otra cuenta sin nombre', () => {
  const t = flow(); t.ask(); t.P.signOut();
  assert.deepEqual([t.log, t.open()], [[['signOut']], true], 'si se cancela la confirmación, sigue ahí');
  t.state.session = null; t.P.sync();
  assert.deepEqual([t.open(), t.continued()], [false, 0]);
  t.state.session = { display_name: 'Jugador-zz99', account: {} }; t.P.sync();
  assert.equal(t.open(), true);
  t.state.session.display_name = 'Marta'; t.P.sync();
  assert.deepEqual([t.open(), t.continued()], [false, 1]);
});

test('Sir Edwards no se dirige al jugador por el nombre genérico «Jugador-xxxx»', () => {
  assert.equal(CORE.cleanName('Jugador-ab12'), null);
  assert.equal(CORE.cleanName('Jugador'), null);
  assert.equal(CORE.cleanName('Marta'), 'Marta');
});

test('encaje: modal accesible, módulo enlazado y en el modo sin conexión, y la pregunta va tras la cuenta', () => {
  const html = read('index.html');
  assert.match(html, /<div id="name-modal" class="modal-overlay"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="name-title"/);
  assert.match(html, /<script src="src\/ui\/name-prompt\.js\?v=\d+"><\/script>/);
  assert.ok(!/id="name-modal"[^>]*data-modal-esc/.test(html), 'no debe cerrarse con Escape');
  assert.match(read('sw.js'), /'\.\/src\/ui\/name-prompt\.js'/);
  const intro = read('src/ui/intro.js');
  assert.match(intro, /function askName/); assert.match(intro, /SEQNamePrompt\.maybeAsk/);
  assert.match(read('src/online/online.js'), /setDisplayName: function/);
  assert.ok(!/lucidez/i.test(html.slice(html.indexOf('id="name-modal"'), html.indexOf('Modal de "novedades'))), 'sin nombrar el modo secreto');
});
