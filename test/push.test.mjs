// 2.3 — Avisos push en la PWA: lógica pura, service worker y cableado (todo apagado salvo que el servidor lo active).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ctx = { document: { addEventListener() {}, getElementById() { return null; }, readyState: 'complete' }, setTimeout() { return 0; }, setInterval() { return 0; }, navigator: {}, location: { hash: '' }, atob, btoa, Uint8Array };
ctx.addEventListener = () => {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read('src/online/push.js'), ctx);
const C = ctx.SEQPush.core;

test('urlKey decodifica base64url; linkId solo acepta IDs válidos; tzMinutes es al este de UTC', () => {
  assert.equal(Array.from(C.urlKey('AQID')).join(','), '1,2,3');
  assert.equal(Array.from(C.urlKey('-_8')).join(','), '251,255');
  assert.equal(C.linkId('#reto=ABCDEFGHJK'), 'ABCDEFGHJK');
  assert.equal(C.linkId('#reto=abc'), null);
  assert.equal(C.linkId('#reto=ABCDEFGHJK<script>'), 'ABCDEFGHJK');
  assert.equal(C.linkId(''), null);
  assert.equal(C.tzMinutes({ getTimezoneOffset: () => -120 }), 120);
});

test('sin soporte o sin features.push no hay ajuste (apagado por defecto)', () => {
  assert.doesNotThrow(() => ctx.SEQPush.paint());
});

test('service worker: manejadores push y notificationclick, sin duplicar con la app a la vista', () => {
  const sw = read('sw.js');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(sw, /visibilityState === 'visible'/);
  assert.match(sw, /openWindow\('\.\/' \+ seqHash\(t\)\)/);
  assert.match(sw, /\(reto\|duel\|multi\|mreto\)=/);
  assert.match(sw, /'\.\/src\/online\/push\.js'/);
});

test('cableado: script en index.html con la versión vigente, grupo en Ajustes oculto por defecto; la oferta vive en su módulo y push.js no la abre', () => {
  const html = read('index.html'), ver = /CACHE_VERSION = (\d+)/.exec(read('sw.js'))[1];
  assert.ok(html.includes('src/online/push.js?v=' + ver));
  assert.match(html, /id="push-group" style="display:none;"/);
  assert.ok(!/SEQPush\.offer/.test(read('src/online/duels.js')) && !/SEQPushOffer\.onDuelos|push-offer-modal/.test(read('src/online/push.js')));
  assert.ok(html.includes('src/online/push-offer.js?v=' + ver));
  assert.ok(!/siredwards_quiz_v1_0_data/.test(read('src/online/push.js')), 'no toca la clave de datos');
});

test('la capa online conserva el flag push del servidor (si lo descarta, la tarjeta de Avisos nunca aparece)', () => {
  const src = read('src/online/online.js');
  const m = /function normFeatures\(f\) \{([\s\S]*?)\n  \}/.exec(src);
  assert.ok(m, 'normFeatures existe');
  const normFeatures = new Function('f', m[1]);
  assert.equal(normFeatures({ push: true }).push, true);
  assert.equal(normFeatures({ push: 'true' }).push, false);   // fail-closed: solo `true` exacto
  assert.equal(normFeatures().push, false);
  assert.equal(normFeatures({ ranking: true }).ranking, true);
});
