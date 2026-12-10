-- ======================================================
-- DRAXON MOTOS · SISTEMA DE GESTIÓN (app Draxon Gestión)
-- Pegar COMPLETO en Supabase → SQL Editor → New query → Run.
-- Correr DESPUÉS de 11-mas-productos-y-cascos.sql.
-- Se puede volver a correr sin perder datos.
--
-- Qué crea:
--  * Documentos del sistema de gestión (listado maestro) con código
--    automático DRX-[SGC|ETI]-[POL|MAN|PRO|FOR|INS]-001.
--  * Versiones de cada documento: Borrador → Por aprobar → Vigente.
--    Al aprobar una versión, la anterior pasa sola a Obsoleta.
--  * Carpeta privada "sgc-documentos" para guardar los PDF/Word
--    (solo la ven los administradores).
--  * Los 19 documentos del sistema (v1 en borrador), tal como están
--    en el listado maestro DRX-SGC-FOR-006.
--  * Encuestas de satisfacción (formato DRX-SGC-FOR-003): el cliente
--    responde en la página pública encuesta.html y queda registrado.
--
-- OJO con el orden: si vuelves a correr el 04, corre después
-- 05, 06, 07, 09, 10 y este 12.
-- ======================================================


-- =========================
-- TABLAS
-- =========================
create table if not exists public.sg_documentos (
  id              bigint generated always as identity primary key,
  codigo          text not null unique,
  sistema         text not null check (sistema in ('SGC', 'ETI')),
  tipo            text not null check (tipo in ('POL', 'MAN', 'PRO', 'FOR', 'INS')),
  nombre          text not null,
  proceso         text not null default '',
  clasificacion   text not null default 'Uso interno' check (clasificacion in ('Uso público', 'Uso interno')),
  responsable     text not null default '',
  revision_meses  integer not null default 12 check (revision_meses between 1 and 60),
  creado          timestamptz not null default now()
);

create table if not exists public.sg_versiones (
  id                bigint generated always as identity primary key,
  documento_id      bigint not null references public.sg_documentos(id) on delete cascade,
  version           integer not null check (version > 0),
  estado            text not null default 'Borrador'
                    check (estado in ('Borrador', 'Por aprobar', 'Vigente', 'Obsoleta')),
  cambios           text not null default '',
  elaboro           text not null default '',
  reviso            text not null default '',
  aprobo            text not null default '',
  fecha_aprobacion  date,
  archivo           text not null default '',   -- ruta dentro de la carpeta sgc-documentos
  archivo_nombre    text not null default '',
  enlace            text not null default '',   -- o un enlace (Drive, página de la web...)
  creado            timestamptz not null default now(),
  unique (documento_id, version)
);

create table if not exists public.sg_encuestas (
  id                 bigint generated always as identity primary key,
  fecha              timestamptz not null default now(),
  canal              text not null default 'punto físico' check (canal in ('online', 'punto físico')),
  pedido             text references public.pedidos(numero) on delete set null,
  general            smallint not null check (general between 1 and 5),   -- 1. satisfacción general
  producto           smallint not null check (producto between 1 and 5),  -- 2. llegó como se describía
  entrega            smallint check (entrega between 1 and 5),            -- 3. tiempo prometido (solo online)
  atencion           smallint not null check (atencion between 1 and 5),  -- 4. atención y asesoría
  empaque            smallint check (empaque between 1 and 5),            -- 5. empaque (solo online)
  nps                smallint not null check (nps between 0 and 10),      -- 6. ¿nos recomendarías?
  mejorar            text not null default '',
  encontrar          text not null default '',
  moto               text not null default '',
  nombre             text not null default '',
  acepta_testimonio  boolean not null default false,
  acepta_novedades   boolean not null default false,
  formato            text not null default 'DRX-SGC-FOR-003 v1'
);

create unique index if not exists sg_encuestas_pedido_unico on public.sg_encuestas (pedido) where pedido is not null;
create index if not exists sg_encuestas_fecha_idx on public.sg_encuestas (fecha desc);
create index if not exists sg_versiones_doc_idx on public.sg_versiones (documento_id);

alter table public.sg_documentos enable row level security;
alter table public.sg_versiones  enable row level security;
alter table public.sg_encuestas  enable row level security;
revoke all on public.sg_documentos, public.sg_versiones, public.sg_encuestas from anon, authenticated;


-- =========================
-- DOCUMENTOS
-- =========================

-- Lista completa: cada documento con sus versiones (la más nueva primero)
create or replace function public.admin_sg_listar_documentos()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'codigo', d.codigo, 'sistema', d.sistema, 'tipo', d.tipo,
      'nombre', d.nombre, 'proceso', d.proceso, 'clasificacion', d.clasificacion, 'responsable', d.responsable, 'revision_meses', d.revision_meses,
      'creado', d.creado,
      'versiones', coalesce((
        select jsonb_agg(to_jsonb(v) - 'documento_id' order by v.version desc)
        from public.sg_versiones v where v.documento_id = d.id
      ), '[]'::jsonb)
    ) order by d.codigo)
    from public.sg_documentos d
  ), '[]'::jsonb);
end;
$$;

-- Crea un documento (con su versión 1 en borrador) o cambia sus datos
create or replace function public.admin_sg_guardar_documento(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_nombre text := left(trim(coalesce(p->>'nombre', '')), 160);
  v_sistema text := upper(coalesce(p->>'sistema', ''));
  v_tipo text := upper(coalesce(p->>'tipo', ''));
  v_resp text := left(trim(coalesce(p->>'responsable', '')), 120);
  v_proceso text := left(trim(coalesce(p->>'proceso', '')), 80);
  v_clasif text := coalesce(nullif(p->>'clasificacion', ''), 'Uso interno');
  v_meses integer := coalesce(nullif(p->>'revision_meses', '')::integer, 12);
  v_n integer;
  v_codigo text;
begin
  perform public._exigir_admin();
  if v_nombre = '' then raise exception 'Escribe el nombre del documento.'; end if;
  if v_meses not between 1 and 60 then raise exception 'La revisión debe ser cada 1 a 60 meses.'; end if;
  if v_clasif not in ('Uso público', 'Uso interno') then raise exception 'Clasificación no válida.'; end if;

  if v_id is not null then
    update public.sg_documentos
       set nombre = v_nombre, responsable = v_resp, revision_meses = v_meses,
           proceso = v_proceso, clasificacion = v_clasif
     where id = v_id;
    if not found then raise exception 'El documento no existe.'; end if;
    return jsonb_build_object('id', v_id);
  end if;

  if v_sistema not in ('SGC', 'ETI') then raise exception 'Elige el sistema (calidad o ética).'; end if;
  if v_tipo not in ('POL', 'MAN', 'PRO', 'FOR', 'INS') then raise exception 'Elige el tipo de documento.'; end if;

  -- Siguiente consecutivo para ese sistema y tipo
  perform pg_advisory_xact_lock(hashtext('sg_codigo_' || v_sistema || v_tipo));
  select coalesce(max(substring(codigo from '(\d+)$')::integer), 0) + 1 into v_n
    from public.sg_documentos where sistema = v_sistema and tipo = v_tipo;
  v_codigo := 'DRX-' || v_sistema || '-' || v_tipo || '-' || lpad(v_n::text, 3, '0');

  insert into public.sg_documentos (codigo, sistema, tipo, nombre, proceso, clasificacion, responsable, revision_meses)
  values (v_codigo, v_sistema, v_tipo, v_nombre, v_proceso, v_clasif, v_resp, v_meses)
  returning id into v_id;

  insert into public.sg_versiones (documento_id, version, cambios, elaboro)
  values (v_id, 1, 'Creación del documento', left(trim(coalesce(p->>'elaboro', '')), 120));

  return jsonb_build_object('id', v_id, 'codigo', v_codigo);
end;
$$;

-- Crea una versión nueva (borrador) o edita una que aún no está aprobada
create or replace function public.admin_sg_guardar_version(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_doc bigint := nullif(p->>'documento_id', '')::bigint;
  v_actual public.sg_versiones;
  v_num integer;
  v_enlace text := left(trim(coalesce(p->>'enlace', '')), 500);
begin
  perform public._exigir_admin();
  if v_enlace <> '' and v_enlace !~* '^https?://' then
    raise exception 'El enlace debe empezar por https://';
  end if;

  if v_id is not null then
    select * into v_actual from public.sg_versiones where id = v_id for update;
    if not found then raise exception 'La versión no existe.'; end if;
    if v_actual.estado not in ('Borrador', 'Por aprobar') then
      raise exception 'Una versión % no se puede cambiar. Crea una versión nueva.', lower(v_actual.estado);
    end if;
    update public.sg_versiones set
      cambios        = left(trim(coalesce(p->>'cambios', cambios)), 1000),
      elaboro        = left(trim(coalesce(p->>'elaboro', elaboro)), 120),
      reviso         = left(trim(coalesce(p->>'reviso', reviso)), 120),
      archivo        = left(coalesce(p->>'archivo', archivo), 300),
      archivo_nombre = left(coalesce(p->>'archivo_nombre', archivo_nombre), 200),
      enlace         = case when p ? 'enlace' then v_enlace else enlace end
    where id = v_id;
    return jsonb_build_object('id', v_id);
  end if;

  if v_doc is null or not exists (select 1 from public.sg_documentos where id = v_doc) then
    raise exception 'El documento no existe.';
  end if;
  if exists (select 1 from public.sg_versiones where documento_id = v_doc and estado in ('Borrador', 'Por aprobar')) then
    raise exception 'Este documento ya tiene una versión en borrador o por aprobar. Termínala primero.';
  end if;

  select coalesce(max(version), 0) + 1 into v_num from public.sg_versiones where documento_id = v_doc;
  insert into public.sg_versiones (documento_id, version, cambios, elaboro, reviso, archivo, archivo_nombre, enlace)
  values (v_doc, v_num,
          left(trim(coalesce(p->>'cambios', '')), 1000),
          left(trim(coalesce(p->>'elaboro', '')), 120),
          left(trim(coalesce(p->>'reviso', '')), 120),
          left(coalesce(p->>'archivo', ''), 300),
          left(coalesce(p->>'archivo_nombre', ''), 200),
          v_enlace)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'version', v_num);
end;
$$;

-- Mueve una versión por el flujo de aprobación
create or replace function public.admin_sg_cambiar_estado(p_id bigint, p_estado text, p_aprobo text default '')
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v public.sg_versiones;
  v_aprobo text := left(trim(coalesce(p_aprobo, '')), 120);
begin
  perform public._exigir_admin();
  select * into v from public.sg_versiones where id = p_id for update;
  if not found then raise exception 'La versión no existe.'; end if;

  if v.estado = 'Borrador' and p_estado = 'Por aprobar' then
    if v.archivo = '' and v.enlace = '' then
      raise exception 'Sube el archivo o pega el enlace antes de enviarla a aprobación.';
    end if;
  elsif v.estado = 'Por aprobar' and p_estado = 'Borrador' then
    null;  -- se devuelve para corregir
  elsif v.estado = 'Por aprobar' and p_estado = 'Vigente' then
    if v_aprobo = '' then raise exception 'Escribe el nombre de quien aprueba.'; end if;
    update public.sg_versiones set estado = 'Obsoleta'
     where documento_id = v.documento_id and estado = 'Vigente';
    update public.sg_versiones set aprobo = v_aprobo, fecha_aprobacion = (now() at time zone 'America/Bogota')::date
     where id = p_id;
  elsif v.estado = 'Vigente' and p_estado = 'Obsoleta' then
    null;  -- se retira el documento
  else
    raise exception 'No se puede pasar de % a %.', v.estado, p_estado;
  end if;

  update public.sg_versiones set estado = p_estado where id = p_id;
  return jsonb_build_object('id', p_id, 'estado', p_estado);
end;
$$;

-- Borra una versión en borrador (si era la única, borra el documento)
create or replace function public.admin_sg_eliminar_version(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v public.sg_versiones;
begin
  perform public._exigir_admin();
  select * into v from public.sg_versiones where id = p_id for update;
  if not found then raise exception 'La versión no existe.'; end if;
  if v.estado <> 'Borrador' then
    raise exception 'Solo se pueden borrar versiones en borrador. Las demás quedan como evidencia.';
  end if;
  delete from public.sg_versiones where id = p_id;
  if not exists (select 1 from public.sg_versiones where documento_id = v.documento_id) then
    delete from public.sg_documentos where id = v.documento_id;
    return jsonb_build_object('archivo', v.archivo, 'documento_borrado', true);
  end if;
  return jsonb_build_object('archivo', v.archivo, 'documento_borrado', false);
end;
$$;


-- =========================
-- ENCUESTAS DE SATISFACCIÓN
-- =========================

-- Pública: la llama encuesta.html (no necesita sesión)
create or replace function public.enviar_encuesta(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_pedido text := nullif(upper(trim(coalesce(p->>'pedido', ''))), '');
  v_online boolean;
  v_nota smallint;
  v_nps smallint := nullif(p->>'nps', '')::smallint;
begin
  if coalesce((p->>'acepta_datos')::boolean, false) is not true then
    raise exception 'Para enviar la encuesta debes autorizar el tratamiento de tus datos.';
  end if;

  -- Freno contra abusos: máximo 300 encuestas sin pedido por día
  if v_pedido is null and (select count(*) from public.sg_encuestas
        where pedido is null and fecha > now() - interval '1 day') >= 300 then
    raise exception 'Recibimos demasiadas encuestas hoy. Intenta mañana.';
  end if;

  if v_pedido is not null then
    if not exists (select 1 from public.pedidos where numero = v_pedido) then
      raise exception 'No encontramos el pedido %. Revisa el número.', v_pedido;
    end if;
    if exists (select 1 from public.sg_encuestas where pedido = v_pedido) then
      raise exception 'Ya recibimos la encuesta de este pedido. ¡Gracias, rider!';
    end if;
  end if;
  v_online := v_pedido is not null;

  foreach v_nota in array array[
    nullif(p->>'general', '')::smallint, nullif(p->>'producto', '')::smallint, nullif(p->>'atencion', '')::smallint
  ] loop
    if v_nota is null or v_nota not between 1 and 5 then
      raise exception 'Califica todas las preguntas de 1 a 5.';
    end if;
  end loop;
  if v_online then
    foreach v_nota in array array[nullif(p->>'entrega', '')::smallint, nullif(p->>'empaque', '')::smallint] loop
      if v_nota is null or v_nota not between 1 and 5 then
        raise exception 'Califica todas las preguntas de 1 a 5.';
      end if;
    end loop;
  end if;
  if v_nps is null or v_nps not between 0 and 10 then
    raise exception 'Dinos de 0 a 10 si nos recomendarías.';
  end if;

  insert into public.sg_encuestas (canal, pedido, general, producto, entrega, atencion, empaque, nps,
                                   mejorar, encontrar, moto, nombre, acepta_testimonio, acepta_novedades)
  values (case when v_online then 'online' else 'punto físico' end,
          v_pedido,
          (p->>'general')::smallint, (p->>'producto')::smallint,
          case when v_online then (p->>'entrega')::smallint end,
          (p->>'atencion')::smallint,
          case when v_online then (p->>'empaque')::smallint end,
          v_nps,
          left(trim(coalesce(p->>'mejorar', '')), 1000),
          left(trim(coalesce(p->>'encontrar', '')), 500),
          left(trim(coalesce(p->>'moto', '')), 80),
          left(trim(coalesce(p->>'nombre', '')), 80),
          coalesce((p->>'acepta_testimonio')::boolean, false),
          coalesce((p->>'acepta_novedades')::boolean, false));
  return jsonb_build_object('ok', true);
end;
$$;

-- Respuestas entre dos fechas (para el módulo Encuestas)
create or replace function public.admin_sg_listar_encuestas(p_desde date, p_hasta date)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public._exigir_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(e) order by e.fecha desc)
    from public.sg_encuestas e
    where (e.fecha at time zone 'America/Bogota')::date between p_desde and p_hasta
  ), '[]'::jsonb);
end;
$$;

-- Cifras para la página de Inicio
create or replace function public.admin_sg_resumen()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_mes date := date_trunc('month', v_hoy)::date;
begin
  perform public._exigir_admin();
  return jsonb_build_object(
    'documentos', (select count(*) from public.sg_documentos),
    'vigentes', (select count(distinct documento_id) from public.sg_versiones where estado = 'Vigente'),
    'por_aprobar', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', d.codigo, 'nombre', d.nombre, 'version', v.version))
      from public.sg_versiones v join public.sg_documentos d on d.id = v.documento_id
      where v.estado = 'Por aprobar'), '[]'::jsonb),
    'por_revisar', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', d.codigo, 'nombre', d.nombre,
               'fecha', (v.fecha_aprobacion + make_interval(months => d.revision_meses))::date))
      from public.sg_versiones v join public.sg_documentos d on d.id = v.documento_id
      where v.estado = 'Vigente'
        and v.fecha_aprobacion + make_interval(months => d.revision_meses) <= v_hoy + 30), '[]'::jsonb),
    'encuestas_mes', (select count(*) from public.sg_encuestas
                      where (fecha at time zone 'America/Bogota')::date >= v_mes),
    -- Indicador FOR-001: encuestas con 4 o 5 en la pregunta 1 (satisfacción general)
    'satisfechos_mes', (select count(*) from public.sg_encuestas
                        where (fecha at time zone 'America/Bogota')::date >= v_mes and general >= 4)
  );
end;
$$;


-- =========================
-- CARPETA PRIVADA PARA LOS ARCHIVOS
-- (Supabase Storage: solo administradores, máximo 10 MB por archivo)
-- =========================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sgc-documentos', 'sgc-documentos', false, 10485760,
        array['application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/msword'])
on conflict (id) do nothing;

drop policy if exists "sgc_admin_leer"    on storage.objects;
drop policy if exists "sgc_admin_subir"   on storage.objects;
drop policy if exists "sgc_admin_cambiar" on storage.objects;
drop policy if exists "sgc_admin_borrar"  on storage.objects;

create policy "sgc_admin_leer" on storage.objects for select to authenticated
  using (bucket_id = 'sgc-documentos' and public.es_admin());
create policy "sgc_admin_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'sgc-documentos' and public.es_admin());
create policy "sgc_admin_cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'sgc-documentos' and public.es_admin());
create policy "sgc_admin_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'sgc-documentos' and public.es_admin());


-- =========================
-- DOCUMENTOS QUE YA EXISTEN
-- (solo si la lista está vacía)
-- =========================
do $$
begin
  if exists (select 1 from public.sg_documentos) then return; end if;

  insert into public.sg_documentos (codigo, sistema, tipo, nombre, proceso, clasificacion, responsable)
  select d.codigo, split_part(d.codigo, '-', 2), split_part(d.codigo, '-', 3), d.nombre, d.proceso, d.clasif, 'Gerente'
  from (values
    ('DRX-SGC-MAN-001', 'Manual del Sistema Integrado de Gestión',                  'Dirección y calidad',   'Uso público'),
    ('DRX-SGC-POL-001', 'Política de calidad',                                      'Dirección y calidad',   'Uso público'),
    ('DRX-SGC-POL-002', 'Política de tratamiento de datos personales',              'Tecnología y datos',    'Uso público'),
    ('DRX-ETI-POL-001', 'Política antisoborno, antifraude y anticorrupción',        'Ética y cumplimiento',  'Uso público'),
    ('DRX-ETI-MAN-001', 'Código de ética y conducta',                               'Ética y cumplimiento',  'Uso público'),
    ('DRX-SGC-PRO-001', 'Garantías, devoluciones y derecho de retracto',            'Servicio al cliente',   'Uso interno'),
    ('DRX-SGC-PRO-002', 'Atención de PQRS y medición de la satisfacción',           'Servicio al cliente',   'Uso interno'),
    ('DRX-SGC-PRO-003', 'Selección y evaluación de proveedores',                    'Compras y proveedores', 'Uso interno'),
    ('DRX-SGC-PRO-004', 'Control de documentos y registros',                        'Dirección y calidad',   'Uso interno'),
    ('DRX-SGC-PRO-005', 'Venta y despacho de pedidos',                              'Ventas y despacho',     'Uso interno'),
    ('DRX-SGC-PRO-006', 'Mejora continua y revisión por la dirección',              'Dirección y calidad',   'Uso interno'),
    ('DRX-SGC-FOR-001', 'Tablero de indicadores',                                   'Dirección y calidad',   'Uso interno'),
    ('DRX-SGC-FOR-002', 'Acción correctiva y de mejora',                            'Dirección y calidad',   'Uso interno'),
    ('DRX-SGC-FOR-003', 'Encuesta de satisfacción del cliente',                     'Servicio al cliente',   'Uso público'),
    ('DRX-SGC-FOR-004', 'Registro de PQRS y garantías',                             'Servicio al cliente',   'Uso interno'),
    ('DRX-SGC-FOR-005', 'Evaluación de proveedores',                                'Compras y proveedores', 'Uso interno'),
    ('DRX-SGC-FOR-006', 'Listado maestro de documentos',                            'Dirección y calidad',   'Uso interno'),
    ('DRX-ETI-FOR-001', 'Compromiso ético y declaración de conflicto de intereses', 'Ética y cumplimiento',  'Uso interno'),
    ('DRX-ETI-FOR-002', 'Registro de regalos, invitaciones y denuncias',            'Ética y cumplimiento',  'Uso interno')
  ) as d(codigo, nombre, proceso, clasif);

  insert into public.sg_versiones (documento_id, version, cambios, elaboro, creado)
  select id, 1, 'Creación del documento. Sube aquí el PDF de la versión 01.', 'Juan Sandoval', '2026-12-10'
  from public.sg_documentos;

  update public.sg_versiones v set enlace = 'https://draxon-web.pages.dev/encuesta.html'
  from public.sg_documentos d where d.id = v.documento_id and d.codigo = 'DRX-SGC-FOR-003';
end $$;


-- =========================
-- PERMISOS
-- =========================
revoke execute on function public.admin_sg_listar_documentos()              from public, anon;
revoke execute on function public.admin_sg_guardar_documento(jsonb)         from public, anon;
revoke execute on function public.admin_sg_guardar_version(jsonb)           from public, anon;
revoke execute on function public.admin_sg_cambiar_estado(bigint, text, text) from public, anon;
revoke execute on function public.admin_sg_eliminar_version(bigint)         from public, anon;
revoke execute on function public.admin_sg_listar_encuestas(date, date)     from public, anon;
revoke execute on function public.admin_sg_resumen()                        from public, anon;

grant execute on function public.admin_sg_listar_documentos()               to authenticated;
grant execute on function public.admin_sg_guardar_documento(jsonb)          to authenticated;
grant execute on function public.admin_sg_guardar_version(jsonb)            to authenticated;
grant execute on function public.admin_sg_cambiar_estado(bigint, text, text) to authenticated;
grant execute on function public.admin_sg_eliminar_version(bigint)          to authenticated;
grant execute on function public.admin_sg_listar_encuestas(date, date)      to authenticated;
grant execute on function public.admin_sg_resumen()                         to authenticated;
grant execute on function public.enviar_encuesta(jsonb)                     to anon, authenticated;
