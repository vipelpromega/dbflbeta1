// Advertencias de mantenimiento: iconos arriba a la derecha (crítico / moderado) con un cuadro pequeño al pasar el cursor.
// Las envía el panel de administración privado (Mantenimiento). Las ve todo el mundo, también los invitados.
(function () {
  "use strict";
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  var NS = "http://www.w3.org/2000/svg";
  var ICONOS = {
    critico: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4v.1"/>',
    moderado: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.2v.1"/>'
  };
  var caja, tip, huella = "", abierta = null;

  function svg(nivel) {
    var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICONOS[nivel]; return s;   // texto fijo del código, nunca datos del servidor
  }
  function ocultarTip() { if (tip) tip.classList.remove("ver"); abierta = null; }
  function mostrarTip(btn, it) {
    if (!tip) { tip = document.createElement("div"); tip.className = "adv-tip"; tip.setAttribute("role", "tooltip"); tip.id = "adv-tip"; document.body.appendChild(tip); }
    tip.textContent = "";
    tip.className = "adv-tip " + it.nivel;   // (quita «ver»; se vuelve a poner abajo)
    var h = document.createElement("strong"); h.textContent = it.titulo;
    var p = document.createElement("span"); p.textContent = it.texto;
    var n = document.createElement("em"); n.textContent = t(it.nivel === "critico" ? "Crítico" : "Moderado");
    tip.append(n, h, p);
    abierta = btn;
    var r = btn.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.top = Math.round(r.bottom + 8) + "px";
    tip.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))) + "px";
    btn.setAttribute("aria-describedby", "adv-tip");
    void tip.offsetWidth;   // para que la entrada se anime también al pasar de un icono a otro
    tip.classList.add("ver");
  }
  function pintar(items) {
    var h = JSON.stringify(items);
    if (h === huella) return;
    huella = h; ocultarTip();
    if (!caja) { caja = document.createElement("div"); caja.className = "advertencias"; caja.setAttribute("role", "group"); caja.setAttribute("aria-label", t("Advertencias")); document.body.appendChild(caja); }
    caja.textContent = "";
    caja.hidden = !items.length;
    items.forEach(function (it) {
      if (it.nivel !== "critico" && it.nivel !== "moderado") return;
      var b = document.createElement("button"); b.type = "button"; b.className = "adv-ico " + it.nivel;
      b.setAttribute("aria-label", t(it.nivel === "critico" ? "Advertencia crítica" : "Advertencia moderada") + ": " + it.titulo);
      b.appendChild(svg(it.nivel));
      b.addEventListener("mouseenter", function () { mostrarTip(b, it); });
      b.addEventListener("mouseleave", function () { if (abierta === b) ocultarTip(); });
      b.addEventListener("focus", function () { mostrarTip(b, it); });
      b.addEventListener("blur", function () { if (abierta === b) ocultarTip(); });
      b.addEventListener("click", function () { if (abierta === b && tip && !tip.hidden && b.dataset.fijo === "1") { b.dataset.fijo = ""; ocultarTip(); } else { mostrarTip(b, it); b.dataset.fijo = "1"; } });   // en el móvil se abre con un toque
      caja.appendChild(b);
    });
  }
  function cargar() {
    if (!window.Auth || !window.Auth.advertenciasActivas) return;
    window.Auth.advertenciasActivas().then(function (r) { if (r && r.ok) pintar(r.items || []); });
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") ocultarTip(); });
  document.addEventListener("click", function (e) { if (abierta && !(e.target.closest && e.target.closest(".adv-ico"))) ocultarTip(); });
  document.addEventListener("DOMContentLoaded", function () {
    cargar();
    setInterval(function () { if (!document.hidden) cargar(); }, 60000);
  });
})();
