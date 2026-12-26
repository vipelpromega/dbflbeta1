// Partidas contra la computadora: todo ocurre en el navegador. Stockfish hace de rival y también de árbitro
// (jugadas legales, jaque y posición). No cuentan para el Elo ni se guardan en el servidor.
(function () {
  "use strict";
  // azar: probabilidad de jugar al azar · skill: nivel de Stockfish (0-20) · ir: cuánto calcula
  var NIVELES = [
    { id: 1, nombre: "Principiante", azar: 0.6, skill: 0, ir: "depth 1" },
    { id: 2, nombre: "Fácil", azar: 0.25, skill: 0, ir: "depth 1" },
    { id: 3, nombre: "Intermedio", azar: 0.05, skill: 3, ir: "depth 3" },
    { id: 4, nombre: "Difícil", azar: 0, skill: 8, ir: "depth 6" },
    { id: 5, nombre: "Experto", azar: 0, skill: 14, ir: "depth 10" },
    { id: 6, nombre: "Máximo", azar: 0, skill: 20, ir: "movetime 2000" }
  ];
  var INICIO = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  function materialInsuficiente(fen) {
    var p = fen.split(" ")[0].replace(/[0-9\/kK]/g, "");
    return p === "" || /^[nNbB]$/.test(p);
  }

  // yo: { id, nombre, usuario, avatar } · o: { nivel, color: "blancas"|"negras", nombreRival, jugadas?, id? }
  // alCambiar() avisa de que la computadora ha movido; alFallar() de que el motor no arranca
  function crear(yo, o, alCambiar, alFallar) {
    var nivel = NIVELES[o.nivel - 1] || NIVELES[2], motor = null, roto = false, espera = [], lineas = {}, tPensar = null;
    var color = o.color === "negras" ? "negras" : "blancas", rival = color === "blancas" ? "negras" : "blancas";
    var p = {
      id: o.id || "compu-" + Date.now().toString(36), jugadas: (o.jugadas || []).slice(), estado: "en_curso", fen: INICIO,
      legales: [], jaque: false, resultado: null, motivo: null, vistas: {}
    };
    var humano = { id: yo.id || "yo", nombre: yo.nombre, usuario: yo.usuario || null, elo: null, avatar: yo.avatar || null };
    var maquina = { id: "compu", nombre: o.nombreRival, usuario: null, elo: null, avatar: null };

    function turno() { return p.jugadas.length % 2 ? "negras" : "blancas"; }
    function vista() {
      var v = {
        id: p.id, compu: true, estado: p.estado, modo: "sin", fen: p.fen, turno: turno(), color: color, jugadas: p.jugadas.slice(), reloj: null, jaque: p.jaque,
        legales: p.estado === "en_curso" && turno() === color ? p.legales.slice() : [], oferta: null, resultado: p.resultado, motivo: p.motivo, delta_blancas: null, delta_negras: null
      };
      v[color] = humano; v[rival] = maquina;
      return v;
    }

    function fallar() {
      if (roto) return;
      roto = true; if (motor) motor.terminate();
      espera.splice(0).forEach(function (f) { f(false); });
      if (alFallar) alFallar();
    }
    function arrancar() {
      if (motor || roto) return;
      try { motor = new Worker("js/vendor/stockfish.js"); } catch (e) { return fallar(); }
      motor.onerror = fallar;
      motor.onmessage = function (ev) {
        var s = String(ev.data);
        if (s.indexOf("Fen: ") === 0) lineas.fen = s.slice(5).trim();
        else if (s.indexOf("Checkers:") === 0) lineas.jaque = s.slice(9).trim() !== "";
        else if (s.indexOf("Legal uci moves:") === 0) { lineas.legales = s.slice(16).trim().split(/\s+/).filter(Boolean); if (espera.length) espera.shift()(true); }
        else if (s.indexOf("bestmove") === 0) { if (espera.length) espera.shift()(s.split(" ")[1]); }
      };
      motor.postMessage("uci");
      motor.postMessage("setoption name Skill Level value " + nivel.skill);
    }
    function posicion() { motor.postMessage("position startpos" + (p.jugadas.length ? " moves " + p.jugadas.join(" ") : "")); }

    // Lee la posición tras la última jugada y decide si la partida acabó
    function revisar() {
      return new Promise(function (ok) {
        arrancar(); if (roto) return ok(false);
        espera.push(function (bien) {
          if (!bien) return ok(false);
          p.fen = lineas.fen; p.jaque = lineas.jaque; p.legales = lineas.legales;
          var clave = p.fen.split(" ").slice(0, 4).join(" "), medias = +p.fen.split(" ")[4];
          if (p.estado === "en_curso") {
            if (!p.legales.length) terminar(p.jaque ? (turno() === "blancas" ? "0-1" : "1-0") : "1/2-1/2", p.jaque ? "mate" : "ahogado");
            else if (materialInsuficiente(p.fen)) terminar("1/2-1/2", "material");
            else if (medias >= 100) terminar("1/2-1/2", "50");
            else if ((p.vistas[clave] || 0) >= 2) terminar("1/2-1/2", "repeticion");
          }
          p.vistas[clave] = (p.vistas[clave] || 0) + 1;
          ok(true);
        });
        posicion(); motor.postMessage("d");
      });
    }
    function terminar(resultado, motivo) { p.estado = "terminada"; p.resultado = resultado; p.motivo = motivo; p.legales = []; }

    function pensar() {
      clearTimeout(tPensar);
      if (p.estado !== "en_curso" || turno() === color) return;
      var desde = Date.now();
      function mover(u) {
        // una pausa corta para que se vea como una jugada y no como un salto
        tPensar = setTimeout(function () {
          if (p.estado !== "en_curso" || p.legales.indexOf(u) < 0) return;
          p.jugadas.push(u);
          revisar().then(function (bien) { if (bien) alCambiar(); });
        }, Math.max(0, 600 - (Date.now() - desde)));
      }
      if (Math.random() < nivel.azar) return mover(p.legales[Math.floor(Math.random() * p.legales.length)]);
      espera.push(function (u) { if (u) mover(u); });
      posicion(); motor.postMessage("go " + nivel.ir);
    }

    // Al continuar una partida guardada se recuentan las posiciones desde el principio para la triple repetición
    function preparar() {
      var todas = p.jugadas, i = 0;
      function paso() {
        p.jugadas = todas.slice(0, i);
        return revisar().then(function (bien) { if (!bien || i >= todas.length) { p.jugadas = todas; return bien; } i++; return paso(); });
      }
      return paso();
    }
    var listo = preparar().then(function (bien) { if (bien) pensar(); return bien; });

    return {
      id: p.id, nivel: nivel.id, color: color,
      vista: vista,
      ver: function () { return listo.then(function () { return { ok: true, partida: vista(), chat: [] }; }); },
      mover: function (uci) {
        return listo.then(function () {
          if (p.estado !== "en_curso") return { ok: false, error: "terminada" };
          if (turno() !== color) return { ok: false, error: "no_turno" };
          if (p.legales.indexOf(uci) < 0) return { ok: false, error: "ilegal" };
          p.jugadas.push(uci);
          return revisar().then(function (bien) {
            if (!bien) return { ok: false, error: "motor" };
            var v = vista(); pensar();
            return { ok: true, partida: v };
          });
        });
      },
      abandonar: function () {
        if (p.estado === "en_curso") terminar(color === "blancas" ? "0-1" : "1-0", "abandono");
        return Promise.resolve({ ok: true, partida: vista() });
      },
      cerrar: function () { roto = true; clearTimeout(tPensar); if (motor) motor.terminate(); }
    };
  }

  window.AjedrezCompu = { NIVELES: NIVELES, crear: crear };
})();
