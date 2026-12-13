// Barra lateral expandible. Se carga en <head>: el estado guardado se aplica
// antes de pintar la página para evitar parpadeos.
(function () {
  var KEY = "barra";
  var root = document.documentElement;

  try {
    if (localStorage.getItem(KEY) === "1") root.classList.add("sb-open");
  } catch (e) { /* sin almacenamiento */ }

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("sidebar-toggle");
    if (!btn) return;
    var label = btn.querySelector(".label");

    function sync() {
      var open = root.classList.contains("sb-open");
      var text = open ? "Contraer barra" : "Expandir barra";
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", text);
      btn.setAttribute("data-tooltip", text);
      if (label) label.textContent = open ? "Contraer" : "Expandir";
    }

    btn.addEventListener("click", function () {
      var open = root.classList.toggle("sb-open");
      try { localStorage.setItem(KEY, open ? "1" : "0"); } catch (e) { /* sin almacenamiento */ }
      sync();
    });

    // Clic fuera de la barra desplegada: se contrae
    document.addEventListener("click", function (ev) {
      if (!root.classList.contains("sb-open")) return;
      var nav = document.querySelector(".sidebar");
      if (nav && nav.contains(ev.target)) return;
      root.classList.remove("sb-open");
      try { localStorage.setItem(KEY, "0"); } catch (e) { /* sin almacenamiento */ }
      sync();
    });

    sync();

    // Subcategorías desplegables («Eventos» y «Panel de administración»): flecha que solo se ve con la barra extendida.
    // Con delegación, porque el grupo del panel lo añade auth.js más tarde.
    function nombreGrupo(g) { var l = g.querySelector(".side-fila .label"); return l ? l.textContent : ""; }
    function pintarGrupo(g) {
      var f = g.querySelector(".side-flecha"), ab = g.classList.contains("abierto");
      if (!f) return;
      f.setAttribute("aria-expanded", String(ab));
      f.setAttribute("aria-label", (ab ? "Ocultar" : "Mostrar") + " subcategorías de " + nombreGrupo(g));
    }
    document.querySelectorAll(".side-grupo").forEach(pintarGrupo);
    // Al contraer la barra, las listas desplegables se cierran
    new MutationObserver(function () {
      if (root.classList.contains("sb-open")) return;
      document.querySelectorAll(".side-grupo.abierto").forEach(function (g) { g.classList.remove("abierto"); pintarGrupo(g); });
    }).observe(root, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("click", function (ev) {
      var f = ev.target.closest ? ev.target.closest(".side-flecha") : null;
      if (!f) return;
      var g = f.closest(".side-grupo"); if (!g) return;
      g.classList.toggle("abierto"); pintarGrupo(g);
    });
  });
})();
