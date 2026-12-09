-- ======================================================
-- DRAXON MOTOS · 11 · MÁS PRODUCTOS Y CASCOS
-- Agrega 12 accesorios y 3 cascos de marca al inventario.
--
-- * Quedan con STOCK 0 y COSTO 0: el stock y el costo entran
--   cuando registres la compra al proveedor en el panel.
-- * Los precios son de referencia del mercado colombiano
--   (dic 2026, IVA incluido). Ajústalos en el panel antes de vender.
-- * Quedan OCULTOS en la tienda (activo = false) para que no salgan
--   como "Agotado" ni sin foto. Cuando tengas foto y stock, en el panel
--   edita el producto y márcalo como visible.
-- * Si un producto ya existe (mismo SKU), no lo toca.
-- * Correr después del 10. Se puede correr más de una vez.
-- ======================================================
insert into public.productos (sku, nombre, categoria, precio, imagen, descripcion, destacado, activo)
select t.sku, t.nombre, t.categoria, t.precio, t.imagen, t.descripcion, t.destacado, false
from (values
  -- Cascos de marca (fotos oficiales del proveedor)
  ('DRX-CAS-001', 'Casco Shaft SH-526 Integral',  'Cascos',        329000, 'img/Casco-Shaft.png',   'Casco integral certificado, visor antirrayas y ventilación frontal. Ideal para ciudad y carretera.', true),
  ('DRX-CAS-002', 'Casco ICH 501SP Integral',      'Cascos',        289000, 'img/Casco-ICH.png',     'Casco integral liviano con gafa solar interna y forro removible y lavable.',                        true),
  ('DRX-CAS-003', 'Casco MT Thunder 4 SV',          'Cascos',        449000, 'img/Casco-MT.png',      'Casco integral deportivo con visor solar, cierre micrométrico y certificación internacional.',     false),
  -- Electrónica
  ('DRX-ELE-001', 'Intercomunicador Bluetooth',    'Electrónica',   159000, 'img/Intercomunicador.png', 'Música, llamadas y GPS en el casco. Habla con tu parrillero o con otro motero.',               true),
  ('DRX-ELE-002', 'Cargador USB para Moto',        'Electrónica',    45000, 'img/Cargador-USB.png',  'Doble puerto USB con carga rápida y tapa contra agua. Se instala al manubrio.',                    false),
  ('DRX-ACC-003', 'Soporte de Celular Aluminio',   'Accesorios',     59000, 'img/Soporte-Celular.png', 'Soporte firme para manubrio con seguro antivibración. Para celulares de 4,7" a 7".',            false),
  -- Iluminación
  ('DRX-ILU-001', 'Exploradoras LED (par)',        'Iluminación',   129000, 'img/Exploradoras.png',  'Luces LED auxiliares de alta potencia con soporte y switch. Más visibilidad de noche.',            false),
  -- Protección
  ('DRX-PRO-002', 'Rodilleras Protectoras',        'Protección',     89000, 'img/Rodilleras.png',    'Rodilleras y canilleras con protector rígido y correas ajustables.',                              false),
  ('DRX-PRO-003', 'Chaleco Reflectivo',            'Protección',     35000, 'img/Chaleco.png',       'Chaleco liviano de alta visibilidad con cintas reflectivas. Se pone sobre la chaqueta.',          false),
  -- Impermeables
  ('DRX-IMP-002', 'Cubrebotas Impermeables',       'Impermeables',   49000, 'img/Cubrebotas.png',    'Protegen tus zapatos de la lluvia y el barro. Suela antideslizante.',                             false),
  -- Accesorios
  ('DRX-ACC-004', 'Cuello Multifuncional',         'Accesorios',     25000, 'img/Cuello.png',        'Protege del sol, el polvo y el frío. Tela respirable de secado rápido.',                          false),
  ('DRX-ACC-005', 'Pijama para Moto (cubremoto)',  'Accesorios',     69000, 'img/Cubremoto.png',     'Funda impermeable con protección UV y bolsa para guardarla.',                                    false),
  -- Equipaje
  ('DRX-EQU-001', 'Baúl Trasero 30 L',             'Equipaje',      169000, 'img/Baul.png',          'Baúl con base universal, llave y espacio para un casco integral.',                               false),
  ('DRX-EQU-002', 'Morral Impermeable 25 L',       'Equipaje',      119000, 'img/Morral.png',        'Morral sellado contra el agua con cintas reflectivas. Para el diario y la ruta.',                false),
  -- Mantenimiento
  ('DRX-MAN-001', 'Lubricante de Cadena 400 ml',   'Mantenimiento',  32000, 'img/Lubricante.png',    'Protege la cadena del desgaste y la corrosión. No salpica.',                                     false)
) as t(sku, nombre, categoria, precio, imagen, descripcion, destacado)
where not exists (select 1 from public.productos p where p.sku = t.sku);

-- Revisión: deben aparecer los productos nuevos
select sku, nombre, categoria, precio, stock, activo from public.productos
where sku like 'DRX-CAS-%' or sku in ('DRX-ELE-001','DRX-ELE-002','DRX-ACC-003','DRX-ILU-001','DRX-PRO-002',
  'DRX-PRO-003','DRX-IMP-002','DRX-ACC-004','DRX-ACC-005','DRX-EQU-001','DRX-EQU-002','DRX-MAN-001')
order by categoria, nombre;
