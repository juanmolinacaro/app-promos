// Detalle de una promo, presentada por Vitri con subtítulos.
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { dealText, pesos, pts, recordEvent, redeemPromotion, shortDate, type Promotion } from "../api";
import { Mascot } from "../components/Mascot";
import { AVATAR_NAME, COLORS } from "../config";
import { Button, Card, Pill, s } from "../ui";

type Props = {
  promo: Promotion;
  deviceKey: string;
  points: number;
  saved: boolean;
  redeemedCode: string | null;
  adultConfirmed: boolean;
  onToggleSave: () => void;
  onPoints: (points: number, earned: number) => void;
  onRedeemed: () => void;
  onBack: () => void;
};

export function PromoScreen({ promo, deviceKey, points, saved, redeemedCode, adultConfirmed, onToggleSave, onPoints, onRedeemed, onBack }: Props) {
  const brand = promo.brands?.name ?? promo.stores?.name ?? "Esta tienda";
  const lines = useMemo(() => vitriLines(promo, brand), [promo, brand]);
  const [line, setLine] = useState(0);
  const [run, setRun] = useState(0);
  const [talking, setTalking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(redeemedCode);
  const blocked = promo.adult_only && !adultConfirmed;

  // Subtítulos: una frase cada 2,6 segundos.
  useEffect(() => {
    setLine(0);
    setTalking(true);
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      if (i >= lines.length) {
        setTalking(false);
        clearInterval(t);
      } else setLine(i);
    }, 2600);
    return () => clearInterval(t);
  }, [lines, run]);

  // Ver la promo suma puntos (una vez al día por promo).
  useEffect(() => {
    if (blocked) return;
    recordEvent(deviceKey, promo.id, "viewed")
      .then((r) => onPoints(r.points, r.earned))
      .catch(() => undefined);
    // Solo al abrir la promo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promo.id]);

  const replay = () => setRun((r) => r + 1);

  const redeem = () => {
    if (promo.price_now == null) return;
    const use = Math.min(points, promo.price_now);
    Alert.alert(
      "Pagar con tus puntos",
      `Vas a usar ${pts(use)}. En la caja pagas ${pesos(promo.price_now - use)}.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Usar puntos",
          onPress: async () => {
            setBusy(true);
            try {
              const r = await redeemPromotion(deviceKey, promo.id);
              setCode(r.code);
              onPoints(r.points, 0);
              onRedeemed();
            } catch (e) {
              Alert.alert("No se pudo canjear", e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <Pressable onPress={onBack} accessibilityRole="button" style={{ paddingVertical: 6 }}>
        <Text style={{ color: COLORS.orangeDark, fontWeight: "700", fontSize: 16 }}>← Volver</Text>
      </Pressable>

      {blocked ? (
        <Card>
          <Text style={s.h2}>Promo solo para mayores de 18 años</Text>
          <Text style={s.body}>Si eres mayor de edad, actívalo en Ajustes para verla.</Text>
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            <Mascot size={92} talking={talking} />
            <View style={{ flex: 1, backgroundColor: COLORS.navy, borderRadius: 18, borderBottomLeftRadius: 4, padding: 14, minHeight: 86, justifyContent: "center" }}>
              <Text style={{ color: "#FFFFFF", fontSize: 16, lineHeight: 22, fontWeight: "600" }} accessibilityLiveRegion="polite">
                {lines[line]}
              </Text>
              <Pressable onPress={replay} accessibilityRole="button" style={{ marginTop: 8 }}>
                <Text style={{ color: "#FFB38A", fontWeight: "700" }}>↻ Repetir</Text>
              </Pressable>
            </View>
          </View>

          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={[s.h1, { flex: 1 }]}>{brand}</Text>
              <Pill label={dealText(promo)} />
            </View>
            <Text style={[s.body, { fontSize: 17, color: COLORS.navy, fontWeight: "600" }]}>{promo.product_name}</Text>
            {promo.price_before != null && promo.price_now != null && (
              <Text style={s.body}>
                Antes <Text style={{ textDecorationLine: "line-through" }}>{pesos(promo.price_before)}</Text> · Hoy{" "}
                <Text style={{ fontWeight: "800", color: COLORS.navy }}>{pesos(promo.price_now)}</Text>
              </Text>
            )}
            {promo.description ? <Text style={s.body}>{promo.description}</Text> : null}
            <Text style={s.small}>
              📍 {promo.stores?.name}
              {promo.aisle ? ` · ${promo.aisle}` : ""} · Válida hasta el {shortDate(promo.ends_at)}
            </Text>
          </Card>

          {code ? (
            <Card style={{ alignItems: "center", backgroundColor: COLORS.orangeSoft, borderColor: COLORS.orangeSoft }}>
              <Text style={s.small}>Muestra este código en la caja</Text>
              <Text style={{ fontSize: 34, fontWeight: "900", color: COLORS.navy, letterSpacing: 2 }}>{code}</Text>
            </Card>
          ) : promo.price_now != null ? (
            <Button
              label={points > 0 ? `Pagar con mis puntos (${pts(Math.min(points, promo.price_now))})` : "Aún no tienes puntos para usar aquí"}
              onPress={redeem}
              disabled={busy || points <= 0}
            />
          ) : (
            <Card>
              <Text style={s.body}>El descuento se aplica directo en la caja de {promo.stores?.name}. No necesitas código.</Text>
            </Card>
          )}
          <Button label={saved ? "★ Guardada en Mis promos" : "☆ Guardar para después"} kind="ghost" onPress={onToggleSave} />
        </>
      )}
    </ScrollView>
  );
}

function vitriLines(p: Promotion, brand: string): string[] {
  const deal = dealText(p);
  const lines = [`¡Hola! Soy ${AVATAR_NAME}. Te tengo una promo aquí cerca.`];
  const dealPhrase = /^\d+%$/.test(deal) || /^-\d+%$/.test(deal) ? `${deal.replace("-", "")} de descuento` : deal.toLowerCase();
  lines.push(`En ${p.stores?.name ?? brand}: ${p.product_name}, ${dealPhrase}.`);
  if (p.price_before != null && p.price_now != null) lines.push(`Antes ${pesos(p.price_before)}, hoy ${pesos(p.price_now)}.`);
  if (p.description) lines.push(p.description);
  lines.push(p.aisle ? `Lo encuentras en ${p.aisle.toLowerCase()}. ¡Aprovéchala!` : `Es válida hasta el ${shortDate(p.ends_at)}. ¡Aprovéchala!`);
  return lines;
}
