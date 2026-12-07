import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, BackHandler, Linking, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { getPromosById, getShopper, pts, recordEvent, setAdult, type Mall, type Promotion, type Shopper } from "./src/api";
import { COLORS } from "./src/config";
import { MineScreen } from "./src/screens/MineScreen";
import { NearbyScreen } from "./src/screens/NearbyScreen";
import { PromoScreen } from "./src/screens/PromoScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { getDeviceKey, getPendingOpen, getSaved, getTrackingWanted, setPendingOpen, setSaved as storeSaved } from "./src/storage";
import { isTracking, loadMalls, startTracking, stopTracking, type StartResult } from "./src/tracker";

type Tab = "cerca" | "mis" | "ajustes";

export default function App() {
  const [deviceKey, setDeviceKey] = useState<string | null>(null);
  const [shopper, setShopper] = useState<Shopper>({ points: 0, adult_confirmed: false, redemptions: [] });
  const [saved, setSaved] = useState<string[]>([]);
  const [malls, setMalls] = useState<Mall[]>([]);
  const [mallsError, setMallsError] = useState(false);
  const [mallId, setMallId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("cerca");
  const [promo, setPromo] = useState<Promotion | null>(null);
  const [tracking, setTracking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const refreshShopper = useCallback(async (key: string) => {
    try {
      setShopper(await getShopper(key));
    } catch {
      // Sin internet: se mantiene lo último que se mostró.
    }
  }, []);

  // Centros comerciales y supermercados aliados (se reintenta al volver a la app si falló).
  const reloadMalls = useCallback(async () => {
    try {
      const list = await loadMalls(true);
      setMalls(list);
      setMallsError(false);
    } catch {
      setMallsError(true);
    }
  }, []);

  // Tocar la notificación abre la promo destacada de ese lugar.
  const openFromNotification = useCallback(async (data: Record<string, unknown> | undefined) => {
    const mId = typeof data?.mallId === "string" ? data.mallId : null;
    const pId = typeof data?.promoId === "string" ? data.promoId : null;
    await setPendingOpen(null);
    if (mId) setMallId(mId);
    setTab("cerca");
    if (!pId) return;
    const [p] = await getPromosById([pId]).catch(() => [] as Promotion[]);
    if (p) setPromo(p);
    const key = await getDeviceKey();
    recordEvent(key, pId, "notified").catch(() => undefined);
  }, []);

  // Si el aviso ya llegó (hace menos de 30 minutos) y la persona abre la app, se muestra su promo.
  // Funciona aunque Android no le entregue a la app el toque en la notificación.
  const openPendingIfDue = useCallback(async () => {
    const pending = await getPendingOpen();
    if (!pending) return;
    const now = Date.now();
    if (now < pending.fireAt) return;
    if (now - pending.fireAt > 30 * 60 * 1000) return setPendingOpen(null);
    await openFromNotification({ mallId: pending.mallId, promoId: pending.promoId });
  }, [openFromNotification]);

  // Arranque: llave anónima, puntos, centros comerciales y estado de la detección.
  useEffect(() => {
    (async () => {
      const key = await getDeviceKey();
      setDeviceKey(key);
      setSaved(await getSaved());
      refreshShopper(key);
      reloadMalls();
      openPendingIfDue();
      let on = await isTracking();
      // Si la persona la había activado y el servicio se detuvo (por ejemplo al reiniciar el celular), se vuelve a encender.
      if (!on && (await getTrackingWanted())) on = (await startTracking()).ok;
      setTracking(on);
    })();
  }, [refreshShopper, reloadMalls, openPendingIfDue]);

  // Al volver a la app: puntos, detección, lugares (si fallaron) y el aviso que acaba de llegar.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") return;
      isTracking().then(setTracking);
      if (deviceKey) refreshShopper(deviceKey);
      if (!malls.length) reloadMalls();
      openPendingIfDue();
    });
    return () => sub.remove();
  }, [deviceKey, refreshShopper, malls.length, reloadMalls, openPendingIfDue]);

  useEffect(() => {
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      openFromNotification(last.notification.request.content.data as Record<string, unknown>);
      Notifications.clearLastNotificationResponse();
    }
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      openFromNotification(resp.notification.request.content.data as Record<string, unknown>);
    });
    return () => sub.remove();
  }, [openFromNotification]);

  // Botón atrás de Android: cierra la promo abierta.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (promo) {
        setPromo(null);
        return true;
      }
      if (tab !== "cerca") {
        setTab("cerca");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [promo, tab]);

  const explainFailure = (r: StartResult) => {
    if (r.ok) return;
    const msgs: Record<string, string> = {
      location: "Sin permiso de ubicación no podemos saber cuándo llegas al centro comercial. Puedes darlo en los ajustes del celular.",
      notifications: "Sin permiso de notificaciones no podemos avisarte de las promos. Puedes darlo en los ajustes del celular.",
      gps: "Enciende la ubicación (GPS) del celular y vuelve a intentarlo.",
      error: `No se pudo activar: ${r.message ?? "error desconocido"}`,
    };
    Alert.alert("No se activaron los avisos", msgs[r.reason], [
      { text: "Cerrar", style: "cancel" },
      ...(r.reason === "location" || r.reason === "notifications" ? [{ text: "Abrir ajustes", onPress: () => Linking.openSettings() }] : []),
    ]);
  };

  const askStartTracking = () => {
    Alert.alert(
      "Avisos automáticos",
      "Te vamos a pedir dos permisos: ubicación (mientras usas la app) y notificaciones. Con eso Vitrinia detecta cuando llegas a un centro comercial o supermercado aliado y te avisa de sus promos, incluso con el celular bloqueado.",
      [
        { text: "Ahora no", style: "cancel" },
        {
          text: "Continuar",
          onPress: async () => {
            const r = await startTracking();
            setTracking(r.ok);
            if (r.ok) showToast("¡Listo! Te avisaré cuando llegues a un lugar aliado.");
            else explainFailure(r);
          },
        },
      ],
    );
  };

  const toggleTracking = async (on: boolean) => {
    if (on) return askStartTracking();
    await stopTracking();
    setTracking(false);
    showToast("Avisos automáticos desactivados.");
  };

  const toggleSave = (id: string) => {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved];
    setSaved(next);
    storeSaved(next);
    if (!saved.includes(id) && deviceKey) recordEvent(deviceKey, id, "saved").catch(() => undefined);
  };

  const toggleAdult = async (on: boolean) => {
    if (!deviceKey) return;
    setShopper((s) => ({ ...s, adult_confirmed: on }));
    setAdult(deviceKey, on).catch(() => showToast("No se pudo guardar. Revisa tu conexión."));
  };

  const redeemedCode = promo ? (shopper.redemptions.find((r) => r.promotion_id === promo.id)?.code ?? null) : null;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={["top", "bottom"]}>
        <StatusBar style="dark" />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ fontSize: 24, fontWeight: "900", color: COLORS.navy }}>
            Vitrin<Text style={{ color: COLORS.orange }}>ia</Text>
          </Text>
          <Pressable onPress={() => setTab("ajustes")} accessibilityRole="button" accessibilityLabel={`Tienes ${pts(shopper.points)}`}>
            <View style={{ backgroundColor: COLORS.navy, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>⭐ {pts(shopper.points)}</Text>
            </View>
          </Pressable>
        </View>

        <View style={{ flex: 1 }}>
          {promo && deviceKey ? (
            <PromoScreen
              key={promo.id}
              promo={promo}
              deviceKey={deviceKey}
              points={shopper.points}
              saved={saved.includes(promo.id)}
              redeemedCode={redeemedCode}
              adultConfirmed={shopper.adult_confirmed}
              onToggleSave={() => toggleSave(promo.id)}
              onPoints={(points, earned) => {
                setShopper((s) => ({ ...s, points }));
                if (earned > 0) showToast(`+${pts(earned)} por ver esta promo`);
              }}
              onRedeemed={() => refreshShopper(deviceKey)}
              onBack={() => setPromo(null)}
            />
          ) : tab === "cerca" ? (
            <NearbyScreen
              malls={malls}
              mallsError={mallsError}
              onRetry={reloadMalls}
              mallId={mallId}
              onSelectMall={setMallId}
              tracking={tracking}
              onStartTracking={askStartTracking}
              adultConfirmed={shopper.adult_confirmed}
              onOpenPromo={setPromo}
            />
          ) : tab === "mis" ? (
            <MineScreen saved={saved} redemptions={shopper.redemptions} onOpenPromo={setPromo} />
          ) : (
            <SettingsScreen
              points={shopper.points}
              tracking={tracking}
              onToggleTracking={toggleTracking}
              adultConfirmed={shopper.adult_confirmed}
              onToggleAdult={toggleAdult}
              malls={malls}
              onRetry={reloadMalls}
            />
          )}
        </View>

        {toast && (
          <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: 96, backgroundColor: COLORS.navy, borderRadius: 14, padding: 14 }}>
            <Text style={{ color: "#FFFFFF", fontWeight: "700", textAlign: "center" }}>{toast}</Text>
          </View>
        )}

        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: COLORS.line, backgroundColor: COLORS.card }}>
          {(
            [
              ["cerca", "Cerca de ti", "📍"],
              ["mis", "Mis promos", "★"],
              ["ajustes", "Ajustes", "⚙"],
            ] as const
          ).map(([id, label, icon]) => {
            const active = tab === id && !promo;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  setPromo(null);
                  setTab(id);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{ flex: 1, alignItems: "center", paddingVertical: 10 }}
              >
                <Text style={{ fontSize: 18, color: active ? COLORS.orange : COLORS.muted }}>{icon}</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: active ? COLORS.orange : COLORS.muted }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
