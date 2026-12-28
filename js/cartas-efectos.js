// «Última carta»: cartas que se deslizan, destellos y sonidos (sintetizados). Aquí no se decide nada del juego
(function () {
  "use strict";
  var sistema = window.matchMedia("(prefers-reduced-motion: reduce)");
  function quieto() { return sistema.matches || document.documentElement.getAttribute("data-movimiento") === "reducido" || document.hidden || !Element.prototype.animate; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  /* ---------- Sonidos ---------- */
  var audio = null, ruidoBase = null;
  function preparar() {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    audio = audio || new C(); if (audio.state === "suspended") audio.resume();
    return true;
  }
  ["pointerdown", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, function () { try { preparar(); } catch (e) { /* nada */ } }, { once: true });
  });
  function tono(f, dur, cuando, tipo, vol, hasta) {
    var o = audio.createOscillator(), g = audio.createGain(), ini = audio.currentTime + (cuando || 0);
    o.type = tipo || "triangle"; o.frequency.setValueAtTime(f, ini);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, ini + dur);
    g.gain.setValueAtTime(vol || 0.12, ini); g.gain.exponentialRampToValueAtTime(0.001, ini + dur);
    o.connect(g); g.connect(audio.destination); o.start(ini); o.stop(ini + dur);
  }
  // el roce del papel: ruido filtrado muy corto
  function roce(cuando, f) {
    if (!ruidoBase) {
      ruidoBase = audio.createBuffer(1, audio.sampleRate * 0.2, audio.sampleRate);
      var d = ruidoBase.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = audio.createBufferSource(), filtro = audio.createBiquadFilter(), g = audio.createGain(), ini = audio.currentTime + (cuando || 0);
    s.buffer = ruidoBase; filtro.type = "bandpass"; filtro.frequency.value = f || 2500; filtro.Q.value = 0.8;
    g.gain.setValueAtTime(0.001, ini); g.gain.exponentialRampToValueAtTime(0.22, ini + 0.03); g.gain.exponentialRampToValueAtTime(0.001, ini + 0.16);
    s.connect(filtro); filtro.connect(g); g.connect(audio.destination); s.start(ini); s.stop(ini + 0.18);
  }
  var SONIDOS = {
    carta: function () { roce(0, 2200); tono(190, 0.08, 0.1, "sine", 0.14); },
    robar: function () { roce(0, 3400); },
    repartir: function () { for (var i = 0; i < 7; i++) roce(i * 0.09, 2600 + i * 150); },
    salta: function () { tono(520, 0.1, 0, "square", 0.06); tono(260, 0.16, 0.1, "square", 0.06); },
    reversa: function () { tono(300, 0.18, 0, "sine", 0.14, 900); tono(900, 0.18, 0.18, "sine", 0.14, 300); },
    castigo: function () { tono(220, 0.14, 0, "sawtooth", 0.08); tono(165, 0.14, 0.13, "sawtooth", 0.08); tono(110, 0.28, 0.26, "sawtooth", 0.08); },
    comodin: function () { [523, 659, 784, 1047].forEach(function (f, i) { tono(f, 0.14, i * 0.06, "sine", 0.1); }); },
    ultima: function () { tono(880, 0.12); tono(1175, 0.24, 0.12); },
    atrapado: function () { tono(700, 0.1, 0, "square", 0.08); tono(700, 0.1, 0.12, "square", 0.08); tono(350, 0.3, 0.24, "square", 0.08); },
    gana: function () { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { tono(f, 0.22, i * 0.12, "triangle", 0.13); }); },
    pierde: function () { tono(392, 0.25); tono(330, 0.25, 0.22); tono(262, 0.45, 0.44); },
    turno: function () { tono(660, 0.09, 0, "sine", 0.08); tono(990, 0.12, 0.08, "sine", 0.08); }
  };
  function sonar(cual) {
    try { if (preparar() && audio.state === "running" && SONIDOS[cual]) SONIDOS[cual](); } catch (e) { /* el navegador puede negar el audio */ }
  }

  /* ---------- Movimiento ---------- */
  // Una copia de la carta viaja de un rectángulo a otro; «al» se llama al llegar
  function volar(nodo, desde, hasta, opciones) {
    var o = opciones || {};
    if (quieto() || !desde || !hasta || !hasta.width) { if (o.al) o.al(); return; }
    var c = nodo.cloneNode(true);
    c.classList.add("uc-vuela"); c.classList.remove("uc-puede"); c.removeAttribute("id"); c.setAttribute("aria-hidden", "true"); c.disabled = false;
    c.style.left = hasta.left + "px"; c.style.top = hasta.top + "px"; c.style.width = hasta.width + "px"; c.style.height = hasta.height + "px";
    c.style.visibility = "visible";
    document.body.appendChild(c);
    var dx = desde.left + desde.width / 2 - hasta.left - hasta.width / 2, dy = desde.top + desde.height / 2 - hasta.top - hasta.height / 2;
    var escala = Math.max(0.3, desde.width / hasta.width);
    var a = c.animate([
      { transform: "translate(" + dx + "px," + dy + "px) scale(" + escala + ") rotate(" + (o.giro || 0) + "deg)" },
      { transform: "none" }
    ], { duration: o.ms || 380, delay: o.espera || 0, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" });
    a.onfinish = a.oncancel = function () { c.remove(); if (o.al) o.al(); };
  }
  // Las cartas que ya estaban se acomodan deslizándose
  function acomodar(nodo, desde) {
    if (quieto()) return;
    var z = nodo.getBoundingClientRect(), dx = desde.left - z.left, dy = desde.top - z.top;
    if (Math.abs(dx) + Math.abs(dy) > 2) nodo.animate([{ translate: dx + "px " + dy + "px" }, { translate: "0 0" }], { duration: 260, easing: "ease-out" });
  }
  // Rótulo grande que aparece y se va
  function destello(texto, color) {
    if (quieto()) return;
    var d = el("div", "uc-destello" + (color ? " uc-" + color : ""), texto); d.setAttribute("aria-hidden", "true");
    document.body.appendChild(d);
    d.animate([
      { opacity: 0, transform: "translate(-50%,-50%) scale(.4) rotate(-12deg)" },
      { opacity: 1, transform: "translate(-50%,-50%) scale(1.1) rotate(3deg)", offset: 0.3 },
      { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(0deg)", offset: 0.7 },
      { opacity: 0, transform: "translate(-50%,-50%) scale(1.25)" }
    ], { duration: 950, easing: "ease-out" }).onfinish = function () { d.remove(); };
  }
  function confeti() {
    if (quieto()) return;
    var colores = ["r", "a", "v", "z"];
    for (var i = 0; i < 60; i++) {
      var p = el("i", "uc-confeti uc-" + colores[i % 4]); p.setAttribute("aria-hidden", "true");
      p.style.left = Math.random() * 100 + "vw";
      document.body.appendChild(p);
      p.animate([
        { transform: "translate(0,-20px) rotate(0deg)", opacity: 1 },
        { transform: "translate(" + (Math.random() * 160 - 80) + "px," + (window.innerHeight + 30) + "px) rotate(" + (Math.random() * 900 - 450) + "deg)", opacity: 0.8 }
      ], { duration: 1600 + Math.random() * 1400, delay: Math.random() * 500, easing: "ease-in", fill: "both" }).onfinish = (function (n) { return function () { n.remove(); }; })(p);
    }
  }
  window.UCEfectos = { sonar: sonar, volar: volar, acomodar: acomodar, destello: destello, confeti: confeti, quieto: quieto };
})();
