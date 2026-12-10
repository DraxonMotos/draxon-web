/* ======================================================
   DRAXON MOTOS - encuesta.js
   Encuesta de satisfacción (formato DRX-SGC-FOR-003).
   Las respuestas se guardan en Supabase con la función
   enviar_encuesta (script 12) y se ven en Draxon Gestión.

   Link para un pedido online:  encuesta.html?pedido=DRX-XXXXXX
   Link para el punto físico:   encuesta.html
   ====================================================== */
(() => {
  const el = id => document.getElementById(id);
  const form = el("enc-form");

  const PREGUNTAS = [
    ["general", "1. En general, ¿qué tan satisfecho quedaste con tu compra?", false],
    ["producto", "2. ¿El producto llegó como se veía y describía en la tienda?", false],
    ["entrega", "3. ¿Llegó en el tiempo que te prometimos?", true],
    ["atencion", "4. ¿Cómo te pareció la atención y la asesoría que recibiste?", false],
    ["empaque", "5. ¿Cómo llegó el empaque?", true]
  ];
  const CARAS = ["😠", "🙁", "😐", "🙂", "😍"];
  const respuestas = {};

  // Preguntas de 1 a 5 (las de envío solo aplican a pedidos online)
  el("enc-preguntas").innerHTML = PREGUNTAS.map(([campo, texto, soloOnline]) => `
    <div class="enc-preg${soloOnline ? " enc-online" : ""}" data-preg="${campo}">
      <p>${texto}</p>
      <div class="enc-caras" data-campo="${campo}">
        ${CARAS.map((c, i) => `<button type="button" data-valor="${i + 1}" aria-label="${i + 1}"><span>${c}</span><small>${i + 1}</small></button>`).join("")}
      </div>
    </div>`).join("");

  // Recomendación de 0 a 10
  document.querySelector(".enc-nps").innerHTML =
    Array.from({ length: 11 }, (_, i) => `<button type="button" data-valor="${i}">${i}</button>`).join("");

  form.addEventListener("click", e => {
    const b = e.target.closest("[data-valor]");
    if (!b) return;
    const grupo = b.parentElement;
    respuestas[grupo.dataset.campo] = Number(b.dataset.valor);
    grupo.querySelectorAll("button").forEach(x => x.classList.toggle("elegido", x === b));
    grupo.closest(".enc-preg, .enc-caja").classList.remove("falta");
  });

  // Con número de pedido se muestran las preguntas de envío y empaque
  const pedido = el("enc-pedido");
  function modoOnline() {
    const online = pedido.value.trim().length > 4;
    document.querySelectorAll(".enc-online").forEach(p => (p.hidden = !online));
    return online;
  }
  const desdeLink = new URLSearchParams(location.search).get("pedido");
  if (desdeLink) {
    pedido.value = desdeLink.toUpperCase().slice(0, 12);
    pedido.readOnly = true;
  }
  pedido.addEventListener("input", modoOnline);
  modoOnline();

  function error(texto) {
    el("enc-error").innerHTML = `<div class="draxon-alert draxon-alert-warning">${texto}</div>`;
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    el("enc-error").innerHTML = "";
    const online = modoOnline();

    // ¿Faltan calificaciones?
    const faltan = PREGUNTAS.filter(([c, , soloOnline]) => (online || !soloOnline) && !respuestas[c]).map(([c]) => c);
    faltan.forEach(c => document.querySelector(`[data-preg="${c}"]`).classList.add("falta"));
    if (respuestas.nps === undefined) document.querySelector(".enc-nps").closest(".enc-caja").classList.add("falta");
    if (faltan.length || respuestas.nps === undefined) {
      error("Te faltan algunas calificaciones (marcadas en rojo).");
      document.querySelector(".falta").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!form.acepta_datos.checked) {
      error("Para enviar la encuesta necesitamos tu autorización de tratamiento de datos.");
      return;
    }

    const datos = {
      ...respuestas,
      pedido: online ? pedido.value.trim().toUpperCase() : "",
      nombre: form.nombre.value,
      mejorar: form.mejorar.value,
      encontrar: form.encontrar.value,
      moto: form.moto.value,
      acepta_datos: form.acepta_datos.checked,
      acepta_testimonio: form.acepta_testimonio.checked,
      acepta_novedades: form.acepta_novedades.checked
    };
    if (!online) { delete datos.entrega; delete datos.empaque; }

    const boton = el("enc-enviar");
    boton.disabled = true;
    boton.textContent = "Enviando...";
    try {
      await Inventario.rpc("enviar_encuesta", { p: datos });
      form.hidden = true;
      el("enc-gracias").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      error(err.message);
      boton.disabled = false;
      boton.textContent = "Enviar mi opinión";
    }
  });
})();
