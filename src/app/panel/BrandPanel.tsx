"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { APP_NAME, CATEGORIES } from "@/lib/config";
import { readJSON, writeJSON } from "@/lib/device";
import { errorMessage, pesos, pts } from "@/lib/format";
import { supabase, type Promotion } from "@/lib/supabase";
import { Mascot } from "@/components/Mascot";

// Versión de prueba: el panel no pide registro. Se elige una marca y se gestionan sus promociones.
type Brand = { id: string; name: string; promo_count?: number; top_product?: string | null; top_discount?: number | null; top_store?: string | null };
type StoreOpt = { id: string; name: string; color: string; malls: { name: string } | null };
type PanelPromo = Promotion & {
  m_notified: number;
  m_viewed: number;
  m_saved: number;
  m_redeemed: number;
  m_redeemed_points: number;
};
type FormState = {
  id: string | null;
  store_id: string;
  product_name: string;
  description: string;
  category: string;
  price_before: string;
  price_now: string;
  aisle: string;
  adult_only: boolean;
  ends_at: string;
  cost_per_view: string;
};

const BRAND_KEY = "app-promos:panel-brand";

const emptyForm = (): FormState => ({
  id: null,
  store_id: "",
  product_name: "",
  description: "",
  category: "",
  price_before: "",
  price_now: "",
  aisle: "",
  adult_only: false,
  ends_at: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
  cost_per_view: "250",
});

export default function BrandPanel() {
  const db = supabase();
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [newBrand, setNewBrand] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const loadBrands = useCallback(async () => {
    const { data, error } = await db.rpc("panel_brands");
    if (error) return setMsg(errorMessage(error));
    setBrands((data ?? []) as Brand[]);
  }, [db]);

  useEffect(() => {
    // Desde la app del comprador se llega con ?marca=<id> para ver esa misma promo como marca
    const fromApp = new URLSearchParams(window.location.search).get("marca");
    if (fromApp) {
      setBrandId(fromApp);
      writeJSON(BRAND_KEY, fromApp);
      window.history.replaceState(null, "", "/panel");
    } else {
      setBrandId(readJSON<string | null>(BRAND_KEY, null));
    }
    loadBrands();
  }, [loadBrands]);

  const choose = (id: string | null) => {
    setBrandId(id);
    writeJSON(BRAND_KEY, id);
    setMsg(null);
  };

  const createBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await db.rpc("panel_create_brand", { p_name: newBrand });
    if (error) return setMsg(errorMessage(error));
    setNewBrand("");
    await loadBrands();
    choose(data as string);
  };

  if (!brands) return <p className="empty">Cargando…</p>;
  const brand = brands.find((b) => b.id === brandId) ?? null;
  if (brand) return <Dashboard brand={brand} onSwitch={() => choose(null)} />;

  return (
    <main className="auth">
      <a className="logo big" href="/">
        {APP_NAME}
      </a>
      <h1>Panel de marcas</h1>
      <p className="note">Elige tu marca o crea una nueva para cargar promociones y ver cuánta gente las ve, las guarda y las canjea.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {brands.map((b) => (
          <button key={b.id} type="button" className="store" onClick={() => choose(b.id)}>
            <span className="store-ico" style={{ background: "#f26a1b" }}>
              {b.name[0]}
            </span>
            <span className="store-txt">
              <strong>{b.name}</strong>
              {b.top_product && (
                <small>
                  {b.top_product} · {b.top_store}
                </small>
              )}
            </span>
            {b.top_discount != null && <span className="pill">-{b.top_discount}%</span>}
          </button>
        ))}
      </div>
      <form className="form" onSubmit={createBrand}>
        <label className="field full">
          Crear una marca nueva
          <input id="brand-name" required minLength={2} maxLength={80} placeholder="Nombre de la marca" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} />
        </label>
        {msg && <p className="alert full">{msg}</p>}
        <button className="btn full" type="submit">
          Crear y entrar
        </button>
      </form>
      <p className="note">Versión de prueba sin registro: cualquier persona con el enlace puede ver y editar estas marcas.</p>
    </main>
  );
}

function Dashboard({ brand, onSwitch }: { brand: Brand; onSwitch: () => void }) {
  const db = supabase();
  const [stores, setStores] = useState<StoreOpt[]>([]);
  const [promos, setPromos] = useState<PanelPromo[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState<FormState | null>(null);

  const load = useCallback(async () => {
    const { data: st } = await db.from("stores").select("id,name,color,malls(name)").order("name");
    setStores((st ?? []) as unknown as StoreOpt[]);
    const { data, error } = await db.rpc("panel_promotions", { p_brand_id: brand.id });
    if (error) return setMsg(errorMessage(error));
    setPromos((data ?? []) as PanelPromo[]);
  }, [db, brand.id]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const sum = (f: (p: PanelPromo) => number) => promos.reduce((a, p) => a + f(p), 0);
    return {
      notified: sum((p) => p.m_notified),
      viewed: sum((p) => p.m_viewed),
      saved: sum((p) => p.m_saved),
      redeemed: sum((p) => p.m_redeemed),
      cost: sum((p) => p.m_viewed * p.cost_per_view),
      redeemedPoints: sum((p) => p.m_redeemed_points),
    };
  }, [promos]);

  const savePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const before = Number(form.price_before);
    const now = Number(form.price_now);
    if (!(before > 0 && now > 0 && now <= before)) return setMsg("El precio con descuento debe ser mayor que cero y no puede superar el precio normal.");
    setBusy(true);
    const { error } = await db.rpc("panel_save_promotion", {
      p_brand_id: brand.id,
      p_id: form.id,
      p_store_id: form.store_id,
      p_product_name: form.product_name,
      p_description: form.description,
      p_category: form.category,
      p_price_before: before,
      p_price_now: now,
      p_aisle: form.aisle,
      p_adult_only: form.adult_only || form.category === "Licores",
      p_ends_at: new Date(form.ends_at + "T23:59:59-05:00").toISOString(),
      p_cost_per_view: Number(form.cost_per_view),
    });
    setBusy(false);
    if (error) return setMsg(errorMessage(error));
    setMsg(form.id ? "Promoción actualizada. Así la ve el comprador:" : "Promoción publicada. Así la ve el comprador en ese almacén:");
    setPublished(form);
    setForm(null);
    load();
  };

  const toggleActive = async (p: PanelPromo) => {
    const { error } = await db.rpc("panel_set_active", { p_brand_id: brand.id, p_id: p.id, p_active: !p.active });
    if (error) return setMsg(errorMessage(error));
    load();
  };

  const edit = (p: PanelPromo) => {
    setPublished(null);
    setMsg(null);
    setForm({
      id: p.id,
      store_id: p.store_id,
      product_name: p.product_name,
      description: p.description ?? "",
      category: p.category,
      price_before: p.price_before == null ? "" : String(p.price_before),
      price_now: p.price_now == null ? "" : String(p.price_now),
      aisle: p.aisle ?? "",
      adult_only: p.adult_only,
      ends_at: p.ends_at.slice(0, 10),
      cost_per_view: String(p.cost_per_view),
    });
  };

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <main className="panel">
      <header className="panel-head">
        <div>
          <span className="label">Panel de marcas · {APP_NAME}</span>
          <h1>{brand.name}</h1>
        </div>
        <div className="actions">
          <button className="btn" type="button" onClick={() => { setForm(emptyForm()); setPublished(null); setMsg(null); }}>
            Nueva promoción
          </button>
          <button className="btn outline" type="button" onClick={onSwitch}>
            Cambiar de marca
          </button>
        </div>
      </header>

      {msg && (
        <p className="alert" role="status">
          {msg}
        </p>
      )}
      {published && !form && <ShopperPreview form={published} brand={brand.name} stores={stores} />}

      <section className="kpis" aria-label="Resumen">
        <div className="kpi"><strong>{totals.notified.toLocaleString("es-CO")}</strong><span>Avisos enviados</span></div>
        <div className="kpi"><strong>{totals.viewed.toLocaleString("es-CO")}</strong><span>Promos vistas</span></div>
        <div className="kpi"><strong>{totals.saved.toLocaleString("es-CO")}</strong><span>Guardadas</span></div>
        <div className="kpi"><strong>{totals.redeemed.toLocaleString("es-CO")}</strong><span>Canjes en tienda</span></div>
        <div className="kpi"><strong>{pesos(totals.cost)}</strong><span>Costo por vistas</span></div>
        <div className="kpi"><strong>{pts(totals.redeemedPoints)}</strong><span>Puntos canjeados (los pagas tú)</span></div>
      </section>

      {form && (
        <section className="card">
          <h2>{form.id ? "Editar promoción" : "Nueva promoción"}</h2>
          <form className="form" onSubmit={savePromo}>
            <label className="field full">
              Almacén
              <select id="store" required value={form.store_id} onChange={(e) => set("store_id", e.target.value)}>
                <option value="">Elige dónde aplica</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.malls ? ` · ${s.malls.name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="field full">
              Producto
              <input id="product" required minLength={2} maxLength={120} value={form.product_name} onChange={(e) => set("product_name", e.target.value)} />
            </label>
            <label className="field full">
              Descripción corta
              <textarea id="description" maxLength={300} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </label>
            <label className="field">
              Categoría
              <select id="category" required value={form.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">Elige una</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Pasillo o ubicación
              <input id="aisle" placeholder="Pasillo 7" value={form.aisle} onChange={(e) => set("aisle", e.target.value)} />
            </label>
            <label className="field">
              Precio normal (COP)
              <input id="price-before" type="number" min={1} required value={form.price_before} onChange={(e) => set("price_before", e.target.value)} />
            </label>
            <label className="field">
              Precio con descuento (COP)
              <input id="price-now" type="number" min={1} required value={form.price_now} onChange={(e) => set("price_now", e.target.value)} />
            </label>
            <label className="field">
              Vigente hasta
              <input id="ends" type="date" required value={form.ends_at} onChange={(e) => set("ends_at", e.target.value)} />
            </label>
            <label className="field">
              Pago por promo vista (COP)
              <input id="cpv" type="number" min={50} max={5000} required value={form.cost_per_view} onChange={(e) => set("cost_per_view", e.target.value)} />
            </label>
            <label className="check full">
              <input
                id="adult"
                type="checkbox"
                checked={form.adult_only || form.category === "Licores"}
                disabled={form.category === "Licores"}
                onChange={(e) => set("adult_only", e.target.checked)}
              />
              Solo para mayores de 18 años (obligatorio en licores)
            </label>
            <p className="note full">
              El 40% de lo que pagas por cada vista vuelve al comprador en puntos. El descuento se aplica en la caja del almacén.
            </p>
            <div className="full">
              <ShopperPreview form={form} brand={brand.name} stores={stores} />
            </div>
            <div className="actions full">
              <button className="btn" type="submit" disabled={busy}>
                {form.id ? "Guardar cambios" : "Publicar promoción"}
              </button>
              <button className="btn outline" type="button" onClick={() => setForm(null)}>
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      <section>
        <span className="label">Tus promociones</span>
        {promos.length === 0 ? (
          <p className="empty">Aún no tienes promociones. Toca “Nueva promoción” para publicar la primera.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Almacén</th>
                  <th className="num">Precio</th>
                  <th className="num">Avisos</th>
                  <th className="num">Vistas</th>
                  <th className="num">Guardadas</th>
                  <th className="num">Canjes</th>
                  <th className="num">Costo</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {promos.map((p) => {
                  const live = p.active && new Date(p.ends_at) > new Date();
                  return (
                    <tr key={p.id}>
                      <td>{p.product_name}</td>
                      <td>{p.stores?.name}</td>
                      <td className="num">
                        {p.price_now == null ? p.deal_label : `${pesos(p.price_now)} (-${p.discount_pct}%)`}
                      </td>
                      <td className="num">{p.m_notified}</td>
                      <td className="num">{p.m_viewed}</td>
                      <td className="num">{p.m_saved}</td>
                      <td className="num">{p.m_redeemed}</td>
                      <td className="num">{pesos(p.m_viewed * p.cost_per_view)}</td>
                      <td>
                        <span className={"status " + (live ? "on" : "off")}>{live ? "Activa" : p.active ? "Vencida" : "Pausada"}</span>
                      </td>
                      <td>
                        <div className="actions">
                          <button className="small-btn" type="button" onClick={() => edit(p)}>
                            Editar
                          </button>
                          <button className="small-btn" type="button" onClick={() => toggleActive(p)}>
                            {p.active ? "Pausar" : "Activar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

// Vista previa: la promo tal como la ve el comprador en la app (lista y mensaje del vendedor virtual)
function ShopperPreview({ form, brand, stores }: { form: FormState; brand: string; stores: StoreOpt[] }) {
  const store = stores.find((s) => s.id === form.store_id);
  const before = Number(form.price_before) || 0;
  const now = Number(form.price_now) || 0;
  const pct = before > 0 && now > 0 && now <= before ? Math.round((100 * (before - now)) / before) : 0;
  const color = store?.color ?? "#d9480f";
  return (
    <div className="card" style={{ background: "var(--surface-2)", maxWidth: 420 }}>
      <span className="label">Vista previa en la app del comprador</span>
      <button type="button" className="store" tabIndex={-1} style={{ cursor: "default" }}>
        <span className="store-ico" style={{ background: color }}>
          {brand[0]}
        </span>
        <span className="store-txt">
          <strong>{brand}</strong>
          <small>
            {form.product_name || "Nombre del producto"} · {store?.name ?? "Almacén"}
          </small>
        </span>
        <span className="pill">-{pct}%</span>
      </button>
      <div className="avatar" style={{ marginTop: 6 }}>
        <div className="avatar-stage" style={{ gridTemplateColumns: "56px minmax(0, 1fr)" }}>
          <Mascot talking={false} size={56} />
          <p className="bubble">
            Hoy {(form.product_name || "este producto").toLowerCase()} de {brand} está con {pct}% de descuento. Antes {pesos(before)}, hoy {pesos(now)}.
            {form.aisle ? ` Lo encuentras en ${form.aisle.toLowerCase()}.` : ""}
          </p>
        </div>
      </div>
      {form.adult_only || form.category === "Licores" ? (
        <p className="note">Solo la verán personas que confirmaron ser mayores de 18 años.</p>
      ) : null}
    </div>
  );
}
