// Detección automática: un servicio de ubicación (con su aviso fijo de Android) revisa cada minuto
// si la persona está dentro de un centro comercial aliado. Al entrar programa el aviso de promos para
// dentro de unos minutos; si sale antes, lo cancela. Así no se avisa a quien solo va de paso.
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { dealText, distanceM, getMallPromos, getMalls, type Mall } from "./api";
import {
  CHANNEL_ID,
  COLORS,
  DEMO_DWELL_SECONDS,
  DWELL_SECONDS,
  ENTER_MARGIN_M,
  EXIT_MARGIN_M,
  LOCATION_DISTANCE_M,
  LOCATION_INTERVAL_MS,
  LOCATION_TASK,
  MAX_NOTIFICATIONS_PER_DAY,
} from "./config";
import { getMallCache, getNotifState, setMallCache, setNotifState, setPendingOpen, setTrackingWanted, type NotifState } from "./storage";

type LocationTaskData = { locations: Location.LocationObject[] };

// Debe definirse al cargar el archivo (fuera de cualquier componente) para que funcione en segundo plano.
TaskManager.defineTask<LocationTaskData>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const last = data.locations[data.locations.length - 1];
  try {
    await handlePosition(last.coords.latitude, last.coords.longitude);
  } catch {
    // Sin señal o sin internet: se vuelve a intentar con la siguiente ubicación.
  }
});

export async function loadMalls(force = false): Promise<Mall[]> {
  const cache = await getMallCache();
  if (!force && cache && Date.now() - cache.at < 6 * 60 * 60 * 1000 && cache.malls.length) return cache.malls;
  try {
    const malls = await getMalls();
    await setMallCache(malls);
    return malls;
  } catch (e) {
    if (cache?.malls.length) return cache.malls;
    throw e;
  }
}

export async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "Promos cerca de ti",
    description: "Avisos de promociones cuando estás en un centro comercial aliado",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: COLORS.orange,
  });
}

// Revisa una ubicación nueva: entrada, permanencia o salida de un centro comercial.
export async function handlePosition(lat: number, lng: number) {
  // Los centros comerciales de ejemplo no se usan en la detección real.
  const malls = (await loadMalls()).filter((m) => !m.is_demo);
  let state = await getNotifState();
  const now = Date.now();

  if (state.insideMallId) {
    const current = malls.find((m) => m.id === state.insideMallId);
    const stillInside = current && distanceM(lat, lng, current.lat, current.lng) <= current.radius_m + EXIT_MARGIN_M;
    if (stillInside) return;
    // Salió: si el aviso todavía no había llegado, se cancela (iba de paso).
    if (state.scheduledId && state.scheduledFor && state.scheduledFor > now) {
      await Notifications.cancelScheduledNotificationAsync(state.scheduledId).catch(() => undefined);
      await setPendingOpen(null);
      state = {
        ...state,
        count: Math.max(0, state.count - 1),
        notifiedMalls: state.notifiedMalls.filter((id) => id !== state.insideMallId),
      };
    }
    state = { ...state, insideMallId: null, enteredAt: null, scheduledId: null, scheduledFor: null };
    await setNotifState(state);
  }

  const inside = malls
    .map((m) => ({ m, d: distanceM(lat, lng, m.lat, m.lng) }))
    .filter(({ m, d }) => d <= m.radius_m + ENTER_MARGIN_M)
    .sort((a, b) => a.d - b.d)[0];
  if (!inside) return;

  state = { ...state, insideMallId: inside.m.id, enteredAt: now };
  state = (await scheduleMallNotification(inside.m, DWELL_SECONDS, state, false)).state;
  await setNotifState(state);
}

// Arma el aviso con las promos reales del centro comercial y lo programa.
export async function scheduleMallNotification(
  mall: Mall,
  delaySeconds: number,
  state: NotifState,
  demo: boolean,
): Promise<{ state: NotifState; scheduled: boolean }> {
  if (!demo && (state.count >= MAX_NOTIFICATIONS_PER_DAY || state.notifiedMalls.includes(mall.id))) return { state, scheduled: false };
  // El aviso nunca menciona promos solo para mayores de 18 (el celular puede ser de un menor).
  const promos = (await getMallPromos(mall.id)).filter((p) => !p.adult_only);
  if (!promos.length) return { state, scheduled: false };

  const top = promos[0];
  const brand = top.brands?.name ?? top.stores?.name ?? "Una tienda";
  const more = promos.length - 1;
  await ensureChannel();
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: `Vitri: hay ${promos.length} ${promos.length === 1 ? "promo" : "promos"} en ${mall.name}`,
      body: `${brand}: ${dealText(top)} en ${top.product_name}.${more > 0 ? ` Y ${more} más cerca de ti.` : ""} Toca para verlas.`,
      data: { mallId: mall.id, promoId: top.id },
      color: COLORS.orange,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, delaySeconds), channelId: CHANNEL_ID },
  });
  await setPendingOpen({ id, mallId: mall.id, promoId: top.id, fireAt: Date.now() + Math.max(1, delaySeconds) * 1000 });
  if (demo) return { state, scheduled: true };
  return {
    scheduled: true,
    state: {
      ...state,
      count: state.count + 1,
      notifiedMalls: [...state.notifiedMalls, mall.id],
      scheduledId: id,
      scheduledFor: Date.now() + delaySeconds * 1000,
    },
  };
}

export type StartResult = { ok: true } | { ok: false; reason: "location" | "notifications" | "gps" | "error"; message?: string };

// Enciende la detección automática. Debe llamarse con la app abierta (Android no deja iniciarla en segundo plano).
export async function startTracking(): Promise<StartResult> {
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) return { ok: false, reason: "location" };
    const np = await Notifications.requestPermissionsAsync();
    if (!np.granted) return { ok: false, reason: "notifications" };
    if (!(await Location.hasServicesEnabledAsync())) {
      try {
        await Location.enableNetworkProviderAsync();
      } catch {
        return { ok: false, reason: "gps" };
      }
    }
    await ensureChannel();
    await loadMalls(true).catch(() => undefined);
    if (!(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK))) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: LOCATION_INTERVAL_MS,
        distanceInterval: LOCATION_DISTANCE_M,
        foregroundService: {
          notificationTitle: "Vitrinia está atenta a las promos",
          notificationBody: "Te avisamos cuando llegues a un centro comercial o supermercado aliado.",
          notificationColor: COLORS.orange,
          killServiceOnDestroy: false,
        },
      });
    }
    await setTrackingWanted(true);
    // Revisión inmediata por si la persona ya está dentro del centro comercial.
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      .then((pos) => handlePosition(pos.coords.latitude, pos.coords.longitude))
      .catch(() => undefined);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

export async function stopTracking() {
  await setTrackingWanted(false);
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  const state = await getNotifState();
  if (state.scheduledId && state.scheduledFor && state.scheduledFor > Date.now()) {
    await Notifications.cancelScheduledNotificationAsync(state.scheduledId).catch(() => undefined);
    await setPendingOpen(null);
  }
  await setNotifState({ ...state, insideMallId: null, enteredAt: null, scheduledId: null, scheduledFor: null });
}

export async function isTracking(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
}

// Modo demo: simula que la persona llegó al centro comercial y el aviso llega en segundos.
export async function simulateArrival(mall: Mall): Promise<boolean> {
  const np = await Notifications.requestPermissionsAsync();
  if (!np.granted) return false;
  const state = await getNotifState();
  return (await scheduleMallNotification(mall, DEMO_DWELL_SECONDS, state, true)).scheduled;
}
