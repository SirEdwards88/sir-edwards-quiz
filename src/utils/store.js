// Extraido literalmente de index.html (Fase 3, Lote 3C - defaults,
// migracion y saneamiento del Store). Sin modificar ni una linea
// respecto al original. Cargado como script clasico (no ES Module)
// para conservar el scope global compartido con el script principal.
//
// AVISO DE MUTABILIDAD (no son funciones puras al 100%):
//   - sanitizeStore(s) MUTA su argumento "s" y devuelve la misma
//     referencia. Nunca se llama en la app real con el store global
//     como argumento (solo con el objeto recien creado dentro de
//     migrateStore), pero si se llamara directamente sobre el store
//     global, lo mutaria en el sitio.
//   - migrateStore(rawData) NO muta el objeto de nivel superior que
//     recibe, pero SI comparte por referencia (sin clonar) los
//     objetos/arrays anidados que vengan en la entrada (p. ej.
//     duelStats), por ser un shallow merge. Ver CHANGELOG_FASE3_LOTE3C.md.
//
// DEPENDENCIAS COMPARTIDAS QUE NO SE MUEVEN EN ESTE LOTE (siguen
// definidas en index.html, disponibles por el scope global compartido):
//   - UNLOCKABLE_MODES (usada por migrateStore para poblar
//     notifiedModeUnlocks; no es exclusiva del Store, tambien la usa
//     el flujo de desbloqueo de modos)
//   - getFragmentCount, getLevelData (usadas transitivamente via
//     UNLOCKABLE_MODES[].check(); compartidas con el resto de la UI)

const SAVE_VERSION = 3;;

function getDefaultStore() {
  return {
    xp: 0, unlockedMedals: [], totalCorrect: 0, totalWrong: 0, gamesPlayed: 0, standardGamesCount: 0, errorsCleaned: 0, sirAnswered: 0, sirCorrect: 0,
    // Preguntas de Sir Edwards: partidas elegibles finalizadas y estado del ciclo (src/utils/sir-interrupt.js).
    sirGames: 0, sirq: null,
    failedQuestions: [],
    questionStreaks: {},
    // Estadísticas individuales por pregunta: permiten calcular rendimiento
    // real por categoría y dificultad sin perder información al dominarla.
    questionStats: {},
    // Preguntas que el jugador ya ha visto al menos una vez.
    seenQuestionIds: [],
    // Las tres dificultades de Supervivencia siempre duran 40 preguntas
    // (lo que cambia es la proporción de dificultades, no la longitud), así
    // que el progreso se guarda por tramo elegido, no por longitud de partida.
    survivalAmebaWins: 0, survivalHumanoWins: 0, survivalDerrameWins: 0,
    // Muerte Súbita ya no tiene 3 variantes de dificultad: es un único modo
    // de 25 preguntas con dificultad progresiva, así que un único contador basta.
    suddenWins: 0,
    suddenBestSurvived: 0, // récord personal de Muerte Súbita (preguntas sobrevividas)
    maxTimeTrialScore: 0,
    lastGameAccuracy: 0,
    gameHistory: [],
    bestStreak: 0,
    // Racha máxima conseguida específicamente en Modo Estándar (los logros
    // "Primera Chispa" y "Corriente Imparable" solo deben contar rachas de
    // ese modo, no de otros).
    standardBestStreak: 0,
    // Racha máxima conseguida específicamente en Contrarreloj (logro "Sin Frenos").
    timeTrialBestStreak: 0,
    // Racha máxima de aciertos consecutivos en preguntas de dificultad
    // "dificil" (logro "Ojo de Halcón", ya no ligado a un modo concreto).
    hardBestStreak: 0,
    // Racha máxima de aciertos consecutivos sin repetir la categoría de la
    // pregunta inmediatamente anterior (logro "Sin Preferencias").
    noRepeatCatBestStreak: 0,
    // Se ponen a true la primera vez que aparece el evento de Sir Edwards nocturno (00:00–04:00)
    // o diurno (06:00–10:00): logros "Noctámbulo" y "Primera Luz".
    hasCompletedNightGame: false,
    hasCompletedMorningGame: false,
    // IDs de las preguntas mostradas recientemente. Se usan para evitar
    // repeticiones entre partidas cuando todavía hay suficientes preguntas nuevas.
    recentQuestionIds: [],
    currentStreak: 0,
    theme: 'dark', // 2.0: el oscuro es el tema principal (quien ya eligió uno lo conserva)
    // 2.0: true mientras el tema venga del móvil (primer arranque) y el jugador no haya elegido uno.
    themeAuto: false,
    sound: 'on',
    notifiedModeUnlocks: [],
    // Prompt 4: hitos de Fragmentos (12/15) cuyo aviso ya se mostró. El bonus
    // de Lucidez se DERIVA de los Fragmentos; esto solo evita repetir el aviso.
    notifiedFragmentRewards: [],
    bestMentalCalcScore: 0,
    mentalCalcBestStreak: 0,
    bestMentalCalcCorrect: 0,
    bestMentalClassicCorrect: 0, // Cálculo de Fondo (2.3): aciertos y puntos de su mejor partida; viajan por la sincronización
    bestMentalClassicScore: 0,
    mentalCalcTotalCorrect: 0,
    bestLucidezScore: 0,
    bestLucidezStreak: 0,
    lucidezPlayed: false,
    // Banderas/contadores para los 3 logros secretos exclusivos de Lucidez
    // Mental (no forman parte de los Fragmentos de Mente: ese modo ya está
    // desbloqueado cuando se consiguen, así que no tendría sentido que
    // dieran fragmentos).
    lucidezEverWon: false,
    lucidezTotalCorrect: 0,
    lucidezEverPerfect: false,
    // Duelo: reto asíncrono con semilla. Las estadísticas (duelStats)
    // solo se actualizan al UNIRSE a un reto (momento en que se conocen
    // ambos marcadores); crear un reto solo archiva tu propia partida en
    // duelHistory a la espera de que alguien la supere.
    // Prompt 4: revengeWon (logro «Revancha»), bestWinsVsRival (logro «¿Otra
    // vez tú?») y rivals ({[idRival]: {wins, losses}}, solo Duelo online, con
    // el ID estable del rival) viven dentro de duelStats, igual que el resto.
    duelStats: { played: 0, wins: 0, forfeitWins: 0, losses: 0, draws: 0, currentWinStreak: 0, bestWinStreak: 0, wonByOnePoint: false, wonByTenPlus: false, revengeWon: false, comebackWon: false, perfectWon: false, stakesLastMadness: false, stakesAllThree: false, multiWins: 0, multiMesaCompleta: false, multiCorriente: false, multiNiebla: false, multiUltimo: false, bestWinsVsRival: 0, rivals: {} },
    duelHistory: [],
    // 2.2 Encargos semanales: progreso de la semana en curso y claves de recompensa ya cobradas (ver src/state/encargos.js).
    encargos: null,
    encargosClaimed: [],
    encargosOwn: [], // claves cuya XP sumó este dispositivo (local; ver src/state/encargos.js)
    // Duelo: códigos de reto ya jugados como retador (joiner), para que
    // repetir un mismo reto no vuelva a contar en duelStats/logros — solo
    // la primera vez que se juega un código da estadísticas. Independiente
    // de duelHistory (que se recorta a 30 entradas) para no perder el
    // rastro de un código antiguo aunque ya no aparezca en el historial.
    duelPlayedCodes: [],
    saveVersion: SAVE_VERSION
  };
};

const SAVE_MIGRATIONS = {
  // El banco de preguntas se sustituyó por completo (nuevo banco de 300
  // preguntas): los "n" ya no corresponden a las mismas preguntas de antes,
  // así que cualquier estadística guardada por ID de pregunta quedaría
  // asociada a una pregunta distinta a la que se registró originalmente.
  // Se limpian solo esos campos (dominio por pregunta, rachas por pregunta,
  // preguntas vistas/recientes/falladas); XP, logros, rachas generales y
  // el resto del progreso del jugador no se tocan.
  2: (s) => {
    s.questionStats = {};
    s.questionStreaks = {};
    s.seenQuestionIds = [];
    s.recentQuestionIds = [];
    s.failedQuestions = [];
    return s;
  },
  // La versión 3 introduce la bolsa propia de Lucidez y endurece la lógica
  // de selección por subconjuntos. Las bolsas anteriores pueden pertenecer a
  // una composición distinta del banco, así que se reinician para evitar
  // arrastrar estados incompatibles. No se toca ningún otro progreso.
  3: (s) => {
    s.questionBags = {};
    s.lastQuestionInBag = {};
    return s;
  }
};;

function migrateStore(rawData) {
  const data = rawData && typeof rawData === 'object' ? rawData : {};
  const fromVersion = typeof data.saveVersion === 'number' ? data.saveVersion : 1;
  const hadNotifiedModeUnlocks = Array.isArray(data.notifiedModeUnlocks);

  // 1) Compatibilidad hacia adelante automática: cualquier campo que exista
  //    en getDefaultStore() pero no en el backup se rellena con su valor
  //    inicial, sin tocar los campos que sí trae el backup.
  const merged = { ...getDefaultStore(), ...data };

  if (!hadNotifiedModeUnlocks) {
    // Los modos ya desbloqueados antes de que existiera este aviso no deben
    // notificarse retroactivamente al jugador.
    merged.notifiedModeUnlocks = UNLOCKABLE_MODES.filter(m => m.check(merged)).map(m => m.id);
  }

  // El tema "Sistema" se retiró de Ajustes: si un backup trae ese valor
  // (de una versión de prueba anterior), lo convertimos a Claro para no
  // dejar un tema inválido que ningún botón de la interfaz representa.
  if (merged.theme !== 'light' && merged.theme !== 'dark') {
    merged.theme = 'light';
  }

  // 2) Migraciones de estructura, si las hay, en orden hasta la versión actual.
  for (let v = fromVersion + 1; v <= SAVE_VERSION; v++) {
    if (typeof SAVE_MIGRATIONS[v] === 'function') SAVE_MIGRATIONS[v](merged);
  }
  merged.saveVersion = SAVE_VERSION;
  return sanitizeStore(merged);
};

function sanitizeStore(s) {
  const asArray = (v) => Array.isArray(v) ? v : [];
  const asPlainObject = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const asFiniteNonNegNumber = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  const asBoolean = (v) => v === true;

  s.failedQuestions = asArray(s.failedQuestions);
  s.unlockedMedals = asArray(s.unlockedMedals);
  // IDs históricos → IDs actuales (master_150→master_100…): un desbloqueo antiguo no se pierde. Los retirados
  // (world_citizen…) se conservan tal cual; simplemente ya no cuentan ni se conceden.
  if (typeof resolveMedalId === 'function') {
    const seen = {};
    s.unlockedMedals = s.unlockedMedals.map(id => resolveMedalId(id)).filter(id => (seen[id] ? false : (seen[id] = true)));
  }
  s.gameHistory = asArray(s.gameHistory).filter(item => item && typeof item === 'object');
  s.seenQuestionIds = asArray(s.seenQuestionIds);
  s.recentQuestionIds = asArray(s.recentQuestionIds);
  s.notifiedModeUnlocks = asArray(s.notifiedModeUnlocks);
  s.notifiedFragmentRewards = asArray(s.notifiedFragmentRewards).filter(v => v === 12 || v === 15);

  s.questionStats = asPlainObject(s.questionStats);
  s.questionStreaks = asPlainObject(s.questionStreaks);
  s.questionBags = asPlainObject(s.questionBags);
  s.lastQuestionInBag = asPlainObject(s.lastQuestionInBag);
  // 2.2 Encargos: formato mínimo aquí (el contenido se valida al usarlo, en src/state/encargos.js).
  s.encargosClaimed = asArray(s.encargosClaimed).filter(k => typeof k === 'string' && k.length <= 40).slice(-120);
  s.encargosOwn = asArray(s.encargosOwn).filter(k => typeof k === 'string' && k.length <= 40).slice(-40);
  s.encargos = (s.encargos && typeof s.encargos === 'object' && !Array.isArray(s.encargos) && typeof s.encargos.w === 'string')
    ? Object.assign({ w: s.encargos.w.slice(0, 10), p: asPlainObject(s.encargos.p) }, s.encargos.s ? { s: asPlainObject(s.encargos.s) } : null) : null;

  s.xp = asFiniteNonNegNumber(s.xp);
  s.gamesPlayed = asFiniteNonNegNumber(s.gamesPlayed);
  s.totalCorrect = asFiniteNonNegNumber(s.totalCorrect);
  s.totalWrong = asFiniteNonNegNumber(s.totalWrong);
  s.bestStreak = asFiniteNonNegNumber(s.bestStreak);
  s.standardBestStreak = asFiniteNonNegNumber(s.standardBestStreak);
  s.currentStreak = asFiniteNonNegNumber(s.currentStreak);
  // Resto de contadores/puntuaciones numéricos del store: mismo blindaje que
  // los de arriba (un backup editado a mano podría traer texto, negativos o
  // directamente basura en cualquiera de ellos).
  s.standardGamesCount = asFiniteNonNegNumber(s.standardGamesCount);
  s.errorsCleaned = asFiniteNonNegNumber(s.errorsCleaned);
  s.sirAnswered = Math.floor(asFiniteNonNegNumber(s.sirAnswered));   // 2.5: preguntas de Sir Edwards (solo alimentan sus dos logros)
  s.sirCorrect = Math.floor(asFiniteNonNegNumber(s.sirCorrect));
  s.sirGames = Math.floor(asFiniteNonNegNumber(s.sirGames));
  s.sirq = (s.sirq && typeof s.sirq === 'object' && !Array.isArray(s.sirq)) ? s.sirq : null;
  s.survivalAmebaWins = asFiniteNonNegNumber(s.survivalAmebaWins);
  s.survivalHumanoWins = asFiniteNonNegNumber(s.survivalHumanoWins);
  s.survivalDerrameWins = asFiniteNonNegNumber(s.survivalDerrameWins);
  s.suddenWins = asFiniteNonNegNumber(s.suddenWins);
  s.suddenBestSurvived = asFiniteNonNegNumber(s.suddenBestSurvived);
  s.maxTimeTrialScore = asFiniteNonNegNumber(s.maxTimeTrialScore);
  s.lastGameAccuracy = asFiniteNonNegNumber(s.lastGameAccuracy);
  s.timeTrialBestStreak = asFiniteNonNegNumber(s.timeTrialBestStreak);
  s.hardBestStreak = asFiniteNonNegNumber(s.hardBestStreak);
  s.noRepeatCatBestStreak = asFiniteNonNegNumber(s.noRepeatCatBestStreak);
  s.bestMentalCalcScore = asFiniteNonNegNumber(s.bestMentalCalcScore);
  s.mentalCalcBestStreak = asFiniteNonNegNumber(s.mentalCalcBestStreak);
  s.bestMentalCalcCorrect = asFiniteNonNegNumber(s.bestMentalCalcCorrect);
  s.bestMentalClassicCorrect = asFiniteNonNegNumber(s.bestMentalClassicCorrect);
  s.bestMentalClassicScore = asFiniteNonNegNumber(s.bestMentalClassicScore);
  s.mentalCalcTotalCorrect = asFiniteNonNegNumber(s.mentalCalcTotalCorrect);
  s.bestLucidezScore = asFiniteNonNegNumber(s.bestLucidezScore);
  s.bestLucidezStreak = asFiniteNonNegNumber(s.bestLucidezStreak);

  // Banderas booleanas: con `!!valor`, cualquier string no vacío (incluido
  // literalmente "false") se evalúa como true. Un backup editado a mano con
  // `"lucidezEverPerfect": "false"` desbloquearía el logro secreto sin
  // haberlo conseguido. Exigimos el booleano real `true`; cualquier otra
  // cosa (incluida esa string) se trata como no conseguido.
  s.hasCompletedNightGame = asBoolean(s.hasCompletedNightGame);
  s.hasCompletedMorningGame = asBoolean(s.hasCompletedMorningGame);
  s.lucidezPlayed = asBoolean(s.lucidezPlayed);
  s.lucidezEverWon = asBoolean(s.lucidezEverWon);
  s.lucidezTotalCorrect = asFiniteNonNegNumber(s.lucidezTotalCorrect);
  s.lucidezEverPerfect = asBoolean(s.lucidezEverPerfect);

  s.duelStats = asPlainObject(s.duelStats);
  s.duelStats.played = asFiniteNonNegNumber(s.duelStats.played);
  s.duelStats.wins = asFiniteNonNegNumber(s.duelStats.wins);
  s.duelStats.forfeitWins = asFiniteNonNegNumber(s.duelStats.forfeitWins);
  s.duelStats.losses = asFiniteNonNegNumber(s.duelStats.losses);
  s.duelStats.draws = asFiniteNonNegNumber(s.duelStats.draws);
  s.duelStats.currentWinStreak = asFiniteNonNegNumber(s.duelStats.currentWinStreak);
  s.duelStats.bestWinStreak = asFiniteNonNegNumber(s.duelStats.bestWinStreak);
  s.duelStats.wonByOnePoint = asBoolean(s.duelStats.wonByOnePoint);
  s.duelStats.wonByTenPlus = asBoolean(s.duelStats.wonByTenPlus);
  s.duelStats.revengeWon = asBoolean(s.duelStats.revengeWon);
  s.duelStats.comebackWon = asBoolean(s.duelStats.comebackWon);
  s.duelStats.perfectWon = asBoolean(s.duelStats.perfectWon);
  s.duelStats.stakesLastMadness = asBoolean(s.duelStats.stakesLastMadness);
  s.duelStats.stakesAllThree = asBoolean(s.duelStats.stakesAllThree);
  s.duelStats.multiWins = asFiniteNonNegNumber(s.duelStats.multiWins);
  s.duelStats.multiMesaCompleta = asBoolean(s.duelStats.multiMesaCompleta);
  s.duelStats.multiCorriente = asBoolean(s.duelStats.multiCorriente);
  s.duelStats.multiNiebla = asBoolean(s.duelStats.multiNiebla);
  s.duelStats.multiUltimo = asBoolean(s.duelStats.multiUltimo);
  s.duelStats.bestWinsVsRival = asFiniteNonNegNumber(s.duelStats.bestWinsVsRival);
  const rawRivals = asPlainObject(s.duelStats.rivals);
  s.duelStats.rivals = {};
  Object.keys(rawRivals).slice(-100).forEach(id => {
    if (!/^[0-9A-Z]{10}$/.test(id)) return;
    const r = asPlainObject(rawRivals[id]);
    s.duelStats.rivals[id] = { wins: asFiniteNonNegNumber(r.wins), losses: asFiniteNonNegNumber(r.losses) };
  });
  s.duelHistory = asArray(s.duelHistory).filter(item => item && typeof item === 'object');
  s.duelPlayedCodes = asArray(s.duelPlayedCodes).filter(c => typeof c === 'string' && c);

  if (s.theme !== 'light' && s.theme !== 'dark') s.theme = 'light';
  s.themeAuto = s.themeAuto === true;
  if (s.sound !== 'on' && s.sound !== 'off') s.sound = 'on';

  return s;
};

