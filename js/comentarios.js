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
          { id: "cimg", etiqueta: "Imágenes (opcional, máx. 3):", tipo: "imagenes", max: 3 }],
        boton: error ? "Enviar reporte" : "Enviar sugerencia",
        enviar: function (v) { return A.enviarComentario(tipo, v.ctitulo, v.ctexto, v.cimg); },
        errorTexto: A.textoError,
        alOk: function () { A.toast({ icono: A.iconos.ok, tipo: "aviso", ms: 4000, texto: t(error ? "Reporte enviado. Gracias por avisar." : "Sugerencia enviada. ¡Gracias!") }); }
      });
    }
    $("comentario-error").addEventListener("click", function () { abrir("error"); });
    $("comentario-sugerencia").addEventListener("click", function () { abrir("sugerencia"); });
  });
})();
