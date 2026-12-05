# Tecnogames

Guías y walkthroughs de videojuegos en español, pensadas para leer con la consola en la mano (también en móvil y ordenador).

## Guías

| Guía | Estado | Ruta |
|---|---|---|
| Star Ocean (Super Famicom) | Disponible | `guias/star-ocean/` |
| Digimon Story Time Stranger | Próximamente | — |
| Dragon Quest XI | Próximamente | — |

## Estructura

- `index.html`: portada de Tecnogames.
- `assets/tg.css`: estilos compartidos (amarillo y blanco, maqueta de wiki de guías).
- `assets/guide.js`: índice lateral, un capítulo por vista, progreso, buscador, tamaño de texto, teclado y mando.
- `assets/scenes.js`: ilustraciones originales en SVG de cada capítulo.
- `guias/<juego>/index.html`: cada guía. Cada capítulo es una `<section class="ch">` y cada paso un `<h3 id="…">`.
- La web se publica con GitHub Pages desde la rama `main` (carpeta raíz).

## Añadir capturas propias

1. Haz la captura en la consola (o el emulador).
2. Guárdala en `guias/star-ocean/capturas/` con el nombre del paso en el que debe aparecer, en `.jpg`, `.png` o `.webp`.
3. Añade el nombre del archivo a `guias/star-ocean/capturas/lista.json`, por ejemplo `["velcant-ben.jpg", "parj-rojas.png"]`.
4. Sube los cambios: la captura aparece debajo del título de ese paso.

Nombres disponibles para Star Ocean:

### Inicio de la guía

- `inicio-uso.jpg` · Cómo usar esta guía
- `inicio-imperdibles.jpg` · Lo que no puedes perderte
- `inicio-nombres.jpg` · Nombres en la versión original y en el remake
- `inicio-glosario.jpg` · Términos rápidos

### Prólogo

- `intro-escena.jpg` · La escena de apertura
- `intro-ladrones.jpg` · Ladrones en Clatos
- `intro-clatos.jpg` · Clatos a la mañana siguiente
- `intro-cool.jpg` · Camino de Cool
- `intro-sur.jpg` · Desvío opcional: el sur de Clatos
- `intro-metox.jpg` · Mount Metox
- `intro-calnus.jpg` · A bordo de la Calnus

### El pasado

- `pasado-ropa.jpg` · Ropa para Iria
- `pasado-hot.jpg` · Hot
- `pasado-cius.jpg` · Cius y el pase
- `pasado-metox.jpg` · Otra vez por Mount Metox
- `pasado-portmis.jpg` · Portmis
- `pasado-decision.jpg` · El pago de Badam y la gran decisión

### Guarida de Velcant

- `velcant-ben.jpg` · El marinero Ben
- `velcant-consejos.jpg` · Cómo afrontar la guarida
- `velcant-p1.jpg` · Primera y segunda planta
- `velcant-flint.jpg` · El primer jefe y la Flint Stone
- `velcant-p2.jpg` · Hacia el fondo de la guarida
- `velcant-ocarina.jpg` · La chica gata y la Ocarina
- `velcant-ruta.jpg` · ¿Por dónde sigo?

### Astral con Cius

- `cius-otanim.jpg` · Otanim
- `cius-tatoroy.jpg` · Camino de Tatoroy
- `cius-arena.jpg` · Tatoroy y la arena
- `cius-cueva.jpg` · La cueva de Astral
- `cius-interruptor.jpg` · La sala del interruptor
- `cius-castillo.jpg` · El pueblo de Astral
- `cius-noche.jpg` · La misión nocturna con Fear
- `cius-regalo.jpg` · El regalo de Fear

### Astral con Ashlay

- `ashlay-ida.jpg` · Otanim y el camino a Tatoroy
- `ashlay-reclutar.jpg` · Reclutar a Ashlay
- `ashlay-cueva.jpg` · La cueva, a la vuelta
- `ashlay-warren.jpg` · En casa de Warren
- `ashlay-noche.jpg` · La noche del asalto
- `ashlay-regalo.jpg` · El regalo de Fear

### Astral con Fear

- `fear-ida.jpg` · Otanim, Tatoroy y el barco
- `fear-carcel.jpg` · La fuga de Fear
- `fear-cueva.jpg` · La salida por la cueva

### Templo de Parj

- `parj-camino.jpg` · El camino al templo
- `parj-falso.jpg` · El templo de la entrada
- `parj-joshua.jpg` · Joshua y el templo verdadero
- `parj-gotas.jpg` · Las salas de las gotas
- `parj-interruptores.jpg` · Los dos interruptores
- `parj-rojas.jpg` · El puzle de las gotas rojas
- `parj-decision.jpg` · ¿Se queda Joshua?

### Hacia Van

- `van-tropp.jpg` · Rumbo a Tropp
- `van-troppciudad.jpg` · Tropp
- `van-rodeo.jpg` · El rodeo por Portmis y la arena
- `van-ecdart.jpg` · Ecdart
- `van-foster.jpg` · Misión secundaria: el bosque de Foster
- `van-ionis.jpg` · Ionis: Marvel y Ronixis
- `van-camino.jpg` · Camino de Van

### Laberinto de la Prueba

- `lab-van.jpg` · Van I Il
- `lab-entrada.jpg` · Primer combate y retirada
- `lab-castillo.jpg` · Los tesoros del castillo
- `lab-ruta.jpg` · La ruta por el laberinto
- `lab-puzle.jpg` · El puzle de los interruptores
- `lab-emblema.jpg` · El Emblema de Van

### Sylvalant

- `syl-camino.jpg` · Camino de Dulce
- `syl-capital.jpg` · La capital
- `syl-castillo.jpg` · Los tesoros del castillo
- `syl-puertos.jpg` · Los puertos se abren
- `syl-reclutas.jpg` · Huecos libres en el grupo

### Moore

- `moore-entrada.jpg` · La sala del tesoro
- `moore-p1.jpg` · Primera planta
- `moore-p2.jpg` · Segunda planta y jefe
- `moore-emblema.jpg` · La recompensa del rey

### Astral y Santuario de Parj

- `santuario-astral.jpg` · El Emblema de Astral
- `santuario-acceso.jpg` · De vuelta al templo
- `santuario-verde.jpg` · Las pasarelas verdes
- `santuario-roja.jpg` · La tarjeta roja
- `santuario-azul.jpg` · La tarjeta azul
- `santuario-final.jpg` · Hacia el Ojo de la Verdad

### Mundo Demoníaco

- `demonio-argasi.jpg` · Del Argasi
- `demonio-preparacion.jpg` · Preparativos
- `demonio-ruta.jpg` · La ruta hasta el laboratorio

### Laboratorio

- `lab-enemigos.jpg` · Los enemigos del laboratorio
- `lab-primera.jpg` · Primera zona
- `lab-estasis.jpg` · La sala de la estasis
- `lab-final.jpg` · El último tramo

### Torre Revorse

- `revorse-llegada.jpg` · Llegada a Fargett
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

## Controles

- Teclado: `←` `→` cambian de capítulo, `/` abre el buscador, `M` el índice.
- Mando: `L1` `R1` cambian de capítulo, `Start` abre el índice, `Select` el buscador y la cruceta desplaza el texto.
