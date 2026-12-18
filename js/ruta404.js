// GitHub Pages sirve esta página (404.html) para cualquier ruta inexistente. Si la ruta es /@usuario se redirige
// al perfil (perfil.html?@usuario); perfil.js deja luego la dirección limpia (/@usuario) en la barra.
(function () {
  "use strict";
  var base = location.pathname.replace(/[^\/]*$/, "");
  var m = location.pathname.match(/^(.*\/)@([A-Za-z0-9._-]{3,20})\/?$/);
  if (m) { location.replace(m[1] + "perfil.html?@" + m[2].toLowerCase() + location.hash); return; }
  var a = document.getElementById("p404-inicio");
  if (a) a.href = base + "index.html";
})();
