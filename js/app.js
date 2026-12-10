/* ======================================================
   DRAXON MOTOS - app.js
   Versión consolidada: una sola definición por función
   y un único DOMContentLoaded al final del archivo.
   ====================================================== */

/* ======================================
   CONFIGURACIÓN
   ====================================== */
// El número y el correo se configuran en js/config.js
const WHATSAPP_DRAXON = String(typeof WHATSAPP_NEGOCIO !== "undefined" ? WHATSAPP_NEGOCIO : "").replace(/\D/g, "");
const CORREO_DRAXON = typeof CORREO_NEGOCIO !== "undefined" ? CORREO_NEGOCIO : "contact.draxonmotos@gmail.com";
const CLAVE_CARRITO = "draxon-carrito";

/* ======================================
   UTILIDADES
   ====================================== */
function formatearPrecio(precio) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0
  }).format(precio);
}

// Evita que texto escrito por el cliente se interprete como HTML
function escaparHTML(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unidades(cantidad) {
  return cantidad === 1 ? "unidad" : "unidades";
}

// true solo si hay un número de WhatsApp del negocio configurado
function hayWhatsApp() {
  return WHATSAPP_DRAXON.length >= 10;
}

function enlaceWhatsApp(texto) {
  return `https://wa.me/${WHATSAPP_DRAXON}?text=${encodeURIComponent(texto)}`;
}

function enlaceCorreo(asunto, texto) {
  return `mailto:${CORREO_DRAXON}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
}

/* ======================================
   CARRITO (localStorage)
   ====================================== */
function obtenerCarrito() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || [];
  } catch {
    return [];
  }
}

function guardarCarrito(carrito) {
  localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito));
  actualizarContadorCarrito();
}

function cantidadEnCarrito(id) {
  const item = obtenerCarrito().find(p => p.id === id);
  return item ? item.cantidad : 0;
}

/* ======================================
   STOCK DISPONIBLE REAL
   (stock total menos lo que ya está en el carrito)
   ====================================== */
function obtenerStockDisponible(producto) {
  return Math.max(producto.stock - cantidadEnCarrito(producto.id), 0);
}

function actualizarContadorCarrito() {
  const total = obtenerCarrito().reduce((suma, item) => suma + item.cantidad, 0);
  document.querySelectorAll(".cart-count").forEach(el => {
    el.textContent = total;
  });
}

/* ======================================
   AVISOS DENTRO DE LA PÁGINA
   (reemplazan los alert() del navegador)
   ====================================== */
function mostrarAviso(contenedor, mensaje, tipo = "warning") {
  if (!contenedor) return;
  contenedor.innerHTML = `<div class="draxon-alert draxon-alert-${tipo}">${mensaje}</div>`;
  clearTimeout(contenedor._temporizador);
  contenedor._temporizador = setTimeout(() => {
    contenedor.innerHTML = "";
  }, 3500);
}

/* ======================================
   AGREGAR AL CARRITO (con control de stock)
   Devuelve true si se agregó.
   ====================================== */
function agregarAlCarrito(id, cantidad, contenedorAviso) {
  const producto = productos.find(p => p.id === id);
  if (!producto || cantidad < 1) return false;

  const disponible = obtenerStockDisponible(producto);

  if (disponible === 0) {
    mostrarAviso(contenedorAviso, `⚠ ${producto.nombre} está agotado.`);
    return false;
  }

  if (cantidad > disponible) {
    mostrarAviso(
      contenedorAviso,
      `⚠ Solo puedes agregar ${disponible} ${unidades(disponible)} más de ${producto.nombre}.`
    );
    return false;
  }

  const carrito = obtenerCarrito();
  const item = carrito.find(p => p.id === id);

  if (item) {
    item.cantidad += cantidad;
  } else {
    carrito.push({
      id: producto.id,
      nombre: producto.nombre,
      precio: producto.precio,
      imagen: producto.imagen,
      cantidad
    });
  }

  guardarCarrito(carrito);
  return true;
}

/* ======================================
   TARJETA DE PRODUCTO (inicio y tienda)
   ====================================== */
function crearTarjetaProducto(producto) {
  const disponible = obtenerStockDisponible(producto);

  let etiquetaStock;
  if (disponible === 0) {
    etiquetaStock = `<span class="product-stock out">Agotado</span>`;
  } else if (disponible === 1) {
    etiquetaStock = `<span class="product-stock low">Última unidad</span>`;
  } else if (disponible <= 3) {
    etiquetaStock = `<span class="product-stock low">Últimas ${disponible} unidades</span>`;
  } else {
    etiquetaStock = `<span class="product-stock in">En stock</span>`;
  }

  const tarjeta = document.createElement("article");
  tarjeta.classList.add("product-card");
  tarjeta.innerHTML = `
    <a href="producto.html?id=${producto.id}" class="product-image">
      <img src="${producto.imagen}" alt="${producto.nombre}"
           onerror="this.parentElement.classList.add('no-image'); this.remove();">
    </a>
    <div class="product-info">
      <div class="product-tags">
        <span class="product-category">${producto.categoria}</span>
        ${etiquetaStock}
      </div>
      <h3><a href="producto.html?id=${producto.id}">${producto.nombre}</a></h3>
      <p class="product-price">${formatearPrecio(producto.precio)}</p>
      <button class="add-cart" data-id="${producto.id}" ${disponible === 0 ? "disabled" : ""}>
        ${disponible === 0 ? "Producto agotado" : "Agregar al carrito"}
      </button>
      <div class="card-alert"></div>
    </div>
  `;
  return tarjeta;
}

/* ======================================
   INICIO: PRODUCTOS DESTACADOS
   ====================================== */
function mostrarProductosDestacados() {
  const contenedor = document.getElementById("featured-products");
  if (!contenedor) return;

  contenedor.innerHTML = "";
  productos
    .filter(p => p.destacado)
    .forEach(p => contenedor.appendChild(crearTarjetaProducto(p)));
}

/* ======================================
   TIENDA: TODOS LOS PRODUCTOS
   ====================================== */
function mostrarTodosLosProductos(listaProductos = productos) {
  const contenedor = document.getElementById("all-products");
  if (!contenedor) return;

  contenedor.innerHTML = "";

  if (listaProductos.length === 0) {
    contenedor.innerHTML = `
      <p class="no-results">No encontramos productos con esos filtros.</p>
    `;
  } else {
    listaProductos.forEach(p => contenedor.appendChild(crearTarjetaProducto(p)));
  }

  const contador = document.getElementById("results-count");
  if (contador) {
    const n = listaProductos.length;
    contador.textContent = `${n} producto${n === 1 ? "" : "s"} encontrado${n === 1 ? "" : "s"}`;
  }
}

/* ======================================
   TIENDA: BUSCADOR, CATEGORÍA Y ORDEN
   ====================================== */
function iniciarFiltrosProductos() {
  const buscador = document.getElementById("product-search");
  const categoria = document.getElementById("category-filter");
  const orden = document.getElementById("sort-products");
  if (!buscador || !categoria) return;

  // Las categorías salen del inventario (las que crees en admin.html aparecen solas)
  categoria.innerHTML =
    `<option value="Todos">Todas las categorías</option>` +
    Inventario.obtenerCategorias()
      .map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`)
      .join("");

  // Permite llegar filtrado desde el inicio: productos.html?categoria=Guantes
  const categoriaURL = new URLSearchParams(window.location.search).get("categoria");
  if (categoriaURL && [...categoria.options].some(o => o.value === categoriaURL)) {
    categoria.value = categoriaURL;
  }

  function aplicarFiltros() {
    const texto = buscador.value.toLowerCase().trim();
    const cat = categoria.value;

    const filtrados = productos.filter(p => {
      const coincideTexto =
        p.nombre.toLowerCase().includes(texto) ||
        p.descripcion.toLowerCase().includes(texto);
      const coincideCategoria = cat === "Todos" || p.categoria === cat;
      return coincideTexto && coincideCategoria;
    });

    if (orden) {
      switch (orden.value) {
        case "precio-asc":
          filtrados.sort((a, b) => a.precio - b.precio);
          break;
        case "precio-desc":
          filtrados.sort((a, b) => b.precio - a.precio);
          break;
        case "nombre":
          filtrados.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
          break;
      }
    }

    mostrarTodosLosProductos(filtrados);
  }

  buscador.addEventListener("input", aplicarFiltros);
  categoria.addEventListener("change", aplicarFiltros);
  if (orden) orden.addEventListener("change", aplicarFiltros);

  aplicarFiltros();
}

/* ======================================
   DETALLE DE PRODUCTO (producto.html?id=1)
   ====================================== */
function mostrarDetalleProducto() {
  const contenedor = document.getElementById("product-detail");
  if (!contenedor) return;

  const id = Number(new URLSearchParams(window.location.search).get("id"));
  const producto = productos.find(p => p.id === id);

  // Primero validamos que exista el producto
  if (!producto) {
    contenedor.innerHTML = `
      <div class="detail-not-found">
        <h1>Producto no encontrado</h1>
        <p>El producto que buscas no existe o ya no está disponible.</p>
        <a href="productos.html" class="btn btn-primary">Volver a la tienda</a>
      </div>
    `;
    return;
  }

  document.title = `${producto.nombre} | Draxon Motos`;

  const stockDisponible = obtenerStockDisponible(producto);
  const enCarrito = cantidadEnCarrito(producto.id);

  contenedor.innerHTML = `
    <div class="detail-image">
      <img src="${producto.imagen}" alt="${producto.nombre}"
           onerror="this.parentElement.classList.add('no-image'); this.remove();">
    </div>

    <div class="detail-info">
      <a href="productos.html" class="detail-back">← Volver a la tienda</a>
      <span class="product-category">${producto.categoria}</span>
      <h1>${producto.nombre}</h1>
      <p class="detail-price">${formatearPrecio(producto.precio)}</p>
      <p class="detail-description">${producto.descripcion}</p>

      <div class="detail-meta">
        <div class="detail-meta-item">
          <span>Código</span>
          <strong>${producto.sku}</strong>
        </div>
        <div class="detail-meta-item">
          <span>Disponibilidad</span>
          <strong class="${stockDisponible > 0 ? "in-stock" : "out-stock"}">
            ${stockDisponible > 0
              ? `${stockDisponible} ${unidades(stockDisponible)} disponible${stockDisponible === 1 ? "" : "s"}`
              : "Sin unidades disponibles"}
          </strong>
        </div>
      </div>

      ${enCarrito > 0
        ? `<p class="detail-in-cart">Ya tienes ${enCarrito} en tu <a href="carrito.html">carrito</a>.</p>`
        : ""}

      <div class="detail-divider"></div>

      <div class="detail-buy">
        <div class="detail-quantity">
          <label for="product-quantity">Cantidad</label>
          <input type="number" id="product-quantity"
                 value="${stockDisponible > 0 ? 1 : 0}"
                 min="${stockDisponible > 0 ? 1 : 0}"
                 max="${stockDisponible}"
                 ${stockDisponible === 0 ? "disabled" : ""}>
        </div>
        <button class="detail-cart-button" data-id="${producto.id}"
                ${stockDisponible === 0 ? "disabled" : ""}>
          ${stockDisponible > 0 ? "Agregar al carrito" : "Producto agotado"}
        </button>
      </div>

      <div id="detail-alert"></div>

      ${hayWhatsApp()
        ? `<a href="${enlaceWhatsApp(textoProductoWhatsApp(producto, stockDisponible))}" target="_blank" rel="noopener"
              class="btn btn-whatsapp detail-whatsapp">
             💬 ${stockDisponible > 0 ? "Preguntar por este producto" : "Avísame cuando llegue"}
           </a>`
        : ""}
    </div>
  `;

  // El botón flotante de esta página también pregunta por el producto
  const flotante = document.querySelector(".whatsapp-float");
  if (flotante && hayWhatsApp()) flotante.href = enlaceWhatsApp(textoProductoWhatsApp(producto, stockDisponible));
}

/* Mensaje que el cliente nos envía desde la ficha de un producto */
function textoProductoWhatsApp(producto, stockDisponible) {
  const pregunta = stockDisponible > 0
    ? "¿Me das más información?"
    : "Está agotado en la web, ¿me avisan cuando vuelva a llegar?";
  return `Hola Draxon Motos 👋\n\nMe interesa *${producto.nombre}* ` +
    `(código ${producto.sku}, ${formatearPrecio(producto.precio)}). ${pregunta}\n\n${location.href}`;
}

/* ======================================
   BOTONES AGREGAR AL CARRITO
   (un solo listener para tarjetas y ficha)
   ====================================== */
function iniciarBotonesCarrito() {
  document.addEventListener("click", evento => {
    // Tarjetas de inicio / tienda
    const botonTarjeta = evento.target.closest(".add-cart");
    if (botonTarjeta && !botonTarjeta.disabled) {
      const id = Number(botonTarjeta.dataset.id);
      const aviso = botonTarjeta.parentElement.querySelector(".card-alert");
      if (agregarAlCarrito(id, 1, aviso)) {
        botonTarjeta.textContent = "✓ Agregado";
        setTimeout(() => {
          // Redibuja para actualizar etiquetas de stock
          mostrarProductosDestacados();
          if (document.getElementById("all-products")) {
            document.getElementById("product-search")?.dispatchEvent(new Event("input"));
          }
        }, 900);
      }
      return;
    }

    // Ficha individual
    const botonDetalle = evento.target.closest(".detail-cart-button");
    if (botonDetalle && !botonDetalle.disabled) {
      const id = Number(botonDetalle.dataset.id);
      const input = document.getElementById("product-quantity");
      const cantidad = Math.floor(Number(input?.value) || 0);
      const aviso = document.getElementById("detail-alert");

      if (cantidad < 1) {
        mostrarAviso(aviso, "⚠ Escribe una cantidad válida.");
        return;
      }

      if (agregarAlCarrito(id, cantidad, aviso)) {
        mostrarDetalleProducto();
        mostrarAviso(
          document.getElementById("detail-alert"),
          `✓ Agregaste ${cantidad} ${unidades(cantidad)} al carrito.`,
          "success"
        );
      }
    }
  });
}

/* ======================================
   PÁGINA DEL CARRITO
   ====================================== */
function mostrarCarrito() {
  const contenedor = document.getElementById("cart-items");
  if (!contenedor) return;

  const carrito = obtenerCarrito();
  const subtotal = carrito.reduce((t, item) => t + item.precio * item.cantidad, 0);
  const totalProductos = carrito.reduce((t, item) => t + item.cantidad, 0);

  const elSubtotal = document.getElementById("cart-subtotal");
  const elTotal = document.getElementById("cart-total");
  const elCantidad = document.getElementById("cart-total-products");
  const botonCheckout = document.querySelector(".cart-checkout");

  if (elSubtotal) elSubtotal.textContent = formatearPrecio(subtotal);
  if (elTotal) elTotal.textContent = formatearPrecio(subtotal);
  if (elCantidad) elCantidad.textContent = totalProductos;
  if (botonCheckout) botonCheckout.classList.toggle("is-disabled", carrito.length === 0);

  if (carrito.length === 0) {
    contenedor.innerHTML = `
      <div class="cart-empty">
        <h3>Tu carrito está vacío</h3>
        <p>Explora la tienda y agrega accesorios para tu próxima ruta.</p>
        <a href="productos.html" class="btn btn-primary">Ir a la tienda</a>
      </div>
    `;
    return;
  }

  contenedor.innerHTML = "";

  carrito.forEach(item => {
    const productoOriginal = productos.find(p => p.id === item.id);
    const stockMaximo = productoOriginal ? productoOriginal.stock : item.cantidad;
    const stockCompleto = item.cantidad >= stockMaximo;

    const fila = document.createElement("article");
    fila.classList.add("cart-item");
    fila.innerHTML = `
      <a href="producto.html?id=${item.id}" class="cart-item-image">
        <img src="${item.imagen}" alt="${item.nombre}"
             onerror="this.parentElement.classList.add('no-image'); this.remove();">
      </a>
      <div class="cart-item-info">
        <h3>${item.nombre}</h3>
        <p>${formatearPrecio(item.precio)} c/u</p>
        <div class="cart-item-alert"></div>
      </div>
      <div class="cart-quantity">
        <button class="cart-quantity-button" data-action="decrease" data-id="${item.id}"
                aria-label="Quitar una unidad">−</button>
        <span>${item.cantidad}</span>
        <button class="cart-quantity-button" data-action="increase" data-id="${item.id}"
                aria-label="Agregar una unidad" ${stockCompleto ? "disabled" : ""}>+</button>
      </div>
      <strong class="cart-item-total">${formatearPrecio(item.precio * item.cantidad)}</strong>
      <button class="cart-remove" data-action="remove" data-id="${item.id}"
              aria-label="Eliminar producto">✕</button>
    `;
    contenedor.appendChild(fila);
  });
}

/* ======================================
   CONTROLES DEL CARRITO (+, −, eliminar)
   ====================================== */
function iniciarControlesCarrito() {
  const contenedor = document.getElementById("cart-items");
  if (!contenedor) return;

  contenedor.addEventListener("click", evento => {
    const boton = evento.target.closest("[data-action]");
    if (!boton) return;

    const id = Number(boton.dataset.id);
    const accion = boton.dataset.action;
    let carrito = obtenerCarrito();
    const item = carrito.find(p => p.id === id);
    if (!item) return;

    if (accion === "increase") {
      const productoOriginal = productos.find(p => p.id === id);
      if (productoOriginal && item.cantidad >= productoOriginal.stock) {
        const aviso = boton.closest(".cart-item").querySelector(".cart-item-alert");
        mostrarAviso(aviso, `Stock máximo alcanzado: ${productoOriginal.stock} unidades.`);
        return;
      }
      item.cantidad++;
    }

    if (accion === "decrease") {
      item.cantidad--;
      if (item.cantidad <= 0) carrito = carrito.filter(p => p.id !== id);
    }

    if (accion === "remove") {
      carrito = carrito.filter(p => p.id !== id);
    }

    guardarCarrito(carrito);
    mostrarCarrito();
  });

  const vaciar = document.getElementById("cart-clear");
  if (vaciar) {
    vaciar.addEventListener("click", () => {
      guardarCarrito([]);
      mostrarCarrito();
    });
  }
}

/* ======================================
   CHECKOUT: RESUMEN
   ====================================== */
function mostrarCheckout() {
  const contenedor = document.getElementById("checkout-items");
  if (!contenedor) return;

  const carrito = obtenerCarrito();
  const subtotal = carrito.reduce((t, item) => t + item.precio * item.cantidad, 0);

  const elSubtotal = document.getElementById("checkout-subtotal");
  const elTotal = document.getElementById("checkout-total");
  if (elSubtotal) elSubtotal.textContent = formatearPrecio(subtotal);
  if (elTotal) elTotal.textContent = formatearPrecio(subtotal);

  if (carrito.length === 0) {
    contenedor.innerHTML = `
      <div class="checkout-empty">
        Tu carrito está vacío. <a href="productos.html">Ir a la tienda</a>
      </div>
    `;
    return;
  }

  contenedor.innerHTML = carrito.map(item => `
    <div class="checkout-product">
      <div>
        <strong>${item.nombre}</strong>
        <span>${item.cantidad} × ${formatearPrecio(item.precio)}</span>
      </div>
      <strong>${formatearPrecio(item.precio * item.cantidad)}</strong>
    </div>
  `).join("");
}

/* ======================================
   CHECKOUT: CONFIRMAR PEDIDO
   Genera número DRX, guarda el pedido,
   vacía el carrito y ofrece enviarlo por WhatsApp.
   ====================================== */
/* ======================================
   MEDIOS DE PAGO
   ====================================== */
function mediosDePagoActivos() {
  return (typeof PAGOS !== "undefined" ? PAGOS : []).filter(m => m.activo !== false);
}

function mostrarOpcionesDePago() {
  const contenedor = document.getElementById("payment-options");
  if (!contenedor) return;

  contenedor.innerHTML = mediosDePagoActivos().map((m, i) => `
    <label class="payment-option">
      <input type="radio" name="metodoPago" value="${escaparHTML(m.id)}" ${i === 0 ? "checked" : ""} required>
      <span class="payment-name">${escaparHTML(m.nombre)}</span>
      <span class="payment-fee">Sin costo adicional</span>
    </label>
  `).join("");
}

function fechaLimite(iso) {
  return new Date(iso).toLocaleString("es-CO", {
    weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit"
  });
}

/* Resumen del pedido que el cliente nos envía por WhatsApp.
   Al escribirnos él primero, queda abierto el chat y le
   respondemos desde el celular del negocio. */
function textoPedidoWhatsApp(pedido) {
  const medio = obtenerMedioPago(pedido.metodoPago);
  const lineas = (pedido.productos || [])
    .map(l => `• ${l.cantidad} × ${l.nombre}${l.precio ? " — " + formatearPrecio(l.precio * l.cantidad) : ""}`)
    .join("\n");
  return `Hola Draxon Motos 👋\n\nAcabo de hacer el pedido *${pedido.numero}*:\n${lineas}\n\n` +
    `Total: *${formatearPrecio(pedido.total)}*\nMedio de pago: ${medio.nombre}\n\n` +
    (medio.numero
      ? "Les envío el comprobante apenas pague."
      : "¿Me envían los datos para pagar?");
}

/* Caja con los datos para pagar un pedido pendiente */
function htmlInstruccionesPago(pedido) {
  const medio = obtenerMedioPago(pedido.metodoPago);
  const textoComprobante =
    `Hola Draxon Motos 👋\n\nYa pagué el pedido *${pedido.numero}* ` +
    `por ${formatearPrecio(pedido.total)} con ${medio.nombre}. Adjunto el comprobante.`;

  const datosCuenta = medio.numero
    ? `
      <div class="pay-data">
        <div><span>Medio</span><strong>${escaparHTML(medio.nombre)}</strong></div>
        <div><span>${medio.id === "breb" ? "Llave" : "Número / cuenta"}</span><strong>${escaparHTML(medio.numero)}</strong></div>
        ${medio.titular ? `<div><span>A nombre de</span><strong>${escaparHTML(medio.titular)}</strong></div>` : ""}
        <div><span>Valor exacto</span><strong>${formatearPrecio(pedido.total)}</strong></div>
        <div><span>Referencia</span><strong>${escaparHTML(pedido.numero)}</strong></div>
      </div>
      <p class="pay-help">${escaparHTML(medio.instrucciones || "")}</p>
    `
    : `
      <p class="pay-help">
        Te enviamos los datos de ${escaparHTML(medio.nombre)} para pagar
        <strong>${formatearPrecio(pedido.total)}</strong>. Escríbenos con el botón de abajo.
      </p>
    `;

  return `
    <div class="pay-box">
      <h3>Paga para completar tu pedido</h3>
      ${datosCuenta}
      ${pedido.venceEn
        ? `<p class="pay-deadline">⏱ Te apartamos los productos hasta el <strong>${fechaLimite(pedido.venceEn)}</strong>;
           si no recibimos el pago, el pedido se cancela solo.</p>`
        : ""}
      ${hayWhatsApp()
        ? (medio.numero
          ? `<a href="${enlaceWhatsApp(textoComprobante)}" target="_blank" rel="noopener" class="btn btn-whatsapp">
               Enviar comprobante por WhatsApp
             </a>`
          : `<a href="${enlaceWhatsApp(textoPedidoWhatsApp(pedido))}" target="_blank" rel="noopener" class="btn btn-whatsapp">
               Pedir los datos de pago por WhatsApp
             </a>`)
        : `<a href="${enlaceCorreo("Comprobante de pago " + pedido.numero, textoComprobante)}" class="btn btn-primary pay-mail-btn">
             Enviar comprobante por correo
           </a>
           <p class="pay-help">Escríbenos a <strong>${escaparHTML(CORREO_DRAXON)}</strong> y adjunta la foto del comprobante.</p>`}
    </div>
  `;
}

function iniciarCheckout() {
  const formulario = document.getElementById("checkout-form");
  if (!formulario) return;

  mostrarOpcionesDePago();

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();

    const mensaje = document.getElementById("checkout-message");
    const boton = formulario.querySelector(".checkout-submit");
    const carrito = obtenerCarrito();

    if (carrito.length === 0) {
      mensaje.innerHTML = `<div class="draxon-alert draxon-alert-warning">Tu carrito está vacío.</div>`;
      return;
    }

    const datos = new FormData(formulario);
    const cliente = {
      nombre: datos.get("nombre").trim(),
      telefono: datos.get("telefono").trim(),
      correo: datos.get("correo").trim(),
      ciudad: datos.get("ciudad").trim(),
      direccion: datos.get("direccion").trim(),
      notas: (datos.get("notas") || "").trim()
    };

    if (!datos.get("metodoPago")) {
      mensaje.innerHTML = `<div class="draxon-alert draxon-alert-warning">Elige un medio de pago.</div>`;
      return;
    }

    /* ---------- CREAR PEDIDO Y APARTAR INVENTARIO ---------- */
    boton.disabled = true;
    boton.textContent = "Confirmando...";

    let resultadoPedido;
    try {
      resultadoPedido = await Inventario.crearPedido({
        cliente,
        items: carrito,
        metodoPago: datos.get("metodoPago")
      });
    } catch (error) {
      resultadoPedido = { ok: false, errores: ["No pudimos conectarnos. Revisa tu internet e intenta de nuevo."] };
    }

    boton.textContent = "Confirmar pedido";
    boton.disabled = false;

    if (!resultadoPedido.ok) {
      mensaje.innerHTML = `
        <div class="draxon-alert draxon-alert-warning">
          No pudimos confirmar el pedido:<br>
          ${resultadoPedido.errores.map(escaparHTML).join("<br>")}<br>
          <a href="carrito.html">Ajusta tu carrito →</a>
        </div>
      `;
      return;
    }

    const pedido = resultadoPedido.pedido;
    // Si la base de datos no devuelve las líneas, usamos las del carrito
    if (!pedido.productos || !pedido.productos.length) pedido.productos = carrito;
    const numeroPedido = pedido.numero;
    const total = pedido.total;

    /* ---------- LIMPIAR CARRITO ---------- */
    localStorage.removeItem(CLAVE_CARRITO);
    actualizarContadorCarrito();
    mostrarCheckout();

    formulario.reset();
    formulario.querySelector(".checkout-submit").disabled = true;

    mostrarOpcionesDePago();

    mensaje.innerHTML = `
      <div class="checkout-success">
        <strong>¡Pedido creado, falta el pago!</strong>
        <p>Gracias ${escaparHTML(cliente.nombre)}. Tu número de pedido es <strong>${numeroPedido}</strong>
        por <strong>${formatearPrecio(total)}</strong>.</p>
        ${htmlInstruccionesPago(pedido)}
        ${hayWhatsApp() && obtenerMedioPago(pedido.metodoPago).numero
          ? `<a href="${enlaceWhatsApp(textoPedidoWhatsApp(pedido))}" target="_blank" rel="noopener"
                class="btn btn-secondary checkout-wa-resumen">📲 Recibir mi pedido por WhatsApp</a>`
          : ""}
        <p>Para consultarlo después necesitas este número y tu teléfono.</p>
        <a href="consulta-pedido.html?pedido=${numeroPedido}" class="checkout-track">Consultar mi pedido →</a>
      </div>
    `;
    mensaje.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

/* ======================================
   CONSULTA DE PEDIDO
   ====================================== */
function iniciarConsultaPedido() {
  const formulario = document.getElementById("order-search-form");
  if (!formulario) return;

  const input = document.getElementById("order-number");
  const inputTelefono = document.getElementById("order-phone");
  const resultado = document.getElementById("order-result");
  const boton = formulario.querySelector("button[type=submit]");

  async function buscar(numero, telefono) {
    numero = numero.trim().toUpperCase();
    if (!numero || !telefono.trim()) return;

    boton.disabled = true;
    resultado.innerHTML = `<p class="order-loading">Buscando pedido...</p>`;

    let pedido = null;
    try {
      pedido = await Inventario.consultarPedido(numero, telefono);
    } catch (error) {
      resultado.innerHTML = `
        <div class="order-not-found">
          <h3>No pudimos conectarnos</h3>
          <p>Revisa tu internet e intenta de nuevo.</p>
        </div>
      `;
      boton.disabled = false;
      return;
    }
    boton.disabled = false;

    if (!pedido) {
      resultado.innerHTML = `
        <div class="order-not-found">
          <h3>No encontramos el pedido ${escaparHTML(numero)}</h3>
          <p>Revisa el número DRX y el teléfono que usaste al comprar.</p>
        </div>
      `;
      return;
    }

    const fecha = new Date(pedido.fecha).toLocaleString("es-CO", {
      dateStyle: "long",
      timeStyle: "short"
    });

    resultado.innerHTML = `
      <div class="order-card">
        <div class="order-card-header">
          <div>
            <span class="section-label">PEDIDO</span>
            <h3>${escaparHTML(pedido.numero)}</h3>
            <p>${fecha}</p>
          </div>
          <span class="order-status status-${escaparHTML(pedido.estado.toLowerCase().replace(/ /g, "-"))}">${escaparHTML(pedido.estado)}</span>
        </div>

        ${pedido.estado === "Pendiente de pago" ? htmlInstruccionesPago(pedido) : ""}
        ${pedido.estado === "Cancelado" && (pedido.historial || []).some(h => h.nota === "Venció sin pago")
          ? `<p class="pay-help">Este pedido se canceló porque no recibimos el pago a tiempo.
             Si ya pagaste, escríbenos ${hayWhatsApp() ? "por WhatsApp" : `a ${escaparHTML(CORREO_DRAXON)}`}.</p>`
          : ""}

        <div class="order-grid">
          <div>
            <h4>Cliente</h4>
            <p>${escaparHTML(pedido.cliente.nombre)}</p>
            <p>${escaparHTML(pedido.cliente.telefono)}</p>
            <p>${escaparHTML(pedido.cliente.correo)}</p>
            <p>${escaparHTML(pedido.cliente.direccion)}, ${escaparHTML(pedido.cliente.ciudad)}</p>
          </div>
          <div>
            <h4>Productos</h4>
            ${pedido.productos.map(item => `
              <div class="order-line">
                <span>${item.cantidad} × ${escaparHTML(item.nombre)}</span>
                <strong>${formatearPrecio(item.precio * item.cantidad)}</strong>
              </div>
            `).join("")}
            <div class="order-line order-total">
              <span>Total productos</span>
              <strong>${formatearPrecio(pedido.total)}</strong>
            </div>
          </div>
        </div>

        ${hayWhatsApp() && pedido.estado !== "Pendiente de pago"
          ? `<a href="${enlaceWhatsApp(`Hola Draxon Motos 👋\n\nTengo una pregunta sobre mi pedido *${pedido.numero}* (estado: ${pedido.estado}).`)}"
                target="_blank" rel="noopener" class="btn btn-whatsapp order-whatsapp">
               💬 Preguntar por este pedido
             </a>`
          : ""}
      </div>
    `;
  }

  formulario.addEventListener("submit", evento => {
    evento.preventDefault();
    buscar(input.value, inputTelefono.value);
  });

  // consulta-pedido.html?pedido=DRX-ABC123 deja el número escrito
  const numeroURL = new URLSearchParams(window.location.search).get("pedido");
  if (numeroURL) {
    input.value = numeroURL;
    inputTelefono.focus();
  }
}

/* ======================================
   FORMULARIO DE CONTACTO → WHATSAPP
   (o correo, si aún no hay WhatsApp del negocio)
   ====================================== */
function iniciarFormularioContacto() {
  const formulario = document.getElementById("contact-form");
  if (!formulario) return;

  const boton = formulario.querySelector(".contact-submit");
  if (boton && !hayWhatsApp()) boton.textContent = "Enviar mensaje por correo";

  formulario.addEventListener("submit", evento => {
    evento.preventDefault();

    const nombre = document.getElementById("contact-name").value.trim();
    const telefono = document.getElementById("contact-phone").value.trim();
    const correo = document.getElementById("contact-email").value.trim();
    const selectMotivo = document.getElementById("contact-subject");
    // Tomamos el texto visible de la opción, no su value
    const motivo = selectMotivo.options[selectMotivo.selectedIndex].text.trim();
    const mensaje = document.getElementById("contact-message").value.trim();

    const texto =
      `Hola Draxon Motos 👋\n\n` +
      `Nombre: ${nombre}\nTeléfono: ${telefono}\nCorreo: ${correo}\n` +
      `Motivo: ${motivo}\n\nMensaje:\n${mensaje}`;

    if (hayWhatsApp()) {
      window.open(enlaceWhatsApp(texto), "_blank", "noopener");
    } else {
      window.location.href = enlaceCorreo(`Contacto web: ${motivo}`, texto);
    }

    const respuesta = document.getElementById("contact-response");
    if (respuesta) {
      respuesta.innerHTML = `
        <div class="draxon-alert draxon-alert-success">
          ✓ Abrimos ${hayWhatsApp() ? "WhatsApp" : "tu correo"} con tu mensaje. Solo pulsa enviar allí.
          ${hayWhatsApp() ? "" : `<br>Si no se abrió, escríbenos a <strong>${escaparHTML(CORREO_DRAXON)}</strong>.`}
        </div>
      `;
    }
  });
}

/* ======================================
   ENLACES DE WHATSAPP FIJOS
   (botón flotante y tarjetas con data-whatsapp;
   número en js/config.js → WHATSAPP_NEGOCIO)
   ====================================== */
function iniciarEnlacesWhatsApp() {
  // Sin número del negocio: se ocultan (nunca quedan botones rotos).
  // data-whatsapp-bloque marca el contenedor que se oculta junto con el enlace.
  if (!hayWhatsApp()) {
    document.querySelectorAll("[data-whatsapp]").forEach(enlace => {
      (enlace.closest("[data-whatsapp-bloque]") || enlace).hidden = true;
    });
    return;
  }

  document.querySelectorAll("[data-whatsapp]").forEach(enlace => {
    enlace.href = enlaceWhatsApp(
      enlace.dataset.whatsapp || "Hola Draxon Motos 👋, quiero información."
    );
    enlace.target = "_blank";
    enlace.rel = "noopener";
  });
}

/* ======================================
   REDES SOCIALES DEL PIE DE PÁGINA
   (enlaces en js/config.js → REDES; vacías se ocultan)
   ====================================== */
function iniciarRedesSociales() {
  const redes = typeof REDES !== "undefined" ? REDES : {};
  document.querySelectorAll("[data-red]").forEach(enlace => {
    const url = String(redes[enlace.dataset.red] || "").trim();
    if (url) {
      enlace.href = url;
      enlace.hidden = false;
    } else {
      enlace.hidden = true;
    }
  });
}

/* ======================================
   MENÚ MÓVIL
   ====================================== */
function iniciarMenuMovil() {
  const boton = document.querySelector(".menu-toggle");
  const menu = document.querySelector(".nav-menu");
  if (!boton || !menu) return;

  boton.addEventListener("click", () => {
    const abierto = menu.classList.toggle("open");
    boton.setAttribute("aria-expanded", abierto);
  });
}

/* ======================================
   ERROR AL CARGAR PRODUCTOS
   ====================================== */
function mostrarErrorDeCarga(detalle) {
  const mensaje = `
    <div class="load-error">
      <strong>No pudimos cargar los productos.</strong>
      <p>Revisa tu conexión a internet y recarga la página.</p>
      ${!Inventario.configurado ? `<p class="load-error-dev">${escaparHTML(detalle)}</p>` : ""}
    </div>
  `;
  ["featured-products", "all-products", "product-detail", "cart-items", "checkout-items"]
    .map(id => document.getElementById(id))
    .filter(Boolean)
    .forEach(el => (el.innerHTML = mensaje));
}

/* ======================================
   INICIO DE TODAS LAS PÁGINAS
   Cada función revisa si su página existe,
   así que es seguro llamarlas todas.
   ====================================== */
document.addEventListener("DOMContentLoaded", async () => {
  actualizarContadorCarrito();
  iniciarMenuMovil();
  iniciarEnlacesWhatsApp();
  iniciarRedesSociales();
  iniciarFormularioContacto();
  iniciarConsultaPedido();

  // Productos y stock vienen de la base de datos
  try {
    await Inventario.cargar();
  } catch (error) {
    console.error(error);
    mostrarErrorDeCarga(error.message);
    return;
  }

  mostrarProductosDestacados();
  iniciarFiltrosProductos();
  mostrarDetalleProducto();
  iniciarBotonesCarrito();

  mostrarCarrito();
  iniciarControlesCarrito();

  mostrarCheckout();
  iniciarCheckout();
});
