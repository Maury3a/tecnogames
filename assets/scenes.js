/* Tecnogames: original SVG scene illustrations, one per guide chapter.
   TGScene(kind) returns an <svg> string drawn on a 1200x400 canvas. */
(function () {
  var uid = 0;
  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function f(n) { return Math.round(n * 10) / 10; }

  function ridge(r, y, amp, n, fill, jag) {
    var step = 1200 / n, pts = [];
    for (var i = 0; i <= n + 1; i++) pts.push([i * step, y + (r() - 0.5) * 2 * amp]);
    var d = 'M0,400 L0,' + f(pts[0][1]);
    for (var j = 1; j < pts.length; j++) {
      if (jag) d += ' L' + f(pts[j][0] - step / 2) + ',' + f(Math.min(pts[j - 1][1], pts[j][1]) - amp * 0.9 * r()) + ' L' + f(pts[j][0]) + ',' + f(pts[j][1]);
      else { var mx = (pts[j - 1][0] + pts[j][0]) / 2, my = (pts[j - 1][1] + pts[j][1]) / 2; d += ' Q' + f(pts[j - 1][0]) + ',' + f(pts[j - 1][1]) + ' ' + f(mx) + ',' + f(my); }
    }
    return '<path d="' + d + ' L1200,400 Z" fill="' + fill + '"/>';
  }
  function stars(r, n, h, col) {
    var s = '';
    for (var i = 0; i < n; i++) s += '<circle cx="' + f(r() * 1200) + '" cy="' + f(r() * h) + '" r="' + f(0.5 + r() * 1.6) + '" fill="' + (col || '#fff') + '" opacity="' + f(0.35 + r() * 0.65) + '"/>';
    return s;
  }
  function orb(x, y, rad, col, id) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + rad * 3.2 + '" fill="url(#' + id + 'g)"/><circle cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="' + col + '"/>';
  }
  function pine(x, y, s, c, d) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><rect x="-3" y="-12" width="6" height="12" fill="' + d + '"/><path d="M0,-80 L-22,-30 L-12,-32 L-28,-8 L28,-8 L12,-32 L22,-30Z" fill="' + c + '"/><path d="M0,-80 L22,-30 L12,-32 L28,-8 L6,-8Z" fill="' + d + '" opacity=".55"/></g>';
  }
  function tree(x, y, s, c, d) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><rect x="-4" y="-26" width="8" height="26" fill="' + d + '"/><circle cx="0" cy="-44" r="26" fill="' + c + '"/><path d="M0,-70 A26,26 0 0 1 0,-18 A18,26 0 0 0 0,-70Z" fill="' + d + '" opacity=".45"/></g>';
  }
  function house(x, y, s, wall, roof) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><rect x="-30" y="-40" width="60" height="40" fill="' + wall + '"/><rect x="8" y="-40" width="22" height="40" fill="#000" opacity=".28"/><path d="M-37,-37 L0,-68 L37,-37Z" fill="' + roof + '"/><path d="M0,-68 L37,-37 L12,-37Z" fill="#000" opacity=".25"/><rect x="-20" y="-29" width="11" height="12" fill="#ffd27a"/><rect x="-3" y="-23" width="10" height="23" fill="#000" opacity=".4"/></g>';
  }
  function castle(x, y, s, stone, roof, lit) {
    var g = '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')">';
    g += '<rect x="-62" y="-118" width="124" height="118" fill="' + stone + '"/>';
    for (var i = -62; i < 62; i += 16) g += '<rect x="' + i + '" y="-128" width="9" height="12" fill="' + stone + '"/>';
    g += '<rect x="20" y="-118" width="42" height="118" fill="#000" opacity=".25"/>';
    [-84, 84].forEach(function (tx) {
      g += '<rect x="' + (tx - 18) + '" y="-150" width="36" height="150" fill="' + stone + '"/><rect x="' + tx + '" y="-150" width="18" height="150" fill="#000" opacity=".25"/><path d="M' + (tx - 24) + ',-148 L' + tx + ',-206 L' + (tx + 24) + ',-148Z" fill="' + roof + '"/><path d="M' + tx + ',-206 L' + (tx + 24) + ',-148 L' + (tx + 6) + ',-148Z" fill="#000" opacity=".3"/><rect x="' + (tx - 5) + '" y="-120" width="10" height="16" rx="5" fill="' + lit + '"/>';
    });
    g += '<rect x="-14" y="-188" width="28" height="74" fill="' + stone + '"/><path d="M-20,-186 L0,-236 L20,-186Z" fill="' + roof + '"/><path d="M0,-236 L20,-186 L6,-186Z" fill="#000" opacity=".3"/>';
    g += '<path d="M-18,0 L-18,-34 A18,18 0 0 1 18,-34 L18,0Z" fill="#000" opacity=".55"/>';
    g += '<rect x="-44" y="-86" width="10" height="16" rx="5" fill="' + lit + '"/><rect x="34" y="-86" width="10" height="16" rx="5" fill="' + lit + '"/><rect x="-5" y="-170" width="10" height="16" rx="5" fill="' + lit + '"/>';
    return g + '</g>';
  }
  function temple(x, y, s, stone, glow) {
    var g = '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')">';
    g += '<rect x="-120" y="-16" width="240" height="16" fill="' + stone + '"/><rect x="-104" y="-30" width="208" height="14" fill="' + stone + '"/><rect x="-104" y="-30" width="208" height="5" fill="#fff" opacity=".12"/>';
    for (var c = -84; c <= 84; c += 42) g += '<rect x="' + (c - 9) + '" y="-122" width="18" height="92" fill="' + stone + '"/><rect x="' + c + '" y="-122" width="9" height="92" fill="#000" opacity=".22"/>';
    g += '<path d="M-116,-122 L0,-170 L116,-122Z" fill="' + stone + '"/><path d="M0,-170 L116,-122 L40,-122Z" fill="#000" opacity=".22"/>';
    g += '<circle cx="0" cy="-76" r="30" fill="none" stroke="' + glow + '" stroke-width="4"/><circle cx="0" cy="-76" r="18" fill="none" stroke="' + glow + '" stroke-width="2" stroke-dasharray="6 5"/><circle cx="0" cy="-76" r="54" fill="' + glow + '" opacity=".14"/>';
    return g + '</g>';
  }
  function tower(x, y, s, body, glow) {
    var g = '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')">';
    g += '<path d="M-46,0 L-22,-300 L22,-300 L46,0Z" fill="' + body + '"/><path d="M0,-300 L22,-300 L46,0 L0,0Z" fill="#000" opacity=".28"/>';
    for (var k = 1; k < 6; k++) { var yy = -k * 50, w = 46 - k * 4; g += '<rect x="' + (-w - 4) + '" y="' + yy + '" width="' + (2 * w + 8) + '" height="6" fill="' + glow + '" opacity=".5"/>'; }
    g += '<path d="M-30,-300 L0,-350 L30,-300Z" fill="' + body + '"/><circle cx="0" cy="-360" r="12" fill="' + glow + '"/><circle cx="0" cy="-360" r="40" fill="' + glow + '" opacity=".18"/>';
    return g + '</g>';
  }
  function ship(x, y, s, rot, hull, glow) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') rotate(' + rot + ') scale(' + f(s) + ')"><path d="M-70,0 C-40,-26 40,-30 90,-6 C40,10 -40,14 -70,0Z" fill="' + hull + '"/><path d="M-70,0 C-40,14 40,10 90,-6 C40,2 -40,6 -70,0Z" fill="#000" opacity=".3"/><path d="M-30,-14 L-60,-40 L-10,-18Z" fill="' + hull + '"/><path d="M-30,6 L-58,30 L-8,8Z" fill="' + hull + '" opacity=".85"/><ellipse cx="40" cy="-12" rx="18" ry="6" fill="#bfefff" opacity=".85"/><ellipse cx="-74" cy="0" rx="16" ry="6" fill="' + glow + '"/><ellipse cx="-90" cy="0" rx="30" ry="4" fill="' + glow + '" opacity=".4"/></g>';
  }
  function sailship(x, y, s, hull, sail) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><path d="M-80,-20 L80,-20 L60,8 L-64,8Z" fill="' + hull + '"/><rect x="-80" y="-24" width="160" height="5" fill="#000" opacity=".3"/><rect x="-22" y="-120" width="5" height="100" fill="' + hull + '"/><rect x="30" y="-100" width="4" height="80" fill="' + hull + '"/><path d="M-56,-112 Q-20,-96 -56,-34 L14,-34 Q-12,-80 14,-112Z" fill="' + sail + '"/><path d="M8,-94 Q34,-80 8,-36 L56,-36 Q40,-70 56,-94Z" fill="' + sail + '" opacity=".9"/><path d="M-20,-120 L-2,-128 L-20,-134Z" fill="#111"/></g>';
  }
  function crystal(x, y, s, c) {
    return '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><path d="M0,-60 L14,-20 L0,0 L-14,-20Z" fill="' + c + '"/><path d="M0,-60 L14,-20 L0,0Z" fill="#fff" opacity=".25"/><path d="M-16,-30 L-6,-12 L-16,0 L-26,-12Z" fill="' + c + '" opacity=".8"/></g>';
  }
  function defs(id, top, bot, glow) {
    return '<defs><linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + bot + '"/></linearGradient><radialGradient id="' + id + 'g"><stop offset="0" stop-color="' + glow + '" stop-opacity=".55"/><stop offset="1" stop-color="' + glow + '" stop-opacity="0"/></radialGradient></defs>';
  }
  function wrap(id, body, label) {
    return '<svg viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" role="img" aria-label="' + label + '" xmlns="http://www.w3.org/2000/svg">' + body + '</svg>';
  }

  var S = {};
  S.hub = function (id, r) {
    var b = defs(id, '#04060d', '#123a52', '#7fe7e0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 170, 300);
    b += '<circle cx="860" cy="560" r="420" fill="#0f2c40"/><circle cx="860" cy="560" r="420" fill="none" stroke="#5fd3cf" stroke-width="3" opacity=".7"/><path d="M440,560 A420,420 0 0 1 1280,560" fill="none" stroke="#5fd3cf" stroke-width="24" opacity=".12"/>';
    b += orb(250, 110, 26, '#f2e6c9', id) + ship(560, 150, 1.1, -8, '#d9e3ee', '#ff7a63');
    for (var i = 0; i < 26; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(330 + r() * 60) + '" width="' + f(30 + r() * 90) + '" height="2" fill="#7fe7e0" opacity="' + f(0.15 + r() * 0.3) + '"/>';
    return b;
  };
  S.so = function (id, r) {
    var b = defs(id, '#050a18', '#1b4f6b', '#9ff0ea') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 140, 260);
    b += orb(820, 120, 60, '#2f8c95', id) + '<path d="M760,120 a60,60 0 0 0 120,0" fill="#000" opacity=".3"/>';
    b += '<rect y="290" width="1200" height="110" fill="#0a2236"/>';
    for (var i = 0; i < 40; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(296 + r() * 100) + '" width="' + f(20 + r() * 70) + '" height="2" fill="#9ff0ea" opacity="' + f(0.15 + r() * 0.4) + '"/>';
    b += ship(380, 200, 1.3, -10, '#e5edf6', '#ff7a63');
    return b;
  };
  S.cover = function (id, r) {
    var b = defs(id, '#050a18', '#1b4f6b', '#9ff0ea') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 160, 300);
    b += orb(600, 150, 56, '#2f8c95', id) + '<path d="M544,150 a56,56 0 0 0 112,0" fill="#000" opacity=".3"/>';
    b += '<rect y="300" width="1200" height="100" fill="#0a2236"/>';
    for (var i = 0; i < 40; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(306 + r() * 94) + '" width="' + f(20 + r() * 70) + '" height="2" fill="#9ff0ea" opacity="' + f(0.15 + r() * 0.4) + '"/>';
    b += ship(600, 262, 0.8, -12, '#e5edf6', '#ff7a63');
    return b;
  };
  S.digi = function (id, r) {
    var b = defs(id, '#0a0614', '#ff8a3d', '#ffd08a') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(600, 250, 70, '#ffe0a8', id);
    b += '<rect y="250" width="1200" height="150" fill="#120a1f"/>';
    for (var i = -12; i <= 12; i++) b += '<line x1="600" y1="250" x2="' + (600 + i * 110) + '" y2="400" stroke="#3de0ff" stroke-width="1.5" opacity=".55"/>';
    for (var k = 0; k < 7; k++) { var yy = 250 + Math.pow(k / 6, 1.8) * 150; b += '<line x1="0" y1="' + f(yy) + '" x2="1200" y2="' + f(yy) + '" stroke="#3de0ff" stroke-width="1.5" opacity=".5"/>'; }
    for (var h = 0; h < 14; h++) { var x = r() * 1200, y = 40 + r() * 170, s = 8 + r() * 18; b += '<path d="M' + f(x) + ',' + f(y - s) + ' l' + f(s * .87) + ',' + f(s / 2) + ' v' + f(s) + ' l' + f(-s * .87) + ',' + f(s / 2) + ' l' + f(-s * .87) + ',' + f(-s / 2) + ' v' + f(-s) + 'Z" fill="none" stroke="#3de0ff" stroke-width="2" opacity="' + f(.3 + r() * .5) + '"/>'; }
    b += '<circle cx="600" cy="250" r="110" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/><line x1="600" y1="250" x2="600" y2="170" stroke="#fff" stroke-width="5" opacity=".7"/><line x1="600" y1="250" x2="660" y2="230" stroke="#fff" stroke-width="5" opacity=".7"/>';
    return b;
  };
  S.dq = function (id, r) {
    var b = defs(id, '#1c3f8f', '#f6c56b', '#fff1c2') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(880, 230, 50, '#fff4d6', id);
    b += ridge(r, 250, 40, 9, '#6d7fb8') + ridge(r, 300, 25, 7, '#3e5a86');
    b += '<g transform="translate(880,330)"><rect x="-14" y="-170" width="28" height="170" fill="#4a3a28"/><circle cx="0" cy="-200" r="90" fill="#6fae5a"/><circle cx="-60" cy="-170" r="54" fill="#5c9a4b"/><circle cx="62" cy="-168" r="56" fill="#4f8a42"/><circle cx="0" cy="-200" r="120" fill="#fff1c2" opacity=".18"/></g>';
    b += '<path d="M0,340 Q300,300 600,330 T1200,320 V400 H0Z" fill="#2f4a3a"/>';
    b += '<g transform="translate(330,335)"><path d="M-40,0 L-30,-30 L30,-30 L40,0Z" fill="#8c8f99"/><path d="M0,-30 L30,-30 L40,0 L0,0Z" fill="#000" opacity=".2"/><rect x="-4" y="-120" width="8" height="92" fill="#e9eef7"/><rect x="-22" y="-116" width="44" height="7" fill="#d7a73b"/><rect x="-5" y="-140" width="10" height="22" fill="#2f5bb7"/></g>';
    return b;
  };
  S.intro = function (id, r) {
    var b = defs(id, '#2a5d8f', '#f4c48a', '#ffe6b0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(980, 140, 34, '#fff0cf', id);
    b += ridge(r, 170, 60, 6, '#7d8fb3') + '<path d="M700,400 L860,90 L1010,400Z" fill="#6a7aa0"/><path d="M860,90 L1010,400 L900,400Z" fill="#000" opacity=".18"/><path d="M860,90 L832,150 L860,140 L884,152Z" fill="#fff" opacity=".8"/>';
    b += ridge(r, 290, 18, 8, '#4f7a52');
    for (var i = 0; i < 9; i++) b += tree(40 + i * 70 + r() * 30, 330 + r() * 10, 0.9 + r() * 0.4, '#3f6b45', '#2b4a31');
    b += house(260, 352, 1.3, '#e7d2ab', '#b4553f') + house(380, 360, 1.1, '#dcc49c', '#8c4a3a') + house(150, 366, 1, '#e7d2ab', '#9a5a3d');
    b += '<path d="M0,370 Q400,350 1200,372 V400 H0Z" fill="#3b5e3f"/>';
    return b;
  };
  S.pasado = function (id, r) {
    var b = defs(id, '#3a2a5c', '#f08a5d', '#ffd1a6') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(300, 230, 46, '#ffd9b0', id);
    b += ridge(r, 220, 50, 7, '#7a5a7c') + ridge(r, 280, 25, 8, '#5a4a63');
    b += '<path d="M520,400 Q600,320 700,300 L730,300 Q660,330 640,400Z" fill="#c69a6e"/>';
    for (var i = 0; i < 6; i++) b += pine(760 + i * 70, 330 + r() * 12, 0.9 + r() * 0.5, '#2f3f3a', '#1d2a27');
    b += house(180, 352, 1.2, '#d9b48a', '#7a3d35') + house(300, 360, 1, '#caa47c', '#6b3a32');
    b += '<g transform="translate(620,344)"><rect x="-4" y="-60" width="8" height="60" fill="#4a3022"/><path d="M-6,-58 L54,-58 L66,-48 L54,-38 L-6,-38Z" fill="#a8743f"/><path d="M6,-42 L-50,-42 L-60,-32 L-50,-22 L6,-22Z" fill="#8f5f33"/></g>';
    b += '<path d="M0,366 Q500,352 1200,370 V400 H0Z" fill="#3e3446"/>';
    return b;
  };
  S.velcant = function (id, r) {
    var b = defs(id, '#050914', '#1d3550', '#d7e6ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 120, 220) + orb(200, 90, 30, '#e8efff', id);
    b += '<rect y="300" width="1200" height="100" fill="#071624"/>';
    b += '<path d="M620,310 L660,200 L700,180 L760,150 L820,170 L880,150 L930,210 L980,310Z" fill="#1d2633"/><path d="M800,160 L880,150 L930,210 L980,310 L820,310Z" fill="#000" opacity=".3"/>';
    b += '<rect x="760" y="110" width="70" height="60" fill="#2a3442"/><rect x="740" y="100" width="18" height="70" fill="#2a3442"/><rect x="835" y="96" width="16" height="74" fill="#2a3442"/><rect x="780" y="130" width="10" height="14" fill="#ff9d4d"/><rect x="805" y="130" width="10" height="14" fill="#ff9d4d"/><path d="M846,96 L846,70 L870,78 L846,86" fill="#a8302a"/>';
    b += '<path d="M720,250 A40,40 0 0 1 780,250 L780,310 L720,310Z" fill="#000" opacity=".7"/>';
    b += sailship(360, 316, 1.25, '#3a2b22', '#cfc6b0');
    for (var i = 0; i < 40; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(310 + r() * 90) + '" width="' + f(20 + r() * 60) + '" height="2" fill="#9fc4ff" opacity="' + f(.1 + r() * .35) + '"/>';
    return b;
  };
  function astral(id, r, top, bot, lit, extra) {
    var b = defs(id, top, bot, '#e6efff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 110, 200) + orb(1000, 90, 28, '#f1f4ff', id);
    b += ridge(r, 230, 40, 6, 'rgba(40,60,90,.8)');
    b += '<path d="M420,400 L470,250 L560,236 L760,236 L840,250 L900,400Z" fill="#2c3648"/><path d="M660,236 L760,236 L840,250 L900,400 L660,400Z" fill="#000" opacity=".25"/>';
    b += castle(660, 238, 0.9, '#8d97ab', '#3a4f78', lit);
    b += '<path d="M500,400 L500,350 A40,40 0 0 1 580,350 L580,400Z" fill="#05070c"/>' + crystal(470, 400, 0.8, '#7fe7e0') + crystal(610, 400, 0.6, '#7fe7e0');
    for (var i = 0; i < 5; i++) b += pine(60 + i * 80, 380, 1 + r() * .5, '#1e2b3b', '#121b26');
    b += '<path d="M0,380 Q300,370 600,388 T1200,380 V400 H0Z" fill="#141c28"/>';
    return b + (extra || '');
  }
  S['astral-cius'] = function (id, r) { return astral(id, r, '#060b1a', '#29466e', '#ffd27a'); };
  S['astral-ashlay'] = function (id, r) { return astral(id, r, '#0c1622', '#3a6f78', '#ffe2a0'); };
  S['astral-fear'] = function (id, r) { return astral(id, r, '#100810', '#4a2a36', '#ff8a5c', '<circle cx="660" cy="20" r="160" fill="#ff5a3c" opacity=".1"/>'); };
  S.parj = function (id, r) {
    var b = defs(id, '#0f2a23', '#5f9a7b', '#b9ffe0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>';
    b += ridge(r, 200, 40, 7, '#2f5a48') + temple(600, 330, 1.4, '#a9b6a6', '#b9ffe0');
    for (var i = 0; i < 7; i++) { b += tree(40 + i * 60, 360 + r() * 10, 1.1 + r() * .6, '#2f6b4b', '#1e4a33'); b += tree(820 + i * 60, 360 + r() * 10, 1.1 + r() * .6, '#2f6b4b', '#1e4a33'); }
    b += '<path d="M0,352 Q600,336 1200,354 V400 H0Z" fill="#20402f"/>';
    for (var k = 0; k < 18; k++) b += '<circle cx="' + f(300 + r() * 600) + '" cy="' + f(150 + r() * 180) + '" r="' + f(1.5 + r() * 2.5) + '" fill="#d8ffe9" opacity="' + f(.4 + r() * .5) + '"/>';
    return b;
  };
  S.van = function (id, r) {
    var b = defs(id, '#3c7fc4', '#bfe3f0', '#fff6d0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(1040, 80, 30, '#fff7da', id);
    b += ridge(r, 220, 30, 7, '#8fb0c8') + castle(200, 250, 0.45, '#b6bccb', '#4a6aa8', '#ffe6a3');
    b += ridge(r, 280, 16, 9, '#7fae66');
    for (var t = 0; t < 6; t++) b += tree(470 + t * 55 + r() * 20, 338 + r() * 8, 0.9 + r() * 0.4, '#5c8f4a', '#3f6b35');
    b += house(700, 345, 1, '#e8d6b0', '#a8553e');
    for (var i = 0; i < 7; i++) b += pine(860 + i * 50, 340 + r() * 8, 0.9 + r() * .5, '#3e6b3a', '#2a4c28');
    b += '<path d="M0,346 Q600,330 1200,348 V400 H0Z" fill="#577f45"/>';
    return b;
  };
  S.vancastle = function (id, r) {
    var b = defs(id, '#4a8fd0', '#d6ecf5', '#fff6d0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(1020, 90, 32, '#fff7da', id);
    b += ridge(r, 230, 35, 7, '#9db7cc') + ridge(r, 285, 18, 9, '#86ad6e');
    b += castle(620, 300, 1.05, '#d2d6df', '#3f63a8', '#ffe6a3');
    b += house(300, 352, 1.1, '#efe0c0', '#a8553e') + house(410, 360, 0.95, '#e5d3b0', '#8c4a3a') + house(850, 356, 1.05, '#efe0c0', '#9a5a3d') + house(960, 362, 0.9, '#e5d3b0', '#a8553e');
    for (var i = 0; i < 5; i++) b += tree(60 + i * 45, 365 + r() * 6, 0.9 + r() * 0.3, '#5c8f4a', '#3f6b35');
    b += '<path d="M0,362 Q600,346 1200,364 V400 H0Z" fill="#6c9655"/>';
    return b;
  };
  S.laberinto = function (id, r) {
    var b = defs(id, '#0b0d14', '#2b2f40', '#ffb36b') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>';
    for (var a = 0; a < 4; a++) { var x = 160 + a * 300, w = 220 - a * 10; b += '<path d="M' + (x - w / 2) + ',400 L' + (x - w / 2) + ',190 A' + (w / 2) + ',' + (w / 2) + ' 0 0 1 ' + (x + w / 2) + ',190 L' + (x + w / 2) + ',400 L' + (x + w / 2 - 26) + ',400 L' + (x + w / 2 - 26) + ',196 A' + (w / 2 - 26) + ',' + (w / 2 - 26) + ' 0 0 0 ' + (x - w / 2 + 26) + ',196 L' + (x - w / 2 + 26) + ',400Z" fill="#3a3e50"/>'; }
    b += orb(460, 220, 8, '#ffd08a', id) + orb(760, 220, 8, '#ffd08a', id);
    b += '<rect x="456" y="226" width="8" height="40" fill="#5a4030"/><rect x="756" y="226" width="8" height="40" fill="#5a4030"/>';
    b += '<g transform="translate(600,300)"><circle r="52" fill="#d4a63a"/><circle r="40" fill="#8a6a1e"/><path d="M0,-28 L8,-8 L28,-8 L12,4 L18,24 L0,12 L-18,24 L-12,4 L-28,-8 L-8,-8Z" fill="#f6dd8a"/></g>';
    b += '<path d="M0,370 L1200,370 L1200,400 L0,400Z" fill="#1a1c26"/>';
    for (var c = 0; c < 6; c++) b += crystal(80 + c * 210 + r() * 40, 384, 0.6 + r() * .5, '#7fd2ff');
    return b;
  };
  S.sylvalant = function (id, r) {
    var b = defs(id, '#6f8fb6', '#e8f1f8', '#ffffff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>';
    b += ridge(r, 190, 50, 6, '#b8c8dc', true) + ridge(r, 250, 30, 8, '#d6e2ee');
    b += castle(640, 300, 1, '#c9d2e0', '#5677a8', '#ffe8a6');
    for (var i = 0; i < 6; i++) { b += pine(60 + i * 70, 350 + r() * 10, 1 + r() * .5, '#2f4f5a', '#1f3640'); b += pine(880 + i * 60, 350 + r() * 10, 1 + r() * .5, '#2f4f5a', '#1f3640'); }
    b += '<path d="M0,340 Q600,318 1200,342 V400 H0Z" fill="#f4f8fc"/><path d="M0,360 Q600,350 1200,366 V400 H0Z" fill="#dfe9f3"/>';
    for (var k = 0; k < 90; k++) b += '<circle cx="' + f(r() * 1200) + '" cy="' + f(r() * 400) + '" r="' + f(1 + r() * 2.4) + '" fill="#fff" opacity="' + f(.5 + r() * .5) + '"/>';
    return b;
  };
  S.moore = function (id, r) {
    var b = defs(id, '#2c7fc0', '#bfe6f5', '#fff4c8') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(240, 90, 36, '#fff8de', id);
    b += '<rect y="300" width="1200" height="100" fill="#1f6ea0"/>';
    for (var i = 0; i < 30; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(306 + r() * 90) + '" width="' + f(20 + r() * 60) + '" height="2" fill="#e6f6ff" opacity="' + f(.2 + r() * .4) + '"/>';
    b += '<path d="M500,310 L540,250 L900,250 L960,310Z" fill="#c9b48a"/>';
    b += castle(720, 252, 0.95, '#efe6d2', '#c69a2e', '#fff1b0');
    b += '<g transform="translate(940,250)"><path d="M-30,0 L-24,-36 L24,-36 L30,0Z" fill="#8a5a22"/><rect x="-26" y="-36" width="52" height="8" fill="#d7a73b"/><circle cx="0" cy="-40" r="34" fill="#ffd97a" opacity=".3"/></g>';
    b += sailship(300, 320, 0.8, '#5a3a22', '#f4efe2');
    return b;
  };
  S.santuario = function (id, r) {
    var b = defs(id, '#04110e', '#0d2d26', '#7dffcf') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>';
    for (var i = -10; i <= 10; i++) b += '<line x1="600" y1="170" x2="' + (600 + i * 130) + '" y2="400" stroke="#2fd39a" stroke-width="1.5" opacity=".35"/>';
    for (var k = 0; k < 8; k++) { var yy = 170 + Math.pow(k / 7, 1.7) * 230; b += '<line x1="0" y1="' + f(yy) + '" x2="1200" y2="' + f(yy) + '" stroke="#2fd39a" stroke-width="1" opacity=".3"/>'; }
    b += '<path d="M560,400 L590,170 L610,170 L640,400Z" fill="#2fd39a" opacity=".35"/>';
    b += '<rect x="520" y="70" width="160" height="100" fill="#0a1c18" stroke="#7dffcf" stroke-width="3"/><rect x="548" y="96" width="40" height="48" fill="#ff5a5a" opacity=".85"/><rect x="612" y="96" width="40" height="48" fill="#4d8bff" opacity=".85"/>';
    for (var p = 0; p < 6; p++) { var px = p < 3 ? 60 + p * 140 : 760 + (p - 3) * 140; b += '<rect x="' + px + '" y="' + (90 + (p % 3) * 18) + '" width="90" height="' + (260 - (p % 3) * 18) + '" fill="#0b211c"/><rect x="' + (px + 14) + '" y="' + (120 + (p % 3) * 18) + '" width="62" height="6" fill="#7dffcf" opacity=".6"/><rect x="' + (px + 14) + '" y="' + (140 + (p % 3) * 18) + '" width="40" height="6" fill="#7dffcf" opacity=".35"/>'; }
    return b;
  };
  S['mundo-demoniaco'] = function (id, r) {
    var b = defs(id, '#1a0306', '#9a2618', '#ff9a5c') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(600, 170, 46, '#ffcc8a', id);
    b += '<circle cx="600" cy="170" r="86" fill="none" stroke="#ffcc8a" stroke-width="6" opacity=".8"/><circle cx="600" cy="170" r="106" fill="none" stroke="#ff6a3c" stroke-width="2" stroke-dasharray="10 8" opacity=".7"/>';
    b += ridge(r, 260, 70, 10, '#3a0b0e', true);
    var sp = [[120, 150], [260, 90], [380, 180], [820, 160], [940, 70], [1080, 140]];
    sp.forEach(function (s) { b += '<path d="M' + (s[0] - 40) + ',400 L' + s[0] + ',' + s[1] + ' L' + (s[0] + 40) + ',400Z" fill="#14040a"/><path d="M' + s[0] + ',' + s[1] + ' L' + (s[0] + 40) + ',400 L' + (s[0] + 12) + ',400Z" fill="#ff5a3c" opacity=".25"/>'; });
    b += '<path d="M0,370 Q600,350 1200,372 V400 H0Z" fill="#0d0206"/>';
    for (var k = 0; k < 30; k++) b += '<circle cx="' + f(r() * 1200) + '" cy="' + f(200 + r() * 200) + '" r="' + f(1 + r() * 2) + '" fill="#ffb36b" opacity="' + f(.3 + r() * .6) + '"/>';
    return b;
  };
  S.laboratorio = function (id, r) {
    var b = defs(id, '#02040a', '#1a2440', '#a5c8ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 160, 300);
    b += '<ellipse cx="600" cy="140" rx="220" ry="40" fill="none" stroke="#a5c8ff" stroke-width="6" opacity=".55"/>';
    b += '<path d="M380,330 A220,200 0 0 1 820,330Z" fill="#2a3552"/><path d="M600,130 A220,200 0 0 1 820,330 L600,330Z" fill="#000" opacity=".25"/><path d="M420,300 A200,170 0 0 1 560,150" fill="none" stroke="#fff" stroke-width="4" opacity=".2"/>';
    b += '<path d="M150,330 A100,90 0 0 1 350,330Z" fill="#232d46"/><path d="M850,330 A110,100 0 0 1 1070,330Z" fill="#232d46"/>';
    b += '<rect x="596" y="60" width="8" height="80" fill="#8a96b4"/><circle cx="600" cy="56" r="8" fill="#ff7a63"/>';
    for (var w = 0; w < 7; w++) b += '<rect x="' + (470 + w * 38) + '" y="290" width="22" height="10" rx="3" fill="#a5c8ff" opacity=".75"/>';
    b += '<rect y="330" width="1200" height="70" fill="#121829"/>';
    return b;
  };
  S.revorse = function (id, r) {
    var b = defs(id, '#0c0a1c', '#3d5a7a', '#ffe6f0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 120, 240);
    b += orb(260, 110, 40, '#d9e6ff', id) + orb(360, 70, 16, '#ffd6c4', id);
    b += ridge(r, 280, 40, 8, '#26324a', true);
    b += tower(780, 380, 1, '#56607a', '#ff9a8a');
    b += '<path d="M0,370 Q600,352 1200,374 V400 H0Z" fill="#141b2b"/>';
    return b;
  };
  S.epilogo = function (id, r) {
    var b = defs(id, '#03050c', '#18264a', '#fff2c4') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 200, 400);
    var pts = [[300, 120], [420, 80], [540, 120], [640, 90], [760, 150], [880, 110], [980, 170]];
    var d = 'M' + pts.map(function (p) { return p.join(','); }).join(' L');
    b += '<path d="' + d + '" fill="none" stroke="#fff2c4" stroke-width="2" opacity=".55"/>';
    pts.forEach(function (p) { b += orb(p[0], p[1], 6, '#fff7d6', id); });
    b += ridge(r, 310, 18, 9, '#1a2236');
    b += '<g fill="#232c44">' + [[380, 50], [470, 80], [560, 40], [650, 70]].map(function (c) { return '<rect x="' + c[0] + '" y="' + (330 - c[1]) + '" width="26" height="' + c[1] + '"/>'; }).join('') + '</g>';
    b += '<path d="M0,360 Q600,344 1200,362 V400 H0Z" fill="#0f1526"/>';
    return b;
  };

  /* ---- Escenas de la guía de GTA VI (originales de Tecnogames: costa, neones y palmeras) ---- */
  function palm(x, y, s, c) {
    var g = '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + f(s) + ')"><path d="M0,0 Q10,-60 -4,-120" stroke="' + c + '" stroke-width="7" fill="none" stroke-linecap="round"/>';
    [[-70, 18], [-52, -26], [-22, -44], [26, -42], [54, -22], [72, 22], [-30, 34], [34, 36]].forEach(function (a) {
      g += '<path d="M-4,-120 Q' + f(-4 + a[0] * .55) + ',' + f(-120 + a[1] * .5 - 26) + ' ' + f(-4 + a[0]) + ',' + f(-120 + a[1] + 26) + '" stroke="' + c + '" stroke-width="5" fill="none" stroke-linecap="round"/>';
    });
    return g + '</g>';
  }
  function skyline(r, base, n, colA, colB, lit) {
    var b = '', x = -10;
    for (var i = 0; i < n; i++) {
      var w = 40 + r() * 70, h = 70 + r() * 190;
      b += '<rect x="' + f(x) + '" y="' + f(base - h) + '" width="' + f(w) + '" height="' + f(h) + '" fill="' + (i % 2 ? colA : colB) + '"/>';
      for (var wy = base - h + 12; wy < base - 14; wy += 18) for (var wx = x + 8; wx < x + w - 10; wx += 14) if (r() > .55) b += '<rect x="' + f(wx) + '" y="' + f(wy) + '" width="6" height="9" fill="' + lit + '" opacity="' + f(.35 + r() * .55) + '"/>';
      x += w + 4 + r() * 10;
    }
    return b;
  }
  function sea(r, y, c1, c2, glow) {
    var b = '<rect y="' + y + '" width="1200" height="' + (400 - y) + '" fill="' + c1 + '"/>';
    for (var i = 0; i < 40; i++) b += '<rect x="' + f(r() * 1200) + '" y="' + f(y + 4 + r() * (400 - y - 8)) + '" width="' + f(30 + r() * 110) + '" height="2" fill="' + (r() > .5 ? glow : c2) + '" opacity="' + f(.15 + r() * .4) + '"/>';
    return b;
  }
  S['gta-hub'] = function (id, r) {
    var b = defs(id, '#2a1459', '#ff7a7a', '#ffd6a0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(600, 215, 62, '#ffe0a8', id);
    b += skyline(r, 330, 16, '#1d1240', '#2b1a58', '#ffcf7a');
    b += '<rect y="330" width="1200" height="70" fill="#14092f"/>' + sea(r, 346, '#14092f', '#ff7a7a', '#ffd6a0');
    [90, 250, 980, 1120].forEach(function (x, i) { b += palm(x, 392, .9 + i % 2 * .25, '#0c0522'); });
    return b;
  };
  S['gta-pantano'] = function (id, r) {
    var b = defs(id, '#35184a', '#ff9460', '#ffe7a8') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(820, 190, 54, '#fff0c0', id);
    b += '<path d="M0,250 Q300,225 600,248 T1200,244 V400 H0Z" fill="#1d3a2f"/>' + sea(r, 290, '#16352c', '#6bbf8a', '#ffd89a');
    [60, 170, 330, 470, 1000, 1130].forEach(function (x, i) { b += palm(x, 300 + (i % 3) * 14, .75 + (i % 3) * .2, '#0d2119'); });
    b += house(660, 292, .9, '#c9b891', '#7a4a32') + '<path d="M690,356 L770,356 L752,374 L704,374Z" fill="#e8d5a6"/><rect x="722" y="332" width="3" height="24" fill="#e8d5a6"/><path d="M725,332 L752,352 L725,352Z" fill="#fff6dc"/>';
    return b;
  };
  S['gta-puerto'] = function (id, r) {
    var b = defs(id, '#101a3c', '#4d6aa8', '#9fd4ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 70, 150) + orb(1030, 80, 26, '#eaf4ff', id);
    b += '<rect y="300" width="1200" height="100" fill="#0b1630"/>';
    [180, 520, 880].forEach(function (x) { b += '<path d="M' + x + ',300 V140 H' + (x + 120) + ' M' + x + ',160 L' + (x + 90) + ',300 M' + (x + 60) + ',140 V210" stroke="#1d2a4d" stroke-width="9" fill="none"/><circle cx="' + (x + 118) + '" cy="150" r="5" fill="#ff6a6a"/>'; });
    for (var i = 0; i < 9; i++) b += '<rect x="' + (40 + i * 128) + '" y="' + (270 + (i % 2) * 18) + '" width="96" height="' + (30 + (i % 2) * 18) + '" fill="' + ['#8a3a3a', '#2d6a6f', '#b58a3a'][i % 3] + '"/><rect x="' + (40 + i * 128) + '" y="' + (270 + (i % 2) * 18) + '" width="96" height="6" fill="#000" opacity=".25"/>';
    b += '<rect x="520" y="338" width="170" height="40" fill="#1a1230"/><rect x="540" y="350" width="130" height="16" fill="#ff4fa3" opacity=".9"/><rect x="540" y="350" width="130" height="16" fill="none" stroke="#ffd0ea" stroke-width="2"/>';
    b += sea(r, 380, '#091328', '#6aa6e8', '#ff9ac8');
    return b;
  };
  S['gta-vice'] = function (id, r) {
    var b = defs(id, '#1a0b4a', '#ff4fa3', '#7cf3ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(300, 210, 70, '#ffd98a', id);
    b += skyline(r, 340, 18, '#1b0f45', '#2a1666', '#7cf3ff') + skyline(r, 360, 14, '#12082f', '#1d0e4a', '#ff9ad2');
    b += '<rect y="350" width="1200" height="50" fill="#0f0626"/><path d="M0,372 H1200" stroke="#ff4fa3" stroke-width="3" opacity=".8"/><path d="M0,388 H1200" stroke="#7cf3ff" stroke-width="2" opacity=".6"/>';
    [70, 470, 740, 1110].forEach(function (x, i) { b += palm(x, 396, 1 + (i % 2) * .2, '#0a0420'); });
    return b;
  };
  S['gta-playa'] = function (id, r) {
    var b = defs(id, '#ff8a5c', '#ffe3b0', '#fff6d2') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(560, 170, 58, '#fffbe6', id);
    b += sea(r, 230, '#3f9dc0', '#bfe9f4', '#fff2c8') + '<path d="M0,330 Q300,300 700,320 T1200,306 V400 H0Z" fill="#f4dcae"/>';
    b += '<g fill="#fff4e2">' + [[880, 150], [960, 110], [1040, 170]].map(function (t) { return '<rect x="' + t[0] + '" y="' + t[1] + '" width="56" height="' + (230 - t[1]) + '"/>'; }).join('') + '</g>';
    b += '<g fill="#e7c9a0" opacity=".7">' + [[880, 150], [960, 110], [1040, 170]].map(function (t) { return '<rect x="' + (t[0] + 34) + '" y="' + t[1] + '" width="22" height="' + (230 - t[1]) + '"/>'; }).join('') + '</g>';
    [120, 260, 1100].forEach(function (x, i) { b += palm(x, 380, .95 + i * .1, '#5a3a24'); });
    [[420, 352, '#ff5a7a'], [520, 360, '#ffd84a'], [610, 352, '#3ac4c4']].forEach(function (u) { b += '<path d="M' + (u[0] - 38) + ',' + u[1] + ' Q' + u[0] + ',' + (u[1] - 44) + ' ' + (u[0] + 38) + ',' + u[1] + 'Z" fill="' + u[2] + '"/><rect x="' + (u[0] - 1) + '" y="' + u[1] + '" width="3" height="28" fill="#6a4a2a"/>'; });
    return b;
  };
  S['gta-final'] = function (id, r) {
    var b = defs(id, '#12093a', '#ff6f6f', '#ffd7a0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 70, 140) + orb(600, 235, 64, '#ffe9bb', id);
    b += sea(r, 250, '#150a35', '#ff8a8a', '#ffd7a0');
    b += '<path d="M0,300 L1200,300 L1200,312 L0,312Z" fill="#1d1040"/><path d="M0,312 L1200,312" stroke="#ffd7a0" stroke-width="3" stroke-dasharray="22 16" opacity=".7"/>';
    for (var i = 0; i < 12; i++) b += '<rect x="' + (50 + i * 100) + '" y="262" width="5" height="38" fill="#1d1040"/>';
    b += '<path d="M0,262 Q300,236 600,262 T1200,262" fill="none" stroke="#1d1040" stroke-width="4"/><rect y="312" width="1200" height="88" fill="#0e0626"/>';
    [140, 1060].forEach(function (x) { b += palm(x, 392, 1.1, '#080318'); });
    return b;
  };

  /* Divinity: Original Sin 2 */
  S['dos-hub'] = function (id, r) {
    var b = defs(id, '#1b0d0d', '#6a2a1c', '#ffb066') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 40, 120, '#ffd9b0') + orb(900, 170, 46, '#ffd9a0', id);
    b += ridge(r, 270, 22, 12, '#3a1812', true) + sea(r, 312, '#1a0b0b', '#c9703a', '#ffb066');
    b += castle(330, 318, 1.5, '#2a1410', '#4a1f16', '#ffb066') + tower(560, 318, .8, '#2a1410', '#ffb066') + sailship(860, 360, 1.3, '#120707', '#3a1a14');
    return b;
  };
  S['dos-barco'] = function (id, r) {
    var b = defs(id, '#04070f', '#17324a', '#9ad6ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 70, 200) + orb(210, 90, 30, '#e8f6ff', id);
    b += '<ellipse cx="880" cy="150" rx="260" ry="60" fill="#5a2a8a" opacity=".35"/><ellipse cx="880" cy="150" rx="140" ry="30" fill="#b678ff" opacity=".35"/>';
    b += sea(r, 280, '#07121e', '#2f6a94', '#9ad6ff') + sailship(560, 330, 2.1, '#0a0d14', '#26364a');
    return b;
  };
  S['dos-fuerte'] = function (id, r) {
    var b = defs(id, '#241008', '#c4672a', '#ffd08a') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(220, 250, 70, '#ffe2a8', id);
    b += ridge(r, 250, 30, 10, '#5a2a18', true) + castle(700, 330, 2, '#3a1c12', '#2a120c', '#ffd08a') + tower(480, 330, .9, '#3a1c12', '#ffd08a') + tower(950, 330, .8, '#3a1c12', '#ffd08a');
    b += '<rect y="330" width="1200" height="70" fill="#1a0b07"/>';
    return b;
  };
  S['dos-galeon'] = function (id, r) {
    var b = defs(id, '#0a0518', '#2e1a58', '#c8a0ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 110, 360, '#e4d0ff');
    for (var i = 0; i < 6; i++) b += '<rect x="' + (80 + i * 200) + '" y="40" width="26" height="250" fill="#1a0d33" opacity=".7"/><circle cx="' + (93 + i * 200) + '" cy="36" r="16" fill="#9a70e0" opacity=".6"/>';
    b += '<ellipse cx="600" cy="330" rx="520" ry="34" fill="#140a2a"/>' + sailship(600, 330, 1.8, '#0b0618', '#3a2670');
    return b;
  };
  S['dos-costa'] = function (id, r) {
    var b = defs(id, '#1b1233', '#e0806a', '#ffd7a0') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + orb(760, 230, 54, '#ffe9bb', id);
    b += ridge(r, 250, 24, 14, '#4a2a3a', false) + sea(r, 300, '#241a3a', '#e0806a', '#ffd7a0');
    [180, 300, 420, 520].forEach(function (x, i) { b += house(x, 312, 1.1 + i * .06, '#6a3a2e', '#2a1620'); });
    b += sailship(960, 345, 1, '#150c1e', '#4a2a3a');
    return b;
  };
  S['dos-isla'] = function (id, r) {
    var b = defs(id, '#12060a', '#8a2a14', '#ff8a3a') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 50, 130, '#ffd0a0');
    b += ridge(r, 230, 40, 9, '#2a0f0c', true) + '<path d="M0,330 Q300,300 600,336 T1200,320 L1200,400 L0,400Z" fill="#c8421a" opacity=".85"/><path d="M0,350 Q300,326 600,356 T1200,342" fill="none" stroke="#ffb066" stroke-width="3" opacity=".8"/>';
    b += temple(300, 330, 1.5, '#4a2218', '#ffb066') + temple(860, 330, 1.2, '#4a2218', '#ffb066') + '<circle cx="600" cy="200" r="50" fill="none" stroke="#ffd7a0" stroke-width="5" opacity=".8"/><circle cx="600" cy="200" r="30" fill="#ffb066" opacity=".35"/>';
    return b;
  };
  S['dos-arx'] = function (id, r) {
    var b = defs(id, '#0a1020', '#46628a', '#cfe4ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 50, 150) + orb(1000, 90, 30, '#f2f8ff', id);
    b += ridge(r, 280, 14, 16, '#1c2a44', false);
    [120, 280, 460, 760, 940, 1090].forEach(function (x, i) { b += tower(x, 340, .55 + (i % 3) * .15, '#16223a', '#ffe2a0'); });
    b += castle(610, 340, 2.3, '#16223a', '#0e1830', '#ffe2a0') + '<rect y="340" width="1200" height="60" fill="#0b1428"/>';
    return b;
  };
  S['dos-final'] = function (id, r) {
    var b = defs(id, '#05040f', '#2a1760', '#e8d0ff') + '<rect width="1200" height="400" fill="url(#' + id + 's)"/>' + stars(r, 150, 300, '#fff');
    b += '<circle cx="600" cy="190" r="110" fill="none" stroke="#e8d0ff" stroke-width="3" opacity=".7"/><circle cx="600" cy="190" r="70" fill="url(#' + id + 'g)"/><circle cx="600" cy="190" r="26" fill="#fff" opacity=".9"/>';
    b += sea(r, 330, '#080618', '#6a48b0', '#e8d0ff') + sailship(600, 350, 1.5, '#050310', '#2a1a60');
    return b;
  };

  var LABEL = { 'dos-hub': 'Fuerte junto al mar al atardecer', 'dos-barco': 'Barco bajo una niebla del Vacío', 'dos-fuerte': 'Fortaleza sobre un acantilado', 'dos-galeon': 'Galeón en un salón de columnas', 'dos-costa': 'Aldea costera al atardecer', 'dos-isla': 'Templos junto a la lava', 'dos-arx': 'Ciudad amurallada de noche', 'dos-final': 'Galeón ante un portal de luz', 'gta-hub': 'Skyline de Vice City al atardecer', 'gta-pantano': 'Atardecer en los pantanos de Leonida', 'gta-puerto': 'Puerto de noche con un motel de neón', 'gta-vice': 'Vice City de noche, con neones y palmeras', 'gta-playa': 'Atardecer en la playa con hoteles al fondo', 'gta-final': 'Carretera hacia el sol al caer la tarde', hub: 'Horizonte estelar', so: 'Planeta sobre un océano de estrellas', cover: 'Portada de la guía', digi: 'Amanecer digital', dq: 'Árbol gigante y espada en la roca', intro: 'Aldea al amanecer bajo una montaña', pasado: 'Aldea al atardecer y un cruce de caminos', velcant: 'Guarida pirata en un islote de noche', 'astral-cius': 'Castillo sobre un acantilado de noche', 'astral-ashlay': 'Castillo sobre un acantilado al anochecer', 'astral-fear': 'Castillo de noche', parj: 'Templo antiguo en el bosque', van: 'Praderas camino del oeste', laberinto: 'Laberinto subterráneo con un emblema', vancastle: 'Una ciudad con castillo', sylvalant: 'Reino nevado', moore: 'Palacio junto al mar', santuario: 'Pasillos de tecnología antigua', 'mundo-demoniaco': 'Mundo demoníaco con un portal', laboratorio: 'Laboratorio espacial', revorse: 'Torre en un planeta lejano', epilogo: 'Constelación de siete estrellas sobre unas ruinas' };
  window.TGScene = function (kind) {
    var fn = S[kind] || S.so; uid++;
    var seed = 0; for (var i = 0; i < kind.length; i++) seed = seed * 31 + kind.charCodeAt(i);
    var id = 'tg' + uid;
    return wrap(id, fn(id, rng(Math.abs(seed) + 7)), LABEL[kind] || 'Ilustración');
  };
  window.TGPaint = function (root) {
    var els = (root || document).querySelectorAll('[data-scene]');
    for (var i = 0; i < els.length; i++) if (!els[i].firstElementChild) els[i].innerHTML = window.TGScene(els[i].getAttribute('data-scene'));
  };
})();
