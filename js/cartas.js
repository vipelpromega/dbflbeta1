// «Última carta»: inicio, mesa de espera y juego en 2D. El servidor reparte y valida; aquí solo se pinta
(function () {
  "use strict";
  var A = window.Auth; if (!A || !A.estado()) return; // sin sesión ni invitado, la pantalla de acceso se encarga
  var t = function (s) { return window.I18n && window.I18n.t ? window.I18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  var ERR = {
    codigo: "Ese código no existe o ya venció.", empezada: "Esa sala ya empezó.", llena: "Esa sala está llena.",
    vetado: "Te sacaron de esa sala.",
    clave_corta: "La contraseña debe tener de 4 a 30 caracteres.", clave_mal: "Contraseña incorrecta.", clave_espera: "Demasiados intentos. Espera un minuto.",
    nombre: "El nombre de la sala admite hasta 30 caracteres.",
    ilegal: "Esa carta no se puede echar ahora.", no_turno: "No es tu turno.", tarde: "Ya es tarde para eso.",
    no_puedes: "Ahora no se puede.", terminada: "La partida ya terminó.", ya_robaste: "Ya robaste en este turno.",
    limite: "Hay demasiados invitados ahora mismo. Inténtalo en unos minutos.", no_mesa: "Ya no estás en esa sala."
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
    timer = setTimeout(function () {
      if (ocupado) return programar();
      if (M) return void pedir(A.cartas("ver")).then(programar, programar);
      if (document.hidden) return programar();
      cargarSalas().then(programar, programar);
    }, !M ? 3000 : M.estado === "jugando" ? 1200 : 2000);
  }

  function suceso(m) {
    var e = m.evento; if (!e) return "";
    function nom(p) { var j = m.jugadores[p]; return j ? j.nombre : ""; }
    if (e.t === "juega") return nom(e.p) + " " + t("echó") + " " + nombreCarta(e.c) + (e.o != null ? " · " + nom(e.o) + " " + t("pierde el turno") : "");
    if (e.t === "roba") return nom(e.p) + " " + t("robó una carta");
    if (e.t === "pasa") return nom(e.p) + " " + t("pasó");
    if (e.t === "ultima") return nom(e.p) + ": " + t("¡Última carta!");
    if (e.t === "atrapado") return nom(e.p) + " " + t("atrapó a") + " " + nom(e.o) + " (+2)";
    if (e.t === "sale") return (e.c || nom(e.p)) + " " + t("salió: ahora juega la computadora");
    return "";
  }

  var FX = window.UCEfectos;
  function rect(n) { return n ? n.getBoundingClientRect() : null; }
  function dorso() { return el("div", "uc-carta uc-dorso uc-sin-rotulo"); }
  // dónde está ahora cada carta de mi mano (para que salga volando o se acomode desde ahí)
  function posiciones() {
    var res = {};
    Array.prototype.forEach.call($("uc-mano").children, function (n) { (res[n.dataset.c] = res[n.dataset.c] || []).push(n.getBoundingClientRect()); });
    return res;
  }
  function cajaDe(p) { return $("uc-rivs").querySelector('[data-puesto="' + p + '"]'); }
  // un hueco con forma de carta junto a un rival (en el móvil no se ven sus dorsos: se usa su recuadro)
  function huecoDe(caja) {
    if (!caja) return null;
    var z = rect(caja.querySelector(".uc-dorsos"));
    if (!z || !z.height) z = rect(caja);
    return { left: z.left + z.width / 2 - 24, top: z.top + z.height / 2 - 36, width: 48, height: 72 };
  }

  // Todo lo que se mueve y suena al pasar de un estado al siguiente
  function animar(antes, m, previas, nuevas) {
    var e = m.evento, cambio = !antes || antes.n !== m.n;
    var reparto = e && e.t === "empieza" && m.estado === "jugando" && cambio;
    var mazo = rect($("uc-mazo"));
    if (reparto) {
      FX.sonar("repartir");
      Array.prototype.forEach.call($("uc-mano").children, function (n, i) { llegar(n, mazo, i * 90); });
      Array.prototype.forEach.call($("uc-rivs").children, function (caja, i) {
        for (var k = 0; k < 4; k++) FX.volar(dorso(), mazo, huecoDe(caja), { espera: k * 120 + i * 40, ms: 420 });
      });
      return;
    }
    if (!antes || antes.estado === "espera") return;
    if (cambio && e && (e.t === "juega" || e.t === "gana")) {
      var nueva = $("uc-cima").lastChild, mio = e.p === m.yo;
      var origen = mio ? previas[e.c] && previas[e.c][0] : huecoDe(cajaDe(e.p));
      nueva.style.visibility = "hidden";
      var llega = function () {
        nueva.style.visibility = "";
        while ($("uc-cima").children.length > 1) $("uc-cima").firstChild.remove();
      };
      FX.volar(nueva, origen, rect(nueva), { giro: mio ? -12 : 14, al: llega });
      var v = e.c === "W" || e.c === "F" ? e.c : e.c[1];
      FX.sonar(v === "S" ? "salta" : v === "R" ? "reversa" : v === "D" || v === "F" ? "castigo" : v === "W" ? "comodin" : "carta");
      if (v === "S") FX.destello("⊘", m.color);
      else if (v === "R") FX.destello("⇄", m.color);
      else if (v === "D") FX.destello("+2", m.color);
      else if (v === "F") FX.destello("+4", m.color);
      else if (v === "W") FX.destello("★", m.color);
    }
    // quien tiene más cartas que antes las recibe desde el mazo
    var robo = false;
    m.jugadores.forEach(function (j) {
      var a = antes.jugadores[j.puesto], dif = a ? j.cartas - a.cartas : 0;
      if (dif <= 0 || j.puesto === m.yo) return;
      robo = true;
      for (var k = 0; k < Math.min(dif, 4); k++) FX.volar(dorso(), mazo, huecoDe(cajaDe(j.puesto)), { espera: k * 130, ms: 430 });
    });
    nuevas.forEach(function (n, i) { robo = true; llegar(n, mazo, i * 130); });
    if (cambio && e) {
      if (e.t === "ultima") { FX.sonar("ultima"); FX.destello(t("¡Última carta!"), "a"); }
      else if (e.t === "atrapado") { FX.sonar("atrapado"); FX.destello(t("¡Atrapado!"), "r"); }
    }
    if (robo && !(e && cambio && (e.t === "juega" || e.t === "atrapado"))) FX.sonar("robar");
    if (antes.estado === "jugando" && m.estado === "terminada") {
      if (m.ganador === m.yo) { FX.sonar("gana"); FX.destello(t("¡Ganaste!"), "v"); FX.confeti(); }
      else FX.sonar("pierde");
    } else if (m.estado === "jugando" && m.turno === m.yo && antes.turno !== m.yo && !document.hidden) {
      setTimeout(function () { FX.sonar("turno"); }, 350);
    }
  }
  function llegar(nodo, desde, espera) {
    if (FX.quieto()) return;
    nodo.style.visibility = "hidden";
    FX.volar(nodo, desde, rect(nodo), { espera: espera, ms: 420, giro: -20, al: function () { nodo.style.visibility = ""; } });
  }

  function pintar(m) {
    var antes = M; M = m;
    var previas = antes && m ? posiciones() : {};
    $("uc-inicio").hidden = !!m; $("uc-sala").hidden = !m || m.estado !== "espera"; $("uc-juego").hidden = !m || m.estado === "espera";
    document.body.classList.toggle("uc-jugando", !!m && m.estado !== "espera");
    if (!m) {
      if (habiaMesa) err.textContent = t("Saliste de la sala.");
      habiaMesa = false; limpiarMesa(); cargarSalas(); return;
    }
    habiaMesa = true;
    if (m.estado === "espera") { limpiarMesa(); return pintarSala(m); }
    var miTurno = m.estado === "jugando" && m.turno === m.yo;
    if (miTurno && antes && antes.turno !== m.yo && document.hidden) A.sonar("turno");
    if (antes && antes.estado === "espera" && document.hidden) A.sonar("aviso");

    // rivales alrededor de la mesa, yo abajo; en sentido horario en el orden en que les toca
    var LUGAR = { 2: ["arriba"], 3: ["esq-izq", "esq-der"], 4: ["izq", "arriba", "der"] }[m.jugadores.length] || [];
    var rivs = $("uc-rivs"), firmaRivs = JSON.stringify([m.yo, m.turno, m.estado, m.jugadores]);
    if (rivs.dataset.firma === firmaRivs) rivs.dataset.igual = "1"; else { delete rivs.dataset.igual; rivs.dataset.firma = firmaRivs; rivs.replaceChildren(); }
    if (!rivs.dataset.igual) for (var k = 1; k < m.jugadores.length; k++) {
      var j = m.jugadores[(m.yo + k) % m.jugadores.length];
      var caja = el("div", "uc-riv uc-en-" + LUGAR[k - 1] + (m.estado === "jugando" && m.turno === j.puesto ? " uc-toca" : ""));
      // el nombre solo sale al pasar el puntero (o tocar) la foto
      var quien = el("span", "uc-quien"), foto = el("span", "uc-foto-riv"), av = el("span", "uc-av");
      A.avatarDe(av, { usuario: j.nombre, nombre: j.nombre, avatar: j.avatar });
      var cuantas = j.cartas + " " + t(j.cartas === 1 ? "carta" : "cartas");
      foto.tabIndex = 0; foto.dataset.nombre = j.nombre; foto.setAttribute("role", "img"); foto.setAttribute("aria-label", j.nombre);
      foto.appendChild(av); quien.append(foto, el("span", "uc-cuantas", cuantas));
      // su mano en abanico, mirando hacia el centro de la mesa
      var dorsos = el("span", "uc-dorsos"); dorsos.setAttribute("aria-hidden", "true");
      for (var d = 0, n = Math.min(j.cartas, 8); d < n; d++) {
        var c = el("i"); c.style.setProperty("--a", (d - (n - 1) / 2) * 9 + "deg"); dorsos.appendChild(c);
      }
      caja.dataset.puesto = j.puesto;
      caja.append(quien, dorsos);
      rivs.appendChild(caja);
    }
    var pila = $("uc-cima"), seJugo = antes && antes.n !== m.n && m.evento && (m.evento.t === "juega" || m.evento.t === "gana");
    // al jugar, la carta anterior se queda debajo hasta que llega la nueva
    if (!antes || antes.estado === "espera" || !pila.children.length || (antes.cima !== m.cima && !seJugo)) pila.replaceChildren(carta(m.cima));
    else if (seJugo) { while (pila.children.length > 1) pila.firstChild.remove(); pila.appendChild(carta(m.cima)); }
    var chip = $("uc-color"); chip.className = "uc-color uc-" + m.color; chip.textContent = FIGURA[m.color] + " " + t(COLOR[m.color]);
    $("uc-mazo").disabled = !miTurno || !!m.robo;

    var estado = $("uc-estado");
    if (m.estado === "terminada") estado.textContent = m.ganador === m.yo ? t("¡Ganaste!") : t("Ganó") + " " + m.jugadores[m.ganador].nombre;
    else estado.textContent = miTurno ? t(m.robo ? "Juega la carta que robaste o pasa" : "Tu turno") + " · " + m.quedan + " s" : t("Turno de") + " " + m.jugadores[m.turno].nombre;
    estado.classList.toggle("uc-mio", miTurno);
    $("uc-suceso").textContent = suceso(m);

    var nuevas = [];
    var mano = $("uc-mano"), firma = m.mano.join() + "|" + m.jugables.join() + "|" + miTurno;
    if (mano.dataset.firma !== firma) {
      mano.dataset.firma = firma; mano.replaceChildren();
      var orden = { r: 0, a: 1, v: 2, z: 3, W: 4, F: 5 };
      m.mano.slice().sort(function (x, y) { return orden[x[0]] - orden[y[0]] || (x < y ? -1 : 1); }).forEach(function (c) {
        var b = carta(c, true), puede = m.jugables.indexOf(c) >= 0;
        b.disabled = !puede; if (puede) b.classList.add("uc-puede");
        b.dataset.c = c;
        b.addEventListener("click", function () { echar(c); });
        mano.appendChild(b);
      });
      // las que ya tenía se deslizan a su sitio; las demás llegan del mazo
      var libres = {};
      Object.keys(previas).forEach(function (c) { libres[c] = previas[c].slice(); });
      Array.prototype.forEach.call(mano.children, function (n) {
        var p = libres[n.dataset.c] && libres[n.dataset.c].shift();
        if (p && p.width) FX.acomodar(n, p); else if (antes && antes.estado !== "espera") nuevas.push(n);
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
    animar(antes, m, previas, nuevas);
  }

  function limpiarMesa() {
    ["uc-mano", "uc-rivs", "uc-cima", "uc-gente"].forEach(function (i) { $(i).replaceChildren(); delete $(i).dataset.firma; });
  }

  /* ---------- Lista de salas ---------- */
  var firmaSalas = null, codPass = null, reloj = null, expulsion = {}; // código → hasta cuándo no puedo volver
  var flota = $("uc-flota");
  // tarjeta flotante: pide la contraseña (conClave) o solo avisa
  function abrirFlota(titulo, conClave) {
    clearInterval(reloj);
    $("uc-flota-t").textContent = titulo;
    $("uc-pass-campo").hidden = !conClave; $("uc-pass-si").hidden = !conClave;
    $("uc-pass-no").textContent = t(conClave ? "Cancelar" : "Cerrar");
    $("uc-flota-msg").textContent = "";
    if (!flota.open) flota.showModal();
  }
  function pedirClave(codigo, nombre) {
    abrirFlota(nombre, true); codPass = codigo;
    $("uc-pass-clave").value = ""; $("uc-pass-clave").focus();
  }
  function avisoFlota(titulo, texto) { codPass = null; abrirFlota(titulo, false); $("uc-flota-msg").textContent = texto; }
  // expulsado: cuánto falta para poder volver
  function avisoExpulsion(nombre, seg) {
    var fin = Date.now() + seg * 1000;
    avisoFlota(nombre, "");
    function pintarReloj() {
      var s = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      $("uc-flota-msg").textContent = s ? t("Te expulsaron. Podrás volver en") + " " + Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) : t("Ya puedes volver a entrar.");
      if (!s) clearInterval(reloj);
    }
    pintarReloj(); reloj = setInterval(pintarReloj, 500);
  }
  function limpiarClave() { clearInterval(reloj); codPass = null; $("uc-pass-clave").value = ""; verClave("uc-pass-clave", false); }
  function cerrarClave() { if (flota.open) flota.close(); limpiarClave(); }
  flota.addEventListener("close", function () { if (!flota.open) limpiarClave(); }); // también con Escape
  // el ojo de los campos de contraseña
  var OJO = document.querySelector("[data-ver]").innerHTML,
    OJO_NO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A10.6 10.6 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9"/><path d="M6.6 6.7C3.7 8.4 2 12 2 12s3.5 6 10 6c1.6 0 3-.3 4.3-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function verClave(id, ver) {
    var b = document.querySelector('[data-ver="' + id + '"]');
    $(id).type = ver ? "text" : "password";
    b.setAttribute("aria-pressed", String(ver)); b.setAttribute("aria-label", t(ver ? "Ocultar contraseña" : "Mostrar contraseña"));
    b.innerHTML = ver ? OJO_NO : OJO;
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-ver]"), function (b) {
    b.addEventListener("click", function () { var id = b.dataset.ver; verClave(id, $(id).type === "password"); $(id).focus(); });
  });
  function unirse(codigo, clave, nombre) {
    var titulo = nombre || t("Sala") + " " + codigo;
    return entrar("codigo", { p_codigo: codigo, p_clave: clave || null }).then(function (x) {
      if (!x) return;
      if (x.ok) return cerrarClave();
      var texto = err.textContent;
      if (x.error === "clave") { err.textContent = ""; pedirClave(codigo, titulo); }
      else if (x.error === "clave_mal" || x.error === "clave_espera") { err.textContent = ""; $("uc-flota-msg").textContent = texto; $("uc-pass-clave").select(); }
      else {
        if (x.error === "vetado") { err.textContent = ""; avisoExpulsion(titulo, x.seg || 0); }
        else if (x.error === "llena" || x.error === "empezada") { err.textContent = ""; avisoFlota(titulo, texto); }
        else cerrarClave();
        firmaSalas = null; cargarSalas();
      }
    });
  }
  function cargarSalas() {
    return A.cartas("salas").then(function (r) {
      if (!r || !r.ok || M) return;
      expulsion = {};
      r.salas.forEach(function (s) { if (s.expulsado) expulsion[s.codigo] = Date.now() + s.expulsado * 1000; });
      // los segundos que faltan no cuentan como cambio: si no, se redibujaría cada vez
      var firma = JSON.stringify(r.salas, function (k, v) { return k === "expulsado" ? v > 0 : v; });
      if (firma === firmaSalas) return; // sin cambios no se redibuja (no se pierde el foco)
      firmaSalas = firma;
      var ul = $("uc-salas"); ul.replaceChildren();
      $("uc-vacio").hidden = r.salas.length > 0;
      r.salas.forEach(function (s) { ul.appendChild(tarjetaSala(s)); });
    });
  }
  $("uc-recargar").addEventListener("click", function () {
    var b = this; b.disabled = true; b.classList.add("uc-girando"); firmaSalas = null;
    var listo = function () { setTimeout(function () { b.disabled = false; b.classList.remove("uc-girando"); }, 500); };
    cargarSalas().then(listo, listo);
  });
  // una sala de la lista: nombre, tipo, fotos de quienes están (la de quien la creó, con borde dorado) y cuántos caben
  function tarjetaSala(s) {
    var li = el("li"), b = el("button", "uc-sala-card"); b.type = "button";
    var nombre = s.titulo || t("Sala de") + " " + s.nombre, privada = s.visibilidad === "privada";
    var tipo = t(privada ? "Privado" : "Público"), cuantos = s.jugadores + "/" + s.cupo + " " + t("jugadores");
    var jugando = s.estado === "jugando", llena = s.jugadores >= s.cupo;
    if (jugando) cuantos += " · " + t("En partida"); else if (llena) cuantos += " · " + t("Llena");
    var gente = s.gente || [{ nombre: s.nombre, avatar: s.avatar, dueno: true }]; // por si falta actualizar la base de datos
    var fotos = el("span", "uc-fotos");
    gente.slice(0, 4).forEach(function (j, i) {
      var f = el("span", "uc-foto" + (j.dueno ? " uc-dueno" : "")), av = el("span");
      A.avatarDe(av, { usuario: j.nombre, nombre: j.nombre, avatar: j.avatar });
      f.style.zIndex = String(10 - i); f.title = j.nombre; f.appendChild(av);
      fotos.appendChild(f);
    });
    if (gente.length > 4) fotos.appendChild(el("span", "uc-foto uc-mas", "+" + (gente.length - 4)));
    b.setAttribute("aria-label", t("Unirme") + ": " + nombre + ", " + tipo + ", " + cuantos);
    b.append(el("span", "uc-sala-nombre", nombre), el("span", "uc-sala-tipo " + (privada ? "uc-privada" : "uc-publica"), tipo), fotos, el("span", "uc-cuantas", cuantos));
    b.addEventListener("click", function () {
      err.textContent = "";
      var falta = Math.ceil(((expulsion[s.codigo] || 0) - Date.now()) / 1000);
      if (falta > 0) avisoExpulsion(nombre, falta);
      else if (llena) avisoFlota(nombre, t(ERR.llena));
      else if (privada) pedirClave(s.codigo, nombre);
      else unirse(s.codigo, null, nombre);
    });
    li.appendChild(b);
    return li;
  }

  function pintarSala(m) {
    var host = m.jugadores.filter(function (j) { return !j.bot; })[0];
    $("uc-t4").textContent = m.titulo || t("Sala de") + " " + (host ? host.nombre : "");
    $("uc-sala-cod").textContent = m.codigo;
    var nota = m.visibilidad === "todos" ? "Cualquiera puede entrar desde la lista de salas, o con el código." : "Sala privada: comparte la contraseña con quien quieras que entre.";
    if (!m.anfitrion) nota = "Espera a que empiece.";
    $("uc-sala-nota").textContent = t(nota) + " " + m.jugadores.length + "/" + m.cupo;
    var ul = $("uc-gente"), firma = JSON.stringify([m.yo, m.anfitrion, m.jugadores]);
    if (ul.dataset.firma !== firma) { ul.dataset.firma = firma; ul.replaceChildren(); } else ul.dataset.igual = "1";
    if (!ul.dataset.igual) m.jugadores.forEach(function (j) {
      var li = el("li"), av = el("span", "uc-av"); A.avatarDe(av, { usuario: j.nombre, nombre: j.nombre, avatar: j.avatar });
      li.append(av, el("span", null, j.nombre + (j.puesto === m.yo ? " (" + t("tú") + ")" : "")));
      if (m.anfitrion && j.puesto !== m.yo) {
        var x = el("button", "btn secondary", t("Expulsar")); x.type = "button"; x.setAttribute("aria-label", t("Expulsar") + " " + j.nombre);
        x.addEventListener("click", function () { accion("expulsar", { p_carta: String(j.puesto) }); });
        li.appendChild(x);
      }
      ul.appendChild(li);
    });
    delete ul.dataset.igual;
    $("uc-empezar").hidden = !m.anfitrion; $("uc-empezar").disabled = m.jugadores.length < 2;
    $("uc-bot").hidden = !m.anfitrion || m.jugadores.length >= m.cupo;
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

  function elegido(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  $("uc-crear").addEventListener("click", function () {
    var privada = elegido("uc-tipo") === "privada", clave = $("uc-clave").value;
    if (privada && (clave.length < 4 || clave.length > 30)) { err.textContent = t(ERR.clave_corta); $("uc-clave").focus(); return; }
    entrar("crear", { p_nombre: $("uc-nombre").value.trim(), p_visibilidad: privada ? "privada" : "todos", p_clave: privada ? clave : null, p_cupo: +$("uc-cupo").value })
      .then(function (x) { if (x && x.ok) { $("uc-clave").value = ""; verClave("uc-clave", false); } });
  });
  // al entrar, dos tarjetas: «Crear» y «Buscar»
  function vista(v) {
    $("uc-menu").hidden = !!v; $("uc-v-crear").hidden = v !== "crear"; $("uc-v-buscar").hidden = v !== "buscar";
    err.textContent = ""; cerrarClave();
    if (v === "buscar") { firmaSalas = null; cargarSalas(); }
  }
  $("uc-ir-crear").addEventListener("click", function () { vista("crear"); $("uc-nombre").focus(); });
  $("uc-ir-buscar").addEventListener("click", function () { vista("buscar"); });
  Array.prototype.forEach.call(document.querySelectorAll(".uc-atras"), function (b) {
    b.addEventListener("click", function () { var de = $("uc-v-crear").hidden ? "uc-ir-buscar" : "uc-ir-crear"; vista(null); $(de).focus(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="uc-tipo"]'), function (r) {
    r.addEventListener("change", function () { $("uc-privado").hidden = elegido("uc-tipo") !== "privada"; });
  });
  $("uc-nombre").addEventListener("keydown", function (ev) { if (ev.key === "Enter") $("uc-crear").click(); });
  $("uc-nombre").placeholder = t("Sala de") + " " + ((A.usuario && A.usuario() || {}).nombre || t("Invitado"));
  $("uc-clave").addEventListener("keydown", function (ev) { if (ev.key === "Enter") $("uc-crear").click(); });
  $("uc-pass").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var c = $("uc-pass-clave").value; if (codPass && c) unirse(codPass, c, $("uc-flota-t").textContent);
  });
  $("uc-pass-no").addEventListener("click", cerrarClave);
  $("uc-unir").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var c = $("uc-codigo").value.trim().toUpperCase(); if (c) { cerrarClave(); unirse(c); }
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
  // copia al portapapeles; si el navegador no deja, lo muestra para copiarlo a mano
  function copiar(texto, listo, amano) {
    function aMano() { err.textContent = t(amano) + " " + texto; }
    if (!navigator.clipboard) return aMano();
    navigator.clipboard.writeText(texto).then(function () { err.textContent = t(listo); }, aMano);
  }
  $("uc-copiar").addEventListener("click", function () { copiar(location.origin + location.pathname + "#mesa=" + M.codigo, "Enlace copiado.", "Copia este enlace:"); });
  $("uc-copiar-cod").addEventListener("click", function () { copiar(M.codigo, "Código copiado.", "Copia este código:"); });

  function leerEnlace() {
    var s = location.hash.match(/^#mesa=([A-Za-z0-9]{6})$/);
    if (!s || M) return;
    vista("buscar"); $("uc-codigo").value = s[1].toUpperCase(); err.textContent = t("Te invitaron a una partida. Toca «Unirme».");
  }
  window.addEventListener("hashchange", leerEnlace);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && M && !ocupado) pedir(A.cartas("ver")).then(programar, programar); });
  // si ya estaba en una mesa (recarga), vuelve a ella
  pedir(A.cartas("ver")).then(function () { if (!M) cargarSalas(); leerEnlace(); programar(); });
})();
