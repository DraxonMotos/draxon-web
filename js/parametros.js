/* ======================================================
   DRAXON MOTOS - parametros.js (contabilidad y nómina)
   Valores legales de Colombia usados en los cálculos.
   ACTUALIZAR CADA ENERO (salario mínimo, auxilio, UVT)
   y cuando cambien leyes laborales o tributarias.
   ====================================================== */

const PARAMETROS = {
  anio: 2026,

  // Decreto de salario mínimo 2026 (verificar en el decreto oficial)
  smmlv: 1750905,
  auxilioTransporte: 249095,
  // UVT 2026 (verificar con la resolución DIAN del año)
  uvt: 52374,

  // Jornada máxima semanal (Ley 2101 de 2021): 42 h desde el 15 de julio de 2026
  jornadaSemanal: 42,

  // Recargos (Código Sustantivo del Trabajo y Ley 2466 de 2025)
  // Trabajo nocturno: de 7:00 p. m. a 6:00 a. m.
  recargos: {
    extraDiurna: 0.25,
    extraNocturna: 0.75,
    nocturno: 0.35,
    dominicalFestivo: 0.90 // 90 % desde 1 jul 2026; 100 % desde 1 jul 2027
  },

  // Aportes del trabajador
  trabajador: {
    salud: 0.04,
    pension: 0.04
  },

  // Fondo de Solidaridad Pensional (sobre IBC, en SMMLV)
  solidaridad: [
    { desde: 4, hasta: 16, tasa: 0.01 },
    { desde: 16, hasta: 17, tasa: 0.012 },
    { desde: 17, hasta: 18, tasa: 0.014 },
    { desde: 18, hasta: 19, tasa: 0.016 },
    { desde: 19, hasta: 20, tasa: 0.018 },
    { desde: 20, hasta: Infinity, tasa: 0.02 }
  ],

  // Aportes del empleador
  empleador: {
    salud: 0.085,    // exonerado si aplica art. 114-1 E.T. y salario < 10 SMMLV
    pension: 0.12,
    caja: 0.04,
    icbf: 0.03,      // exonerado si aplica art. 114-1
    sena: 0.02       // exonerado si aplica art. 114-1
  },

  // Tarifas ARL por clase de riesgo (tarifa mínima de cada clase)
  arl: {
    I: 0.00522,
    II: 0.01044,
    III: 0.02436,
    IV: 0.04350,
    V: 0.06960
  },

  // Provisiones de prestaciones sociales
  prestaciones: {
    cesantias: 0.0833,
    interesesCesantias: 0.01, // 12 % anual sobre cesantías
    prima: 0.0833,
    vacaciones: 0.0417
  },

  // Impuestos en ventas
  impuestos: {
    IVA19: { nombre: 'IVA 19 %', tasa: 0.19, cuenta: '240805' },
    IVA5: { nombre: 'IVA 5 %', tasa: 0.05, cuenta: '240805' },
    INC8: { nombre: 'Impoconsumo 8 %', tasa: 0.08, cuenta: '249505' },
    EXCLUIDO: { nombre: 'Excluido / exento', tasa: 0, cuenta: null }
  },

  // Líneas de negocio del MOSTRADOR y su cuenta de ingreso (validar con el contador).
  // La tienda online no va aquí: sus pedidos pagados se contabilizan solos
  // en Supabase (cuenta 413510, ver supabase/05-contabilidad-y-nomina.sql).
  lineasNegocio: {
    tienda: { nombre: 'Tienda de artículos moteros', cuenta: '413505', impuesto: 'IVA19' },
    lavado: { nombre: 'Lavado de motos', cuenta: '417005', impuesto: 'IVA19' },
    cafe: { nombre: 'Café bar', cuenta: '414005', impuesto: 'INC8' }
  }
};
