-- ======================================================
-- DRAXON MOTOS · PAGOS Y STOCK APARTADO
-- Pegar COMPLETO en Supabase → SQL Editor → New query → Run.
-- Correr DESPUÉS de 01-crear-base-de-datos.sql.
-- Se puede volver a correr sin perder datos.
--
-- Qué cambia:
--  * Un pedido nuevo queda "Pendiente de pago" y APARTA las unidades
--    (no las descuenta del stock físico).
--  * Al marcarlo "Pagado" se registra la salida real del inventario.
--  * Si en 24 horas no se paga, se cancela solo y libera lo apartado.
-- ======================================================


-- =========================
-- COLUMNAS NUEVAS
-- =========================
alter table public.productos
  add column if not exists reservado integer not null default 0;

alter table public.pedidos
  add column if not exists metodo_pago      text not null default 'transferencia',
  add column if not exists vence_en         timestamptz,
  add column if not exists pagado_en        timestamptz,
  add column if not exists referencia_pago  text not null default '',
  add column if not exists stock_descontado boolean not null default true;
-- (default true: los pedidos viejos ya habían descontado stock)

-- Reglas de stock: lo apartado nunca supera lo físico
alter table public.productos drop constraint if exists productos_reservado_check;
alter table public.productos
  add constraint productos_reservado_check check (reservado >= 0 and reservado <= stock);

-- Nuevo estado "Pendiente de pago"
alter table public.pedidos drop constraint if exists pedidos_estado_check;
alter table public.pedidos
  add constraint pedidos_estado_check
  check (estado in ('Pendiente de pago', 'Recibido', 'Pagado', 'Enviado', 'Entregado', 'Cancelado'));

alter table public.pedidos alter column estado set default 'Pendiente de pago';

create index if not exists pedidos_pendientes_idx
  on public.pedidos (vence_en) where estado = 'Pendiente de pago';


-- =========================
-- MOVER STOCK (respeta lo apartado)
-- =========================
create or replace function public._mover_stock(
  p_producto bigint, p_tipo text, p_cantidad integer,
  p_motivo text, p_referencia text
)
returns public.movimientos
language plpgsql security definer set search_path = public
as $$
declare
  v_prod public.productos;
  v_despues integer;
  v_mov public.movimientos;
begin
  select * into v_prod from public.productos where id = p_producto for update;
  if not found then
    raise exception 'Producto no encontrado';
  end if;

  if p_tipo not in ('entrada', 'salida', 'ajuste') then
    raise exception 'Tipo de movimiento no válido';
  end if;
  if p_cantidad is null or p_cantidad < 0 or (p_tipo <> 'ajuste' and p_cantidad = 0) then
    raise exception 'Escribe una cantidad válida';
  end if;

  v_despues := case p_tipo
    when 'entrada' then v_prod.stock + p_cantidad
    when 'salida'  then v_prod.stock - p_cantidad
    else p_cantidad
  end;

  if v_despues < 0 then
    raise exception 'Solo hay % % de %', v_prod.stock,
      case when v_prod.stock = 1 then 'unidad' else 'unidades' end, v_prod.nombre;
  end if;

  if v_despues < v_prod.reservado then
    raise exception 'De % hay % apartadas en pedidos pendientes de pago. El stock no puede quedar por debajo de eso.',
      v_prod.nombre, v_prod.reservado;
  end if;

  update public.productos set stock = v_despues where id = p_producto;

  insert into public.movimientos
    (producto_id, tipo, cantidad, stock_antes, stock_despues, motivo, referencia, usuario)
  values
    (p_producto, p_tipo,
     case when p_tipo = 'ajuste' then v_despues - v_prod.stock else p_cantidad end,
     v_prod.stock, v_despues, coalesce(trim(p_motivo), ''), coalesce(trim(p_referencia), ''),
     auth.uid())
  returning * into v_mov;

  return v_mov;
end;
$$;


-- =========================
-- AYUDANTES DE PEDIDOS
-- =========================

-- Libera lo apartado de un pedido pendiente (uso interno)
create or replace function public._liberar_apartado(p_numero text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_item public.pedido_items;
begin
  for v_item in
    select * from public.pedido_items where pedido = p_numero order by producto_id
  loop
    update public.productos
    set reservado = greatest(reservado - v_item.cantidad, 0)
    where id = v_item.producto_id;
  end loop;
end;
$$;

-- Convierte lo apartado en salida real de inventario (uso interno)
create or replace function public._descontar_pedido(p_numero text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_item public.pedido_items;
begin
  for v_item in
    select * from public.pedido_items where pedido = p_numero order by producto_id
  loop
    update public.productos
    set reservado = greatest(reservado - v_item.cantidad, 0)
    where id = v_item.producto_id;

    perform public._mover_stock(v_item.producto_id, 'salida', v_item.cantidad,
                                'Venta tienda online', p_numero);
  end loop;

  update public.pedidos set stock_descontado = true where numero = p_numero;
end;
$$;

-- Cancela los pedidos pendientes que ya vencieron (uso interno)
create or replace function public._cancelar_vencidos()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_numero text;
  v_total integer := 0;
begin
  for v_numero in
    select numero from public.pedidos
    where estado = 'Pendiente de pago' and vence_en < now()
    order by numero
    for update skip locked
  loop
    perform public._liberar_apartado(v_numero);
    update public.pedidos
    set estado = 'Cancelado',
        historial = historial || jsonb_build_array(
          jsonb_build_object('estado', 'Cancelado', 'fecha', now(), 'nota', 'Venció sin pago'))
    where numero = v_numero;
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$$;

-- Pedido en JSON (ahora con datos de pago)
create or replace function public._pedido_json(p_numero text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'numero', p.numero,
    'fecha', p.fecha,
    'estado', p.estado,
    'cliente', p.cliente,
    'total', p.total,
    'metodoPago', p.metodo_pago,
    'venceEn', p.vence_en,
    'pagadoEn', p.pagado_en,
    'referenciaPago', p.referencia_pago,
    'stockDevuelto', p.stock_devuelto,
    'historial', p.historial,
    'productos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.producto_id, 'nombre', i.nombre, 'sku', i.sku,
        'precio', i.precio, 'cantidad', i.cantidad) order by i.id)
      from public.pedido_items i where i.pedido = p.numero
    ), '[]'::jsonb)
  )
  from public.pedidos p
  where p.numero = p_numero;
$$;


-- =========================
-- TIENDA
-- =========================

-- Catálogo: "stock" ahora es lo DISPONIBLE (físico menos apartado).
-- Antes de responder, libera los pedidos vencidos.
create or replace function public.listar_productos()
returns table (
  id bigint, sku text, nombre text, categoria text, precio integer,
  imagen text, descripcion text, stock integer, destacado boolean
)
language plpgsql volatile security definer set search_path = public
as $$
begin
  perform public._cancelar_vencidos();
  return query
    select p.id, p.sku, p.nombre, p.categoria, p.precio, p.imagen, p.descripcion,
           greatest(p.stock - p.reservado, 0), p.destacado
    from public.productos p
    where p.activo
    order by p.destacado desc, p.id;
end;
$$;

-- Crea el pedido "Pendiente de pago" y APARTA las unidades por 24 horas
drop function if exists public.crear_pedido(jsonb, jsonb);
create or replace function public.crear_pedido(
  p_cliente jsonb, p_items jsonb, p_metodo_pago text default 'transferencia'
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_item jsonb;
  v_prod public.productos;
  v_cant integer;
  v_disponible integer;
  v_errores text[] := '{}';
  v_numero text;
  v_total integer := 0;
  v_alfabeto text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  v_cliente jsonb;
  v_metodo text := lower(trim(coalesce(p_metodo_pago, '')));
begin
  perform public._cancelar_vencidos();

  if v_metodo not in ('nequi', 'daviplata', 'breb', 'transferencia') then
    return jsonb_build_object('ok', false, 'errores', jsonb_build_array('Elige un medio de pago.'));
  end if;

  v_cliente := jsonb_build_object(
    'nombre',    left(trim(coalesce(p_cliente->>'nombre', '')), 120),
    'telefono',  left(trim(coalesce(p_cliente->>'telefono', '')), 40),
    'correo',    left(trim(coalesce(p_cliente->>'correo', '')), 120),
    'ciudad',    left(trim(coalesce(p_cliente->>'ciudad', '')), 80),
    'direccion', left(trim(coalesce(p_cliente->>'direccion', '')), 200),
    'notas',     left(trim(coalesce(p_cliente->>'notas', '')), 500)
  );
  if v_cliente->>'nombre' = '' or v_cliente->>'telefono' = ''
     or v_cliente->>'ciudad' = '' or v_cliente->>'direccion' = '' then
    return jsonb_build_object('ok', false, 'errores', jsonb_build_array('Faltan datos de entrega.'));
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('ok', false, 'errores', jsonb_build_array('El carrito está vacío.'));
  end if;

  -- Bloquea los productos (en orden) y valida lo DISPONIBLE
  for v_item in
    select value from jsonb_array_elements(p_items) order by (value->>'id')::bigint
  loop
    v_cant := coalesce((v_item->>'cantidad')::integer, 0);
    select * into v_prod from public.productos
      where id = (v_item->>'id')::bigint for update;

    if not found or not v_prod.activo then
      v_errores := v_errores || format('%s ya no está disponible.', coalesce(v_item->>'nombre', 'Un producto'));
    else
      v_disponible := v_prod.stock - v_prod.reservado;
      if v_cant < 1 or v_cant > 100 then
        v_errores := v_errores || format('Cantidad no válida para %s.', v_prod.nombre);
      elsif v_cant > v_disponible then
        v_errores := v_errores || case
          when v_disponible <= 0 then format('%s se agotó.', v_prod.nombre)
          when v_disponible = 1 then format('De %s solo queda 1 unidad.', v_prod.nombre)
          else format('De %s solo quedan %s unidades.', v_prod.nombre, v_disponible)
        end;
      end if;
    end if;
  end loop;

  if array_length(v_errores, 1) > 0 then
    return jsonb_build_object('ok', false, 'errores', to_jsonb(v_errores));
  end if;

  loop
    v_numero := 'DRX-';
    for i in 1..6 loop
      v_numero := v_numero || substr(v_alfabeto, 1 + floor(random() * length(v_alfabeto))::int, 1);
    end loop;
    exit when not exists (select 1 from public.pedidos where numero = v_numero);
  end loop;

  insert into public.pedidos
    (numero, cliente, total, estado, metodo_pago, vence_en, stock_descontado, historial)
  values
    (v_numero, v_cliente, 0, 'Pendiente de pago', v_metodo, now() + interval '24 hours', false,
     jsonb_build_array(jsonb_build_object('estado', 'Pendiente de pago', 'fecha', now())));

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cantidad')::integer;
    select * into v_prod from public.productos where id = (v_item->>'id')::bigint;

    insert into public.pedido_items (pedido, producto_id, nombre, sku, precio, cantidad)
    values (v_numero, v_prod.id, v_prod.nombre, v_prod.sku, v_prod.precio, v_cant);

    update public.productos set reservado = reservado + v_cant where id = v_prod.id;
    v_total := v_total + v_prod.precio * v_cant;
  end loop;

  update public.pedidos set total = v_total where numero = v_numero;

  return jsonb_build_object('ok', true, 'pedido', public._pedido_json(v_numero));
end;
$$;

-- Consulta pública: también cancela vencidos para mostrar el estado real
create or replace function public.consultar_pedido(p_numero text, p_telefono text)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_pedido public.pedidos;
begin
  perform public._cancelar_vencidos();

  select * into v_pedido from public.pedidos
  where numero = upper(trim(p_numero));

  if not found
     or regexp_replace(v_pedido.cliente->>'telefono', '\D', '', 'g')
        <> regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g')
     or regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g') = '' then
    return null;
  end if;

  return public._pedido_json(v_pedido.numero);
end;
$$;


-- =========================
-- ADMINISTRACIÓN
-- =========================
create or replace function public.admin_listar_productos()
returns setof public.productos
language plpgsql volatile security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  perform public._cancelar_vencidos();
  return query select * from public.productos order by id;
end;
$$;

create or replace function public.admin_listar_pedidos(p_limite integer default 500)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  perform public._cancelar_vencidos();
  return coalesce((
    select jsonb_agg(public._pedido_json(numero) order by fecha desc)
    from (select numero, fecha from public.pedidos
          order by fecha desc limit least(greatest(p_limite, 1), 5000)) t
  ), '[]'::jsonb);
end;
$$;

drop function if exists public.admin_cambiar_estado_pedido(text, text);
create or replace function public.admin_cambiar_estado_pedido(
  p_numero text, p_estado text, p_referencia_pago text default ''
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_pedido public.pedidos;
  v_item public.pedido_items;
  v_pagar boolean;
begin
  perform public._exigir_admin();

  if p_estado not in ('Pagado', 'Enviado', 'Entregado', 'Cancelado') then
    raise exception 'Estado no válido.';
  end if;

  select * into v_pedido from public.pedidos where numero = p_numero for update;
  if not found then raise exception 'Pedido no encontrado.'; end if;
  if v_pedido.estado = 'Cancelado' then
    raise exception 'Un pedido cancelado no se puede reactivar.';
  end if;
  if v_pedido.estado = p_estado then
    return public._pedido_json(p_numero);
  end if;

  v_pagar := v_pedido.estado = 'Pendiente de pago' and p_estado in ('Pagado', 'Enviado', 'Entregado');

  -- Pendiente → pagado (o directo a enviado/entregado): sale del inventario
  if v_pagar then
    perform public._descontar_pedido(p_numero);
    update public.pedidos
    set pagado_en = now(),
        referencia_pago = left(trim(coalesce(p_referencia_pago, '')), 120),
        vence_en = null
    where numero = p_numero;
  end if;

  -- Cancelar
  if p_estado = 'Cancelado' then
    if v_pedido.estado = 'Pendiente de pago' then
      perform public._liberar_apartado(p_numero);
    elsif v_pedido.stock_descontado and not v_pedido.stock_devuelto then
      for v_item in select * from public.pedido_items where pedido = p_numero loop
        perform public._mover_stock(v_item.producto_id, 'entrada', v_item.cantidad,
                                    'Pedido cancelado', p_numero);
      end loop;
      update public.pedidos set stock_devuelto = true where numero = p_numero;
    end if;
  end if;

  update public.pedidos
  set estado = p_estado,
      historial = historial || jsonb_build_array(jsonb_build_object('estado', p_estado, 'fecha', now()))
  where numero = p_numero;

  return public._pedido_json(p_numero);
end;
$$;


-- =========================
-- PERMISOS
-- =========================
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.listar_productos()                        to anon, authenticated;
grant execute on function public.crear_pedido(jsonb, jsonb, text)          to anon, authenticated;
grant execute on function public.consultar_pedido(text, text)              to anon, authenticated;
grant execute on function public.es_admin()                                to authenticated;

grant execute on function public.admin_listar_productos()                                      to authenticated;
grant execute on function public.admin_guardar_producto(jsonb)                                 to authenticated;
grant execute on function public.admin_registrar_movimiento(bigint, text, integer, text, text) to authenticated;
grant execute on function public.admin_listar_movimientos(integer)                             to authenticated;
grant execute on function public.admin_listar_pedidos(integer)                                 to authenticated;
grant execute on function public.admin_cambiar_estado_pedido(text, text, text)                 to authenticated;
