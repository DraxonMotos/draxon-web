-- ======================================================
-- DRAXON MOTOS · DÍGITO DE VERIFICACIÓN (DV) DEL NIT
-- Pegar COMPLETO en Supabase → SQL Editor → New query → Run.
-- Correr DESPUÉS de 09-precios-y-descuentos.sql.
-- Se puede volver a correr sin perder datos.
--
-- Qué cambia:
--  * Los proveedores guardan el NIT (solo números) y su DV aparte.
--  * El DV se calcula con la fórmula de la DIAN (módulo 11). Si se
--    escribe un DV que no corresponde al NIT, no deja guardar: así
--    se detectan NIT mal digitados.
--  * Los NIT ya guardados como "900123456-7" se separan solos.
--  * No se pueden repetir proveedores con el mismo NIT.
--
-- OJO con el orden: si vuelves a correr el 06 o el 07, corre después el 10.
-- Si vuelves a correr el 04: 05, 06, 07, 09 y 10.
-- ======================================================


-- =========================
-- CÁLCULO DEL DV (DIAN, módulo 11)
-- =========================
create or replace function public._cont_dv(p_nit text)
returns text
language plpgsql immutable set search_path = public
as $$
declare
  v_pesos integer[] := array[3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  v_nit text := regexp_replace(coalesce(p_nit, ''), '[^0-9]', '', 'g');
  v_suma integer := 0;
  v_resto integer;
  v_i integer;
begin
  if v_nit = '' or length(v_nit) > 15 then return ''; end if;
  for v_i in 1..length(v_nit) loop
    v_suma := v_suma + substr(v_nit, length(v_nit) - v_i + 1, 1)::integer * v_pesos[v_i];
  end loop;
  v_resto := v_suma % 11;
  return (case when v_resto > 1 then 11 - v_resto else v_resto end)::text;
end;
$$;

-- Separa "900.123.456-7" en nit = 900123456 y dv = 7, y valida el DV
create or replace function public._cont_normalizar_nit(p_nit text, p_dv text, out nit text, out dv text)
language plpgsql immutable set search_path = public
as $$
declare
  v_texto text := trim(coalesce(p_nit, ''));
  v_dv text := trim(coalesce(p_dv, ''));
  v_calc text;
begin
  if position('-' in v_texto) > 0 then
    if v_dv = '' then v_dv := trim(split_part(v_texto, '-', 2)); end if;
    v_texto := split_part(v_texto, '-', 1);
  end if;
  nit := left(regexp_replace(v_texto, '[.\s]', '', 'g'), 30);

  if nit ~ '^[0-9]{5,15}$' then
    v_calc := public._cont_dv(nit);
    if v_dv <> '' and v_dv <> v_calc then
      raise exception 'El dígito de verificación % no corresponde al NIT % (debería ser %). Revisa el NIT.', v_dv, nit, v_calc;
    end if;
    dv := v_calc;
  else
    dv := left(v_dv, 1);
  end if;
end;
$$;


-- =========================
-- PROVEEDORES: columna DV
-- =========================
alter table public.cont_proveedores add column if not exists dv text not null default '';

-- NIT guardados con guion: se separan
update public.cont_proveedores
set dv = trim(split_part(nit, '-', 2)), nit = regexp_replace(split_part(nit, '-', 1), '[.\s]', '', 'g')
where nit like '%-%';
update public.cont_proveedores set nit = regexp_replace(nit, '[.\s]', '', 'g') where nit ~ '[.\s]';
update public.cont_proveedores set dv = public._cont_dv(nit) where nit ~ '^[0-9]{5,15}$';


-- =========================
-- GUARDAR PROVEEDOR (reemplaza la versión del 07)
-- =========================
create or replace function public.admin_cont_guardar_proveedor(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_prov public.cont_proveedores;
  v_nombre text := left(trim(coalesce(p->>'nombre', '')), 120);
  v_nit text;
  v_dv text;
begin
  perform public._exigir_admin();
  if v_nombre = '' then raise exception 'Escribe el nombre del proveedor.'; end if;

  select n.nit, n.dv into v_nit, v_dv from public._cont_normalizar_nit(p->>'nit', p->>'dv') n;
  if v_nit <> '' and exists (select 1 from public.cont_proveedores
             where activo and nit = v_nit and id <> coalesce(nullif(p->>'id', '')::bigint, -1)) then
    raise exception 'Ya existe un proveedor con el NIT %.', v_nit;
  end if;

  if exists (select 1 from public.cont_proveedores
             where lower(nombre) = lower(v_nombre) and id <> coalesce(nullif(p->>'id', '')::bigint, -1)) then
    raise exception 'Ya existe un proveedor con ese nombre.';
  end if;

  if coalesce(p->>'id', '') <> '' then
    update public.cont_proveedores set
      nombre = v_nombre,
      nit = v_nit,
      dv = v_dv,
      telefono = left(trim(coalesce(p->>'telefono', '')), 40),
      correo = left(trim(coalesce(p->>'correo', '')), 120),
      ciudad = left(trim(coalesce(p->>'ciudad', '')), 80),
      contacto = left(trim(coalesce(p->>'contacto', '')), 120),
      notas = left(trim(coalesce(p->>'notas', '')), 500),
      activo = true
    where id = (p->>'id')::bigint
    returning * into v_prov;
    if not found then raise exception 'Proveedor no encontrado.'; end if;
  else
    insert into public.cont_proveedores (nombre, nit, dv, telefono, correo, ciudad, contacto, notas)
    values (v_nombre, v_nit, v_dv, left(trim(coalesce(p->>'telefono', '')), 40),
            left(trim(coalesce(p->>'correo', '')), 120), left(trim(coalesce(p->>'ciudad', '')), 80),
            left(trim(coalesce(p->>'contacto', '')), 120), left(trim(coalesce(p->>'notas', '')), 500))
    returning * into v_prov;
  end if;

  return to_jsonb(v_prov);
end;
$$;



-- =========================
-- PERMISOS
-- =========================
revoke execute on function public._cont_dv(text)                        from public, anon, authenticated;
revoke execute on function public._cont_normalizar_nit(text, text)      from public, anon, authenticated;
revoke execute on function public.admin_cont_guardar_proveedor(jsonb)   from public, anon;
grant execute on function public.admin_cont_guardar_proveedor(jsonb)    to authenticated;
