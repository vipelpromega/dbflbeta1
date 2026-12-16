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

    // Visor a pantalla casi completa con flechas (como el de Google Drive): ← → cambian de imagen, Esc cierra
    function visor(imgs, inicio) {
      var idx = inicio || 0, abridor = document.activeElement;
      var fondo = el("div", "visor"); fondo.setAttribute("role", "dialog"); fondo.setAttribute("aria-modal", "true"); fondo.setAttribute("aria-label", t("Imagen adjunta"));
      var im = el("img", "visor-img"); im.alt = "";
      var cont = el("div", "visor-cont");
      function bt(cls, label, d) { var x = el("button", "visor-btn " + cls); x.type = "button"; x.setAttribute("aria-label", t(label)); x.setAttribute("data-tooltip", t(label)); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; return x; }
      var cerrarB = bt("visor-x", "Cerrar", "M6 6l12 12M18 6L6 18");
      var ant = bt("visor-ant", "Anterior", "M15 5l-7 7 7 7"), sig = bt("visor-sig", "Siguiente", "M9 5l7 7-7 7");
      function pintarV() {
        im.src = imgs[idx]; im.alt = t("Imagen adjunta") + " " + (idx + 1);
        cont.textContent = (idx + 1) + " / " + imgs.length;
        ant.hidden = sig.hidden = cont.hidden = imgs.length < 2;
      }
      function ir(d) { if (imgs.length < 2) return; idx = (idx + d + imgs.length) % imgs.length; pintarV(); }
      function cerrar() {
        document.removeEventListener("keydown", tecla, true);
        fondo.classList.add("saliendo");
        setTimeout(function () { fondo.remove(); }, 180);
        if (abridor && abridor.focus && document.body.contains(abridor)) abridor.focus();
      }
      function tecla(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); ir(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); ir(1); }
        else if (e.key === "Tab") { e.preventDefault(); cerrarB.focus(); }
      }
      cerrarB.addEventListener("click", cerrar); ant.addEventListener("click", function () { ir(-1); }); sig.addEventListener("click", function () { ir(1); });
      fondo.addEventListener("click", function (e) { if (e.target === fondo) cerrar(); });
      fondo.append(im, ant, sig, cerrarB, cont);
      document.body.appendChild(fondo); document.addEventListener("keydown", tecla, true);
      pintarV(); cerrarB.focus();
    }
    function pintar(c) {
      var li = el("li", "mod-item" + (c.estado === "nuevo" ? " pend" : ""));
      li.appendChild(el("div", "mod-cabecera", (c.tipo === "error" ? "🐞 " : "💡 ") + c.titulo));
      li.appendChild(el("div", "mod-sub", t(c.tipo === "error" ? "Error" : "Sugerencia") + " · @" + c.usuario + " · " + fecha(c.creado) + " · " + t(c.estado === "nuevo" ? "Nuevo" : c.estado === "visto" ? "Visto" : "Resuelto") + (c.tipo === "sugerencia" ? " · " + (c.publica ? t("Pública") + " · " + c.votos + " " + t(c.votos === 1 ? "voto" : "votos") : t("Privada")) : "")));
      li.appendChild(el("div", "mod-texto", c.texto));
      var acc = el("div", "mod-acc"); li.appendChild(acc);
      function boton(txt, cls, fn) { var b = el("button", "btn " + cls, t(txt)); b.type = "button"; b.addEventListener("click", function () { b.disabled = true; fn(b); }); acc.appendChild(b); return b; }
      if (c.imagenes > 0) {
        boton("Ver imágenes", "secondary", function (b) {
          A.comentarioImagenes(c.id).then(function (r) {
            if (!r || !r.ok) { err.textContent = A.textoError((r && r.error) || "error"); b.disabled = false; return; }
            var imgs = (r.imagenes || []).filter(function (d) { return RE_IMG.test(d); });
            b.disabled = false;
            if (imgs.length) visor(imgs, 0);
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
