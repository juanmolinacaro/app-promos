"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvatarCard } from "@/components/AvatarCard";
import {
  APP_NAME,
  AVATAR_NAME,
  CATEGORIES,
  DEMO_DWELL_SECONDS,
  DEMO_SPOTS,
  DWELL_SECONDS_MALL,
  DWELL_SECONDS_STORE,
  MAX_NOTIFICATIONS_PER_DAY,
  WITHDRAW_MIN_POINTS,
} from "@/lib/config";
import { getDeviceKey, readJSON, writeJSON } from "@/lib/device";
import { errorMessage, pesos, pts } from "@/lib/format";
import { dealText, supabase, type Place, type Promotion, type Shopper } from "@/lib/supabase";

type Tab = "cerca" | "mis" | "ajustes";
type Mode = "demo" | "real";
type Store = { id: string; name: string; color: string; mall_id: string | null };
type Banner = { title: string; body: string; storeId: string | null };
// Enlace de simulación: /app?lugar=eafit muestra la app como si la persona estuviera en ese lugar.
type Forced = { id: string; name: string; lat: number; lng: number };

const today = () => new Date().toISOString().slice(0, 10);

export default function ShopperApp() {
  const [deviceKey, setDeviceKey] = useState<string | null>(null);
  const [shopper, setShopper] = useState<Shopper | null>(null);
  const [tab, setTab] = useState<Tab>("cerca");
  const [mode, setMode] = useState<Mode>("demo");
  const [demoSpot, setDemoSpot] = useState<string>("fuera");
  const [forced, setForced] = useState<Forced | null>(null);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [openStoreId, setOpenStoreId] = useState<string | null>(null);
  const [avatarPromoId, setAvatarPromoId] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [cats, setCats] = useState<string[]>([...CATEGORIES]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const zoneSince = useRef<Record<string, number>>({});
  const lastQuery = useRef<{ lat: number; lng: number; t: number } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Inicio: llave del dispositivo, saldo y preferencias
  useEffect(() => {
    const key = getDeviceKey();
    setDeviceKey(key);
    setSaved(readJSON<string[]>("app-promos:saved", []));
    setCats(readJSON<string[]>("app-promos:cats", [...CATEGORIES]));
    setMode(readJSON<Mode>("app-promos:mode", "demo"));
    const lugar = new URLSearchParams(window.location.search).get("lugar")?.trim();
    if (lugar) {
      const q = supabase().from("malls").select("id,name,lat,lng").limit(1);
      const byId = /^[0-9a-f-]{36}$/i.test(lugar);
      (byId ? q.eq("id", lugar) : q.ilike("name", `%${lugar.replace(/[%_,()]/g, "")}%`)).then(({ data }) => {
        const m = (data ?? [])[0] as Forced | undefined;
        if (m) setForced(m);
        else setError("No encontramos ese lugar de simulación.");
      });
    }
    supabase()
      .rpc("get_shopper", { p_device_key: key })
      .then(({ data, error }) => {
        if (error) setError(errorMessage(error));
        else setShopper(data as Shopper);
      });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  const refreshShopper = useCallback(async () => {
    if (!deviceKey) return;
    const { data, error } = await supabase().rpc("get_shopper", { p_device_key: deviceKey });
    if (!error) setShopper(data as Shopper);
  }, [deviceKey]);

  // Reloj para medir la permanencia en cada zona
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Ubicación: modo demo o GPS real del navegador
  useEffect(() => {
    if (forced) {
      setPosition({ lat: forced.lat, lng: forced.lng });
      setGeoError(null);
      return;
    }
    writeJSON("app-promos:mode", mode);
    if (mode === "demo") {
      const spot = DEMO_SPOTS.find((s) => s.id === demoSpot) ?? DEMO_SPOTS[0];
      setPosition({ lat: spot.lat, lng: spot.lng });
      setGeoError(null);
      return;
    }
    if (!("geolocation" in navigator)) {
      setGeoError("Este navegador no permite usar la ubicación.");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setGeoError(null);
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      (e) =>
        setGeoError(
          e.code === e.PERMISSION_DENIED
            ? "No diste permiso de ubicación. Actívalo en el navegador o usa el modo demo."
            : "No pudimos leer tu ubicación. Intenta al aire libre o usa el modo demo.",
        ),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [mode, demoSpot, forced]);

  // Lugares cercanos (se consulta al moverse más de 15 m o cada 20 s)
  useEffect(() => {
    if (!position) return;
    const last = lastQuery.current;
    const moved = last ? Math.hypot((position.lat - last.lat) * 111000, (position.lng - last.lng) * 111000) : Infinity;
    if (mode === "real" && !forced && last && moved < 15 && Date.now() - last.t < 20000) return;
    lastQuery.current = { ...position, t: Date.now() };
    supabase()
      .rpc("places_near", { p_lat: position.lat, p_lng: position.lng, p_max_m: 3000 })
      .then(({ data, error }) => {
        if (error) setError(errorMessage(error));
        else setPlaces((data ?? []) as Place[]);
      });
  }, [position, mode, forced]);

  const mall = places.find((p) => p.kind === "mall" && p.inside) ?? null;
  // En la simulación de un lugar no se elige una tienda puntual: se muestran todas las del lugar.
  const storeHere = forced
    ? null
    : (places.filter((p) => p.kind === "store" && p.inside).sort((a, b) => a.distance_m - b.distance_m)[0] ?? null);
  const nearestMall = places.find((p) => p.kind === "mall") ?? null;

  // Almacenes y promos del centro comercial donde está la persona
  const mallId = (mall ?? nearestMall)?.id ?? null;
  useEffect(() => {
    if (!mallId) return;
    const db = supabase();
    (async () => {
      const { data: st, error: e1 } = await db.from("stores").select("id,name,color,mall_id").eq("mall_id", mallId);
      if (e1) return setError(errorMessage(e1));
      setStores((st ?? []) as Store[]);
      const ids = (st ?? []).map((s) => s.id);
      if (!ids.length) return setPromos([]);
      const { data: pr, error: e2 } = await db
        .from("promotions")
        .select("*, brands(name), stores(name,color)")
        .in("store_id", ids)
        .order("discount_pct", { ascending: false });
      if (e2) return setError(errorMessage(e2));
      setPromos((pr ?? []) as Promotion[]);
    })();
  }, [mallId]);

  // Promos guardadas (se cargan aunque la persona ya no esté en el centro comercial)
  const [savedPromos, setSavedPromos] = useState<Promotion[]>([]);
  useEffect(() => {
    if (tab !== "mis" || !saved.length) return setSavedPromos([]);
    supabase()
      .from("promotions")
      .select("*, brands(name), stores(name,color)")
      .in("id", saved)
      .then(({ data }) => setSavedPromos((data ?? []) as Promotion[]));
  }, [tab, saved]);

  const adult = shopper?.adult_confirmed ?? false;
  const visible = useMemo(
    () =>
      promos.filter(
        (p) =>
          (forced || cats.includes(p.category) || !(CATEGORIES as readonly string[]).includes(p.category)) &&
          (!p.adult_only || adult),
      ),
    [promos, cats, adult, forced],
  );
  const redeemedIds = new Set((shopper?.redemptions ?? []).map((r) => r.promotion_id));
  const promosOf = (storeId: string) => visible.filter((p) => p.store_id === storeId);

  const recordEvent = useCallback(
    async (promotionId: string, kind: "notified" | "viewed" | "saved") => {
      if (!deviceKey) return;
      const { data, error } = await supabase().rpc("record_event", {
        p_device_key: deviceKey,
        p_promotion_id: promotionId,
        p_kind: kind,
      });
      if (error) return;
      const res = data as { points: number; earned: number };
      setShopper((s) => (s ? { ...s, points: res.points } : s));
      if (res.earned > 0) showToast(`Ganaste ${res.earned} puntos por ver la promo`);
    },
    [deviceKey, showToast],
  );

  // Avisos por permanencia: centro comercial y luego almacén
  const notify = useCallback(
    async (zoneKey: string, b: Banner, promoId?: string) => {
      const log = readJSON<Record<string, string[]>>("app-promos:notified", {});
      const day = log[today()] ?? [];
      if (day.includes(zoneKey) || day.length >= MAX_NOTIFICATIONS_PER_DAY) return;
      writeJSON("app-promos:notified", { [today()]: [...day, zoneKey] });
      setBanner(b);
      if (promoId) recordEvent(promoId, "notified");
      try {
        if (document.hidden && "Notification" in window && Notification.permission === "granted") {
          const reg = await navigator.serviceWorker?.getRegistration();
          reg?.showNotification(b.title, { body: b.body, tag: zoneKey });
        }
      } catch {
        /* notificación del sistema no disponible */
      }
    },
    [recordEvent],
  );

  useEffect(() => {
    const active = [mall?.id, storeHere?.id].filter(Boolean) as string[];
    for (const k of Object.keys(zoneSince.current)) if (!active.includes(k)) delete zoneSince.current[k];
    for (const k of active) zoneSince.current[k] ??= Date.now();

    const elapsed = (id: string) => (now - (zoneSince.current[id] ?? now)) / 1000;
    const need = (real: number) => (mode === "demo" || forced ? DEMO_DWELL_SECONDS : real);

    if (mall && elapsed(mall.id) >= need(DWELL_SECONDS_MALL) && !storeHere) {
      const n = visible.length;
      const k = new Set(visible.map((p) => p.store_id)).size;
      if (n > 0) notify("mall:" + mall.id, { title: `Estás en ${mall.name}`, body: `${n} promos hoy en ${k} almacenes. Toca para verlas.`, storeId: null });
    }
    if (storeHere && elapsed(storeHere.id) >= need(DWELL_SECONDS_STORE)) {
      const top = promosOf(storeHere.id)[0];
      if (top) {
        notify(
          "store:" + storeHere.id,
          {
            title: `${AVATAR_NAME[0].toUpperCase() + AVATAR_NAME.slice(1)} tiene una oferta para ti en ${storeHere.name}`,
            body: `${top.brands?.name ?? top.product_name}: ${dealText(top)} hoy. Toca para verla.`,
            storeId: storeHere.id,
          },
          top.id,
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, mall?.id, storeHere?.id, visible.length]);

  const openStore = (storeId: string, promoId?: string) => {
    setTab("cerca");
    setOpenStoreId(storeId);
    const first = promoId ?? promosOf(storeId)[0]?.id ?? null;
    setAvatarPromoId(first);
    if (first) recordEvent(first, "viewed");
  };

  const toggleSave = (p: Promotion) => {
    const next = saved.includes(p.id) ? saved.filter((x) => x !== p.id) : [...saved, p.id];
    setSaved(next);
    writeJSON("app-promos:saved", next);
    if (!saved.includes(p.id)) {
      recordEvent(p.id, "saved");
      showToast("Guardada en Mis promos");
    }
  };

  const redeem = async (p: Promotion) => {
    if (!deviceKey) return;
    const { error } = await supabase().rpc("redeem_promotion", { p_device_key: deviceKey, p_promotion_id: p.id });
    if (error) return showToast(errorMessage(error));
    await refreshShopper();
    setTab("mis");
    showToast("Canje listo: muestra el código en caja");
  };

  const setAdult = async (value: boolean) => {
    if (!deviceKey) return;
    const { error } = await supabase().rpc("set_adult", { p_device_key: deviceKey, p_value: value });
    if (error) return showToast(errorMessage(error));
    setShopper((s) => (s ? { ...s, adult_confirmed: value } : s));
  };

  const toggleCat = (c: string) => {
    const next = cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c];
    setCats(next);
    writeJSON("app-promos:cats", next);
  };

  const points = shopper?.points ?? 0;
  const openStore_ = stores.find((s) => s.id === openStoreId) ?? null;
  const avatarPromo = promos.find((p) => p.id === avatarPromoId) ?? null;

  // Sugerencia de compra con puntos en el almacén abierto
  const suggestion = useMemo(() => {
    if (!openStoreId || points <= 0) return null;
    const list = visible.filter(
      (p): p is Promotion & { price_now: number } => p.store_id === openStoreId && !redeemedIds.has(p.id) && p.price_now != null,
    );
    const free = list.filter((p) => p.price_now <= points).sort((a, b) => b.price_now - a.price_now);
    if (free.length) return { promo: free[0], free: true };
    const cheapest = [...list].sort((a, b) => a.price_now - b.price_now)[0];
    return cheapest ? { promo: cheapest, free: false } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openStoreId, points, visible, shopper?.redemptions]);

  return (
    <div className="shell">
      <header className="appbar">
        <a className="logo" href="/">
          {APP_NAME}
        </a>
        <span className="wallet" aria-label="Tus puntos">
          {pts(points)}
        </span>
      </header>

      {banner && (
        <button
          type="button"
          className="banner"
          onClick={() => {
            if (banner.storeId) openStore(banner.storeId);
            else {
              setTab("cerca");
              setOpenStoreId(null);
            }
            setBanner(null);
          }}
        >
          <span className="banner-icon" aria-hidden="true">
            {APP_NAME[0]}
          </span>
          <span>
            <strong>{banner.title}</strong>
            <small>{banner.body}</small>
          </span>
        </button>
      )}

      <main className="view">
        {error && <p className="alert">{error}</p>}

        {tab === "cerca" && !openStore_ && (
          <>
            <section className="card where">
              <span className={"pulse" + (mall ? " on" : "")} aria-hidden="true" />
              <div>
                <h2>{storeHere ? `Estás en ${storeHere.name}` : mall ? mall.name : "Sin zona activa"}</h2>
                <p>
                  {mall
                    ? `${visible.length} promos hoy en este lugar`
                    : nearestMall
                      ? `El centro comercial aliado más cercano está a ${nearestMall.distance_m.toLocaleString("es-CO")} m`
                      : "Te avisamos cuando estés en un lugar aliado."}
                </p>
              </div>
            </section>

            {forced && (
              <section className="card">
                <span className="label">Simulación · {forced.name}</span>
                <p className="note">
                  Así ve la app un estudiante que llega a este lugar. El aviso de {AVATAR_NAME} aparece arriba a los {DEMO_DWELL_SECONDS} segundos.
                  Las promos de este lugar son ejemplos para la demostración.
                </p>
              </section>
            )}
            {mode === "demo" && !forced && (
              <section className="card">
                <span className="label">Modo demo · simula dónde estás</span>
                <div className="chips wrap">
                  {DEMO_SPOTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="chip"
                      aria-pressed={demoSpot === s.id}
                      onClick={() => setDemoSpot(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <p className="note">En modo demo el aviso llega a los {DEMO_DWELL_SECONDS} segundos. En la vida real, a los 2 o 3 minutos.</p>
              </section>
            )}
            {geoError && <p className="alert">{geoError}</p>}

            {visible.length > 0 && (
              <>
                <span className="label">{mall ? "Marcas con promo aquí" : `Marcas con promo en ${nearestMall?.name ?? "centros comerciales aliados"}`}</span>
                {visible.map((p) => (
                  <button key={p.id} type="button" className="store" onClick={() => openStore(p.store_id, p.id)}>
                    <span className="store-ico" style={{ background: p.stores?.color ?? "#d9480f" }}>
                      {(p.brands?.name ?? p.product_name)[0]}
                    </span>
                    <span className="store-txt">
                      <strong>{p.brands?.name ?? p.product_name}</strong>
                      <small>
                        {p.product_name} · {p.stores?.name}
                      </small>
                    </span>
                    <span className="pill">{dealText(p)}</span>
                  </button>
                ))}
              </>
            )}

            {mall ? (
              <>
                <span className="label">Almacenes con promo aquí</span>
                {stores
                  .map((s) => ({ s, list: promosOf(s.id) }))
                  .filter((x) => x.list.length)
                  .map(({ s, list }) => (
                    <button key={s.id} type="button" className="store" onClick={() => openStore(s.id)}>
                      <span className="store-ico" style={{ background: s.color }}>
                        {s.name[0]}
                      </span>
                      <span className="store-txt">
                        <strong>{s.name}</strong>
                        <small>
                          {list.length} {list.length === 1 ? "promo" : "promos"}
                          {storeHere?.id === s.id ? " · estás aquí" : ""}
                        </small>
                      </span>
                      <span className="pill">{bestDeal(list)}</span>
                    </button>
                  ))}
              </>
            ) : (
              <section className="card">
                <span className="label">Así funciona</span>
                <p className="body-sm">
                  Cuando llevas unos minutos en un centro comercial o almacén aliado, te avisamos de las promociones de ese
                  lugar. Ganas puntos por cada promo que ves y los usas ahí mismo para comprar.
                </p>
              </section>
            )}
          </>
        )}

        {tab === "cerca" && openStore_ && (
          <>
            <button className="back" type="button" onClick={() => setOpenStoreId(null)}>
              ‹ {mall?.name ?? "Volver"}
            </button>
            {avatarPromo && (
              <AvatarCard promo={avatarPromo} storeName={openStore_.name} points={points} onClose={() => setAvatarPromoId(null)} />
            )}
            {suggestion && (
              <section className="points-card">
                <span className="label ok">✦ Compra con tus puntos · sugerido para ti</span>
                <p>
                  Tienes <b>{pts(points)}</b>.{" "}
                  {suggestion.free
                    ? "Te alcanzan para llevarte gratis:"
                    : `Con ellos este producto te queda en ${pesos(suggestion.promo.price_now - points)}:`}
                </p>
                <PromoRow promo={suggestion.promo} />
                <button type="button" className="btn ok" onClick={() => redeem(suggestion.promo)}>
                  {suggestion.free ? `Canjear ${pts(suggestion.promo.price_now)}` : "Usar mis puntos"}
                </button>
                <p className="note">Lo elegimos según tus puntos, tus categorías y el almacén donde estás. El canje lo paga la marca.</p>
              </section>
            )}
            <section className="hero" style={{ background: openStore_.color }}>
              <span className="label light">{storeHere?.id === openStore_.id ? "Estás dentro" : "En " + (mall?.name ?? "")}</span>
              <h2>{openStore_.name}</h2>
              <p>Descuentos de hoy, aplicados automáticamente en la caja.</p>
            </section>
            {promosOf(openStore_.id).map((p) => (
              <PromoRow
                key={p.id}
                promo={p}
                action={
                  <div className="row-actions">
                    <button
                      type="button"
                      className="small-btn"
                      onClick={() => {
                        setAvatarPromoId(p.id);
                        recordEvent(p.id, "viewed");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Ver
                    </button>
                    <button type="button" className="small-btn" aria-pressed={saved.includes(p.id)} onClick={() => toggleSave(p)}>
                      {saved.includes(p.id) ? "Guardada" : "Guardar"}
                    </button>
                  </div>
                }
              />
            ))}
            {!adult && promos.some((p) => p.store_id === openStore_.id && p.adult_only) && (
              <p className="note box">Las promociones de licores solo se muestran a mayores de 18 años. Puedes confirmarlo en Ajustes.</p>
            )}
          </>
        )}

        {tab === "mis" && (
          <>
            {(shopper?.redemptions ?? []).length > 0 && <span className="label">Canjes listos para pagar</span>}
            {(shopper?.redemptions ?? []).map((r) => (
              <div className="code" key={r.code}>
                <small>
                  Muestra este código en caja · {r.product_name} · {r.store_name}
                </small>
                <strong>{r.code}</strong>
                <small>
                  {r.amount_to_pay > 0
                    ? `Usaste ${pts(r.points_used)}. Pagas ${pesos(r.amount_to_pay)}.`
                    : `Pagado con ${pts(r.points_used)}. Te lo llevas gratis.`}
                </small>
              </div>
            ))}
            {savedPromos.length > 0 && <span className="label">Guardadas</span>}
            {savedPromos.map((p) => (
              <PromoRow key={p.id} promo={p} showStore />
            ))}
            {(shopper?.redemptions ?? []).length === 0 && savedPromos.length === 0 && (
              <p className="empty">
                Aún no tienes promos guardadas ni canjes.
                <br />
                Cuando estés en un almacén, toca “Guardar” o canjea tus puntos.
              </p>
            )}
            <section className="card">
              <span className="label">Tus puntos</span>
              <p className="big-num">{pts(points)}</p>
              <p className="note">
                1 punto = $1. Úsalos en las promos del lugar donde estés, o retíralos a Nequi desde {pts(WITHDRAW_MIN_POINTS)} (próximamente).
              </p>
            </section>
          </>
        )}

        {tab === "ajustes" && (
          <>
            <section className="card">
              <span className="label">Ubicación</span>
              <div className="chips wrap">
                <button type="button" className="chip" aria-pressed={mode === "real"} onClick={() => setMode("real")}>
                  Usar mi ubicación real
                </button>
                <button type="button" className="chip" aria-pressed={mode === "demo"} onClick={() => setMode("demo")}>
                  Modo demo
                </button>
              </div>
              <p className="note">
                Solo usamos tu ubicación para saber si estás en un lugar aliado. No vendemos tus datos personales.
              </p>
            </section>
            <section className="card">
              <span className="label">Avisos</span>
              <p className="note">Máximo {MAX_NOTIFICATIONS_PER_DAY} avisos por día.</p>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  if (!("Notification" in window)) return showToast("Este navegador no permite notificaciones.");
                  const r = await Notification.requestPermission();
                  showToast(r === "granted" ? "Notificaciones activadas" : "No se activaron las notificaciones");
                }}
              >
                Activar notificaciones
              </button>
            </section>
            <section className="card">
              <span className="label">Qué promos quieres recibir</span>
              <div className="chips wrap">
                {CATEGORIES.map((c) => (
                  <button key={c} type="button" className="chip" aria-pressed={cats.includes(c)} onClick={() => toggleCat(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </section>
            <section className="card">
              <label className="toggle">
                <span>Confirmo que soy mayor de 18 años</span>
                <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              </label>
              <p className="note">Sin esta confirmación, la app nunca muestra promociones de licores.</p>
            </section>
          </>
        )}
      </main>

      <nav className="tabs" aria-label="Secciones">
        {(
          [
            ["cerca", "Cerca de ti"],
            ["mis", "Mis promos"],
            ["ajustes", "Ajustes"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function PromoRow({ promo, action, showStore }: { promo: Promotion; action?: React.ReactNode; showStore?: boolean }) {
  return (
    <div className="prod">
      <span className="thumb" style={{ background: promo.stores?.color ?? "#d9480f" }}>
        {promo.brands?.name ?? promo.category}
      </span>
      <div className="prod-txt">
        <strong>{promo.product_name}</strong>
        <small>
          {promo.brands?.name}
          {promo.aisle ? " · " + promo.aisle : ""}
          {showStore && promo.stores ? " · " + promo.stores.name : ""}
        </small>
        <span className="price">
          {promo.price_before != null && promo.price_now != null ? (
            <>
              <s>{pesos(promo.price_before)}</s> <b>{pesos(promo.price_now)}</b>{" "}
            </>
          ) : null}
          <span className="pill soft">{dealText(promo)}</span>
        </span>
      </div>
      {action}
    </div>
  );
}

// Mejor oferta de un almacén para mostrar en la lista: "Hasta 30%" o la etiqueta de la promo.
function bestDeal(list: Promotion[]): string {
  const pcts = list.map((p) => p.discount_pct).filter((n): n is number => n != null);
  if (list.length === 1) return dealText(list[0]);
  return pcts.length ? `Hasta ${Math.max(...pcts)}%` : dealText(list[0]);
}
