// Ajedrez: buscar partida (emparejamiento) y lista de partidas en vivo
(function () {
  "use strict";
  var A = window.Auth; if (!A || !A.estado()) return; // sin sesión ni invitado, la pantalla de acceso se encarga
  var t = function (s) { return window.I18n && window.I18n.t ? window.I18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var btn = $("ajz-buscar"), cancelar = $("ajz-cancelar"), texto = $("ajz-texto"), err = $("ajz-error");
  var enc = $("ajz-encontrada"), av = $("ajz-av"), rivalEl = $("ajz-rival");
  var lista = $("ajz-vivo-lista"), vacio = $("ajz-vivo-vacio");
  var estado = "nada", temp = null, vivoTemp = null, ocupado = false;

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function miembro() { return A.estado() === "usuario"; }

  function pintarBoton() {
    var span = btn.querySelector("span");
    btn.classList.toggle("ajz-buscando", estado === "buscando");
    btn.disabled = estado === "buscando" || ocupado || !miembro();
    span.textContent = t(estado === "buscando" ? "Buscando partida…" : "Buscar partida");
    cancelar.hidden = estado === "nada";
    cancelar.textContent = t(estado === "partida" ? "Salir de la partida" : "Cancelar");
    if (!miembro()) texto.textContent = t("Inicia sesión para buscar partida. Las partidas en vivo las puede ver cualquiera.");
    else if (estado === "buscando") texto.textContent = t("Esperando a otro jugador. Mantén esta página abierta.");
    else if (estado === "partida") texto.textContent = t("Ya tienes una partida en curso.");
    else texto.textContent = t("Busca un rival conectado y empieza una partida.");
  }

  function mostrarPartida(p) {
    enc.hidden = !p;
    if (!p) return;
    A.avatarDe(av, p.rival || { nombre: "?" });
    rivalEl.textContent = t("Rival") + ": " + ((p.rival && p.rival.nombre) || "?") + (p.rival && p.rival.usuario ? " (@" + p.rival.usuario + ")" : "") + " · " + t(p.color === "blancas" ? "juegas con blancas" : "juegas con negras");
  }

  function aplicar(r) {
    if (!r || !r.ok) { err.textContent = r && r.error ? A.textoErrorR(r) : ""; return; }
    err.textContent = "";
    estado = r.estado || "nada";
    mostrarPartida(estado === "partida" ? r.partida : null);
    pintarBoton();
    clearInterval(temp); temp = null;
    if (estado === "buscando") temp = setInterval(function () { A.ajedrezEstado().then(function (x) { aplicar(x); if (x && x.ok && x.estado === "partida") cargarVivo(); }); }, 3000);
  }

  btn.addEventListener("click", function () {
    if (btn.disabled) return;
    ocupado = true; pintarBoton();
    A.ajedrezBuscar().then(function (r) { ocupado = false; aplicar(r); cargarVivo(); }, function () { ocupado = false; pintarBoton(); });
  });
  cancelar.addEventListener("click", function () {
    ocupado = true;
    A.ajedrezCancelar().then(function (r) { ocupado = false; if (r && r.ok) { estado = "nada"; mostrarPartida(null); clearInterval(temp); err.textContent = ""; pintarBoton(); cargarVivo(); } else aplicar(r); });
  });

  function jugador(u) {
    var j = el("div", "ajz-jug"), a = el("span", "ajz-av");
    A.avatarDe(a, u);
    j.append(a, el("span", "ajz-nombre", u.nombre));
    return j;
  }
  function cargarVivo() {
    return A.ajedrezEnVivo().then(function (r) {
      if (!r || !r.ok) return;
      lista.replaceChildren();
      var ps = r.partidas || [];
      vacio.hidden = ps.length > 0;
      ps.forEach(function (p) {
        var li = el("li", "ajz-fila");
        li.append(el("span", "ajz-vivo-punto"), jugador(p.blancas), el("span", "ajz-vs-sep", "vs"), jugador(p.negras));
        li.setAttribute("aria-label", p.blancas.nombre + " vs " + p.negras.nombre);
        lista.appendChild(li);
      });
    });
  }

  pintarBoton();
  cargarVivo();
  vivoTemp = setInterval(function () { if (!document.hidden) cargarVivo(); }, 8000);
  if (miembro()) A.ajedrezEstado().then(aplicar);
  window.addEventListener("pagehide", function () { clearInterval(temp); clearInterval(vivoTemp); });
})();
