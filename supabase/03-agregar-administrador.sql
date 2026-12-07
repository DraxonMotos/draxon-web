-- ======================================================
-- DRAXON MOTOS · DAR ACCESO DE ADMINISTRADOR
-- 1. Primero crea el usuario en Supabase:
--    Authentication → Users → Add user → Create new user
--    (correo + contraseña, marca "Auto Confirm User").
-- 2. Cambia el correo de abajo por el de ese usuario y corre esto.
-- Repite para tu tío y tu amigo si también van a administrar.
-- ======================================================
insert into public.administradores (user_id, email)
select id, email
from auth.users
where email = 'CAMBIA-ESTE-CORREO@ejemplo.com'
on conflict (user_id) do nothing;

-- Para revisar quiénes son administradores:
select email, creado from public.administradores;
