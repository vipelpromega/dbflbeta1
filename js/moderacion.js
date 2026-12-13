// Panel de moderación: reportes del chat, cuentas suspendidas y registro de acciones (fundadores y @yauyo)
(function () {
  "use strict";
  var A = window.Auth;
  var $ = function (i) { return document.getElementById(i); };
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  var MOTIVOS = { spam: "Spam o publicidad", acoso: "Acoso o insultos", inapropiado: "Contenido inapropiado", otro: "Otro motivo" };
  var QUE = {
    resolver_reporte: "resolvió un reporte sobre",
    borrar_mensaje: "borró un mensaje de",
    borrar_anuncio: "borró un anuncio de"
  };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fecha(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(window.I18n ? window.I18n.locale() : "es-ES", { dateStyle: "medium", timeStyle: "short" }); }

  document.addEventListener("DOMContentLoaded", function () {
    if (!A || A.estado() !== "usuario") return;   // los invitados ven el aviso de acceso de auth.js
    var lista = $("mod-vista"), vacio = $("mod-vacio"), err = $("mod-error"), nota = $("mod-nota"), mas = $("mod-mas");
    var vista = "rep", ultimoReg = null, hayMasReg = false;
    var tabs = { rep: $("mtab-rep"), con: $("mtab-con"), sus: $("mtab-sus"), reg: $("mtab-reg") };

    function mostrar(puede) { $("mod-contenido").hidden = !puede; $("mod-sin-acceso").hidden = puede; }
    function estado(txt) { vacio.hidden = !txt; vacio.textContent = txt || ""; }

    function resumen() {
      return A.modResumen().then(function (r) {
        if (!r.ok) { if (r.error === "no_autorizado") mostrar(false); return false; }
        mostrar(true);
        tabs.rep.textContent = t("Reportes") + (r.reportes > 0 ? " (" + r.reportes + ")" : "");
        tabs.sus.textContent = t("Suspendidos") + (r.suspendidas > 0 ? " (" + r.suspendidas + ")" : "");
        return true;
      });
    }

    function resolver(rp, borrar) {
      err.textContent = "";
      A.chatModResolver(rp.id, borrar).then(function (r) {
        if (!r || !r.ok) { err.textContent = A.textoError((r && r.error) || "error"); return; }
        resumen(); cargar();
      });
    }
    function pintarReportes(items) {
      lista.textContent = ""; mas.hidden = true;
      estado(items.length ? "" : t("No hay reportes."));
      items.forEach(function (rp) {
        var li = el("li", "mod-item" + (rp.estado === "pendiente" ? " pend" : ""));
        li.appendChild(el("div", "mod-cabecera", "@" + rp.reporta.usuario + " → @" + rp.autor.usuario));
        li.appendChild(el("div", "mod-sub", t(MOTIVOS[rp.motivo] || rp.motivo) + " · " + fecha(rp.en) + (rp.estado === "pendiente" ? "" : " · " + t("Resuelto"))));
        li.appendChild(el("div", "mod-texto", rp.texto));
        if (rp.detalle) li.appendChild(el("div", "mod-det", rp.detalle));
        if (rp.estado === "pendiente") {
          var f = el("div", "mod-acc");
          var ok = el("button", "btn secondary", t("Resolver")); ok.type = "button"; ok.addEventListener("click", function () { ok.disabled = true; resolver(rp, false); });
          f.appendChild(ok);
          if (rp.existe) { var bo = el("button", "btn danger", t("Borrar y resolver")); bo.type = "button"; bo.addEventListener("click", function () { bo.disabled = true; resolver(rp, true); }); f.appendChild(bo); }
          li.appendChild(f);
        }
        lista.appendChild(li);
      });
    }
    function pintarSuspendidos(items) {
      lista.textContent = ""; mas.hidden = true;
      estado(items.length ? "" : t("No hay cuentas suspendidas."));
      items.forEach(function (u) {
        var li = el("li", "mod-item");
        li.appendChild(el("div", "mod-cabecera", u.nombre + " (@" + u.usuario + ")"));
        li.appendChild(el("div", "mod-sub", u.desde ? t("Suspendida desde") + " " + fecha(u.desde) : t("Suspendida")));
        lista.appendChild(li);
      });
    }
    function pintarConversaciones(items) {
      lista.textContent = ""; mas.hidden = true;
      estado(items.length ? "" : t("No hay conversaciones."));
      items.forEach(function (c) {
        var li = el("li", "mod-item mod-clic");
        var b = el("button", "mod-conv"); b.type = "button";
        b.appendChild(el("span", "mod-cabecera", "@" + c.a.usuario + " ↔ @" + c.b.usuario));
        b.appendChild(el("span", "mod-sub", fecha(c.en)));
        b.appendChild(el("span", "mod-texto", c.texto || ""));
        b.addEventListener("click", function () { abrirConv(c); });
        li.appendChild(b); lista.appendChild(li);
      });
    }
    function abrirConv(c) {
      err.textContent = "";
      A.chatModMensajes(c.id).then(function (r) {
        if (!r || !r.ok) { err.textContent = A.textoError((r && r.error) || "error"); return; }
        lista.textContent = ""; estado("");
        nota.textContent = "@" + r.a.usuario + " ↔ @" + r.b.usuario + " · " + t("solo lectura");
        var v = el("li", "mod-item"); var bv = el("button", "btn secondary", t("Volver")); bv.type = "button";
        bv.addEventListener("click", function () { cargar(false); }); v.appendChild(bv); lista.appendChild(v);
        (r.mensajes || []).forEach(function (m) {
          var li = el("li", "mod-item");
          li.appendChild(el("div", "mod-cabecera", "@" + (m.de === r.a.id ? r.a.usuario : r.b.usuario)));
          li.appendChild(el("div", "mod-texto", m.texto));
          li.appendChild(el("div", "mod-sub", fecha(m.creado)));
          lista.appendChild(li);
        });
      });
    }
    function pintarRegistro(items, añadir) {
      if (!añadir) lista.textContent = "";
      estado(lista.children.length || items.length ? "" : t("Todavía no hay acciones registradas."));
      items.forEach(function (x) {
        var li = el("li", "mod-item mod-reg");
        li.appendChild(el("span", "mod-hora", fecha(x.cuando)));
        var q = el("span", "mod-que"); var a = el("strong", "", "@" + x.actor);
        q.appendChild(a); q.appendChild(document.createTextNode(" " + t(QUE[x.accion] || x.accion) + " "));
        q.appendChild(el("strong", "", "@" + x.objetivo));
        if (x.detalle) q.appendChild(document.createTextNode(": «" + x.detalle + "»"));
        li.appendChild(q); lista.appendChild(li);
      });
    }

    function cargar(masRegistros) {
      err.textContent = "";
      if (vista === "rep") {
        nota.textContent = t("Mensajes que otras personas han reportado. Los pendientes salen primero.");
        return A.chatModReportes().then(function (r) { if (vista === "rep" && r.ok) pintarReportes(r.reportes || []); else if (!r.ok) err.textContent = A.textoError(r.error); });
      }
      if (vista === "con") {
        nota.textContent = t("Todas las conversaciones, en solo lectura.");
        return A.chatModConversaciones().then(function (r) { if (vista === "con" && r.ok) pintarConversaciones(r.conversaciones || []); else if (!r.ok) err.textContent = A.textoError(r.error); });
      }
      if (vista === "sus") {
        nota.textContent = t("Para reactivar una cuenta usa el panel de administración (pide la contraseña maestra).");
        return A.modSuspendidos().then(function (r) { if (vista === "sus" && r.ok) pintarSuspendidos(r.usuarios || []); else if (!r.ok) err.textContent = A.textoError(r.error); });
      }
      nota.textContent = t("Últimas acciones de moderación: reportes resueltos y mensajes o anuncios borrados por la moderación.");
      return A.modRegistro(masRegistros ? ultimoReg : null).then(function (r) {
        if (vista !== "reg") return;
        if (!r.ok) { err.textContent = A.textoError(r.error); return; }
        var items = r.items || [];
        if (items.length) ultimoReg = items[items.length - 1].id;
        hayMasReg = items.length === 100; mas.hidden = !hayMasReg;
        pintarRegistro(items, !!masRegistros);
      });
    }
    function ir(v) {
      vista = v; ultimoReg = null;
      Object.keys(tabs).forEach(function (k) { tabs[k].setAttribute("aria-selected", String(k === v)); });
      lista.textContent = ""; mas.hidden = true; estado("");
      cargar(false);
    }
    Object.keys(tabs).forEach(function (k) { tabs[k].addEventListener("click", function () { ir(k); }); });
    mas.addEventListener("click", function () { cargar(true); });
    resumen().then(function (ok) { if (ok) cargar(false); });
    setInterval(function () { if (!document.hidden && vista !== "reg") { resumen(); cargar(false); } }, 10000);
  });
})();
