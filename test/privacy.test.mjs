// Política de privacidad: módulo propio, enlazada desde Ajustes y desde la pantalla de acceso, disponible sin conexión.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('index.html'), sw = read('sw.js'), mod = read('src/ui/privacy.js');
const ctx = {}; vm.createContext(ctx); vm.runInContext(mod + ';this.P=SEQPrivacy;', ctx);

test('vive en src/ui/privacy.js, con su hoja, y entra en la caché sin conexión', () => {
  assert.match(html, /<script src="src\/ui\/privacy\.js(\?v=\d+)?"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="styles\/privacy\.css(\?v=\d+)?">/);
  assert.ok(sw.includes("'./src/ui/privacy.js'") && sw.includes("'./styles/privacy.css'"));
  assert.ok(!html.includes('Guardamos tu progreso y tu actividad online') || html.includes('SEQPrivacy.open()'));
});

test('enlazada desde Ajustes y desde la pantalla de acceso, y la Tab del muro la deja pasar', () => {
  assert.equal((html.match(/SEQPrivacy\.open\(\)/g) || []).length, 2);
  const gate = html.slice(html.indexOf('id="auth-gate"'), html.indexOf('</div>\n<script>', html.indexOf('id="auth-gate"')));
  assert.ok(gate.includes('SEQPrivacy.open()'), 'enlace en la pantalla de acceso');
  assert.ok(html.includes("getElementById('privacy-modal'); if (pm && pm.style.display === 'flex') return;"));
  assert.ok(!html.includes('Solo usamos tu cuenta para identificarte'), 'la frase antigua, que se quedaba corta, ya no está');
});

test('el resumen dice lo que el servidor guarda de verdad y da el contacto oficial', () => {
  const text = JSON.stringify(ctx.P.sections);
  assert.match(text, /No guardamos tu nombre, correo, foto ni contraseña de Google/);
  assert.match(text, /no es una anonimización/);
  assert.match(text, /16 años o más/);
  assert.match(text, /Eliminar mi cuenta online/);
  assert.ok(!/cifrad/.test(text), 'una huella con clave no se describe como cifrado');
  assert.equal(ctx.P.contact, 'siredwardsquiz@gmail.com');
  assert.ok(text.includes(ctx.P.contact));
  for (const f of [mod, read('src/ui/terms.js'), html, read('privacidad.html')]) assert.ok(!/eduardmartinez/.test(f), 'sin el correo antiguo');
});

// Web oficial (repositorio raíz, hermano de este): los textos del juego y los públicos no pueden divergir.
const root = new URL('../../siredwards88.github.io/', import.meta.url);
const web = { skip: !fs.existsSync(root) && 'sin el repositorio raíz al lado' };
const page = (f) => fs.readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');
const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\*\*/g, '').replace(/\s+/g, ' ').replace(/ ([.,;:)])/g, '$1').trim();

test('los enlaces del resumen llevan a páginas que existen, fuera del ámbito del juego', web, () => {
  assert.equal(ctx.P.links.length, 3);
  for (const l of ctx.P.links) {
    const u = new URL(l.href);
    assert.equal(u.origin, 'https://siredwards88.github.io');
    assert.ok(!u.pathname.startsWith('/sir-edwards-quiz/'), l.href);
    assert.ok(fs.existsSync(new URL('.' + u.pathname, root)), l.href);
  }
});

test('los términos del juego son los mismos que los públicos, con la misma versión', web, () => {
  const c = {}; vm.createContext(c); c.window = c; vm.runInContext(read('src/ui/terms.js') + ';this.T=SEQTerms;', c);
  const pub = page('terminos-quiz.html');
  const body = pub.slice(pub.indexOf('<h2>'), pub.indexOf('</main>'));
  const mine = c.T.sections.map((s) => [s.h, ...s.b.flat()].join(' ')).join(' ');
  assert.equal(plain(mine), plain(body));
  assert.ok(pub.includes('Versión ' + c.T.VERSION + ' '), 'misma versión');
});

test('los plazos del resumen son los de la política pública', web, () => {
  const policy = plain(page('privacidad-quiz.html'));
  for (const plazo of ['31 días', '12 meses', '7 días', '16 años o más']) {
    assert.ok(policy.includes(plazo) && JSON.stringify(ctx.P.sections).includes(plazo), plazo);
  }
});

test('la política antigua redirige a la portada de privacidad', () => {
  const old = read('privacidad.html');
  assert.match(old, /http-equiv="refresh" content="0; url=https:\/\/siredwards88\.github\.io\/privacidad\.html"/);
  assert.match(old, /<a href="https:\/\/siredwards88\.github\.io\/privacidad\.html">/);
});

test('responsable identificado y ningún hueco salvo la fecha de publicación', () => {
  assert.ok(JSON.stringify(ctx.P.sections).includes('Eduard Martínez Uribe') && read('src/ui/terms.js').includes('Eduard Martínez Uribe'));
  const files = [read('src/ui/privacy.js'), read('src/ui/terms.js')];
  if (!web.skip) for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) {
    const t = page(f); files.push(t);
    if (/^(privacidad|terminos)/.test(f)) assert.ok(t.includes('Eduard Martínez Uribe'), f);
  }
  for (const t of files) for (const hueco of t.match(/⟦[^⟧]*⟧/g) || []) assert.equal(hueco, '⟦FECHA DE PUBLICACIÓN⟧');
});

// Pendiente a propósito hasta publicar (backend: scripts/publish-legal.mjs): con un hueco ⟦…⟧ no se publica.
test('sin huecos ⟦…⟧ en los textos que se publican', { todo: 'la fecha se fija al publicar' }, () => {
  for (const f of ['src/ui/privacy.js', 'src/ui/terms.js']) assert.ok(!read(f).includes('⟦'), f);
  if (!web.skip) for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) assert.ok(!page(f).includes('⟦'), f);
});

test('los botones que cita la política existen en Ajustes', () => {
  assert.ok(read('src/online/online.js').includes('Eliminar mi cuenta online'));
});

test('el texto se pinta con textContent, sin innerHTML', () => {
  assert.ok(!/innerHTML\s*=/.test(mod));
});

test('si el almacenamiento local falla, se avisa una vez por racha (y se rearma al volver a guardar)', () => {
  const a = html.indexOf('function saveStore('); const body = html.slice(a, html.indexOf('\n}\n', a));
  assert.ok(body.includes('storageFailWarned = false;') && body.includes('if (!storageFailWarned) {') && body.includes('showInfoToast('));
  const ctx2 = { msgs: [], fail: true, storageFailWarned: false, store: {}, answerStreak: 0, saveCurrentGame() {}, updateBadges() {}, updateStreakDisplay() {}, updateResumeButton() {},
    localStorage: { setItem() { if (ctx2.fail) throw new Error('quota'); } }, console: { warn() {} }, showInfoToast(m) { ctx2.msgs.push(m); } };
  vm.createContext(ctx2);
  vm.runInContext('let storageFailWarned = false;' + html.slice(a, html.indexOf('\n}\n', a) + 3) + ';this.save=saveStore;', ctx2);
  ctx2.save(); ctx2.save(); assert.equal(ctx2.msgs.length, 1, 'un solo aviso mientras siga fallando');
  ctx2.fail = false; ctx2.save(); ctx2.fail = true; ctx2.save(); assert.equal(ctx2.msgs.length, 2, 'se vuelve a avisar tras una racha buena');
});
