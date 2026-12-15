// Principal: botón «Actualizaciones» (solo icono). Abre una tarjeta flotante con las novedades que publica el panel privado.
(function () {
  "use strict";
  var A = window.Auth, $ = function (i) { return document.getElementById(i); };
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fecha(d) {   // fecha y hora reales de creación, en la zona horaria de quien mira
    var x = new Date(d);
    return isNaN(x) ? "" : x.toLocaleString(window.I18n ? window.I18n.locale() : "es-ES", { dateStyle: "long", timeStyle: "short" });
  }
  // Texto con viñetas: las líneas que empiezan por «- », «* » o «• » forman una lista; el resto son párrafos. Todo con textContent.
  function cuerpo(texto) {
    var box = el("div", "act-texto"), ul = null;
    String(texto).split("\n").forEach(function (l) {
      var m = /^\s*[-*•]\s+(.*)$/.exec(l);
      if (m) { if (!ul) { ul = el("ul", "act-vinetas"); box.appendChild(ul); } ul.appendChild(el("li", null, m[1])); }
      else { ul = null; if (l.trim()) box.appendChild(el("p", "act-parrafo", l)); }
    });
    return box;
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
          it.append(el("h3", "act-titulo", u.titulo), el("time", "act-fecha", fecha(u.creado || u.fecha)), cuerpo(u.texto));
          cont.appendChild(it);
        });
      });
    });
  });
})();
