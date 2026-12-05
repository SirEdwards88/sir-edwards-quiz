// 2.6 — Regresión de la auditoría del corrector de respuestas escritas (04/12/2026): tolerante con la escritura,
// exigente con el contenido. Cada caso «no» se aceptaba (o cada caso «sí» se rechazaba) o es una regla aprobada.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ctx = {};
vm.createContext(ctx);
const strip = (s) => s.replace(/^const (\w+) =/gm, 'globalThis.$1 =');
vm.runInContext(read('src/utils/matching.js') + strip(read('src/data/questions.js')) + strip(read('src/data/lucidez.js')) +
  strip(read('src/data/sir-questions.js')) + read('src/utils/answer-alias.js') +
  ';this.M=isMatchWithAlias;this.Q=QUESTIONS;this.T=TEST_QUESTIONS;this.R=LUCIDEZ_RIDDLES;this.S=SIR_QUESTIONS;', ctx);
const { M, Q, T, R, S } = ctx;
const q = (n) => Q.find((x) => x.n === n);
const trap = (id) => { const s = S.find((x) => x.id === id); return { q: s.q, a: s.a, alias: s.alias || [], rj: s.rj || [], strict: true }; };
const check = (label, p, si, no) => {
  for (const u of si) assert.ok(M(u, p), label + ' debe aceptar «' + u + '»');
  for (const u of no) assert.ok(!M(u, p), label + ' no debe aceptar «' + u + '»');
};
const bank = (n, si, no) => check(String(n), q(n), si, no);

test('tamaño del banco', () => {
  assert.equal(Q.length, 400);
  assert.equal(T.length, 720);
  assert.equal(R.length, 22);
  assert.equal(S.length, 40);
});

test('los tres alias erróneos ya no existen', () => {
  bank(12, ['1914'], ['María Antonieta', 'María Antonieta de Austria', 'Austria']);
  bank(14, ['Sócrates', 'socrates'], ['Alejandro', 'Alejandro III de Macedonia', 'de Macedonia']);
  bank(15, ['María Antonieta'], ['Reina Victoria', 'Victoria']);
});

test('partes genéricas: no valen', () => {
  bank(759, ['San Marino', 'República de San Marino', 'sanmarino', 'San Marnio'], ['República', 'Marino', 'San Martín', 'San Marino o Mónaco']);
  bank(760, ['Piedra pómez', 'Pómez', 'Pumita', 'piedra pomez', 'piedrapomez'], ['Piedra', 'piedra o pómez']);
  const no = [[22, 'móviles'], [24, 'Civilización'], [34, 'La Ciudad'], [35, 'Estados Unidos'], [296, 'Nueva'], [318, 'Años'], [325, 'Unidos'], [341, 'Italia'],
    [394, 'solar'], [395, 'lunar'], [420, 'negro'], [461, 'son siglas'], [663, 'Texas'], [733, 'León'], [65, 'Ciudad'], [199, 'García'], [267, 'contacto'],
    [694, 'Gustavo'], [750, 'naciones'], [385, 'Simbiosis'], [26, 'Augusto'], [26, 'Rómulo'], [201, 'La rosa']];
  for (const [n, u] of no) bank(n, [], [u]);
  bank(26, ['Rómulo Augústulo', 'Augústulo', 'Rómulo Augusto'], []);
});

test('partes aprobadas: valen porque son alias', () => {
  const si = [[8, ['Marie Sklodowska', 'Sklodowska Curie']], [29, ['Pizarro']], [198, ['Raffaello']], [199, ['García Márquez', 'Márquez', 'Gabo']],
    [213, ['Coppola']], [220, ['Friedrich Händel']], [329, ['Marcellus Clay']], [430, ['Floyd Mayweather']], [447, ['Rosetta']], [452, ['Sargazos']],
    [502, ['Salvador Lavado']], [694, ['Adolfo Bécquer']], [166, ['Cervantes']], [177, ['da Vinci', 'Leonardo', 'Leonardo Davinci']], [383, ['Suez']],
    [686, ['Ecolocación', 'ecolocacion', 'Ecolocalizacion', 'eco localización']], [396, ['Terremotos', 'Sismos']]];
  for (const [n, l] of si) bank(n, l, []);
  for (const [n, u] of [[47, 'La Seda'], [100, 'Muerto'], [227, 'Kane'], [305, 'Dilatación'], [363, 'Corea'], [661, 'Bretaña']]) bank(n, [], [u]);
});

test('conceptos distintos que se escriben parecido', () => {
  const no = [[421, 'Memoria ROM'], [144, 'cromoplastos'], [686, 'geolocalización'], [686, 'biolocalización'], [351, 'ADN de transferencia'],
    [353, 'Lignificación'], [143, 'Sublevación'], [289, 'Urbanización'], [19, 'México'], [276, 'El corazón'], [36, 'Marte'], [46, 'Recesión'],
    [45, 'Guerra de Secesión'], [389, 'Matemáticas'], [455, 'Magmáticas'], [480, 'Noruega'], [560, 'Madrás'], [363, 'La córnea'], [149, 'Energía cinemática'],
    [352, 'Arteriolas'], [153, 'Retracción'], [369, 'Lazarillo'], [740, 'Amarillo'], [689, 'El español'], [327, 'Viaje'], [327, 'Caminar']];
  for (const [n, u] of no) bank(n, [], [u]);
  bank(369, ['Amarillo', 'La amarilla'], []);
  bank(689, ['La Española', 'Española'], []);
  bank(421, ['RAM', 'memoria RAM'], ['ROM']);
});

test('erratas razonables: letras cambiadas, ortografía que suena igual y palabras pegadas', () => {
  const si = [[23, 'Watreloo'], [41, 'Viknigos'], [104, 'Vután'], [165, 'Benus'], [307, 'Amlet'], [654, 'sinco'], [593, 'homerun'],
    [25, 'cartamagna'], [29, 'francisco pizaro'], [56, 'Camberra'], [686, 'ecolocalisación']];
  for (const [n, u] of si) bank(n, [u], []);
  bank(265, ['HTML'], ['TML']); // las siglas, exactas
});

test('cantidades: valor, unidad y decimales', () => {
  bank(142, ['300000 km/s', '300.000 km/s', '300000', '299792', '299.792.458 m/s', '300000000 m/s', '1.080.000.000 km/h', '300000 kilómetros por segundo'],
    ['300000 m/s', '300.000 km/h', '300000 millas/s', '299792 km/h', '300000000 km/s', '300000 años luz', '300 km/s']);
  bank(335, ['3,75', '3.75', '3,75 vueltas', '3 vueltas y tres cuartos', 'tres vueltas y tres cuartos'], ['3', '3 vueltas', '4', '3,5', '3,75 metros']);
  bank(465, ['3,05', '3,05 m', '3,05 metros', '305 cm', '3 m 5 cm', '3050 mm', '10 pies'], ['3', '3 metros', '3,05 pies', '3,05 cm', '305', '10']);
  bank(370, ['24', '24 s', '24s', '24 segundos', 'veinticuatro', '0,4 minutos'], ['24 minutos', '2,4', '2 4', '14 o 24', '25 segundos']);
  bank(464, ['180', 'ciento ochenta', '180 puntos'], ['ochenta', 'ciento', '181']);
  bank(654, ['5', 'cinco', '5 anillos', '5 aros'], ['5 minutos', '5 hijos', '4 o 5']);
  bank(679, ['8', 'ocho planetas'], ['8 horas', '9']);
  bank(756, ['11', 'once puntos'], ['11 sets', '11 o 21']);
  bank(734, ['46', '46 cromosomas', '23 pares', '23 pares de cromosomas'], ['23', '46 pares', '23 cromosomas']);
  bank(9, ['1944', 'en 1944', 'en el año 1944'], ['1945', '1944 o 1945']);
  bank(718, ['1948'], ['48', '1984']);
  bank(160, ['Carbono-14', 'C14', '14'], ['12', 'Carbono 12']);
});

test('cantidades en enigmas: cada cifra con su concepto', () => {
  check('conejos', R[13], ['12 conejos y 23 gallinas', '23 gallinas y 12 conejos', 'conejos 12, gallinas 23', 'doce conejos y veintitrés gallinas', '12 conejos 23 gallinas'],
    ['12 gallinas y 23 conejos', '23 conejos y 12 gallinas', 'gallinas 12 y conejos 23', '12 y 23']);
  check('monedas', R[10], ['20 y 10', '10 y 20', '20 céntimos y 10 céntimos', 'una de 20 y otra de 10'], ['20 euros y 10 euros', '20 y 10 euros', '25 y 5', '30 céntimos']);
  check('elefante', R[20], ['0,5 kg', '500 g', 'medio kilo', '1/2 kg', '0,5', '500 gramos'], ['0,5 g', '500 kg', '500', '1 kg', '0 5', 'kilo y medio']);
  check('máquinas', R[2], ['5', '5 minutos', 'cinco minutos', '300 segundos'], ['5 horas', '5 segundos', '100 minutos']);
  check('huevos', R[9], ['4', '4 huevos'], ['4 guantes', '2']);
  check('serie', R[5], ['421', 'cuatrocientos veintiuno'], ['4 2 1', '124']);
  check('cartas', R[17], ['A y 7', '7 y A'], ['7', 'A', 'A y 4']);
  check('letra', R[3], ['La letra M', 'm', 'la m'], ['la letra n', 'letra']);
});

test('trampas de Sir Edwards', () => {
  check('Madrid', trap('sq29'), ['la letra d', 'la d', 'D'], ['la letra m', 'la letra r', 'la m', 'letra']);
  check('tren', trap('sq23'), ['no echa humo', 'no hay humo'], ['la difracción', 'echa humo']);
  check('pastillas', trap('sq30'), ['una hora', '1 hora', '60 minutos', '60 min'], ['una hora y media', 'media hora', 'hora y media', '60', '1', '90 minutos']);
  check('caracol', trap('sq26'), ['8', 'ocho días'], ['8 horas', '8 o 10', '7']);
  check('semana', trap('sq33'), ['jueves'], ['jueces', 'viernes']);
});

test('partida guardada antes de actualizar: la copia de la pregunta usa los alias vigentes', () => {
  const vieja = (n, alias) => { const c = Object.assign({}, q(n)); if (alias) c.alias = alias; else delete c.alias; return c; };
  assert.ok(M('Pizarro', vieja(29)), 'alias nuevo en partida antigua');
  assert.ok(M('Ecolocación', vieja(686)));
  assert.ok(!M('María Antonieta', vieja(12, ['María Antonieta de Austria'])), 'alias erróneo guardado en la partida');
  // Si la pregunta guardada ya no coincide con la del banco, manda la guardada.
  assert.ok(M('otra', { n: 29, q: '¿?', a: 'Otra' }));
});

test('sin el banco (Worker) se usan los alias de la propia pregunta', () => {
  const w = {};
  vm.createContext(w);
  vm.runInContext(read('src/utils/matching.js') + read('src/utils/answer-alias.js') + ';this.M=isMatchWithAlias;', w);
  assert.ok(w.M('Pizarro', { n: 29, q: '¿?', a: 'Francisco Pizarro', al: ['Pizarro'] }));
  assert.ok(!w.M('Francisco', { n: 29, q: '¿?', a: 'Francisco Pizarro', al: ['Pizarro'] }));
});

test('todo el banco: cada respuesta y alias se aceptan; ningún distractor', () => {
  for (const x of Q) for (const a of [x.a, ...(x.alias || [])]) assert.ok(M(a, x), x.n + ' «' + a + '»');
  for (const [i, r] of R.entries()) for (const a of [r.a, ...(r.alias || [])]) assert.ok(M(a, r), 'enigma ' + i + ' «' + a + '»');
  for (const s of S.filter((x) => x.kind === 'trap')) {
    for (const a of [s.a, ...(s.alias || [])]) assert.ok(M(a, trap(s.id)), s.id + ' «' + a + '»');
    for (const o of s.rj || []) assert.ok(!M(o, trap(s.id)), s.id + ' no «' + o + '»');
  }
});

test('una cifra no vale rodeada de palabras ajenas, ni «Un…» es el número uno', () => {
  check('ayunas', trap('sq21'), ['uno', '1', 'un huevo', 'solo uno'], ['Una vela', 'Un agujero negro', 'Sputnik 1', 'Una d', 'dos']);
  check('meses', trap('sq01'), ['12', 'doce meses', 'los 12', 'todos'], ['Carbono-12', 'Apolo 12', 'febrero']);
  check('letras', trap('sq10'), ['10', 'diez letras'], ['Apolo 10']);
  bank(679, [], ['Apolo 8']);
  bank(756, [], ['Apolo 11', 'Carbono-11']);
  bank(335, [], ['B3', 'Niacina (B3)']);
  check('hora', trap('sq30'), ['una hora'], ['horas', 'minutos']);
});

test('palabras reales parecidas que aparecían al cruzar el banco', () => {
  const no = [[67, 'cena'], [23, 'waterpolo'], [195, 'Plutón'], [270, 'microscopio'], [290, 'planta'], [346, 'Sudamérica'], [352, 'bacterias'],
    [372, 'mexica'], [390, 'planetas'], [412, 'Cástor'], [46, 'precesión'], [149, 'sintética'], [499, 'melanina'], [492, 'sierra'], [750, 'cuarto'], [750, 'cuadro']];
  for (const [n, u] of no) bank(n, [], [u]);
  check('letra', R[3], ['m'], ['mes', 'ms']);
});

test('plurales y homófonos que forman otra palabra; el artículo inicial es opcional', () => {
  const no = [[376, 'and'], [242, 'ríos'], [99, 'Día'], [689, 'Hispánica']];
  for (const [n, u] of no) bank(n, [], [u]);
  bank(99, ['Díaz', 'Dias'], []);
  bank(242, ['Río'], []);
  check('ayunas', trap('sq21'), ['huevo', 'Un huevo'], ['huevos fritos', 'dos huevos']);
});

test('ajustes finales aprobados: 590 solo «Pasos» o «Marcha», y cinco formas más', () => {
  assert.deepEqual([...q(590).alias], ['Los pasos', 'Marcha']);
  bank(590, ['Pasos', 'Los pasos', 'Marcha'], ['Viaje', 'viajes', 'Caminar', 'Dobles']);
  check('corredor', R[14], ['Segunda', 'En segunda', 'segunda', 'Segundo', 'En segundo lugar'], ['Primera', 'En primera', 'Primero', 'Tercera']);
  bank(360, ['J. Rowling', 'j rowling', 'Rowling'], ['J.', 'Joanne']);
  bank(502, ['Joaquín Lavado', 'joaquin lavado', 'Quino'], ['Joaquín']);
  bank(694, ['Gustavo Bécquer', 'gustavo becquer', 'Bécquer'], ['Gustavo']);
});
