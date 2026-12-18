// Tema (oscuro/claro) y color de acento. Se carga en <head> para aplicarse antes de pintar.
(function () {
  var KEY = "tema";
  var KEY_ACENTO = "acento";
  var DEFAULT = "auto";
  var root = document.documentElement;

  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;

  // Modo elegido: "auto" (sigue al sistema), "light" u "dark"
  function read() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "light" || v === "dark" || v === "oled" || v === "auto" ? v : DEFAULT;
    } catch (e) {
      return DEFAULT;
    }
  }

  function efectivo() {
    var m = read();
    if (m === "oled") return "dark";
    return m === "auto" ? (mq && mq.matches ? "light" : "dark") : m;
  }

  function apply() {
    root.setAttribute("data-theme", efectivo());
    root.setAttribute("data-modo", read());
    if (read() === "oled") root.setAttribute("data-oled", ""); else root.removeAttribute("data-oled");
  }

  function set(theme) {
    if (theme !== "light" && theme !== "dark" && theme !== "oled" && theme !== "auto") return;
    try { localStorage.setItem(KEY, theme); } catch (e) { /* sin almacenamiento */ }
    apply();
    aplicarAcento(leerAcento());
    avisar();
  }

  function avisar() { try { window.dispatchEvent(new Event("prefs-cambio")); } catch (e) { /* nada */ } }

  if (mq && mq.addEventListener) mq.addEventListener("change", function () { apply(); aplicarAcento(leerAcento()); });

  /* ---------- Color de acento ---------- */
  var PROPS = ["--accent", "--accent-2", "--accent-3", "--on-accent", "--accent-bg", "--accent-bg-2", "--accent-bg-3",
               "--mica-1", "--mica-2", "--gate-bg"];

  function hex(c) { return /^#[0-9a-f]{6}$/i.test(c || ""); }
  function rgb(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function aHex(r) {
    return "#" + r.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join("");
  }
  function mezcla(c, con, t) { var a = rgb(c), b = rgb(con); return aHex([0, 1, 2].map(function (i) { return a[i] + (b[i] - a[i]) * t; })); }
  function lum(c) {
    var v = rgb(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contraste(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // Ajusta el color para que se lea como texto/línea sobre el fondo del tema (mín. 3:1)
  function legible(c, oscuro) {
    var fondo = oscuro ? (root.hasAttribute("data-oled") ? "#0b0b0b" : "#2b2b2b") : "#ffffff", i = 0;
    while (contraste(c, fondo) < 3 && i++ < 20) c = mezcla(c, oscuro ? "#ffffff" : "#000000", 0.1);
    return c;
  }
  function mejorTexto(cs) {
    var minB = Math.min.apply(null, cs.map(function (c) { return contraste(c, "#000000"); }));
    var minW = Math.min.apply(null, cs.map(function (c) { return contraste(c, "#ffffff"); }));
    return minB >= minW ? "#000000" : "#ffffff";
  }
  function relleno(cs, ang, t, con) {
    var m = cs.map(function (c) { return t ? mezcla(c, con, t) : c; });
    return m.length === 1 ? m[0] : "linear-gradient(" + ang + "deg, " + m[0] + ", " + m[1] + ")";
  }

  function leerAcento() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY_ACENTO) || "null");
      if (a && hex(a.c1) && (a.tipo === "solido" || (a.tipo === "degradado" && hex(a.c2)))) {
        a.ang = [90, 135, 180, 45].indexOf(Number(a.ang)) >= 0 ? Number(a.ang) : 135;
        return a;
      }
    } catch (e) { /* nada */ }
    return null;
  }

  function aplicarAcento(a) {
    var st = root.style;
    if (!a) { PROPS.forEach(function (p) { st.removeProperty(p); }); return; }
    var oscuro = root.getAttribute("data-theme") !== "light";
    var cs = a.tipo === "degradado" ? [a.c1, a.c2] : [a.c1];
    var base = cs[0];
    var hov = oscuro ? ["#000000", 0.1] : ["#ffffff", 0.12];
    var act = oscuro ? ["#000000", 0.2] : ["#ffffff", 0.24];
    var enTexto = legible(base, oscuro);
    st.setProperty("--accent", enTexto);
    st.setProperty("--accent-2", mezcla(enTexto, hov[0], hov[1]));
    st.setProperty("--accent-3", mezcla(enTexto, act[0], act[1]));
    st.setProperty("--accent-bg", relleno(cs, a.ang, 0, "#000000"));
    st.setProperty("--accent-bg-2", relleno(cs, a.ang, hov[1], hov[0]));
    st.setProperty("--accent-bg-3", relleno(cs, a.ang, act[1], act[0]));
    st.setProperty("--on-accent", mejorTexto(cs));
    var c2 = cs[1] || mezcla(base, "#8b5cf6", 0.45);
    var rg = function (c, o) { var r = rgb(c); return "rgba(" + r[0] + "," + r[1] + "," + r[2] + "," + o + ")"; };
    st.setProperty("--mica-1", rg(base, 0.08));
    st.setProperty("--mica-2", rg(c2, 0.07));
    st.setProperty("--gate-bg", "radial-gradient(70% 90% at 15% 15%, " + rg(base, 0.5) + ", transparent 65%), radial-gradient(60% 80% at 90% 85%, " + rg(c2, 0.42) + ", transparent 65%), " + (oscuro ? (root.hasAttribute("data-oled") ? "#000000" : "#14161c") : "#e9edf5"));
  }

  function setAcento(a) {
    try {
      if (a) localStorage.setItem(KEY_ACENTO, JSON.stringify(a)); else localStorage.removeItem(KEY_ACENTO);
    } catch (e) { /* sin almacenamiento */ }
    aplicarAcento(leerAcento());
    avisar();
  }

  /* ---------- Difuminado (blur) de las tarjetas: activado por defecto ---------- */
  var KEY_BLUR = "blur";
  function leerBlur() { try { return localStorage.getItem(KEY_BLUR) !== "0"; } catch (e) { return true; } }
  function aplicarBlur() { if (leerBlur()) root.removeAttribute("data-blur"); else root.setAttribute("data-blur", "off"); }
  function setBlur(on) {
    try { localStorage.setItem(KEY_BLUR, on ? "1" : "0"); } catch (e) { /* sin almacenamiento */ }
    aplicarBlur();
    avisar();
  }

  /* ---------- Accesibilidad: tamaño de letra, contraste alto y menos movimiento (solo en este dispositivo) ---------- */
  var LETRAS = { normal: 1, grande: 1.12, mayor: 1.25 };
  function leer(k, validos, def) { try { var v = localStorage.getItem(k); return validos.indexOf(v) >= 0 ? v : def; } catch (e) { return def; } }
  function guardar(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  function leerLetra() { return leer("letra", ["normal", "grande", "mayor"], "normal"); }
  function leerContraste() { return leer("contraste", ["alto"], null) === "alto"; }
  function leerMovimiento() { return leer("movimiento", ["reducido"], null) === "reducido"; }
  function aplicarAccesibilidad() {
    var l = leerLetra(), c = leerContraste(), m = leerMovimiento();
    if (l !== "normal") root.setAttribute("data-letra", l); else root.removeAttribute("data-letra");
    if (c) root.setAttribute("data-contraste", "alto"); else root.removeAttribute("data-contraste");
    if (m) root.setAttribute("data-movimiento", "reducido"); else root.removeAttribute("data-movimiento");
    root.style.setProperty("--zoom", String(LETRAS[l]));
    if ((l !== "normal" || c || m) && !document.getElementById("css-accesibilidad")) {
      var k = document.createElement("link"); k.rel = "stylesheet"; k.href = "css/accesibilidad.css"; k.id = "css-accesibilidad";
      (document.head || root).appendChild(k);
    }
  }
  function cambioAcc() { aplicarAccesibilidad(); try { window.dispatchEvent(new Event("a11y-cambio")); } catch (e) { /* nada */ } }
  function setLetra(v) { if (!LETRAS[v]) return; guardar("letra", v === "normal" ? null : v); cambioAcc(); }
  function setContraste(on) { guardar("contraste", on ? "alto" : null); cambioAcc(); }
  function setMovimiento(on) { guardar("movimiento", on ? "reducido" : null); cambioAcc(); }

  /* ---------- Diseño: clásico (por defecto) o moderno (experimental). Se guarda en este dispositivo. ---------- */
  // Por defecto: clásico. css/moderno.css va enlazado en cada página; aquí solo se activa o desactiva (sin recargar).
  function leerDiseno() { return leer("diseno", ["clasico", "moderno"], "clasico"); }
  function aplicarDiseno(crear) {
    var d = leerDiseno();
    root.setAttribute("data-diseno", d);
    var l = document.querySelector('link[href$="moderno.css"]');
    // Se quita/añade el <link> (en vez de usar .disabled, que falla si la hoja aún se está cargando)
    if (d === "clasico") { if (l) l.parentNode.removeChild(l); return !!l; }
    if (!l && crear && document.head) {
      l = document.createElement("link"); l.rel = "stylesheet"; l.href = "css/moderno.css"; l.id = "css-moderno";
      document.head.appendChild(l);
    }
    return !!l;
  }
  // Al cambiar de diseño se muestra la pantalla de carga (fondo desenfocado) mientras se aplican los estilos, para que el cambio no sea brusco
  function setDiseno(v) {
    if (v !== "clasico" && v !== "moderno") return;
    if (v === leerDiseno()) return;
    var capa = null;
    if (document.body) {
      capa = document.createElement("div"); capa.className = "pantalla-carga";
      capa.setAttribute("role", "status"); capa.setAttribute("aria-live", "polite"); capa.setAttribute("aria-label", "Cargando");
      var rueda = document.createElement("div"); rueda.className = "pantalla-carga-rueda"; capa.appendChild(rueda);
      document.body.appendChild(capa);
      void capa.offsetWidth; // la capa ya está pintada antes de tocar los estilos
    }
    guardar("diseno", v === "moderno" ? "moderno" : null);
    var fin = function () {
      aplicarDiseno(true);
      try { window.dispatchEvent(new Event("diseno-cambio")); } catch (e) { /* nada */ }
      if (!capa) return;
      var listo = function () {
        capa.classList.add("fuera");
        setTimeout(function () { if (capa.parentNode) capa.parentNode.removeChild(capa); }, 500);
      };
      // tiempo para que el navegador recalcule y pinte el diseño nuevo (y las fuentes) antes de descubrir la página
      var f = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      setTimeout(function () { f.then(function () { requestAnimationFrame(function () { setTimeout(listo, 250); }); }, listo); }, 350);
    };
    if (capa) requestAnimationFrame(function () { requestAnimationFrame(fin); }); else fin();
  }
  // este script va en <head>, antes de las hojas de estilo: se vigila la llegada del <link> para apagarlo antes de pintar si hace falta
  if (!aplicarDiseno() && window.MutationObserver) {
    var vig = new MutationObserver(function () { if (aplicarDiseno()) vig.disconnect(); });
    vig.observe(root, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", function () { aplicarDiseno(); vig.disconnect(); });
  }

  /* ---------- Pantalla de carga (fondo desenfocado) hasta que la página termine de cargar ---------- */
  (function pantallaCarga() {
    if (!document.head && !root) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "css/carga.css"; l.id = "css-carga";
    (document.head || root).appendChild(l);
    var el = null, quitada = false;
    function crear() {
      if (el || quitada || !document.body) return;
      el = document.createElement("div"); el.className = "pantalla-carga";
      el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.setAttribute("aria-label", "Cargando");
      var r = document.createElement("div"); r.className = "pantalla-carga-rueda"; el.appendChild(r);
      document.body.insertBefore(el, document.body.firstChild);
    }
    function quitar() {
      if (quitada) return; quitada = true;
      if (!el) return;
      el.classList.add("fuera");
      setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 500);
    }
    var vig2 = window.MutationObserver ? new MutationObserver(function () { if (document.body) { crear(); vig2.disconnect(); } }) : null;
    if (document.body) crear(); else if (vig2) vig2.observe(root, { childList: true });
    if (document.readyState === "complete") quitar();
    else window.addEventListener("load", function () { setTimeout(quitar, 150); });
    setTimeout(quitar, 5000); // seguridad: nunca se queda pegada
  })();

  apply();
  aplicarAccesibilidad();
  aplicarBlur();
  aplicarAcento(leerAcento());
  window.Theme = { get: read, set: set, getAccent: leerAcento, setAccent: setAcento, getBlur: leerBlur, setBlur: setBlur,
    getLetra: leerLetra, setLetra: setLetra, getContraste: leerContraste, setContraste: setContraste, getMovimiento: leerMovimiento, setMovimiento: setMovimiento, getDiseno: leerDiseno, setDiseno: setDiseno };
})();
