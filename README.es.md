<p align="center">
  <img src="static/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">Meal Planner</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>Español</strong>
</p>

<p align="center">
  Las comidas de la semana planificadas con un clic, para familias que guardan sus recetas en <a href="https://mealie.io">Mealie</a>. Para cocinar día a día o en batch cooking.
</p>

<p align="center">
  Pensado primero para el móvil, y se puede instalar en su pantalla de inicio como una app.
</p>

<p align="center">
  <img alt="Licencia: MIT" src="https://img.shields.io/badge/license-MIT-green">
  <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-brightgreen">
  <img alt="Svelte 5" src="https://img.shields.io/badge/Svelte-5-orange">
  <img alt="SvelteKit 3" src="https://img.shields.io/badge/SvelteKit-3-orange">
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/WCAG-2.2%20AA-purple">
</p>

<p align="center">
  <a href="https://github.com/kijart/meal-planner/releases"><img alt="Última versión" src="https://img.shields.io/github/v/tag/kijart/meal-planner?sort=semver&label=version"></a>
  <a href="https://github.com/kijart/meal-planner/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/kijart/meal-planner/ci.yml?branch=master&label=CI"></a>
  <a href="https://github.com/kijart/meal-planner/blob/master/.github/dependabot.yml"><img alt="Dependabot activado" src="https://img.shields.io/badge/Dependabot-enabled-025e8c?logo=dependabot"></a>
</p>

<p align="center">
  <a href="https://github.com/kijart/meal-planner/pkgs/container/meal-planner"><img alt="ghcr.io/kijart/meal-planner" src="https://img.shields.io/badge/ghcr.io-kijart%2Fmeal--planner-blue?logo=github"></a>
  <a href="https://hub.docker.com/r/kijart/meal-planner"><img alt="Docker Hub kijart/meal-planner" src="https://img.shields.io/docker/v/kijart/meal-planner?sort=semver&label=Docker%20Hub&logo=docker&logoColor=white"></a>
  <img alt="Tamaño de la imagen" src="https://img.shields.io/docker/image-size/kijart/meal-planner?sort=semver&label=image">
  <img alt="Plataformas: amd64, arm64" src="https://img.shields.io/badge/platforms-amd64%20%7C%20arm64-lightgrey">
</p>

<p align="center">
  <a href="https://kijart.github.io/meal-planner/es/"><strong>Web</strong></a>
  &nbsp;·&nbsp;
  <a href="#puesta-en-marcha"><strong>Puesta en marcha</strong></a>
  &nbsp;·&nbsp;
  <a href="#recetas-en-mealie"><strong>Recetas en Mealie</strong></a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md"><strong>Contribuir</strong></a>
</p>

<img src="docs/images/es/screen-week.png" alt="La pantalla Semana: siete días de comidas y cenas con su tipo de proteína, el reparto cumplido y los platos de cada sesión de cocina. Tema claro a la izquierda, oscuro a la derecha" width="1280">

## Contenido <!-- omit in toc -->

- [Por qué](#por-qué)
- [Funciones](#funciones)
- [En el móvil](#en-el-móvil)
- [Cómo trabaja con Mealie](#cómo-trabaja-con-mealie)
- [Requisitos](#requisitos)
- [Puesta en marcha](#puesta-en-marcha)
- [Configuración](#configuración)
  - [Contraseña](#contraseña)
- [Recetas en Mealie](#recetas-en-mealie)
  - [Qué necesita una receta](#qué-necesita-una-receta)
- [Datos, copias de seguridad y cambio de servidor](#datos-copias-de-seguridad-y-cambio-de-servidor)
- [Privacidad](#privacidad)
- [Accesibilidad](#accesibilidad)
- [Limitaciones conocidas](#limitaciones-conocidas)
- [Capturas](#capturas)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Desarrollo](#desarrollo)
- [Herramientas de recetas](#herramientas-de-recetas)
- [Uso de IA](#uso-de-ia)
- [Contribuir](#contribuir)
- [Licencia](#licencia)

## Por qué

[Mealie](https://mealie.io) es un gran sitio para guardar las recetas de la familia, y tiene un calendario de menús y listas de la compra. Aun así, rellenar ese calendario cada semana cuesta: elegir platos que equilibren legumbre, pescado y huevo, no repetir lo de la semana pasada, acertar con lo que le gusta a la familia y, en batch cooking, calcular qué cocinar el domingo para que aguante hasta el jueves.

Meal Planner se encarga de esa parte. Lee las recetas de Mealie, planifica la semana con las reglas de la casa en un clic y guarda el menú y la lista de la compra en Mealie.

**Es un complemento de Mealie, no un sustituto.** Necesita un Mealie en marcha, y Mealie sigue siendo el sitio de las recetas, el calendario y la lista de la compra. Sobre Mealie añade:

- un reparto semanal por tipo de proteína (p. ej. 3 de legumbre, 1 de pescado azul, 2 de huevo) y reglas de variedad;
- generación con un clic, con platos sueltos que se cambian o se fijan;
- raciones ajustadas a cada persona de la familia;
- para batch cooking: sesiones de cocina, reglas de conservación en nevera y congelador, un inventario del congelador y avisos para descongelar.

## Funciones

- **Dos formas de cocinar**, que se eligen en **Ajustes → Días de cocina** y se pueden cambiar cuando se quiera sin perder nada:
  - **Día a día** (la predeterminada): cada plato se cocina el día que se come. La semana se planifica con el reparto, la variedad y las favoritas, y se envía una lista de la compra a Mealie. Las recetas no necesitan datos de conservación.
  - **Batch cooking**: los platos se cocinan en una o dos sesiones a la semana y se guardan en la nevera o el congelador. Añade **Sesiones** y **Congelador**.
- **Semana:** genera la semana a partir de las comidas que planifica la casa y del reparto de proteínas (legumbre, pescado, pescado azul, huevo, carne, carne blanca). Cada plato se puede cambiar (**Cambiar**) o fijar (**Fijar**) para que se mantenga en la siguiente generación. **Confirmar semana** guarda el menú en Mealie, con una lista de la compra para la semana (día a día) o una por sesión de cocina (batch cooking).
- **Sesiones** (batch cooking): qué cocinar en cada sesión, con las raciones ajustadas a la familia, los días en que se come cada plato, qué congelar y una lista de ingredientes para ir marcando. Un plato que se congela bien se puede cocinar doble para llenar el congelador.
- **Congelador** (batch cooking): qué hay congelado, cuántas raciones quedan y cuándo caduca. Los platos congelados se proponen en las semanas siguientes y sus raciones se descuentan al comerlos. Los avisos para descongelar van al calendario de Mealie.
- **Ajustes:**
  - el idioma del planificador (inglés o español), que también se usa en las notas y los nombres de las listas de la compra que escribe en Mealie;
  - la familia y cuánto come cada persona;
  - qué comidas de la semana se planifican (comida y cena, cualquier día) y cuántas de cada proteína;
  - cómo cocina la casa y los días de cocina: día a día con el día en que empieza la semana, o batch cooking con una sesión principal, que marca el inicio de la semana del planificador, y una segunda opcional;
  - la variedad (semanas sin repetir un plato, preferencia por las favoritas, cada cuánto un plato cubre dos días de la misma semana);
  - los requisitos de las recetas (aptas para bebé, bajas en sal);
  - qué categoría y qué etiquetas de Mealie corresponden a los platos principales, a cada tipo de proteína y a cada requisito (ver [Recetas en Mealie](#recetas-en-mealie)).
    Los ajustes se pueden exportar e importar en JSON. **Borrar datos** borra las semanas, el congelador o los ajustes tras una confirmación que muestra qué se va; al borrar las semanas también se borran las entradas del menú y las listas de la compra que el planificador creó en Mealie.
- **Reglas de conservación** (batch cooking): un plato solo se pone en un día al que llega fresco desde una sesión, o congelado. Los platos que se comen el día de una sesión se cocinan en esa sesión.
- **Cada semana guarda sus ajustes:** cambiar **Ajustes** nunca altera una semana ya generada; **Generar de nuevo** aplica los ajustes nuevos. Las semanas guardadas antes de cambiar el día de la sesión principal se siguen pudiendo ver, como historial de solo lectura.
- **Ayuda:** una guía dentro de la app con la rutina semanal.
- **Pensado primero para el móvil** y se puede instalar en la pantalla de inicio (ver [En el móvil](#en-el-móvil)).
- Contraseña compartida opcional, tema claro y oscuro, funciona sin JavaScript, hecho para cumplir WCAG 2.2 AA.

## En el móvil

El planificador está pensado primero para el móvil: la navegación está abajo, al alcance del pulgar; **Confirmar semana** sigue a la vista al desplazarse, y los botones son lo bastante grandes para pulsarlos (44 px). En una pantalla ancha, las mismas páginas se reparten en columnas.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/es/week-phone-dark.png">
    <img src="docs/images/es/week-phone-light.png" alt="La pantalla Semana en un móvil: los días uno debajo de otro y Confirmar semana fijo sobre la barra inferior con Semana, Sesiones, Congelador y Ajustes" width="300">
  </picture>
</p>

Para instalarlo en la pantalla de inicio, se abre el planificador en el navegador y:

- **iPhone y iPad (Safari):** Compartir → **Añadir a pantalla de inicio**.
- **Android (Chrome):** menú ⋮ → **Instalar aplicación** (o **Añadir a pantalla de inicio**).
- **Android (Firefox):** menú ⋮ → **Instalar** (o **Añadir a pantalla de inicio**).

A partir de entonces se abre a pantalla completa desde su propio icono, sin la barra del navegador. En Android solo se instala como app con HTTPS (o en `localhost`); con HTTP en la red de casa, el navegador añade un acceso directo que se abre en una pestaña. La **Ayuda** del planificador muestra los mismos pasos.

## Cómo trabaja con Mealie

- Las recetas, las imágenes, el calendario de menús y las listas de la compra están en Mealie.
- El planificador lee las recetas con la API de Mealie (con un token) y guarda su propia base de datos pequeña: ajustes, semanas, congelador y una copia de las recetas de plato principal. En cada visita pide a Mealie el listado de recetas y solo vuelve a descargar las que se han añadido o editado desde entonces, así que abrir el planificador sigue siendo rápido.
- La semana es del planificador. Confirmar de nuevo una semana sustituye las entradas del menú y las listas de la compra que creó antes, así que se pierden los cambios hechos directamente en ellas en Mealie. Los cambios se hacen en el planificador y se vuelve a confirmar.

## Requisitos

- Docker con Compose (o Podman con `podman compose`).
- Solo para desarrollo: Node 24.

## Puesta en marcha

1. Copiar el archivo de entorno:

   ```sh
   cp .env.example .env
   chmod 600 .env
   mkdir -p data/planner
   ```

   `.env` guarda el token de Mealie y la contraseña del planificador, así que solo debe poder leerlo su dueño.

2. Arrancar Mealie solo:

   ```sh
   docker compose up -d mealie
   ```

3. Abrir <http://localhost:9000> y entrar con el administrador por defecto de Mealie, `changeme@example.com` / `MyPassword`. **Cambiar esa contraseña enseguida.**
4. Crear un token de API en <http://localhost:9000/user/profile/api-tokens> y ponerlo en `.env` como `MEALIE_TOKEN`.
5. Arrancarlo todo:

   ```sh
   docker compose up -d
   ```

6. Abrir <http://localhost:3000>, ir a **Ajustes** y describir la casa. La **Ayuda** explica el resto.

Compose construye la imagen del planificador desde esta carpeta. También se publica para amd64 y arm64 (sirve una Raspberry Pi 4 o 5) como `ghcr.io/kijart/meal-planner` y, con las mismas etiquetas, como `kijart/meal-planner` en Docker Hub. Para usarla en lugar de construirla, se descomenta la línea `image:` del planificador en `compose.yaml` y se quita `build:`.

`docker compose ps` debe mostrar los dos servicios como `healthy`. **Ajustes → Mealie** muestra si el planificador llega a Mealie. Cuando no llega, el aviso distingue un Mealie que no responde (parado, con un `MEALIE_URL` incorrecto o sin respuesta en 10 segundos) de uno que no acepta el token (`MEALIE_TOKEN`).

El planificador tiene que saber la dirección exacta desde la que se abre, o rechaza los envíos de formularios. Si se abre en otra dirección que no sea `http://localhost:3000`, hay que poner esa dirección en `PLANNER_PUBLIC_URL`. Una dirección IP y un nombre de host son orígenes distintos (`http://192.168.1.10:3000` no es `http://casa.local:3000`), así que se usa la que abren los móviles.

### Actualizar

Construyendo desde esta carpeta:

```sh
git pull
docker compose up -d --build
```

Con la imagen publicada:

```sh
docker compose pull
docker compose up -d
```

Lo que cambia en cada versión está en la [página de versiones](https://github.com/kijart/meal-planner/releases).

La etiqueta `latest` sigue cada cambio en `master`, publicado como versión o no. Para actualizar solo con versiones publicadas se usa la versión mayor (`ghcr.io/kijart/meal-planner:1`), que se salta los cambios incompatibles, o una exacta (`:1.0.0`) para actualizar a mano.

## Configuración

Toda la configuración va en `.env`, en la raíz del repositorio (git lo ignora):

| Variable             | Para qué sirve                                                                                                                                                                      | En `.env.example`       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `MEALIE_TOKEN`       | Token de la API de Mealie (obligatorio). No se sube nunca al repositorio.                                                                                                           | `change-me`             |
| `MEALIE_PUBLIC_URL`  | Dirección de Mealie tal como se abre en el navegador, para los enlaces a las recetas.                                                                                               | `http://localhost:9000` |
| `MEALIE_URL`         | Dirección de Mealie para los comandos que se ejecutan en el equipo (`npm run dev`, exportar recetas). El contenedor siempre usa `http://mealie:9000`.                               | `http://localhost:9000` |
| `PLANNER_PUBLIC_URL` | Dirección desde la que se abre el planificador (ver arriba).                                                                                                                        | `http://localhost:3000` |
| `PLANNER_PASSWORD`   | Contraseña compartida del planificador. Vacía significa sin contraseña.                                                                                                             | (vacía)                 |
| `MEALIE_PORT`        | Puerto del equipo para Mealie.                                                                                                                                                      | `9000`                  |
| `PLANNER_PORT`       | Puerto del equipo para el planificador.                                                                                                                                             | `3000`                  |
| `BIND_ADDRESS`       | Dirección del equipo en la que escuchan los dos puertos. `0.0.0.0` los abre a la red de casa; `127.0.0.1` los deja en local, para un proxy inverso en el mismo equipo.              | `0.0.0.0`               |
| `TZ`                 | Zona horaria, que decide qué es «hoy» y «esta semana».                                                                                                                              | `Europe/Madrid`         |
| `PUID`, `PGID`       | Usuario y grupo con los que se ejecuta el planificador. En Linux, el resultado de `id -u` e `id -g`, para que los archivos de `data/planner/` sean del usuario que ejecuta Compose. | `1000`                  |

En Linux, `data/planner/` debe existir antes del primer arranque (el paso 1 la crea) y ser del usuario indicado en `PUID` y `PGID`; si no, Docker la crea como root y el planificador no puede escribir en ella. Con Podman sin root, los usuarios del contenedor se desplazan, así que hay que añadir un `compose.override.yaml` con `services: { planner: { userns_mode: keep-id } }` para que `PUID` corresponda al usuario del equipo. Usar un volumen con nombre en lugar de `./data/planner` necesita `PUID=65532` y `PGID=65532`, el dueño de `/data` en la imagen.

### Contraseña

Se pone `PLANNER_PASSWORD` en `.env` y se reinicia el planificador (`docker compose up -d planner`). Dejarla vacía quita la protección.

- Todas las páginas piden antes la contraseña. «Recordarme en este dispositivo» mantiene la sesión iniciada 180 días. Sin marcarlo, la sesión termina al cerrar el navegador (12 horas como mucho).
- «Cerrar sesión» está al final de **Ajustes**.
- **Cerrar sesión en los demás dispositivos**, a su lado, cierra la sesión en todos los dispositivos menos el actual, por ejemplo tras perder un móvil. Cambiar la contraseña cierra la sesión en todos.
- Las sesiones se firman con un secreto aleatorio guardado en la base de datos del planificador, así que una cookie de sesión copiada no sirve para adivinar la contraseña. Quien tenga a la vez una cookie y una copia de `planner.db` sí podría: las copias de `data/` hay que guardarlas con el mismo cuidado que `.env`.
- Tras 5 intentos fallidos desde la misma dirección, el inicio de sesión se bloquea 10 minutos.
- `/health` sigue siendo público para la comprobación de salud del contenedor y no devuelve datos.

La contraseña solo protege el planificador. Mealie tiene su propio inicio de sesión.

## Recetas en Mealie

El planificador trabaja con un conjunto fijo de conceptos: la categoría de plato principal, seis tipos de proteína (legumbre, pescado, pescado azul, huevo, carne, carne blanca) y dos requisitos (apta para bebé, baja en sal). **Ajustes → Etiquetas de Mealie** indica qué categoría y qué etiquetas del Mealie de la casa corresponden a cada uno, así que sirven cualquier nombre y cualquier idioma. Mientras no se elige ninguna, el planificador propone la etiqueta o categoría cuyo slug sea el nombre esperado en inglés o en español:

| Concepto                    | Slugs propuestos                 |
| --------------------------- | -------------------------------- |
| Plato principal (categoría) | `main-course`, `plato-principal` |
| Legumbre                    | `legumes`, `legumbre`            |
| Pescado                     | `fish`, `pescado`                |
| Pescado azul                | `oily-fish`, `pescado-azul`      |
| Huevo                       | `eggs`, `huevo`                  |
| Carne                       | `meat`, `carne`                  |
| Carne blanca                | `white-meat`, `carne-blanca`     |
| Apta para bebé              | `baby-safe`, `apto-bebe`         |
| Baja en sal                 | `low-salt`, `bajo-en-sal`        |

La elección se guarda por el id de Mealie, así que renombrar una etiqueta en Mealie la mantiene. El planificador nunca crea etiquetas: las que falten se crean en Mealie y luego se eligen en Ajustes. Semana avisa de cualquier concepto que la casa necesite y no tenga etiqueta.

### Qué necesita una receta

| Qué                                                                                      | Dónde en Mealie                      | Necesario                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| La categoría de plato principal                                                          | Categorías                           | siempre: las demás recetas no se planifican                      |
| Una etiqueta de tipo de proteína (varias si encaja en más de uno, p. ej. pescado y azul) | Etiquetas                            | siempre                                                          |
| Raciones                                                                                 | Raciones (o cantidad de rendimiento) | siempre: las raciones se calculan a partir de ellas              |
| Cada requisito que marca la casa en **Ajustes → Recetas**                                | Etiquetas                            | solo en esas casas («Aptas para bebé» viene marcado por defecto) |
| `fridge_days`, `freezable`                                                               | Ajustes de la receta → extras        | solo batch cooking                                               |
| `freezer_months`, `toddler_notes`                                                        | Ajustes de la receta → extras        | opcional                                                         |

Los extras son pares clave/valor:

| Clave            | Valor                                            | Obligatorio para batch cooking |
| ---------------- | ------------------------------------------------ | ------------------------------ |
| `fridge_days`    | días que aguanta en la nevera, p. ej. `3`        | sí                             |
| `freezable`      | `true` o `false`                                 | sí                             |
| `freezer_months` | meses que aguanta congelado, p. ej. `3`          | no (3 si falta)                |
| `toddler_notes`  | texto libre que se muestra para los más pequeños | no                             |

Un ejemplo, para una casa con etiquetas en español:

- **Nombre:** Lentejas con verduras
- **Categoría:** Plato principal
- **Etiquetas:** Legumbre, Apto bebé
- **Raciones:** 4
- **Extras:** `fridge_days` = `3`, `freezable` = `true`, `freezer_months` = `3`, `toddler_notes` = `Sin sal; chafar las lentejas`

Cocinando día a día, la misma receta funciona sin ningún extra.

**Cuando falta algo,** Semana dice «N recetas no se pueden usar» con una lista de lo que le falta a cada una (raciones, tipo de proteína y, en batch cooking, los días en la nevera o si se congela) y un enlace para arreglarla en Mealie. Una receta fuera de la categoría de plato principal, o sin un requisito que marca la casa, simplemente no se planifica ni aparece en la lista. Un concepto sin ninguna etiqueta de Mealie tiene su propio aviso, que lleva a **Ajustes → Etiquetas de Mealie**.

`toddler_notes` solo se muestra mientras «Aptas para bebé» está marcado. Las recetas que cualquiera de la casa marca como favoritas en Mealie salen más a menudo. Mealie no tiene una API para las favoritas de una casa, así que el planificador pide las recetas que cumplen el filtro `favoritedBy.householdId`, que depende de detalles internos de Mealie; está probado con la versión de Mealie que ejecuta `compose.yaml`. Si un Mealie más nuevo rechaza ese filtro, el planificador sigue planificando sin preferir las favoritas y **Semana** lo indica.

Semana lista los platos principales a los que les falta alguno de estos datos, con un enlace para arreglar cada uno en Mealie. Los ingredientes analizados en Mealie (cantidad, unidad, alimento) dan mejores listas de ingredientes y de la compra. Los alimentos y las unidades usan su nombre en plural de Mealie (el nombre plural en los ajustes del alimento o la unidad) cuando hace falta más de uno, p. ej. «2 cebollas», «10 lonchas de jamón serrano». Tras una unidad de envase o de manojo (bandeja, paquete, puñado, taza… o punnet, packet, handful, cup…) el alimento va en plural si lo tiene: «1 bandeja de champiñones». Las unidades de cuchara (cucharada, cucharadita, pizca, tablespoon, teaspoon, pinch) se redondean a cuartos. Un alimento o una unidad sin nombre plural se queda en singular. Las palabras alrededor de la cantidad («de», «al gusto» / “to taste”) y el separador decimal siguen el idioma de la app.

## Datos, copias de seguridad y cambio de servidor

Todo el estado está en `data/` (git lo ignora):

- `data/mealie/`: la base de datos de Mealie, las imágenes y sus propias copias de seguridad.
- `data/planner/`: `planner.db` (ajustes, semanas, congelador y la copia de las recetas, que se reconstruye desde Mealie si se pierde).

**Hay que parar siempre los servicios antes de copiar `data/`.** Las dos bases de datos son SQLite, y copiarlas mientras se usan puede corromperlas.

```sh
docker compose down
tar czf meal-planner-data-$(date +%F).tgz data .env
docker compose up -d
```

Ese archivo conviene guardarlo en otra máquina.

Para pasar a otro servidor (p. ej. un servidor en casa):

1. Ejecutar `docker compose down` en el servidor antiguo.
2. Copiar la carpeta entera del proyecto, con `data/` y `.env`.
3. En el servidor nuevo, cambiar `MEALIE_PUBLIC_URL` y `PLANNER_PUBLIC_URL` en `.env` por las direcciones nuevas.
4. Ejecutar `docker compose up -d`.

Mealie también ofrece Admin → Backups (`/admin/backups`) para una copia portátil de sus propios datos. Los ajustes del planificador, por separado, se pueden exportar e importar en JSON desde **Ajustes**.

Los cambios en el esquema de la base de datos se aplican solos cuando un planificador actualizado abre la base de datos por primera vez.

## Privacidad

- Todo funciona en casa: Mealie y el planificador, con sus datos en `data/`.
- Sin cuentas, sin analítica, sin telemetría y sin llamadas a servicios de terceros. El planificador solo habla con el Mealie de la casa.
- El token de Mealie y la contraseña opcional se quedan en `.env`, en el servidor. El navegador guarda como mucho dos cookies: el tema, si se elige uno, y la sesión, si hay contraseña.

## Accesibilidad

El planificador busca cumplir WCAG 2.2 AA:

- todos los formularios funcionan sin JavaScript;
- se usa entero con teclado, con el foco visible y un enlace para saltar al contenido;
- los resultados y el progreso se anuncian a los lectores de pantalla;
- tema claro y oscuro, según el sistema o elegido en **Ajustes**;
- sin animaciones cuando el sistema pide reducir el movimiento.

Los tests del navegador pasan [axe](https://github.com/dequelabs/axe-core) por todas las pantallas en ancho de escritorio y de móvil, y por las principales en modo oscuro.

## Limitaciones conocidas

- **Una casa por instalación**, con una contraseña compartida opcional y sin cuentas de usuario.
- **Hace falta Mealie.** El planificador está probado con la versión de Mealie que ejecuta `compose.yaml`, que Dependabot mantiene al día. Las favoritas dependen de un filtro de Mealie que no forma parte de su API pública (ver [Qué necesita una receta](#qué-necesita-una-receta)).
- **La semana es del planificador.** Confirmar de nuevo una semana sustituye las entradas del menú y las listas de la compra que creó en Mealie, así que se pierden los cambios hechos en ellas en Mealie.
- **Un conjunto fijo de conceptos:** una categoría de plato principal, seis tipos de proteína y dos requisitos. Solo se planifican platos principales (ni desayunos, ni entrantes, ni postres).
- **Solo inglés y español.** [Añadir un idioma](docs/adding-a-language.md) (en inglés) explica los pasos.
- **Sin modo sin conexión:** el móvil tiene que llegar al servidor de casa. Para usarlo fuera de casa, hay que ponerlo detrás de HTTPS, con un proxy inverso, o de una VPN.

## Capturas

Todas las pantallas, en claro y oscuro y en inglés y español, están en la galería de la [web](https://kijart.github.io/meal-planner/es/). `npm run screenshots` las vuelve a generar todas (ver [CONTRIBUTING](CONTRIBUTING.md#screenshots-and-website), en inglés).

## Estructura del proyecto

```text
src/lib/core/       lógica de planificación: generación, conservación, sesiones, fechas
src/lib/server/     base de datos, cliente de Mealie, servicio del planificador
src/lib/i18n/       diccionarios en inglés y español (tipados)
src/lib/ui/         componentes compartidos y funciones de textos
src/routes/         páginas: semana, sesiones, congelador, ajustes, ayuda, login
static/             logo, iconos y el manifiesto de la web app
tests/e2e/          tests de Playwright contra un Mealie simulado
tests/site/         tests de Playwright de la web
site/               la web (landing page), HTML y CSS sin más
scripts/            exportar recetas, el Mealie simulado, las capturas y la construcción de la web
tools/recipes/      cargador opcional de lotes de recetas normalizadas
docs/               guías y capturas (generadas)
compose.yaml        Mealie y el planificador
Dockerfile          la imagen del planificador
data/               datos en ejecución (git los ignora)
```

## Desarrollo

```sh
npm install
npx tsx scripts/mock-mealie.ts &   # un Mealie simulado con recetas de ejemplo
MEALIE_URL=http://localhost:9926 MEALIE_TOKEN=test-token npm run dev
```

[CONTRIBUTING.md](CONTRIBUTING.md) (en inglés) explica cómo prepararlo con un Mealie real, las comprobaciones que pasa cada cambio y las convenciones del código.

## Herramientas de recetas

**Exportar.** `npm run recipes:export` escribe todas las recetas de Mealie en una copia de solo lectura en Markdown en `recipes/` (git la ignora), útil para buscar en el recetario con un asistente de IA. Lee `.env`. Con `npm run recipes:export -- --out <carpeta>` se escribe en otra carpeta. Cada archivo escrito lleva `source_app: "mealie-export"` en su cabecera; cuando una receta ya no está en Mealie, la exportación borra solo los archivos con esa marca, y sus fotos. La cabecera también lleva `source_note`, la nota «Origen» de la receta (comentarios sobre la variante o la adaptación), o `null`. Una receta con foto la tiene junto a su archivo, con el mismo nombre y `.webp` (`lentejas.md` → `lentejas.webp`), indicada en la cabecera como `image` (con `image_version`, la versión de la foto en Mealie) y mostrada bajo la cabecera. Una foto solo se vuelve a descargar si ha cambiado en Mealie o falta.

**Cargador.** `tools/recipes/` carga lotes de recetas normalizadas en Mealie con las etiquetas y los extras que espera el planificador. Ver [tools/recipes/README.md](tools/recipes/README.md) (en inglés).

## Uso de IA

Este proyecto se ha desarrollado con ayuda de asistentes de programación con IA, usados para generar y refactorizar código. Todo el código se ha revisado y probado a mano; el diseño, las decisiones y la responsabilidad son del autor.

## Contribuir

Las contribuciones son bienvenidas, sobre todo idiomas nuevos. [CONTRIBUTING.md](CONTRIBUTING.md) explica cómo prepararlo, las comprobaciones que pasa cada cambio y las convenciones, y [Añadir un idioma](docs/adding-a-language.md) los pasos para un idioma nuevo (los dos en inglés). Los problemas de seguridad se comunican en privado, como explica [SECURITY.md](SECURITY.md).

## Licencia

[MIT](LICENSE).
