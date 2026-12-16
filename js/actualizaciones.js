// Principal: botón «Novedades» (solo icono). Abre una tarjeta flotante con las novedades que publica el panel privado; un punto avisa si hay alguna sin leer (se recuerda por dispositivo).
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
    var CLAVE = "novedades-visto", ultima = 0;
    function visto() { try { return +localStorage.getItem(CLAVE) || 0; } catch (e) { return 0; } }
    function marcar(on) {
      btn.classList.toggle("con-punto", on);
      var tx = t("Novedades") + (on ? " (" + t("hay nuevas") + ")" : "");
      btn.setAttribute("aria-label", tx); btn.setAttribute("data-tooltip", tx);
    }
    A.actualizaciones().then(function (r) {
      if (!r || !r.ok || !r.items.length) return;
      ultima = Math.max.apply(null, r.items.map(function (u) { return new Date(u.creado || u.fecha).getTime() || 0; }));
      marcar(ultima > visto());
    });
    btn.addEventListener("click", function () {
      var cont = el("div", "act-lista"); cont.appendChild(el("p", "nota", t("Cargando…")));
      window.Tarjeta.abrir(t("Novedades"), cont, null);
      A.actualizaciones().then(function (r) {
        cont.textContent = "";
        if (r && r.ok && r.items.length) {
          ultima = Math.max.apply(null, r.items.map(function (u) { return new Date(u.creado || u.fecha).getTime() || 0; }));
          try { localStorage.setItem(CLAVE, String(ultima)); } catch (e) { /* sin almacenamiento */ }
          marcar(false);
        }
        if (!r || !r.ok) { cont.appendChild(el("p", "f-error", t("No se pudieron cargar las novedades."))); return; }
        if (!r.items.length) { cont.appendChild(el("p", "nota", t("Todavía no hay novedades."))); return; }
        r.items.forEach(function (u) {
          var it = el("article", "act-item");
          it.append(el("h3", "act-titulo", u.titulo), el("time", "act-fecha", fecha(u.creado || u.fecha)), cuerpo(u.texto));
          cont.appendChild(it);
        });
      });
    });
  });
})();
