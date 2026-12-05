// SirEdwards Quiz — Cálculo Mental (Turbo y Fondo): lo que hace falta para guardar y reanudar bien, y validar la respuesta.
// Reglas puras, sin interfaz. No genera operaciones: eso es de src/utils/mental-calc.js (que el Worker copia y aquí no se toca).
// Script clásico (scope global). Usa SEQMentalCalc.createSession().
const SEQMentalResume = (function () {
  'use strict';
  // La misma validación para la autocomprobación y la comprobación final: la cadena entera debe ser un número.
  // Devuelve NaN si no lo es (vacío, «-», «25abc», «12.»…).
  function parseAnswer(text) {
    var raw = String(text == null ? '' : text).trim().replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  }
  var RECENT_KEEP = 24;   // el generador no mira más atrás para no repetir
  function num(v, def) { return Number.isFinite(Number(v)) ? Number(v) : def; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function isType(t) { return t === '+' || t === '-' || t === '×' || t === '÷'; }
  function recentItem(r) { return { text: String(r.text), a: num(r.a, 0), b: num(r.b, 0), family: String(r.family || '') }; }
  // Solo datos: la función de azar (rng) no se guarda.
  function pack(s) {
    if (!s) return null;
    return {
      n: s.n, bag: s.bag.slice(), types: s.types.slice(), carry: s.carry, lastD: num(s.lastD, 0),
      recent: s.recent.slice(-RECENT_KEEP).map(recentItem),
      perf: s.perf.map(function (p) { return { ok: !!p.ok, ms: p.ms, d: p.d }; })
    };
  }
  // Sesión de una partida guardada. `info`: {total (respuestas contadas), op (la guardada, contestada o no), answered}.
  // Las partidas guardadas antes no traen sesión: se reconstruye lo razonable, sin volver al calentamiento.
  function unpack(data, info) {
    var s = SEQMentalCalc.createSession(), i = info || {};
    var played = Math.max(0, num(i.total, 0)) + (i.op && !i.answered ? 1 : 0);
    if (data && typeof data === 'object') {
      s.n = Math.max(0, num(data.n, played));
      s.bag = arr(data.bag).filter(isType);
      s.types = arr(data.types).filter(isType).slice(-4);
      s.carry = Math.max(0, num(data.carry, 0));
      s.lastD = num(data.lastD, 0);
      s.recent = arr(data.recent).filter(function (r) { return r && typeof r.text === 'string'; }).slice(-RECENT_KEEP).map(recentItem);
      s.perf = arr(data.perf).filter(function (p) { return p && Number.isFinite(Number(p.ms)) && Number.isFinite(Number(p.d)); })
        .slice(-6).map(function (p) { return { ok: !!p.ok, ms: Number(p.ms), d: Number(p.d) }; });
      return s;
    }
    s.n = played;
    var op = i.op;
    if (op && typeof op.text === 'string') {
      var sign = op.sign || op.type;
      if (isType(sign)) s.types = [sign];
      s.recent = [recentItem(op)];
      s.lastD = num(op.difficulty, 0);
    }
    return s;
  }
  return { parseAnswer: parseAnswer, pack: pack, unpack: unpack };
})();
