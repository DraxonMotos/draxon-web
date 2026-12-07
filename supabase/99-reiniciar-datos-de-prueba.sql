-- ======================================================
-- DRAXON MOTOS · REINICIAR DATOS DE PRUEBA  ⚠ BORRA DATOS ⚠
-- Para dejar todo en cero antes de empezar a operar de verdad.
--
-- Cómo usarlo:
--  1. Pegar COMPLETO en Supabase → SQL Editor → New query.
--  2. Cambiar las dos líneas marcadas con  <<< CAMBIAR  abajo.
--  3. Run.  NO lo guardes como consulta: es de una sola vez.
--
-- Qué borra SIEMPRE:
--  pedidos, movimientos de inventario, ventas/prefacturas, compras,
--  pagos y registro de proveedores, empleados, liquidaciones de
--  nómina y todos los asientos contables.
-- Qué NO toca: administradores, datos de la empresa (cont_config).
-- Productos: según la opción de abajo.
-- ======================================================

do $$
declare
  -- <<< CAMBIAR: escribe BORRAR (en mayúsculas) para confirmar
  v_confirmacion text := 'escribe aqui';

  -- <<< CAMBIAR: false = deja los productos con stock 0 y costo 0
  --               true  = borra también los productos (catálogo vacío)
  v_borrar_productos boolean := false;

  v_tabla text;
begin
  if v_confirmacion <> 'BORRAR' then
    raise exception 'No se borró nada. Escribe BORRAR en v_confirmacion para confirmar.';
  end if;

  -- Contabilidad, compras, proveedores y nómina (solo las tablas que existan)
  foreach v_tabla in array array[
    'cont_pagos_proveedor', 'cont_compras', 'cont_proveedores',
    'cont_liquidaciones', 'cont_empleados', 'cont_facturas',
    'cont_lineas', 'cont_asientos'
  ] loop
    if to_regclass('public.' || v_tabla) is not null then
      execute format('truncate table public.%I restart identity cascade', v_tabla);
    end if;
  end loop;

  if to_regclass('public.cont_facturas_seq') is not null then
    alter sequence public.cont_facturas_seq restart with 1;
  end if;

  -- Pedidos e inventario
  truncate table public.pedido_items, public.pedidos, public.movimientos restart identity cascade;

  if v_borrar_productos then
    truncate table public.productos restart identity cascade;
  else
    update public.productos set stock = 0, reservado = 0, costo = 0;
  end if;

  raise notice 'Listo: datos de prueba borrados.';
end;
$$;

-- Comprobación (debe mostrar todo en 0)
select
  (select count(*) from public.pedidos)                      as pedidos,
  (select count(*) from public.movimientos)                  as movimientos,
  (select coalesce(sum(stock), 0) from public.productos)     as unidades_en_stock,
  (select count(*) from public.productos)                    as productos_en_catalogo;
