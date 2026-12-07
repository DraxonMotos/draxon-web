/* ======================================================
   DRAXON MOTOS - nomina.js (cálculo de nómina)
   Cálculo de la nómina mensual según la norma colombiana.
   Solo hace cálculos (sin pantalla). Usa PARAMETROS.
   ====================================================== */

const redondear = valor => Math.round(valor);

// Valor de la hora ordinaria según la jornada semanal vigente
function valorHora(salario, P = PARAMETROS) {
  const horasMes = P.jornadaSemanal * 30 / 7; // 42 h -> 180 h al mes
  return salario / horasMes;
}

// Tasa del Fondo de Solidaridad Pensional según el IBC
function tasaSolidaridad(ibc, P = PARAMETROS) {
  const enSmmlv = ibc / P.smmlv;
  const tramo = P.solidaridad.find(t => enSmmlv >= t.desde && enSmmlv < t.hasta);
  return tramo ? tramo.tasa : 0;
}

/**
 * Liquida un mes de nómina para un empleado.
 * @param {object} emp  Empleado (salario, riesgoArl...)
 * @param {object} nov  Novedades del mes (dias, hed, hen, rn, hdf, heddf, hendf, comisiones, noSalarial, otrasDeducciones)
 * @param {object} empresa  Datos de la empresa (exonerada: 'si' | 'no')
 */
function liquidarNomina(emp, nov, empresa, P = PARAMETROS) {
  const n = k => Number(nov[k]) || 0;
  const salario = Number(emp.salario) || 0;
  const dias = Math.min(30, Math.max(0, n('dias')));
  const vh = valorHora(salario, P);
  const r = P.recargos;

  // ---------- DEVENGADOS ----------
  const basico = redondear(salario * dias / 30);

  const extras = {
    hed: redondear(n('hed') * vh * (1 + r.extraDiurna)),
    hen: redondear(n('hen') * vh * (1 + r.extraNocturna)),
    rn: redondear(n('rn') * vh * r.nocturno),
    // Horas ordinarias en domingo/festivo: solo se paga el recargo,
    // la hora base ya está incluida en el salario (supuesto: no compensado)
    hdf: redondear(n('hdf') * vh * r.dominicalFestivo),
    heddf: redondear(n('heddf') * vh * (1 + r.extraDiurna + r.dominicalFestivo)),
    hendf: redondear(n('hendf') * vh * (1 + r.extraNocturna + r.dominicalFestivo))
  };
  const totalExtras = Object.values(extras).reduce((a, b) => a + b, 0);
  const comisiones = redondear(n('comisiones'));
  const noSalarial = redondear(n('noSalarial'));

  const totalSalarial = basico + totalExtras + comisiones;

  // Auxilio de transporte: solo si el salario es hasta 2 SMMLV
  const tieneAuxilio = salario <= 2 * P.smmlv;
  const auxilio = tieneAuxilio ? redondear(P.auxilioTransporte * dias / 30) : 0;

  const totalDevengado = totalSalarial + auxilio + noSalarial;

  // ---------- IBC (base de cotización) ----------
  let ibc = totalSalarial;
  // Ley 1393 de 2010: lo no salarial que supere el 40 % del total suma al IBC
  const totalRemuneracion = totalSalarial + noSalarial;
  const excesoNoSalarial = Math.max(0, noSalarial - 0.4 * totalRemuneracion);
  ibc += excesoNoSalarial;
  // Mínimo 1 SMMLV proporcional a los días; máximo 25 SMMLV
  ibc = Math.max(ibc, P.smmlv * dias / 30);
  ibc = Math.min(ibc, 25 * P.smmlv);
  ibc = redondear(ibc);

  // ---------- DEDUCCIONES ----------
  const deducciones = {
    salud: redondear(ibc * P.trabajador.salud),
    pension: redondear(ibc * P.trabajador.pension),
    solidaridad: redondear(ibc * tasaSolidaridad(ibc, P)),
    otras: redondear(n('otrasDeducciones'))
  };
  const totalDeducciones = Object.values(deducciones).reduce((a, b) => a + b, 0);

  const neto = totalDevengado - totalDeducciones;

  // ---------- APORTES DEL EMPLEADOR ----------
  const exonerada = empresa.exonerada !== 'no' && salario < 10 * P.smmlv;
  const tasaArl = P.arl[emp.riesgoArl] || P.arl.I;
  const aportes = {
    salud: exonerada ? 0 : redondear(ibc * P.empleador.salud),
    pension: redondear(ibc * P.empleador.pension),
    arl: redondear(ibc * tasaArl),
    caja: redondear(ibc * P.empleador.caja),
    icbf: exonerada ? 0 : redondear(ibc * P.empleador.icbf),
    sena: exonerada ? 0 : redondear(ibc * P.empleador.sena)
  };
  const totalAportes = Object.values(aportes).reduce((a, b) => a + b, 0);

  // ---------- PROVISIONES (prestaciones sociales) ----------
  const basePrestaciones = totalSalarial + auxilio; // cesantías y prima incluyen auxilio
  const provisiones = {
    cesantias: redondear(basePrestaciones * P.prestaciones.cesantias),
    intereses: redondear(basePrestaciones * P.prestaciones.cesantias * 0.12),
    prima: redondear(basePrestaciones * P.prestaciones.prima),
    vacaciones: redondear(basico * P.prestaciones.vacaciones) // sin auxilio ni extras
  };
  const totalProvisiones = Object.values(provisiones).reduce((a, b) => a + b, 0);

  const costoEmpresa = totalDevengado + totalAportes + totalProvisiones;

  return {
    dias, valorHora: redondear(vh), basico, extras, totalExtras, comisiones, noSalarial,
    auxilio, totalSalarial, totalDevengado, ibc,
    deducciones, totalDeducciones, neto,
    exonerada, tasaArl, aportes, totalAportes,
    provisiones, totalProvisiones, costoEmpresa
  };
}

// Genera las líneas del asiento contable de una liquidación
function asientoNomina(liq, nombreEmpleado) {
  const L = [];
  const add = (cuenta, detalle, debito, credito) => {
    if (debito > 0 || credito > 0) L.push({ cuenta, detalle, debito: debito || 0, credito: credito || 0 });
  };

  // Gasto de nómina
  add('510506', 'Sueldo ' + nombreEmpleado, liq.basico, 0);
  add('510515', 'Extras y recargos', liq.totalExtras, 0);
  add('510518', 'Comisiones', liq.comisiones, 0);
  add('510527', 'Auxilio de transporte', liq.auxilio, 0);
  add('510548', 'Bonificación no salarial', liq.noSalarial, 0);

  // Aportes del empleador (gasto)
  add('510569', 'Salud empleador', liq.aportes.salud, 0);
  add('510570', 'Pensión empleador', liq.aportes.pension, 0);
  add('510568', 'ARL', liq.aportes.arl, 0);
  add('510572', 'Caja de compensación', liq.aportes.caja, 0);
  add('510575', 'ICBF', liq.aportes.icbf, 0);
  add('510578', 'SENA', liq.aportes.sena, 0);

  // Provisiones (gasto)
  add('510530', 'Provisión cesantías', liq.provisiones.cesantias, 0);
  add('510533', 'Provisión intereses cesantías', liq.provisiones.intereses, 0);
  add('510536', 'Provisión prima', liq.provisiones.prima, 0);
  add('510539', 'Provisión vacaciones', liq.provisiones.vacaciones, 0);

  // Pasivos
  add('237005', 'Salud (trabajador + empleador)', 0, liq.deducciones.salud + liq.aportes.salud);
  add('238030', 'Pensión (trabajador + empleador + FSP)', 0, liq.deducciones.pension + liq.deducciones.solidaridad + liq.aportes.pension);
  add('237006', 'ARL por pagar', 0, liq.aportes.arl);
  add('237010', 'Parafiscales por pagar', 0, liq.aportes.caja + liq.aportes.icbf + liq.aportes.sena);
  add('238095', 'Otras deducciones', 0, liq.deducciones.otras);
  add('251010', 'Cesantías', 0, liq.provisiones.cesantias);
  add('251505', 'Intereses cesantías', 0, liq.provisiones.intereses);
  add('252005', 'Prima', 0, liq.provisiones.prima);
  add('252505', 'Vacaciones', 0, liq.provisiones.vacaciones);
  add('250505', 'Neto a pagar ' + nombreEmpleado, 0, liq.neto);

  return L;
}
