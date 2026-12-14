// Principal: botón «Actualizaciones» (solo icono). Abre una tarjeta flotante con las novedades que publica el panel privado.
(function () {
  "use strict";
  var A = window.Auth, $ = function (i) { return document.getElementById(i); };
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fecha(d) {   // «2026-12-14» (sin hora): se muestra en UTC para que no se corra un día
    var p = String(d).split("-"), x = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return isNaN(x) ? String(d) : x.toLocaleDateString(window.I18n ? window.I18n.locale() : "es-ES", { dateStyle: "long", timeZone: "UTC" });
  }
  document.addEventListener("DOMContentLoaded", function () {
    var btn = $("actualizaciones-btn");
    if (!A || !btn || !A.actualizaciones) return;
    btn.addEventListener("click", function () {
      var cont = el("div", "act-lista"); cont.appendChild(el("p", "nota", t("Cargando…")));
      window.Tarjeta.abrir(t("Actualizaciones"), cont, null);
      A.actualizaciones().then(function (r) {
        cont.textContent = "";
        if (!r || !r.ok) { cont.appendChild(el("p", "f-error", t("No se pudieron cargar las actualizaciones."))); return; }
        if (!r.items.length) { cont.appendChild(el("p", "nota", t("Todavía no hay actualizaciones."))); return; }
        r.items.forEach(function (u) {
          var it = el("article", "act-item");
          it.append(el("h3", "act-titulo", u.titulo), el("time", "act-fecha", fecha(u.fecha)), el("p", "act-texto", u.texto));
          cont.appendChild(it);
        });
      });
    });
  });
})();
