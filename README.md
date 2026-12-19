# La Grada

Juego de navegador sobre la liga española. Eliges un club real (Real Madrid, Barcelona y Atlético están vetados), con su plantilla y su calendario reales, y vives una temporada inventada: los partidos se simulan según pasa el tiempo, los tuyos se acumulan hasta que pulses jugar y las noticias salen de lo que ocurre y de lo que escribís vosotros.

## Qué trae

- **Temporada** de 38 jornadas con los 20 equipos y 496 jugadores. Cada 3, 6, 12 o 24 horas arranca una jornada; los partidos ajenos se siguen en directo.
- **Partidos** con vista de campo, narración, cinco cambios, órdenes tácticas y charla de motivación. El resultado siempre lo decide la simulación.
- **Plantilla** con cansancio, lesiones, sanciones, moral y química.
- **Mercado**: negocias fichajes y vendes a tus jugadores.
- **La Gaceta de la Grada**: periódico inventado, con editor para escribir vuestras noticias.
- **Ligas con amigos**: la misma temporada para todos, cada persona con un club. Se entra con un enlace, sin registro.
- **Draft** y **cromos** para jugar entre jornada y jornada.
- Teclado, mando, ratón y pantalla táctil.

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

## Cómo funcionan las ligas con amigos

No hay servidor propio. Cada navegador publica sus partidos, fichajes y noticias en relés públicos de Nostr, firmados y cifrados con una clave que sale del código de la liga. Sin el código no se pueden leer. Los relés son gratuitos y de terceros: si fallan, el juego sigue con la última copia guardada y vuelve a enviar los datos más tarde. Cada participante calcula sus propios resultados, así que es un juego entre gente de confianza: no está protegido contra trampas.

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
- Resultados, medias, fichajes y noticias son inventados.

Proyecto sin relación con LaLiga ni con los clubes.
