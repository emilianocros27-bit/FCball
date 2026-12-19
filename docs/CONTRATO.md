# Cómo está hecho

Web estática sin compilación: módulos ES, rutas relativas y ninguna dependencia de npm.

| Archivo | Qué hace |
|---|---|
| `data/league.json` | 20 equipos, 496 jugadores (`pos`, `ovr`, `att`, `price`…) y calendario de 38 jornadas. Los resultados reales que contiene no se usan. |
| `data/gaceta.json` | Noticias aprobadas: `{id, at, k, t, x, e?, p?}`. |
| `data/temporada.json` | Código, inicio y ritmo de la temporada común. |
| `data/valores.json` | Valor de mercado por jugador y su origen: `tm`, `prensa` o `est`. |
| `js/core/finanzas.js` | Caja del club, calculada siempre a partir de resultados y traspasos. |
| `js/core/career.js` | La temporada: reloj, resultados, fichajes, cansancio, tabla, objetivo. |
| `js/core/sim.js` | Motor de partido determinista: misma semilla y mismos onces, mismo partido. |
| `js/core/news.js` | Convierte resultados y traspasos en noticias y añade las aprobadas. |
| `js/core/net.js` | Temporada común: cifrado, firma y relés. `cleanMember` valida todo lo que llega de fuera. |
| `js/core/store.js` | Partida en `localStorage`. `state.careers` guarda una temporada por código; solo se usa la de `data/temporada.json`. |
| `js/screens/*.js` | Una pantalla por archivo. Exporta `default(el, args)` y devuelve su limpieza. |

## Reloj

La jornada `n` empieza en `start + (n - 1) * step`. Los partidos entre clubes de la máquina duran 9 minutos reales y salen iguales en todos los dispositivos, porque dependen solo de la semilla, la jornada y los dos clubes. Los de una persona quedan en espera hasta que los juega o pasan `horasParaJugar`.

## Actualizar datos

`tools/update-data.mjs` baja plantillas y calendario, `tools/fetch-photos.mjs` las fotos y `tools/validate-data.mjs` lo comprueba. `data/points.json` y `js/core/scoring.js` solo los usan esos scripts.
