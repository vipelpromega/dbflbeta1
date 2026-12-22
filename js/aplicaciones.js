// Aplicaciones: las tarjetas con data-destino abren su página (clic o Intro/Espacio)
(function () {
  "use strict";
  document.querySelectorAll(".ev-card[data-destino]").forEach(function (c) {
    function ir() { location.href = c.getAttribute("data-destino"); }
    c.addEventListener("click", ir);
    c.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } });
  });
})();
