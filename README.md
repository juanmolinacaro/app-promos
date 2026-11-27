# Vitrinia (nombre provisional)

Promociones de marcas que llegan al celular del comprador cuando lleva unos minutos dentro de un centro comercial o almacén aliado. Los compradores ganan puntos (1 punto = $1) por ver promos y los canjean ahí mismo. Las marcas cargan sus promos y ven resultados en un panel.

## Qué incluye

- **`/app`**: app del comprador (web, se puede instalar en el celular).
  - Detecta la zona con la ubicación del navegador, o con un **modo demo** para presentaciones.
  - Avisa después de un tiempo de permanencia (3 min en el centro comercial, 2 min en el almacén; 4 s en demo), máximo 4 avisos al día.
  - Vendedor virtual con subtítulos que presenta la promo.
  - Puntos por ver promos, sugerencia de compra con puntos, canje con código para la caja.
  - Licores solo para quien confirma ser mayor de 18 años.
- **`/panel`**: panel de marcas (versión de prueba sin registro: se elige o crea una marca). Crear, editar y pausar promociones; métricas de avisos, vistas, guardados, canjes y costo.
- **`supabase/migrations`**: tablas, seguridad por filas (RLS), funciones y datos de ejemplo de Medellín.

## Tecnología

Next.js 15 (React + servidor Node), Supabase (Postgres + autenticación) y Vercel para publicar.

## Correrlo en tu computador

```bash
npm install
cp .env.example .env.local   # y llena los valores de tu proyecto de Supabase
npm run dev                  # abre http://localhost:3000
```

## Publicar en Vercel

1. En vercel.com, entra con tu cuenta de GitHub y elige **Add New → Project**.
2. Importa el repositorio `app-promos`.
3. En **Environment Variables** agrega:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (la llave publicable de Supabase)
   - `NEXT_PUBLIC_APP_NAME` y `NEXT_PUBLIC_AVATAR_NAME` (nombre de la app y del avatar)
4. Dale **Deploy**. Cada cambio que se suba a GitHub se publica solo.
5. En Supabase → Authentication → URL Configuration, pon la dirección que te dio Vercel como **Site URL**, para que los correos de confirmación de las marcas lleven a la app.

## Cambiar el nombre

El nombre se cambia con `NEXT_PUBLIC_APP_NAME` y `NEXT_PUBLIC_AVATAR_NAME`, y en `public/manifest.webmanifest`.

## Límites conocidos de esta versión

- **Ubicación en segundo plano:** un navegador solo lee la ubicación con la app abierta. Para avisar con el celular en el bolsillo hace falta la app nativa (siguiente paso: empaquetar esta misma app con Capacitor y usar geocercas del sistema).
- **Precisión dentro del centro comercial:** el GPS bajo techo puede fallar por 20 a 50 m. Para distinguir almacenes vecinos con seguridad se recomiendan beacons o un QR en la entrada.
- **Fraude:** los compradores son anónimos (una llave guardada en el celular). Antes de permitir retiros a Nequi hay que verificar el número de celular y limitar puntos por persona.
- **Retiro a Nequi:** aparece como "próximamente"; no está construido.
- **Correo de confirmación:** Supabase pide confirmar el correo al crear una cuenta de marca. Se puede desactivar en Authentication → Providers → Email para hacer pruebas.
