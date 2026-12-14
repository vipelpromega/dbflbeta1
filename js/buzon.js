// Panel → Buzón: errores reportados y sugerencias (solo cuentas con permiso de panel)
(function () {
  "use strict";
  var A = window.Auth, $ = function (i) { return document.getElementById(i); };
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fecha(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(window.I18n ? window.I18n.locale() : "es-ES", { dateStyle: "medium", timeStyle: "short" }); }
  var RE_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

  document.addEventListener("DOMContentLoaded", function () {
    if (!A || A.estado() !== "usuario" || !$("vista-buzon")) return;
    var lista = $("buzon-lista"), vacio = $("buzon-vacio"), err = $("buzon-error"), mas = $("buzon-mas");
    var tabs = Array.prototype.slice.call(document.querySelectorAll("#vista-buzon .chat-tab"));
    var estado = "nuevo", ultimo = null, cargado = false;

    function ver(src) {
      var im = el("img", "buzon-grande"); im.src = src; im.alt = t("Imagen adjunta");
      window.Tarjeta.abrir(t("Imagen adjunta"), im);
    }
    function pintar(c) {
      var li = el("li", "mod-item" + (c.estado === "nuevo" ? " pend" : ""));
      li.appendChild(el("div", "mod-cabecera", (c.tipo === "error" ? "🐞 " : "💡 ") + c.titulo));
      li.appendChild(el("div", "mod-sub", t(c.tipo === "error" ? "Error" : "Sugerencia") + " · @" + c.usuario + " · " + fecha(c.creado) + " · " + t(c.estado === "nuevo" ? "Nuevo" : c.estado === "visto" ? "Visto" : "Resuelto")));
      li.appendChild(el("div", "mod-texto", c.texto));
      var minis = el("div", "tarjeta-minis"); li.appendChild(minis);
      var acc = el("div", "mod-acc"); li.appendChild(acc);
      function boton(txt, cls, fn) { var b = el("button", "btn " + cls, t(txt)); b.type = "button"; b.addEventListener("click", function () { b.disabled = true; fn(b); }); acc.appendChild(b); return b; }
      if (c.imagenes > 0) {
        boton("Ver imágenes", "secondary", function (b) {
          A.comentarioImagenes(c.id).then(function (r) {
            if (!r || !r.ok) { err.textContent = A.textoError((r && r.error) || "error"); b.disabled = false; return; }
            minis.textContent = "";
            (r.imagenes || []).filter(function (d) { return RE_IMG.test(d); }).forEach(function (d, i) {
              var m = el("button", "tarjeta-mini"); m.type = "button"; m.setAttribute("aria-label", t("Imagen adjunta") + " " + (i + 1));
              var im = el("img"); im.src = d; im.alt = ""; m.appendChild(im); m.addEventListener("click", function () { ver(d); }); minis.appendChild(m);
            });
            b.remove();
          });
        }).textContent = t("Ver imágenes") + " (" + c.imagenes + ")";
      }
      function marcar(e) { return function () { A.marcarComentario(c.id, e).then(function (r) { if (r && r.ok) recargar(); else err.textContent = A.textoError((r && r.error) || "error"); }); }; }
      if (c.estado !== "visto") boton("Marcar como visto", "secondary", marcar("visto"));
      if (c.estado !== "resuelto") boton("Resuelto", "secondary", marcar("resuelto"));
      if (c.estado !== "nuevo") boton("Volver a nuevo", "secondary", marcar("nuevo"));
      boton("Borrar", "danger", function (b) {
        if (!b.dataset.seguro) { b.dataset.seguro = "1"; b.disabled = false; b.textContent = t("Pulsa otra vez para borrar"); return; }
        A.borrarComentario(c.id).then(function (r) { if (r && r.ok) recargar(); else err.textContent = A.textoError((r && r.error) || "error"); });
      });
      lista.appendChild(li);
    }
    function cargar(mas_) {
      err.textContent = "";
      return A.listarComentarios(estado || null, mas_ ? ultimo : null).then(function (r) {
        if (!r || !r.ok) { err.textContent = A.textoError((r && r.error) || "error"); return; }
        if (!mas_) lista.textContent = "";
        var items = r.items || [];
        items.forEach(pintar);
        if (items.length) ultimo = items[items.length - 1].creado;
        mas.hidden = items.length < 30;
        vacio.hidden = lista.children.length > 0;
        tabs[0].textContent = t("Nuevos") + (r.nuevos > 0 ? " (" + r.nuevos + ")" : "");
      });
    }
    function recargar() { ultimo = null; cargar(false); }
    tabs.forEach(function (b) {
      b.addEventListener("click", function () {
        estado = b.getAttribute("data-e");
        tabs.forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
        recargar();
      });
    });
    mas.addEventListener("click", function () { cargar(true); });
    document.addEventListener("buzon-abierto", function () { if (!cargado) { cargado = true; } recargar(); });
    if ((location.hash || "") === "#buzon") { cargado = true; recargar(); }
  });
})();
