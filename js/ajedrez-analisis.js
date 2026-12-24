// Análisis de partidas terminadas: Stockfish (GPL, en js/vendor) evalúa cada posición en este navegador
// y cada jugada se clasifica según cuánto cambian las posibilidades de ganar de quien la hizo.
(function () {
  "use strict";
  var CLASES = [
    { id: "brillante", nombre: "Brillante", signo: "!!" },
    { id: "genial", nombre: "Genial", signo: "!" },
    { id: "mejor", nombre: "Mejor", signo: "★" },
    { id: "excelente", nombre: "Excelente", signo: "✓✓" },
    { id: "buena", nombre: "Buena", signo: "✓" },
    { id: "imprecision", nombre: "Imprecisión", signo: "?!" },
    { id: "error", nombre: "Error", signo: "?" },
    { id: "grave", nombre: "Error grave", signo: "??" }
  ];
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

  // Devuelve { promesa, cancelar }. progreso(hechas, total)
  function analizar(jugadas, progreso) {
    var motor = null, cancelado = false;
    var promesa = new Promise(function (ok, mal) {
      try { motor = new Worker("js/vendor/stockfish.js"); } catch (e) { return mal(e); }
      var evals = [], lineas = [], i = 0;
      function pedir() {
        lineas = [];
        motor.postMessage("position startpos" + (i ? " moves " + jugadas.slice(0, i).join(" ") : ""));
        motor.postMessage("go depth 16 movetime 600");
      }
      motor.onerror = function (e) { motor.terminate(); mal(e); };
      motor.onmessage = function (ev) {
        if (cancelado) return;
        var s = String(ev.data);
        if (s === "uciok") { motor.postMessage("setoption name MultiPV value 2"); pedir(); return; }
        var m = s.match(/^info .*?score (cp|mate) (-?\d+)/);
        if (m && !/ (lower|upper)bound/.test(s)) {
          var k = (s.match(/ multipv (\d+)/) || [0, 1])[1] - 1, pv = s.split(" pv ")[1];
          lineas[k] = { cp: m[1] === "cp" ? +m[2] : null, mate: m[1] === "mate" ? +m[2] : null, pv: pv ? pv.trim().split(" ") : [] };
          return;
        }
        if (s.indexOf("bestmove") !== 0) return;
        evals[i] = lineas.slice();
        if (progreso) progreso(i, jugadas.length);
        if (i++ < jugadas.length) return pedir();
        motor.terminate();
        ok(clasificar(jugadas, evals));
      };
      motor.postMessage("uci");
    });
    return { promesa: promesa, cancelar: function () { cancelado = true; if (motor) motor.terminate(); } };
  }

  window.AjedrezAnalisis = { CLASES: CLASES, analizar: analizar, clasificar: clasificar };
})();
