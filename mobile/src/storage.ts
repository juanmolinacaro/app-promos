// Datos guardados en el celular: llave anónima, promos guardadas y el estado de los avisos.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import type { Mall } from "./api";

const K = {
  device: "vitrinia.device",
  saved: "vitrinia.saved",
  malls: "vitrinia.malls",
  notif: "vitrinia.notif",
  tracking: "vitrinia.tracking",
  adultAsked: "vitrinia.adultAsked",
};

async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJSON(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Si falla el guardado la app sigue funcionando; solo se pierde el dato local.
  }
}

// Llave anónima del comprador (no pedimos registro).
export async function getDeviceKey(): Promise<string> {
  let key = await AsyncStorage.getItem(K.device);
  if (!key) {
    key = "and-" + Crypto.randomUUID();
    await AsyncStorage.setItem(K.device, key);
  }
  return key;
}

export const getSaved = () => readJSON<string[]>(K.saved, []);
export const setSaved = (ids: string[]) => writeJSON(K.saved, ids);

// Centros comerciales guardados para el servicio en segundo plano (se refrescan cada 6 horas).
type MallCache = { at: number; malls: Mall[] };
export const getMallCache = () => readJSON<MallCache | null>(K.malls, null);
export const setMallCache = (malls: Mall[]) => writeJSON(K.malls, { at: Date.now(), malls });

// Estado de los avisos de hoy.
export type NotifState = {
  day: string; // AAAA-MM-DD
  count: number; // avisos enviados hoy
  notifiedMalls: string[]; // centros comerciales que ya avisamos hoy
  insideMallId: string | null; // dónde está la persona ahora
  enteredAt: number | null;
  scheduledId: string | null; // aviso programado para cuando se cumpla el tiempo
  scheduledFor: number | null;
};

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const emptyState = (): NotifState => ({
  day: today(),
  count: 0,
  notifiedMalls: [],
  insideMallId: null,
  enteredAt: null,
  scheduledId: null,
  scheduledFor: null,
});

export async function getNotifState(): Promise<NotifState> {
  const s = await readJSON<NotifState>(K.notif, emptyState());
  if (s.day !== today())
    return { ...emptyState(), insideMallId: s.insideMallId, enteredAt: s.enteredAt, scheduledId: s.scheduledId, scheduledFor: s.scheduledFor };
  return s;
}
export const setNotifState = (s: NotifState) => writeJSON(K.notif, s);

// Último aviso programado: al abrir la app justo después, se muestra su promo
// (así funciona aunque Android no le entregue a la app el toque en la notificación).
export type PendingOpen = { id: string; mallId: string; promoId: string; fireAt: number };
export const getPendingOpen = () => readJSON<PendingOpen | null>("vitrinia.pendingOpen", null);
export const setPendingOpen = (p: PendingOpen | null) => writeJSON("vitrinia.pendingOpen", p);

// La persona activó la detección automática (para volver a encenderla al abrir la app).
export const getTrackingWanted = () => readJSON<boolean>(K.tracking, false);
export const setTrackingWanted = (v: boolean) => writeJSON(K.tracking, v);
