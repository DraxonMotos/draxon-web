/* ======================================================
   DRAXON MOTOS - config.js
   Datos de conexión a Supabase.

   Dónde encontrarlos en Supabase:
   Project Settings → API Keys  (o el botón "Connect")
   - SUPABASE_URL:  "Project URL", algo como https://abcdxyz.supabase.co
   - SUPABASE_KEY:  la clave "publishable" (empieza por sb_publishable_)
                    o, si tu panel la llama así, la "anon public".

   Estas dos son PÚBLICAS: está bien que vayan en la web.
   NUNCA pongas aquí la "secret" / "service_role" ni la
   contraseña de la base de datos.
   ====================================================== */
const SUPABASE_URL = "https://bgubyqvbroecvgfwjpww.supabase.co";
const SUPABASE_KEY = "sb_publishable_FN2VjYMBM049VL-H6CvMLQ_x9jw5RNT";

/* ======================================================
   WHATSAPP DEL NEGOCIO
   Número de WhatsApp de Draxon con el 57 adelante y sin
   espacios, ej: "573001234567".
   Mientras esté vacío (""), los botones de WhatsApp de la
   web se ocultan y el contacto queda por correo y redes.
   NO poner aquí números personales.
   ====================================================== */
const WHATSAPP_NEGOCIO = "573001353639";   // eSIM Tigo de Draxon (300 135 3639)

/* Correo del negocio (contacto, comprobantes de pago) */
const CORREO_NEGOCIO = "contact.draxonmotos@gmail.com";

/* ======================================================
   MEDIOS DE PAGO (transferencia con confirmación manual)

   Llena "numero" y "titular" de cada medio. Si un medio
   queda con numero vacío, al cliente le decimos que le
   enviamos los datos para pagar.
   Para ocultar un medio, pon activo: false.
   ====================================================== */
const PAGOS = [
  {
    id: "nequi",
    nombre: "Nequi",
    activo: true,
    numero: "",          // ej: "300 123 4567"
    titular: "",         // ej: "Juan Sandoval"
    instrucciones: "Envía el valor exacto desde tu app Nequi al número indicado."
  },
  {
    id: "daviplata",
    nombre: "Daviplata",
    activo: true,
    numero: "",
    titular: "",
    instrucciones: "Envía el valor exacto desde tu app Daviplata al número indicado."
  },
  {
    id: "breb",
    nombre: "Bre-B (llave)",
    activo: true,
    numero: "",          // la llave Bre-B: celular, correo, cédula o alfanumérica
    titular: "",
    instrucciones: "Desde la app de tu banco, elige transferir con llave Bre-B y usa la llave indicada."
  },
  {
    id: "transferencia",
    nombre: "Transferencia bancaria",
    activo: true,
    numero: "",          // ej: "Bancolombia ahorros 123-456789-00"
    titular: "",
    instrucciones: "Transfiere el valor exacto a la cuenta indicada."
  }
];

/* ======================================================
   REDES SOCIALES (pie de página)
   Pega el enlace completo de cada red. Si una red queda
   vacía (""), su enlace no se muestra en la web.
   WhatsApp usa WHATSAPP_NEGOCIO (arriba), no va aquí.
   ====================================================== */
const REDES = {
  facebook: "https://www.facebook.com/profile.php?id=61558430613116",
  instagram: "https://www.instagram.com/draxon_motos/",
  tiktok: "https://www.tiktok.com/@draxon.motos"
};
