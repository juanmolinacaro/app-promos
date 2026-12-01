-- Promos que solo aplican ciertos días de la semana (por ejemplo "miércoles y viernes").
-- weekdays usa la numeración ISO: 1 = lunes ... 7 = domingo, con la hora de Colombia.
alter table public.promotions add column weekdays smallint[]
  check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]));

drop policy "promos vigentes visibles" on public.promotions;
create policy "promos vigentes visibles" on public.promotions for select to anon, authenticated
  using (
    active and now() between starts_at and ends_at
    and (weekdays is null or extract(isodow from now() at time zone 'America/Bogota')::smallint = any(weekdays))
  );

-- Euro Murano: frutas y verduras los miércoles y viernes.
insert into public.brands (name)
select 'Euro Supermercados' where not exists (select 1 from public.brands where name = 'Euro Supermercados');

insert into public.promotions (brand_id, store_id, product_name, description, category, deal_label, discount_hint, aisle, ends_at, weekdays)
select b.id, s.id, 'Frutas y verduras',
  'Solo miércoles y viernes: 35% pagando con la tarjeta de crédito Euro Davivienda y 25% con otros medios de pago.',
  'Despensa', 'Hasta 35%', 35, 'Sección de frutas y verduras', '2026-12-31 23:59:00-05', array[3,5]::smallint[]
from public.brands b
join public.stores s on s.name = 'Euro Supermercados'
join public.malls m on m.id = s.mall_id and m.name = 'Euro Murano'
where b.name = 'Euro Supermercados' and b.owner_id is null;
