-- ======================================================
-- DRAXON MOTOS · PRODUCTOS INICIALES
-- Correr UNA sola vez, después de 01-crear-base-de-datos.sql.
-- Crea los 6 productos de prueba y registra su stock inicial.
-- (Si ya existen, no hace nada.)
-- ======================================================
do $$
declare
  r record;
  v_id bigint;
begin
  for r in
    select * from (values
      ('DRX-GUA-001', 'Guantes Urban',       'Guantes',      89000,  'img/Guantes.png',     'Guantes cómodos y funcionales para recorridos urbanos.', 10, true),
      ('DRX-SEG-001', 'Candado de Disco',    'Seguridad',    69000,  'img/Candado.png',     'Protección adicional para tu motocicleta.',               8, true),
      ('DRX-IMP-001', 'Impermeable Rider',   'Impermeables', 119000, 'img/Impermeable.png', 'Protección contra lluvia para ciudad y carretera.',        6, true),
      ('DRX-ACC-001', 'Balaclava Draxon',    'Accesorios',   35000,  'img/Balaclava.png',   'Mayor comodidad dentro del casco.',                       15, false),
      ('DRX-ACC-002', 'Pulpo Elástico',      'Accesorios',   29000,  'img/Pulpo.png',       'Ideal para asegurar objetos y equipaje ligero.',          12, false),
      ('DRX-PRO-001', 'Chaqueta Reflectiva', 'Protección',   149000, 'img/Reflectivo.png',  'Mayor visibilidad para recorridos nocturnos.',             5, false)
    ) as t(sku, nombre, categoria, precio, imagen, descripcion, stock, destacado)
  loop
    if not exists (select 1 from public.productos where sku = r.sku) then
      insert into public.productos (sku, nombre, categoria, precio, imagen, descripcion, destacado)
      values (r.sku, r.nombre, r.categoria, r.precio, r.imagen, r.descripcion, r.destacado)
      returning id into v_id;

      perform public._mover_stock(v_id, 'entrada', r.stock, 'Inventario inicial', '');
    end if;
  end loop;
end;
$$;
