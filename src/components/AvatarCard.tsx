"use client";

import { useEffect, useMemo, useState } from "react";
import { Mascot } from "./Mascot";
import { APP_NAME, AVATAR_NAME } from "@/lib/config";
import { pesos, pts } from "@/lib/format";
import { dealText, type Promotion } from "@/lib/supabase";

const LINE_MS = 2200;

// Vendedor virtual: presenta la promo con subtítulos (sin sonido). En producción, este bloque
// se reemplaza por un video corto generado con IA a partir de los mismos datos.
export function AvatarCard({
  promo,
  storeName,
  points,
  onClose,
}: {
  promo: Promotion;
  storeName: string;
  points: number;
  onClose: () => void;
}) {
  const lines = useMemo(() => {
    const brand = promo.brands?.name ?? "";
    const hello = `¡Hola! Soy ${AVATAR_NAME}, de ${APP_NAME}. Tengo algo para ti aquí en ${storeName}.`;
    const where = promo.aisle ? " Lo encuentras en " + promo.aisle.toLowerCase() + "." : "";
    if (promo.price_before == null || promo.price_now == null) {
      const deal = dealText(promo);
      const phrase = /^-?\d+%$/.test(deal) ? `${deal.replace("-", "")} de descuento` : deal.toLowerCase();
      return [
        hello,
        `Hoy ${promo.product_name}${brand && brand !== storeName ? " de " + brand : ""}: ${phrase}.${where}`,
        ...(promo.description ? [promo.description] : []),
        "El descuento se aplica directo en la caja. ¡Aprovéchalo!",
      ];
    }
    const missing = promo.price_now - points;
    return [
      hello,
      `Hoy ${promo.product_name.toLowerCase()}${brand ? " de " + brand : ""} está con ${promo.discount_pct}% de descuento.`,
      `Antes ${pesos(promo.price_before)}, hoy ${pesos(promo.price_now)}.${where}`,
      missing <= 0
        ? "¡Y con tus puntos te lo llevas gratis!"
        : points > 0
          ? `Con tus ${pts(points)} te queda en ${pesos(missing)}.`
          : "Abre más promos y gana puntos para tu próxima compra.",
    ];
    // Los puntos se leen al empezar el video; no reinicia si cambian mientras habla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promo.id, storeName]);

  const [i, setI] = useState(0);
  const [run, setRun] = useState(0);
  const playing = i < lines.length - 1;

  useEffect(() => {
    setI(0);
  }, [promo.id, run]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setI((x) => x + 1), LINE_MS);
    return () => clearTimeout(t);
  }, [i, playing]);

  return (
    <section className="avatar" aria-live="polite" aria-label={`${AVATAR_NAME} presenta la promoción`}>
      <div className="avatar-top">
        <span>Vendedor virtual · sin sonido</span>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Cerrar presentación">
          ✕
        </button>
      </div>
      <div className="avatar-stage">
        <Mascot talking={playing} />
        <p className="bubble">{lines[i]}</p>
      </div>
      <div className="avatar-prod">
        <span className="thumb">{promo.brands?.name ?? promo.category}</span>
        <div>
          <strong>{promo.product_name}</strong>
          <span>
            {promo.price_now != null ? `Hoy ${pesos(promo.price_now)}` : storeName}
            {promo.aisle ? " · " + promo.aisle : ""}
          </span>
        </div>
        <span className="pill">{dealText(promo)}</span>
      </div>
      <div className="avatar-bar">
        <i style={{ width: `${((i + 1) / lines.length) * 100}%` }} />
      </div>
      <div className="avatar-meta">
        <span>{playing ? "Hablando · subtítulos activados" : "Presentación terminada"}</span>
        <button className="ghost-btn" type="button" onClick={() => setRun((r) => r + 1)}>
          ↻ Repetir
        </button>
      </div>
    </section>
  );
}
