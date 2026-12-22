// Piezas propias, de líneas planas, dibujadas en SVG (viewBox 100×100). Los colores salen del CSS (.pz-w / .pz-b).
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var BASE = ["path", "M23 80h54a5 5 0 0 1 5 5v5H18v-5a5 5 0 0 1 5-5z"];
  var PIEZAS = {
    p: [["circle", 50, 31, 14], ["path", "M36 47h28v6h-6c1 11 6 19 14 27H28c8-8 13-16 14-27h-6z"]],
    r: [["path", "M25 17h11v9h9v-9h10v9h9v-9h11v22l-9 9v18l8 14H26l8-14V48l-9-9z"]],
    b: [["circle", 50, 14, 6], ["path", "M50 21C66 33 70 48 60 61H40C30 48 34 33 50 21z"], ["path", "M40 61h20l9 19H31z"], ["line", 56, 32, 46, 46]],
    n: [["path", "M30 80C30 66 36 57 47 50L35 54C26 57 20 50 24 43C30 36 38 30 41 22L45 10L55 20C72 23 80 42 77 62L74 80Z"], ["circle", 46, 31, 3.2], ["line", 60, 31, 68, 56]],
    q: [["path", "M19 33L33 55L38 23L50 53L62 23L67 55L81 33L71 72H29Z"], ["circle", 18, 28, 6], ["circle", 38, 18, 6], ["circle", 62, 18, 6], ["circle", 82, 28, 6], ["path", "M29 70h42l4 10H25z"]],
    k: [["path", "M46 5h8v8h8v8h-8v12h-8V21h-8v-8h8z"], ["path", "M50 36C66 26 86 39 77 55L68 71H32L23 55C14 39 34 26 50 36z"], ["path", "M31 70h38l5 10H26z"]]
  };
  function nodo(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  window.AjedrezPiezas = {
    // letra del FEN: mayúscula = blancas
    crear: function (letra) {
      var svg = nodo("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", focusable: "false" });
      svg.setAttribute("class", "pz " + (letra === letra.toUpperCase() ? "pz-w" : "pz-b"));
      PIEZAS[letra.toLowerCase()].concat([BASE]).forEach(function (d) {
        var e = d[0] === "path" ? nodo("path", { d: d[1] }) : d[0] === "circle" ? nodo("circle", { cx: d[1], cy: d[2], r: d[3] }) : nodo("line", { x1: d[1], y1: d[2], x2: d[3], y2: d[4] });
        if (d[0] === "line" || (d[0] === "circle" && d[3] < 4)) e.setAttribute("class", "pz-det");
        svg.appendChild(e);
      });
      return svg;
    }
  };
})();
