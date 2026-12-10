-- ======================================================
-- DRAXON MOTOS · DOCUMENTOS ADMINISTRATIVOS Y LEGALES
-- Pegar COMPLETO en Supabase → SQL Editor → New query → Run.
-- Correr DESPUÉS de 12-sistema-de-gestion.sql.
-- Se puede volver a correr sin perder datos.
--
-- Qué cambia:
--  * Sistema nuevo ADM (administrativo y legal) y tipo nuevo
--    DOC (documento legal), para códigos como DRX-ADM-DOC-001.
--  * Clasificación nueva: Confidencial.
--  * Agrega al listado maestro la guía de formalización
--    (DRX-ADM-INS-001) y los estatutos (DRX-ADM-DOC-001).
--
-- OJO: si vuelves a correr el 12, corre después este 13.
-- ======================================================


-- =========================
-- REGLAS DE LA TABLA
-- =========================
alter table public.sg_documentos drop constraint if exists sg_documentos_sistema_check;
alter table public.sg_documentos drop constraint if exists sg_documentos_tipo_check;
alter table public.sg_documentos drop constraint if exists sg_documentos_clasificacion_check;

alter table public.sg_documentos add constraint sg_documentos_sistema_check
  check (sistema in ('SGC', 'ETI', 'ADM'));
alter table public.sg_documentos add constraint sg_documentos_tipo_check
  check (tipo in ('POL', 'MAN', 'PRO', 'FOR', 'INS', 'DOC'));
alter table public.sg_documentos add constraint sg_documentos_clasificacion_check
  check (clasificacion in ('Uso público', 'Uso interno', 'Confidencial'));


-- =========================
-- CREAR / CAMBIAR DOCUMENTO (acepta ADM, DOC y Confidencial)
-- =========================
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
  if v_clasif not in ('Uso público', 'Uso interno', 'Confidencial') then raise exception 'Clasificación no válida.'; end if;

  if v_id is not null then
    update public.sg_documentos
       set nombre = v_nombre, responsable = v_resp, revision_meses = v_meses,
           proceso = v_proceso, clasificacion = v_clasif
     where id = v_id;
    if not found then raise exception 'El documento no existe.'; end if;
    return jsonb_build_object('id', v_id);
  end if;

  if v_sistema not in ('SGC', 'ETI', 'ADM') then raise exception 'Elige el sistema (calidad, ética o administrativo).'; end if;
  if v_tipo not in ('POL', 'MAN', 'PRO', 'FOR', 'INS', 'DOC') then raise exception 'Elige el tipo de documento.'; end if;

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


-- =========================
-- DOCUMENTOS DE FORMALIZACIÓN
-- (solo si no existen)
-- =========================
insert into public.sg_documentos (codigo, sistema, tipo, nombre, proceso, clasificacion, responsable)
values
  ('DRX-ADM-INS-001', 'ADM', 'INS', 'Guía para formalizar Draxon Motos S.A.S.', 'Gestión administrativa y legal', 'Uso interno', 'Gerente'),
  ('DRX-ADM-DOC-001', 'ADM', 'DOC', 'Estatutos de Draxon Motos S.A.S.',         'Gestión administrativa y legal', 'Confidencial', 'Gerente')
on conflict (codigo) do nothing;

insert into public.sg_versiones (documento_id, version, cambios, elaboro, creado)
select d.id, 1, 'Creación del documento. Sube aquí el PDF de la versión 01.', 'Juan Sandoval', '2026-12-10'
from public.sg_documentos d
where d.codigo in ('DRX-ADM-INS-001', 'DRX-ADM-DOC-001')
  and not exists (select 1 from public.sg_versiones v where v.documento_id = d.id);


-- =========================
-- PERMISOS
-- =========================
revoke execute on function public.admin_sg_guardar_documento(jsonb) from public, anon;
grant  execute on function public.admin_sg_guardar_documento(jsonb) to authenticated;
