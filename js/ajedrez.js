// Ajedrez: buscar y retar, tablero (el servidor valida cada jugada), relojes, chat, clasificación e historial
(function () {
  "use strict";
  var A = window.Auth; if (!A || !A.estado()) return; // sin sesión ni invitado, la pantalla de acceso se encarga
  var t = function (s) { return window.I18n && window.I18n.t ? window.I18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function boton(cls, txt, fn) { var b = el("button", cls, txt); b.type = "button"; b.addEventListener("click", fn); return b; }
  var miembro = A.estado() === "usuario";

  var ERR = {
    modo: "Elige un modo de reloj válido.", amigo: "Solo puedes retar a tus amigos.", ocupado: "Uno de los dos ya está en una partida.",
    ya_retado: "Ya enviaste ese reto. Espera la respuesta.", no_existe: "Eso ya no está disponible.", no_turno: "No es tu turno.",
    ilegal: "Esa jugada no está permitida.", terminada: "La partida ya terminó.", no_jugador: "No juegas en esta partida.",
    limite: "Hay demasiados invitados ahora mismo. Inténtalo en unos minutos.",
    codigo: "Ese código no existe o ya venció.", propio: "Ese código es tuyo: compártelo con la otra persona.",
    motor: "La computadora no pudo arrancar en este navegador.",
    rapido: "Espera un segundo antes de enviar otro mensaje.", texto: "Escribe un mensaje de hasta 120 caracteres.", oferta: "Ya no hay una oferta de tablas."
  };
  function textoError(r) { return r && ERR[r.error] ? t(ERR[r.error]) : A.textoErrorR(r); }
  var MOTIVO = { mate: "Jaque mate", tiempo: "Se acabó el tiempo", abandono: "Abandono", acuerdo: "Tablas por acuerdo", ahogado: "Rey ahogado", material: "Material insuficiente", "50": "Regla de los 50 movimientos", repeticion: "Triple repetición", inactividad: "Cerrada por inactividad" };
  var NOMBRE = { p: "peón", n: "caballo", b: "alfil", r: "torre", q: "dama", k: "rey" };
  function modoTexto(m) { var x = m.split("+"); return m === "sin" ? t("Sin reloj") : x[0] + " min" + (+x[1] ? " + " + x[1] + " s" : ""); }
  // sin señales durante 20 s (página cerrada, sin internet o en otra pestaña)
  function desconectado(color) { return !!(P.estado === "en_curso" && color !== P.color && P.ausente && P.ausente[color] >= 20); }

  /* ---------- Contra la computadora (sin servidor) ---------- */
  var compu = null, yo = (A.usuario && A.usuario()) || {};
  var K_COMPU = "ajz-compu:" + (yo.id || "invitado");
  function esCompu(id) { return String(id).indexOf("compu") === 0; }
  function guardada() {
    try { var g = JSON.parse(localStorage.getItem(K_COMPU)); return g && Array.isArray(g.jugadas) && g.jugadas.every(function (u) { return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u); }) ? g : null; }
    catch (e) { return null; }
  }
  function guardar() {
    if (!compu) return;
    var v = compu.vista();
    try {
      if (v.estado === "en_curso") localStorage.setItem(K_COMPU, JSON.stringify({ id: compu.id, nivel: compu.nivel, color: compu.color, jugadas: v.jugadas }));
      else localStorage.removeItem(K_COMPU);
    } catch (e) { /* sin almacenamiento: la partida vive solo en esta página */ }
  }
  function nuevaCompu(o) {
    if (compu) compu.cerrar();
    var n = window.AjedrezCompu.NIVELES[o.nivel - 1];
    o.nombreRival = t("Computadora") + " · " + t(n.nombre);
    compu = window.AjedrezCompu.crear({ id: yo.id, nombre: yo.nombre || t("Tú"), usuario: yo.usuario, avatar: yo.avatar }, o,
      function () { guardar(); if (compu && partidaId === compu.id) pedir(); },
      function () { if (compu && partidaId === compu.id) jerr.textContent = textoError({ error: "motor" }); });
    return compu;
  }
  // Las acciones de una partida contra la computadora se resuelven aquí; el resto va al servidor
  function api(accionNombre, args) {
    if (!args || !esCompu(args.p_id)) return A.ajedrez(accionNombre, args);
    if (!compu || compu.id !== args.p_id) return Promise.resolve({ ok: false, error: "no_existe" });
    var r = accionNombre === "ver" ? compu.ver()
      : accionNombre === "mover" ? compu.mover(args.p_uci)
      : accionNombre === "accion" && args.p_accion === "abandonar" ? compu.abandonar()
      : accionNombre === "revancha" ? Promise.resolve({ ok: true, partida: { id: nuevaCompu({ nivel: compu.nivel, color: compu.color === "blancas" ? "negras" : "blancas" }).id } })
      : Promise.resolve({ ok: false, error: "no_existe" });
    return r.then(function (x) { guardar(); return x; });
  }
  function pintarCompu() { $("ajz-compu-seguir").hidden = !guardada(); }
  function jugarCompu(o) {
    if (estado === "buscando") cancelarBusqueda();
    nuevaCompu(o); guardar(); abrir(compu.id);
  }
  $("ajz-compu-jugar").addEventListener("click", function () {
    var n = +document.querySelector('input[name="ajz-nivel"]:checked').value, c = document.querySelector('input[name="ajz-color"]:checked').value;
    jugarCompu({ nivel: n, color: c === "azar" ? (Math.random() < 0.5 ? "blancas" : "negras") : c });
  });
  $("ajz-compu-seguir").addEventListener("click", function () {
    var g = guardada(); if (!g) return pintarCompu();
    if (compu && compu.id === g.id) abrir(compu.id); else jugarCompu(g);
  });

  /* ---------- Sonidos (sintetizados) ---------- */
  var audio = null;
  function prepararAudio() {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    audio = audio || new C(); if (audio.state === "suspended") audio.resume();
    return true;
  }
  // los navegadores solo dejan sonar después de que la persona toca la página
  document.addEventListener("pointerdown", function () { try { prepararAudio(); } catch (e) { /* nada */ } }, { once: true });
  function tono(f, dur, cuando, tipo, vol) {
    var o = audio.createOscillator(), g = audio.createGain(), ini = audio.currentTime + (cuando || 0);
    o.type = tipo || "triangle"; o.frequency.value = f;
    g.gain.setValueAtTime(vol || 0.12, ini); g.gain.exponentialRampToValueAtTime(0.001, ini + dur);
    o.connect(g); g.connect(audio.destination); o.start(ini); o.stop(ini + dur);
  }
  function sonar(cual) {
    try {
      if (!prepararAudio()) return;
      if (cual === "mover") tono(330, 0.09);
      else if (cual === "captura") { tono(220, 0.12, 0, "square", 0.08); tono(150, 0.12, 0.05, "square", 0.08); }
      else if (cual === "jaque") { tono(660, 0.12); tono(880, 0.16, 0.11); }
      else if (cual === "fin") { tono(523, 0.18); tono(392, 0.18, 0.16); tono(262, 0.3, 0.32); }
      else tono(740, 0.07, 0, "sine", 0.07);
    } catch (e) { /* el navegador puede negar el audio */ }
  }

  /* ---------- Inicio: buscar, retar, en vivo, clasificación ---------- */
  var btn = $("ajz-buscar"), cancelar = $("ajz-cancelar"), texto = $("ajz-texto"), err = $("ajz-error"), volver = $("ajz-volver-partida");
  var lista = $("ajz-vivo-lista"), vacio = $("ajz-vivo-vacio");
  var estado = "nada", miPartida = null, ocupado = false, tInicio = null, vistaTabla = "rank", amigosCargados = false;

  function modoElegido() { var r = document.querySelector('input[name="ajz-modo"]:checked'); return r ? r.value : "sin"; }
  var lanzando = false, intento = 0;
  var lupaCuadro = 0;
  function moverLupa(ver) {
    cancelAnimationFrame(lupaCuadro);
    var l = document.querySelector(".ajz-lupa");
    if (!ver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var ini = null;
    lupaCuadro = requestAnimationFrame(function paso(ahora) {
      if (ini === null) ini = ahora;
      var a = (ahora - ini) / 6000 * 2 * Math.PI, w = l.offsetWidth;
      // ocho tumbado (∞)
      l.style.transform = "translate3d(" + (2.3 * w * Math.sin(a)) + "px," + (0.85 * w * Math.sin(2 * a)) + "px,0)";
      lupaCuadro = requestAnimationFrame(paso);
    });
  }
  function pintarCapa() {
    var capa = $("ajz-capa"), ver = !partidaId && (lanzando || estado === "buscando");
    if (capa.hidden !== ver) return;
    capa.hidden = !ver; moverLupa(ver);
    if (ver) $("ajz-capa-cancelar").focus(); else if (!partidaId) btn.focus({ preventScroll: true });
  }
  function pintarBoton() {
    pintarCapa();
    btn.classList.toggle("ajz-buscando", estado === "buscando");
    btn.disabled = estado !== "nada" || ocupado;
    btn.querySelector("span").textContent = t(estado === "buscando" ? "Buscando partida…" : "Buscar partida");
    cancelar.hidden = estado !== "buscando";
    volver.hidden = estado !== "partida";
    $("ajz-modos").disabled = estado !== "nada";
    if (estado === "buscando") texto.textContent = t("Esperando a otro jugador. Mantén esta página abierta.");
    else if (estado === "partida") texto.textContent = t("Ya tienes una partida en curso.");
    else texto.textContent = t(miembro ? "Busca un rival conectado y empieza una partida." : "Juega como invitado: tus partidas no suman puntos Elo.");
  }
  var cola = null;
  function pintarCola(nueva) {
    if (nueva) cola = nueva;
    var n = $("ajz-cola");
    n.hidden = !cola;
    if (!cola) return;
    var mios = cola.modos[modoElegido()] || 0;
    var txt = t("En cola") + ": " + cola.total + (cola.total ? " (" + mios + " " + t("en el mismo tipo") + ")" : "");
    if (n.textContent !== txt) n.textContent = txt;
  }
  $("ajz-modos").addEventListener("change", function () { pintarCola(); });
  function pintarRetos(r) {
    var ul = $("ajz-retos"); ul.replaceChildren();
    (r.recibidos || []).forEach(function (x) {
      var li = el("li"); li.append(el("span", null, x.de.nombre + " " + t(x.revancha ? "pide revancha" : "te reta") + " (" + modoTexto(x.modo) + ")"));
      li.append(boton("btn", t("Aceptar"), function () { responder(x.id, true); }), boton("btn secondary", t("Rechazar"), function () { responder(x.id, false); }));
      ul.appendChild(li);
    });
    (r.enviados || []).forEach(function (x) {
      var li = el("li"); li.append(el("span", null, t("Esperando a") + " " + x.para.nombre + " (" + modoTexto(x.modo) + ")"));
      li.append(boton("btn secondary", t("Cancelar"), function () { A.ajedrez("reto_cancelar", { p_id: x.id }).then(consultar); }));
      ul.appendChild(li);
    });
  }
  function responder(id, si) {
    A.ajedrez("reto_responder", { p_id: id, p_acepta: si }).then(function (r) {
      if (!r || !r.ok) { err.textContent = textoError(r); return consultar(); }
      if (r.partida) entrar(r.partida.id); else consultar();
    });
  }
  function aplicarEstado(r) {
    if (!r || !r.ok) { if (r) err.textContent = textoError(r); return; }
    var antes = estado, esperaba = antes === "buscando" || enviadosAntes > 0 || !!sala;
    pintarSala(r.sala || null);
    estado = r.estado || "nada";
    miPartida = estado === "partida" ? r.partida.id : null;
    enviadosAntes = (r.enviados || []).length;
    pintarRetos(r); pintarBoton(); pintarCola(r.en_cola);
    if (miembro) $("ajz-tabla-resumen").textContent = "Elo " + r.elo + " · " + r.ganadas + " " + t("ganadas") + " · " + r.empatadas + " " + t("tablas") + " · " + r.perdidas + " " + t("perdidas");
    if (estado === "partida" && esperaba && !partidaId) entrar(miPartida);
  }
  var enviadosAntes = 0;

  /* ---------- Partida privada con código ---------- */
  var sala = null, msgSala = $("ajz-sala-msg");
  function enlaceSala(c) { return location.origin + location.pathname + "#sala=" + c; }
  function pintarSala(s) {
    sala = s;
    $("ajz-sala").hidden = !s; $("ajz-sala-crear").hidden = !!s;
    if (!s) return;
    $("ajz-sala-codigo").textContent = s.codigo;
    $("ajz-sala-nota").textContent = modoTexto(s.modo) + " · " + t("Compártelo y deja esta página abierta. Vale 10 minutos.");
  }
  $("ajz-sala-crear").addEventListener("click", function () {
    msgSala.textContent = "";
    if (estado === "buscando") cancelarBusqueda();
    A.ajedrez("sala_crear", { p_modo: modoElegido() }).then(function (r) {
      if (!r || !r.ok) { msgSala.textContent = textoError(r); return; }
      pintarSala(r);
    });
  });
  $("ajz-sala-cancelar").addEventListener("click", function () {
    msgSala.textContent = ""; pintarSala(null); A.ajedrez("sala_cancelar").then(consultar);
  });
  $("ajz-sala-copiar").addEventListener("click", function () {
    var enlace = enlaceSala(sala.codigo);
    function aMano() { msgSala.textContent = t("Copia este enlace:") + " " + enlace; }
    if (!navigator.clipboard) return aMano();
    navigator.clipboard.writeText(enlace).then(function () { msgSala.textContent = t("Enlace copiado."); }, aMano);
  });
  $("ajz-unir").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var c = $("ajz-unir-codigo").value.trim().toUpperCase(), b = $("ajz-unir-btn"); if (!c || b.disabled) return;
    if (estado === "buscando") cancelarBusqueda();
    b.disabled = true; msgSala.textContent = "";
    A.ajedrez("sala_unir", { p_codigo: c }).then(function (r) {
      b.disabled = false;
      if (!r || !r.ok) { msgSala.textContent = textoError(r); return; }
      $("ajz-unir-codigo").value = ""; pintarSala(null); entrar(r.partida.id);
    }, function () { b.disabled = false; });
  });
  // quien abre el enlace solo tiene que tocar «Unirme»
  function leerEnlace() {
    var s = location.hash.match(/^#sala=([A-Za-z0-9]{6})$/);
    if (!s) return;
    $("ajz-unir-codigo").value = s[1].toUpperCase(); msgSala.textContent = t("Te invitaron a una partida. Toca «Unirme».");
    $("ajz-unir-btn").focus();
  }
  window.addEventListener("hashchange", leerEnlace);
  function consultar() { return A.ajedrez("estado").then(aplicarEstado); }

  btn.addEventListener("click", function () {
    if (btn.disabled) return;
    var yo = ++intento, desde = Date.now();
    ocupado = true; lanzando = true; err.textContent = ""; pintarBoton();
    A.ajedrez("buscar", { p_modo: modoElegido() }).then(function (r) {
      if (yo !== intento) { if (r && r.ok && r.estado === "buscando") A.ajedrez("cancelar"); return; } // se canceló mientras tanto
      ocupado = false;
      if (!r || !r.ok) { lanzando = false; err.textContent = textoError(r); return pintarBoton(); }
      if (r.estado !== "partida") { lanzando = false; estado = r.estado; return pintarBoton(); }
      // rival al instante: la tarjeta se ve un momento antes de abrir la partida
      setTimeout(function () {
        if (yo !== intento) return;
        lanzando = false; estado = "partida"; miPartida = r.partida.id; pintarBoton(); entrar(r.partida.id);
      }, Math.max(0, 1500 - (Date.now() - desde)));
    }, function () { if (yo === intento) { ocupado = false; lanzando = false; pintarBoton(); } });
  });
  function cancelarBusqueda() {
    intento++; lanzando = false; ocupado = false; estado = "nada"; err.textContent = ""; pintarBoton();
    A.ajedrez("cancelar").then(function (r) { if (!r || !r.ok) err.textContent = textoError(r); consultar(); });
  }
  cancelar.addEventListener("click", cancelarBusqueda);
  $("ajz-capa-cancelar").addEventListener("click", cancelarBusqueda);
  $("ajz-capa").addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") cancelarBusqueda();
    else if (ev.key === "Tab") { ev.preventDefault(); $("ajz-capa-cancelar").focus(); }
  });
  volver.addEventListener("click", function () { if (miPartida) abrir(miPartida); });

  function cargarAmigos() {
    if (amigosCargados || !miembro) return;
    amigosCargados = true;
    A.chatAmigos().then(function (r) {
      var fs = r && r.ok ? r.amigos : [];
      if (!fs.length) return;
      fs.forEach(function (a) { var o = el("option", null, a.nombre + (a.usuario ? " (@" + a.usuario + ")" : "")); o.value = a.id; $("ajz-amigo").appendChild(o); });
      $("ajz-retar").hidden = false;
    });
  }
  $("ajz-retar-btn").addEventListener("click", function () {
    var msg = $("ajz-retar-msg");
    A.ajedrez("retar", { p_usuario: $("ajz-amigo").value, p_modo: modoElegido() }).then(function (r) {
      msg.textContent = r && r.ok ? t("Reto enviado. Se cancela solo en 10 minutos.") : textoError(r);
      consultar();
    });
  });

  // la revancha es un reto entre cuentas
  function conInvitado(p) { return !!(p.blancas.invitado || p.negras.invitado); }
  function avatar(u) { var a = el("span", "ajz-av"); A.avatarDe(a, u); return a; }
  function jugadorFila(u) { var j = el("span", "ajz-jug"); j.append(avatar(u), el("span", "ajz-nombre", u.nombre)); return j; }
  function cargarVivo() {
    return A.ajedrez("en_vivo").then(function (r) {
      if (!r || !r.ok) return;
      lista.replaceChildren();
      pintarCola(r.en_cola);
      var ps = r.partidas || [];
      vacio.hidden = ps.length > 0;
      ps.forEach(function (p) {
        var li = el("li"), b = boton("ajz-fila", null, function () { abrir(p.id); });
        b.append(el("span", "ajz-vivo-punto"), jugadorFila(p.blancas), el("span", "ajz-vs-sep", "vs"), jugadorFila(p.negras), el("span", "ajz-vs-sep", modoTexto(p.modo)));
        b.setAttribute("aria-label", t("Ver partida") + ": " + p.blancas.nombre + " vs " + p.negras.nombre);
        li.appendChild(b); lista.appendChild(li);
      });
    });
  }
  function cargarTabla() {
    var ol = $("ajz-rank"), modo = vistaTabla;
    var pet = modo === "rank" ? A.ajedrez("ranking") : A.ajedrez("historial");
    pet.then(function (r) {
      if (modo !== vistaTabla) return;
      ol.replaceChildren();
      if (!r || !r.ok) return void ol.appendChild(el("li", "nota", textoError(r)));
      var filas = modo === "rank" ? r.jugadores : r.partidas;
      if (!filas.length) return void ol.appendChild(el("li", "nota", t(modo === "rank" ? "Todavía nadie ha terminado una partida." : "Todavía no has terminado ninguna partida.")));
      filas.forEach(function (x, i) {
        var li = el("li", "ajz-rfila");
        if (modo === "rank") li.append(el("span", "ajz-pos", (i + 1) + "."), jugadorFila(x), el("span", "ajz-dato", x.ganadas + "/" + x.empatadas + "/" + x.perdidas), el("strong", null, x.elo));
        else {
          var res = x.resultado === "gana" ? "Victoria" : x.resultado === "pierde" ? "Derrota" : x.resultado === "tablas" ? "Tablas" : "Sin resultado";
          li.append(el("strong", "ajz-res ajz-res-" + (x.resultado || "nada"), t(res)), el("span", "ajz-jug", "vs " + x.rival.nombre),
            el("span", "ajz-dato", t(MOTIVO[x.motivo] || "") ), el("span", "ajz-dato", x.delta == null ? "" : (x.delta > 0 ? "+" : "") + x.delta));
          if (x.jugadas) {
            var rep = boton("btn secondary ajz-ver", t("Repasar"), function () { abrir(x.id); });
            rep.setAttribute("aria-label", t("Repasar") + " vs " + x.rival.nombre);
            li.appendChild(rep);
          }
        }
        ol.appendChild(li);
      });
    });
  }
  function elegirTabla(v) {
    vistaTabla = v;
    $("ajz-tab-rank").setAttribute("aria-pressed", String(v === "rank"));
    $("ajz-tab-hist").setAttribute("aria-pressed", String(v === "hist"));
    cargarTabla();
  }
  $("ajz-tab-rank").addEventListener("click", function () { elegirTabla("rank"); });
  $("ajz-tab-hist").addEventListener("click", function () { elegirTabla("hist"); });
  $("ajz-tab-hist").hidden = !miembro;

  var vueltas = 0;
  function cicloInicio() {
    clearTimeout(tInicio);
    if (partidaId) return;
    tInicio = setTimeout(function () {
      vueltas++;
      var pasos = [];
      if (!document.hidden || estado === "buscando" || sala) pasos.push(consultar());
      if (!document.hidden && vueltas % 3 === 0 && !partidaId) pasos.push(cargarVivo());
      Promise.all(pasos).then(cicloInicio, cicloInicio);
    }, 3000);
  }

  /* ---------- Partida ---------- */
  var tablero = $("ajz-tablero"), corona = $("ajz-corona"), chat = $("ajz-chat"), jerr = $("ajz-jerror");
  var partidaId = null, P = null, avatares = {}, roles = {}, sel = null, chatUltimo = 0, tJuego = null, tReloj = null, recibido = 0, enviando = false, casillas = [], serie = 0, confirmarAb = null;

  function fenTablero(fen) {
    var b = [];
    fen.split(" ")[0].split("").forEach(function (c) { if (c === "/") return; if (/[1-8]/.test(c)) for (var i = 0; i < +c; i++) b.push("."); else b.push(c); });
    return b;
  }
  function nombreCasilla(i) { return "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)); }
  function casillaDe(n) { return (8 - +n[1]) * 8 + "abcdefgh".indexOf(n[0]); }
  function girado() { return P && P.color === "negras"; }

  // Aplica una jugada a un tablero (al paso, enroque y coronación) y devuelve la pieza capturada, o "."
  function aplicarJugada(b, u) {
    var o = casillaDe(u.slice(0, 2)), d = casillaDe(u.slice(2, 4)), pz = b[o], cap = b[d];
    if (pz.toLowerCase() === "p" && o % 8 !== d % 8 && cap === ".") { var k = o - o % 8 + d % 8; cap = b[k]; b[k] = "."; }
    if (pz.toLowerCase() === "k" && Math.abs(d - o) === 2) { var de = d > o ? o + 3 : o - 4, a = d > o ? o + 1 : o - 1; b[a] = b[de]; b[de] = "."; }
    b[o] = "."; b[d] = u[4] ? (pz === pz.toUpperCase() ? u[4].toUpperCase() : u[4]) : pz;
    return cap;
  }
  var VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  // repaso: null = posición actual; un número = cuántas jugadas se muestran
  var repaso = null, INICIO = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
  function posicion(k) { var b = fenTablero(INICIO); P.jugadas.slice(0, k).forEach(function (u) { aplicarJugada(b, u); }); return b; }
  function visible() { return repaso == null ? fenTablero(P.fen) : posicion(repaso); }
  function irA(k) {
    if (!P) return;
    var n = P.jugadas.length, antes = repaso == null ? n : repaso;
    k = Math.max(0, Math.min(n, k));
    if (k === antes) return;
    soltarArrastre(); ocultarFinal(); quitarMarcas(); sel = null; corona.hidden = true;
    repaso = k === n ? null : k;
    pintarTablero(); pintarCapturas(); pintarRepaso(); pintarCalidad();
    $("ajz-estado").textContent = textoEstado();
    // un paso adelante o atrás se ve como un deslizamiento
    if (k === antes + 1) { sonar("mover"); deslizarJugada(P.jugadas[k - 1]); }
    else if (k === antes - 1) { sonar("mover"); var u = P.jugadas[k]; deslizar(casillaDe(u.slice(2, 4)), casillaDe(u.slice(0, 2))); }
  }
  function pintarRepaso() {
    var n = P ? P.jugadas.length : 0, k = repaso == null ? n : repaso;
    $("ajz-ini").disabled = $("ajz-ant").disabled = k === 0;
    $("ajz-sig").disabled = $("ajz-fin").disabled = k === n;
    var ol = $("ajz-jugadas");
    ol.querySelectorAll("button").forEach(function (b) {
      var aqui = +b.dataset.k === k;
      b.classList.toggle("aqui", aqui);
      if (aqui) { b.setAttribute("aria-current", "true"); if (repaso != null) ol.scrollTop = b.parentNode.offsetTop - ol.offsetTop - ol.clientHeight / 2; }
      else b.removeAttribute("aria-current");
    });
  }
  /* ---------- Calidad de cada jugada, en directo y en el repaso ---------- */
  var analisis = {}, motor = null, motorDe = null, sinMotor = false, avance = 0;
  function clase(id) { return window.AjedrezAnalisis.CLASES.filter(function (c) { return c.id === id; })[0]; }
  function marcaCalidad(id) {
    var m = el("span", "ajz-calidad q-" + id);
    m.title = t(clase(id).nombre); m.appendChild(window.AjedrezAnalisis.icono(id));
    return m;
  }
  function calidadEn(k) { var a = P && analisis[P.id]; return a && k > 0 ? a[k - 1] : null; }
  function seguirAnalisis() {
    if (!window.AjedrezAnalisis || !P || sinMotor) return;
    if (motorDe !== P.id) {
      cancelarAnalisis(); motorDe = P.id;
      var id = P.id;
      motor = window.AjedrezAnalisis.seguir(function (res) {
        if (!P || P.id !== id || (analisis[id] && res.length < analisis[id].length)) return;
        analisis[id] = res; pintarCalidad(); pintarAnalisis();
      }, function () { sinMotor = true; pintarAnalisis(); });
    }
    motor.actualizar(P.jugadas);
  }
  // solo toca lo que cambió: redibujar en cada actualización hacía parpadear las marcas
  function pintarCalidad() {
    var k = repaso == null ? P.jugadas.length : repaso, hechas = (analisis[P.id] || []).length;
    // mientras se analiza la última jugada sigue a la vista la marca anterior (si nadie tocó esa casilla)
    if (repaso == null && hechas && k === hechas + 1 && P.jugadas[k - 1].slice(2, 4) !== P.jugadas[hechas - 1].slice(2, 4)) k = hechas;
    var q = calidadEn(k), rotulo = $("ajz-ultima"), destino = q ? casillas[casillaDe(P.jugadas[k - 1].slice(2, 4))] : null, firma = q + k;
    casillas.forEach(function (c) { var m = c.querySelector(".ajz-calidad"); if (m && (c !== destino || m.dataset.firma !== firma)) m.remove(); });
    rotulo.hidden = !q;
    if (!q) return;
    if (!destino.querySelector(".ajz-calidad")) { var marca = marcaCalidad(q); marca.dataset.firma = firma; destino.appendChild(marca); }
    if (rotulo.dataset.q !== firma) {
      rotulo.dataset.q = firma; rotulo.className = "ajz-ultima q-" + q;
      rotulo.replaceChildren(marcaCalidad(q), el("span", null, t(clase(q).nombre)));
    }
  }
  function pintarAnalisis() {
    var a = (P && analisis[P.id]) || [], caja = $("ajz-resumen"), prog = $("ajz-progreso"), faltan = P ? P.jugadas.length - a.length : 0;
    // el aviso solo sale al ponerse al día con una partida ya avanzada
    prog.hidden = !(sinMotor || faltan > 2);
    if (!prog.hidden) prog.textContent = sinMotor ? t("No se pudo analizar la partida en este navegador.") : t("Analizando jugada") + " " + a.length + " / " + P.jugadas.length;
    $("ajz-jugadas").querySelectorAll("button").forEach(function (b) {
      var q = a[b.dataset.k - 1], m = b.querySelector(".ajz-calidad");
      if (m && !m.classList.contains("q-" + q)) { m.remove(); m = null; }
      if (q && !m) b.appendChild(marcaCalidad(q));
    });
    caja.hidden = !a.length;
    if (!a.length) return;
    var firmaRes = P.id + a.join() + P.blancas.nombre + P.negras.nombre;
    if (caja.dataset.firma === firmaRes) return;
    caja.dataset.firma = firmaRes; caja.replaceChildren();
    ["blancas", "negras"].forEach(function (color, lado) {
      var fila = el("div", "ajz-res-fila"), chips = el("span", "ajz-chips");
      window.AjedrezAnalisis.CLASES.forEach(function (c) {
        var n = a.filter(function (q, i) { return i % 2 === lado && q === c.id; }).length;
        if (!n) return;
        var chip = el("span", "ajz-chip"); chip.title = t(c.nombre); chip.setAttribute("aria-label", n + " " + t(c.nombre));
        chip.append(marcaCalidad(c.id), el("span", null, n)); chips.appendChild(chip);
      });
      fila.append(el("span", "ajz-res-nombre", P[color].nombre), chips); caja.appendChild(fila);
    });
  }
  function cancelarAnalisis() {
    if (motor) motor.cancelar();
    motor = null; motorDe = null; $("ajz-progreso").hidden = true; $("ajz-resumen").hidden = true; $("ajz-ultima").hidden = true; delete $("ajz-ultima").dataset.q;
  }
  function quitarMarcas() {
    casillas.forEach(function (c) {
      c.classList.remove("cae", "gana", "tab");
      var m = c.querySelector(".ajz-marca"); if (m) m.remove();
    });
  }
  $("ajz-ini").addEventListener("click", function () { irA(0); });
  $("ajz-ant").addEventListener("click", function () { irA((repaso == null ? P.jugadas.length : repaso) - 1); });
  $("ajz-sig").addEventListener("click", function () { irA((repaso == null ? P.jugadas.length : repaso) + 1); });
  $("ajz-fin").addEventListener("click", function () { irA(P.jugadas.length); });
  document.addEventListener("keydown", function (ev) {
    if (!P || ev.altKey || ev.ctrlKey || ev.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test((ev.target && ev.target.tagName) || "")) return;
    var k = repaso == null ? P.jugadas.length : repaso;
    var d = ev.key === "ArrowLeft" ? k - 1 : ev.key === "ArrowRight" ? k + 1 : ev.key === "Home" ? 0 : ev.key === "End" ? P.jugadas.length : null;
    if (d == null) return;
    ev.preventDefault(); irA(d);
  });
  function pintarCapturas() {
    var b = fenTablero(INICIO), comidas = { blancas: [], negras: [] };
    P.jugadas.slice(0, repaso == null ? P.jugadas.length : repaso).forEach(function (u) {
      var c = aplicarJugada(b, u);
      if (c !== ".") comidas[c === c.toUpperCase() ? "negras" : "blancas"].push(c);
    });
    var dif = visible().reduce(function (s, c) { return c === "." ? s : s + (c === c.toUpperCase() ? 1 : -1) * VALOR[c.toLowerCase()]; }, 0);
    ["ajz-arriba", "ajz-abajo"].forEach(function (id) {
      var caja = $(id), z = caja.querySelector(".ajz-comidas"), color = caja.dataset.color;
      if (!z) return;
      var lista = comidas[color].slice().sort(function (x, y) { return VALOR[x.toLowerCase()] - VALOR[y.toLowerCase()]; });
      var ventaja = color === "blancas" ? dif : -dif, firma = lista.join("") + ventaja;
      if (z.dataset.firma === firma) return;
      z.dataset.firma = firma; z.replaceChildren();
      lista.forEach(function (c) { z.appendChild(window.AjedrezPiezas.crear(c)); });
      if (ventaja > 0) z.appendChild(el("b", null, "+" + ventaja));
      z.setAttribute("aria-label", t("Piezas capturadas") + ": " + (lista.map(function (c) { return t(NOMBRE[c.toLowerCase()]); }).join(", ") || "0"));
    });
  }

  // La pieza se desliza desde su casilla de salida (en el enroque, también la torre)
  var quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
  function deslizar(o, d) {
    var c = casillas[d], pz = c && c.querySelector(".pz");
    if (!pz || !pz.animate || quieto.matches) return;
    var a = casillas[o].getBoundingClientRect(), z = c.getBoundingClientRect();
    c.classList.add("en-viaje");
    var an = pz.animate([{ transform: "translate(" + (a.left - z.left) + "px," + (a.top - z.top) + "px)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });
    an.onfinish = an.oncancel = function () { c.classList.remove("en-viaje"); };
  }
  function deslizarJugada(u) {
    var o = casillaDe(u.slice(0, 2)), d = casillaDe(u.slice(2, 4));
    deslizar(o, d);
    if (Math.abs(d - o) === 2 && (casillas[d].dataset.pz || "").toLowerCase() === "k") deslizar(d > o ? o + 3 : o - 4, d > o ? o + 1 : o - 1);
  }

  /* ---------- Jugada anticipada: se prepara en el turno del rival y sale sola si sigue siendo legal ---------- */
  var previa = null, tPrevia = null;
  function puedeAnticipar() { return !!P && P.estado === "en_curso" && !!P.color && P.turno !== P.color; }
  function esMia(pz) { return pz !== "." && (pz === pz.toUpperCase()) === (P.color === "blancas"); }
  // Todo destino que la pieza podría alcanzar por su forma de moverse (el tablero cambiará antes de jugarla)
  function alcances(b) {
    var res = [];
    b.forEach(function (pz, i) {
      if (!esMia(pz)) return;
      var tipo = pz.toLowerCase(), f = i % 8, r = Math.floor(i / 8), dir = pz === "P" ? -1 : 1;
      for (var d = 0; d < 64; d++) {
        var df = d % 8 - f, dr = Math.floor(d / 8) - r, x = Math.abs(df), y = Math.abs(dr), ok = false;
        if (d === i) continue;
        if (tipo === "p") ok = (dr === dir && x <= 1) || (df === 0 && dr === 2 * dir && r === (dir < 0 ? 6 : 1));
        else if (tipo === "n") ok = x * y === 2;
        else if (tipo === "b") ok = x === y;
        else if (tipo === "r") ok = !x || !y;
        else if (tipo === "q") ok = x === y || !x || !y;
        else ok = (x <= 1 && y <= 1) || (y === 0 && x === 2 && i === (pz === "K" ? 60 : 4));
        if (ok) res.push(nombreCasilla(i) + nombreCasilla(d));
      }
    });
    return res;
  }
  function movimientos() {
    if (!P || P.estado !== "en_curso" || repaso != null) return [];
    if (!enviando && P.legales.length) return P.legales;
    return puedeAnticipar() ? alcances(fenTablero(P.fen)) : [];
  }
  function quitarPrevia() {
    clearTimeout(tPrevia);
    if (!previa) return;
    previa = null; if (P) { pintarTablero(); $("ajz-estado").textContent = textoEstado(); }
  }
  function lanzarPrevia() {
    var v = previa, yo = serie;
    previa = null;
    var u = P.legales.filter(function (m) { return m.slice(0, 4) === v; })[0]; // la dama va primero al coronar
    pintarTablero(); $("ajz-estado").textContent = textoEstado();
    // un instante para que se vea la jugada del rival
    if (u) tPrevia = setTimeout(function () { if (yo === serie && !enviando && P.legales.indexOf(u) >= 0) jugar(u); }, 250);
  }

  function construirTablero() {
    tablero.replaceChildren(); casillas = [];
    for (var v = 0; v < 64; v++) {
      var i = girado() ? 63 - v : v, f = i % 8, r = Math.floor(i / 8);
      var c = boton("ajz-c " + ((f + r) % 2 ? "osc" : "cla"), null, (function (n) { return function () { if (!arrastrado) tocar(n); }; })(i));
      c.addEventListener("pointerdown", (function (n) { return function (ev) { agarrar(ev, n); }; })(i));
      c.dataset.n = nombreCasilla(i);
      if (v % 8 === 0) c.dataset.fila = 8 - r;
      if (v >= 56) c.dataset.col = "abcdefgh"[f];
      casillas[i] = c; tablero.appendChild(c);
    }
  }
  function pintarTablero() {
    var b = visible(), ult = P.jugadas[(repaso == null ? P.jugadas.length : repaso) - 1], turnoW = P.turno === "blancas";
    // la pieza soltada se ve en su destino mientras el servidor confirma la jugada
    if (pendiente) { b[pendiente.d] = b[pendiente.o]; b[pendiente.o] = "."; }
    var movs = movimientos(), anticipa = puedeAnticipar();
    var destinos = sel == null ? [] : movs.filter(function (m) { return m.slice(0, 2) === nombreCasilla(sel); }).map(function (m) { return m.slice(2, 4); });
    tablero.classList.toggle("jugable", movs.length > 0);
    casillas.forEach(function (c, i) {
      var pz = b[i], n = nombreCasilla(i);
      if (c.dataset.pz !== pz) { c.replaceChildren(); if (pz !== ".") c.appendChild(window.AjedrezPiezas.crear(pz)); c.dataset.pz = pz; }
      c.classList.toggle("ult", !!ult && (ult.slice(0, 2) === n || ult.slice(2, 4) === n));
      c.classList.toggle("sel", sel === i);
      c.classList.toggle("movible", movs.some(function (m) { return m.slice(0, 2) === n; }));
      c.classList.toggle("previa", !!previa && (previa.slice(0, 2) === n || previa.slice(2) === n));
      c.classList.toggle("destino", !anticipa && destinos.indexOf(n) >= 0 && pz === ".");
      c.classList.toggle("presa", !anticipa && destinos.indexOf(n) >= 0 && pz !== ".");
      c.classList.toggle("jaque", repaso == null && P.jaque && pz === (turnoW ? "K" : "k"));
      c.setAttribute("aria-label", n + (pz === "." ? "" : ", " + t(NOMBRE[pz.toLowerCase()]) + " " + t(pz === pz.toUpperCase() ? "blanco" : "negro")) + (destinos.indexOf(n) >= 0 ? ", " + t("destino posible") : ""));
    });
  }
  /* ---------- Agarrar y soltar (ratón y dedo); tocar dos casillas sigue funcionando ---------- */
  var arrastre = null, arrastrado = false, pendiente = null;
  function casillaEn(x, y) {
    var n = document.elementFromPoint(x, y), c = n && n.closest ? n.closest(".ajz-c") : null;
    return c && tablero.contains(c) ? casillas.indexOf(c) : -1;
  }
  function agarrar(ev, i) {
    if (ev.button > 0 || arrastre || !P || !corona.hidden) return;
    var n = nombreCasilla(i);
    if (!movimientos().some(function (m) { return m.slice(0, 2) === n; })) return;
    arrastre = { i: i, id: ev.pointerId, x: ev.clientX, y: ev.clientY, copia: null };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltarArrastre);
  }
  function mover(ev) {
    var a = arrastre;
    if (!a || ev.pointerId !== a.id) return;
    if (!a.copia) {
      if (Math.abs(ev.clientX - a.x) + Math.abs(ev.clientY - a.y) < 6) return;
      var pz = casillas[a.i].querySelector(".pz");
      if (!pz) return soltarArrastre();
      var lado = casillas[a.i].getBoundingClientRect().width * 1.12;
      a.copia = el("div", "ajz-mano");
      a.copia.appendChild(pz.cloneNode(true));
      a.copia.style.width = a.copia.style.height = lado + "px";
      document.body.appendChild(a.copia);
      sel = a.i; pintarTablero();
      casillas[a.i].classList.add("levantada");
    }
    ev.preventDefault();
    a.copia.style.transform = "translate(" + (ev.clientX - a.copia.offsetWidth / 2) + "px," + (ev.clientY - a.copia.offsetHeight / 2) + "px)";
    var d = casillaEn(ev.clientX, ev.clientY);
    casillas.forEach(function (c, k) { c.classList.toggle("encima", k === d); });
  }
  function soltarArrastre() {
    var a = arrastre; arrastre = null;
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    window.removeEventListener("pointercancel", soltarArrastre);
    if (a && a.copia) a.copia.remove();
    casillas.forEach(function (c) { c.classList.remove("encima", "levantada"); });
    return a;
  }
  function soltar(ev) {
    if (!arrastre || ev.pointerId !== arrastre.id) return;
    var a = soltarArrastre();
    if (!a.copia) return; // fue un toque: lo resuelve el clic
    // que el clic que llega después de soltar no deshaga la selección
    arrastrado = true; setTimeout(function () { arrastrado = false; }, 0);
    var d = casillaEn(ev.clientX, ev.clientY);
    if (d >= 0 && d !== a.i && P && movimientos().indexOf(nombreCasilla(a.i) + nombreCasilla(d)) >= 0) tocar(d, true);
    else if (d >= 0 && d !== a.i && P && P.legales.some(function (m) { return m.slice(0, 4) === nombreCasilla(a.i) + nombreCasilla(d); })) tocar(d, true);
  }
  document.addEventListener("keydown", function (ev) { if (ev.key !== "Escape") return; soltarArrastre(); sel = null; quitarPrevia(); if (P) pintarTablero(); });
  tablero.addEventListener("contextmenu", function (ev) { ev.preventDefault(); sel = null; quitarPrevia(); if (P) pintarTablero(); });

  function tocar(i, soltando) {
    if (!P) return;
    var movs = movimientos(), anticipa = puedeAnticipar(), n = nombreCasilla(i);
    if (previa) { quitarPrevia(); if (!soltando && sel == null && !esMia(fenTablero(P.fen)[i])) return; }
    if (!movs.length) return;
    // al tocar otra pieza propia se cambia la selección (soltando encima sí se anticipa la recaptura)
    if (sel != null && !(anticipa && !soltando && esMia(fenTablero(P.fen)[i]))) {
      var ms = movs.filter(function (m) { return m.slice(0, 2) === nombreCasilla(sel) && m.slice(2, 4) === n; });
      if (ms.length) {
        if (anticipa) { previa = ms[0].slice(0, 4); sel = null; pintarTablero(); $("ajz-estado").textContent = textoEstado(); return; }
        if (ms.length > 1) return pedirCorona(ms[0].slice(0, 4));
        return jugar(ms[0], !soltando);
      }
    }
    sel = sel !== i && movs.some(function (m) { return m.slice(0, 2) === n; }) ? i : null;
    pintarTablero();
  }
  function pedirCorona(base) {
    corona.replaceChildren(); corona.hidden = false;
    ["q", "r", "b", "n"].forEach(function (l) {
      var b = boton("ajz-corona-op", null, function () { corona.hidden = true; jugar(base + l); });
      b.appendChild(window.AjedrezPiezas.crear(P.color === "blancas" ? l.toUpperCase() : l)); b.setAttribute("aria-label", t(NOMBRE[l]));
      corona.appendChild(b);
    });
    corona.appendChild(boton("btn secondary", t("Cancelar"), function () { corona.hidden = true; }));
  }
  function jugar(uci, animar) {
    enviando = true; sel = null; jerr.textContent = "";
    var id = partidaId;
    if (repaso != null) { repaso = null; pintarTablero(); pintarCapturas(); pintarRepaso(); }
    pendiente = { o: casillaDe(uci.slice(0, 2)), d: casillaDe(uci.slice(2, 4)) };
    pintarTablero();
    if (animar !== false) deslizarJugada(uci);
    api("mover", { p_id: id, p_uci: uci }).then(function (r) {
      enviando = false; pendiente = null;
      if (id !== partidaId) return;
      if (!r || !r.ok) { jerr.textContent = textoError(r); pintarTablero(); return; }
      recibir(r.partida);
    }, function () { enviando = false; pendiente = null; if (P) pintarTablero(); });
  }

  function reloj(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function pintarRelojes() {
    if (!P || !P.reloj) return;
    var pasado = P.estado === "en_curso" ? performance.now() - recibido : 0;
    document.querySelectorAll(".ajz-reloj").forEach(function (n) {
      var color = n.dataset.color, ms = P.reloj[color] - (P.turno === color ? pasado : 0);
      // partidas perdidas por tiempo que se guardaron sin poner el reloj en cero
      if (P.motivo === "tiempo" && color === (P.resultado === "1-0" ? "negras" : "blancas")) ms = 0;
      n.textContent = reloj(ms);
      n.classList.toggle("activo", P.estado === "en_curso" && P.turno === color);
      n.classList.toggle("poco", ms < 20000);
    });
  }
  // Solo el rol de mayor prioridad (como junto al nombre en el resto de la página), con su explicación al pasar el cursor
  function insignias(lista) {
    var rs = lista && A.rolesDe ? A.rolesDe({ roles: lista }).filter(function (r) { return !r.insignia; }).slice(0, 1) : [];
    if (!rs.length) return null;
    var fila = el("span", "ajz-roles"); fila.setAttribute("role", "list"); fila.setAttribute("aria-label", "Roles");
    rs.forEach(function (r) {
      var a = el("span", "ajz-rol"); a.tabIndex = 0;
      var tip = t(r.nombre); if (r.insignia && typeof r.dias === "number") tip += " · " + t("cuenta de") + " " + r.dias + " " + t(r.dias === 1 ? "día" : "días");
      a.setAttribute("data-tooltip", tip); a.setAttribute("aria-label", tip); a.setAttribute("role", "listitem");
      var ico = A.iconoDeRol(r); ico.removeAttribute("title"); ico.removeAttribute("role"); ico.removeAttribute("aria-label");
      a.appendChild(ico); fila.appendChild(a);
    });
    return fila;
  }
  function pintarJugador(caja, color) {
    var u = P[color];
    var firma = [u.id, u.elo, P.modo, (roles[u.id] || []).length].join("|");
    if (caja.dataset.firma !== firma) {
      caja.replaceChildren(); caja.dataset.firma = firma; caja.dataset.color = color;
      var d = el("span", "ajz-datos");
      d.append(el("strong", null, u.nombre), el("span", "ajz-dato", t(color === "blancas" ? "Blancas" : "Negras") + (u.elo == null ? "" : " · Elo " + u.elo)), el("span", "ajz-comidas"));
      var ins = insignias(roles[u.id]);
      var corte = el("span", "ajz-corte"), nom = d.querySelector("strong");
      nom.after(corte); if (ins) nom.after(ins);
      caja.append(avatar({ nombre: u.nombre, usuario: u.usuario, avatar: avatares[u.id] }), d);
      if (P.reloj) { var r = el("span", "ajz-reloj"); r.dataset.color = color; caja.appendChild(r); }
    }
    var fuera = desconectado(color), aviso = caja.querySelector(".ajz-fuera");
    if (fuera && !aviso) { aviso = el("span", "ajz-fuera", t("Desconectado")); aviso.setAttribute("role", "status"); caja.querySelector(".ajz-datos").appendChild(aviso); }
    else if (!fuera && aviso) aviso.remove();
  }
  function textoEstado() {
    if (repaso != null) return t("Repaso") + ": " + repaso + " / " + P.jugadas.length;
    if (P.estado === "en_curso") {
      if (!P.color) return t(P.turno === "blancas" ? "Juegan las blancas" : "Juegan las negras") + (P.jaque ? " · " + t("jaque") : "");
      return t(P.turno === P.color ? "Tu turno" : "Turno del rival") + (P.jaque ? " · " + t("jaque") : "") + (desconectado(P.color === "blancas" ? "negras" : "blancas") ? " · " + t("rival desconectado") : "") + (previa ? " · " + t("jugada preparada") : "");
    }
    var res = P.resultado;
    var cab = !res ? t("Partida cerrada") : res === "1/2-1/2" ? t("Tablas") :
      P.color ? t((res === "1-0") === (P.color === "blancas") ? "Ganaste" : "Perdiste") : t(res === "1-0" ? "Ganan las blancas" : "Ganan las negras");
    var d = P.color === "blancas" ? P.delta_blancas : P.color === "negras" ? P.delta_negras : null;
    return cab + " — " + t(MOTIVO[P.motivo] || "") + (d == null ? "" : " · Elo " + (d > 0 ? "+" : "") + d);
  }
  /* ---------- Final de partida: el rey derrotado cae, marcas sobre los reyes y tarjeta de resultado ---------- */
  var tFinal = null;
  function ocultarFinal() { clearTimeout(tFinal); $("ajz-final").hidden = true; }
  function marcarRey(letra, clase, signo, rotulo) {
    var c = casillas[fenTablero(P.fen).indexOf(letra)];
    if (!c) return;
    c.classList.add(clase);
    var m = el("span", "ajz-marca " + clase, signo); m.setAttribute("aria-hidden", "true"); m.title = t(rotulo);
    c.appendChild(m);
  }
  function animarFinal() {
    var res = P.resultado, tablas = res === "1/2-1/2";
    if (tablas) { marcarRey("K", "tab", "½", "Tablas"); marcarRey("k", "tab", "½", "Tablas"); }
    else if (res) {
      var gana = res === "1-0" ? "K" : "k";
      marcarRey(gana, "gana", "★", "Victoria");
      marcarRey(gana === "K" ? "k" : "K", "cae", P.motivo === "mate" ? "#" : "✕", MOTIVO[P.motivo] || "Derrota");
    }
    var titulo = !res ? "Partida cerrada" : tablas ? "Tablas" : P.motivo === "mate" ? "¡Jaque mate!" : P.color ? ((res === "1-0") === (P.color === "blancas") ? "¡Ganaste!" : "Perdiste") : (res === "1-0" ? "Ganan las blancas" : "Ganan las negras");
    var sub = !res ? t(MOTIVO[P.motivo] || "") : tablas ? t(MOTIVO[P.motivo] || "") :
      P.motivo === "mate" ? t(P.color ? ((res === "1-0") === (P.color === "blancas") ? "¡Ganaste!" : "Perdiste") : (res === "1-0" ? "Ganan las blancas" : "Ganan las negras")) : t(MOTIVO[P.motivo] || "");
    var d = P.color === "blancas" ? P.delta_blancas : P.color === "negras" ? P.delta_negras : null;
    var caja = $("ajz-final");
    $("ajz-final-t").textContent = t(titulo);
    $("ajz-final-sub").textContent = sub;
    $("ajz-final-elo").textContent = d == null ? "" : "Elo " + (d > 0 ? "+" : "") + d;
    $("ajz-final-revancha").hidden = !P.color || conInvitado(P);
    caja.className = "ajz-final " + (tablas || !res ? "es-tablas" : P.color && (res === "1-0") !== (P.color === "blancas") ? "es-derrota" : "es-victoria");
    // primero se ve el tablero (rey cayendo) y luego la tarjeta
    clearTimeout(tFinal);
    tFinal = setTimeout(function () { caja.hidden = false; }, 1100);
  }
  $("ajz-final-cerrar").addEventListener("click", ocultarFinal);
  $("ajz-final-revancha").addEventListener("click", function () { ocultarFinal(); $("ajz-revancha").click(); });

  /* ---------- Partida encontrada: tarjeta en el inicio de Ajedrez, pantalla de carga y después el juego ---------- */
  var tEncontrada = null, presentando = null, seguirEncontrada = null;
  function ocultarEncontrada() { clearTimeout(tEncontrada); seguirEncontrada = null; $("ajz-encontrada").hidden = true; }
  function entrar(id) {
    if (partidaId === id || presentando === id) return;
    if (partidaId) cerrar(); // revancha: primero se vuelve al inicio
    presentando = id;
    A.ajedrez("ver", { p_id: id, p_chat: 0, p_av: true }).then(function (r) {
      if (presentando !== id) return;
      var p = r && r.ok ? r.partida : null, visto = false;
      // solo al empezar una partida propia, y una sola vez
      if (p && p.color && p.estado === "en_curso" && p.jugadas.length <= 1) {
        try { visto = !!sessionStorage.getItem("ajz-vista:" + id); sessionStorage.setItem("ajz-vista:" + id, "1"); } catch (e) { /* nada */ }
      } else visto = true;
      if (visto) return abrir(id);
      [["ajz-enc-yo", p.color], ["ajz-enc-rival", p.color === "blancas" ? "negras" : "blancas"]].forEach(function (x) {
        var u = p[x[1]];
        $(x[0]).replaceChildren(avatar({ nombre: u.nombre, usuario: u.usuario, avatar: u.avatar }), el("strong", null, u.nombre),
          el("span", null, t(x[1] === "blancas" ? "Blancas" : "Negras") + (u.elo == null ? "" : " · Elo " + u.elo)));
      });
      $("ajz-encontrada").hidden = false; A.sonar("aviso");
      seguirEncontrada = function () { ocultarEncontrada(); cargarPartida(id); };
      tEncontrada = setTimeout(seguirEncontrada, 2500);
    }, function () { if (presentando === id) abrir(id); });
  }
  // la misma pantalla de carga de la página, hasta que el tablero está listo
  function cargarPartida(id) {
    var capa = el("div", "pantalla-carga"), desde = Date.now();
    capa.setAttribute("role", "status"); capa.setAttribute("aria-label", t("Cargando…"));
    capa.appendChild(el("div", "pantalla-carga-rueda"));
    document.body.appendChild(capa);
    setTimeout(function () {
      abrir(id);
      var mirar = setInterval(function () {
        var pasado = Date.now() - desde;
        if (pasado < 900 || (!P && partidaId === id && pasado < 5000)) return;
        clearInterval(mirar); capa.classList.add("fuera");
        setTimeout(function () { capa.remove(); }, 500);
      }, 100);
    }, 250); // primero la capa cubre el inicio
  }
  $("ajz-encontrada").addEventListener("click", function () { if (seguirEncontrada) seguirEncontrada(); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && seguirEncontrada) seguirEncontrada(); });

  function recibir(p) {
    var antes = P;
    ["blancas", "negras"].forEach(function (c) { if (p[c].avatar !== undefined) avatares[p[c].id] = p[c].avatar; if (p[c].roles) roles[p[c].id] = p[c].roles; });
    // una respuesta atrasada no puede deshacer una jugada ya pintada
    if (antes && antes.id === p.id && (p.jugadas.length < antes.jugadas.length || (antes.estado === "terminada" && p.estado === "en_curso"))) return;
    P = p; recibido = performance.now();
    if (!antes) construirTablero();
    if (arrastre && (p.estado !== "en_curso" || fenTablero(p.fen)[arrastre.i] !== fenTablero(antes ? antes.fen : p.fen)[arrastre.i])) { soltarArrastre(); sel = null; }
    if (p.estado !== "en_curso") { previa = null; clearTimeout(tPrevia); }
    var nuevas = antes && p.jugadas.length > antes.jugadas.length;
    if (nuevas) {
      corona.hidden = true;
      if (sel != null && !(p.color && (fenTablero(p.fen)[sel] !== ".") && (fenTablero(p.fen)[sel] === fenTablero(antes.fen)[sel]))) sel = null;
      var u = p.jugadas[p.jugadas.length - 1], idx = (8 - +u[3]) * 8 + "abcdefgh".indexOf(u[2]);
      sonar(p.jaque ? "jaque" : fenTablero(antes.fen)[idx] !== "." ? "captura" : "mover");
    }
    var acaba = antes && antes.estado === "en_curso" && p.estado === "terminada";
    if (acaba) { sonar("fin"); corona.hidden = true; sel = null; repaso = null; }
    var abajo = girado() ? "negras" : "blancas";
    pintarJugador($("ajz-abajo"), abajo); pintarJugador($("ajz-arriba"), abajo === "blancas" ? "negras" : "blancas");
    pintarTablero(); pintarRelojes(); pintarCapturas(); pintarCalidad();
    // la jugada propia ya se animó (o se soltó con la mano): solo se desliza la ajena
    var movio = p.turno === "blancas" ? "negras" : "blancas";
    if (nuevas && repaso == null && movio !== p.color) deslizarJugada(p.jugadas[p.jugadas.length - 1]);
    if (acaba) animarFinal();
    if (nuevas && document.hidden && p.color && p.turno === p.color) A.sonar("turno");
    $("ajz-estado").textContent = textoEstado();
    if (previa && p.estado === "en_curso" && p.turno === p.color) lanzarPrevia();
    var juego = p.estado === "en_curso" && !!p.color;
    $("ajz-tablas").hidden = !juego || !!p.compu; $("ajz-abandonar").hidden = !juego;
    $("ajz-tablas").disabled = !!p.oferta;
    $("ajz-tablas").textContent = t(p.oferta && p.oferta === p.color ? "Tablas ofrecidas" : "Ofrecer tablas");
    $("ajz-oferta").hidden = !(juego && p.oferta && p.oferta !== p.color);
    $("ajz-revancha").hidden = !(p.estado === "terminada" && p.color && !conInvitado(p));
    var ol = $("ajz-jugadas");
    if (ol.dataset.n !== String(p.jugadas.length)) {
      ol.dataset.n = p.jugadas.length; ol.replaceChildren();
      for (var i = 0; i < p.jugadas.length; i += 2) {
        var li = el("li");
        [p.jugadas[i], p.jugadas[i + 1]].forEach(function (m, lado) {
          if (!m) return;
          var k = i + lado + 1, b = boton("ajz-jugada", m.slice(0, 2) + "–" + m.slice(2, 4) + (m[4] ? "=" + m[4].toUpperCase() : ""), function () { irA(k); });
          b.dataset.k = k; li.appendChild(b);
        });
        ol.appendChild(li);
      }
      if (repaso == null) ol.scrollTop = ol.scrollHeight;
    }
    pintarRepaso(); seguirAnalisis(); pintarAnalisis();
  }
  function pintarChat(ms, primera) {
    var abajo = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40, ajeno = false;
    ms.forEach(function (m) {
      if (m.id <= chatUltimo) return;
      chatUltimo = m.id;
      var li = el("li", m.tipo === "emoji" ? "emoji" : null);
      li.append(el("b", null, m.nombre + (m.rol === "espectador" ? " (" + t("mirando") + ")" : "") + ": "), el("span", null, m.texto));
      chat.appendChild(li); if (!m.mio) ajeno = true;
    });
    if (abajo || primera) chat.scrollTop = chat.scrollHeight;
    if (ajeno && !primera) sonar("msg");
  }
  function pedir() {
    var id = partidaId, yo = serie, primera = !P;
    var falta = !P || !(P.blancas.id in avatares) || !(P.negras.id in avatares);
    return api("ver", { p_id: id, p_chat: chatUltimo, p_av: falta }).then(function (r) {
      if (yo !== serie) return;
      if (!r || !r.ok) { jerr.textContent = textoError(r); return; }
      recibir(r.partida); pintarChat(r.chat || [], primera);
    });
  }
  function cicloJuego() {
    var yo = serie;
    clearTimeout(tJuego);
    var seguir = function () {
      if (yo !== serie) return;
      // terminada: se sigue mirando, más despacio, por el chat
      tJuego = setTimeout(cicloJuego, !P || P.estado !== "en_curso" ? 4000 : P.color ? 1500 : 2500);
    };
    // oculta, solo se sigue consultando mientras juega el rival (para avisar que te toca)
    if (document.hidden && P && !(P.color && P.estado === "en_curso" && P.turno !== P.color)) return seguir();
    pedir().then(seguir, seguir);
  }
  function abrir(id) {
    if (partidaId === id) return;
    presentando = null; soltarArrastre(); previa = null; clearTimeout(tPrevia); repaso = null; cancelarAnalisis(); serie++; partidaId = id; P = null; sel = null; chatUltimo = 0; enviando = false; pendiente = null;
    clearTimeout(tInicio); clearInterval(tReloj);
    lanzando = false; intento++; ocupado = false; pintarCapa();
    ocultarFinal(); ocultarEncontrada(); document.body.classList.add("en-partida");
    chat.replaceChildren(); tablero.replaceChildren(); $("ajz-jugadas").replaceChildren(); delete $("ajz-jugadas").dataset.n;
    ["ajz-arriba", "ajz-abajo"].forEach(function (i) { $(i).replaceChildren(); delete $(i).dataset.firma; });
    $("ajz-estado").textContent = t("Cargando…"); jerr.textContent = ""; corona.hidden = true;
    ["ajz-tablas", "ajz-abandonar", "ajz-revancha", "ajz-oferta"].forEach(function (i) { $(i).hidden = true; });
    var contra = esCompu(id);
    $("ajz-form").hidden = $("ajz-emojis").hidden = !miembro || contra; chat.hidden = contra;
    document.querySelector(".ajz-panel").classList.toggle("contra-compu", contra);
    $("ajz-inicio").hidden = true; $("ajz-juego").hidden = false;
    try { history.replaceState(null, "", contra ? "#compu" : "#partida=" + id); } catch (e) { /* nada */ }
    tReloj = setInterval(pintarRelojes, 200);
    cicloJuego();
  }
  function cerrar() {
    soltarArrastre(); cancelarAnalisis(); previa = null; clearTimeout(tPrevia); pendiente = null; enviando = false;
    serie++; partidaId = null; P = null;
    clearTimeout(tJuego); clearInterval(tReloj);
    ocultarFinal(); ocultarEncontrada(); document.body.classList.remove("en-partida");
    $("ajz-juego").hidden = true; $("ajz-inicio").hidden = false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* nada */ }
    pintarCompu(); consultar(); cargarVivo(); cargarTabla(); cargarAmigos(); cicloInicio();
  }
  function accion(a) {
    var id = partidaId;
    api("accion", { p_id: id, p_accion: a }).then(function (r) {
      if (id !== partidaId) return;
      if (!r || !r.ok) { jerr.textContent = textoError(r); return; }
      jerr.textContent = ""; recibir(r.partida);
    });
  }
  $("ajz-salir").addEventListener("click", cerrar);
  $("ajz-tablas").addEventListener("click", function () { accion("tablas_ofrecer"); });
  $("ajz-t-si").addEventListener("click", function () { accion("tablas_aceptar"); });
  $("ajz-t-no").addEventListener("click", function () { accion("tablas_rechazar"); });
  $("ajz-abandonar").addEventListener("click", function () {
    var b = $("ajz-abandonar");
    if (confirmarAb) { clearTimeout(confirmarAb); confirmarAb = null; b.textContent = t("Abandonar"); return accion("abandonar"); }
    b.textContent = t("¿Seguro? Toca otra vez");
    confirmarAb = setTimeout(function () { confirmarAb = null; b.textContent = t("Abandonar"); }, 3000);
  });
  $("ajz-revancha").addEventListener("click", function () {
    api("revancha", { p_id: partidaId }).then(function (r) {
      if (!r || !r.ok) { jerr.textContent = textoError(r); return; }
      if (r.partida) { if (r.partida.compu || esCompu(r.partida.id)) abrir(r.partida.id); else entrar(r.partida.id); }
      else { jerr.textContent = ""; $("ajz-estado").textContent = t("Revancha propuesta. Espera a tu rival."); esperarRevancha(partidaId, serie); }
    });
  });
  // Quien pidió la revancha salta a la partida nueva cuando el rival la acepta
  function esperarRevancha(id, yo) {
    setTimeout(function () {
      if (yo !== serie) return;
      A.ajedrez("estado").then(function (r) {
        if (yo !== serie) return;
        if (r && r.ok && r.estado === "partida") return entrar(r.partida.id);
        if (r && r.ok && r.enviados.some(function (x) { return x.revancha; })) esperarRevancha(id, yo);
      });
    }, 2500);
  }
  function enviar(txt, tipo) {
    return A.ajedrez("chat", { p_id: partidaId, p_texto: txt, p_tipo: tipo }).then(function (r) {
      if (!r || !r.ok) { jerr.textContent = textoError(r); return false; }
      jerr.textContent = ""; pedir(); return true;
    });
  }
  ["👏", "😮", "🔥", "😂", "👍", "😢", "🤝", "😎"].forEach(function (e) {
    var b = boton("ajz-emoji", e, function () { enviar(e, "emoji"); }); b.setAttribute("aria-label", t("Reaccionar") + " " + e);
    $("ajz-emojis").appendChild(b);
  });
  $("ajz-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = $("ajz-msg").value.trim(); if (!v) return;
    enviar(v, "texto").then(function (ok) { if (ok) $("ajz-msg").value = ""; });
  });
  pintarBoton();
  var m = location.hash.match(/^#partida=([0-9a-f-]{36})$/i);
  pintarCompu();
  leerEnlace();
  if (m) abrir(m[1]);
  else if (location.hash === "#compu" && guardada()) jugarCompu(guardada());
  else { cargarVivo(); cargarTabla(); cargarAmigos(); consultar(); cicloInicio(); }
  window.addEventListener("pagehide", function () { clearTimeout(tInicio); clearTimeout(tJuego); clearInterval(tReloj); });
})();
