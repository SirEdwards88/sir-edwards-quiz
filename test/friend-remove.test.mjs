// Ficha y menú ⋮: «Eliminar amigo» vive en el menú (no hay botón suelto), solo para quien ya es amigo y con confirmación.
// El comportamiento del menú se prueba en test/player-menu.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/online/player-profile.js', import.meta.url), 'utf8');

test('la ficha ya no pinta un botón «Eliminar amigo» y conserva el indicador de amistad', () => {
  assert.ok(!/>Eliminar amigo<|seq-pf-quit|SEQProfile\.remove/.test(src));
  assert.match(src, /seq-pf-chip seq-pf-ok[^\n]*Amigos</);
  assert.match(src, /fid: a\.estado === 'amigos' \? safeId\(a\.friendship_id\) : ''/);
});

test('la ficha no ofrece retar a duelo ni a reto: eso se hace desde Amigos (con la comprobación de «en línea»)', () => {
  assert.ok(!/SEQDuels\.quick/.test(src));
});

test('récords en la ficha: «Lucidez Mental» con el modo desbloqueado; si no, «Modo secreto» con «???» (como los logros secretos), sin puntuación', () => {
  assert.match(src, /r\.lucidez \? \(lucOk \? extra\('Lucidez Mental', dash\(r\.lucidez, '\/30'\)/);
  assert.match(src, /extra\('Modo secreto', '\?\?\?', modeImg\('secreto'\), ''\)/);
  assert.ok(!/extra\('Modo secreto', dash/.test(src), 'no se filtra la puntuación');
});
