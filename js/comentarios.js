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
          .concat(error ? [] : [{ id: "cpriv", etiqueta: "Privado", tipo: "casilla", ayuda: "Si la marcas, solo la verán los administradores. Si no, aparecerá en la lista pública con tu nombre y tu foto, y los demás podrán votarla." }]),
        boton: error ? "Enviar reporte" : "Enviar sugerencia",
        enviar: function (v) { return A.enviarComentario(tipo, v.ctitulo, v.ctexto, v.cimg, error ? true : v.cpriv); },
        errorTexto: A.textoError,
        alOk: function () { A.toast({ icono: A.iconos.ok, tipo: "aviso", ms: 4000, texto: t(error ? "Reporte enviado. Gracias por avisar." : "Sugerencia enviada. ¡Gracias!") }); }
      });
    }
    $("comentario-error").addEventListener("click", function () { abrir("error"); });
    $("comentario-sugerencia").addEventListener("click", function () { abrir("sugerencia"); });

    // Lista de sugerencias públicas con votos (👍 verde / 👎 rojo)
    var PULGAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3zM7 11l4-7a2 2 0 0 1 2 2v3h5.2a2 2 0 0 1 2 2.3l-1 6.5A2 2 0 0 1 17.2 20H7"/></svg>';
    function fechaNum(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }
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
          var av = el("span", null); A.avatarDe(av, u.autor || {});
          var cab = el("div", "sug-autor"); cab.append(av, el("span", "sug-nombre", (u.autor && u.autor.nombre) || ""), el("span", "sug-usuario", "@" + ((u.autor && u.autor.usuario) || "")));
          var votos = el("div", "sug-votos");
          var mk = function (valor, cls, etq, icono) {
            var b = el("button", "sug-voto " + cls); b.type = "button"; b.innerHTML = icono + '<span class="sug-n"></span>';
            b.addEventListener("click", function () {
              votos.querySelectorAll("button").forEach(function (x) { x.disabled = true; }); aviso.textContent = "";
              A.votarSugerencia(u.id, valor).then(function (x) {
                if (!x.ok) { aviso.textContent = A.textoError(x.error); pinta(); return; }
                u.yo = x.yo; u.arriba = x.arriba; u.abajo = x.abajo; pinta();
              });
            });
            b.dataset.etq = etq; return b;
          };
          var bUp = mk(1, "arriba", "Me gusta", PULGAR), bDown = mk(-1, "abajo", "No me gusta", PULGAR);
          bDown.firstChild.classList.add("abajo-ico");
          votos.append(bUp, bDown);
          var pinta = function () {
            [[bUp, 1, u.arriba], [bDown, -1, u.abajo]].forEach(function (x) {
              var b = x[0]; b.querySelector(".sug-n").textContent = String(x[2]);
              b.classList.toggle("votado", u.yo === x[1]); b.setAttribute("aria-pressed", u.yo === x[1] ? "true" : "false");
              b.disabled = !!u.mia;
              var tx = t(u.mia ? "Tu sugerencia" : b.dataset.etq) + " (" + x[2] + ")"; b.setAttribute("aria-label", tx); b.title = tx;
            });
          };
          pinta();
          var cuerpo = el("div", "sug-cuerpo");
          cuerpo.append(cab, el("h3", "sug-titulo", u.titulo), el("p", "sug-texto", u.texto));
          var meta = el("p", "sug-meta"); var d = new Date(u.creado);
          meta.append(el("time", "act-fecha", isNaN(d) ? "" : fechaNum(d)));
          if (u.estado === "resuelto") meta.append(el("span", "sug-etiqueta", t("Resuelto")));
          if (u.mia) meta.append(el("span", "sug-etiqueta", t("Tuya")));
          cuerpo.append(meta, votos);
          it.appendChild(cuerpo); cont.appendChild(it);
        });
        cont.appendChild(aviso);
      });
    });
  });
})();
