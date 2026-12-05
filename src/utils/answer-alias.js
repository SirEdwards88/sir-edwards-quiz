// 2.2 — Respuestas escritas con alias (Lucidez Mental, Enigma Final y Retos corregidos por el servidor).
// Una pregunta puede llevar `alias: [...]` con otras formas de escribir la misma respuesta («seis» para «6»,
// «24» para «24 segundos»). 2.4 — Además, el corrector flexible de siempre (src/utils/matching.js, que NO se toca)
// se envuelve en una guarda. Criterio: tolerante con la escritura, exigente con el contenido.
//   · una respuesta idéntica a la correcta o a un alias (sin tildes ni mayúsculas) siempre vale;
//   · una PARTE de la respuesta (apellido, nombre corto) solo vale si está declarada como alias. Excepción: la cifra
//     sola cuando las palabras que faltan ya están en el enunciado («14» para «Carbono-14»);
//   · se toleran erratas razonables, una pareja de letras cambiada, la ortografía que suena igual (b/v, h, s/c/z…) y
//     las palabras pegadas, salvo que formen otro concepto (lista CONFUSABLE) o un distractor;
//   · las palabras de 1 a 3 letras («d», «ROM») se exigen exactas;
//   · si la respuesta es una cantidad, se compara el VALOR: unidades equivalentes convertidas, ninguna unidad
//     equivocada, decimales completos y cada cifra con su concepto («12 conejos y 23 gallinas»).
// Los distractores salen de TEST_QUESTIONS (PWA) o de `q.rj` (copia del Worker, generada).
// Copia literal en el backend (src/answer-alias.js, con imports y un `export` al final): si cambias algo aquí, cópialo
// allí y vuelve a desplegar el Worker. Solo usa isMatchFlexible y normalizeText (matching.js).
var SEQAnswerGuard = (function () {
  'use strict';
  var FILL = { el: 1, la: 1, los: 1, las: 1, un: 1, una: 1, unos: 1, unas: 1, de: 1, del: 1, al: 1, en: 1, por: 1, para: 1, con: 1, y: 1, e: 1, que: 1, se: 1, es: 1, son: 1, fue: 1 };

  function tok(s) {
    return normalizeText(s).split(' ').filter(function (w) { return w && !FILL[w]; });
  }
  function lev(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = [], i, j;
    for (i = 0; i <= a.length; i++) prev[i] = i;
    for (j = 1; j <= b.length; j++) {
      var cur = [j];
      for (i = 1; i <= a.length; i++) cur[i] = Math.min(cur[i - 1] + 1, prev[i] + 1, prev[i - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[a.length];
  }
  function plural(t, w) { if (t.length < 2 || w.length < 2) return false; return t + 's' === w || w + 's' === t || t + 'es' === w || w + 'es' === t; }
  function strictTok(w, cT) { for (var i = 0; i < cT.length; i++) if (cT[i] === w || plural(cT[i], w)) return true; return false; }
  function covers(uT, cT) { if (!uT.length) return false; for (var i = 0; i < uT.length; i++) if (!strictTok(uT[i], cT)) return false; return true; }
  function rawKey(s) { return String(s || '').toLowerCase().replace(/[−–—]/g, '-').replace(/[^\p{L}\p{N}+-]/gu, ''); }

  // ---- Escritura: lo que sigue siendo la misma respuesta ----
  var ART = /^(el|la|los|las|un|una|al) /;
  function glued(s) { return normalizeText(s).replace(ART, '').replace(/ /g, ''); }
  // Clave ortográfica del español: dos grafías que suenan igual dan la misma clave (b/v, h muda, s/z/c, ll/y, g/j).
  function sound(w) {
    return w.replace(/ch/g, '#').replace(/h/g, '').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/qu(?=[ei])/g, 'k')
      .replace(/c(?=[ei])/g, 's').replace(/z/g, 's').replace(/c/g, 'k').replace(/g(?=[ei])/g, 'j');
  }
  // Exactamente una pareja de letras contiguas cambiada de orden.
  function swapped(a, b) {
    if (a.length !== b.length || a === b) return false;
    var i = 0;
    while (a[i] === b[i]) i++;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  function isAcronym(c) { var s = String(c); return s === s.toUpperCase(); }

  // Palabras reales que NO son una errata de la respuesta: «escrita>correcta». Solo cuentan si la palabra escrita no
  // figura en la respuesta ni en sus alias. Con «=» delante, solo cuando es lo único que se ha escrito.
  var CONFUSABLE = ('geolocalizacion>ecolocalizacion biolocalizacion>ecolocalizacion cromoplastos>cloroplastos ' +
    'lignificacion>litificacion sublevacion>sublimacion martin>marino recesion>secesion secesion>sucesion sucesion>secesion ' +
    'mexico>mexica mexico>mexicas corazon>coran matematicas>magmaticas magmaticas>matematicas cornea>corea ' +
    'difraccion>direccion difraccion>refraccion retraccion>refraccion urbanizacion>organizacion madras>maderas ' +
    'arteriolas>arterias cinematica>cinetica amarillo>lazarillo lazarillo>amarillo adn>arn jueces>jueves ' +
    'medicas>mexicas mexica>mexico medico>mexico waterpolo>waterloo sugeria>sumeria animal>anibal canibal>anibal tradicion>transicion ' +
    'transmision>transicion andalusi>andalus precesion>secesion cena>sena marinas>marianas sintetica>cinetica reaccion>refraccion ' +
    'seguida>segunda pluton>platon bombas>bombay microscopio>giroscopio planta>plata francis>francia levanto>lepanto ' +
    'alfonso>alonso historias>pistorius sudamerica>sudafrica bacterias>arterias organizacion>urbanizacion magneticas>magmaticas ' +
    'planetas>plaquetas coruna>corona mismos>sismos castor>castro lidero>libero libera>libero ligero>libero caballero>caballo ' +
    'electrico>estribo campania>campana acompana>campana esperanza>esperanto esperan>esperanto medina>mesina resina>mesina ' +
    'sierra>tierra cierra>tierra melanina>melatonina quinto>quino ladera>madera laderas>maderas manera>madera maneras>maderas ' +
    'mancha>marcha pastos>pasos abogado>ahogado descargas>descartes cuadro>cuatro cuarto>cuatro enseguida>segundo ' +
    'dominio>domingo domino>domingo posible>imposible electronico>electrico =espanol>espanola =espanoles>espanola =dia>dias =rios>rio and>andes hispanica>hispaniola').split(' ')
    .map(function (p) { var one = p.charAt(0) === '=', x = (one ? p.slice(1) : p).split('>'); return { typed: x[0], target: x[1], one: one }; });
  function confused(uT, candT) {
    return CONFUSABLE.some(function (p) {
      if (uT.indexOf(p.typed) === -1 || (p.one && uT.length !== 1)) return false;
      return !candT.some(function (t) { return t.indexOf(p.typed) !== -1; }) && candT.some(function (t) { return t.indexOf(p.target) !== -1; });
    });
  }

  // ---- Cantidades ----
  var UNITS = {};
  function unitKey(w) { return w.length >= 4 ? sound(w) : w; }
  function addUnit(names, dim, f) { names.split(' ').forEach(function (n) { UNITS[unitKey(n)] = { dim: dim, f: f }; }); }
  addUnit('mm milimetro milimetros', 'longitud', 0.001); addUnit('cm centimetro centimetros', 'longitud', 0.01);
  addUnit('m metro metros', 'longitud', 1); addUnit('km kilometro kilometros', 'longitud', 1000);
  addUnit('pie pies ft', 'longitud', 0.3048); addUnit('pulgada pulgadas', 'longitud', 0.0254); addUnit('milla millas', 'longitud', 1609.344);
  addUnit('mg miligramo miligramos', 'masa', 0.000001); addUnit('g gr gramo gramos', 'masa', 0.001);
  addUnit('kg kilo kilos kilogramo kilogramos', 'masa', 1); addUnit('tonelada toneladas', 'masa', 1000); addUnit('libra libras', 'masa', 0.45359237);
  addUnit('s seg segs segundo segundos', 'tiempo', 1); addUnit('min mins minuto minutos', 'tiempo', 60); addUnit('h hora horas', 'tiempo', 3600);
  addUnit('dia dias', 'tiempo', 86400); addUnit('semana semanas', 'tiempo', 604800);
  addUnit('mes meses', 'calendario', 1); addUnit('ano anos', 'calendario', 12);
  addUnit('centimo centimos', 'dinero', 1); addUnit('euro euros', 'dinero', 100);
  addUnit('vkms', 'velocidad', 1000); addUnit('vms', 'velocidad', 1); addUnit('vkmh', 'velocidad', 1 / 3.6); addUnit('vmis', 'velocidad', 1609.344);
  addUnit('aluz', 'distancia astronomica', 1); addUnit('par pares', 'pares', 2);
  // Cosas que se cuentan: cada una es su propia «unidad» (con sus sinónimos).
  ['vuelta vueltas', 'planeta planetas', 'jugador jugadores', 'anillo anillos aro aros', 'cromosoma cromosomas',
    'punto puntos tanto tantos', 'letra letras', 'huevo huevos', 'guante guantes', 'hijo hijos', 'conejo conejos',
    'gallina gallinas', 'nacion naciones pais paises', 'pastilla pastillas', 'maquina maquinas', 'pieza piezas', 'set sets']
    .forEach(function (g) { addUnit(g, 'cosa:' + g.split(' ')[0], 1); });
  function unitOf(w) {
    var k = unitKey(w);
    if (Object.prototype.hasOwnProperty.call(UNITS, k)) return UNITS[k];
    if (w.length >= 5) for (var n in UNITS) if (Object.prototype.hasOwnProperty.call(UNITS, n) && swapped(k, n)) return UNITS[n];
    return null;
  }

  var NUMS = {};
  ('cero:0 un:1 uno:1 una:1 dos:2 tres:3 cuatro:4 cinco:5 seis:6 siete:7 ocho:8 nueve:9 diez:10 once:11 doce:12 trece:13 ' +
    'catorce:14 quince:15 dieciseis:16 diecisiete:17 dieciocho:18 diecinueve:19 veinte:20 veintiun:21 veintiuno:21 veintiuna:21 ' +
    'veintidos:22 veintitres:23 veinticuatro:24 veinticinco:25 veintiseis:26 veintisiete:27 veintiocho:28 veintinueve:29 ' +
    'treinta:30 cuarenta:40 cincuenta:50 sesenta:60 setenta:70 ochenta:80 noventa:90 cien:100 ciento:100 doscientos:200 ' +
    'trescientos:300 cuatrocientos:400 quinientos:500 seiscientos:600 setecientos:700 ochocientos:800 novecientos:900')
    .split(' ').forEach(function (p) { var x = p.split(':'); NUMS[unitKey(x[0])] = Number(x[1]); });
  function numWord(w) { var k = unitKey(w || ''); return Object.prototype.hasOwnProperty.call(NUMS, k) ? NUMS[k] : null; }
  var DIGITS = /^\d+(\.\d+)?$/;
  var NEUTRAL = {};
  ('el la los las un una uno unos unas de del en son es fue y e con por al aproximadamente aprox exactamente solo solamente justo total ' +
    'creo que seria serian hay tiene tienen quedan queda sale salen cada se ' +
    'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre').split(' ').forEach(function (w) { NEUTRAL[w] = 1; });
  var BLOCKERS = { o: 1, u: 1, no: 1, ni: 1, menos: 1, mas: 1, casi: 1, entre: 1 };

  function prepare(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/€/g, ' euros ')
      .replace(/(^|[^\d.,])(\d{1,3}(?:[.\s]\d{3})+)(?!\d)/g, function (m, p, n) { return p + n.replace(/\D/g, ''); })
      .replace(/(\d)((?:,000)+)(?!\d)/g, function (m, d, z) { return d + z.replace(/,/g, ''); })
      .replace(/(\d)[,.](?=\d)/g, '$1.')
      .replace(/(\d+)\s*\/\s*(\d+)/g, function (m, a, b) { return Number(b) ? ' fraccion ' + (a / b) + ' ' : m; })
      .replace(/\b[ad]\.\s*c\.?(?![a-z])/g, ' ')
      .replace(/(\d)(?=[a-z])/g, '$1 ')
      .replace(/\b(anos?|ano) luz\b/g, ' aluz ')
      .replace(/\b(km|kms|kilometros?)\s*(\/|por)\s*(s|seg|segundo)\b/g, ' vkms ')
      .replace(/\b(m|metros?)\s*(\/|por)\s*(s|seg|segundo)\b/g, ' vms ')
      .replace(/\b(km|kms|kilometros?)\s*(\/|por)\s*(h|hora)\b|\bkmh\b/g, ' vkmh ')
      .replace(/\b(millas?)\s*(\/|por)\s*(s|seg|segundo)\b/g, ' vmis ')
      .replace(/[^a-z0-9.]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/(^|\D)\./g, '$1 ')
      .replace(/\bcada (uno|una)\b/g, ' ').replace(/\b(una|uno|un|otra|otro)( moneda)? de (?=\S)/g, ' ')
      .replace(/\bano (?=\d)/g, ' ')
      .split(' ').filter(Boolean);
  }

  // Lee un texto como cantidades: { items: [{v, unit}], units: [todas las unidades escritas], unknown, blockers }.
  function parseQty(text) {
    var w = prepare(text), seq = [], units = [], unknown = [], blockers = [], i = 0;
    while (i < w.length) {
      var t = w[i], v = null, frac = false;
      if (t === 'fraccion') { v = Number(w[i + 1]); frac = true; i += 2; }
      else if (t === 'medio' || t === 'media') { v = 0.5; frac = true; i++; }
      else if ((t === 'un' || t === 'uno' || t === 'una') && (DIGITS.test(w[i + 1] || '') || (numWord(w[i + 1]) !== null && w[i + 1] !== 'y'))) { i++; continue; }
      else if (DIGITS.test(t)) { v = Number(t); i++; if (w[i] === 'mil') { v *= 1000; i++; } else if (w[i] === 'millones' || w[i] === 'millon') { v *= 1000000; i++; } }
      else if (numWord(t) !== null || t === 'mil') {
        var total = 0, cur = 0;
        while (i < w.length) {
          var x = numWord(w[i]);
          if (w[i] === 'mil') { total += (cur || 1) * 1000; cur = 0; i++; }
          else if (w[i] === 'millon' || w[i] === 'millones') { total = (total + (cur || 1)) * 1000000; cur = 0; i++; }
          else if (x === null) break;
          else if (x >= 100 && cur === 0) { cur = x; i++; }
          else if (x >= 30 && x < 100 && cur % 100 === 0) {
            cur += x; i++;
            var n = numWord(w[i + 1]);
            if (w[i] === 'y' && n !== null && n > 0 && n < 10) { cur += n; i += 2; }
          } else if (x < 30 && cur % 100 === 0) { cur += x; i++; if (x) break; }
          else break;
        }
        v = total + cur;
      }
      if (v !== null) {
        if (w[i] === 'cuartos' || w[i] === 'cuarto') { v = v / 4; frac = true; i++; }
        seq.push({ v: v, frac: frac, y: w[i - (frac ? 3 : 2)] === 'y' || w[i - 2] === 'y' });
        continue;
      }
      var un = unitOf(t);
      if (un) { units.push(un); seq.push({ unit: un }); }
      else if (BLOCKERS[t]) blockers.push(t);
      else if (!NEUTRAL[t]) unknown.push(t);
      i++;
    }
    // «una hora y media», «3 vueltas y tres cuartos»: la fracción se suma a lo anterior.
    var parts = [];
    seq.forEach(function (s) {
      if (s.frac && s.y) {
        for (var k = parts.length - 1; k >= 0; k--) if (parts[k].v !== undefined) { parts[k] = { v: parts[k].v + s.v }; return; }
        if (parts.length) { parts.push({ v: 1 + s.v }); return; } // «hora y media»
      }
      parts.push(s);
    });
    // Cada cifra se queda con la unidad que la sigue; si el texto empieza por la unidad («gallinas 23»), con la anterior.
    var nums = 0;
    parts.forEach(function (p) { if (p.v !== undefined) nums++; });
    var before = nums > 1 && parts[0] && parts[0].unit, items = [];
    for (var j = 0; j < parts.length; j++) {
      if (parts[j].v === undefined) continue;
      var next = parts[j + 1] && parts[j + 1].unit, prev = parts[j - 1] && parts[j - 1].unit;
      items.push({ v: parts[j].v, unit: (before ? prev : next || (nums === 1 ? prev : null)) || null });
    }
    return { items: items, units: units, unknown: unknown, blockers: blockers };
  }

  // null = no es una cuestión de cifras (lo decide el corrector de texto); true/false = veredicto.
  function checkQuantity(user, cands, qtext) {
    var main = parseQty(cands[0]);
    if (!main.items.length || main.unknown.length) return null;
    var u = parseQty(user);
    if (!u.items.length) return /\d/.test(user) || (u.units.length && !u.unknown.length) ? false : null; // «B3», «horas»
    var targets = cands.map(parseQty).filter(function (t) { return t.items.length && !t.unknown.length; });
    var candWords = [];
    cands.forEach(function (c) { candWords = candWords.concat(prepare(c)); });
    if (u.blockers.some(function (b) { return candWords.indexOf(b) === -1; })) return false;

    var approx = /aproximad/i.test(qtext || '') ? 0.001 : 1e-9;
    function eq(a, b) { return Math.abs(a - b) <= approx * Math.max(Math.abs(b), 1e-9); }
    function thing(unit) { return unit && unit.dim.indexOf('cosa:') === 0; }
    var known = candWords.concat(prepare(qtext));
    if (u.unknown.some(function (w) { return known.indexOf(w) === -1; })) return false;
    var asked = parseQty(qtext), allowed = {}, allPairs = false;
    [asked].concat(targets).forEach(function (t) { t.units.forEach(function (x) { if (thing(x)) allowed[x.dim] = 1; }); });
    targets.forEach(function (t) { t.units.forEach(function (x) { if (x.dim === 'pares') allPairs = true; }); });
    if (u.units.some(function (x) { return thing(x) && !allowed[x.dim]; })) return false;
    if (!allPairs && u.units.some(function (x) { return x.dim === 'pares'; })) return false;
    // «23 pares» son 46.
    function plain(it) { return it.unit && it.unit.dim === 'pares' ? { v: it.v * 2, unit: null } : it; }
    var items = u.items.map(plain), want = main.items.map(plain);

    if (want.length === 1) {
      var x = items[0];
      if (items.length > 1) { // «3 m 5 cm», «1 h 0 min»: se suman si son la misma magnitud de mayor a menor
        var ok = items.every(function (it, k) { return it.unit && !thing(it.unit) && it.unit.dim === items[0].unit.dim && (!k || it.unit.f < items[k - 1].unit.f); });
        if (!ok) return false;
        x = { v: items.reduce(function (s, it) { return s + it.v * it.unit.f; }, 0), unit: { dim: items[0].unit.dim, f: 1 } };
      }
      var all = [];
      targets.forEach(function (t) { if (t.items.length === 1) all.push(plain(t.items[0])); });
      // Sin unidad escrita, o con la que la propia pregunta pide («¿Cuántos meses…?»).
      var m = want[0], said = prepare(qtext);
      function named(unit) {
        return said.some(function (w, k) { return k && /^cuant[oa]s$/.test(said[k - 1]) && unitOf(w) && unitOf(w).dim === unit.dim && unitOf(w).f === unit.f; });
      }
      if (x.unit && !thing(x.unit)) {
        if (all.some(function (t) { return t.unit && t.unit.dim === x.unit.dim; })) return all.some(function (t) { return t.unit && t.unit.dim === x.unit.dim && eq(x.v * x.unit.f, t.v * t.unit.f); });
        return !m.unit && named(x.unit) && eq(x.v, m.v);
      }
      if (x.unit) return all.some(function (t) { return (!t.unit || t.unit.dim === x.unit.dim) && eq(x.v, t.v); });
      if (all.some(function (t) { return !t.unit && eq(x.v, t.v); })) return true;
      return !!m.unit && named(m.unit) && eq(x.v, m.v);
    }

    if (items.length !== want.length) return false;
    var kinds = {};
    want.forEach(function (t) { kinds[t.unit ? t.unit.dim : ''] = 1; });
    var mixed = Object.keys(kinds).length > 1, common = want[0].unit, used = [];
    return want.every(function (t) {
      for (var k = 0; k < items.length; k++) {
        if (used[k]) continue;
        var it = items[k], unit = it.unit || (mixed ? null : common);
        if (!!unit !== !!t.unit || (unit && unit.dim !== t.unit.dim)) continue; // cada cifra con su concepto
        if (eq(it.v * (unit ? unit.f : 1), t.v * (t.unit ? t.unit.f : 1))) { used[k] = 1; return true; }
      }
      return false;
    });
  }

  function check(user, cands, qtext, rj, strict) {
    var uN = normalizeText(user);
    if (!uN) return false;
    var candN = cands.map(normalizeText);
    // 1. Igualdad exacta (sin tildes ni mayúsculas). Los alias tan cortos que solo son una letra o dos («O-») exigen
    //    además el mismo signo: «O+» no es «O-».
    for (var k = 0; k < cands.length; k++) {
      if (!candN[k] || (candN[k] !== uN && candN[k].replace(ART, '') !== uN)) continue; // con o sin artículo inicial
      // La normalización convierte la coma decimal en espacio: «0 5» no es «0,5».
      if (/\d[.,]\d/.test(cands[k]) && prepare(user).join(' ') !== prepare(cands[k]).join(' ')) continue;
      if (uN.length > 2 || rawKey(user) === rawKey(cands[k])) return true;
    }
    var uT = tok(user), qT = tok(qtext);
    // 1b. Cantidades: manda el valor, no el parecido de las letras.
    var qty = checkQuantity(user, cands, qtext);
    if (qty !== null) return qty;
    var candT = cands.map(tok);
    // 1c. «A o B», «no es A»: eso no es una respuesta.
    if (uN.split(' ').some(function (w) { return (w === 'o' || w === 'no' || w === 'ni') && !candN.some(function (c) { return (' ' + c + ' ').indexOf(' ' + w + ' ') !== -1; }); })) return false;
    // 1d. Una parte de la respuesta solo vale si es un alias (ya habría pasado en el paso 1).
    var whole = candT.some(function (c) { return uT.length >= c.length && covers(uT, c) && covers(c, uT); });
    if (!whole && candT.some(function (c) { return uT.length < c.length && covers(uT, c); })) {
      // (nunca en enigmas ni trampas: «7» no es «A y 7»)
      var onlyFigure = !strict && uT.every(function (w) { return /^\d+$/.test(w); }) && candT.some(function (c) {
        return covers(uT, c) && c.every(function (w) { return uT.indexOf(w) !== -1 || qT.indexOf(w) !== -1; });
      });
      if (!onlyFigure) return false;
    }
    // 1e. Otro concepto que se escribe parecido.
    if (confused(uT, candT)) return false;
    // 1f. La misma respuesta con otra grafía: palabras pegadas, letras cambiadas de orden o que suenan igual.
    var uG = glued(user);
    if (uG.length >= 4 && !/\d/.test(uG) && !(rj || []).some(function (r) { return glued(r) === uG; })) {
      for (var g = 0; g < cands.length; g++) {
        if (isAcronym(cands[g]) || /\d/.test(cands[g])) continue;
        var cG = glued(cands[g]);
        if (cG.length < 4 || candT[g].some(function (w) { return w.length === 1 && uT.indexOf(w) === -1; })) continue;
        if (uG.length >= 6 && uG === cG) return true;
        if (sound(uG) === sound(cG)) return true;
        if (cG.length >= 5 && swapped(uG, cG)) return true;
      }
    }
    // 2. El corrector flexible de siempre.
    var matched = [];
    for (var m = 0; m < cands.length; m++) if (isMatchFlexible(user, cands[m], qtext)) matched.push(m);
    if (!matched.length) return false;
    // Respuestas con cifras: el corrector ya las trata de forma estricta.
    if (!strict && matched.every(function (x) { return /\d/.test(cands[x]); })) return true;

    if (!uT.length) return false;
    // 3. Repetir palabras del enunciado no es responder.
    if (uT.every(function (w) { return qT.indexOf(w) !== -1; })) return false;

    var rT = (rj || []).map(tok).filter(function (t) { return t.length; });
    var rN = (rj || []).map(function (r) { return tok(r).join(' '); }).filter(Boolean);
    var uJ = uT.join(' ');
    // 3b. Escribir solo palabras de un distractor y ninguna de la respuesta no es una errata («Pentatlón» no vale para «Heptatlón»).
    var candTok = [];
    matched.forEach(function (x) { candTok = candTok.concat(tok(cands[x])); });
    var onlyRej = uT.every(function (w) { return !strictTok(w, candTok); }) && rT.some(function (t) { return covers(uT, t); });
    if (onlyRej) return false;

    for (var i = 0; i < matched.length; i++) {
      var cT = tok(cands[matched[i]]);
      if (!cT.length || candN[matched[i]].length <= 2) continue; // los alias de una o dos letras solo valen por igualdad exacta
      if (uT.length < cT.length) continue; // faltan palabras: las partes válidas están en los alias
      if (covers(uT, cT)) return true;
      // Las palabras de 1 a 3 letras no admiten erratas («la letra d», «memoria ROM»).
      if (cT.some(function (w) { return w.length <= 3 && uT.indexOf(w) === -1; })) continue;
      // Con erratas, una respuesta de una sola palabra corta (menos de 6 letras) debe estar bien escrita: «china» no es «chita».
      if (cT.length === 1 && uT.some(function (w) { return w.length < 6 && !strictTok(w, cT); })) continue;
      if (!rN.length) return true;
      var dA = lev(uJ, cT.join(' '));
      var dR = Math.min.apply(null, rN.map(function (r) { return lev(uJ, r); }));
      if (dA < dR) return true;
    }
    return false;
  }

  var rejMap = null;
  function rejectsFor(q) {
    if (typeof TEST_QUESTIONS === 'undefined' || !q || typeof q.n !== 'number') return [];
    if (!rejMap) {
      rejMap = {};
      for (var i = 0; i < TEST_QUESTIONS.length; i++) if (Array.isArray(TEST_QUESTIONS[i].options)) rejMap[TEST_QUESTIONS[i].n] = TEST_QUESTIONS[i].options;
    }
    var all = rejMap[q.n] || [];
    var okA = normalizeText(q.a);
    return all.filter(function (o) { return normalizeText(o) !== okA; });
  }

  return { check: check, rejectsFor: rejectsFor };
})();

// Una partida guardada lleva la pregunta entera: los alias se leen del banco vigente, no de esa copia.
var seqLiveBank = null;
function seqLiveAlias(q) {
  if (typeof QUESTIONS === 'undefined' || !q || typeof q.n !== 'number') return null;
  if (!seqLiveBank) {
    seqLiveBank = {};
    for (var i = 0; i < QUESTIONS.length; i++) seqLiveBank[QUESTIONS[i].n] = QUESTIONS[i];
  }
  var live = seqLiveBank[q.n];
  return live && live.a === q.a ? (live.alias || []) : null;
}

function isMatchWithAlias(userRaw, q, rejects) {
  var al = seqLiveAlias(q) || (q && (Array.isArray(q.alias) ? q.alias : (Array.isArray(q.al) ? q.al : [])));
  var cands = [String(q.a)].concat((al || []).map(String));
  var rj = rejects || (q && Array.isArray(q.rj) ? q.rj : SEQAnswerGuard.rejectsFor(q));
  // Los enigmas finales no llevan `n`: se corrigen sin aceptar partes sueltas de la respuesta.
  var strict = !!(q && (q.strict || typeof q.n !== 'number'));
  return SEQAnswerGuard.check(userRaw, cands, q.q, rj, strict);
}
