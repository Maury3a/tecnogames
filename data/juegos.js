/* Tecnogames: lista de juegos de la portada.
   Para apuntar un mod, añade un objeto al array "mods" del juego:
     { nombre: "Nombre del mod", url: "https://www.nexusmods.com/...", version: "1.2", nota: "Para qué lo uso", requiere: ["Otro mod"] }
   Solo "nombre" y "url" son obligatorios. El orden del array es el orden de instalación. */
window.TG_JUEGOS = [
  {
    id: "final-fantasy-resonance",
    titulo: "Final Fantasy Resonance",
    sub: "Square Enix · Lancarse (2026)",
    fecha: "22 oct 2026",
    generos: "Rol por turnos, HD-2D",
    desc: "El primer Final Fantasy con estilo HD-2D. Rehace para un solo jugador la primera temporada de Final Fantasy Brave Exvius, el antiguo juego para móviles, con combates por turnos en los que se puede invocar la ayuda de héroes clásicos de la saga.",
    ficha: [
      ["Lanzamiento", "22 de octubre de 2026"],
      ["Desarrolla", "Square Enix y Lancarse"],
      ["Edita", "Square Enix"],
      ["Género", "Rol por turnos con gráficos HD-2D"],
      ["Plataformas", "PC (Steam), PS5, Xbox Series X|S, Switch 2 y Switch"]
    ],
    img: "img/juegos/final-fantasy-resonance.jpg",
    mini: "img/juegos/final-fantasy-resonance-mini.jpg",
    foco: "42% 18%",
    color: "#2a0d15",
    steam: 3259780,
    mods: []
  },
  {
    id: "dragon-quest-xi",
    titulo: "Dragon Quest XI S",
    sub: "Ecos de un pasado perdido · Edición definitiva",
    fecha: "4 dic 2020",
    generos: "Rol por turnos",
    desc: "La versión ampliada de Dragon Quest XI. Al juego de 2017 le suma historias protagonizadas por cada compañero, un modo 2D al estilo de los clásicos de 16 bits, voces en japonés y la banda sonora en versión orquestal.",
    ficha: [
      ["Lanzamiento", "27 de septiembre de 2019 en Switch; 4 de diciembre de 2020 en PC, PS4 y Xbox One; 24 de septiembre de 2026 en Switch 2"],
      ["Desarrolla y edita", "Square Enix"],
      ["Género", "Rol por turnos"],
      ["Plataformas", "PC (Steam), PS4, Xbox One, Switch y Switch 2"],
      ["Guía en Tecnogames", "En preparación"]
    ],
    img: "img/juegos/dragon-quest-xi.jpg",
    mini: "img/juegos/dragon-quest-xi-mini.jpg",
    foco: "36% 30%",
    color: "#0b2240",
    steam: 1295510,
    guia: "pronto",
    mods: []
  },
  {
    id: "trails-in-the-sky-2nd",
    titulo: "Trails in the Sky 2nd Chapter",
    sub: "Remake de Trails in the Sky SC · Nihon Falcom (2026)",
    fecha: "17 sep 2026",
    generos: "Rol, JRPG",
    desc: "Remake completo de la segunda entrega de la saga Trails. Sigue justo donde termina Trails in the Sky 1st Chapter, con gráficos nuevos, música reorquestada y mejoras de comodidad, así que conviene jugar antes el primero.",
    ficha: [
      ["Lanzamiento", "17 de septiembre de 2026"],
      ["Desarrolla", "Nihon Falcom"],
      ["Edita", "Nihon Falcom y GungHo Online Entertainment"],
      ["Género", "Rol japonés"],
      ["Plataformas", "PC (Steam), PS5, Switch 2 y Switch"],
      ["Antes de empezar", "Es la continuación directa de Trails in the Sky 1st Chapter (2025)"]
    ],
    img: "img/juegos/trails-in-the-sky-2nd.jpg",
    mini: "img/juegos/trails-in-the-sky-2nd-mini.jpg",
    foco: "72% 30%",
    color: "#24112a",
    steam: 4225980,
    mods: []
  },
  {
    id: "crimson-desert",
    titulo: "Crimson Desert",
    sub: "Enhanced · versión 2.0 · Pearl Abyss",
    fecha: "19 mar 2026",
    generos: "Acción y aventura, mundo abierto",
    desc: "Aventura de mundo abierto en el continente de Pywel. Llevas a Kliff, de los Greymane, que sale a reunir a su gente después de un ataque. La actualización gratuita Enhanced (versión 2.0) añadió escenas nuevas y doblaje en español, entre otros idiomas.",
    ficha: [
      ["Lanzamiento", "19 de marzo de 2026; la versión Enhanced (2.0) llegó el 25 de agosto de 2026 como actualización gratuita"],
      ["Desarrolla y edita", "Pearl Abyss"],
      ["Género", "Acción y aventura de mundo abierto"],
      ["Plataformas", "PC (Steam y Epic), PS5, Xbox Series X|S y Mac"]
    ],
    img: "img/juegos/crimson-desert.jpg",
    mini: "img/juegos/crimson-desert-mini.jpg",
    foco: "44% 24%",
    color: "#230f0b",
    steam: 3321460,
    mods: []
  },
  {
    id: "kingdom-come-2",
    titulo: "Kingdom Come: Deliverance II",
    sub: "Warhorse Studios · Deep Silver (2025)",
    fecha: "4 feb 2025",
    generos: "Rol de acción, mundo abierto",
    desc: "Rol de acción en primera persona ambientado en la Bohemia del siglo XV. Vuelves a llevar a Henry por un mundo abierto con un planteamiento muy realista.",
    ficha: [
      ["Lanzamiento", "4 de febrero de 2025"],
      ["Desarrolla", "Warhorse Studios"],
      ["Edita", "Deep Silver"],
      ["Género", "Rol de acción de mundo abierto"],
      ["Plataformas", "PC (Steam, Epic y GOG), PS5 y Xbox Series X|S"]
    ],
    img: "img/juegos/kingdom-come-2.jpg",
    mini: "img/juegos/kingdom-come-2-mini.jpg",
    foco: "50% 22%",
    color: "#15191f",
    steam: 1771300,
    mods: []
  },
  {
    id: "star-ocean",
    titulo: "Star Ocean",
    sub: "tri-Ace · Enix (1996)",
    fecha: "19 jul 1996",
    generos: "Rol de acción",
    desc: "El primer Star Ocean, de Super Famicom. Mezcla fantasía y ciencia ficción con combates en tiempo real y un sistema de habilidades muy amplio. Tiene su guía completa en Tecnogames.",
    ficha: [
      ["Lanzamiento", "19 de julio de 1996 (solo en Japón)"],
      ["Desarrolla", "tri-Ace"],
      ["Edita", "Enix"],
      ["Género", "Rol de acción"],
      ["Plataforma", "Super Famicom; traducción al inglés de DeJap"],
      ["Remakes", "PSP (2007), PS4 y Switch"]
    ],
    img: "guias/star-ocean/img/portada.jpg",
    mini: "img/juegos/star-ocean-mini.jpg",
    foco: "88% 40%",
    color: "#0a1033",
    guia: "guias/star-ocean/",
    mods: []
  },
  {
    id: "digimon-story-time-stranger",
    titulo: "Digimon Story Time Stranger",
    sub: "Bandai Namco · Media.Vision (2025)",
    fecha: "3 oct 2025",
    generos: "Rol por turnos, colección de monstruos",
    desc: "La primera entrega de Digimon Story en más de diez años: un rol por turnos en el que reúnes, entrenas y haces digievolucionar a tu equipo mientras viajas entre el mundo humano y el digital.",
    ficha: [
      ["Lanzamiento", "3 de octubre de 2025 en PC, PS5 y Xbox Series X|S; 10 de julio de 2026 en Switch y Switch 2"],
      ["Desarrolla", "Media.Vision"],
      ["Edita", "Bandai Namco"],
      ["Género", "Rol por turnos y colección de monstruos"],
      ["Plataformas", "PC (Steam), PS5, Xbox Series X|S, Switch y Switch 2"],
      ["Guía en Tecnogames", "En preparación"]
    ],
    escena: "digi",
    foco: "60% 50%",
    color: "#06202b",
    steam: 1984270,
    guia: "pronto",
    mods: []
  }
];
