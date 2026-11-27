"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { APP_NAME, CATEGORIES } from "@/lib/config";
import { errorMessage, pesos, pts } from "@/lib/format";
import { supabase, type Promotion } from "@/lib/supabase";

type Brand = { id: string; name: string };
type StoreOpt = { id: string; name: string; malls: { name: string } | null };
type Metric = {
  promotion_id: string;
  notified: number;
  viewed: number;
  saved: number;
  redeemed: number;
  redeemed_points: number;
  cost: number;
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

const emptyForm = (): FormState => ({
  id: null,
  store_id: "",
  product_name: "",
  description: "",
  category: CATEGORIES[0],
  price_before: "",
  price_now: "",
  aisle: "",
  adult_only: false,
  ends_at: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
  cost_per_view: "250",
});

export default function BrandPanel() {
  const db = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);

  if (!ready) return <p className="empty">Cargando…</p>;
  if (!session) return <Login />;
  return <Dashboard session={session} />;
}

function Login() {
  const db = supabase();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "in") {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : error.message);
    } else {
      const { data, error } = await db.auth.signUp({ email, password });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg("Te enviamos un correo para confirmar la cuenta. Ábrelo y luego inicia sesión.");
    }
    setBusy(false);
  };

  return (
    <main className="auth">
      <a className="logo big" href="/">
        {APP_NAME}
      </a>
      <h1>{mode === "in" ? "Panel de marcas" : "Crea la cuenta de tu marca"}</h1>
      <p className="note">Carga tus promociones y mira cuánta gente las ve, las guarda y las canjea en el punto de venta.</p>
      <form className="form" onSubmit={submit}>
        <label className="field full">
          Correo
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field full">
          Contraseña
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {msg && <p className="alert full">{msg}</p>}
        <button className="btn full" type="submit" disabled={busy}>
          {mode === "in" ? "Iniciar sesión" : "Crear cuenta"}
        </button>
      </form>
      <button className="back" type="button" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "¿No tienes cuenta? Crear una" : "¿Ya tienes cuenta? Inicia sesión"}
      </button>
    </main>
  );
}

function Dashboard({ session }: { session: Session }) {
  const db = supabase();
  const [brand, setBrand] = useState<Brand | null | undefined>(undefined);
  const [brandName, setBrandName] = useState("");
  const [stores, setStores] = useState<StoreOpt[]>([]);
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [metrics, setMetrics] = useState<Record<string, Metric>>({});
  const [form, setForm] = useState<FormState | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: b, error } = await db.from("brands").select("id,name").eq("owner_id", session.user.id).maybeSingle();
    if (error) return setMsg(errorMessage(error));
    setBrand(b);
    const { data: st } = await db.from("stores").select("id,name,malls(name)").order("name");
    setStores((st ?? []) as unknown as StoreOpt[]);
    if (!b) return;
    const { data: pr } = await db
      .from("promotions")
      .select("*, stores(name,color)")
      .eq("brand_id", b.id)
      .order("created_at", { ascending: false });
    setPromos((pr ?? []) as Promotion[]);
    const { data: m } = await db.rpc("brand_metrics");
    setMetrics(Object.fromEntries(((m ?? []) as Metric[]).map((x) => [x.promotion_id, x])));
  }, [db, session.user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const ms = Object.values(metrics);
    const sum = (k: keyof Metric) => ms.reduce((a, m) => a + (m[k] as number), 0);
    return {
      notified: sum("notified"),
      viewed: sum("viewed"),
      saved: sum("saved"),
      redeemed: sum("redeemed"),
      cost: sum("cost"),
      redeemedPoints: sum("redeemed_points"),
    };
  }, [metrics]);

  const createBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await db.from("brands").insert({ name: brandName.trim(), owner_id: session.user.id });
    if (error) return setMsg(errorMessage(error));
    load();
  };

  const savePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !brand) return;
    const before = Number(form.price_before);
    const now = Number(form.price_now);
    if (!(before > 0 && now > 0 && now <= before)) return setMsg("El precio con descuento debe ser mayor que cero y no puede superar el precio normal.");
    setBusy(true);
    const row = {
      brand_id: brand.id,
      store_id: form.store_id,
      product_name: form.product_name.trim(),
      description: form.description.trim() || null,
      category: form.category,
      price_before: before,
      price_now: now,
      aisle: form.aisle.trim() || null,
      adult_only: form.adult_only,
      ends_at: new Date(form.ends_at + "T23:59:59-05:00").toISOString(),
      cost_per_view: Number(form.cost_per_view),
    };
    const { error } = form.id ? await db.from("promotions").update(row).eq("id", form.id) : await db.from("promotions").insert(row);
    setBusy(false);
    if (error) return setMsg(errorMessage(error));
    setMsg(form.id ? "Promoción actualizada." : "Promoción publicada. Ya la ven quienes estén en ese almacén.");
    setForm(null);
    load();
  };

  const toggleActive = async (p: Promotion) => {
    const { error } = await db.from("promotions").update({ active: !p.active }).eq("id", p.id);
    if (error) return setMsg(errorMessage(error));
    load();
  };

  const edit = (p: Promotion) =>
    setForm({
      id: p.id,
      store_id: p.store_id,
      product_name: p.product_name,
      description: p.description ?? "",
      category: p.category,
      price_before: String(p.price_before),
      price_now: String(p.price_now),
      aisle: p.aisle ?? "",
      adult_only: p.adult_only,
      ends_at: p.ends_at.slice(0, 10),
      cost_per_view: String(p.cost_per_view),
    });

  if (brand === undefined) return <p className="empty">Cargando…</p>;

  if (brand === null)
    return (
      <main className="auth">
        <h1>¿Cómo se llama tu marca?</h1>
        <p className="note">Así la verán los compradores junto a cada promoción.</p>
        <form className="form" onSubmit={createBrand}>
          <label className="field full">
            Nombre de la marca
            <input id="brand-name" required minLength={2} maxLength={80} value={brandName} onChange={(e) => setBrandName(e.target.value)} />
          </label>
          {msg && <p className="alert full">{msg}</p>}
          <button className="btn full" type="submit">
            Continuar
          </button>
        </form>
      </main>
    );

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <main className="panel">
      <header className="panel-head">
        <div>
          <span className="label">Panel de marcas · {APP_NAME}</span>
          <h1>{brand.name}</h1>
        </div>
        <div className="actions">
          <button className="btn" type="button" onClick={() => setForm(emptyForm())}>
            Nueva promoción
          </button>
          <button className="btn outline" type="button" onClick={() => db.auth.signOut()}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {msg && (
        <p className="alert" role="status">
          {msg}
        </p>
      )}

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
              <select id="category" value={form.category} onChange={(e) => set("category", e.target.value)}>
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
              <input id="adult" type="checkbox" checked={form.adult_only} onChange={(e) => set("adult_only", e.target.checked)} />
              Solo para mayores de 18 años (obligatorio en licores)
            </label>
            <p className="note full">
              El 40% de lo que pagas por cada vista vuelve al comprador en puntos. El descuento se aplica en la caja del almacén.
            </p>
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
                  const m = metrics[p.id];
                  const live = p.active && new Date(p.ends_at) > new Date();
                  return (
                    <tr key={p.id}>
                      <td>{p.product_name}</td>
                      <td>{p.stores?.name}</td>
                      <td className="num">
                        {pesos(p.price_now)} (-{p.discount_pct}%)
                      </td>
                      <td className="num">{m?.notified ?? 0}</td>
                      <td className="num">{m?.viewed ?? 0}</td>
                      <td className="num">{m?.saved ?? 0}</td>
                      <td className="num">{m?.redeemed ?? 0}</td>
                      <td className="num">{pesos(m?.cost ?? 0)}</td>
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
