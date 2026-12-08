/* ======================================================
   DRAXON MOTOS - store.js
   CAPA DE DATOS: conexión con Supabase.

   Todo lo que lee o escribe productos, stock, movimientos
   y pedidos pasa por aquí. app.js y admin.js no hablan
   directamente con la base de datos.
   ====================================================== */

/* Estados de un pedido. "Pendiente de pago" aparta el stock;
   "Pagado" lo descuenta. "Recibido" es de pedidos antiguos. */
const ESTADOS_PEDIDO = ["Pendiente de pago", "Recibido", "Pagado", "Enviado", "Entregado", "Cancelado"];

/* Estados que el administrador puede elegir a mano */
const ESTADOS_ADMIN = ["Pagado", "Enviado", "Entregado", "Cancelado"];

/* Busca los datos de un medio de pago (js/config.js) */
function obtenerMedioPago(id) {
  const lista = typeof PAGOS !== "undefined" ? PAGOS : [];
  return lista.find(m => m.id === id) || { id, nombre: id, numero: "", titular: "", instrucciones: "" };
}

/* Productos visibles en la tienda (se llenan con Inventario.cargar()) */
let productos = [];

const Inventario = (() => {

  const configurado =
    typeof SUPABASE_URL === "string" && SUPABASE_URL.startsWith("https://") &&
    typeof SUPABASE_KEY === "string" && !SUPABASE_KEY.startsWith("PEGA-AQUI");

  /* Si se llega desde el enlace de "recuperar contraseña" del correo, la
     dirección trae type=recovery. Se lee antes de crear el cliente,
     porque Supabase limpia la dirección al leer el enlace. */
  const vieneDeRecuperacion = /type=recovery/.test(location.hash + location.search);

  const db = configurado ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  /* Cachés del panel de administración */
  let productosAdmin = [];
  let movimientos = [];
  let pedidos = [];

  /* ---------- utilidades ---------- */
  function exigirConexion() {
    if (!db) {
      throw new Error("Falta configurar Supabase en js/config.js.");
    }
  }

  async function rpc(nombre, parametros = {}) {
    exigirConexion();
    const { data, error } = await db.rpc(nombre, parametros);
    if (error) {
      // Los mensajes de la base de datos ya vienen en español
      throw new Error(error.message || "Error de conexión con la base de datos.");
    }
    return data;
  }

  function mapearProducto(p) {
    return {
      id: Number(p.id),
      sku: p.sku,
      nombre: p.nombre,
      categoria: p.categoria,
      precio: p.precio,
      costo: p.costo ?? 0,
      imagen: p.imagen,
      descripcion: p.descripcion,
      stock: p.stock,
      reservado: p.reservado ?? 0,
      stockMinimo: p.stock_minimo ?? 0,
      destacado: p.destacado,
      activo: p.activo ?? true
    };
  }

  function mapearMovimiento(m) {
    return {
      id: Number(m.id),
      fecha: m.fecha,
      productoId: Number(m.producto_id),
      producto: m.producto,
      sku: m.sku,
      tipo: m.tipo,
      cantidad: m.cantidad,
      stockAntes: m.stock_antes,
      stockDespues: m.stock_despues,
      motivo: m.motivo,
      referencia: m.referencia
    };
  }

  /* ======================================
     TIENDA
     ====================================== */

  /* Carga los productos visibles. Se llama al abrir cada página. */
  async function cargar() {
    const data = await rpc("listar_productos");
    productos = (data || []).map(mapearProducto);
    return productos;
  }

  function obtenerCategorias() {
    return [...new Set(productos.map(p => p.categoria))].sort((a, b) => a.localeCompare(b, "es"));
  }

  /* Crea el pedido. La base de datos valida stock y precios
     y descuenta el inventario en una sola operación. */
  async function crearPedido({ cliente, items, metodoPago }) {
    return await rpc("crear_pedido", {
      p_cliente: cliente,
      p_items: items.map(i => ({ id: i.id, nombre: i.nombre, cantidad: i.cantidad })),
      p_metodo_pago: metodoPago
    }); // { ok, pedido } o { ok: false, errores }
  }

  /* Devuelve el pedido solo si el teléfono coincide (o null) */
  async function consultarPedido(numero, telefono) {
    return await rpc("consultar_pedido", { p_numero: numero, p_telefono: telefono });
  }

  /* ======================================
     ADMINISTRACIÓN
     ====================================== */
  async function iniciarSesion(correo, clave) {
    exigirConexion();
    const { error } = await db.auth.signInWithPassword({ email: correo, password: clave });
    if (error) throw new Error("Correo o contraseña incorrectos.");
    return await esAdmin();
  }

  /* Envía al correo un enlace para crear una contraseña nueva.
     Por seguridad no dice si el correo existe o no. */
  async function enviarRecuperacion(correo) {
    exigirConexion();
    const destino = location.origin + location.pathname;
    const { error } = await db.auth.resetPasswordForEmail(correo, { redirectTo: destino });
    if (error) {
      if (/rate|limit|seconds/i.test(error.message)) {
        throw new Error("Ya se envió un enlace hace poco. Espera unos minutos y vuelve a intentar.");
      }
      throw new Error("No se pudo enviar el correo. Intenta de nuevo en unos minutos.");
    }
  }

  /* Guarda la contraseña nueva (solo funciona con la sesión del enlace) */
  async function cambiarClave(nueva) {
    exigirConexion();
    const { error } = await db.auth.updateUser({ password: nueva });
    if (error) {
      if (/different|same/i.test(error.message)) throw new Error("La contraseña nueva debe ser distinta a la anterior.");
      if (/weak|short|characters/i.test(error.message)) throw new Error("La contraseña es muy débil. Usa al menos 8 caracteres con letras y números.");
      throw new Error("El enlace venció o ya se usó. Pide uno nuevo.");
    }
  }

  /* Avisa cuando Supabase detecta que se abrió un enlace de recuperación */
  function alRecuperar(callback) {
    if (!db) return;
    db.auth.onAuthStateChange(evento => {
      if (evento === "PASSWORD_RECOVERY") callback();
    });
  }

  async function cerrarSesion() {
    if (db) await db.auth.signOut();
  }

  async function haySesion() {
    if (!db) return false;
    const { data } = await db.auth.getSession();
    return Boolean(data.session);
  }

  async function esAdmin() {
    try {
      return Boolean(await rpc("es_admin"));
    } catch {
      return false;
    }
  }

  /* Trae todo lo que muestra el panel */
  async function adminCargar() {
    const [prods, movs, peds] = await Promise.all([
      rpc("admin_listar_productos"),
      rpc("admin_listar_movimientos", { p_limite: 1000 }),
      rpc("admin_listar_pedidos", { p_limite: 1000 })
    ]);
    productosAdmin = (prods || []).map(mapearProducto);
    movimientos = (movs || []).map(mapearMovimiento).reverse(); // del más antiguo al más reciente
    pedidos = (peds || []).slice().reverse();
  }

  async function guardarProducto(datos) {
    try {
      const data = await rpc("admin_guardar_producto", { p: datos });
      return { ok: true, producto: mapearProducto(data) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function registrarMovimiento({ productoId, tipo, cantidad, motivo = "", referencia = "" }) {
    try {
      const m = await rpc("admin_registrar_movimiento", {
        p_producto: Number(productoId),
        p_tipo: tipo,
        p_cantidad: Math.floor(Number(cantidad)),
        p_motivo: motivo,
        p_referencia: referencia
      });
      const producto = productosAdmin.find(p => p.id === Number(productoId));
      return {
        ok: true,
        movimiento: {
          ...mapearMovimiento(m),
          producto: producto ? producto.nombre : "",
          sku: producto ? producto.sku : ""
        }
      };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function cambiarEstadoPedido(numero, estado, referenciaPago = "") {
    try {
      const pedido = await rpc("admin_cambiar_estado_pedido", {
        p_numero: numero,
        p_estado: estado,
        p_referencia_pago: referenciaPago
      });
      return { ok: true, pedido };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function exportarTodo() {
    return {
      version: 2,
      exportado: new Date().toISOString(),
      inventario: productosAdmin,
      movimientos,
      pedidos
    };
  }

  return {
    configurado,
    // tienda
    cargar,
    obtenerCategorias,
    crearPedido,
    consultarPedido,
    // administración
    iniciarSesion,
    enviarRecuperacion,
    cambiarClave,
    alRecuperar,
    vieneDeRecuperacion,
    cerrarSesion,
    haySesion,
    esAdmin,
    adminCargar,
    obtenerProductos: () => productosAdmin,
    obtenerProducto: id => productosAdmin.find(p => p.id === Number(id)),
    obtenerMovimientos: () => movimientos,
    obtenerPedidos: () => pedidos,
    guardarProducto,
    registrarMovimiento,
    cambiarEstadoPedido,
    exportarTodo,
    // contabilidad y nómina (js/contable.js)
    rpc
  };
})();
