-- Piloto en supermercado: Euro Murano (Envigado). Promos fotografiadas el 30 de noviembre de 2026.
-- Sin precio fijo en la app: el descuento lo aplica la caja del supermercado (no hay canje con puntos).
insert into public.malls (name, city, lat, lng, radius_m) values ('Euro Murano', 'Envigado', 6.167674, -75.5884079, 80);

insert into public.stores (mall_id, name, chain, color, lat, lng, radius_m)
select id, 'Euro Supermercados', 'Euro', '#1f3c88', lat, lng, 80 from public.malls where name = 'Euro Murano';

insert into public.brands (name)
select v.name from (values ('Carbón Fénix'), ('Euromax'), ('Carbón Darién'), ('Tagua Tagua')) v(name)
where not exists (select 1 from public.brands b where b.name = v.name);

with v(brand, product, descr, cat, label, hint, aisle, adult, ends) as (values
  ('Euromax', 'Carbón vegetal Euromax x 2 kg', 'Precio en góndola $16.990. No acumulable con otras ofertas. SKU 65496.', 'Hogar', '25%', 25, 'Junto a frutas y verduras', false, '2027-01-12 23:59:00-05'),
  ('Carbón Fénix', 'Carbón Fénix x 5 lb', 'Precio de oferta. No acumulable con otras ofertas. SKU 34400.', 'Hogar', 'A solo $18.750', null, 'Junto a frutas y verduras', false, '2027-01-12 23:59:00-05'),
  ('Carbón Darién', 'Carbón vegetal Darién x 5 lb', 'Precio de oferta. No acumulable con otras ofertas. SKU 10378.', 'Hogar', 'A solo $13.750', null, 'Junto a frutas y verduras', false, '2027-01-12 23:59:00-05'),
  ('Tagua Tagua', 'Vinos Tagua Tagua x 750 ml', 'El 20% se descuenta en la caja sobre el precio de góndola: Cabernet Sauvignon y Chardonnay a $34.990, Reserva a $44.990. Del 28 de noviembre al 8 de diciembre.', 'Licores', '20%', 20, 'Exhibición junto a la carnicería', true, '2026-12-08 23:59:00-05')
)
insert into public.promotions (brand_id, store_id, product_name, description, category, deal_label, discount_hint, aisle, adult_only, ends_at)
select b.id, s.id, v.product, v.descr, v.cat, v.label, v.hint, v.aisle, v.adult, v.ends::timestamptz
from v
join public.brands b on b.name = v.brand and b.owner_id is null
join public.stores s on s.name = 'Euro Supermercados'
join public.malls m on m.id = s.mall_id and m.name = 'Euro Murano';
