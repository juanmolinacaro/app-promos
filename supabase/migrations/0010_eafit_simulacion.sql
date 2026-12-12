-- Simulación para mostrar Vitrinia a estudiantes: negocios reales del campus de la Universidad EAFIT
-- con promos de EJEMPLO (no son ofertas reales de los locales). El nombre del lugar y cada descripción lo dicen.
-- La categoría "Libros" se agrega al panel de marcas.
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
  if p_category not in ('Licores', 'Aseo personal', 'Despensa', 'Bebés', 'Ropa', 'Calzado', 'Salud', 'Hogar', 'Tecnología', 'Comida', 'Libros') then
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

insert into public.malls (name, city, lat, lng, radius_m)
values ('Universidad EAFIT (simulación)', 'Medellín', 6.1996012, -75.5792139, 250);

with v(store, color) as (values
  ('Juan Valdez', '#C8102E'), ('El Tejadito Café', '#1F3C88'), ('Pimiento''z Pizzería', '#A3238E'),
  ('Recanto''', '#B8860B'), ('Plural', '#1E8C7E'), ('De Lolita', '#6B4226'), ('HOOD Eafit', '#3A3A3A'),
  ('Casal Bakery', '#7A7F88'), ('Bigos', '#E4002B'), ('Pico Paco', '#D62828'), ('Librería Acentos', '#C99700')
)
insert into public.stores (mall_id, name, chain, color, lat, lng, radius_m)
select m.id, v.store, v.store, v.color, m.lat, m.lng, 60
from v join public.malls m on m.name = 'Universidad EAFIT (simulación)';

insert into public.brands (name)
select s.name from public.stores s join public.malls m on m.id = s.mall_id
where m.name = 'Universidad EAFIT (simulación)'
  and not exists (select 1 from public.brands b where b.name = s.name);

with v(store, product, descr, cat, label, hint, days) as (values
  ('Juan Valdez', 'Café del día + pandebono', 'Ejemplo de promo para estudiantes: 15% mostrando el carné.', 'Comida', '15%', 15, null::smallint[]),
  ('El Tejadito Café', 'Desayuno estudiantil: café con arepa', 'Ejemplo de promo para estudiantes antes de la primera clase.', 'Comida', '20%', 20, null),
  ('Pimiento''z Pizzería', 'Porción de pizza + gaseosa', 'Ejemplo de promo: miércoles de pizza, solo ese día.', 'Comida', '2x1', 50, array[3]::smallint[]),
  ('Recanto''', 'Almuerzo del día', 'Ejemplo de promo para estudiantes en el almuerzo.', 'Comida', '10%', 10, null),
  ('Plural', 'Shawarma con papas y toppings', 'Ejemplo de combo para estudiantes.', 'Comida', '20%', 20, null),
  ('De Lolita', 'Capuchino + galleta de la casa', 'Ejemplo de promo para la tarde de estudio.', 'Comida', '25%', 25, null),
  ('HOOD Eafit', 'Plato casero del día', 'Ejemplo de promo: comida casera con ingredientes frescos.', 'Comida', '15%', 15, null),
  ('Casal Bakery', 'Pan y pastelería del día', 'Ejemplo de promo de panadería para estudiantes.', 'Comida', '30%', 30, null),
  ('Bigos', 'Hamburguesa + gaseosa', 'Ejemplo de combo para estudiantes.', 'Comida', '20%', 20, null),
  ('Pico Paco', 'Tacos', 'Ejemplo de promo: lleva 3 tacos y paga 2.', 'Comida', '3x2', 33, null),
  ('Librería Acentos', 'Libros de bolsillo: Bueno, bonito y de bolsillo', 'Ejemplo de promo de fin de semestre en la librería de la universidad.', 'Libros', '20%', 20, null),
  ('Librería Acentos', 'Libros de la Editorial EAFIT', 'Ejemplo de promo para estudiantes con carné.', 'Libros', '15%', 15, null)
)
insert into public.promotions (brand_id, store_id, product_name, description, category, deal_label, discount_hint, weekdays, ends_at)
select b.id, s.id, v.product, v.descr, v.cat, v.label, v.hint, v.days, '2027-02-28 23:59:00-05'::timestamptz
from v
join public.stores s on s.name = v.store
join public.malls m on m.id = s.mall_id and m.name = 'Universidad EAFIT (simulación)'
join public.brands b on b.name = v.store and b.owner_id is null;
