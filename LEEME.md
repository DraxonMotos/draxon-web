# Draxon Motos · Tienda web con inventario (v3, Supabase)

HTML, CSS y JavaScript puro. Los productos, el stock, los movimientos y los pedidos viven en **Supabase** (base de datos en internet, plan gratis), así que todos ven lo mismo desde cualquier equipo.

## Estructura

```
DRAXON PAGINA WEB/
├── index.html, productos.html, producto.html, carrito.html,
│   checkout.html, consulta-pedido.html, contacto.html
├── admin.html                 ← panel de inventario, pedidos y contabilidad
├── css/  styles.css, admin.css, contable.css
├── js/   config.js            ← AQUÍ van tus datos de Supabase
│         store.js             ← conexión con la base de datos
│         app.js               ← lógica de la tienda
│         admin.js             ← lógica del panel
│         contable.js          ← pestañas Facturación, Nómina y Contabilidad
│         parametros.js        ← salario mínimo, auxilio, tarifas (ACTUALIZAR CADA ENERO)
│         puc.js               ← plan de cuentas
│         nomina.js            ← cálculo de nómina
├── img/                       ← fotos (ver img/LEEME.txt)
└── supabase/                  ← scripts para pegar en Supabase
    ├── 01-crear-base-de-datos.sql
    ├── 02-productos-iniciales.sql
    ├── 03-agregar-administrador.sql
    ├── 04-pagos-y-stock-apartado.sql
    ├── 05-contabilidad-y-nomina.sql
    ├── 06-compras-a-proveedores.sql
    ├── 07-proveedores-y-pagos.sql
    ├── 09-precios-y-descuentos.sql
    ├── 10-digito-de-verificacion.sql
    └── 99-reiniciar-datos-de-prueba.sql   ← ⚠ BORRA datos, solo para empezar en cero
```

`js/product.js` ya no se usa: los productos ahora están en la base de datos. Bórralo de tu carpeta.

## Puesta en marcha (una sola vez)

**1. Crear las tablas**
En Supabase, menú izquierdo → **SQL Editor** → **New query**. Pega todo el contenido de `supabase/01-crear-base-de-datos.sql` y pulsa **Run**. Debe decir "Success".

**2. Cargar los productos de prueba**
Otra **New query**, pega `supabase/02-productos-iniciales.sql` → **Run**.

**3. Crear tu usuario administrador**
- Menú → **Authentication** → **Users** → **Add user** → **Create new user**.
- Escribe tu correo y una contraseña, marca **Auto Confirm User** y crea.
- En **SQL Editor**, pega `supabase/03-agregar-administrador.sql`, cambia `CAMBIA-ESTE-CORREO@ejemplo.com` por tu correo y pulsa **Run**. Al final debe aparecer tu correo en la tabla.
- Repite para tu tío y tu amigo si también van a administrar.

**4. Cerrar el registro público** (recomendado)
**Authentication** → **Sign In / Providers** (o **Settings**) → desactiva **Allow new users to sign up**. Así nadie puede crearse una cuenta solo.

**5. Conectar la web**
- **Project Settings** → **API Keys** (o el botón **Connect** arriba).
- Copia la **Project URL** y la clave **publishable** (empieza por `sb_publishable_`; en paneles antiguos se llama **anon public**).
- Pégalas en `js/config.js`.
- **Nunca** pegues la clave **secret** / **service_role** ni la contraseña de la base de datos.

**6. Probar**
Abre `index.html` con Live Server. Deben aparecer los 6 productos. Entra a `admin.html` (pie de página → Administración) con tu correo y contraseña.

## Pagos y stock apartado (04-pagos-y-stock-apartado.sql)
- Correr `supabase/04-pagos-y-stock-apartado.sql` en el SQL Editor (una vez; se puede repetir sin problema).
- WhatsApp del negocio: en `js/config.js` → `WHATSAPP_NEGOCIO` (con 57, sin espacios, ej. `"573001234567"`). Vacío = todos los botones de WhatsApp se ocultan y el contacto y los comprobantes van por correo (`CORREO_NEGOCIO`). Nunca poner un número personal.
- Llenar los datos de cobro en `js/config.js` → `PAGOS` (número de Nequi, Daviplata, llave Bre-B, cuenta bancaria y titular). Si un medio queda vacío, al cliente se le dice que le mandamos los datos para pagar; con `activo: false` se oculta.
- Flujo: el cliente confirma → pedido **Pendiente de pago** y unidades **apartadas** 24 horas → envía comprobante por WhatsApp (o por correo si aún no hay número) → en el panel lo marcas **Pagado** (pide la referencia del comprobante) y ahí sale del inventario. Si no paga en 24 horas, se cancela solo y las unidades vuelven a estar disponibles.

## Contabilidad y nómina (05-contabilidad-y-nomina.sql)
- Correr `supabase/05-contabilidad-y-nomina.sql` en el SQL Editor (una vez; se puede repetir). Contabiliza también los pedidos ya pagados.
- **Facturación:** ventas de mostrador (tienda, lavado con IVA 19 %, café con impoconsumo 8 %) con su asiento. Los pedidos online aparecen solos al marcarlos **Pagado** (precios con IVA incluido) e incluyen el costo de la mercancía. Si se cancelan después, se reversan.
- **Nómina:** empleados, liquidación mensual (extras, recargo dominical 90 %, jornada 42 h, auxilio, salud, pensión, aportes, provisiones), desprendible y asiento.
- **Contabilidad:** libro diario, balance de prueba, estado de resultados (mes o acumulado del año), asientos manuales y datos de la empresa.
- **Compras a proveedores (script 06):** en Contabilidad → "Compra de mercancía". Suma unidades al inventario, actualiza el costo promedio y contabiliza (inventario + IVA descontable contra proveedores o caja/banco). Se puede anular. Usarlo en vez de "Movimientos → Entrada" cuando se compra mercancía.
- **Gastos y pagos rápidos:** arriendo, servicios, publicidad, insumos, pago a proveedores, pago de nómina y seguridad social, sin armar el asiento a mano.
- **Proveedores (script 07):** registro de proveedores con saldo por pagar (compras a crédito − pagos), pagos y anulación de pagos. Las compras se ligan al proveedor (si no existe, se crea).
- **Precios fijos y descuentos autorizados (script 09):** la venta de mostrador se arma eligiendo productos (precio del inventario) o servicios de la **Lista de precios** (lavado, café...); el precio no se escribe a mano y la base de datos lo calcula todo (impuestos incluidos, asiento, salida de stock y costo de venta de los productos). Un descuento solo se aplica con un **código de autorización** de un solo uso (Ventas → Descuentos autorizados): guarda quién lo creó, el motivo, el valor, cuándo vence, quién lo usó y en qué venta. Las ventas ya no se borran: se **anulan con motivo** (devuelve stock y reversa el asiento); si ya tienen CUFE, primero se hace la nota crédito en la DIAN.
- **Ganancias (Inicio → Ganancias):** ventas sin impuestos, costo de la mercancía vendida, ganancia bruta y neta del mes o del año; ganancia por producto y servicio vendido (con descuentos, sin anuladas); y margen de cada producto con los precios actuales, con alerta de margen mínimo (se guarda en la configuración). El margen se calcula sobre el precio SIN IVA.
- **Pestaña única "Contabilidad y nómina"** con menú lateral: Inicio (Resumen, Ganancias) · Ventas (Registrar venta, Registro de ventas, Descuentos autorizados, Lista de precios) · Compras (Registrar compra, Registro de compras, Proveedores) · Gastos · Nómina (Empleados, Liquidar mes, Liquidaciones) · Libros (Libro diario y reportes, Asiento manual) · Ajustes (Empresa y parámetros).
- **Pestaña "Inventario y pedidos"** con el mismo menú lateral: Productos (lista y nuevo producto) · Movimientos (Registrar movimiento, Historial, acceso a Compra a proveedor) · Pedidos de la tienda online · Datos (Exportar y copias).
- **Dígito de verificación (script 10):** NIT y DV en empresa, proveedores, compras y ventas a clientes con NIT. El DV se calcula solo con la fórmula de la DIAN (módulo 11) y, si el escrito no corresponde, no deja guardar. El registro de compras toma proveedor y NIT del módulo Proveedores (escribir el NIT elige el proveedor).
- **Orden de scripts:** si se vuelve a correr el 04, correr después 05, 06, 07, 09 y 10 (el 04 reinicia permisos; el 08 es el de cambiar la clave y no hace falta). Si se vuelve a correr el 05, correr después el 09. Si se vuelve a correr el 06, correr después 07 y 10. Si se vuelve a correr el 07, correr después el 10.
- **99-reiniciar-datos-de-prueba.sql:** borra pedidos, movimientos, ventas, compras, proveedores, nómina y asientos para empezar en cero. Pide escribir BORRAR para confirmar. No guardarlo como consulta.
- La factura y la nómina **legales** se emiten en la DIAN (Solución Gratuita). Luego se pega el CUFE o el CUNE en el panel.
- Supuestos a validar con el contador: cuentas PUC, exoneración art. 114-1 (S.A.S.), régimen ordinario o Simple. No calcula retención en la fuente de salarios.

## Qué hace el panel (admin.html)
- **Resumen:** unidades, valor del inventario a costo y a venta, ventas del mes, stock bajo, pedidos por atender.
- **Productos:** crear y editar (SKU único, costo, margen, stock mínimo, visible u oculto, destacado).
- **Movimientos:** entradas, salidas y ajustes por conteo físico, con motivo y referencia.
- **Pedidos:** cada compra descuenta stock en la base de datos. Si no alcanza, el checkout no deja confirmar. Cancelar devuelve las unidades.
- **Exportar:** CSV para Excel y copia de seguridad en un archivo.

## Seguridad
- Desde la web nadie puede leer ni modificar las tablas directamente: todo pasa por funciones de la base de datos que revisan permisos.
- Los precios de cada pedido se toman de la base de datos, no del navegador.
- Para consultar un pedido se necesita el número DRX **y** el teléfono de la compra.
- Solo los correos en la tabla `administradores` pueden usar el panel.

## Pendiente
- Medio de pago (por ahora el pedido se coordina por WhatsApp).
- Hosting y dominio para publicar.
- Fotos en Supabase Storage (hoy van en `img/`).
- Enlaces reales de redes sociales en el pie de página.
