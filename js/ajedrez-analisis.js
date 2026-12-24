// Análisis de las jugadas: Stockfish (GPL, en js/vendor) evalúa cada posición en este navegador
// y cada jugada se clasifica según cuánto cambian las posibilidades de ganar de quien la hizo.
(function () {
  "use strict";
  var CLASES = [
    { id: "brillante", nombre: "Brillante" },
    { id: "genial", nombre: "Genial" },
    { id: "mejor", nombre: "Mejor" },
    { id: "excelente", nombre: "Excelente" },
    { id: "buena", nombre: "Buena" },
    { id: "imprecision", nombre: "Imprecisión" },
    { id: "error", nombre: "Error" },
    { id: "grave", nombre: "Error grave" }
  ];
  // Iconos propios (viewBox 24). «t» = trazo; «r» = relleno
  var ICONOS = {
    brillante: { r: "M7 4h10l4 5-9 11L3 9z" },
    genial: { r: "M13.500 2 5 13.500h5.500L9.500 22 19 9.500h-5.800z" },
    mejor: { r: "M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6L3.300 9.300l6.100-.700z" },
    excelente: { r: "M3 10h4v10H3zM9 20V10l4-7c1.700 0 2.600 1.300 2.200 3L14.500 9H19c1.400 0 2.300 1.200 2 2.500l-1.600 6.700c-.300 1.100-1.200 1.800-2.300 1.800z" },
    buena: { t: "M5 12.500l4.500 4.500L19 7.500" },
    imprecision: { t: "M4 14c2.500-5 5.500-5 8-2s5.500 3 8-2" },
    error: { t: "M7 7l10 10M17 7L7 17" },
    grave: { t: "M12 4.500L21 19.500H3zM12 10v4M12 17v.100" }
  };
  function icono(id) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path"), d = ICONOS[id];
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    path.setAttribute("d", d.r || d.t); path.setAttribute("class", d.r ? "i-relleno" : "i-trazo");
    svg.appendChild(path);
    return svg;
  }
  var VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  function inicial() { return ("rnbqkbnrpppppppp" + "................................" + "PPPPPPPPRNBQKBNR").split(""); }
  function casilla(n) { return (8 - +n[1]) * 8 + "abcdefgh".indexOf(n[0]); }
  function aplicar(b, u) { // devuelve la pieza capturada o "."
    var o = casilla(u.slice(0, 2)), d = casilla(u.slice(2, 4)), pz = b[o], cap = b[d];
    if (pz.toLowerCase() === "p" && o % 8 !== d % 8 && cap === ".") { var k = o - o % 8 + d % 8; cap = b[k]; b[k] = "."; }
    if (pz.toLowerCase() === "k" && Math.abs(d - o) === 2) { var de = d > o ? o + 3 : o - 4, a = d > o ? o + 1 : o - 1; b[a] = b[de]; b[de] = "."; }
    b[o] = "."; b[d] = u[4] ? (pz === pz.toUpperCase() ? u[4].toUpperCase() : u[4]) : pz;
    return cap;
  }
  // casillas desde las que «blancas» (o negras) atacan la casilla k
  function atacantes(b, k, blancas) {
    var res = [];
    b.forEach(function (pz, i) {
      if (pz === "." || (pz === pz.toUpperCase()) !== blancas) return;
      var t = pz.toLowerCase(), df = k % 8 - i % 8, dr = Math.floor(k / 8) - Math.floor(i / 8), x = Math.abs(df), y = Math.abs(dr);
      if (t === "p") { if (x === 1 && dr === (blancas ? -1 : 1)) res.push(i); return; }
      if (t === "n") { if (x * y === 2) res.push(i); return; }
      if (t === "k") { if (Math.max(x, y) === 1) res.push(i); return; }
      if (!((t !== "r" && x === y) || (t !== "b" && (!x || !y))) || i === k) return;
      var paso = Math.sign(dr) * 8 + Math.sign(df);
      for (var j = i + paso; j !== k; j += paso) if (b[j] !== ".") return;
      res.push(i);
    });
    return res;
  }
  // piezas propias (no peones ni rey) que el rival puede tomar ganando material
  function colgadas(b, blancas) {
    var res = [];
    b.forEach(function (pz, k) {
      if (pz === "." || (pz === pz.toUpperCase()) !== blancas || VALOR[pz.toLowerCase()] < 3) return;
      var at = atacantes(b, k, !blancas);
      if (!at.length) return;
      var barata = Math.min.apply(null, at.map(function (i) { return VALOR[b[i].toLowerCase()] || 99; }));
      if (barata < VALOR[pz.toLowerCase()] || !atacantes(b, k, blancas).length) res.push(k);
    });
    return res;
  }
  // posibilidades de ganar (0 a 1) de quien tiene el turno
  function prob(l) { if (!l) return 0.5; if (l.mate != null) return l.mate > 0 ? 1 : 0; return 1 / (1 + Math.pow(10, -l.cp / 400)); }

  function clasificar(jugadas, ev) {
    var b = inicial(), ultimaCaptura = null;
    return jugadas.map(function (u, i) {
      var antes = ev[i], despues = ev[i + 1], blancas = i % 2 === 0;
      var mejor = antes[0], segunda = antes[1];
      var pMejor = prob(mejor), pTras = 1 - prob(despues[0]);
      var esMejor = !!mejor && mejor.pv[0] === u;
      var perdida = esMejor ? 0 : Math.max(0, pMejor - pTras);
      var prueba = b.slice();
      var recaptura = ultimaCaptura === u.slice(2, 4);
      // sacrificio: la jugada deja una pieza (que antes no colgaba) al alcance del rival a cambio de bastante menos
      var antesCuelga = colgadas(b.slice(), blancas), tab = b.slice();
      var cobrado = prueba[casilla(u.slice(2, 4))], destino = casilla(u.slice(2, 4));
      var gana = cobrado === "." ? 0 : VALOR[cobrado.toLowerCase()];
      aplicar(tab, u);
      var sacrificio = colgadas(tab, blancas).some(function (k) {
        return (k === destino || antesCuelga.indexOf(k) < 0) && VALOR[tab[k].toLowerCase()] - gana >= 2;
      });
      aplicar(b, u);
      var captura = gana > 0;
      ultimaCaptura = captura ? u.slice(2, 4) : null;
      if (perdida < 0.02 && sacrificio && pTras >= 0.45 && (!segunda || prob(segunda) < 0.97)) return "brillante";
      if (esMejor && segunda && !recaptura && pMejor - prob(segunda) >= 0.15) return "genial";
      if (esMejor) return "mejor";
      return perdida < 0.02 ? "excelente" : perdida < 0.05 ? "buena" : perdida < 0.1 ? "imprecision" : perdida < 0.2 ? "error" : "grave";
    });
  }

  // Sigue una partida (en curso o terminada): cada vez que hay jugadas nuevas evalúa solo lo que falta.
  // alAvanzar(clases, total) recibe las jugadas ya clasificadas. Devuelve { actualizar, cancelar }.
  function seguir(alAvanzar, alFallar) {
    var motor = null, listo = false, ocupado = false, roto = false, jugadas = [], evals = [], lineas = [], i = 0;
    function fallar() { roto = true; if (motor) motor.terminate(); if (alFallar) alFallar(); }
    function pedir() {
      if (!listo || ocupado || roto || i > jugadas.length || !jugadas.length) return;
      ocupado = true; lineas = [];
      motor.postMessage("position startpos" + (i ? " moves " + jugadas.slice(0, i).join(" ") : ""));
      motor.postMessage("go nodes 500000");
    }
    function alMensaje(ev) {
      var s = String(ev.data);
      if (s === "uciok") { listo = true; motor.postMessage("setoption name MultiPV value 2"); return pedir(); }
      var m = s.match(/^info .*?score (cp|mate) (-?\d+)/);
      if (m && !/ (lower|upper)bound/.test(s)) {
        var k = (s.match(/ multipv (\d+)/) || [0, 1])[1] - 1, pv = s.split(" pv ")[1];
        lineas[k] = { cp: m[1] === "cp" ? +m[2] : null, mate: m[1] === "mate" ? +m[2] : null, pv: pv ? pv.trim().split(" ") : [] };
        return;
      }
      if (s.indexOf("bestmove") !== 0) return;
      ocupado = false; evals[i] = lineas.slice(); i++;
      if (i > 1) alAvanzar(clasificar(jugadas.slice(0, i - 1), evals), jugadas.length);
      pedir();
    }
    return {
      actualizar: function (nuevas) {
        jugadas = nuevas.slice();
        if (!motor && !roto && jugadas.length) {
          try { motor = new Worker("js/vendor/stockfish.js"); } catch (e) { return fallar(); }
          motor.onerror = fallar; motor.onmessage = alMensaje; motor.postMessage("uci");
        }
        pedir();
      },
      cancelar: function () { roto = true; if (motor) motor.terminate(); }
    };
  }

  window.AjedrezAnalisis = { CLASES: CLASES, icono: icono, seguir: seguir, clasificar: clasificar };
})();
