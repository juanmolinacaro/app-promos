-- Demo con 6 marcas: las mismas que ve el comprador en el recorrido demo (sin confirmar edad).
delete from public.brands
where owner_id is null and name in ('Ron Altamira', 'Cervecería Andina', 'Montaña', 'SonoMax', 'Zeta Jeans');

-- La lista del panel ahora muestra la promo principal de cada marca, para reconocerla al pasar de comprador a marca.
drop function if exists public.panel_brands();
create function public.panel_brands()
returns table (id uuid, name text, promo_count integer, top_product text, top_discount integer, top_store text)
language sql stable security definer set search_path = public
as $$
  select b.id, b.name,
    (select count(*) from public.promotions p where p.brand_id = b.id)::integer,
    t.product_name, t.discount_pct, t.store_name
  from public.brands b
  left join lateral (
    select p.product_name, p.discount_pct, s.name as store_name
    from public.promotions p join public.stores s on s.id = p.store_id
    where p.brand_id = b.id
    order by p.active desc, p.discount_pct desc
    limit 1
  ) t on true
  where b.owner_id is null
  order by b.name;
$$;
grant execute on function public.panel_brands() to anon, authenticated;
