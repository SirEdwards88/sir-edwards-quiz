# SirEdwards Quiz — reglas de trabajo del proyecto

PWA de trivia (GitHub Pages) en JavaScript clásico, sin sistema de compilación. `index.html` es el punto de entrada.
Backend aparte (Cloudflare Worker + D1), que NO vive en este repositorio.

## Arquitectura: módulos, no más `index.html`
- **No se refactoriza `index.html` en masa.** Ya tiene ~7.100 líneas; no crece con lógica nueva.
- **Cada funcionalidad nueva va en su propio módulo de `src/`** (carpeta según su tipo: `data/`, `utils/`, `online/`, `share/`, `state/`…).
  `index.html` solo recibe la etiqueta `<script>` que lo enlaza y, si hace falta, la llamada.
- Reutiliza los módulos existentes antes de crear otro. No crees módulos duplicados ni reorganices archivos sin una necesidad concreta.
- Separa lógica de negocio, persistencia e interfaz cuando sea razonable.
- Sin dependencias nuevas ni herramienta de compilación salvo que sean imprescindibles.
- **Audio:** sonidos y música viven en `src/audio/audio.js` (reproducción, ajustes de sonido, comportamiento sin conexión). No añadas audio en `index.html`.
- Una reorganización mayor de `index.html` se deja para una versión posterior y solo si hace falta.
- No mezclar cambios de modularización con cambios funcionales ajenos a la tarea.

## Al publicar
- Cada archivo nuevo del que dependa el modo sin conexión se añade a la lista de `sw.js` y se **sube `CACHE_VERSION`** en cada publicación
  con `node scripts/bump-version.mjs` (pone el mismo número en los `?v=` de los `<script>`/`<link>` de `index.html`; un test lo comprueba).
- La tarjeta final de Duelo/Reto reutiliza los estilos de `#results-card`: si cambias esa tarjeta en `styles/main.css`/`theme.css`,
  ejecuta `node scripts/gen-duel-results-css.mjs` (regenera su bloque en `styles/online.css`; un test lo comprueba).
- Antes de subir: `node --test test/*.test.mjs` y comprobación en navegador (móvil y sin conexión cuando corresponda), sin errores de JavaScript.
- No sobrescribir `src/data/questions.js` (lo edita el propietario a mano) ni subir un `src/online/config.js` con valores inventados.

## Preguntas de Sir Edwards (ciclo, decidido para la 1.0)
- Las **5 primeras partidas elegibles finalizadas** (Estándar, Supervivencia, Muerte Súbita; derrotas sí, abandonos no) no llevan pregunta. Después, **una por bloque de 3** (la 6.ª–8.ª forman el primero).
- Si no llega a verse queda **pendiente** (toda partida siguiente puede alojarla, también al reanudar), nunca se acumulan y el bloque solo se cierra con sus 3 partidas **y** vista. Se consume **al mostrarse**.
- Limitación aceptada por el propietario: con dos dispositivos sin conexión a la vez no se suman partidas y la intervención puede salir en ambos. No añadir complejidad para ese caso.
- El estado es del jugador y se sincroniza: `store.sirGames` (máximo) y `store.sirq` (campo propio de `sync-merge.js`). Motor puro en `src/utils/sir-interrupt.js`. La clave antigua `siredwards_quiz_v2_5_sirq` solo se lee una vez para migrar.
- Sin conexión en dos dispositivos a la vez (aceptado): las partidas se combinan por máximo (no se suman) y cada uno puede mostrar la intervención del mismo bloque.
- Un campo nuevo de `sync-merge.js` exige **desplegar el Worker antes de publicar la PWA** (el anterior lo descarta y el cliente reintenta sin fin).

## Nombre de jugador y condiciones de uso
- El nombre es contenido del jugador: **no se publica sin haber aceptado antes** las condiciones (cliente y Worker). La casilla
  va en la propia ventana del nombre, sin marcar, solo si faltan; no hay «Ahora no» ni segundo diálogo. No añadir otra vía de
  escribir el nombre que se las salte.

## Acciones sobre otros jugadores
- Ver ficha, eliminar amigo, denunciar y bloquear viven en un único menú ⋮ (`src/online/player-menu.js`): Amigos, búsqueda, solicitudes, elección de rival, invitaciones y ficha. No añadir botones sueltos de moderación. Bloquear y eliminar piden confirmación.
- Las filas con menú no anidan botones dentro de elementos pulsables: zona del jugador y ⋮ son hermanos.
- **Rankings no lleva ⋮** (decisión del 02/12 por legibilidad: los nombres quedaban en una inicial). Allí se denuncia y bloquea desde la ficha.

## Tipografía (criterio cerrado para la 1.0; usar `--font-display` y `--font-ui`)
- **Playfair Display** (`--font-display`): identidad, títulos principales, encabezados importantes, nombres de modos y distinciones (logros, encargos, sellos).
- **Inter** (`--font-ui`, por defecto en `*`): preguntas, respuestas, botones, controles, contadores, puntuaciones, ELO, posiciones, cronómetros, **nombres de jugadores**, datos y mensajes funcionales. Las cifras que cambian o se alinean, con `tabular-nums`.
- **Inter cursiva 600**: frases y comentarios de Sir Edwards (el segundo paso de la Bienvenida usa texto recto a propósito).
- Excepciones artísticas que no se «corrigen»: aviso `.timetrial-change` (+3s/-3s) y sello `.sir-int-seal` en Playfair; comillas decorativas de la frase final en Georgia; imagen para compartir (`src/share/share-card.js`), composición propia.
- Playfair solo trae pesos 600–800 y ninguna cursiva real: no usarla en cursiva. Sin Georgia ni otras familias para texto nuevo (en Android no existe).
- Excepción aprobada (05/12): en la ventana de Novedades, los textos de cada novedad y el subtítulo en cursiva van a peso 500 (título y botón, en negrita). No extenderlo al resto. Cualquier `span` nuevo dentro de un título en Playfair necesita `font: inherit` (la regla `*` impone Inter).

## Backend acoplado a esta PWA
El Worker (fuera de este repo) tiene su propia copia del banco de preguntas (corrige Duelo/Retos), de la lista de logros y de la de avatares,
**generadas a partir de `src/data/questions.js`, `lucidez.js`, `medals.js` y `avatars.js`**. Si cambias cualquiera de ellos: ejecutar
`node scripts/worker-sync.mjs <ruta del backend>` (copia las partes literales, regenera con los `gen-*.mjs` del backend, pasa sus tests y anota el estado en
`scripts/worker-copies.json`) y **volver a desplegar el Worker** (`npx wrangler deploy` en el backend); si no, Duelo/Retos y el perfil pueden fallar en producción.
`node scripts/worker-sync.mjs --check` (lo ejecuta un test y `bump-version.mjs` avisa) detecta que una copia quedó atrasada. Los `gen-*.mjs` viven en el backend, no aquí.
Los Retos por modo (2.0) los corrige el servidor (`src/reto-modes.js` del backend); `src/utils/matching.js` y `src/utils/answer-alias.js` (la guarda contra respuestas que son otro distractor del banco) tienen copia literal allí.
Igual con `src/utils/sync-merge.js`: debe ser el mismo texto que `src/sync-merge.js` del backend.

## Sincronización y red (cierre de la 1.0)
- `api()` de `src/online/online.js` **no** usa `cache: 'no-store'`: repetía la consulta previa de CORS antes de cada llamada. Lo
  compensa el Worker, que responde siempre `no-store`.
- `store.encargosOwn` (local, no se sincroniza): claves de Encargos cuya XP sumó este dispositivo. Viaja como `weekly_own` y evita
  pagar dos veces la misma recompensa. Cualquier vía nueva que dé XP de Encargos debe anotarla ahí.
- **Backend y funcionalidades de la 1.0 cerrados el 05/12/2026:** solo incidencias reales de los testers.

## Avisos (push) — pulido del 06/12/2026, pendiente de publicar
- Tres estados en `SEQPush.state()`: `on` / `off` / `blocked` (permiso denegado en el dispositivo; en Ajustes no hay ninguno marcado y se explica cómo recuperarlo). El permiso del dispositivo y la preferencia de Quiz (`push_on`) son cosas distintas.
- La ventana «¡No te pierdas ningún reto!» vive en `src/online/push-offer.js` (`decide()` es pura y está probada). Sale **una vez por jugador** (clave `siredwards_quiz_push_offer`), solo en Duelos, tras el tutorial, nunca encima de otra cosa. El permiso del sistema se pide **solo** al pulsar «Activar avisos». Con el permiso denegado no hay ventana: queda la línea del hub de Duelos y Ajustes.
- Cada suscripción tiene dueño (`push_owner`): otra cuenta en el mismo móvil la da de baja. Cerrar sesión también.
- El Worker avisa de: amistad (solicitud/aceptada), invitación a duelo y a sala (TTL = lo que queda de los 180 s, urgencia alta, solo si quedan ≥ 5 s), Retos y Retos multijugador (invitación y resultado). Un `tag` por asunto sustituye avisos anteriores; la bandeja se limpia al abrir la app (`SEQPush.tidy`).
- Sin pestaña visible el SW muestra la notificación; con la app abierta avisa a la página (`seq-push`) y la bandeja interna (`inbox.js`) lo muestra, descartando lo caducado.
- Cualquier aviso nuevo: `notifyPlayer` con `from`/`friends` si procede, `tag` único y `exp` en el payload si caduca. No hace falta AAB: la TWA carga la web.

## Producto (decisiones cerradas de la 2.0)
- «Lucidez Mental» es un modo secreto: no se nombra antes de desbloquearlo (10 Fragmentos de Mente). Textos misteriosos hasta entonces.
- No existe el «Duelo por código» (retirado): solo Duelo online (en directo, con amigos, 20 preguntas) y Retos (asíncronos, con plazo,
  y con el modo que elija quien reta entre los que ambos tengan desbloqueados). Ambos exigen cuenta y cuentan para las estadísticas y logros de Duelo.
- El lema público «Test de Lucidez Mental» (título, descripción, vistas previas, cabecera y `manifest.json`) es el título expreso del juego: es una excepción deliberada a la regla de no nombrar el modo secreto. No se cambia.
- «Compartir resultado» es una acción secundaria y discreta.
- Historial de versiones breve y en orden.
- Encargos: quien aún no puede jugar duelos o no tiene modos suficientes recibe sustitutos (`store.encargos.s`); se cobran con la clave del hueco original, así que el Worker no cambia. Una semana ya empezada se respeta.
- Bienvenida (primera vez, tras la cuenta) y aviso de novedades (al actualizar, lee la entrada del historial de la versión):
  la Bienvenida y el encabezado del aviso mantienen el tono de Sir Edwards, elegante y sarcástico («Vaya, un nuevo aspirante.», «Tus excusas, no.»,
  «Mientras no mirabas, Sir Edwards ha estado ocupado:»). El historial de versiones, en cambio, es breve y neutro (sin coletillas): la versión pública vigente es la 1.0 (las antiguas 1.0…2.0 se renumeraron a 0.1…0.9; no hay 0.7 ni 0.8). Ajustes muestra solo la última entrada y pliega el resto en «Versiones anteriores (N)».
- **1.0** (03/12/2026): versión del lanzamiento en Google Play, con su entrada en el historial.
- Enlace para compartir la app y los resultados (`src/share/share-link.js`): lo marca el Worker (`APP_SHARE_URL` en `wrangler.toml`, `GET /config`); vacío = `instalar.html`. Solo enlaces de Play de `com.siredwardsquiz` (misma lista en cliente y Worker). No se inventan URL. No afecta a invitaciones de amistad, Duelos ni Retos; la instalación PWA sigue disponible.
  - Valor desde el 04/12/2026: `https://play.google.com/apps/testing/com.siredwardsquiz` (prueba cerrada). **Al obtener acceso a producción en Play:** cambiarlo en `wrangler.toml` del backend por `https://play.google.com/store/apps/details?id=com.siredwardsquiz`, commit y `npx wrangler deploy --env=""`; comprobar `GET /config`. No hace falta publicar la PWA ni generar otro AAB.
- Renumeración pública: `src/utils/version-scheme.js` traduce una vez la clave de «novedades vistas» antigua (`siredwards_quiz_v1_3_update_seen`, p. ej. "2.0" → "0.9") y deja la marca `siredwards_quiz_v1_3_update_seen_scheme`. Las claves de almacenamiento conservan sus nombres históricos.
- Tipografías (Inter, Playfair Display) alojadas en `assets/fonts/` y `styles/fonts.css`: no volver a depender de Google Fonts (sin conexión no cargan).
- Nunca perder datos de usuarios existentes: la clave local `siredwards_quiz_v1_0_data` no se cambia.
- **Pulido visual y de usabilidad de la 1.0: cerrado definitivamente el 05/12/2026 (caché 554).** No iniciar nuevas auditorías de pantallas.
- **Cálculo Turbo y de Fondo: cerrados para la 1.0 el 05/12/2026 (caché 555)**, salvo incidencias reales de la prueba cerrada. La biblioteca de trucos no vuelve a la Ayuda. Decisiones e ideas reservadas: `docs/calculo-mental-1-0.md`.
- Invitaciones unificadas de Duelos (1.0, apagadas hasta `features.duel_invites_v2` del Worker; sin migración): en 1 contra 1, amigo y enlace son excluyentes (el Worker cambia de método en una transacción);
  en Todos contra todos se combinan en una sola sala. Cancelar pide confirmación y solo vuelve atrás si el Worker lo confirma. El Worker es la fuente de verdad (recuperar, regenerar el token); la PWA nunca guarda ni muestra la URL completa.
  Detalle y despliegue: `docs/despliegue-invitaciones-unificadas-1-0.md`. Cada bandera nueva de `features` hay que añadirla a `src/online/online.js` (descarta las que no conoce).
- Sala de espera de Todos contra todos (clásico y apuestas; no 1 contra 1 ni Retos): título «Sala de espera», aviso de mínimo justo bajo el contador (su hueco se conserva), cuatro plazas
  (las libres, compactas, «Esperando jugador…»; las ocupan aceptados e invitados), «Invitar amigos» como desplegable bajo el botón sin cambiar de nombre y «Cancelar sala» secundario rojizo.
  En la fase de «Listos» no hay plazas libres. En la demostración del tutorial solo se igualó el título «Sala de espera» (05/12). Estilos acotados a `.seq-inv-multi`.
- Tutorial de Duelos: ocho viñetas fijas y despedida (textos en `src/data/duel-tour-steps.js`, no se cambian sin consultar; sin X en las tarjetas: solo «Salir del tutorial» fuera de ellas al repetirlo; el ELO solo cuenta los 1 contra 1), clave propia `siredwards_quiz_duel_tour_seen`; nunca escribe en el Worker ni toca `K_HELP`, `K_INTRO` ni `K_UNLOCKED`.

## Google Cloud (sección 17 de sus condiciones; vale también para backend y Android)

- Sin acceso de agentes de IA ni de navegador automatizado a Google Cloud Console: las operaciones administrativas las hago yo a mano, con tus indicaciones.
- No conectes MCP, CLI ni APIs de administración de Google Cloud sin mi autorización expresa y revisión previa de las condiciones.
- No guardes información técnica restringida obtenida de Google Cloud en repositorios, documentación, memorias ni historiales.
- Sí se permite consultar documentación pública oficial y mantener la autenticación con Google actual.
