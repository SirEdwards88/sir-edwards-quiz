// SirEdwards Quiz 1.0 — enlace para compartir la aplicación («Invitar a un amigo» y compartir resultados).
//
// El Worker puede indicar en GET /config el enlace de Google Play; mientras no lo haga (o no haya red la primera vez) se usa
// la página de instalación de la PWA. Se pide al cargar y se recuerda, porque el menú de compartir exige el enlace al instante.
// No interviene en las invitaciones de amistad, Duelos ni Retos. Script clásico: expone window.SEQShareLink.

(function (root) {
  'use strict';

  var KEY = 'siredwards_quiz_share_url';
  var DEFAULT = 'https://siredwards88.github.io/sir-edwards-quiz/instalar.html';
  // La misma lista que el Worker: solo la ficha o las pruebas de Play de este paquete.
  var ALLOWED = /^https:\/\/play\.google\.com\/(apps\/testing\/com\.siredwardsquiz|apps\/internaltest\/\d+|store\/apps\/details\?id=com\.siredwardsquiz)$/;

  function url() {
    try { var v = root.localStorage.getItem(KEY); if (v && ALLOWED.test(v)) return v; } catch (e) {}
    return DEFAULT;
  }

  // Respuesta válida: se guarda el enlace, o se olvida si ya no hay. Error o respuesta rara: se conserva lo que hubiera.
  function refresh() {
    var api = String((root.SEQ_ONLINE_CONFIG || {}).API_BASE_URL || '').replace(/\/+$/, '');
    if (!api || typeof root.fetch !== 'function') return Promise.resolve();
    return root.fetch(api + '/config', { credentials: 'omit', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !('share_url' in d)) return;
        if (typeof d.share_url === 'string' && ALLOWED.test(d.share_url)) root.localStorage.setItem(KEY, d.share_url);
        else root.localStorage.removeItem(KEY);
      })
      .catch(function () {});
  }

  root.SEQShareLink = { url: url, refresh: refresh, DEFAULT: DEFAULT, KEY: KEY };
  if (typeof document !== 'undefined') refresh();
})(typeof window !== 'undefined' ? window : globalThis);
