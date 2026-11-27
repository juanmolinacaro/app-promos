-- App de promociones por ubicación: esquema inicial
-- Centros comerciales, almacenes, marcas, promociones, compradores anónimos, eventos y canjes.

create table public.malls (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  lat double precision not null,
  lng double precision not null,
  radius_m integer not null default 150 check (radius_m between 30 and 1000),
  created_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid references public.malls(id) on delete set null,
  name text not null,
  chain text,
  color text not null default '#d9480f',
  lat double precision not null,
  lng double precision not null,
  radius_m integer not null default 50 check (radius_m between 10 and 500),
  created_at timestamptz not null default now()
);
create index stores_mall_idx on public.stores(mall_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  owner_id uuid unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  product_name text not null check (char_length(product_name) between 2 and 120),
  description text check (char_length(description) <= 300),
  category text not null,
  price_before integer not null check (price_before > 0),
  price_now integer not null check (price_now > 0),
  discount_pct integer generated always as (round(100.0 * (price_before - price_now) / price_before)::integer) stored,
  aisle text,
  adult_only boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  active boolean not null default true,
  cost_per_view integer not null default 250 check (cost_per_view between 50 and 5000),
  created_at timestamptz not null default now(),
  check (price_now <= price_before),
  check (ends_at > starts_at)
);
create index promotions_store_idx on public.promotions(store_id);
create index promotions_brand_idx on public.promotions(brand_id);

-- Compradores anónimos: se identifican con una llave aleatoria guardada en su celular.
create table public.shoppers (
  id uuid primary key default gen_random_uuid(),
  device_key text not null unique check (char_length(device_key) between 24 and 128),
  points integer not null default 0 check (points >= 0),
  adult_confirmed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.events (
  id bigint generated always as identity primary key,
  promotion_id uuid not null references public.promotions(id) on delete cascade,
  shopper_id uuid not null references public.shoppers(id) on delete cascade,
  kind text not null check (kind in ('notified', 'viewed', 'saved', 'redeemed')),
  points_delta integer not null default 0,
  created_at timestamptz not null default now()
);
create index events_promo_kind_idx on public.events(promotion_id, kind);
create index events_shopper_idx on public.events(shopper_id, promotion_id, kind, created_at);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions(id) on delete cascade,
  shopper_id uuid not null references public.shoppers(id) on delete cascade,
  code text not null unique,
  points_used integer not null check (points_used > 0),
  amount_to_pay integer not null check (amount_to_pay >= 0),
  created_at timestamptz not null default now(),
  unique (promotion_id, shopper_id)
);

-- Seguridad por filas
alter table public.malls enable row level security;
alter table public.stores enable row level security;
alter table public.brands enable row level security;
alter table public.promotions enable row level security;
alter table public.shoppers enable row level security;
alter table public.events enable row level security;
alter table public.redemptions enable row level security;

create policy "malls visibles para todos" on public.malls for select to anon, authenticated using (true);
create policy "stores visibles para todos" on public.stores for select to anon, authenticated using (true);

create policy "marca ve la suya" on public.brands for select to authenticated using (owner_id = (select auth.uid()));
create policy "marca crea la suya" on public.brands for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "marca edita la suya" on public.brands for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "promos vigentes visibles" on public.promotions for select to anon, authenticated
  using (active and now() between starts_at and ends_at);
create policy "marca ve todas sus promos" on public.promotions for select to authenticated
  using (brand_id in (select id from public.brands where owner_id = (select auth.uid())));
create policy "marca crea promos" on public.promotions for insert to authenticated
  with check (brand_id in (select id from public.brands where owner_id = (select auth.uid())));
create policy "marca edita promos" on public.promotions for update to authenticated
  using (brand_id in (select id from public.brands where owner_id = (select auth.uid())))
  with check (brand_id in (select id from public.brands where owner_id = (select auth.uid())));
create policy "marca borra promos" on public.promotions for delete to authenticated
  using (brand_id in (select id from public.brands where owner_id = (select auth.uid())));
-- shoppers, events y redemptions no tienen políticas: solo se tocan a través de las funciones de abajo.

-- Funciones
create or replace function public.ensure_shopper(p_device_key text)
returns public.shoppers
language plpgsql security definer set search_path = public
as $$
declare s public.shoppers;
begin
  if p_device_key is null or char_length(p_device_key) < 24 then
    raise exception 'llave de dispositivo inválida';
  end if;
  insert into public.shoppers(device_key) values (p_device_key)
  on conflict (device_key) do nothing;
  select * into s from public.shoppers where device_key = p_device_key;
  return s;
end $$;

create or replace function public.get_shopper(p_device_key text)
returns json
language plpgsql security definer set search_path = public
as $$
declare s public.shoppers;
begin
  s := public.ensure_shopper(p_device_key);
  return json_build_object(
    'points', s.points,
    'adult_confirmed', s.adult_confirmed,
    'redemptions', coalesce((
      select json_agg(json_build_object(
        'code', r.code, 'points_used', r.points_used, 'amount_to_pay', r.amount_to_pay,
        'created_at', r.created_at, 'promotion_id', r.promotion_id,
        'product_name', p.product_name, 'store_name', st.name
      ) order by r.created_at desc)
      from public.redemptions r
      join public.promotions p on p.id = r.promotion_id
      join public.stores st on st.id = p.store_id
      where r.shopper_id = s.id
    ), '[]'::json)
  );
end $$;

create or replace function public.set_adult(p_device_key text, p_value boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.ensure_shopper(p_device_key);
  update public.shoppers set adult_confirmed = p_value where device_key = p_device_key;
end $$;

-- Lugares cercanos (distancia en metros, fórmula de haversine)
create or replace function public.places_near(p_lat double precision, p_lng double precision, p_max_m integer default 2000)
returns table (kind text, id uuid, name text, mall_id uuid, color text, distance_m integer, inside boolean, promo_count integer)
language sql stable security invoker set search_path = public
as $$
  with pts as (
    select 'mall'::text as kind, m.id, m.name, null::uuid as mall_id, null::text as color, m.lat, m.lng, m.radius_m from public.malls m
    union all
    select 'store', s.id, s.name, s.mall_id, s.color, s.lat, s.lng, s.radius_m from public.stores s
  ), d as (
    select pts.*, (2 * 6371000 * asin(sqrt(
      power(sin(radians(pts.lat - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(pts.lat)) * power(sin(radians(pts.lng - p_lng) / 2), 2)
    )))::integer as dist
    from pts
  )
  select d.kind, d.id, d.name, d.mall_id, d.color, d.dist, d.dist <= d.radius_m,
    (case when d.kind = 'store' then
      (select count(*) from public.promotions p where p.store_id = d.id and p.active and now() between p.starts_at and p.ends_at)
     else
      (select count(*) from public.promotions p join public.stores s2 on s2.id = p.store_id where s2.mall_id = d.id and p.active and now() between p.starts_at and p.ends_at)
     end)::integer
  from d where d.dist <= p_max_m
  order by d.dist;
$$;

-- Registra notificada / vista / guardada. Una vista suma puntos (40% del costo) una vez al día por promo.
create or replace function public.record_event(p_device_key text, p_promotion_id uuid, p_kind text)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  s public.shoppers;
  p public.promotions;
  earned integer := 0;
begin
  if p_kind not in ('notified', 'viewed', 'saved') then
    raise exception 'tipo de evento inválido';
  end if;
  s := public.ensure_shopper(p_device_key);
  select * into p from public.promotions
    where id = p_promotion_id and active and now() between starts_at and ends_at;
  if not found then raise exception 'promoción no disponible'; end if;
  if p.adult_only and not s.adult_confirmed then raise exception 'promoción solo para mayores de 18 años'; end if;

  if p_kind = 'viewed' and not exists (
    select 1 from public.events e where e.shopper_id = s.id and e.promotion_id = p.id
      and e.kind = 'viewed' and e.created_at > now() - interval '1 day'
  ) then
    earned := floor(p.cost_per_view * 0.4);
    update public.shoppers set points = points + earned where id = s.id returning * into s;
  end if;

  insert into public.events(promotion_id, shopper_id, kind, points_delta) values (p.id, s.id, p_kind, earned);
  return json_build_object('points', s.points, 'earned', earned);
end $$;

-- Canje con puntos: usa los puntos disponibles hasta el precio del producto y devuelve un código para la caja.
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

-- Métricas para la marca que ha iniciado sesión
create or replace function public.brand_metrics()
returns table (promotion_id uuid, notified integer, viewed integer, saved integer, redeemed integer, redeemed_points integer, cost integer)
language sql stable security definer set search_path = public
as $$
  select p.id,
    count(*) filter (where e.kind = 'notified')::integer,
    count(*) filter (where e.kind = 'viewed')::integer,
    count(*) filter (where e.kind = 'saved')::integer,
    count(*) filter (where e.kind = 'redeemed')::integer,
    coalesce(-sum(e.points_delta) filter (where e.kind = 'redeemed'), 0)::integer,
    (count(*) filter (where e.kind = 'viewed') * p.cost_per_view)::integer
  from public.promotions p
  join public.brands b on b.id = p.brand_id and b.owner_id = auth.uid()
  left join public.events e on e.promotion_id = p.id
  group by p.id, p.cost_per_view;
$$;

revoke all on function public.ensure_shopper(text) from public, anon, authenticated;
grant execute on function public.get_shopper(text) to anon, authenticated;
grant execute on function public.set_adult(text, boolean) to anon, authenticated;
grant execute on function public.places_near(double precision, double precision, integer) to anon, authenticated;
grant execute on function public.record_event(text, uuid, text) to anon, authenticated;
grant execute on function public.redeem_promotion(text, uuid) to anon, authenticated;
revoke all on function public.brand_metrics() from public, anon;
grant execute on function public.brand_metrics() to authenticated;
