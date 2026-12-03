// Enlace de distribución configurable (src/share/share-link.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const R = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PLAY = 'https://play.google.com/apps/testing/com.siredwardsquiz';

function load(reply) {
  const mem = new Map();
  const calls = [];
  const window = {
    SEQ_ONLINE_CONFIG: { API_BASE_URL: 'https://api.example' },
    localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) },
    fetch: async (u) => { calls.push(u); return reply.next(); },
  };
  vm.runInNewContext(R('src/share/share-link.js'), { window });
  return { link: window.SEQShareLink, calls, window, mem };
}
const ok = (body) => ({ ok: true, json: async () => body });

test('sin configurar se comparte la página de instalación; con enlace del Worker, el de Play; al retirarlo, vuelve', async () => {
  const reply = { next: () => ok({ share_url: PLAY }) };
  const { link, calls } = load(reply);
  assert.match(link.url(), /\/instalar\.html$/);
  await link.refresh();
  assert.equal(calls[0], 'https://api.example/config');
  assert.equal(link.url(), PLAY);
  reply.next = () => { throw new Error('sin red'); };
  await link.refresh();
  assert.equal(link.url(), PLAY, 'un fallo no borra lo guardado');
  reply.next = () => ({ ok: false });
  await link.refresh();
  assert.equal(link.url(), PLAY, 'un Worker sin /config no borra lo guardado');
  reply.next = () => ok({ share_url: null });
  await link.refresh();
  assert.equal(link.url(), link.DEFAULT);
});

test('un enlace ajeno nunca se usa, venga del Worker o del almacenamiento', async () => {
  const { link, mem } = load({ next: () => ok({ share_url: 'https://evil.example/' }) });
  await link.refresh();
  assert.equal(link.url(), link.DEFAULT);
  mem.set(link.KEY, 'javascript:alert(1)');
  assert.equal(link.url(), link.DEFAULT);
});

test('invitar y compartir resultado usan el enlace; Duelos, Retos y amistad no; instalar.html sigue igual', () => {
  const html = R('index.html');
  assert.match(html, /src\/share\/share-link\.js\?v=\d+/);
  assert.match(R('sw.js'), /'\.\/src\/share\/share-link\.js'/);
  for (const f of ['src/share/invite.js', 'src/share/share-card.js']) assert.match(R(f), /SEQShareLink\.url\(\)/);
  for (const f of ['src/online/duel-invite-link.js', 'src/online/multi-invite-link.js', 'src/online/duel-invites.js', 'src/online/duels.js']) assert.doesNotMatch(R(f), /SEQShareLink/);
  assert.doesNotMatch(R('instalar.html'), /share-link/);
});
