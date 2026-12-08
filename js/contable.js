/* ======================================================
   DRAXON MOTOS - contable.js
   Pestañas Facturación, Nómina y Contabilidad del panel.
   Datos en Supabase (supabase/05-contabilidad-y-nomina.sql).
   Depende de: store.js (Inventario.rpc), parametros.js,
   puc.js y nomina.js. Va DESPUÉS de admin.js.
   ====================================================== */

(() => {

  /* =========================
     UTILIDADES (propias, para no chocar con admin.js)
     ========================= */
  const el = id => document.getElementById(id);
  const rpc = (nombre, parametros) => Inventario.rpc(nombre, parametros);

  const pesos = valor => new Intl.NumberFormat("es-CO", {
    style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(Math.round(Number(valor) || 0));

  const limpiar = texto => String(texto ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const fechaLocal = f => f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0");
  const hoy = () => fechaLocal(new Date());
  const mesActual = () => hoy().slice(0, 7);
  const ultimoDia = periodo => { const [a, m] = periodo.split("-").map(Number); return fechaLocal(new Date(a, m, 0)); };

  function mensaje(contenedor, texto, tipo = "success") {
    contenedor.innerHTML = `<div class="draxon-alert draxon-alert-${tipo}">${limpiar(texto)}</div>`;
    clearTimeout(contenedor._t);
    contenedor._t = setTimeout(() => (contenedor.innerHTML = ""), 5000);
  }

  function bajarCSV(nombre, filas) {
    const csv = filas.map(f => f.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(";")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const datosDe = form => Object.fromEntries(new FormData(form).entries());
  const nombreCuenta = c => (buscarCuenta(c) || { nombre: "(no está en el PUC)" }).nombre;

  /* =========================
     ESTADO
     ========================= */
  let datos = { config: {}, empleados: [], facturas: [], liquidaciones: [] };
  let asientos = [];
  let compras = [];
  let proveedores = [];
  let cargado = false;
  let reporte = "diario";

  async function cargarTodo() {
    try {
      datos = await rpc("admin_cont_cargar");
      cargado = true;
      await cargarAsientos();
      try {
        compras = await rpc("admin_cont_listar_compras");
      } catch (error) {
        compras = [];
        mensaje(el("cont-compra-msg"), "Falta correr supabase/06-compras-a-proveedores.sql en Supabase.", "warning");
      }
      try {
        proveedores = await rpc("admin_cont_listar_proveedores");
      } catch (error) {
        proveedores = [];
        mensaje(el("cont-proveedor-msg"), "Falta correr supabase/07-proveedores-y-pagos.sql en Supabase.", "warning");
      }
      pintarTodo();
    } catch (error) {
      const texto = /admin_cont_cargar/.test(error.message)
        ? "Falta correr supabase/05-contabilidad-y-nomina.sql en Supabase."
        : error.message;
      ["cont-factura-msg", "cont-empleado-msg", "cont-asiento-msg"].forEach(id => mensaje(el(id), texto, "warning"));
    }
  }

  async function cargarAsientos() {
    const mes = el("cont-mes").value || mesActual();
    const desde = el("cont-acumulado").checked ? mes.slice(0, 4) + "-01-01" : mes + "-01";
    asientos = await rpc("admin_cont_asientos", { p_desde: desde, p_hasta: ultimoDia(mes) });
  }

  function pintarTodo() {
    pintarFacturas();
    pintarEmpleados();
    pintarLiquidaciones();
    pintarKpis();
    pintarReporte();
    pintarEmpresa();
    pintarCompras();
    pintarProveedores();
    if (!cuerpoCompra.children.length && Inventario.obtenerProductos().length) { agregarItemCompra(); calcularCompra(); }
  }

  // Carga al abrir por primera vez una de las pestañas, y con "↻ Actualizar"
  document.querySelectorAll(".admin-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      if (["facturacion", "nomina", "contabilidad"].includes(tab.dataset.tab) && !cargado) cargarTodo();
    });
  });
  el("admin-refresh").addEventListener("click", () => { if (cargado) cargarTodo(); });

  /* =========================
     FACTURACIÓN (mostrador)
     ========================= */
  const formFactura = el("cont-form-factura");
  const cuerpoItems = el("cont-items");

  const cuentaPorPago = {
    "Contado-Efectivo": "110505",
    "Contado-Transferencia": "111010",
    "Contado-Tarjeta": "111005",
    "Credito": "130505"
  };

  function agregarItem() {
    const lineas = Object.entries(PARAMETROS.lineasNegocio)
      .map(([k, v]) => `<option value="${k}">${limpiar(v.nombre)}</option>`).join("");
    const impuestos = Object.entries(PARAMETROS.impuestos)
      .map(([k, v]) => `<option value="${k}">${limpiar(v.nombre)}</option>`).join("");
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><select class="i-linea">${lineas}</select></td>
      <td><input type="text" class="i-desc" placeholder="Guantes, lavado full, café..."></td>
      <td><input type="number" class="i-cant" value="1" min="0.01" step="0.01"></td>
      <td><input type="number" class="i-precio" value="0" min="0" step="1"></td>
      <td><select class="i-imp">${impuestos}</select></td>
      <td class="num i-total">$ 0</td>
      <td><button type="button" class="admin-mini cont-quitar" title="Quitar">✕</button></td>`;
    const sugerir = () => {
      tr.querySelector(".i-imp").value = PARAMETROS.lineasNegocio[tr.querySelector(".i-linea").value].impuesto;
    };
    tr.querySelector(".i-linea").addEventListener("change", () => { sugerir(); calcularFactura(); });
    sugerir();
    cuerpoItems.appendChild(tr);
  }

  function leerItems() {
    return [...cuerpoItems.querySelectorAll("tr")].map(tr => {
      const cantidad = Number(tr.querySelector(".i-cant").value) || 0;
      const precio = Number(tr.querySelector(".i-precio").value) || 0;
      const impuesto = tr.querySelector(".i-imp").value;
      const base = Math.round(cantidad * precio);
      const valorImpuesto = Math.round(base * PARAMETROS.impuestos[impuesto].tasa);
      return {
        linea: tr.querySelector(".i-linea").value,
        descripcion: tr.querySelector(".i-desc").value.trim(),
        cantidad, precio, impuesto, base, valorImpuesto, total: base + valorImpuesto, fila: tr
      };
    });
  }

  function totalesDe(items) {
    const subtotal = items.reduce((s, i) => s + i.base, 0);
    const porImpuesto = {};
    items.forEach(i => { if (i.valorImpuesto > 0) porImpuesto[i.impuesto] = (porImpuesto[i.impuesto] || 0) + i.valorImpuesto; });
    const impuestos = Object.values(porImpuesto).reduce((s, v) => s + v, 0);
    return { subtotal, porImpuesto, impuestos, total: subtotal + impuestos };
  }

  function calcularFactura() {
    const items = leerItems();
    items.forEach(i => (i.fila.querySelector(".i-total").textContent = pesos(i.total)));
    const t = totalesDe(items);
    el("cont-totales").innerHTML = `
      <div><span>Subtotal</span><strong>${pesos(t.subtotal)}</strong></div>
      ${Object.entries(t.porImpuesto).map(([k, v]) =>
        `<div><span>${limpiar(PARAMETROS.impuestos[k].nombre)}</span><strong>${pesos(v)}</strong></div>`).join("")}
      <div class="cont-gran-total"><span>Total</span><strong>${pesos(t.total)}</strong></div>`;
  }

  el("cont-agregar-item").addEventListener("click", () => { agregarItem(); calcularFactura(); });
  cuerpoItems.addEventListener("input", calcularFactura);
  cuerpoItems.addEventListener("change", calcularFactura);
  cuerpoItems.addEventListener("click", e => {
    if (!e.target.matches(".cont-quitar")) return;
    e.target.closest("tr").remove();
    if (!cuerpoItems.children.length) agregarItem();
    calcularFactura();
  });

  formFactura.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formFactura);
    const items = leerItems().filter(i => i.descripcion && i.base > 0);
    if (!items.length) return mensaje(el("cont-factura-msg"), "Agrega al menos un ítem con descripción y precio.", "warning");

    // Precios sospechosos (ej. escribir 6 en vez de 6000)
    const raros = items.filter(i => i.precio < 500);
    if (raros.length && !confirm("Revisa el precio: " + raros.map(i => i.descripcion + " a " + pesos(i.precio)).join(", ") +
        ".\n¿De verdad es ese valor? (Escribe el precio completo, sin puntos: 60000)")) return;

    const t = totalesDe(items);
    const lineas = [{ cuenta: cuentaPorPago[d.formaPago], detalle: "Cobro venta mostrador", debito: t.total, credito: 0 }];
    const porIngreso = {};
    items.forEach(i => {
      const cuenta = PARAMETROS.lineasNegocio[i.linea].cuenta;
      porIngreso[cuenta] = (porIngreso[cuenta] || 0) + i.base;
    });
    Object.entries(porIngreso).forEach(([cuenta, valor]) =>
      lineas.push({ cuenta, detalle: "Ingreso " + nombreCuenta(cuenta), debito: 0, credito: valor }));
    Object.entries(t.porImpuesto).forEach(([imp, valor]) =>
      lineas.push({ cuenta: PARAMETROS.impuestos[imp].cuenta, detalle: PARAMETROS.impuestos[imp].nombre, debito: 0, credito: valor }));

    const boton = formFactura.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      const factura = await rpc("admin_cont_guardar_factura", {
        p: {
          fecha: d.fecha,
          formaPago: d.formaPago,
          cliente: {
            tipoDoc: d.clienteTipoDoc,
            doc: d.clienteDoc || "222222222222",
            nombre: d.clienteNombre || "Consumidor final",
            correo: d.clienteCorreo
          },
          items: items.map(({ fila, ...resto }) => resto),
          subtotal: t.subtotal, impuestos: t.impuestos, total: t.total,
          lineas
        }
      });
      formFactura.reset();
      formFactura.elements.fecha.value = hoy();
      cuerpoItems.innerHTML = "";
      agregarItem();
      calcularFactura();
      mensaje(el("cont-factura-msg"), "Venta " + factura.numero + " guardada y contabilizada.");
      await cargarTodo();
    } catch (error) {
      mensaje(el("cont-factura-msg"), error.message, "warning");
    } finally {
      boton.disabled = false;
    }
  });

  function pintarFacturas() {
    const texto = el("cont-buscar-factura").value.trim().toLowerCase();
    const filtro = el("cont-filtro-factura").value;
    const lista = datos.facturas.filter(f => {
      if (filtro === "pendiente" && (f.cufe || f.estado === "Anulada")) return false;
      if (["mostrador", "online"].includes(filtro) && f.origen !== filtro) return false;
      return !texto || (f.numero + " " + (f.cliente?.nombre || "")).toLowerCase().includes(texto);
    });

    el("cont-tabla-facturas").innerHTML = lista.map(f => {
      let dian = f.cufe
        ? `<span class="badge in" title="${limpiar(f.cufe)}">Emitida</span>`
        : `<span class="badge low">Sin CUFE</span>`;
      if (f.estado === "Anulada") dian = `<span class="badge out">Anulada</span>`;
      return `
        <tr>
          <td class="mono">${limpiar(f.numero)}</td>
          <td>${limpiar(f.fecha)}</td>
          <td>${f.origen === "online" ? "Tienda online" : "Mostrador"}</td>
          <td>${limpiar(f.cliente?.nombre || "")}</td>
          <td class="num">${pesos(f.subtotal)}</td>
          <td class="num">${pesos(f.impuestos)}</td>
          <td class="num"><strong>${pesos(f.total)}</strong></td>
          <td>${dian}</td>
          <td class="actions">
            <button class="admin-mini" data-cufe="${f.id}">${f.cufe ? "Ver CUFE" : "Pegar CUFE"}</button>
            ${f.origen === "mostrador" && !f.cufe ? `<button class="admin-mini" data-borrar-factura="${f.id}">Eliminar</button>` : ""}
          </td>
        </tr>`;
    }).join("") || `<tr><td colspan="9" class="admin-empty">No hay ventas registradas.</td></tr>`;
  }

  el("cont-buscar-factura").addEventListener("input", pintarFacturas);
  el("cont-filtro-factura").addEventListener("change", pintarFacturas);

  el("cont-tabla-facturas").addEventListener("click", async e => {
    const btnCufe = e.target.closest("[data-cufe]");
    const btnBorrar = e.target.closest("[data-borrar-factura]");
    try {
      if (btnCufe) {
        const f = datos.facturas.find(x => String(x.id) === btnCufe.dataset.cufe);
        const codigo = prompt("CUFE de " + f.numero + " (cópialo de la DIAN):", f.cufe || "");
        if (codigo === null) return;
        await rpc("admin_cont_registrar_codigo", { p_tipo: "factura", p_id: f.id, p_codigo: codigo });
        await cargarTodo();
      }
      if (btnBorrar) {
        const f = datos.facturas.find(x => String(x.id) === btnBorrar.dataset.borrarFactura);
        if (!confirm("¿Eliminar la venta " + f.numero + " y su asiento contable?")) return;
        await rpc("admin_cont_eliminar", { p_tipo: "factura", p_id: f.id });
        await cargarTodo();
      }
    } catch (error) {
      alert(error.message);
    }
  });

  el("cont-csv-facturas").addEventListener("click", () => {
    const filas = [["Número", "Fecha", "Origen", "Forma de pago", "Tipo doc", "Documento", "Cliente", "Correo", "Subtotal", "Impuestos", "Total", "Estado", "CUFE"]];
    datos.facturas.forEach(f => filas.push([
      f.numero, f.fecha, f.origen, f.forma_pago, f.cliente?.tipoDoc || "", f.cliente?.doc || "",
      f.cliente?.nombre || "", f.cliente?.correo || "", f.subtotal, f.impuestos, f.total, f.estado, f.cufe
    ]));
    bajarCSV("draxon-ventas-" + hoy() + ".csv", filas);
  });

  /* =========================
     NÓMINA: EMPLEADOS
     ========================= */
  const formEmpleado = el("cont-form-empleado");

  formEmpleado.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formEmpleado);
    d.id = d.idEmpleado;
    delete d.idEmpleado;
    d.salario = Number(d.salario);
    if (d.salario < PARAMETROS.smmlv && d.contrato !== "Aprendizaje" &&
        !confirm("El salario es menor al mínimo (" + pesos(PARAMETROS.smmlv) + "). ¿Es medio tiempo o similar?")) return;
    try {
      await rpc("admin_cont_guardar_empleado", { p: d });
      formEmpleado.reset();
      mensaje(el("cont-empleado-msg"), "Empleado guardado.");
      await cargarTodo();
    } catch (error) {
      mensaje(el("cont-empleado-msg"), error.message, "warning");
    }
  });

  formEmpleado.addEventListener("reset", () => setTimeout(() => {
    formEmpleado.elements.idEmpleado.value = "";
    el("cont-titulo-empleado").textContent = "Nuevo empleado";
  }, 0));

  function pintarEmpleados() {
    el("cont-tabla-empleados").innerHTML = datos.empleados.map(emp => `
      <tr>
        <td>${limpiar(emp.nombre)}</td>
        <td>${limpiar(emp.documento)}</td>
        <td>${limpiar(emp.cargo)}</td>
        <td class="num">${pesos(emp.salario)}</td>
        <td>${limpiar(emp.riesgo_arl)}</td>
        <td class="actions">
          <button class="admin-mini" data-editar="${emp.id}">Editar</button>
          <button class="admin-mini" data-retirar="${emp.id}">Retirar</button>
        </td>
      </tr>`).join("") || `<tr><td colspan="6" class="admin-empty">Aún no hay empleados.</td></tr>`;

    el("cont-select-empleado").innerHTML = datos.empleados
      .map(emp => `<option value="${emp.id}">${limpiar(emp.nombre)}</option>`).join("");
  }

  el("cont-tabla-empleados").addEventListener("click", async e => {
    const editar = e.target.closest("[data-editar]");
    const retirar = e.target.closest("[data-retirar]");
    if (editar) {
      const emp = datos.empleados.find(x => String(x.id) === editar.dataset.editar);
      const f = formEmpleado.elements;
      f.idEmpleado.value = emp.id;
      ["nombre", "documento", "cargo", "salario", "contrato", "eps", "pension", "caja", "cuenta"]
        .forEach(k => (f[k].value = emp[k] ?? ""));
      f.ingreso.value = emp.ingreso || "";
      f.riesgoArl.value = emp.riesgo_arl;
      el("cont-titulo-empleado").textContent = "Editar: " + emp.nombre;
      formEmpleado.scrollIntoView({ behavior: "smooth" });
    }
    if (retirar) {
      const emp = datos.empleados.find(x => String(x.id) === retirar.dataset.retirar);
      if (!confirm("¿Retirar a " + emp.nombre + "? Su historial de nómina se conserva.")) return;
      try {
        await rpc("admin_cont_retirar_empleado", { p_id: emp.id });
        await cargarTodo();
      } catch (error) {
        alert(error.message);
      }
    }
  });

  /* =========================
     NÓMINA: LIQUIDACIÓN
     ========================= */
  const formLiq = el("cont-form-liquidacion");

  function empleadoParaCalculo(emp) {
    return { salario: emp.salario, riesgoArl: emp.riesgo_arl };
  }

  function calcularActual() {
    const d = datosDe(formLiq);
    const emp = datos.empleados.find(x => String(x.id) === d.empleadoId);
    if (!emp) { mensaje(el("cont-liquidacion-msg"), "Primero registra un empleado.", "warning"); return null; }
    return { d, emp, calculo: liquidarNomina(empleadoParaCalculo(emp), d, datos.config || {}) };
  }

  function desprendible(nombre, periodo, c) {
    const fila = (txt, val) => val ? `<tr><td>${txt}</td><td class="num">${pesos(val)}</td></tr>` : "";
    return `
      <div class="cont-desprendible">
        <h3>${limpiar(nombre)} · ${limpiar(periodo)} <span class="muted">(valor hora ${pesos(c.valorHora)}, IBC ${pesos(c.ibc)})</span></h3>
        <div class="cont-columnas">
          <table class="admin-table">
            <thead><tr><th colspan="2">Devengado</th></tr></thead>
            <tbody>
              ${fila("Básico (" + c.dias + " días)", c.basico)}
              ${fila("Extras diurnas", c.extras.hed)}
              ${fila("Extras nocturnas", c.extras.hen)}
              ${fila("Recargo nocturno", c.extras.rn)}
              ${fila("Recargo dominical/festivo", c.extras.hdf)}
              ${fila("Extra diurna dom./fest.", c.extras.heddf)}
              ${fila("Extra nocturna dom./fest.", c.extras.hendf)}
              ${fila("Comisiones", c.comisiones)}
              ${fila("Auxilio de transporte", c.auxilio)}
              ${fila("Bonificación no salarial", c.noSalarial)}
              <tr class="cont-total"><td>Total devengado</td><td class="num">${pesos(c.totalDevengado)}</td></tr>
            </tbody>
          </table>
          <table class="admin-table">
            <thead><tr><th colspan="2">Deducciones</th></tr></thead>
            <tbody>
              ${fila("Salud 4 %", c.deducciones.salud)}
              ${fila("Pensión 4 %", c.deducciones.pension)}
              ${fila("Fondo de Solidaridad", c.deducciones.solidaridad)}
              ${fila("Otras deducciones", c.deducciones.otras)}
              <tr class="cont-total"><td>Total deducciones</td><td class="num">${pesos(c.totalDeducciones)}</td></tr>
              <tr class="cont-total cont-destacado"><td>NETO A PAGAR</td><td class="num">${pesos(c.neto)}</td></tr>
            </tbody>
          </table>
          <table class="admin-table">
            <thead><tr><th colspan="2">A cargo de la empresa</th></tr></thead>
            <tbody>
              ${fila("Salud 8,5 %", c.aportes.salud)}
              ${fila("Pensión 12 %", c.aportes.pension)}
              ${fila("ARL " + (c.tasaArl * 100).toFixed(3) + " %", c.aportes.arl)}
              ${fila("Caja 4 %", c.aportes.caja)}
              ${fila("ICBF 3 %", c.aportes.icbf)}
              ${fila("SENA 2 %", c.aportes.sena)}
              ${fila("Prov. cesantías", c.provisiones.cesantias)}
              ${fila("Prov. intereses cesantías", c.provisiones.intereses)}
              ${fila("Prov. prima", c.provisiones.prima)}
              ${fila("Prov. vacaciones", c.provisiones.vacaciones)}
              <tr class="cont-total cont-destacado"><td>COSTO TOTAL EMPRESA</td><td class="num">${pesos(c.costoEmpresa)}</td></tr>
            </tbody>
          </table>
        </div>
        ${c.exonerada ? `<p class="admin-hint">Empresa exonerada de salud empleador, ICBF y SENA (art. 114-1 E.T.).</p>` : ""}
      </div>`;
  }

  el("cont-previsualizar").addEventListener("click", () => {
    const r = calcularActual();
    if (r) el("cont-desprendible").innerHTML = desprendible(r.emp.nombre, r.d.periodo, r.calculo);
  });

  formLiq.addEventListener("submit", async e => {
    e.preventDefault();
    const r = calcularActual();
    if (!r) return;
    const { d, emp, calculo } = r;

    const previa = datos.liquidaciones.find(l => l.periodo === d.periodo && String(l.empleado_id) === d.empleadoId);
    if (previa && !confirm("Ya existe la nómina de " + emp.nombre + " para " + d.periodo + ". ¿Reemplazarla?")) return;

    try {
      await rpc("admin_cont_guardar_liquidacion", {
        p: {
          periodo: d.periodo,
          empleadoId: emp.id,
          empleado: { nombre: emp.nombre, documento: emp.documento, salario: emp.salario, cargo: emp.cargo },
          novedades: d,
          calculo,
          lineas: asientoNomina(calculo, emp.nombre)
        }
      });
      el("cont-desprendible").innerHTML = desprendible(emp.nombre, d.periodo, calculo);
      mensaje(el("cont-liquidacion-msg"), "Nómina guardada y contabilizada.");
      await cargarTodo();
    } catch (error) {
      mensaje(el("cont-liquidacion-msg"), error.message, "warning");
    }
  });

  function pintarLiquidaciones() {
    el("cont-tabla-liquidaciones").innerHTML = datos.liquidaciones.map(l => `
      <tr>
        <td>${limpiar(l.periodo)}</td>
        <td>${limpiar(l.empleado?.nombre)}</td>
        <td class="num">${pesos(l.calculo.totalDevengado)}</td>
        <td class="num">${pesos(l.calculo.totalDeducciones)}</td>
        <td class="num"><strong>${pesos(l.calculo.neto)}</strong></td>
        <td class="num">${pesos(l.calculo.costoEmpresa)}</td>
        <td>${l.cune ? `<span class="badge in" title="${limpiar(l.cune)}">Transmitida</span>` : `<span class="badge low">Sin CUNE</span>`}</td>
        <td class="actions">
          <button class="admin-mini" data-ver="${l.id}">Ver</button>
          <button class="admin-mini" data-cune="${l.id}">${l.cune ? "Ver CUNE" : "Pegar CUNE"}</button>
          ${l.cune ? "" : `<button class="admin-mini" data-borrar-liq="${l.id}">Eliminar</button>`}
        </td>
      </tr>`).join("") || `<tr><td colspan="8" class="admin-empty">Aún no hay liquidaciones.</td></tr>`;
  }

  el("cont-tabla-liquidaciones").addEventListener("click", async e => {
    const boton = e.target.closest("[data-ver], [data-cune], [data-borrar-liq]");
    if (!boton) return;
    const id = boton.dataset.ver || boton.dataset.cune || boton.dataset.borrarLiq;
    const l = datos.liquidaciones.find(x => String(x.id) === id);
    try {
      if (boton.dataset.ver) {
        abrirSubpagina("liquidar");
        el("cont-desprendible").innerHTML = desprendible(l.empleado?.nombre, l.periodo, l.calculo);
        el("cont-desprendible").scrollIntoView({ behavior: "smooth" });
      }
      if (boton.dataset.cune) {
        const codigo = prompt("CUNE de la nómina de " + l.empleado?.nombre + " (" + l.periodo + "):", l.cune || "");
        if (codigo === null) return;
        await rpc("admin_cont_registrar_codigo", { p_tipo: "liquidacion", p_id: l.id, p_codigo: codigo });
        await cargarTodo();
      }
      if (boton.dataset.borrarLiq) {
        if (!confirm("¿Eliminar esta liquidación y su asiento?")) return;
        await rpc("admin_cont_eliminar", { p_tipo: "liquidacion", p_id: l.id });
        await cargarTodo();
      }
    } catch (error) {
      alert(error.message);
    }
  });

  el("cont-csv-nomina").addEventListener("click", () => {
    const filas = [["Periodo", "Empleado", "Cédula", "Días", "Básico", "Extras y recargos", "Comisiones", "Auxilio transporte", "No salarial", "Total devengado", "IBC", "Salud trab.", "Pensión trab.", "FSP", "Otras deducciones", "Neto", "Salud emp.", "Pensión emp.", "ARL", "Caja", "ICBF", "SENA", "Cesantías", "Int. cesantías", "Prima", "Vacaciones", "Costo empresa", "CUNE"]];
    datos.liquidaciones.forEach(l => {
      const c = l.calculo;
      filas.push([l.periodo, l.empleado?.nombre, l.empleado?.documento, c.dias, c.basico, c.totalExtras, c.comisiones, c.auxilio, c.noSalarial, c.totalDevengado, c.ibc,
        c.deducciones.salud, c.deducciones.pension, c.deducciones.solidaridad, c.deducciones.otras, c.neto,
        c.aportes.salud, c.aportes.pension, c.aportes.arl, c.aportes.caja, c.aportes.icbf, c.aportes.sena,
        c.provisiones.cesantias, c.provisiones.intereses, c.provisiones.prima, c.provisiones.vacaciones, c.costoEmpresa, l.cune]);
    });
    bajarCSV("draxon-nomina-" + hoy() + ".csv", filas);
  });

  /* =========================
     CONTABILIDAD: REPORTES
     ========================= */
  function saldos() {
    const s = {};
    asientos.forEach(a => (a.lineas || []).forEach(l => {
      s[l.cuenta] = s[l.cuenta] || { debito: 0, credito: 0 };
      s[l.cuenta].debito += Number(l.debito);
      s[l.cuenta].credito += Number(l.credito);
    }));
    return s;
  }

  function resultados() {
    const s = saldos();
    let ingresos = 0, costos = 0, gastos = 0;
    Object.entries(s).forEach(([c, v]) => {
      if (c.startsWith("4")) ingresos += v.credito - v.debito;
      if (c.startsWith("5")) gastos += v.debito - v.credito;
      if (c.startsWith("6")) costos += v.debito - v.credito;
    });
    return { s, ingresos, costos, gastos, utilidad: ingresos - costos - gastos };
  }

  function pintarKpis() {
    const r = resultados();
    const sinCufe = datos.facturas.filter(f => !f.cufe && f.estado !== "Anulada").length;
    const sinCune = datos.liquidaciones.filter(l => !l.cune).length;
    const periodo = el("cont-acumulado").checked ? "en el año" : "del mes";
    el("cont-kpis").innerHTML = `
      <div class="kpi"><span>Ingresos ${periodo}</span><strong>${pesos(r.ingresos)}</strong></div>
      <div class="kpi"><span>Costos y gastos ${periodo}</span><strong>${pesos(r.costos + r.gastos)}</strong></div>
      <div class="kpi"><span>Utilidad ${periodo}</span><strong class="${r.utilidad < 0 ? "cont-negativo" : ""}">${pesos(r.utilidad)}</strong></div>
      <div class="kpi"><span>Pendientes DIAN</span><strong>${sinCufe + sinCune}</strong><span>${sinCufe} sin CUFE · ${sinCune} sin CUNE</span></div>`;

    const porPagar = proveedores.reduce((s, p) => s + Math.max(0, Number(p.credito) - Number(p.pagado)), 0);
    const conSaldo = proveedores.filter(p => Number(p.credito) - Number(p.pagado) > 0);
    const item = (n, texto, pagina) => `<li><strong>${n}</strong> ${texto} <button class="admin-mini" data-ir="${pagina}">Ver</button></li>`;
    el("cont-pendientes").innerHTML = `<ul class="cont-lista">
      ${item(sinCufe, "ventas sin CUFE (emitir en la DIAN el mismo día).", "ventas")}
      ${item(sinCune, "nóminas sin CUNE (transmitir los 10 primeros días del mes siguiente).", "liquidaciones")}
      ${item(pesos(porPagar), "por pagar a " + conSaldo.length + " proveedor(es).", "proveedores")}
    </ul>`;
  }

  function pintarReporte() {
    const destino = el("cont-reporte");

    if (reporte === "diario") {
      const filas = asientos.map(a => `
        <tr class="cont-cab"><td colspan="4">${limpiar(a.fecha)} · ${limpiar(a.descripcion)} <span class="badge muted">${limpiar(a.origen)}</span>
          ${a.origen === "manual" ? `<button class="admin-mini" data-borrar-asiento="${a.id}">Eliminar</button>` : ""}</td></tr>
        ${(a.lineas || []).map(l => `<tr><td>${limpiar(l.cuenta)} ${limpiar(nombreCuenta(l.cuenta))}</td><td>${limpiar(l.detalle)}</td>
          <td class="num">${Number(l.debito) ? pesos(l.debito) : ""}</td><td class="num">${Number(l.credito) ? pesos(l.credito) : ""}</td></tr>`).join("")}
      `).join("");
      destino.innerHTML = `<table class="admin-table"><thead><tr><th>Cuenta</th><th>Detalle</th><th class="num">Débito</th><th class="num">Crédito</th></tr></thead>
        <tbody>${filas || `<tr><td colspan="4" class="admin-empty">Sin movimientos en el periodo.</td></tr>`}</tbody></table>`;
    }

    if (reporte === "balance") {
      const s = saldos();
      let td = 0, tc = 0;
      const filas = Object.keys(s).sort().map(c => {
        td += s[c].debito; tc += s[c].credito;
        const saldo = s[c].debito - s[c].credito;
        return `<tr><td>${limpiar(c)}</td><td>${limpiar(nombreCuenta(c))}</td><td class="num">${pesos(s[c].debito)}</td>
          <td class="num">${pesos(s[c].credito)}</td><td class="num ${saldo < 0 ? "cont-negativo" : ""}">${pesos(saldo)}</td></tr>`;
      }).join("");
      destino.innerHTML = `<table class="admin-table"><thead><tr><th>Cuenta</th><th>Nombre</th><th class="num">Débitos</th><th class="num">Créditos</th><th class="num">Saldo (D − C)</th></tr></thead>
        <tbody>${filas || `<tr><td colspan="5" class="admin-empty">Sin movimientos en el periodo.</td></tr>`}
        <tr class="cont-total"><td colspan="2">Sumas iguales</td><td class="num">${pesos(td)}</td><td class="num">${pesos(tc)}</td><td></td></tr></tbody></table>`;
    }

    if (reporte === "resultados") {
      const r = resultados();
      const grupo = (prefijo, signo) => Object.entries(r.s).filter(([c]) => c.startsWith(prefijo)).sort()
        .map(([c, v]) => `<tr><td>${limpiar(c)} ${limpiar(nombreCuenta(c))}</td><td class="num">${pesos(signo * (v.debito - v.credito))}</td></tr>`).join("");
      destino.innerHTML = `<table class="admin-table"><tbody>
        <tr class="cont-cab"><td colspan="2">INGRESOS</td></tr>${grupo("4", -1)}
        <tr class="cont-total"><td>Total ingresos</td><td class="num">${pesos(r.ingresos)}</td></tr>
        <tr class="cont-cab"><td colspan="2">COSTO DE VENTAS</td></tr>${grupo("6", 1)}
        <tr class="cont-total"><td>Total costos</td><td class="num">${pesos(r.costos)}</td></tr>
        <tr class="cont-cab"><td colspan="2">GASTOS</td></tr>${grupo("5", 1)}
        <tr class="cont-total"><td>Total gastos</td><td class="num">${pesos(r.gastos)}</td></tr>
        <tr class="cont-total cont-destacado"><td>UTILIDAD (PÉRDIDA)</td><td class="num ${r.utilidad < 0 ? "cont-negativo" : ""}">${pesos(r.utilidad)}</td></tr>
      </tbody></table>`;
    }

    if (reporte === "puc") {
      destino.innerHTML = `<table class="admin-table"><thead><tr><th>Código</th><th>Nombre</th><th>Naturaleza</th></tr></thead><tbody>
        ${PUC.map(c => `<tr><td class="mono">${c.codigo}</td><td>${limpiar(c.nombre)}</td><td>${c.naturaleza === "D" ? "Débito" : "Crédito"}</td></tr>`).join("")}
      </tbody></table>`;
    }
  }

  document.querySelectorAll(".cont-subtab").forEach(b => b.addEventListener("click", () => {
    reporte = b.dataset.reporte;
    document.querySelectorAll(".cont-subtab").forEach(x => x.classList.toggle("active", x === b));
    pintarReporte();
  }));

  async function cambiarPeriodo() {
    try {
      await cargarAsientos();
      pintarKpis();
      pintarReporte();
    } catch (error) {
      alert(error.message);
    }
  }
  el("cont-mes").addEventListener("change", cambiarPeriodo);
  el("cont-acumulado").addEventListener("change", cambiarPeriodo);

  el("cont-reporte").addEventListener("click", async e => {
    const b = e.target.closest("[data-borrar-asiento]");
    if (!b || !confirm("¿Eliminar este asiento manual?")) return;
    try {
      await rpc("admin_cont_eliminar", { p_tipo: "asiento", p_id: Number(b.dataset.borrarAsiento) });
      await cambiarPeriodo();
    } catch (error) {
      alert(error.message);
    }
  });

  el("cont-csv-diario").addEventListener("click", () => {
    const filas = [["Fecha", "Descripción", "Origen", "Referencia", "Cuenta", "Nombre cuenta", "Detalle", "Débito", "Crédito"]];
    asientos.forEach(a => (a.lineas || []).forEach(l => filas.push([
      a.fecha, a.descripcion, a.origen, a.ref, l.cuenta, nombreCuenta(l.cuenta), l.detalle, l.debito, l.credito
    ])));
    bajarCSV("draxon-libro-diario-" + (el("cont-mes").value || mesActual()) + ".csv", filas);
  });

  /* =========================
     CONTABILIDAD: ASIENTO MANUAL
     ========================= */
  const formAsiento = el("cont-form-asiento");
  const cuerpoLineas = el("cont-lineas");

  function agregarLinea() {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><select class="l-cuenta">${PUC.map(c => `<option value="${c.codigo}">${c.codigo} · ${limpiar(c.nombre)}</option>`).join("")}</select></td>
      <td><input type="text" class="l-detalle"></td>
      <td><input type="number" class="l-debito" value="0" min="0" step="1"></td>
      <td><input type="number" class="l-credito" value="0" min="0" step="1"></td>
      <td><button type="button" class="admin-mini cont-quitar" title="Quitar">✕</button></td>`;
    cuerpoLineas.appendChild(tr);
  }

  function leerLineas() {
    return [...cuerpoLineas.querySelectorAll("tr")].map(tr => ({
      cuenta: tr.querySelector(".l-cuenta").value,
      detalle: tr.querySelector(".l-detalle").value.trim(),
      debito: Number(tr.querySelector(".l-debito").value) || 0,
      credito: Number(tr.querySelector(".l-credito").value) || 0
    })).filter(l => l.debito > 0 || l.credito > 0);
  }

  function mostrarCuadre() {
    const lineas = leerLineas();
    const d = lineas.reduce((s, l) => s + l.debito, 0);
    const c = lineas.reduce((s, l) => s + l.credito, 0);
    const span = el("cont-cuadre");
    span.textContent = `Débitos ${pesos(d)} · Créditos ${pesos(c)} · Diferencia ${pesos(d - c)}`;
    span.classList.toggle("cont-descuadre", Math.round(d) !== Math.round(c));
  }

  el("cont-agregar-linea").addEventListener("click", agregarLinea);
  cuerpoLineas.addEventListener("input", mostrarCuadre);
  cuerpoLineas.addEventListener("click", e => {
    if (!e.target.matches(".cont-quitar")) return;
    e.target.closest("tr").remove();
    mostrarCuadre();
  });

  formAsiento.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formAsiento);
    try {
      await rpc("admin_cont_asiento_manual", { p: { fecha: d.fecha, descripcion: d.descripcion, lineas: leerLineas() } });
      formAsiento.reset();
      formAsiento.elements.fecha.value = hoy();
      cuerpoLineas.innerHTML = "";
      agregarLinea(); agregarLinea();
      mostrarCuadre();
      mensaje(el("cont-asiento-msg"), "Asiento registrado.");
      await cambiarPeriodo();
    } catch (error) {
      mensaje(el("cont-asiento-msg"), error.message, "warning");
    }
  });

  /* =========================
     COMPRAS A PROVEEDORES
     ========================= */
  const formCompra = el("cont-form-compra");
  const cuerpoCompra = el("cont-compra-items");

  function opcionesProductos() {
    return Inventario.obtenerProductos()
      .map(p => `<option value="${p.id}" data-costo="${p.costo || 0}">${limpiar(p.nombre)} · ${limpiar(p.sku)}</option>`).join("");
  }

  function agregarItemCompra() {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><select class="c-prod">${opcionesProductos()}</select></td>
      <td><input type="number" class="c-cant" value="1" min="1" step="1"></td>
      <td><input type="number" class="c-costo" value="0" min="0" step="1"></td>
      <td><select class="c-iva"><option value="0.19">19 %</option><option value="0.05">5 %</option><option value="0">Sin IVA</option></select></td>
      <td class="num c-total">$ 0</td>
      <td><button type="button" class="admin-mini cont-quitar" title="Quitar">✕</button></td>`;
    // Sugiere el costo actual del producto
    const sugerir = () => {
      const opcion = tr.querySelector(".c-prod").selectedOptions[0];
      if (opcion) tr.querySelector(".c-costo").value = opcion.dataset.costo || 0;
    };
    tr.querySelector(".c-prod").addEventListener("change", () => { sugerir(); calcularCompra(); });
    sugerir();
    cuerpoCompra.appendChild(tr);
  }

  function leerItemsCompra() {
    return [...cuerpoCompra.querySelectorAll("tr")].map(tr => {
      const cantidad = Number(tr.querySelector(".c-cant").value) || 0;
      const costoUnitario = Number(tr.querySelector(".c-costo").value) || 0;
      const ivaTasa = Number(tr.querySelector(".c-iva").value);
      const base = Math.round(cantidad * costoUnitario);
      const iva = Math.round(base * ivaTasa);
      return { productoId: Number(tr.querySelector(".c-prod").value), cantidad, costoUnitario, ivaTasa, base, iva, fila: tr };
    });
  }

  function calcularCompra() {
    const items = leerItemsCompra();
    items.forEach(i => (i.fila.querySelector(".c-total").textContent = pesos(i.base + i.iva)));
    const subtotal = items.reduce((s, i) => s + i.base, 0);
    const iva = items.reduce((s, i) => s + i.iva, 0);
    el("cont-compra-totales").innerHTML = `
      <div><span>Subtotal</span><strong>${pesos(subtotal)}</strong></div>
      <div><span>IVA descontable</span><strong>${pesos(iva)}</strong></div>
      <div class="cont-gran-total"><span>Total compra</span><strong>${pesos(subtotal + iva)}</strong></div>`;
  }

  el("cont-agregar-compra-item").addEventListener("click", () => { agregarItemCompra(); calcularCompra(); });
  cuerpoCompra.addEventListener("input", calcularCompra);
  cuerpoCompra.addEventListener("change", calcularCompra);
  cuerpoCompra.addEventListener("click", e => {
    if (!e.target.matches(".cont-quitar")) return;
    e.target.closest("tr").remove();
    if (!cuerpoCompra.children.length) agregarItemCompra();
    calcularCompra();
  });

  formCompra.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formCompra);
    const items = leerItemsCompra().filter(i => i.productoId && i.cantidad > 0);
    if (!items.length) return mensaje(el("cont-compra-msg"), "Agrega al menos un producto con cantidad.", "warning");
    if (items.some(i => i.costoUnitario <= 0)) return mensaje(el("cont-compra-msg"), "Escribe el costo unitario de cada producto.", "warning");

    const boton = formCompra.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await rpc("admin_cont_registrar_compra", {
        p: {
          fecha: d.fecha,
          proveedor: { nombre: d.proveedor, nit: d.nit },
          factura: d.factura,
          formaPago: d.formaPago,
          items: items.map(({ fila, base, iva, ...resto }) => resto)
        }
      });
      formCompra.reset();
      formCompra.elements.fecha.value = hoy();
      mensaje(el("cont-compra-msg"), "Compra registrada: el inventario y la contabilidad quedaron actualizados.");
      // Recarga inventario (pestañas de admin.js) y contabilidad
      if (typeof refrescarTodo === "function") await refrescarTodo(true);
      cuerpoCompra.innerHTML = "";
      agregarItemCompra();
      calcularCompra();
      await cargarTodo();
    } catch (error) {
      mensaje(el("cont-compra-msg"), error.message, "warning");
    } finally {
      boton.disabled = false;
    }
  });

  function pintarCompras() {
    el("cont-tabla-compras").innerHTML = compras.map(c => `
      <tr>
        <td>${limpiar(c.fecha)}</td>
        <td>${limpiar(c.proveedor?.nombre)}${c.proveedor?.nit ? `<br><span class="muted">NIT ${limpiar(c.proveedor.nit)}</span>` : ""}</td>
        <td class="mono">${limpiar(c.factura)}</td>
        <td>${c.forma_pago === "Credito" ? "Crédito" : "Contado"}</td>
        <td class="num">${pesos(c.subtotal)}</td>
        <td class="num">${pesos(c.iva)}</td>
        <td class="num"><strong>${pesos(c.total)}</strong></td>
        <td>${c.estado === "Anulada" ? `<span class="badge out">Anulada</span>` : `<span class="badge in">Vigente</span>`}</td>
        <td class="actions">${c.estado === "Anulada" ? "" : `<button class="admin-mini" data-anular-compra="${c.id}">Anular</button>`}</td>
      </tr>`).join("") || `<tr><td colspan="9" class="admin-empty">Aún no hay compras registradas.</td></tr>`;
  }

  el("cont-tabla-compras").addEventListener("click", async e => {
    const b = e.target.closest("[data-anular-compra]");
    if (!b) return;
    const c = compras.find(x => String(x.id) === b.dataset.anularCompra);
    if (!confirm("¿Anular la compra a " + c.proveedor?.nombre + "? Se sacan esas unidades del inventario y se reversa el asiento.")) return;
    try {
      await rpc("admin_cont_anular_compra", { p_id: c.id });
      if (typeof refrescarTodo === "function") await refrescarTodo(true);
      await cargarTodo();
    } catch (error) {
      alert(error.message);
    }
  });

  /* =========================
     GASTOS Y PAGOS RÁPIDOS
     ========================= */
  const formGasto = el("cont-form-gasto");

  // pago: true = no es un gasto nuevo sino el pago de algo que se debía (sin IVA)
  const CONCEPTOS = [
    { id: "arriendo", nombre: "Arriendo del local", cuenta: "512010" },
    { id: "energia", nombre: "Energía", cuenta: "513530" },
    { id: "agua", nombre: "Acueducto y alcantarillado", cuenta: "513525" },
    { id: "internet", nombre: "Teléfono e internet", cuenta: "513535" },
    { id: "publicidad", nombre: "Publicidad y redes sociales", cuenta: "523560" },
    { id: "lavado", nombre: "Insumos de lavado y aseo", cuenta: "529505" },
    { id: "cafe", nombre: "Insumos del café", cuenta: "614005" },
    { id: "banco", nombre: "Gastos bancarios", cuenta: "530505" },
    { id: "pasarela", nombre: "Comisión pasarela de pagos", cuenta: "530515" },
    { id: "nomina", nombre: "Pago de nómina (neto a empleados)", cuenta: "250505", pago: true },
    { id: "eps", nombre: "Pago seguridad social · salud", cuenta: "237005", pago: true },
    { id: "pension", nombre: "Pago seguridad social · pensión", cuenta: "238030", pago: true },
    { id: "arl", nombre: "Pago ARL", cuenta: "237006", pago: true },
    { id: "parafiscales", nombre: "Pago caja, ICBF y SENA", cuenta: "237010", pago: true }
  ];

  el("cont-gasto-concepto").innerHTML = CONCEPTOS
    .map(c => `<option value="${c.id}">${limpiar(c.nombre)}</option>`).join("");

  function ajustarGasto() {
    const c = CONCEPTOS.find(x => x.id === formGasto.elements.concepto.value);
    const iva = formGasto.elements.iva;
    iva.disabled = Boolean(c.pago);
    if (c.pago) iva.value = "0";
    formGasto.elements.pagadoCon.querySelector('[value="233595"]').disabled = Boolean(c.pago);
    if (c.pago && formGasto.elements.pagadoCon.value === "233595") formGasto.elements.pagadoCon.value = "111005";
    el("cont-gasto-ayuda").textContent = c.pago
      ? "Es un pago de algo que ya estaba registrado como deuda: baja la deuda y sale el dinero."
      : "Se registra como gasto del periodo (cuenta " + c.cuenta + ").";
  }
  formGasto.elements.concepto.addEventListener("change", ajustarGasto);

  formGasto.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formGasto);
    const c = CONCEPTOS.find(x => x.id === d.concepto);
    const valor = Math.round(Number(d.valor) || 0);
    const iva = c.pago ? 0 : Math.round(valor * Number(d.iva || 0));
    if (valor <= 0) return mensaje(el("cont-gasto-msg"), "Escribe el valor.", "warning");

    const detalle = d.detalle.trim() || c.nombre;
    const lineas = [
      { cuenta: c.cuenta, detalle, debito: valor, credito: 0 },
      { cuenta: "240810", detalle: "IVA descontable", debito: iva, credito: 0 },
      { cuenta: d.pagadoCon, detalle, debito: 0, credito: valor + iva }
    ];
    try {
      await rpc("admin_cont_asiento_manual", { p: { fecha: d.fecha, descripcion: c.nombre + (d.detalle.trim() ? " · " + d.detalle.trim() : ""), lineas } });
      formGasto.reset();
      formGasto.elements.fecha.value = hoy();
      ajustarGasto();
      mensaje(el("cont-gasto-msg"), "Registrado: " + c.nombre + " por " + pesos(valor + iva) + ".");
      await cambiarPeriodo();
    } catch (error) {
      mensaje(el("cont-gasto-msg"), error.message, "warning");
    }
  });

  /* =========================
     SUBPÁGINAS DE CONTABILIDAD
     ========================= */
  function abrirSubpagina(nombre) {
    document.querySelectorAll(".cont-menu-item").forEach(b => b.classList.toggle("active", b.dataset.pagina === nombre));
    document.querySelectorAll(".cont-pagina").forEach(p => p.classList.toggle("active", p.dataset.pagina === nombre));
    // El filtro de mes solo aplica al resumen y a los reportes
    document.querySelector(".cont-filtros").hidden = !["resumen", "reportes"].includes(nombre);
    const arriba = el("tab-contabilidad").getBoundingClientRect().top;
    if (arriba < 0) el("tab-contabilidad").scrollIntoView({ behavior: "smooth" });
  }

  el("cont-menu").addEventListener("click", e => {
    const b = e.target.closest(".cont-menu-item");
    if (b) abrirSubpagina(b.dataset.pagina);
  });

  // Botones "Ver" / "+ Nueva compra": van a una subpágina o a otra pestaña del panel
  el("tab-contabilidad").addEventListener("click", e => {
    const b = e.target.closest("[data-ir]");
    if (!b) return;
    if (document.querySelector(`.cont-pagina[data-pagina="${b.dataset.ir}"]`)) abrirSubpagina(b.dataset.ir);
    else document.querySelector(`.admin-tab[data-tab="${b.dataset.ir}"]`)?.click();
  });

  /* =========================
     PROVEEDORES Y PAGOS
     ========================= */
  const formProveedor = el("cont-form-proveedor");
  const formPago = el("cont-form-pago");
  const nombreMedioPago = { "110505": "Efectivo", "111005": "Cuenta bancaria", "111010": "Nequi / Daviplata" };

  function pintarProveedores() {
    el("cont-lista-proveedores").innerHTML = proveedores
      .map(p => `<option value="${limpiar(p.nombre)}">${p.nit ? "NIT " + limpiar(p.nit) : ""}</option>`).join("");

    el("cont-tabla-proveedores").innerHTML = proveedores.map(p => {
      const saldo = Number(p.credito) - Number(p.pagado);
      return `
        <tr>
          <td><strong>${limpiar(p.nombre)}</strong>${p.nit ? `<br><span class="muted">NIT ${limpiar(p.nit)}</span>` : ""}</td>
          <td>${limpiar(p.contacto)}${p.telefono ? `<br><span class="muted">${limpiar(p.telefono)}</span>` : ""}</td>
          <td class="num">${pesos(p.comprado)}</td>
          <td class="num ${saldo > 0 ? "cont-saldo" : ""}"><strong>${pesos(saldo)}</strong></td>
          <td>${limpiar(p.ultimaCompra || "—")}</td>
          <td class="actions">
            <button class="admin-mini" data-pagar="${p.id}">Pagos</button>
            <button class="admin-mini" data-editar-prov="${p.id}">Editar</button>
            <button class="admin-mini" data-retirar-prov="${p.id}">Ocultar</button>
          </td>
        </tr>`;
    }).join("") || `<tr><td colspan="6" class="admin-empty">Aún no hay proveedores.</td></tr>`;
  }

  // Al elegir un proveedor del registro en la compra, completa el NIT
  formCompra.elements.proveedor.addEventListener("change", () => {
    const p = proveedores.find(x => x.nombre.toLowerCase() === formCompra.elements.proveedor.value.trim().toLowerCase());
    if (p && p.nit) formCompra.elements.nit.value = p.nit;
  });

  formProveedor.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formProveedor);
    d.id = d.idProveedor;
    delete d.idProveedor;
    try {
      await rpc("admin_cont_guardar_proveedor", { p: d });
      formProveedor.reset();
      mensaje(el("cont-proveedor-msg"), "Proveedor guardado.");
      await cargarTodo();
    } catch (error) {
      mensaje(el("cont-proveedor-msg"), error.message, "warning");
    }
  });

  formProveedor.addEventListener("reset", () => setTimeout(() => {
    formProveedor.elements.idProveedor.value = "";
    el("cont-titulo-proveedor").textContent = "Nuevo proveedor";
  }, 0));

  async function abrirPagos(proveedor) {
    formPago.hidden = false;
    formPago.elements.proveedorId.value = proveedor.id;
    formPago.elements.fecha.value = hoy();
    const saldo = Number(proveedor.credito) - Number(proveedor.pagado);
    formPago.elements.valor.value = saldo > 0 ? saldo : "";
    el("cont-titulo-pago").textContent = "Pagos a " + proveedor.nombre + " · saldo " + pesos(saldo);
    formPago.scrollIntoView({ behavior: "smooth" });
    try {
      const pagos = await rpc("admin_cont_listar_pagos_proveedor", { p_proveedor: proveedor.id });
      el("cont-tabla-pagos").innerHTML = pagos.map(g => `
        <tr>
          <td>${limpiar(g.fecha)}</td>
          <td class="num">${pesos(g.valor)}</td>
          <td>${nombreMedioPago[g.pagado_con] || limpiar(g.pagado_con)}</td>
          <td>${limpiar(g.referencia)}</td>
          <td>${g.estado === "Anulado" ? `<span class="badge out">Anulado</span>` : `<span class="badge in">Vigente</span>`}</td>
          <td class="actions">${g.estado === "Anulado" ? "" : `<button class="admin-mini" data-anular-pago="${g.id}">Anular</button>`}</td>
        </tr>`).join("") || `<tr><td colspan="6" class="admin-empty">Sin pagos registrados.</td></tr>`;
    } catch (error) {
      mensaje(el("cont-pago-msg"), error.message, "warning");
    }
  }

  el("cont-tabla-proveedores").addEventListener("click", async e => {
    const b = e.target.closest("[data-pagar], [data-editar-prov], [data-retirar-prov]");
    if (!b) return;
    const p = proveedores.find(x => String(x.id) === (b.dataset.pagar || b.dataset.editarProv || b.dataset.retirarProv));
    if (b.dataset.pagar) return abrirPagos(p);
    if (b.dataset.editarProv) {
      const f = formProveedor.elements;
      f.idProveedor.value = p.id;
      ["nombre", "nit", "telefono", "correo", "ciudad", "contacto", "notas"].forEach(k => (f[k].value = p[k] ?? ""));
      el("cont-titulo-proveedor").textContent = "Editar: " + p.nombre;
      formProveedor.scrollIntoView({ behavior: "smooth" });
    }
    if (b.dataset.retirarProv) {
      if (!confirm("¿Ocultar a " + p.nombre + "? Sus compras y pagos se conservan.")) return;
      try {
        await rpc("admin_cont_retirar_proveedor", { p_id: p.id });
        await cargarTodo();
      } catch (error) {
        alert(error.message);
      }
    }
  });

  formPago.addEventListener("submit", async e => {
    e.preventDefault();
    const d = datosDe(formPago);
    try {
      await rpc("admin_cont_pagar_proveedor", {
        p: { fecha: d.fecha, proveedorId: Number(d.proveedorId), valor: Number(d.valor), pagadoCon: d.pagadoCon, referencia: d.referencia }
      });
      mensaje(el("cont-pago-msg"), "Pago registrado por " + pesos(d.valor) + ".");
      await cargarTodo();
      const p = proveedores.find(x => String(x.id) === d.proveedorId);
      if (p) await abrirPagos(p);
    } catch (error) {
      mensaje(el("cont-pago-msg"), error.message, "warning");
    }
  });

  el("cont-cancelar-pago").addEventListener("click", () => (formPago.hidden = true));

  el("cont-tabla-pagos").addEventListener("click", async e => {
    const b = e.target.closest("[data-anular-pago]");
    if (!b || !confirm("¿Anular este pago? Se reversa su asiento y el saldo vuelve a subir.")) return;
    try {
      await rpc("admin_cont_anular_pago_proveedor", { p_id: Number(b.dataset.anularPago) });
      await cargarTodo();
      const p = proveedores.find(x => String(x.id) === formPago.elements.proveedorId.value);
      if (p) await abrirPagos(p);
    } catch (error) {
      alert(error.message);
    }
  });

  /* =========================
     EMPRESA Y PARÁMETROS
     ========================= */
  const formEmpresa = el("cont-form-empresa");

  function pintarEmpresa() {
    const cfg = datos.config || {};
    ["razonSocial", "nit", "dv", "regimen", "prefijo", "exonerada"].forEach(k => {
      if (cfg[k] !== undefined) formEmpresa.elements[k].value = cfg[k];
    });

    const P = PARAMETROS;
    const pct = v => (v * 100).toLocaleString("es-CO", { maximumFractionDigits: 3 }) + " %";
    const filas = [
      ["Año de los parámetros", P.anio],
      ["Salario mínimo (SMMLV)", pesos(P.smmlv)],
      ["Auxilio de transporte", pesos(P.auxilioTransporte) + " (hasta 2 SMMLV)"],
      ["UVT", pesos(P.uvt)],
      ["Jornada semanal", P.jornadaSemanal + " h · valor hora = salario / " + Math.round(P.jornadaSemanal * 30 / 7)],
      ["Hora extra diurna / nocturna", "+" + pct(P.recargos.extraDiurna) + " / +" + pct(P.recargos.extraNocturna)],
      ["Recargo nocturno (7 p. m. a 6 a. m.)", pct(P.recargos.nocturno)],
      ["Recargo dominical y festivo", pct(P.recargos.dominicalFestivo)],
      ["Salud / pensión trabajador", pct(P.trabajador.salud) + " / " + pct(P.trabajador.pension)],
      ["Salud / pensión empleador", pct(P.empleador.salud) + " / " + pct(P.empleador.pension)],
      ["Caja / ICBF / SENA", pct(P.empleador.caja) + " / " + pct(P.empleador.icbf) + " / " + pct(P.empleador.sena)],
      ["ARL clase I a V", Object.values(P.arl).map(pct).join(" · ")],
      ["IVA incluido en precios de la tienda online", pct(Number(cfg.ivaTiendaOnline ?? 0.19))]
    ];
    el("cont-parametros").innerHTML = `<table class="admin-table"><tbody>
      ${filas.map(([a, b]) => `<tr><td>${a}</td><td><strong>${b}</strong></td></tr>`).join("")}
    </tbody></table>`;
  }

  formEmpresa.addEventListener("submit", async e => {
    e.preventDefault();
    try {
      datos.config = await rpc("admin_cont_guardar_config", { p: datosDe(formEmpresa) });
      mensaje(el("cont-empresa-msg"), "Datos guardados.");
    } catch (error) {
      mensaje(el("cont-empresa-msg"), error.message, "warning");
    }
  });

  /* =========================
     ARRANQUE
     ========================= */
  formFactura.elements.fecha.value = hoy();
  formAsiento.elements.fecha.value = hoy();
  formCompra.elements.fecha.value = hoy();
  formGasto.elements.fecha.value = hoy();
  ajustarGasto();
  formLiq.elements.periodo.value = mesActual();
  el("cont-mes").value = mesActual();
  agregarItem();
  calcularFactura();
  agregarLinea(); agregarLinea();
  mostrarCuadre();
  pintarEmpresa();

})();
