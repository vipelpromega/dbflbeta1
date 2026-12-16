// Principal: «Reportar un error» y «Enviar una sugerencia» (tarjetas flotantes con título, descripción y hasta 3 imágenes)
(function () {
  "use strict";
  var A = window.Auth, $ = function (i) { return document.getElementById(i); };
  var t = function (x) { return window.I18n && window.I18n.t ? window.I18n.t(x) : x; };
  document.addEventListener("DOMContentLoaded", function () {
    var card = $("comentarios-card");
    if (!A || !card || A.estado() !== "usuario") return;   // solo cuentas
    card.hidden = false;
    function abrir(tipo) {
      var error = tipo === "error";
      window.Tarjeta.formulario({
        titulo: error ? "Reportar un error" : "Enviar una sugerencia",
        descripcion: error ? "Cuéntanos qué falló, qué estabas haciendo y qué esperabas que pasara. Una captura ayuda mucho."
                           : "Cuéntanos qué te gustaría que mejoráramos o añadiéramos.",
        campos: [
          { id: "ctitulo", etiqueta: "Título:", tipo: "texto", max: 80, placeholder: error ? "Resumen del error" : "Resumen de tu idea", requerido: true },
          { id: "ctexto", etiqueta: "Descripción:", tipo: "textarea", max: 2000, placeholder: error ? "Describe el error" : "Describe tu sugerencia", requerido: true },
          { id: "cimg", etiqueta: "Imágenes (opcional, máx. 3):", tipo: "imagenes", max: 3 }]
          .concat(error ? [] : [{ id: "canon", etiqueta: "Anónimo", tipo: "casilla", ayuda: "Márcala para que tu sugerencia aparezca en la lista para los demás usuarios (sin tu nombre) y puedan votarla. Si no la marcas, solo la verán los administradores." }]),
        boton: error ? "Enviar reporte" : "Enviar sugerencia",
        enviar: function (v) { return A.enviarComentario(tipo, v.ctitulo, v.ctexto, v.cimg, !error && v.canon); },
        errorTexto: A.textoError,
        alOk: function () { A.toast({ icono: A.iconos.ok, tipo: "aviso", ms: 4000, texto: t(error ? "Reporte enviado. Gracias por avisar." : "Sugerencia enviada. ¡Gracias!") }); }
      });
    }
    $("comentario-error").addEventListener("click", function () { abrir("error"); });
    $("comentario-sugerencia").addEventListener("click", function () { abrir("sugerencia"); });

    // Lista de sugerencias públicas con votos
    function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
    $("comentario-lista").addEventListener("click", function () {
      var cont = el("div", "sug-lista"); cont.appendChild(el("p", "nota", t("Cargando…")));
      window.Tarjeta.abrir(t("Sugerencias de la comunidad"), cont, null);
      A.sugerenciasPublicas().then(function (r) {
        cont.textContent = "";
        if (!r || !r.ok) { cont.appendChild(el("p", "f-error", t("No se pudieron cargar las sugerencias."))); return; }
        if (!r.items.length) { cont.appendChild(el("p", "nota", t("Todavía no hay sugerencias públicas."))); return; }
        var aviso = el("p", "f-error"); aviso.setAttribute("role", "alert");
        r.items.forEach(function (u) {
          var it = el("article", "sug-item");
          var v = el("button", "sug-voto"); v.type = "button"; v.setAttribute("aria-pressed", u.yo ? "true" : "false");
          var n = el("span", "sug-n", String(u.votos));
          v.append(el("span", "sug-flecha", "▲"), n);
          var rot = function () { v.setAttribute("aria-label", t(u.mia ? "Tu sugerencia" : u.yo ? "Quitar mi voto" : "Votar") + " (" + u.votos + ")"); v.title = v.getAttribute("aria-label"); v.classList.toggle("votado", !!u.yo); v.setAttribute("aria-pressed", u.yo ? "true" : "false"); n.textContent = String(u.votos); };
          rot(); if (u.mia) v.disabled = true;
          v.addEventListener("click", function () {
            v.disabled = true; aviso.textContent = "";
            A.votarSugerencia(u.id).then(function (x) {
              v.disabled = false;
              if (!x.ok) { aviso.textContent = A.textoError(x.error); return; }
              u.yo = x.yo; u.votos = x.votos; rot();
            });
          });
          var cuerpo = el("div", "sug-cuerpo");
          cuerpo.append(el("h3", "sug-titulo", u.titulo), el("p", "sug-texto", u.texto));
          var meta = el("p", "sug-meta"); var d = new Date(u.creado);
          meta.append(el("time", "act-fecha", isNaN(d) ? "" : d.toLocaleDateString(window.I18n ? window.I18n.locale() : "es-ES", { dateStyle: "long" })));
          if (u.estado === "resuelto") meta.append(el("span", "sug-etiqueta", t("Resuelto")));
          if (u.mia) meta.append(el("span", "sug-etiqueta", t("Tuya")));
          cuerpo.appendChild(meta);
          it.append(v, cuerpo); cont.appendChild(it);
        });
        cont.appendChild(aviso);
      });
    });
  });
})();
