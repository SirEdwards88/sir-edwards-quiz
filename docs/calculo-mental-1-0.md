# Cálculo Turbo y de Fondo — revisión final para la 1.0 (05/12/2026)

Estado: **aprobado y cerrado para la 1.0** (caché 555), salvo incidencias reales de las pruebas cerradas. La comodidad en Android
está pendiente de valorar. No requiere desplegar el Worker: `src/utils/mental-calc.js` y las demás copias literales no cambian.

## Corregido
- Turbo: una operación ya contestada podía recuperarse al reanudar tras recargar y volver a puntuar.
- Turbo: cerrar la app durante la espera del fallo que agotaba el reloj permitía repetir la operación.
- La sesión del generador (progresión, bolsa, memoria, rendimiento) viaja en la partida guardada (`mentalSession`, `src/utils/mental-resume.js`).
  Las partidas antiguas se reconstruyen sin volver al calentamiento.
- Comprobaciones y avances diferidos atados a su partida y operación; la autocomprobación no actúa fuera de la pantalla de juego
  ni la anula el antirrebote; una respuesta correcta al filo del reloj cuenta; la respuesta a medias se reprograma al volver.
- Salir justo al agotarse el tiempo dejaba la operación sin reloj: ahora se resuelve al volver.
- Misma validación numérica al autocomprobar y al puntuar; Intro vacío o con texto no válido ya no cuenta como fallo.

## Trucos (`src/utils/mental-tips.js`)
- Textos y cálculos revisados; nuevos: `sum-partes`, `mul-partes`, `div-partes` (último recurso, no desplazan a ningún atajo anterior).
- «Contar hacia arriba» también con diferencias pequeñas que cruzan una decena, centena o millar (siempre con dos saltos).
- `library()` ordenada de lo básico a lo avanzado, sin filtro de utilidad en sus ejemplos. **No se muestra en ninguna pantalla**
  (la Ayuda la retiró en la caché 529). **Decidido: no se recupera**; el aprendizaje queda en las partidas de Fondo.
- Simulación de 26.000 operaciones: truco en el 45,0 % → 58,4 %, sin errores; dificultad y reparto idénticos.

## Aplazado: cuadrados acabados en 5
Salen 5 de cada 26.000 operaciones. Añadir una familia exige cambiar `mental-calc.js`: copia literal en el Worker, otra secuencia
para los Retos nuevos y despliegue. Se pospone.

## Riesgo conocido, sin cambios
Una pausa de más de 1,2 s a mitad de un número lo comprueba incompleto (cuenta como fallo). **Decidido: no tocar los tiempos de
autocomprobación** hasta valorar su comodidad en Android real.

## Ideas para más adelante (no implementar sin decidirlo)
- Doblar y sacar la mitad: 48 × 15 → 24 × 30 = 720.
- Dividir desde un múltiplo redondo: 1716 ÷ 44 → 1760 ÷ 44 = 40; descontar una unidad → 39.
- Ajustar la dificultad de las divisiones avanzadas; acortar operaciones demasiado largas; repetición canónica con operandos
  intercambiados; límites de dificultad más estrictos; porcentajes sencillos; nuevos formatos de ejercicio.
- Fuera de momento: decimales, negativos, raíces, fracciones, porcentajes y operaciones combinadas.
