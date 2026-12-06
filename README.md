# Tecnogames

Guías de videojuegos en español y listados de mods de cada juego, pensados para leer con la consola en la mano (también en móvil y ordenador).

## Juegos

| Juego | Guía | Ficha |
|---|---|---|
| The Witcher 3: Wild Hunt | — | `juego.html?j=the-witcher-3` |
| Final Fantasy Resonance | — | `juego.html?j=final-fantasy-resonance` |
| Dragon Quest XI S | En preparación | `juego.html?j=dragon-quest-xi` |
| Trails in the Sky 2nd Chapter | — | `juego.html?j=trails-in-the-sky-2nd` |
| Crimson Desert | — | `juego.html?j=crimson-desert` |
| Kingdom Come: Deliverance II | — | `juego.html?j=kingdom-come-2` |
| Star Ocean (Super Famicom) | `guias/star-ocean/` | `juego.html?j=star-ocean` |
| Digimon Story Time Stranger | En preparación | `juego.html?j=digimon-story-time-stranger` |

Los juegos que se añadan desde la web aparecen al principio del carrusel.

## Estructura

- `index.html`: portada con el juego destacado y el carrusel de juegos.
- `juego.html?j=<id>`: ficha de cada juego con sus apartados «Ficha» y «Listado de mods» (`#mods` abre directamente el listado).
- `data/juegos.js`: datos de todos los juegos (textos, imágenes, color, enlaces de Steam y Nexus Mods, y mods). Es JSON dentro de `window.TG_JUEGOS = [...]`.
- `img/juegos/`: ilustración grande (`<id>.jpg`) y miniatura del carrusel (`<id>-mini.jpg`) de cada juego.
- `assets/home.css`, `assets/home.js`, `assets/juego.js`: portada y fichas.
- `assets/peticiones.js`: ventanas «Añadir juego», «Añadir mod» y «Eliminar juego» (con el botón «¿Cómo hacerlo?»).
- `assets/extras.js`: duración (HowLongToBeat), tráiler de fondo a los 2 s y ventana «Guías oficiales de internet».
- `.github/workflows/peticiones.yml` y `.github/scripts/peticiones.py`: la automatización que atiende esas peticiones.
- `assets/tg.css`, `assets/guide.js`: maqueta de las guías (amarillo y blanco), índice lateral, progreso, buscador, teclado y mando.
- `assets/scenes.js`: ilustraciones originales en SVG.
- `guias/<juego>/index.html`: cada guía. Cada capítulo es una `<section class="ch">` y cada paso un `<h3 id="…">`.
- La web se publica con GitHub Pages desde la rama `main` (carpeta raíz).

## Añadir un juego o un mod desde la web

- **Añadir juego**: el botón `+` de la barra lateral o la última casilla del carrusel. Se escribe el nombre del juego.
- **Añadir mod**: en la ficha de cada juego, apartado «Listado de mods», botón «Añadir mod». Se pega el nombre del mod.
- **Eliminar juego**: botón de la papelera en la ficha de cada juego. Se confirma igual que las demás peticiones; la Action quita el juego de `data/juegos.js` y borra sus imágenes de `img/juegos/`. La carpeta `guias/` no se toca.

Al confirmar se abre GitHub con la petición ya escrita (un issue). Al pulsar el botón verde para crearla, la Action `Peticiones de Tecnogames`:

- para un mod, lo busca en Nexus Mods dentro de ese juego y lo apunta al final de la lista con su enlace, versión, autor y resumen;
- para un juego, lo busca en Steam (y, si no está, en PlayStation Store, p. ej. GTA VI) y crea su ficha (fecha, estudio, editora, género y descripción) con la ilustración grande y la miniatura de su página de Steam.

Después guarda los cambios, contesta en el issue con lo que ha hecho y lo cierra. La web se actualiza sola en un par de minutos; mientras tanto la petición aparece como «Preparando…» o «Buscando…». Solo se atienden los issues del dueño del repositorio.

Para probarla sin guardar nada: pestaña Actions → «Peticiones de Tecnogames» → «Run workflow», con «Solo probar» marcado.

## Datos extra de cada juego (duración, tráiler y guías)

Estos datos están en `data/juegos.js`, dentro de cada juego:

- `hltb`: horas de HowLongToBeat (`horas`: principal, extras, completista; `dlc`: lista con sus horas). HowLongToBeat no tiene API pública, así que **para un juego nuevo hay que pedírselo a Claude en el chat**.
- `trailer`: `id` del vídeo oficial de YouTube. Sale de fondo a los 2 segundos, sin sonido (botones para activar el sonido o volver a la imagen). No se reproduce con «reducir movimiento» ni con ahorro de datos.
- `guias`: guías de internet con `fuente`, `titulo`, `url`, `idioma`, `palabras`, `paginas` y `est` (estimación). Se mide recorriendo todas las páginas de cada guía; para un juego nuevo hay que pedirlo en el chat.
- «Convertir guía en oficial de Tecnogames» copia una frase lista para pegar en el chat: la conversión (reescribir la guía con palabras propias en el formato de la de Star Ocean) la hace Claude, no la web.

## Editar los datos a mano

`data/juegos.js` tiene que seguir siendo JSON válido (comillas dobles y sin coma tras el último elemento). Un mod:

```json
{ "nombre": "Nombre del mod", "url": "https://www.nexusmods.com/...", "version": "1.2", "nota": "Para qué lo uso", "requiere": ["Otro mod"] }
```

Solo `nombre` y `url` son obligatorios. El orden de la lista es el orden de instalación. La ficha muestra el número de mods, la web de origen (Nexus Mods, Steam Workshop, GitHub…) y un botón para copiar la lista entera con sus enlaces.

## Controles

- Portada: `←` `→` o la cruceta cambian de juego, `Enter` o `A` abre el botón principal, `M`, `X` o `Y` abren el listado de mods, `/` el buscador y `Select` añade un juego.
- Ficha: `←` `→` cambian entre «Ficha» y «Listado de mods», `Y` añade un mod y `Esc` o `B` vuelven a la portada (o cierran la ventana de añadir).
- Guía: `←` `→` cambian de capítulo, `/` abre el buscador y `M` el índice. Con mando, `L1` `R1` cambian de capítulo, `Start` abre el índice, `Select` el buscador y la cruceta desplaza el texto.

## Añadir capturas propias a la guía de Star Ocean

1. Haz la captura en la consola (o el emulador).
2. Guárdala en `guias/star-ocean/capturas/` con el nombre del paso en el que debe aparecer, en `.jpg`, `.png` o `.webp`.
3. Añade el nombre del archivo a `guias/star-ocean/capturas/lista.json`, por ejemplo `["velcant-ben.jpg"]`.
4. Sube los cambios: la captura aparece debajo del título de ese paso.

Nombres disponibles:

### Todo lo que necesitas para terminar Star Ocean

- `inicio-uso.jpg` · Cómo usar esta guía
- `inicio-imperdibles.jpg` · Lo que no puedes perderte
- `inicio-nombres.jpg` · Nombres en la versión original y en el remake
- `inicio-glosario.jpg` · Términos rápidos

### Prólogo: Clatos y Cool

- `intro-escena.jpg` · La escena de apertura
- `intro-ladrones.jpg` · Ladrones en Clatos
- `intro-clatos.jpg` · Clatos a la mañana siguiente
- `intro-cool.jpg` · Camino de Cool
- `intro-sur.jpg` · Desvío opcional: el sur de Clatos
- `intro-metox.jpg` · Mount Metox
- `intro-calnus.jpg` · En la cumbre

### El pasado

- `pasado-ropa.jpg` · Ropa para Iria
- `pasado-hot.jpg` · Hot
- `pasado-cius.jpg` · El encargo y el pase
- `pasado-metox.jpg` · Otra vez por Mount Metox
- `pasado-portmis.jpg` · Portmis
- `pasado-decision.jpg` · El pago de Badam y la gran decisión

### La Guarida de Velcant

- `velcant-ben.jpg` · El marinero Ben
- `velcant-consejos.jpg` · Cómo afrontar la guarida
- `velcant-p1.jpg` · Primera y segunda planta
- `velcant-flint.jpg` · La tercera planta
- `velcant-p2.jpg` · Hacia el fondo de la guarida
- `velcant-ocarina.jpg` · Al fondo del pasillo
- `velcant-ruta.jpg` · ¿Por dónde sigo?

### Astral con Cius

- `cius-otanim.jpg` · Otanim
- `cius-tatoroy.jpg` · Camino de Tatoroy
- `cius-arena.jpg` · Tatoroy y la arena
- `cius-cueva.jpg` · La cueva de Astral
- `cius-interruptor.jpg` · La sala del interruptor
- `cius-castillo.jpg` · El pueblo de Astral
- `cius-noche.jpg` · La noche en Astral
- `cius-regalo.jpg` · A la mañana siguiente

### Astral con Ashlay

- `ashlay-ida.jpg` · Otanim y el camino a Tatoroy
- `ashlay-reclutar.jpg` · Reclutar a Ashlay
- `ashlay-cueva.jpg` · La cueva de Astral
- `ashlay-warren.jpg` · En casa de Warren
- `ashlay-noche.jpg` · La noche en Astral
- `ashlay-regalo.jpg` · De vuelta en el castillo

### Astral sin Cius ni Ashlay

- `fear-ida.jpg` · Otanim, Tatoroy y el barco
- `fear-carcel.jpg` · La noche en Astral
- `fear-cueva.jpg` · La salida por la cueva

### El Templo de Parj

- `parj-camino.jpg` · El camino al templo
- `parj-falso.jpg` · El templo de la entrada
- `parj-joshua.jpg` · La escalera del claro
- `parj-gotas.jpg` · Las salas de las gotas
- `parj-interruptores.jpg` · Los dos interruptores
- `parj-rojas.jpg` · El puzle de las gotas rojas
- `parj-decision.jpg` · A la salida del templo

### Hacia el continente de Van

- `van-tropp.jpg` · Rumbo a Tropp
- `van-troppciudad.jpg` · Tropp
- `van-rodeo.jpg` · El rodeo por Portmis y la arena
- `van-ecdart.jpg` · Ecdart
- `van-foster.jpg` · Misión secundaria: el bosque
- `van-ionis.jpg` · Ionis
- `van-camino.jpg` · Camino de Van

### Van I Il

- `lab-van.jpg` · Van I Il
- `lab-entrada.jpg` · Primer combate y retirada
- `lab-castillo.jpg` · Los tesoros del castillo
- `lab-ruta.jpg` · La ruta por el laberinto
- `lab-puzle.jpg` · El puzle de los interruptores
- `lab-emblema.jpg` · La audiencia con el rey

### El Emblema de Sylvalant

- `syl-camino.jpg` · Camino de Dulce
- `syl-capital.jpg` · La capital
- `syl-castillo.jpg` · Los tesoros del castillo
- `syl-puertos.jpg` · Los puertos se abren
- `syl-reclutas.jpg` · Huecos libres en el grupo

### El Emblema de Moore

- `moore-entrada.jpg` · La sala del tesoro
- `moore-p1.jpg` · Primera planta
- `moore-p2.jpg` · Segunda planta
- `moore-emblema.jpg` · La recompensa del rey

### El Emblema de Astral

- `santuario-astral.jpg` · El Emblema de Astral
- `santuario-acceso.jpg` · De vuelta al templo
- `santuario-verde.jpg` · Las pasarelas verdes
- `santuario-roja.jpg` · La tarjeta roja
- `santuario-azul.jpg` · La tarjeta azul
- `santuario-final.jpg` · La puerta del fondo

### El Mundo Demoníaco

- `demonio-argasi.jpg` · La entrada
- `demonio-preparacion.jpg` · Preparativos
- `demonio-ruta.jpg` · La ruta por el Mundo Demoníaco

### El Laboratorio del Tiempo y el Espacio

- `lab-enemigos.jpg` · Los enemigos del laboratorio
- `lab-primera.jpg` · Primera zona
- `lab-estasis.jpg` · La sala de la estasis
- `lab-final.jpg` · El último tramo

### La última etapa

- `revorse-llegada.jpg` · Llegada
- `revorse-salas.jpg` · El primer salón y sus puertas
- `revorse-interruptor.jpg` · El interruptor y la subida
- `revorse-cinco.jpg` · Las cinco salas
- `revorse-jefe.jpg` · El combate final

### Después del final

- `epilogo-oracle.jpg` · La habilidad Oracle
- `epilogo-laboratorio.jpg` · Los últimos tesoros del laboratorio

### Personajes reclutables

- `personajes-tabla.jpg` · Todos los reclutas
- `personajes-consejos.jpg` · Combinaciones recomendadas

### Créditos y fuentes

- `fuentes-lista.jpg` · Fuentes
- `fuentes-capturas.jpg` · Capturas de pantalla


## Calendario de estrenos

`calendario.html` es un calendario de lanzamientos de videojuegos y de estrenos de películas en cines (botón del calendario en la barra lateral de la portada).

- **Qué se ve:** tira de meses y días (los días con estreno llevan la portada en un círculo), detalles del estreno elegido a la izquierda (portada grande, ficha, sinopsis y botón de tráiler) y la lista de estrenos a la derecha, de más reciente a menos reciente (se puede cambiar el orden).
- **Añadir:** botón amarillo «Añadir estreno». Abre GitHub con la petición escrita (como «Añadir juego»); la Action `.github/workflows/peticiones.yml` la procesa con `.github/scripts/estrenos.py`.
  - Videojuegos: IGDB (si el repositorio tiene los secretos `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET`, que son gratuitos en dev.twitch.tv) y, si no hay claves o no lo encuentra, Steam y PlayStation Store. Lo que venga en inglés se traduce al español.
  - Películas: Filmaffinity (ficha, fecha de estreno en España, póster y tráiler).
- **Datos:** `data/estrenos.js` y portadas en `img/estrenos/`. El formato de cada estreno está explicado en la cabecera del archivo.
- **Quitar:** botón «Quitar» en los detalles (pide confirmación y abre la petición `estreno-eliminar`).
