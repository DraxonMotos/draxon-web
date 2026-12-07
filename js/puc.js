/* ======================================================
   DRAXON MOTOS - puc.js (plan de cuentas)
   Plan Único de Cuentas (Decreto 2650 de 1993) reducido
   a las cuentas que usa Draxon. Puedes agregar más desde
   aquí. Naturaleza: D = débito, C = crédito.
   VALIDAR CON EL CONTADOR antes de usarlo en firme.
   ====================================================== */

const PUC = [
  // 1 ACTIVO
  { codigo: '110505', nombre: 'Caja general', naturaleza: 'D' },
  { codigo: '111005', nombre: 'Bancos - cuenta corriente/ahorros', naturaleza: 'D' },
  { codigo: '111010', nombre: 'Billeteras digitales (Nequi/Daviplata)', naturaleza: 'D' },
  { codigo: '130505', nombre: 'Clientes nacionales', naturaleza: 'D' },
  { codigo: '133015', nombre: 'Anticipos a trabajadores', naturaleza: 'D' },
  { codigo: '135515', nombre: 'Retención en la fuente a favor', naturaleza: 'D' },
  { codigo: '143505', nombre: 'Inventario de mercancías', naturaleza: 'D' },
  { codigo: '152405', nombre: 'Muebles y enseres', naturaleza: 'D' },
  { codigo: '152805', nombre: 'Equipo de cómputo', naturaleza: 'D' },
  { codigo: '152095', nombre: 'Maquinaria (hidrolavadoras, compresores)', naturaleza: 'D' },

  // 2 PASIVO
  { codigo: '220505', nombre: 'Proveedores nacionales', naturaleza: 'C' },
  { codigo: '233595', nombre: 'Otros costos y gastos por pagar', naturaleza: 'C' },
  { codigo: '236540', nombre: 'Retención en la fuente por pagar', naturaleza: 'C' },
  { codigo: '237005', nombre: 'Aportes a EPS', naturaleza: 'C' },
  { codigo: '237006', nombre: 'Aportes a ARL', naturaleza: 'C' },
  { codigo: '237010', nombre: 'Aportes parafiscales (Caja, ICBF, SENA)', naturaleza: 'C' },
  { codigo: '238030', nombre: 'Fondos de pensiones', naturaleza: 'C' },
  { codigo: '238095', nombre: 'Otras deducciones de nómina', naturaleza: 'C' },
  { codigo: '240805', nombre: 'IVA por pagar (generado)', naturaleza: 'C' },
  { codigo: '240810', nombre: 'IVA descontable', naturaleza: 'D' },
  { codigo: '249505', nombre: 'Impuesto nacional al consumo por pagar', naturaleza: 'C' },
  { codigo: '250505', nombre: 'Salarios por pagar', naturaleza: 'C' },
  { codigo: '251010', nombre: 'Cesantías consolidadas', naturaleza: 'C' },
  { codigo: '251505', nombre: 'Intereses sobre cesantías', naturaleza: 'C' },
  { codigo: '252005', nombre: 'Prima de servicios', naturaleza: 'C' },
  { codigo: '252505', nombre: 'Vacaciones consolidadas', naturaleza: 'C' },

  // 3 PATRIMONIO
  { codigo: '310505', nombre: 'Capital suscrito y pagado', naturaleza: 'C' },
  { codigo: '360505', nombre: 'Utilidad del ejercicio', naturaleza: 'C' },

  // 4 INGRESOS
  { codigo: '413505', nombre: 'Venta de artículos para motos (tienda)', naturaleza: 'C' },
  { codigo: '413510', nombre: 'Venta de artículos tienda online', naturaleza: 'C' },
  { codigo: '414005', nombre: 'Ingresos café bar', naturaleza: 'C' },
  { codigo: '417005', nombre: 'Servicio de lavado de motos', naturaleza: 'C' },
  { codigo: '417595', nombre: 'Devoluciones en ventas', naturaleza: 'D' },
  { codigo: '421005', nombre: 'Ingresos financieros', naturaleza: 'C' },

  // 5 GASTOS
  { codigo: '510506', nombre: 'Sueldos', naturaleza: 'D' },
  { codigo: '510515', nombre: 'Horas extras y recargos', naturaleza: 'D' },
  { codigo: '510518', nombre: 'Comisiones', naturaleza: 'D' },
  { codigo: '510527', nombre: 'Auxilio de transporte', naturaleza: 'D' },
  { codigo: '510530', nombre: 'Cesantías', naturaleza: 'D' },
  { codigo: '510533', nombre: 'Intereses sobre cesantías', naturaleza: 'D' },
  { codigo: '510536', nombre: 'Prima de servicios', naturaleza: 'D' },
  { codigo: '510539', nombre: 'Vacaciones', naturaleza: 'D' },
  { codigo: '510548', nombre: 'Bonificaciones no salariales', naturaleza: 'D' },
  { codigo: '510568', nombre: 'Aportes ARL', naturaleza: 'D' },
  { codigo: '510569', nombre: 'Aportes a EPS', naturaleza: 'D' },
  { codigo: '510570', nombre: 'Aportes a fondos de pensión', naturaleza: 'D' },
  { codigo: '510572', nombre: 'Aportes caja de compensación', naturaleza: 'D' },
  { codigo: '510575', nombre: 'Aportes ICBF', naturaleza: 'D' },
  { codigo: '510578', nombre: 'Aportes SENA', naturaleza: 'D' },
  { codigo: '512010', nombre: 'Arrendamiento de local', naturaleza: 'D' },
  { codigo: '513525', nombre: 'Acueducto y alcantarillado', naturaleza: 'D' },
  { codigo: '513530', nombre: 'Energía eléctrica', naturaleza: 'D' },
  { codigo: '513535', nombre: 'Teléfono e internet', naturaleza: 'D' },
  { codigo: '523560', nombre: 'Publicidad y redes sociales', naturaleza: 'D' },
  { codigo: '529505', nombre: 'Insumos de lavado y aseo', naturaleza: 'D' },
  { codigo: '530505', nombre: 'Gastos bancarios', naturaleza: 'D' },
  { codigo: '530515', nombre: 'Comisiones pasarela de pagos', naturaleza: 'D' },

  // 6 COSTOS DE VENTAS
  { codigo: '613505', nombre: 'Costo de mercancía vendida', naturaleza: 'D' },
  { codigo: '614005', nombre: 'Costo insumos café bar', naturaleza: 'D' }
];

function buscarCuenta(codigo) {
  return PUC.find(c => c.codigo === codigo);
}
