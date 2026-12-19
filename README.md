# La Grada

Juego de navegador sobre la liga española. Todos los jugadores comparten una única temporada: cada persona entrena a un club real distinto (Real Madrid, Barcelona y Atlético están vetados), con su plantilla y su calendario reales. Los resultados los pone el juego.

## Qué trae

- **Temporada** común de 38 jornadas, con 20 equipos y 496 jugadores. Arranca una jornada cada 24 horas y los partidos ajenos se siguen en directo.
- **Partidos** simulados, con cinco cambios, órdenes tácticas y charla de motivación. Los tuyos te esperan 72 horas; después los dirige tu segundo entrenador.
- **Plantilla** con cansancio, lesiones, sanciones, moral y química.
- **Mercado** con valores reales: fichajes, ventas, ofertas entre entrenadores y lista de traspasos.
- **Finanzas** del club: televisión, patrocinios, entradas, primas, sueldos y gastos.
- **La Gaceta de la Grada**: crónicas de lo que pasa en la temporada y noticias aprobadas por el administrador.

La carpeta `aparte/` guarda los sobres, el draft y las monedas. La web no los carga.

## Cambiar la temporada

`data/temporada.json` fija el inicio (hora UTC), las horas entre jornadas y las horas para jugar. Cambiarlo con la liga en marcha mueve las jornadas de todos. Para empezar otra temporada desde cero, cambia también `codigo` (diez caracteres, letras mayúsculas y números).

## Publicar una noticia

Añade un elemento a `data/gaceta.json` y sube el cambio. Aparece a partir de la fecha `at`.

```json
[{ "id": "2026-12-20-a", "at": "2026-12-20T15:00:00Z", "k": "club", "t": "Titular", "x": "Texto de la noticia.", "e": "VIL" }]
```

`k` puede ser `club`, `rumor`, `entrevista`, `economia` o `liga`. `e` (abreviatura del club) y `p` (id del jugador) son opcionales y eligen la imagen.

## Probarlo en tu ordenador

```bash
node tools/serve.mjs
```

Abre `http://localhost:8123`. No funciona con doble clic en `index.html`: los navegadores bloquean los módulos desde `file://`.

## Publicarlo en GitHub Pages

1. Sube esta carpeta a un repositorio.
2. En el repositorio, entra en **Settings**, **Pages**.
3. En **Source** elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
4. En un minuto tendrás la dirección `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

## Cómo se comparte la temporada

No hay servidor propio. Cada navegador publica su apodo, sus partidos, sus fichajes y sus ofertas en relés públicos de Nostr. Van cifrados con una clave que sale del código de la temporada, pero ese código está en este repositorio, así que **hay que considerarlos públicos**: mejor usar un mote que el nombre completo. Los relés son gratuitos y de terceros; si fallan, el juego sigue con la última copia y vuelve a enviar los datos más tarde. Cada navegador calcula sus propios resultados, así que no está protegido contra trampas.

La partida vive en el navegador. En **Perfil** se puede descargar una copia.

## Actualizar las plantillas

```bash
node tools/update-data.mjs
```

También se puede lanzar a mano en GitHub, en **Actions**, **Actualizar datos**. Mejor entre temporadas: cambiar plantillas con una liga en marcha altera los partidos que aún no se han jugado.

## Imágenes y derechos

- Los fondos son de Pexels; la lista y los autores están en [docs/CREDITOS.md](docs/CREDITOS.md).
- Las tipografías Anybody y Archivo tienen licencia OFL. `js/vendor/secp256k1.js` tiene licencia MIT.
- **Los escudos, las fotos de jugadores y los nombres no son libres.** Pertenecen a sus titulares y se usan en un proyecto de aficionados sin ánimo de lucro. Quien publique el juego asume esa parte; si un titular pide retirarlos, hay que hacerlo.
- Resultados, medias, sueldos, fichajes y noticias son inventados.
- Valores de mercado en `data/valores.json`: 417 de Transfermarkt, por medio del conjunto de datos público [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (5 de septiembre de 2026), 4 de prensa y 75 estimados.

Proyecto sin relación con LaLiga ni con los clubes.
