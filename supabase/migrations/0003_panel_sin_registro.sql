-- Panel de marcas sin registro (versión de prueba).
-- Cualquiera con el enlace puede elegir una marca de prueba (sin dueño) y gestionar sus promociones.
-- Cuando vuelva el inicio de sesión, estas funciones se eliminan y se usan las políticas por dueño.

create or replace function public.panel_brands()
returns table (id uuid, name text)
language sql stable security definer set search_path = public
as $$
  select b.id, b.name from public.brands b where b.owner_id is null order by b.name;
$$;

create or replace function public.panel_create_brand(p_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare new_id uuid;
begin
  if p_name is null or char_length(trim(p_name)) < 2 or char_length(trim(p_name)) > 80 then
    raise exception 'El nombre de la marca debe tener entre 2 y 80 caracteres';
  end if;
  insert into public.brands(name) values (trim(p_name)) returning id into new_id;
  return new_id;
end $$;

create or replace function public.panel_promotions(p_brand_id uuid)
returns json
language plpgsql stable security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.brands where id = p_brand_id and owner_id is null) then
    raise exception 'Marca no disponible';
  end if;
  return coalesce((
    select json_agg(row_to_json(t) order by t.created_at desc) from (
      select p.*, json_build_object('name', s.name, 'color', s.color) as stores,
        (select count(*) from public.events e where e.promotion_id = p.id and e.kind = 'notified')::int as m_notified,
        (select count(*) from public.events e where e.promotion_id = p.id and e.kind = 'viewed')::int as m_viewed,
        (select count(*) from public.events e where e.promotion_id = p.id and e.kind = 'saved')::int as m_saved,
        (select count(*) from public.events e where e.promotion_id = p.id and e.kind = 'redeemed')::int as m_redeemed,
        (select coalesce(-sum(e.points_delta), 0) from public.events e where e.promotion_id = p.id and e.kind = 'redeemed')::int as m_redeemed_points
      from public.promotions p join public.stores s on s.id = p.store_id
      where p.brand_id = p_brand_id
    ) t
  ), '[]'::json);
end $$;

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
  if p_category not in ('Licores', 'Aseo personal', 'Despensa', 'Bebés', 'Ropa', 'Tecnología', 'Comida') then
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
      ends_at = p_ends_at, cost_per_view = p_cost_per_view
    where id = p_id and brand_id = p_brand_id
    returning id into saved_id;
    if saved_id is null then raise exception 'Promoción no encontrada'; end if;
  end if;
  return saved_id;
end $$;

create or replace function public.panel_set_active(p_brand_id uuid, p_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.brands where id = p_brand_id and owner_id is null) then
    raise exception 'Marca no disponible';
  end if;
  update public.promotions set active = p_active where id = p_id and brand_id = p_brand_id;
end $$;

grant execute on function public.panel_brands() to anon, authenticated;
grant execute on function public.panel_create_brand(text) to anon, authenticated;
grant execute on function public.panel_promotions(uuid) to anon, authenticated;
grant execute on function public.panel_save_promotion(uuid, uuid, uuid, text, text, text, integer, integer, text, boolean, timestamptz, integer) to anon, authenticated;
grant execute on function public.panel_set_active(uuid, uuid, boolean) to anon, authenticated;
