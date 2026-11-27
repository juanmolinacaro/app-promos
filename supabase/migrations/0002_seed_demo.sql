-- Datos de ejemplo para la demo (centro comercial, almacenes y marcas ficticios en Medellín)
with mall as (
  insert into public.malls (name, city, lat, lng, radius_m)
  values ('Centro Comercial Aurora', 'Medellín', 6.21000, -75.57000, 180)
  returning id
), st as (
  insert into public.stores (mall_id, name, chain, color, lat, lng, radius_m)
  select mall.id, v.name, v.chain, v.color, v.lat, v.lng, v.r from mall, (values
    ('MercaMás Hipermercado', 'MercaMás', '#d9480f', 6.21030, -75.57010, 45),
    ('Droguería Salud Viva', 'Salud Viva', '#0b7a75', 6.20975, -75.57040, 25),
    ('Moda Zeta', 'Moda Zeta', '#5f3dc4', 6.20985, -75.56965, 25),
    ('Tecnovía', 'Tecnovía', '#1864ab', 6.21015, -75.56955, 25),
    ('Pan & Café Montaña', 'Montaña', '#8a5a2b', 6.20960, -75.57000, 20)
  ) as v(name, chain, color, lat, lng, r)
  returning id, name
), br as (
  insert into public.brands (name) values
    ('Ron Altamira'), ('Cervecería Andina'), ('Fresco+'), ('Brisa'), ('Granero del Valle'),
    ('Tostao Sierra'), ('Doña Nube'), ('Bebé Suave'), ('Zeta Jeans'), ('SonoMax'), ('Montaña')
  returning id, name
)
insert into public.promotions (brand_id, store_id, product_name, description, category, price_before, price_now, aisle, adult_only, ends_at)
select br.id, st.id, v.product, v.descr, v.cat, v.before, v.now, v.aisle, v.adult, now() + interval '90 days'
from (values
  ('Ron Altamira', 'MercaMás Hipermercado', 'Ron añejo 8 años 750 ml', 'Añejado en barrica, ideal para diciembre.', 'Licores', 62900, 44030, 'Pasillo 14', true),
  ('Cervecería Andina', 'MercaMás Hipermercado', 'Six pack lager 330 ml', 'Seis latas de lager rubia.', 'Licores', 21600, 16200, 'Pasillo 14', true),
  ('Fresco+', 'MercaMás Hipermercado', 'Desodorante en barra 50 g', 'Protección 48 horas.', 'Aseo personal', 15900, 11130, 'Pasillo 7', false),
  ('Brisa', 'MercaMás Hipermercado', 'Shampoo 400 ml', 'Para todo tipo de cabello.', 'Aseo personal', 18500, 14800, 'Pasillo 7', false),
  ('Granero del Valle', 'MercaMás Hipermercado', 'Arroz 5 kg', 'Arroz blanco de grano largo.', 'Despensa', 24900, 19920, 'Pasillo 3', false),
  ('Tostao Sierra', 'MercaMás Hipermercado', 'Café molido 500 g', 'Tostión media, origen Antioquia.', 'Despensa', 19900, 15920, 'Pasillo 4', false),
  ('Doña Nube', 'MercaMás Hipermercado', 'Galletas de avena x6', 'Paquete de seis galletas.', 'Despensa', 4500, 3150, 'Pasillo 5', false),
  ('Bebé Suave', 'Droguería Salud Viva', 'Pañales etapa 3 x30', 'Segundo paquete a mitad de precio.', 'Bebés', 42000, 31500, 'Mostrador', false),
  ('Zeta Jeans', 'Moda Zeta', 'Jean clásico tiro alto', 'Tallas 6 a 16.', 'Ropa', 129900, 77940, 'Segundo piso', false),
  ('SonoMax', 'Tecnovía', 'Audífonos inalámbricos', 'Hasta 20 horas de batería.', 'Tecnología', 189900, 151920, 'Vitrina 2', false),
  ('Montaña', 'Pan & Café Montaña', 'Combo café + pandebono', 'Café americano y pandebono recién horneado.', 'Comida', 12500, 9900, 'Mostrador', false)
) as v(brand, store, product, descr, cat, before, now, aisle, adult)
join br on br.name = v.brand
join st on st.name = v.store;
