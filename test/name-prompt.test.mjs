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
function flow({ name = 'Jugador-ab12', account = {}, online = true, playing = false, fail = {} } = {}) {
  const els = {}, log = [];
  const el = (id) => (els[id] ||= { id, style: { display: 'none' }, hidden: false, value: '', textContent: '', checked: false, disabled: false, focus() {}, querySelector: () => null, getAttribute: () => null, setAttribute() {}, classList: { add() {}, remove() {} } });
  const state = { session: { display_name: name, account }, online, playing };
  const c = {
    document: { getElementById: el, body: { classList: { contains: () => state.playing } } }, navigator: { get onLine() { return state.online; } }, setTimeout: (f) => f(), Date, Promise,
    SEQOnline: {
      session: () => state.session, signOut: () => log.push(['signOut']),
      setDisplayName: (n) => { log.push(['name', n]); if (fail.name) return Promise.reject({ code: fail.name }); state.session.display_name = n; return Promise.resolve(); },
      acceptTerms: () => { log.push(['accept']); if (fail.accept) return Promise.reject({ code: fail.accept }); state.session.account.terms.accepted = true; return Promise.resolve(); },
    },
    SEQTerms: { open: (o) => log.push(['read', o === undefined]) }, SEQModeration: { resume: () => log.push(['resume']) },
  };
  c.window = c; vm.createContext(c);
  vm.runInContext(read('src/ui/name-prompt.js').replace(/^const /m, 'var '), c);
  let continued = 0;
  return { P: c.SEQNamePrompt, el, state, log, open: () => el('name-modal').style.display === 'flex', ask: () => c.SEQNamePrompt.maybeAsk(() => continued++), continued: () => continued };
}

test('obligatorio: no hay «Ahora no»; se ofrece cerrar sesión, no se asigna ningún nombre y sin términos pendientes no hay casilla', () => {
  const html = read('index.html'), modal = html.slice(html.indexOf('id="name-modal"'), html.indexOf('Modal de "novedades'));
  assert.doesNotMatch(modal, /Ahora no|Seguir sin nombre|Aspirante/);
  assert.equal(NP.later, undefined);
  assert.match(modal, /type="checkbox" id="name-terms-check"><span>He leído y acepto las condiciones de uso\. Tengo 16 años o más\.</);
  assert.doesNotMatch(modal, /id="name-terms-check"[^>]*checked/, 'sin marcar');
  assert.match(modal, /onclick="SEQNamePrompt\.signOut\(\)">Cerrar sesión</);
  assert.match(modal, /<div id="name-terms" class="name-terms" hidden>/);
  const t = flow(); t.ask();
  assert.equal(t.el('name-terms').hidden, true);
  assert.deepEqual([t.open(), t.continued(), t.el('name-input').value, t.log], [true, 0, '', []]);
  t.P.submit();
  assert.deepEqual([t.open(), t.log], [true, []], 'vacío: no se guarda ni se cierra');
});

test('con un nombre válido se guarda y se continúa; quien ya tiene nombre no ve la ventana', async () => {
  const t = flow(); t.ask(); t.el('name-input').value = '  Marta '; t.P.submit();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(t.log, [['name', 'Marta'], ['resume']], 'guardado y retomado lo que esperaba');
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

// ------------------------------------------------------- El nombre es contenido: términos antes de publicarlo ---
const pendingTerms = () => ({ terms: { required: true, accepted: false, version: 'v' } });
const wait = () => new Promise((r) => setImmediate(r));

test('términos pendientes: sin marcar la casilla no viaja nada; al marcarla se acepta ANTES de guardar el nombre, en un solo paso', async () => {
  const t = flow({ account: pendingTerms() }); t.ask();
  assert.deepEqual([t.open(), t.el('name-terms').hidden, t.el('name-terms-check').checked], [true, false, false], 'casilla visible y sin marcar');
  t.el('name-input').value = 'Marta'; t.P.submit(); await wait();
  assert.deepEqual(t.log, [], 'ni aceptación ni nombre');
  assert.match(t.el('name-error').textContent, /Marca la casilla/);
  t.el('name-terms-check').checked = true; t.P.submit(); await wait(); await wait();
  assert.deepEqual(t.log, [['accept'], ['name', 'Marta'], ['resume']]);
  assert.deepEqual([t.open(), t.continued()], [false, 1]);
});

test('términos: si la aceptación falla, el nombre no se envía; el texto completo se puede leer sin aceptar', async () => {
  const t = flow({ account: pendingTerms(), fail: { accept: 'terms_outdated' } }); t.ask();
  t.P.readTerms();
  assert.deepEqual(t.log, [['read', true]], 'solo lectura: sin función de aceptar');
  t.el('name-input').value = 'Marta'; t.el('name-terms-check').checked = true; t.P.submit(); await wait(); await wait();
  assert.deepEqual(t.log.slice(1), [['accept']]);
  assert.match(t.el('name-error').textContent, /han cambiado/);
  assert.equal(t.open(), true);
});

test('quien ya aceptó (o a quien no se le exigen) pone nombre sin casilla y sin volver a aceptar', async () => {
  for (const account of [{ terms: { required: true, accepted: true } }, { terms: { required: false, accepted: false } }]) {
    const t = flow({ account }); t.ask();
    assert.equal(t.el('name-terms').hidden, true);
    t.el('name-input').value = 'Marta'; t.P.submit(); await wait();
    assert.deepEqual(t.log.filter((x) => x[0] !== 'resume'), [['name', 'Marta']]);
  }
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
