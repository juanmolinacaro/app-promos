// "Mis promos": promos guardadas y códigos de canje.
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { dealText, getPromosById, pesos, pts, shortDate, type Promotion, type Redemption } from "../api";
import { COLORS } from "../config";
import { Card, Label, Pill, s } from "../ui";

type Props = {
  saved: string[];
  redemptions: Redemption[];
  onOpenPromo: (p: Promotion) => void;
};

export function MineScreen({ saved, redemptions, onOpenPromo }: Props) {
  const [promos, setPromos] = useState<Promotion[] | null>(null);

  useEffect(() => {
    getPromosById(saved)
      .then(setPromos)
      .catch(() => setPromos([]));
  }, [saved]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
      <Text style={s.h1}>Mis promos</Text>
      <Label>Guardadas</Label>
      {!saved.length && <Text style={s.body}>Aún no has guardado promos. Toca “Guardar para después” en cualquier promo.</Text>}
      {saved.length > 0 && promos && promos.length === 0 && <Text style={s.body}>Las promos que guardaste ya vencieron.</Text>}
      {(promos ?? []).map((p) => (
        <Pressable key={p.id} onPress={() => onOpenPromo(p)} accessibilityRole="button">
          <Card style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.h2}>{p.brands?.name ?? p.stores?.name}</Text>
              <Text style={s.body} numberOfLines={2}>
                {p.product_name}
              </Text>
              <Text style={s.small}>
                {p.stores?.name} · hasta el {shortDate(p.ends_at)}
              </Text>
            </View>
            <Pill label={dealText(p)} />
          </Card>
        </Pressable>
      ))}

      <Label>Códigos para la caja</Label>
      {!redemptions.length && <Text style={s.body}>Cuando pagues con tus puntos, aquí verás el código para mostrar en la caja.</Text>}
      {redemptions.map((r) => (
        <Card key={r.code} style={{ gap: 4 }}>
          <Text style={{ fontSize: 26, fontWeight: "900", color: COLORS.navy, letterSpacing: 2 }}>{r.code}</Text>
          <Text style={s.body}>
            {r.product_name} · {r.store_name}
          </Text>
          <Text style={s.small}>
            Usaste {pts(r.points_used)} · pagas {pesos(r.amount_to_pay)} en la caja
          </Text>
        </Card>
      ))}
    </ScrollView>
  );
}
