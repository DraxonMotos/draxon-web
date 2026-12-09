/* ======================================================
   DRAXON MOTOS - admin.js
   Panel: resumen, inventario y pedidos (menú lateral).
   ====================================================== */

/* El acceso usa los usuarios de Supabase (Authentication → Users).
   Solo entran los correos agregados con 03-agregar-administrador.sql */

/* ======================================
   UTILIDADES
   ====================================== */
const $ = id => document.getElementById(id);

function precio(valor) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0
  }).format(valor || 0);
}

function esc(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fechaCorta(iso) {
  return new Date(iso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

function aviso(contenedor, mensaje, tipo = "success") {
  contenedor.innerHTML = `<div class="draxon-alert draxon-alert-${tipo}">${mensaje}</div>`;
  clearTimeout(contenedor._t);
  contenedor._t = setTimeout(() => (contenedor.innerHTML = ""), 4000);
}

function claseEstado(estado) {
  return "status-" + estado.toLowerCase().replace(/ /g, "-");
}

function nombreMedio(id) {
  return obtenerMedioPago(id).nombre;
}

function estadoStock(p) {
  if (p.activo === false) return { clase: "muted", texto: "Oculto" };
  if (p.stock === 0) return { clase: "out", texto: "Agotado" };
  if (p.stock <= p.stockMinimo) return { clase: "low", texto: "Stock bajo" };
  return { clase: "in", texto: "OK" };
}

/* ======================================
   ACCESO (correo y contraseña)
   ====================================== */
async function iniciarAcceso() {
  const mostrarPanel = async () => {
    $("admin-login").hidden = true;
    $("admin-app").hidden = false;
    await refrescarTodo(true);
  };

  if (!Inventario.configurado) {
    aviso($("admin-login-error"), "Falta configurar Supabase en js/config.js.", "warning");
    return;
  }

  iniciarRecuperacion(mostrarPanel);

  // Si viene del enlace de recuperación, primero debe crear la contraseña nueva
  if (!Inventario.vieneDeRecuperacion && await Inventario.haySesion() && await Inventario.esAdmin()) {
    await mostrarPanel();
  }

  $("admin-login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const boton = $("admin-login-button");
    boton.disabled = true;
    boton.textContent = "Entrando...";
    try {
      const esAdmin = await Inventario.iniciarSesion($("admin-email").value.trim(), $("admin-password").value);
      if (!esAdmin) {
        await Inventario.cerrarSesion();
        aviso($("admin-login-error"), "Este usuario no tiene permiso de administrador.", "warning");
      } else {
        $("admin-password").value = "";
        await mostrarPanel();
      }
    } catch (error) {
      aviso($("admin-login-error"), esc(error.message), "warning");
    }
    boton.disabled = false;
    boton.textContent = "Entrar";
  });

  $("admin-logout").addEventListener("click", async () => {
    await Inventario.cerrarSesion();
    location.reload();
  });

  $("admin-refresh").addEventListener("click", () => refrescarTodo(true));
}

/* ======================================
   RECUPERAR CONTRASEÑA
   1) "¿Olvidaste tu contraseña?" → se envía un enlace al correo.
   2) El enlace abre admin.html → se pide la contraseña nueva.
   ====================================== */
function mostrarCaja(id) {
  ["admin-login-form", "admin-recover-form", "admin-newpass-form"].forEach(caja => {
    $(caja).hidden = caja !== id;
  });
}

function iniciarRecuperacion(mostrarPanel) {
  $("admin-forgot").addEventListener("click", () => {
    $("admin-recover-email").value = $("admin-email").value.trim();
    $("admin-recover-msg").innerHTML = "";
    mostrarCaja("admin-recover-form");
    $("admin-recover-email").focus();
  });

  $("admin-recover-back").addEventListener("click", () => mostrarCaja("admin-login-form"));

  $("admin-recover-form").addEventListener("submit", async e => {
    e.preventDefault();
    const boton = $("admin-recover-button");
    boton.disabled = true;
    boton.textContent = "Enviando...";
    try {
      await Inventario.enviarRecuperacion($("admin-recover-email").value.trim());
      aviso($("admin-recover-msg"),
        "Listo. Si ese correo es de un administrador, en unos minutos te llega un enlace. " +
        "Revisa también la carpeta de spam.", "success");
    } catch (error) {
      aviso($("admin-recover-msg"), esc(error.message), "warning");
    }
    boton.disabled = false;
    boton.textContent = "Enviar enlace";
  });

  const pedirClaveNueva = () => {
    $("admin-login").hidden = false;
    $("admin-app").hidden = true;
    mostrarCaja("admin-newpass-form");
  };
  if (Inventario.vieneDeRecuperacion) pedirClaveNueva();
  Inventario.alRecuperar(pedirClaveNueva);

  $("admin-newpass-form").addEventListener("submit", async e => {
    e.preventDefault();
    const nueva = $("admin-newpass").value;
    const msg = $("admin-newpass-msg");
    if (nueva !== $("admin-newpass-2").value) {
      aviso(msg, "Las dos contraseñas no coinciden.", "warning");
      return;
    }
    if (nueva.length < 8 || !/[a-zA-Z]/.test(nueva) || !/[0-9]/.test(nueva)) {
      aviso(msg, "Usa al menos 8 caracteres, con letras y números.", "warning");
      return;
    }
    const boton = $("admin-newpass-button");
    boton.disabled = true;
    boton.textContent = "Guardando...";
    try {
      await Inventario.cambiarClave(nueva);
      $("admin-newpass").value = "";
      $("admin-newpass-2").value = "";
      history.replaceState(null, "", location.pathname);
      if (await Inventario.esAdmin()) {
        await mostrarPanel();
      } else {
        await Inventario.cerrarSesion();
        mostrarCaja("admin-login-form");
        aviso($("admin-login-error"), "Contraseña cambiada, pero este usuario no es administrador.", "warning");
      }
    } catch (error) {
      aviso(msg, esc(error.message), "warning");
    }
    boton.disabled = false;
    boton.textContent = "Guardar contraseña";
  });
}

/* ======================================
   PESTAÑAS
   ====================================== */
function iniciarPestanas() {
  document.querySelectorAll(".admin-tab").forEach(tab => {
    tab.addEventListener("click", () => abrirPestana(tab.dataset.tab));
  });

  // Menú lateral de Inventario y pedidos
  $("inv-menu").addEventListener("click", e => {
    const b = e.target.closest(".cont-menu-item[data-pagina]");
    if (b) abrirPaginaInventario(b.dataset.pagina);
  });

  // Botones con data-ir="pagina" o data-ir="pestaña:pagina"
  ["tab-resumen", "tab-inventario"].forEach(id => $(id).addEventListener("click", e => {
    const b = e.target.closest("[data-ir]");
    if (b) irA(b.dataset.ir);
  }));
}

function abrirPaginaInventario(nombre) {
  const panel = $("tab-inventario");
  panel.querySelectorAll(".cont-menu-item[data-pagina]").forEach(b =>
    b.classList.toggle("active", b.dataset.pagina === nombre)
  );
  panel.querySelectorAll(".cont-pagina").forEach(p =>
    p.classList.toggle("active", p.dataset.pagina === nombre)
  );
  if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: "smooth" });
}

/* Abre una página del inventario, otra pestaña o una página de otra pestaña */
function irA(destino) {
  const [pestana, pagina] = destino.includes(":") ? destino.split(":") : [null, destino];
  if (!pestana) {
    if ($("tab-inventario").querySelector(`.cont-pagina[data-pagina="${pagina}"]`)) abrirPaginaInventario(pagina);
    else document.querySelector(`.admin-tab[data-tab="${pagina}"]`)?.click();
    return;
  }
  document.querySelector(`.admin-tab[data-tab="${pestana}"]`)?.click();
  if (pestana === "inventario") abrirPaginaInventario(pagina);
  else document.querySelector(`#tab-${pestana} .cont-menu-item[data-pagina="${pagina}"]`)?.click();
}

function abrirPestana(nombre) {
  document.querySelectorAll(".admin-tab").forEach(t =>
    t.classList.toggle("active", t.dataset.tab === nombre)
  );
  document.querySelectorAll(".admin-panel").forEach(p =>
    p.classList.toggle("active", p.id === `tab-${nombre}`)
  );
  refrescarTodo();
}

/* Con recargar = true vuelve a traer los datos de Supabase */
async function refrescarTodo(recargar = false) {
  if (recargar) {
    try {
      document.body.classList.add("admin-loading");
      await Inventario.adminCargar();
    } catch (error) {
      alert("No pudimos cargar los datos: " + error.message);
    } finally {
      document.body.classList.remove("admin-loading");
    }
  }
  mostrarResumen();
  mostrarTablaProductos();
  llenarSelectsProductos();
  mostrarMovimientos();
  mostrarPedidos();
}

/* ======================================
   RESUMEN
   ====================================== */
function mostrarResumen() {
  const todos = Inventario.obtenerProductos();
  const activos = todos.filter(p => p.activo !== false);
  const pedidos = Inventario.obtenerPedidos();

  const unidades = activos.reduce((t, p) => t + p.stock, 0);
  const valorCosto = activos.reduce((t, p) => t + p.stock * (p.costo || 0), 0);
  const valorVenta = activos.reduce((t, p) => t + p.stock * p.precio, 0);
  const porCobrar = pedidos.filter(p => p.estado === "Pendiente de pago");
  const totalPorCobrar = porCobrar.reduce((t, p) => t + p.total, 0);
  const porDespachar = pedidos.filter(p => ["Recibido", "Pagado"].includes(p.estado));
  const pendientes = porCobrar.concat(porDespachar);
  const apartadas = activos.reduce((t, p) => t + (p.reservado || 0), 0);

  // Ventas del mes: solo pedidos pagados (por fecha de pago)
  const hoy = new Date();
  const ventasMes = pedidos
    .filter(p => ["Recibido", "Pagado", "Enviado", "Entregado"].includes(p.estado))
    .filter(p => {
      const f = new Date(p.pagadoEn || p.fecha);
      return f.getMonth() === hoy.getMonth() && f.getFullYear() === hoy.getFullYear();
    })
    .reduce((t, p) => t + p.total, 0);

  const kpis = [
    ["Productos activos", activos.length],
    ["Unidades en stock", apartadas ? `${unidades} <small>(${apartadas} apartadas)</small>` : unidades],
    ["Inventario a costo", precio(valorCosto)],
    ["Inventario a precio de venta", precio(valorVenta)],
    ["Por cobrar", `${precio(totalPorCobrar)} <small>(${porCobrar.length})</small>`],
    ["Por despachar", porDespachar.length],
    ["Ventas pagadas del mes", precio(ventasMes)]
  ];

  $("kpi-grid").innerHTML = kpis.map(([titulo, valor]) => `
    <div class="kpi">
      <span>${titulo}</span>
      <strong>${valor}</strong>
    </div>
  `).join("");

  const bajos = activos
    .filter(p => p.stock <= p.stockMinimo)
    .sort((a, b) => a.stock - b.stock);

  $("low-stock-list").innerHTML = bajos.length
    ? bajos.map(p => `
        <div class="admin-list-row">
          <div>
            <strong>${esc(p.nombre)}</strong>
            <span>${esc(p.sku)} · mínimo ${p.stockMinimo}</span>
          </div>
          <span class="badge ${p.stock === 0 ? "out" : "low"}">${p.stock} und</span>
        </div>
      `).join("")
    : `<p class="admin-empty">Todo el inventario está por encima del mínimo. 👌</p>`;

  $("pending-orders-list").innerHTML = pendientes.length
    ? pendientes.slice().reverse().map(p => `
        <div class="admin-list-row">
          <div>
            <strong>${esc(p.numero)}</strong>
            <span>${esc(p.cliente.nombre)} · ${precio(p.total)} · ${
              p.estado === "Pendiente de pago" && p.venceEn ? "vence " + fechaCorta(p.venceEn) : fechaCorta(p.fecha)
            }</span>
          </div>
          <span class="badge ${claseEstado(p.estado)}">${p.estado}</span>
        </div>
      `).join("")
    : `<p class="admin-empty">No hay pedidos pendientes.</p>`;
}

/* ======================================
   PRODUCTOS
   ====================================== */
function mostrarTablaProductos() {
  const texto = $("product-admin-search").value.toLowerCase().trim();
  const filtro = $("product-admin-filter").value;

  const lista = Inventario.obtenerProductos().filter(p => {
    const coincide = [p.nombre, p.sku, p.categoria].join(" ").toLowerCase().includes(texto);
    const activo = p.activo !== false;
    if (filtro === "bajo") return coincide && activo && p.stock <= p.stockMinimo;
    if (filtro === "agotado") return coincide && activo && p.stock === 0;
    if (filtro === "inactivo") return coincide && !activo;
    return coincide;
  });

  $("products-table").innerHTML = lista.length
    ? lista.map(p => {
        const estado = estadoStock(p);
        // Margen sobre el precio SIN IVA (el IVA no es ganancia)
        const sinIva = p.precio / 1.19;
        const margen = p.precio > 0 && p.costo > 0
          ? Math.round(((sinIva - p.costo) / sinIva) * 100) + "%"
          : "—";
        return `
          <tr>
            <td class="mono">${esc(p.sku)}</td>
            <td><strong>${esc(p.nombre)}</strong>${p.destacado ? ` <span class="star" title="Destacado">★</span>` : ""}</td>
            <td>${esc(p.categoria)}</td>
            <td class="num">${precio(p.precio)}</td>
            <td class="num">${p.costo ? precio(p.costo) : "—"}</td>
            <td class="num">${margen}</td>
            <td class="num"><strong>${p.stock}</strong>${
              p.reservado ? `<br><span class="muted small">${p.reservado} apartadas</span>` : ""
            }</td>
            <td><span class="badge ${estado.clase}">${estado.texto}</span></td>
            <td class="actions">
              <button class="admin-mini" data-edit="${p.id}">Editar</button>
              <button class="admin-mini" data-move="${p.id}">Stock</button>
            </td>
          </tr>
        `;
      }).join("")
    : `<tr><td colspan="9" class="admin-empty">No hay productos con ese filtro.</td></tr>`;
}

function abrirFormularioProducto(producto = null) {
  const form = $("product-form");
  form.hidden = false;
  form.reset();

  $("product-form-title").textContent = producto ? `Editar: ${producto.nombre}` : "Nuevo producto";
  $("pf-stock-group").hidden = Boolean(producto); // el stock de un producto existente se cambia con movimientos

  $("pf-categorias").innerHTML = [...new Set(Inventario.obtenerProductos().map(p => p.categoria))]
    .map(c => `<option value="${esc(c)}">`).join("");

  $("pf-id").value = producto ? producto.id : "";
  $("pf-nombre").value = producto?.nombre ?? "";
  $("pf-sku").value = producto?.sku ?? "";
  $("pf-categoria").value = producto?.categoria ?? "";
  $("pf-imagen").value = producto?.imagen ?? "";
  $("pf-precio").value = producto?.precio ?? "";
  $("pf-costo").value = producto?.costo || "";
  $("pf-minimo").value = producto?.stockMinimo ?? 3;
  $("pf-stock").value = 0;
  $("pf-descripcion").value = producto?.descripcion ?? "";
  $("pf-destacado").checked = Boolean(producto?.destacado);
  $("pf-activo").checked = producto ? producto.activo !== false : true;

  form.scrollIntoView({ behavior: "smooth", block: "start" });
  $("pf-nombre").focus();
}

function iniciarProductos() {
  $("new-product").addEventListener("click", () => abrirFormularioProducto());
  $("product-form-cancel").addEventListener("click", () => ($("product-form").hidden = true));
  $("product-admin-search").addEventListener("input", mostrarTablaProductos);
  $("product-admin-filter").addEventListener("change", mostrarTablaProductos);

  $("products-table").addEventListener("click", e => {
    const editar = e.target.closest("[data-edit]");
    const mover = e.target.closest("[data-move]");
    if (editar) abrirFormularioProducto(Inventario.obtenerProducto(editar.dataset.edit));
    if (mover) {
      abrirPestana("inventario");
      abrirPaginaInventario("movimiento");
      $("mf-producto").value = mover.dataset.move;
      actualizarAyudaMovimiento();
      $("mf-cantidad").focus();
    }
  });

  $("product-form").addEventListener("submit", async e => {
    e.preventDefault();
    const boton = $("product-form").querySelector("button[type=submit]");
    boton.disabled = true;

    const resultado = await Inventario.guardarProducto({
      id: $("pf-id").value ? Number($("pf-id").value) : null,
      nombre: $("pf-nombre").value,
      sku: $("pf-sku").value,
      categoria: $("pf-categoria").value,
      imagen: $("pf-imagen").value,
      // Casillas vacías se envían como 0 (la base de datos no acepta texto vacío como número)
      precio: Math.floor(Number($("pf-precio").value) || 0),
      costo: Math.floor(Number($("pf-costo").value) || 0),
      stockMinimo: $("pf-minimo").value === "" ? 3 : Math.floor(Number($("pf-minimo").value) || 0),
      descripcion: $("pf-descripcion").value,
      destacado: $("pf-destacado").checked,
      activo: $("pf-activo").checked,
      stockInicial: $("pf-id").value ? 0 : Math.floor(Number($("pf-stock").value) || 0)
    });
    boton.disabled = false;

    if (!resultado.ok) {
      aviso($("product-form-message"), esc(resultado.error), "warning");
      return;
    }

    $("product-form").hidden = true;
    await refrescarTodo(true);
    $("product-form-message").innerHTML = "";
    const fila = document.createElement("div");
    $("inv-productos-cabecera").after(fila);
    aviso(fila, `✓ ${esc(resultado.producto.nombre)} guardado.`);
    setTimeout(() => fila.remove(), 4200);
  });
}

/* ======================================
   MOVIMIENTOS
   ====================================== */
function llenarSelectsProductos() {
  const productos = Inventario.obtenerProductos();
  const opciones = productos
    .map(p => `<option value="${p.id}">${esc(p.nombre)} (${esc(p.sku)}) · stock ${p.stock}</option>`)
    .join("");

  const seleccionado = $("mf-producto").value;
  $("mf-producto").innerHTML = opciones;
  if (seleccionado) $("mf-producto").value = seleccionado;

  const filtroActual = $("movement-filter-product").value;
  $("movement-filter-product").innerHTML =
    `<option value="todos">Todos los productos</option>` +
    productos.map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join("");
  if (filtroActual) $("movement-filter-product").value = filtroActual;

  actualizarAyudaMovimiento();
}

function actualizarAyudaMovimiento() {
  const producto = Inventario.obtenerProducto($("mf-producto").value);
  const tipo = $("mf-tipo").value;
  if (!producto) return;

  $("mf-cantidad-label").textContent = tipo === "ajuste" ? "Stock real contado *" : "Cantidad *";
  $("mf-hint").textContent =
    tipo === "ajuste"
      ? `Stock actual en sistema: ${producto.stock}. Escribe lo que contaste físicamente; la diferencia queda registrada.`
      : `Stock actual: ${producto.stock} unidades.`;
}

function mostrarMovimientos() {
  const filtroProducto = $("movement-filter-product").value || "todos";
  const filtroTipo = $("movement-filter-type").value;

  const lista = Inventario.obtenerMovimientos()
    .filter(m => filtroProducto === "todos" || m.productoId === Number(filtroProducto))
    .filter(m => filtroTipo === "todos" || m.tipo === filtroTipo)
    .slice()
    .reverse();

  $("movements-table").innerHTML = lista.length
    ? lista.map(m => {
        const signo = m.cantidad > 0 && m.tipo !== "salida" ? "+" : m.tipo === "salida" ? "−" : "";
        return `
          <tr>
            <td>${fechaCorta(m.fecha)}</td>
            <td><strong>${esc(m.producto)}</strong><br><span class="mono muted">${esc(m.sku)}</span></td>
            <td><span class="badge mov-${m.tipo}">${m.tipo}</span></td>
            <td class="num">${signo}${Math.abs(m.cantidad)}</td>
            <td class="num">${m.stockAntes} → <strong>${m.stockDespues}</strong></td>
            <td>${esc(m.motivo) || "—"}</td>
            <td class="mono">${esc(m.referencia) || "—"}</td>
          </tr>
        `;
      }).join("")
    : `<tr><td colspan="7" class="admin-empty">Sin movimientos.</td></tr>`;
}

function iniciarMovimientos() {
  $("mf-producto").addEventListener("change", actualizarAyudaMovimiento);
  $("mf-tipo").addEventListener("change", actualizarAyudaMovimiento);
  $("movement-filter-product").addEventListener("change", mostrarMovimientos);
  $("movement-filter-type").addEventListener("change", mostrarMovimientos);

  $("movement-form").addEventListener("submit", async e => {
    e.preventDefault();
    const boton = $("movement-form").querySelector("button[type=submit]");
    boton.disabled = true;
    const resultado = await Inventario.registrarMovimiento({
      productoId: Number($("mf-producto").value),
      tipo: $("mf-tipo").value,
      cantidad: $("mf-cantidad").value,
      motivo: $("mf-motivo").value,
      referencia: $("mf-referencia").value
    });
    boton.disabled = false;

    if (!resultado.ok) {
      aviso($("movement-form-message"), esc(resultado.error), "warning");
      return;
    }

    const m = resultado.movimiento;
    $("mf-cantidad").value = "";
    $("mf-motivo").value = "";
    $("mf-referencia").value = "";
    await refrescarTodo(true);
    aviso(
      $("movement-form-message"),
      `✓ ${esc(m.producto)}: stock ${m.stockAntes} → ${m.stockDespues}.`
    );
  });
}

/* ======================================
   PEDIDOS
   ====================================== */
function mostrarPedidos() {
  const filtro = $("order-admin-filter");
  if (!filtro.options.length) {
    filtro.innerHTML =
      `<option value="todos">Todos los estados</option>` +
      ESTADOS_PEDIDO.map(e => `<option value="${e}">${e}</option>`).join("");
  }

  const texto = $("order-admin-search").value.toLowerCase().trim();
  const estado = filtro.value;

  const lista = Inventario.obtenerPedidos()
    .filter(p => estado === "todos" || p.estado === estado)
    .filter(p => [p.numero, p.cliente.nombre, p.cliente.telefono].join(" ").toLowerCase().includes(texto))
    .slice()
    .reverse();

  $("orders-list").innerHTML = lista.length
    ? lista.map(p => `
        <details class="order-admin">
          <summary>
            <span class="mono"><strong>${esc(p.numero)}</strong></span>
            <span>${fechaCorta(p.fecha)}</span>
            <span>${esc(p.cliente.nombre)}</span>
            <span class="num"><strong>${precio(p.total)}</strong></span>
            <span class="badge ${claseEstado(p.estado)}">${p.estado}</span>
          </summary>

          <div class="order-admin-body">
            <div>
              <h4>Cliente</h4>
              <p>${esc(p.cliente.nombre)}</p>
              <p>${esc(p.cliente.telefono)} · ${esc(p.cliente.correo)}</p>
              <p>${esc(p.cliente.direccion)}, ${esc(p.cliente.ciudad)}</p>
              ${p.cliente.notas ? `<p class="muted">Notas: ${esc(p.cliente.notas)}</p>` : ""}
            </div>
            <div>
              <h4>Productos</h4>
              ${p.productos.map(l => `
                <div class="order-line">
                  <span>${l.cantidad} × ${esc(l.nombre)}</span>
                  <strong>${precio(l.precio * l.cantidad)}</strong>
                </div>
              `).join("")}
            </div>
            <div>
              <h4>Pago</h4>
              <p>${esc(nombreMedio(p.metodoPago))}</p>
              ${p.pagadoEn ? `<p class="muted">Pagado ${fechaCorta(p.pagadoEn)}${p.referenciaPago ? " · Ref: " + esc(p.referenciaPago) : ""}</p>` : ""}
              ${p.estado === "Pendiente de pago" && p.venceEn ? `<p class="muted">Apartado hasta ${fechaCorta(p.venceEn)}</p>` : ""}

              <h4 class="mt">Estado</h4>
              ${p.estado === "Cancelado"
                ? `<p class="muted">Pedido cancelado. Las unidades ya están disponibles otra vez.</p>`
                : `<select class="order-status-select" data-order="${esc(p.numero)}" data-actual="${esc(p.estado)}">
                     <option selected disabled>${p.estado}</option>
                     ${ESTADOS_ADMIN.filter(e => e !== p.estado)
                       .map(e => `<option value="${e}">${e === "Pagado" ? "Pagado (confirmar pago)" : e}</option>`).join("")}
                   </select>
                   <p class="admin-hint">${p.estado === "Pendiente de pago"
                     ? "Revisa el comprobante antes de marcar Pagado: ahí sale la mercancía del inventario."
                     : "Si lo cancelas, las unidades vuelven al inventario."}</p>`}
              <div class="order-history">
                ${(p.historial || []).map(h => `<span>${h.estado} · ${fechaCorta(h.fecha)}</span>`).join("")}
              </div>
            </div>
          </div>
        </details>
      `).join("")
    : `<p class="admin-empty">No hay pedidos con ese filtro.</p>`;
}

function iniciarPedidos() {
  $("order-admin-search").addEventListener("input", mostrarPedidos);
  $("order-admin-filter").addEventListener("change", mostrarPedidos);

  $("orders-list").addEventListener("change", async e => {
    const select = e.target.closest(".order-status-select");
    if (!select) return;

    const numero = select.dataset.order;
    const actual = select.dataset.actual;
    const nuevo = select.value;
    let referencia = "";

    if (nuevo === "Cancelado" &&
        !confirm(`¿Cancelar ${numero}? Las unidades quedan disponibles otra vez y no se puede deshacer.`)) {
      mostrarPedidos();
      return;
    }

    if (actual === "Pendiente de pago" && nuevo !== "Cancelado") {
      const respuesta = prompt(
        `¿Confirmas que recibiste el pago de ${numero}?\n` +
        `Escribe la referencia del comprobante (opcional) y pulsa Aceptar.`,
        ""
      );
      if (respuesta === null) {
        mostrarPedidos();
        return;
      }
      referencia = respuesta;
    }

    select.disabled = true;
    const resultado = await Inventario.cambiarEstadoPedido(numero, nuevo, referencia);
    if (!resultado.ok) alert(resultado.error);
    await refrescarTodo(true);
  });
}

/* ======================================
   EXPORTAR / COPIAS
   ====================================== */
function descargar(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

function aCSV(filas) {
  // Punto y coma: Excel en español lo abre en columnas sin configurar nada
  const celda = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "﻿" + filas.map(f => f.map(celda).join(";")).join("\r\n");
}

function iniciarExportar() {
  const hoy = new Date().toISOString().slice(0, 10);

  document.querySelectorAll("[data-export]").forEach(boton => {
    boton.addEventListener("click", () => {
      const tipo = boton.dataset.export;
      let filas;

      if (tipo === "inventario") {
        filas = [["SKU", "Producto", "Categoría", "Precio", "Costo", "Stock", "Stock mínimo", "Valor a costo", "Activo"]]
          .concat(Inventario.obtenerProductos().map(p => [
            p.sku, p.nombre, p.categoria, p.precio, p.costo || 0, p.stock, p.stockMinimo,
            p.stock * (p.costo || 0), p.activo !== false ? "Sí" : "No"
          ]));
      }
      if (tipo === "movimientos") {
        filas = [["Fecha", "SKU", "Producto", "Tipo", "Cantidad", "Stock antes", "Stock después", "Motivo", "Referencia"]]
          .concat(Inventario.obtenerMovimientos().map(m => [
            fechaCorta(m.fecha), m.sku, m.producto, m.tipo, m.cantidad, m.stockAntes, m.stockDespues, m.motivo, m.referencia
          ]));
      }
      if (tipo === "pedidos") {
        filas = [["Número", "Fecha", "Estado", "Cliente", "Teléfono", "Correo", "Ciudad", "Dirección", "Productos", "Total"]]
          .concat(Inventario.obtenerPedidos().map(p => [
            p.numero, fechaCorta(p.fecha), p.estado, p.cliente.nombre, p.cliente.telefono, p.cliente.correo,
            p.cliente.ciudad, p.cliente.direccion,
            p.productos.map(l => `${l.cantidad} x ${l.nombre}`).join(", "), p.total
          ]));
      }

      descargar(`draxon-${tipo}-${hoy}.csv`, aCSV(filas), "text/csv;charset=utf-8");
    });
  });

  $("backup-download").addEventListener("click", () => {
    descargar(
      `draxon-copia-${hoy}.json`,
      JSON.stringify(Inventario.exportarTodo(), null, 2),
      "application/json"
    );
  });

}

/* ======================================
   INICIO
   ====================================== */
document.addEventListener("DOMContentLoaded", () => {
  iniciarPestanas();
  iniciarProductos();
  iniciarMovimientos();
  iniciarPedidos();
  iniciarExportar();
  iniciarAcceso();
});
