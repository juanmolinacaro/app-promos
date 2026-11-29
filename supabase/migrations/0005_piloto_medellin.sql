-- Piloto en Medellín: promos reales del trabajo de campo (C.C. San Diego y El Tesoro, Black Days 2026).
-- Muchas promos de vitrina no tienen un precio por producto ("hasta 50%", "2x1"), así que los precios
-- pasan a ser opcionales y se agrega una etiqueta de oferta (deal_label) y un porcentaje de referencia.

alter table public.promotions alter column price_before drop not null;
alter table public.promotions alter column price_now drop not null;
alter table public.promotions add column discount_hint integer check (discount_hint between 1 and 100);
alter table public.promotions add column deal_label text check (char_length(deal_label) between 2 and 60);

alter table public.promotions drop column discount_pct;
alter table public.promotions add column discount_pct integer generated always as (
  case when price_before is not null and price_now is not null
    then round(100.0 * (price_before - price_now) / price_before)::integer
    else discount_hint end
) stored;

alter table public.promotions add constraint promotions_precio_o_etiqueta
  check ((price_before is not null and price_now is not null) or deal_label is not null);

-- Canje con puntos: solo para promos con precio fijo.
create or replace function public.redeem_promotion(p_device_key text, p_promotion_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  s public.shoppers;
  p public.promotions;
  used integer;
  new_code text;
begin
  s := public.ensure_shopper(p_device_key);
  select * into s from public.shoppers where id = s.id for update;
  select * into p from public.promotions
    where id = p_promotion_id and active and now() between starts_at and ends_at;
  if not found then raise exception 'promoción no disponible'; end if;
  if p.price_now is null then raise exception 'esta promoción se aplica directo en la caja'; end if;
  if p.adult_only and not s.adult_confirmed then raise exception 'promoción solo para mayores de 18 años'; end if;
  if exists (select 1 from public.redemptions where promotion_id = p.id and shopper_id = s.id) then
    raise exception 'ya canjeaste esta promoción';
  end if;
  used := least(s.points, p.price_now);
  if used <= 0 then raise exception 'no tienes puntos para canjear'; end if;

  new_code := 'PR-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
  update public.shoppers set points = points - used where id = s.id returning * into s;
  insert into public.redemptions(promotion_id, shopper_id, code, points_used, amount_to_pay)
    values (p.id, s.id, new_code, used, p.price_now - used);
  insert into public.events(promotion_id, shopper_id, kind, points_delta) values (p.id, s.id, 'redeemed', -used);
  return json_build_object('code', new_code, 'points_used', used, 'amount_to_pay', p.price_now - used, 'points', s.points);
end $$;

-- El panel pide precios; al guardar desde el panel la etiqueta de vitrina se quita.
-- Nuevas categorías para el piloto: Calzado, Salud y Hogar.
create or replace function public.panel_save_promotion(
  p_brand_id uuid, p_id uuid, p_store_id uuid, p_product_name text, p_description text, p_category text,
  p_price_before integer, p_price_now integer, p_aisle text, p_adult_only boolean, p_ends_at timestamptz, p_cost_per_view integer
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare saved_id uuid;
begin
  if not exists (select 1 from public.brands where id = p_brand_id and owner_id is null) then
    raise exception 'Marca no disponible';
  end if;
  if p_category not in ('Licores', 'Aseo personal', 'Despensa', 'Bebés', 'Ropa', 'Calzado', 'Salud', 'Hogar', 'Tecnología', 'Comida') then
    raise exception 'Categoría inválida';
  end if;
  if p_category = 'Licores' and not p_adult_only then
    raise exception 'Las promociones de licores deben ser solo para mayores de 18 años';
  end if;
  if p_id is null then
    insert into public.promotions (brand_id, store_id, product_name, description, category, price_before, price_now, aisle, adult_only, ends_at, cost_per_view)
    values (p_brand_id, p_store_id, trim(p_product_name), nullif(trim(p_description), ''), p_category, p_price_before, p_price_now,
      nullif(trim(p_aisle), ''), p_adult_only, p_ends_at, p_cost_per_view)
    returning id into saved_id;
  else
    update public.promotions set store_id = p_store_id, product_name = trim(p_product_name),
      description = nullif(trim(p_description), ''), category = p_category, price_before = p_price_before,
      price_now = p_price_now, aisle = nullif(trim(p_aisle), ''), adult_only = p_adult_only,
      ends_at = p_ends_at, cost_per_view = p_cost_per_view, deal_label = null, discount_hint = null
    where id = p_id and brand_id = p_brand_id
    returning id into saved_id;
    if saved_id is null then raise exception 'Promoción no encontrada'; end if;
  end if;
  return saved_id;
end $$;

-- Centros comerciales del piloto (coordenadas de la entrada principal).
insert into public.malls (name, city, lat, lng, radius_m) values
  ('C.C. San Diego', 'Medellín', 6.2342512, -75.5688622, 200),
  ('El Tesoro Parque Comercial', 'Medellín', 6.1975462, -75.5593292, 250);

-- Tiendas y marcas observadas en el trabajo de campo (28 y 29 de noviembre de 2026).
with v(mall, store, color) as (values
  ('C.C. San Diego', 'Farmacias Pasteur', '#c8102e'),
  ('C.C. San Diego', 'Calzado Nueva Moda', '#1f3a93'),
  ('C.C. San Diego', 'North Star', '#2b2b2b'),
  ('C.C. San Diego', 'Free Spirit', '#3a3a3a'),
  ('C.C. San Diego', 'Miniso', '#e60012'),
  ('C.C. San Diego', 'Studio F', '#1a1a1a'),
  ('C.C. San Diego', 'Adidas', '#111111'),
  ('C.C. San Diego', 'Rifle', '#7a2e12'),
  ('El Tesoro Parque Comercial', 'Nike', '#111111'),
  ('El Tesoro Parque Comercial', 'Nespresso', '#3d2b1f'),
  ('El Tesoro Parque Comercial', 'H&M', '#cc071e'),
  ('El Tesoro Parque Comercial', 'Bosi', '#5a1a1a'),
  ('El Tesoro Parque Comercial', 'Aldo', '#1b1b3a'),
  ('El Tesoro Parque Comercial', 'Givenchy', '#2a2a2a')
)
insert into public.stores (mall_id, name, chain, color, lat, lng, radius_m)
select m.id, v.store, v.store, v.color, m.lat, m.lng, 50
from v join public.malls m on m.name = v.mall;

insert into public.brands (name)
select distinct s.name from public.stores s join public.malls m on m.id = s.mall_id
where m.name in ('C.C. San Diego', 'El Tesoro Parque Comercial')
  and not exists (select 1 from public.brands b where b.name = s.name);

with v(store, product, descr, cat, label, hint, ends) as (values
  ('Farmacias Pasteur', 'Días de Alivio: medicamentos y cuidado personal', 'Productos seleccionados como Neurexan, Buscapina Fem, Apronax, Enterogermina y Minoxidil.', 'Salud', 'Hasta 30%', 30, '2026-12-02 23:59:00-05'),
  ('Calzado Nueva Moda', 'Black Days: zapatos desde $49.900', 'Referencias seleccionadas: $49.900, $59.900, $69.900, $79.900 y más. Aplican términos y condiciones.', 'Calzado', 'Desde $49.900', null, '2026-12-01 23:59:00-05'),
  ('North Star', 'Black Days en tenis', 'Referencias seleccionadas. También 3x2 en productos marcados.', 'Calzado', 'Hasta 80%', 80, '2026-12-01 23:59:00-05'),
  ('Free Spirit', 'Black Friday 2x1 en vestuario', 'Solo vestuario. No aplica en chaquetas, accesorios ni calzado.', 'Ropa', '2x1', 50, '2026-12-01 23:59:00-05'),
  ('Miniso', 'Black Days: lleva 3, paga 2', 'Compra 2 productos y lleva el tercero de menor valor por $1.000. Hay exclusiones.', 'Hogar', '3.ª a $1.000', null, '2026-12-01 23:59:00-05'),
  ('Studio F', 'Black Sale en referencias seleccionadas', 'Del 18 de noviembre al 1 de diciembre de 2026.', 'Ropa', '50%', 50, '2026-12-01 23:59:00-05'),
  ('Adidas', 'Sale en ropa y calzado', 'Descuento en referencias marcadas.', 'Ropa', 'Hasta 40%', 40, '2026-12-01 23:59:00-05'),
  ('Rifle', 'Black Days en toda la tienda', '10% extra pagando con Sumas. Aplica en referencias seleccionadas.', 'Ropa', 'Hasta 50%', 50, '2026-12-01 23:59:00-05'),
  ('Nike', 'Black Days', 'Descuento en referencias marcadas.', 'Calzado', '20%', 20, '2026-12-01 23:59:00-05'),
  ('Nespresso', 'Black Week Sale', 'Máquinas y accesorios seleccionados.', 'Hogar', 'Hasta 50%', 50, '2026-12-01 23:59:00-05'),
  ('H&M', 'Black Friday en artículos seleccionados', 'Consulta términos y condiciones en caja. También en co.hm.com.', 'Ropa', 'Hasta 50%', 50, '2026-12-01 23:59:00-05'),
  ('Bosi', 'Black Days en referencias de línea', 'Válido en tiendas físicas y en la tienda en línea.', 'Calzado', '25%', 25, '2026-11-30 23:59:00-05'),
  ('Aldo', 'Black Friday en toda la tienda', 'No acumulable con otras promociones.', 'Calzado', 'Desde 30%', 30, '2026-11-30 23:59:00-05'),
  ('Givenchy', 'Black Friday', 'Descuento en la colección exhibida.', 'Ropa', '20%', 20, '2026-12-01 23:59:00-05')
)
insert into public.promotions (brand_id, store_id, product_name, description, category, deal_label, discount_hint, ends_at)
select b.id, s.id, v.product, v.descr, v.cat, v.label, v.hint, v.ends::timestamptz
from v
join public.stores s on s.name = v.store
join public.malls m on m.id = s.mall_id and m.name in ('C.C. San Diego', 'El Tesoro Parque Comercial')
join public.brands b on b.name = v.store and b.owner_id is null;
