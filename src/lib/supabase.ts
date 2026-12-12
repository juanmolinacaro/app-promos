import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

// Cliente de Supabase para el navegador. Usa la llave publicable: la seguridad la ponen
// las políticas (RLS) y las funciones de la base de datos.
export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en las variables de entorno.");
  }
  client = createClient(url, key);
  return client;
}

export type Promotion = {
  id: string;
  brand_id: string;
  store_id: string;
  product_name: string;
  description: string | null;
  category: string;
  // Promos de vitrina sin precio por producto ("Hasta 50%", "2x1") traen deal_label y no traen precios.
  price_before: number | null;
  price_now: number | null;
  discount_pct: number | null;
  deal_label?: string | null;
  aisle: string | null;
  adult_only: boolean;
  starts_at: string;
  ends_at: string;
  active: boolean;
  cost_per_view: number;
  brands?: { name: string } | null;
  stores?: { name: string; color: string } | null;
};

// Texto corto de la oferta: "Hasta 50%", "2x1" o "-30%".
export function dealText(p: Pick<Promotion, "deal_label" | "discount_pct">): string {
  if (p.deal_label) return p.deal_label;
  if (p.discount_pct != null) return `-${p.discount_pct}%`;
  return "Promo";
}

export type Place = {
  kind: "mall" | "store";
  id: string;
  name: string;
  mall_id: string | null;
  color: string | null;
  distance_m: number;
  inside: boolean;
  promo_count: number;
};

export type Redemption = {
  code: string;
  points_used: number;
  amount_to_pay: number;
  created_at: string;
  promotion_id: string;
  product_name: string;
  store_name: string;
};

export type Shopper = {
  points: number;
  adult_confirmed: boolean;
  redemptions: Redemption[];
};
