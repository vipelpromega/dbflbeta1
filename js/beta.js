// Versión de la página (texto gris abajo a la derecha) y aviso de fase beta al entrar.
// El aviso sale una vez por visita (pestaña); la casilla «No mostrar otra vez» lo desactiva en este dispositivo.
(function () {
  "use strict";
  var VERSION = "beta";
  var CLAVE_OCULTAR = "beta-aviso-oculto", CLAVE_VISITA = "beta-aviso-visto";
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function leer(almacen, k) { try { return window[almacen].getItem(k); } catch (e) { return null; } }
  function guardar(almacen, k, v) { try { window[almacen].setItem(k, v); } catch (e) { /* sin almacenamiento */ } }

  document.addEventListener("DOMContentLoaded", function () {
    var v = el("div", "version-pagina", t("Versión") + ": " + VERSION);
    v.setAttribute("aria-label", t("Versión de la página") + ": " + VERSION);
    document.body.appendChild(v);

    if (!window.Tarjeta || leer("localStorage", CLAVE_OCULTAR) === "1" || leer("sessionStorage", CLAVE_VISITA) === "1") return;
    guardar("sessionStorage", CLAVE_VISITA, "1");

    var cont = el("div", "beta-aviso");
    var ico = el("div", "beta-ico"); ico.setAttribute("aria-hidden", "true");
    ico.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4v.1"/></svg>';   // texto fijo del código
    var tx = el("div", "beta-texto");
    tx.append(el("p", "beta-p", t("Esta página acaba de salir y está en fase beta.")),
              el("p", "beta-p", t("Puede tener errores, cambiar sin aviso o dejar de estar disponible por momentos. Si encuentras algo raro, avísanos con el botón de reportar un error en Principal.")));
    var fila = el("div", "beta-casilla");
    var cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "beta-no-mostrar";
    var lb = el("label", null, t("No mostrar otra vez")); lb.htmlFor = cb.id;
    fila.append(cb, lb);
    var ok = el("button", "btn", t("Entendido")); ok.type = "button";
    var botones = el("div", "clave-botones"); botones.appendChild(ok);
    var cab = el("div", "beta-cab"); cab.append(ico, tx);
    cont.append(cab, fila, botones);
    var tj = window.Tarjeta.abrir(t("Página en fase beta"), cont, ok, function () {
      if (cb.checked) guardar("localStorage", CLAVE_OCULTAR, "1");
    });
    ok.addEventListener("click", function () { if (tj && tj.cerrar) tj.cerrar(); });
  });
})();
