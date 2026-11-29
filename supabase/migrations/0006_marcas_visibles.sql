-- El comprador puede ver el nombre de la marca que anuncia cada promo (solo id y nombre).
create policy "marcas visibles para todos" on public.brands for select to anon using (true);
revoke select on public.brands from anon;
grant select (id, name) on public.brands to anon;
