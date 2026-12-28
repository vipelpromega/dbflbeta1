// «Última carta»: inicio, mesa de espera y juego en 2D. El servidor reparte y valida; aquí solo se pinta
(function () {
  "use strict";
  var A = window.Auth; if (!A || !A.estado()) return; // sin sesión ni invitado, la pantalla de acceso se encarga
  var t = function (s) { return window.I18n && window.I18n.t ? window.I18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  var ERR = {
    codigo: "Ese código no existe o ya venció.", empezada: "Esa mesa ya empezó.", llena: "Esa mesa está llena.",
    ilegal: "Esa carta no se puede echar ahora.", no_turno: "No es tu turno.", tarde: "Ya es tarde para eso.",
    no_puedes: "Ahora no se puede.", terminada: "La partida ya terminó.", ya_robaste: "Ya robaste en este turno.",
    limite: "Hay demasiados invitados ahora mismo. Inténtalo en unos minutos.", no_mesa: "Ya no estás en esa mesa."
  };
  function textoError(r) { return r && ERR[r.error] ? t(ERR[r.error]) : A.textoErrorR(r); }
  var COLOR = { r: "Rojo", a: "Amarillo", v: "Verde", z: "Azul" }, FIGURA = { r: "●", a: "▲", v: "■", z: "◆" };
  var SIMBOLO = { S: "⊘", R: "⇄", D: "+2" };

  function partes(c) { return c === "W" || c === "F" ? { color: "n", valor: c === "W" ? "★" : "+4" } : { color: c[0], valor: SIMBOLO[c[1]] || c[1] }; }
  function nombreCarta(c) {
    if (c === "W") return t("Comodín de color");
    if (c === "F") return t("Comodín +4");
    var v = c[1];
    return t(v === "S" ? "Salta" : v === "R" ? "Reversa" : v === "D" ? "Roba dos" : v) + " " + t(COLOR[c[0]]);
  }
  function carta(c, boton) {
    var p = partes(c), e = el(boton ? "button" : "div", "uc-carta uc-" + p.color);
    if (boton) e.type = "button"; else e.setAttribute("role", "img");
    e.setAttribute("aria-label", nombreCarta(c));
    var esq = el("span", "uc-esq", p.valor), centro = el("span", "uc-val", p.valor), fig = el("span", "uc-fig", p.color === "n" ? "●▲■◆" : FIGURA[p.color]);
    [esq, centro, fig].forEach(function (x) { x.setAttribute("aria-hidden", "true"); });
    e.append(esq, centro, fig);
    return e;
  }

  var M = null, timer = null, serie = 0, ocupado = false, avisoUltima = false, comodin = null, habiaMesa = false;
  var err = $("uc-error");

  function pedir(promesa) {
    var mio = ++serie;
    return promesa.then(function (r) {
      if (mio !== serie) return r; // llegó una respuesta más nueva
      if (!r || !r.ok) { err.textContent = textoError(r); return r; }
      pintar(r.mesa); return r;
    });
  }
  // mientras se envía algo no se consulta, para no pintar un estado viejo encima
  function hacer(promesa) {
    if (ocupado) return Promise.resolve();
    ocupado = true; err.textContent = "";
    return pedir(promesa).then(fin, fin);
    function fin(r) { ocupado = false; programar(); return r; }
  }
  function accion(a, extra) {
    var args = { p_accion: a };
    Object.keys(extra || {}).forEach(function (k) { args[k] = extra[k]; });
    return hacer(A.cartas("accion", args));
  }
  function entrar(modo, extra) {
    var args = { p_modo: modo };
    Object.keys(extra || {}).forEach(function (k) { args[k] = extra[k]; });
    return hacer(A.cartas("entrar", args));
  }
  function programar() {
    clearTimeout(timer);
    if (!M) return;
    timer = setTimeout(function () {
      if (ocupado) return programar();
      pedir(A.cartas("ver")).then(programar, programar);
    }, M.estado === "jugando" ? 1200 : 2000);
  }

  function suceso(m) {
    var e = m.evento; if (!e) return "";
    function nom(p) { var j = m.jugadores[p]; return j ? j.nombre : ""; }
    if (e.t === "juega") return nom(e.p) + " " + t("echó") + " " + nombreCarta(e.c) + (e.o != null ? " · " + nom(e.o) + " " + t("pierde el turno") : "");
    if (e.t === "roba") return nom(e.p) + " " + t("robó una carta");
    if (e.t === "pasa") return nom(e.p) + " " + t("pasó");
    if (e.t === "ultima") return nom(e.p) + ": " + t("¡Última carta!");
    if (e.t === "atrapado") return nom(e.p) + " " + t("atrapó a") + " " + nom(e.o) + " (+2)";
    if (e.t === "sale") return nom(e.p) + " " + t("salió: ahora juega la computadora");
    return "";
  }

  function pintar(m) {
    var antes = M; M = m;
    $("uc-inicio").hidden = !!m; $("uc-sala").hidden = !m || m.estado !== "espera"; $("uc-juego").hidden = !m || m.estado === "espera";
    document.body.classList.toggle("uc-jugando", !!m && m.estado !== "espera");
    if (!m) {
      if (habiaMesa) err.textContent = t("Saliste de la mesa.");
      habiaMesa = false; clearTimeout(timer); return;
    }
    habiaMesa = true;
    if (m.estado === "espera") return pintarSala(m);
    var miTurno = m.estado === "jugando" && m.turno === m.yo;
    if (miTurno && antes && antes.turno !== m.yo && document.hidden) A.sonar("turno");
    if (antes && antes.estado === "espera" && document.hidden) A.sonar("aviso");

    // rivales en el orden en que les toca, empezando por quien va después de mí
    var rivs = $("uc-rivs"); rivs.replaceChildren();
    for (var k = 1; k < m.jugadores.length; k++) {
      var j = m.jugadores[(m.yo + k) % m.jugadores.length];
      var caja = el("div", "uc-riv" + (m.estado === "jugando" && m.turno === j.puesto ? " uc-toca" : ""));
      var av = el("span", "uc-av"); A.avatarDe(av, { usuario: j.nombre, nombre: j.nombre, avatar: j.avatar });
      var dorsos = el("span", "uc-dorsos"); dorsos.setAttribute("aria-hidden", "true");
      for (var d = 0; d < Math.min(j.cartas, 8); d++) dorsos.appendChild(el("i"));
      caja.append(av, el("strong", null, j.nombre), el("span", "uc-cuantas", j.cartas + " " + t(j.cartas === 1 ? "carta" : "cartas")), dorsos);
      rivs.appendChild(caja);
    }
    if (!antes || antes.cima !== m.cima || antes.estado === "espera") $("uc-cima").replaceChildren(carta(m.cima));
    var chip = $("uc-color"); chip.className = "uc-color uc-" + m.color; chip.textContent = FIGURA[m.color] + " " + t(COLOR[m.color]);
    $("uc-mazo").disabled = !miTurno || !!m.robo;

    var estado = $("uc-estado");
    if (m.estado === "terminada") estado.textContent = m.ganador === m.yo ? t("¡Ganaste!") : t("Ganó") + " " + m.jugadores[m.ganador].nombre;
    else estado.textContent = miTurno ? t(m.robo ? "Juega la carta que robaste o pasa" : "Tu turno") + " · " + m.quedan + " s" : t("Turno de") + " " + m.jugadores[m.turno].nombre;
    estado.classList.toggle("uc-mio", miTurno);
    $("uc-suceso").textContent = suceso(m);

    var mano = $("uc-mano"), firma = m.mano.join() + "|" + m.jugables.join() + "|" + miTurno;
    if (mano.dataset.firma !== firma) {
      mano.dataset.firma = firma; mano.replaceChildren();
      var orden = { r: 0, a: 1, v: 2, z: 3, W: 4, F: 5 };
      m.mano.slice().sort(function (x, y) { return orden[x[0]] - orden[y[0]] || (x < y ? -1 : 1); }).forEach(function (c) {
        var b = carta(c, true), puede = m.jugables.indexOf(c) >= 0;
        b.disabled = !puede; if (puede) b.classList.add("uc-puede");
        b.addEventListener("click", function () { echar(c); });
        mano.appendChild(b);
      });
    }
    if (!miTurno) cerrarColores();
    var sinDecir = m.pendiente === m.yo, puedeAvisar = miTurno && m.mano.length === 2 && m.jugables.length > 0;
    if (!puedeAvisar) avisoUltima = false;
    var u = $("uc-ultima");
    u.hidden = !(sinDecir || puedeAvisar); u.setAttribute("aria-pressed", String(avisoUltima));
    $("uc-atrapar").hidden = !(m.estado === "jugando" && m.pendiente != null && m.pendiente !== m.yo);
    $("uc-pasar").hidden = !(miTurno && m.robo);
    $("uc-otra").hidden = !(m.estado === "terminada" && m.anfitrion && m.jugadores.length >= 2);
  }

  function pintarSala(m) {
    $("uc-sala-cod").textContent = m.codigo;
    $("uc-sala-nota").textContent = t(m.publica ? "Buscando jugadores… La mesa empieza sola con 4, o antes si quien la abrió pulsa «Empezar»." : "Comparte el código o el enlace. Hacen falta al menos 2 jugadores.") +
      (m.anfitrion ? "" : " " + t("Espera a que empiece."));
    var ul = $("uc-gente"); ul.replaceChildren();
    m.jugadores.forEach(function (j) {
      var li = el("li"), av = el("span", "uc-av"); A.avatarDe(av, { usuario: j.nombre, nombre: j.nombre, avatar: j.avatar });
      li.append(av, el("span", null, j.nombre + (j.puesto === m.yo ? " (" + t("tú") + ")" : "")));
      ul.appendChild(li);
    });
    $("uc-empezar").hidden = !m.anfitrion; $("uc-empezar").disabled = m.jugadores.length < 2;
    $("uc-bot").hidden = !m.anfitrion || m.jugadores.length >= 4;
  }

  function cerrarColores() { comodin = null; $("uc-colores").hidden = true; }
  function echar(c, color) {
    if (!color && (c === "W" || c === "F")) { comodin = c; $("uc-colores").hidden = false; $("uc-colores").querySelector("button").focus(); return; }
    cerrarColores();
    accion("jugar", { p_carta: c, p_color: color || null, p_ultima: avisoUltima });
  }
  ["r", "a", "v", "z"].forEach(function (c) {
    var b = el("button", "uc-elige uc-" + c, FIGURA[c] + " " + t(COLOR[c])); b.type = "button";
    b.addEventListener("click", function () { if (comodin) echar(comodin, c); });
    $("uc-colores").appendChild(b);
  });

  $("uc-buscar").addEventListener("click", function () { entrar("buscar"); });
  $("uc-privada").addEventListener("click", function () { entrar("privada"); });
  $("uc-compu").addEventListener("click", function () { entrar("compu", { p_bots: +document.querySelector('input[name="uc-bots"]:checked').value }); });
  $("uc-unir").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var c = $("uc-codigo").value.trim().toUpperCase(); if (c) entrar("codigo", { p_codigo: c });
  });
  $("uc-empezar").addEventListener("click", function () { accion("empezar"); });
  $("uc-otra").addEventListener("click", function () { accion("empezar"); });
  $("uc-bot").addEventListener("click", function () { accion("bot"); });
  function salir() { habiaMesa = false; clearTimeout(timer); accion("salir"); }
  $("uc-salir-sala").addEventListener("click", salir);
  $("uc-salir").addEventListener("click", salir);
  $("uc-mazo").addEventListener("click", function () { accion("robar"); });
  $("uc-pasar").addEventListener("click", function () { accion("pasar"); });
  $("uc-atrapar").addEventListener("click", function () { accion("atrapar"); });
  $("uc-ultima").addEventListener("click", function () {
    if (M && M.pendiente === M.yo) return void accion("ultima");
    avisoUltima = !avisoUltima; this.setAttribute("aria-pressed", String(avisoUltima));
  });
  $("uc-copiar").addEventListener("click", function () {
    var enlace = location.origin + location.pathname + "#mesa=" + M.codigo;
    function aMano() { err.textContent = t("Copia este enlace:") + " " + enlace; }
    if (!navigator.clipboard) return aMano();
    navigator.clipboard.writeText(enlace).then(function () { err.textContent = t("Enlace copiado."); }, aMano);
  });

  function leerEnlace() {
    var s = location.hash.match(/^#mesa=([A-Za-z0-9]{6})$/);
    if (!s || M) return;
    $("uc-codigo").value = s[1].toUpperCase(); err.textContent = t("Te invitaron a una partida. Toca «Unirme».");
  }
  window.addEventListener("hashchange", leerEnlace);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && M && !ocupado) pedir(A.cartas("ver")).then(programar, programar); });
  // si ya estaba en una mesa (recarga), vuelve a ella
  pedir(A.cartas("ver")).then(function () { leerEnlace(); programar(); });
})();
