// Acceso a Supabase por su API REST (sin librerías extra: funciona igual en la app y en segundo plano).
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

export type Mall = { id: string; name: string; city: string; lat: number; lng: number; radius_m: number; is_demo: boolean };

export type Promotion = {
  id: string;
  store_id: string;
  product_name: string;
  description: string | null;
  category: string;
  price_before: number | null;
  price_now: number | null;
  discount_pct: number | null;
  deal_label: string | null;
  aisle: string | null;
  adult_only: boolean;
  ends_at: string;
  brands: { name: string } | null;
  stores: { name: string; color: string; mall_id: string } | null;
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

export type Shopper = { points: number; adult_confirmed: boolean; redemptions: Redemption[] };

const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json",
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) } });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = body && typeof body === "object" && "message" in body ? String(body.message) : `Error ${res.status}`;
    throw new Error(msg);
  }
  return body as T;
}

export function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  return request<T>(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
}

export function getMalls(): Promise<Mall[]> {
  return request<Mall[]>("malls?select=id,name,city,lat,lng,radius_m,is_demo&order=name");
}

const PROMO_SELECT =
  "id,store_id,product_name,description,category,price_before,price_now,discount_pct,deal_label,aisle,adult_only,ends_at,brands(name),stores!inner(name,color,mall_id)";

// Promos vigentes de un centro comercial (la base de datos ya filtra las vencidas o pausadas).
export function getMallPromos(mallId: string): Promise<Promotion[]> {
  return request<Promotion[]>(
    `promotions?select=${PROMO_SELECT}&stores.mall_id=eq.${mallId}&order=discount_pct.desc.nullslast`,
  );
}

export function getPromosById(ids: string[]): Promise<Promotion[]> {
  if (!ids.length) return Promise.resolve([]);
  return request<Promotion[]>(`promotions?select=${PROMO_SELECT}&id=in.(${ids.join(",")})`);
}

export const getShopper = (deviceKey: string) => rpc<Shopper>("get_shopper", { p_device_key: deviceKey });
export const setAdult = (deviceKey: string, value: boolean) => rpc<null>("set_adult", { p_device_key: deviceKey, p_value: value });
export const recordEvent = (deviceKey: string, promotionId: string, kind: "notified" | "viewed" | "saved") =>
  rpc<{ points: number; earned: number }>("record_event", { p_device_key: deviceKey, p_promotion_id: promotionId, p_kind: kind });
export const redeemPromotion = (deviceKey: string, promotionId: string) =>
  rpc<{ code: string; points_used: number; amount_to_pay: number; points: number }>("redeem_promotion", {
    p_device_key: deviceKey,
    p_promotion_id: promotionId,
  });

// Texto corto de la oferta: "Hasta 50%", "2x1" o "-30%".
export function dealText(p: Promotion): string {
  if (p.deal_label) return p.deal_label;
  if (p.discount_pct != null) return `-${p.discount_pct}%`;
  return "Promo";
}

export function pesos(n: number | null | undefined): string {
  if (n == null) return "";
  return "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");
}

export function pts(n: number): string {
  return Math.round(n).toLocaleString("es-CO").replace(/,/g, ".") + " pts";
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${d.getDate()} de ${months[d.getMonth()]}`;
}

export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
