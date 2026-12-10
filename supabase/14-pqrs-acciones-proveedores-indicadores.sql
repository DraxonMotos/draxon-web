-- ======================================================
-- DRAXON MOTOS · SISTEMA DE GESTIÓN, ETAPA 3
-- PQRS y garantías (FOR-004), acciones correctivas y de
-- mejora (FOR-002), evaluación de proveedores (FOR-005) y
-- tablero de indicadores (FOR-001).
--
-- Pegar COMPLETO en Supabase → SQL Editor → New query → Run.
-- Correr DESPUÉS de 13-documentos-administrativos.sql.
-- Se puede volver a correr sin perder datos.
--
-- OJO con el orden: si vuelves a correr el 04, corre después
-- 05, 06, 07, 09, 10, 12, 13 y este 14.
-- ======================================================


-- =========================
-- DÍAS HÁBILES (Colombia)
-- Festivos 2026 y 2027. En diciembre de 2027 hay que
-- agregar los de 2028 (insert into public.sg_festivos ...).
-- =========================
create table if not exists public.sg_festivos (
  fecha  date primary key,
  nombre text not null
);
alter table public.sg_festivos enable row level security;
revoke all on public.sg_festivos from anon, authenticated;

insert into public.sg_festivos (fecha, nombre) values
  ('2026-01-01', 'Año Nuevo'), ('2026-01-12', 'Reyes Magos'), ('2026-03-23', 'San José'),
  ('2026-04-02', 'Jueves Santo'), ('2026-04-03', 'Viernes Santo'), ('2026-05-01', 'Día del Trabajo'),
  ('2026-05-18', 'Ascensión'), ('2026-06-08', 'Corpus Christi'), ('2026-06-15', 'Sagrado Corazón'),
  ('2026-06-29', 'San Pedro y San Pablo'), ('2026-07-20', 'Independencia'), ('2026-08-07', 'Batalla de Boyacá'),
  ('2026-08-17', 'Asunción de la Virgen'), ('2026-10-12', 'Día de la Raza'), ('2026-11-02', 'Todos los Santos'),
  ('2026-11-16', 'Independencia de Cartagena'), ('2026-12-08', 'Inmaculada Concepción'), ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo'), ('2027-01-11', 'Reyes Magos'), ('2027-03-22', 'San José'),
  ('2027-03-25', 'Jueves Santo'), ('2027-03-26', 'Viernes Santo'), ('2027-05-01', 'Día del Trabajo'),
  ('2027-05-10', 'Ascensión'), ('2027-05-31', 'Corpus Christi'), ('2027-06-07', 'Sagrado Corazón'),
  ('2027-07-05', 'San Pedro y San Pablo'), ('2027-07-20', 'Independencia'), ('2027-08-07', 'Batalla de Boyacá'),
  ('2027-08-16', 'Asunción de la Virgen'), ('2027-10-18', 'Día de la Raza'), ('2027-11-01', 'Todos los Santos'),
  ('2027-11-15', 'Independencia de Cartagena'), ('2027-12-08', 'Inmaculada Concepción'), ('2027-12-25', 'Navidad')
on conflict (fecha) do nothing;

-- Días hábiles entre dos fechas (sin contar el día inicial)
create or replace function public._sg_dias_habiles(p_desde date, p_hasta date)
returns integer
language sql stable set search_path = public
as $$
  select count(*)::integer
  from generate_series(p_desde + 1, p_hasta, interval '1 day') d
  where extract(isodow from d) < 6
    and not exists (select 1 from public.sg_festivos f where f.fecha = d::date);
$$;

-- Fecha que resulta de sumar n días hábiles
create or replace function public._sg_sumar_habiles(p_desde date, p_dias integer)
returns date
language plpgsql stable set search_path = public
as $$
declare
  v date := p_desde;
  n integer := 0;
begin
  while n < p_dias loop
    v := v + 1;
    if extract(isodow from v) < 6 and not exists (select 1 from public.sg_festivos where fecha = v) then
      n := n + 1;
    end if;
  end loop;
  return v;
end;
$$;

create or replace function public._sg_hoy()
returns date language sql stable as $$ select (now() at time zone 'America/Bogota')::date $$;


-- =========================
-- AJUSTES DEL SISTEMA
-- =========================
create table if not exists public.sg_config (
  clave text primary key,
  valor text not null
);
alter table public.sg_config enable row level security;
revoke all on public.sg_config from anon, authenticated;
insert into public.sg_config values ('plazo_entrega_dias_habiles', '5') on conflict do nothing;


-- =========================
-- PQRS Y GARANTÍAS (DRX-SGC-FOR-004)
-- =========================
create table if not exists public.sg_pqrs (
  id             bigint generated always as identity primary key,
  numero         text not null unique,
  fecha          date not null default (now() at time zone 'America/Bogota')::date,
  cliente        text not null,
  contacto       text not null default '',
  pedido         text not null default '',
  canal          text not null check (canal in ('WhatsApp', 'Correo', 'Redes', 'Web', 'Local')),
  tipo           text not null check (tipo in ('Petición', 'Queja', 'Reclamo', 'Sugerencia', 'Felicitación', 'Garantía', 'Retracto')),
  descripcion    text not null,
  respuesta      text not null default '',
  estado         text not null default 'Abierto' check (estado in ('Abierto', 'En trámite', 'Cerrado')),
  fecha_cierre   date,
  causa_draxon   boolean,
  devolucion     boolean not null default false,
  encuesta_id    bigint references public.sg_encuestas(id) on delete set null,
  creado         timestamptz not null default now()
);
create index if not exists sg_pqrs_fecha_idx on public.sg_pqrs (fecha desc);

-- =========================
-- ACCIONES CORRECTIVAS Y DE MEJORA (DRX-SGC-FOR-002)
-- =========================
create table if not exists public.sg_acciones (
  id                  bigint generated always as identity primary key,
  numero              text not null unique,
  fecha_apertura      date not null default (now() at time zone 'America/Bogota')::date,
  tipo                text not null check (tipo in ('Correctiva', 'De mejora')),
  origen              text not null check (origen in ('Indicador', 'PQRS / garantía', 'Autoevaluación', 'Reporte ético', 'Idea de mejora')),
  proceso             text not null default '',
  reportado_por       text not null default '',
  descripcion         text not null,
  correccion          text not null default '',
  fecha_correccion    date,
  porques             jsonb not null default '[]'::jsonb,
  causa               text not null default '',
  plan                jsonb not null default '[]'::jsonb,   -- [{actividad, responsable, fecha, evidencia, hecho}]
  fecha_verificacion  date,
  reocurrio           boolean,
  resultado           text check (resultado in ('Eficaz', 'No eficaz')),
  verifico            text not null default '',
  estado              text not null default 'Abierta' check (estado in ('Abierta', 'En ejecución', 'Cerrada')),
  pqrs_id             bigint references public.sg_pqrs(id) on delete set null,
  creado              timestamptz not null default now()
);

-- =========================
-- EVALUACIÓN DE PROVEEDORES (DRX-SGC-FOR-005)
-- =========================
create table if not exists public.sg_eval_proveedores (
  id            bigint generated always as identity primary key,
  proveedor_id  bigint not null references public.cont_proveedores(id) on delete cascade,
  fecha         date not null default (now() at time zone 'America/Bogota')::date,
  tipo          text not null check (tipo in ('Selección', 'Periódica')),
  diligencia    jsonb not null default '[]'::jsonb,   -- [{item, ok, obs}]
  calidad       smallint not null check (calidad between 1 and 5),
  cumplimiento  smallint not null check (cumplimiento between 1 and 5),
  precio        smallint not null check (precio between 1 and 5),
  servicio      smallint not null check (servicio between 1 and 5),
  legalidad     smallint not null check (legalidad between 1 and 5),
  puntaje       smallint not null,
  resultado     text not null check (resultado in ('Preferido', 'Aprobado', 'Condicionado')),
  mejorar       text not null default '',
  decision      text not null default '',
  evaluo        text not null default '',
  creado        timestamptz not null default now()
);
create index if not exists sg_eval_prov_idx on public.sg_eval_proveedores (proveedor_id, fecha desc);

-- =========================
-- DATOS QUE SE ESCRIBEN A MANO EN EL TABLERO (FOR-001)
-- =========================
create table if not exists public.sg_indicadores_mes (
  anio                integer not null,
  mes                 integer not null check (mes between 1 and 12),
  mensajes_recibidos  integer,
  mensajes_rapidos    integer,
  no_cumplieron       text not null default '',
  causa               text not null default '',
  accion              text not null default '',
  analizo             text not null default '',
  primary key (anio, mes)
);

alter table public.sg_pqrs              enable row level security;
alter table public.sg_acciones          enable row level security;
alter table public.sg_eval_proveedores  enable row level security;
alter table public.sg_indicadores_mes   enable row level security;
revoke all on public.sg_pqrs, public.sg_acciones, public.sg_eval_proveedores, public.sg_indicadores_mes
  from anon, authenticated;


-- =========================
-- PQRS: FUNCIONES
-- =========================
create or replace function public._sg_pqrs_json(r public.sg_pqrs)
returns jsonb
language sql stable set search_path = public
as $$
  select to_jsonb(r) || jsonb_build_object(
    'vence', public._sg_sumar_habiles(r.fecha, 15),
    'dias_habiles', public._sg_dias_habiles(r.fecha, coalesce(r.fecha_cierre, public._sg_hoy())),
    'accion', (select a.numero from public.sg_acciones a where a.pqrs_id = r.id order by a.id limit 1)
  );
$$;

create or replace function public.admin_sg_listar_pqrs()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return coalesce((select jsonb_agg(public._sg_pqrs_json(p) order by p.fecha desc, p.id desc)
                   from public.sg_pqrs p), '[]'::jsonb);
end;
$$;

create or replace function public.admin_sg_guardar_pqrs(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_estado text := coalesce(nullif(p->>'estado', ''), 'Abierto');
  v_cierre date := nullif(p->>'fecha_cierre', '')::date;
  v_numero text;
  v_n integer;
begin
  perform public._exigir_admin();
  if trim(coalesce(p->>'cliente', '')) = '' then raise exception 'Escribe el nombre del cliente.'; end if;
  if trim(coalesce(p->>'descripcion', '')) = '' then raise exception 'Describe el caso.'; end if;
  if v_estado = 'Cerrado' then
    if trim(coalesce(p->>'respuesta', '')) = '' then raise exception 'Para cerrar el caso escribe la respuesta o solución.'; end if;
    if nullif(p->>'causa_draxon', '') is null then raise exception 'Para cerrar el caso indica si la causa fue de Draxon.'; end if;
    v_cierre := coalesce(v_cierre, public._sg_hoy());
  else
    v_cierre := null;
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('sg_pqrs_numero'));
    select coalesce(max(substring(numero from '(\d+)$')::integer), 0) + 1 into v_n from public.sg_pqrs;
    v_numero := 'PQR-' || lpad(v_n::text, 4, '0');
    insert into public.sg_pqrs (numero, fecha, cliente, contacto, pedido, canal, tipo, descripcion,
                                respuesta, estado, fecha_cierre, causa_draxon, devolucion, encuesta_id)
    values (v_numero,
            coalesce(nullif(p->>'fecha', '')::date, public._sg_hoy()),
            left(trim(p->>'cliente'), 120), left(trim(coalesce(p->>'contacto', '')), 160),
            upper(left(trim(coalesce(p->>'pedido', '')), 20)),
            p->>'canal', p->>'tipo', left(trim(p->>'descripcion'), 2000),
            left(trim(coalesce(p->>'respuesta', '')), 2000), v_estado, v_cierre,
            nullif(p->>'causa_draxon', '')::boolean, coalesce((p->>'devolucion')::boolean, false),
            nullif(p->>'encuesta_id', '')::bigint)
    returning id into v_id;
    return jsonb_build_object('id', v_id, 'numero', v_numero);
  end if;

  update public.sg_pqrs set
    fecha = coalesce(nullif(p->>'fecha', '')::date, fecha),
    cliente = left(trim(p->>'cliente'), 120),
    contacto = left(trim(coalesce(p->>'contacto', '')), 160),
    pedido = upper(left(trim(coalesce(p->>'pedido', '')), 20)),
    canal = p->>'canal', tipo = p->>'tipo',
    descripcion = left(trim(p->>'descripcion'), 2000),
    respuesta = left(trim(coalesce(p->>'respuesta', '')), 2000),
    estado = v_estado, fecha_cierre = v_cierre,
    causa_draxon = nullif(p->>'causa_draxon', '')::boolean,
    devolucion = coalesce((p->>'devolucion')::boolean, false)
  where id = v_id;
  if not found then raise exception 'El caso no existe.'; end if;
  return jsonb_build_object('id', v_id);
end;
$$;


-- =========================
-- ACCIONES: FUNCIONES
-- =========================
create or replace function public.admin_sg_listar_acciones()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(a) || jsonb_build_object('pqrs', (select numero from public.sg_pqrs q where q.id = a.pqrs_id))
                     order by a.fecha_apertura desc, a.id desc)
    from public.sg_acciones a), '[]'::jsonb);
end;
$$;

create or replace function public.admin_sg_guardar_accion(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_numero text;
  v_n integer;
  v_estado text := coalesce(nullif(p->>'estado', ''), 'Abierta');
  v_resultado text := nullif(p->>'resultado', '');
begin
  perform public._exigir_admin();
  if trim(coalesce(p->>'descripcion', '')) = '' then raise exception 'Describe el problema o la mejora.'; end if;
  if v_estado = 'Cerrada' then
    if v_resultado is distinct from 'Eficaz' then
      raise exception 'Solo se cierra cuando la verificación dice que fue eficaz. Si no fue eficaz, replantea el plan.';
    end if;
    if trim(coalesce(p->>'verifico', '')) = '' then raise exception 'Escribe quién verificó la eficacia.'; end if;
  end if;
  if jsonb_typeof(coalesce(p->'plan', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p->'porques', '[]'::jsonb)) <> 'array' then
    raise exception 'Datos del plan no válidos.';
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('sg_accion_numero'));
    select coalesce(max(substring(numero from '(\d+)$')::integer), 0) + 1 into v_n from public.sg_acciones;
    v_numero := 'AC-' || lpad(v_n::text, 3, '0');
    insert into public.sg_acciones (numero, fecha_apertura, tipo, origen, proceso, reportado_por, descripcion, pqrs_id)
    values (v_numero, coalesce(nullif(p->>'fecha_apertura', '')::date, public._sg_hoy()),
            p->>'tipo', p->>'origen', left(trim(coalesce(p->>'proceso', '')), 80),
            left(trim(coalesce(p->>'reportado_por', '')), 120), left(trim(p->>'descripcion'), 3000),
            nullif(p->>'pqrs_id', '')::bigint)
    returning id into v_id;
  end if;

  update public.sg_acciones set
    tipo = p->>'tipo', origen = p->>'origen',
    proceso = left(trim(coalesce(p->>'proceso', '')), 80),
    reportado_por = left(trim(coalesce(p->>'reportado_por', '')), 120),
    descripcion = left(trim(p->>'descripcion'), 3000),
    correccion = left(trim(coalesce(p->>'correccion', '')), 3000),
    fecha_correccion = nullif(p->>'fecha_correccion', '')::date,
    porques = coalesce(p->'porques', '[]'::jsonb),
    causa = left(trim(coalesce(p->>'causa', '')), 2000),
    plan = coalesce(p->'plan', '[]'::jsonb),
    fecha_verificacion = nullif(p->>'fecha_verificacion', '')::date,
    reocurrio = nullif(p->>'reocurrio', '')::boolean,
    resultado = v_resultado,
    verifico = left(trim(coalesce(p->>'verifico', '')), 120),
    estado = v_estado
  where id = v_id;
  if not found then raise exception 'La acción no existe.'; end if;
  return jsonb_build_object('id', v_id, 'numero', (select numero from public.sg_acciones where id = v_id));
end;
$$;


-- =========================
-- EVALUACIÓN DE PROVEEDORES: FUNCIONES
-- =========================
create or replace function public.admin_sg_listar_evaluaciones()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return jsonb_build_object(
    'proveedores', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nombre', c.nombre, 'nit', c.nit, 'activo', c.activo,
        'ultima', (select to_jsonb(e) from public.sg_eval_proveedores e
                   where e.proveedor_id = c.id order by e.fecha desc, e.id desc limit 1)
      ) order by c.nombre)
      from public.cont_proveedores c where c.activo), '[]'::jsonb),
    'evaluaciones', coalesce((
      select jsonb_agg(to_jsonb(e) || jsonb_build_object('proveedor', c.nombre) order by e.fecha desc, e.id desc)
      from public.sg_eval_proveedores e join public.cont_proveedores c on c.id = e.proveedor_id), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_sg_guardar_evaluacion(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_puntaje integer;
  v_resultado text;
  v_id bigint;
begin
  perform public._exigir_admin();
  if not exists (select 1 from public.cont_proveedores where id = nullif(p->>'proveedor_id', '')::bigint) then
    raise exception 'Elige el proveedor.';
  end if;
  if (select bool_or(nullif(p->>k, '') is null or (p->>k)::integer not between 1 and 5)
      from unnest(array['calidad', 'cumplimiento', 'precio', 'servicio', 'legalidad']) k) then
    raise exception 'Califica los cinco criterios de 1 a 5.';
  end if;
  v_puntaje := (p->>'calidad')::integer * 6 + (p->>'cumplimiento')::integer * 5 + (p->>'precio')::integer * 4
             + (p->>'servicio')::integer * 3 + (p->>'legalidad')::integer * 2;
  v_resultado := case when v_puntaje >= 85 then 'Preferido' when v_puntaje >= 70 then 'Aprobado' else 'Condicionado' end;

  insert into public.sg_eval_proveedores (proveedor_id, fecha, tipo, diligencia, calidad, cumplimiento, precio,
                                          servicio, legalidad, puntaje, resultado, mejorar, decision, evaluo)
  values ((p->>'proveedor_id')::bigint, coalesce(nullif(p->>'fecha', '')::date, public._sg_hoy()),
          coalesce(nullif(p->>'tipo', ''), 'Periódica'), coalesce(p->'diligencia', '[]'::jsonb),
          (p->>'calidad')::smallint, (p->>'cumplimiento')::smallint, (p->>'precio')::smallint,
          (p->>'servicio')::smallint, (p->>'legalidad')::smallint, v_puntaje, v_resultado,
          left(trim(coalesce(p->>'mejorar', '')), 1000), left(trim(coalesce(p->>'decision', '')), 1000),
          left(trim(coalesce(p->>'evaluo', '')), 120))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'puntaje', v_puntaje, 'resultado', v_resultado);
end;
$$;

create or replace function public.admin_sg_eliminar_evaluacion(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  delete from public.sg_eval_proveedores where id = p_id;
end;
$$;


-- =========================
-- TABLERO DE INDICADORES (FOR-001), MES A MES
-- =========================
create or replace function public.admin_sg_indicadores(p_anio integer)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_plazo integer := coalesce((select valor::integer from public.sg_config where clave = 'plazo_entrega_dias_habiles'), 5);
  v_meses jsonb := '[]'::jsonb;
  m integer;
  d1 date; d2 date;
  v_enc integer; v_sat integer;
  v_ent integer; v_ent_ok integer;
  v_dev integer;
  v_cer integer; v_cer_ok integer;
  v_man public.sg_indicadores_mes;
begin
  perform public._exigir_admin();
  for m in 1..12 loop
    d1 := make_date(p_anio, m, 1);
    d2 := (d1 + interval '1 month')::date - 1;

    -- 1. Satisfacción: encuestas con 4 o 5 en la pregunta 1
    select count(*), count(*) filter (where general >= 4) into v_enc, v_sat
    from public.sg_encuestas where (fecha at time zone 'America/Bogota')::date between d1 and d2;

    -- 2. Entregas a tiempo: entregados en el mes, en días hábiles desde el pago
    with ent as (
      select p.numero, p.pagado_en,
             (select max((h->>'fecha')::timestamptz) from jsonb_array_elements(p.historial) h
              where h->>'estado' = 'Entregado') as entregado_en
      from public.pedidos p where p.estado = 'Entregado'
    )
    select count(*),
           count(*) filter (where public._sg_dias_habiles(
               (coalesce(pagado_en, entregado_en) at time zone 'America/Bogota')::date,
               (entregado_en at time zone 'America/Bogota')::date) <= v_plazo)
      into v_ent, v_ent_ok
    from ent where (entregado_en at time zone 'America/Bogota')::date between d1 and d2;

    -- 3. Devoluciones por causa de Draxon (PQRS marcadas con devolución)
    select count(*) into v_dev from public.sg_pqrs
    where devolucion and causa_draxon is true and fecha between d1 and d2;

    -- 5. PQRS y garantías cerradas a tiempo
    select count(*), count(*) filter (where public._sg_dias_habiles(fecha, fecha_cierre) <= 15)
      into v_cer, v_cer_ok
    from public.sg_pqrs where estado = 'Cerrado' and fecha_cierre between d1 and d2;

    select * into v_man from public.sg_indicadores_mes where anio = p_anio and mes = m;

    v_meses := v_meses || jsonb_build_object(
      'mes', m,
      'encuestas', v_enc, 'satisfechos', v_sat,
      'entregados', v_ent, 'a_tiempo', v_ent_ok,
      'devoluciones', v_dev,
      'pqrs_cerradas', v_cer, 'pqrs_a_tiempo', v_cer_ok,
      'mensajes_recibidos', v_man.mensajes_recibidos, 'mensajes_rapidos', v_man.mensajes_rapidos,
      'no_cumplieron', coalesce(v_man.no_cumplieron, ''), 'causa', coalesce(v_man.causa, ''),
      'accion', coalesce(v_man.accion, ''), 'analizo', coalesce(v_man.analizo, '')
    );
  end loop;

  return jsonb_build_object(
    'anio', p_anio,
    'plazo_entrega', v_plazo,
    'meses', v_meses,
    -- 6. Proveedores activos evaluados en los últimos 12 meses (anual)
    'proveedores_activos', (select count(*) from public.cont_proveedores where activo),
    'proveedores_evaluados', (select count(*) from public.cont_proveedores c where c.activo and exists (
        select 1 from public.sg_eval_proveedores e where e.proveedor_id = c.id and e.fecha > public._sg_hoy() - 365))
  );
end;
$$;

create or replace function public.admin_sg_guardar_indicador_mes(p jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  if nullif(p->>'mensajes_rapidos', '')::integer > nullif(p->>'mensajes_recibidos', '')::integer then
    raise exception 'Los mensajes respondidos rápido no pueden ser más que los recibidos.';
  end if;
  insert into public.sg_indicadores_mes (anio, mes, mensajes_recibidos, mensajes_rapidos, no_cumplieron, causa, accion, analizo)
  values ((p->>'anio')::integer, (p->>'mes')::integer,
          nullif(p->>'mensajes_recibidos', '')::integer, nullif(p->>'mensajes_rapidos', '')::integer,
          left(coalesce(p->>'no_cumplieron', ''), 500), left(coalesce(p->>'causa', ''), 1000),
          left(coalesce(p->>'accion', ''), 200), left(coalesce(p->>'analizo', ''), 120))
  on conflict (anio, mes) do update set
    mensajes_recibidos = excluded.mensajes_recibidos, mensajes_rapidos = excluded.mensajes_rapidos,
    no_cumplieron = excluded.no_cumplieron, causa = excluded.causa,
    accion = excluded.accion, analizo = excluded.analizo;
end;
$$;

create or replace function public.admin_sg_guardar_plazo_entrega(p_dias integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  if p_dias not between 1 and 30 then raise exception 'El plazo debe ser de 1 a 30 días hábiles.'; end if;
  insert into public.sg_config values ('plazo_entrega_dias_habiles', p_dias::text)
  on conflict (clave) do update set valor = excluded.valor;
end;
$$;

-- Inicio: PQRS abiertas y acciones abiertas
create or replace function public.admin_sg_pendientes()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return jsonb_build_object(
    'pqrs', coalesce((select jsonb_agg(public._sg_pqrs_json(p) order by p.fecha)
                      from public.sg_pqrs p where p.estado <> 'Cerrado'), '[]'::jsonb),
    'acciones', (select count(*) from public.sg_acciones where estado <> 'Cerrada')
  );
end;
$$;


-- =========================
-- PERMISOS
-- =========================
revoke execute on function public._sg_dias_habiles(date, date)  from public, anon, authenticated;
revoke execute on function public._sg_sumar_habiles(date, integer) from public, anon, authenticated;
revoke execute on function public._sg_hoy()                     from public, anon, authenticated;
revoke execute on function public._sg_pqrs_json(public.sg_pqrs)  from public, anon, authenticated;

revoke execute on function public.admin_sg_listar_pqrs()              from public, anon;
revoke execute on function public.admin_sg_guardar_pqrs(jsonb)        from public, anon;
revoke execute on function public.admin_sg_listar_acciones()          from public, anon;
revoke execute on function public.admin_sg_guardar_accion(jsonb)      from public, anon;
revoke execute on function public.admin_sg_listar_evaluaciones()      from public, anon;
revoke execute on function public.admin_sg_guardar_evaluacion(jsonb)  from public, anon;
revoke execute on function public.admin_sg_eliminar_evaluacion(bigint) from public, anon;
revoke execute on function public.admin_sg_indicadores(integer)       from public, anon;
revoke execute on function public.admin_sg_guardar_indicador_mes(jsonb) from public, anon;
revoke execute on function public.admin_sg_guardar_plazo_entrega(integer) from public, anon;
revoke execute on function public.admin_sg_pendientes()               from public, anon;

grant execute on function public.admin_sg_listar_pqrs()               to authenticated;
grant execute on function public.admin_sg_guardar_pqrs(jsonb)         to authenticated;
grant execute on function public.admin_sg_listar_acciones()           to authenticated;
grant execute on function public.admin_sg_guardar_accion(jsonb)       to authenticated;
grant execute on function public.admin_sg_listar_evaluaciones()       to authenticated;
grant execute on function public.admin_sg_guardar_evaluacion(jsonb)   to authenticated;
grant execute on function public.admin_sg_eliminar_evaluacion(bigint) to authenticated;
grant execute on function public.admin_sg_indicadores(integer)        to authenticated;
grant execute on function public.admin_sg_guardar_indicador_mes(jsonb) to authenticated;
grant execute on function public.admin_sg_guardar_plazo_entrega(integer) to authenticated;
grant execute on function public.admin_sg_pendientes()                to authenticated;
