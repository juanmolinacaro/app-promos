-- Marca los centros comerciales de ejemplo para que la app Android no los use en la detección real.
alter table public.malls add column is_demo boolean not null default false;
update public.malls set is_demo = true where name = 'Centro Comercial Aurora';
