// "Cerca de ti": estado de la detección automática y las promos del centro comercial elegido.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import * as Location from "expo-location";
import { dealText, distanceM, getMallPromos, shortDate, type Mall, type Promotion } from "../api";
import { Mascot } from "../components/Mascot";
import { COLORS, ENTER_MARGIN_M } from "../config";
import { Button, Card, Label, Pill, s } from "../ui";

type Props = {
  malls: Mall[];
  mallId: string | null;
  onSelectMall: (id: string) => void;
  tracking: boolean;
  onStartTracking: () => void;
  adultConfirmed: boolean;
  onOpenPromo: (p: Promotion) => void;
};

export function NearbyScreen({ malls, mallId, onSelectMall, tracking, onStartTracking, adultConfirmed, onOpenPromo }: Props) {
  const [promos, setPromos] = useState<Promotion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);

  // Ubicación actual (solo si ya dio permiso; no se lo pedimos aquí).
  useEffect(() => {
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      const last = await Location.getLastKnownPositionAsync();
      if (last) setHere({ lat: last.coords.latitude, lng: last.coords.longitude });
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
      if (pos) setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    })().catch(() => undefined);
  }, [tracking]);

  const ranked = useMemo(() => {
    if (!here) return malls.map((m) => ({ m, d: null as number | null }));
    return malls
      .map((m) => ({ m, d: distanceM(here.lat, here.lng, m.lat, m.lng) }))
      .sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
  }, [malls, here]);

  // Si no hay uno elegido, se toma el más cercano.
  useEffect(() => {
    if (!mallId && ranked.length) onSelectMall(ranked[0].m.id);
  }, [mallId, ranked, onSelectMall]);

  const selected = malls.find((m) => m.id === mallId) ?? null;
  const selectedDist = selected && here ? distanceM(here.lat, here.lng, selected.lat, selected.lng) : null;
  const insideSelected = selected && selectedDist != null && selectedDist <= selected.radius_m + ENTER_MARGIN_M;

  useEffect(() => {
    if (!mallId) return;
    setPromos(null);
    setError(null);
    getMallPromos(mallId)
      .then(setPromos)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [mallId]);

  const visible = (promos ?? []).filter((p) => adultConfirmed || !p.adult_only);
  const hidden = (promos?.length ?? 0) - visible.length;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
      {!tracking && (
        <Card style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: COLORS.orangeSoft, borderColor: COLORS.orangeSoft }}>
          <Mascot size={64} />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={s.h2}>Activa los avisos automáticos</Text>
            <Text style={s.body}>Te aviso de las promos cuando llegues a un centro comercial aliado, aunque el celular esté bloqueado.</Text>
            <Button label="Activar avisos" onPress={onStartTracking} />
          </View>
        </Card>
      )}
      {tracking && (
        <Card style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.green }} />
          <Text style={[s.body, { flex: 1 }]}>
            Avisos automáticos activos. Cuando pases unos minutos en un centro comercial aliado, te llega la notificación.
          </Text>
        </Card>
      )}

      <Label>Centros comerciales aliados</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {ranked.map(({ m, d }) => {
          const active = m.id === mallId;
          return (
            <Pressable
              key={m.id}
              onPress={() => onSelectMall(m.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 999,
                backgroundColor: active ? COLORS.navy : COLORS.card,
                borderWidth: 1,
                borderColor: active ? COLORS.navy : COLORS.line,
              }}
            >
              <Text style={{ color: active ? "#FFFFFF" : COLORS.navy, fontWeight: "700" }}>{m.name}</Text>
              {d != null && <Text style={{ color: active ? "#C3CDD7" : COLORS.muted, fontSize: 12 }}>{formatDistance(d)}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>

      {selected && (
        <View style={{ gap: 2 }}>
          <Text style={s.h1}>{insideSelected ? `Estás en ${selected.name}` : selected.name}</Text>
          <Text style={s.small}>
            {insideSelected
              ? "Estas son las promos de hoy en las tiendas de este centro comercial."
              : selectedDist != null
                ? `Estás a ${formatDistance(selectedDist)}. Mira las promos antes de llegar.`
                : "Promos de hoy en las tiendas de este centro comercial."}
          </Text>
        </View>
      )}

      {error && (
        <Card>
          <Text style={s.body}>No pudimos cargar las promos. Revisa tu conexión a internet.</Text>
          <Text style={s.small}>{error}</Text>
        </Card>
      )}
      {!promos && !error && <ActivityIndicator color={COLORS.orange} style={{ marginTop: 24 }} />}
      {promos && !visible.length && (
        <Card>
          <Text style={s.body}>Por ahora no hay promos vigentes aquí. Vuelve pronto: las tiendas las publican desde el panel de marcas.</Text>
        </Card>
      )}
      {visible.map((p) => (
        <Pressable key={p.id} onPress={() => onOpenPromo(p)} accessibilityRole="button">
          {({ pressed }) => (
            <Card style={[{ flexDirection: "row", gap: 12, alignItems: "center" }, pressed && { opacity: 0.7 }]}>
              <View style={{ width: 6, alignSelf: "stretch", borderRadius: 3, backgroundColor: p.stores?.color ?? COLORS.orange }} />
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
          )}
        </Pressable>
      ))}
      {hidden > 0 && <Text style={s.small}>Hay {hidden} promo(s) solo para mayores de 18. Puedes verlas desde Ajustes.</Text>}
    </ScrollView>
  );
}

function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}
