// Ajustes de la app Android del piloto. Usa la misma base de datos que la app web.
export const APP_NAME = "Vitrinia";
export const AVATAR_NAME = "Vitri";

// Llave pública (publishable) de Supabase: es la misma que usa la app web y está pensada para ir en el cliente.
export const SUPABASE_URL = "https://myvzjotgqszntergtsov.supabase.co";
export const SUPABASE_KEY = "sb_publishable_uLdulr1qrePCwo7WIu2WJA_IggsC_kP";

// Minutos que la persona debe quedarse en el centro comercial antes del aviso (no avisar a quien va de paso).
export const DWELL_SECONDS = 180;
// En el modo demo el aviso llega rápido para mostrarlo en clase o en una reunión.
export const DEMO_DWELL_SECONDS = 10;
export const MAX_NOTIFICATIONS_PER_DAY = 4;

// Margen extra al entrar y al salir: el GPS dentro de un edificio puede fallar por decenas de metros.
export const ENTER_MARGIN_M = 60;
export const EXIT_MARGIN_M = 150;

// Cada cuánto revisa la ubicación el servicio en segundo plano.
export const LOCATION_INTERVAL_MS = 60_000;
export const LOCATION_DISTANCE_M = 40;

export const LOCATION_TASK = "vitrinia-ubicacion";
export const CHANNEL_ID = "promos";

export const WITHDRAW_MIN_POINTS = 20000;

export const COLORS = {
  orange: "#F26A1B",
  orangeDark: "#C2480A",
  orangeSoft: "#FFE7D9",
  navy: "#1E2A38",
  body: "#4A5563",
  muted: "#7A8594",
  bg: "#F4F6F8",
  card: "#FDFDFC",
  line: "#DCE2E8",
  green: "#1F8A5B",
};
