// Ajustes generales. El nombre de la app y del avatar se cambian con variables de entorno.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Vitrinia";
export const AVATAR_NAME = process.env.NEXT_PUBLIC_AVATAR_NAME || "Vitri";

// Minutos que la persona debe permanecer en una zona antes de avisarle (evita avisar a quien va de paso).
export const DWELL_SECONDS_MALL = 180;
export const DWELL_SECONDS_STORE = 120;
// En modo demo el tiempo corre más rápido para poder mostrarlo en una reunión.
export const DEMO_DWELL_SECONDS = 4;

// Máximo de avisos por día por persona.
export const MAX_NOTIFICATIONS_PER_DAY = 4;

// Puntos para retirar a Nequi (modelo mixto: 1 punto = $1).
export const WITHDRAW_MIN_POINTS = 20000;

// Lugares del modo demo (coinciden con los datos de ejemplo de la base de datos).
export const DEMO_SPOTS = [
  { id: "fuera", label: "Fuera del centro comercial", lat: 6.2135, lng: -75.5745 },
  { id: "mall", label: "Pasillo del centro comercial", lat: 6.2093, lng: -75.5694 },
  { id: "merca", label: "Dentro de MercaMás", lat: 6.2103, lng: -75.5701 },
  { id: "drog", label: "Dentro de la droguería", lat: 6.20975, lng: -75.5704 },
] as const;

export const CATEGORIES = [
  "Licores",
  "Aseo personal",
  "Despensa",
  "Bebés",
  "Ropa",
  "Calzado",
  "Salud",
  "Hogar",
  "Tecnología",
  "Comida",
  "Libros",
] as const;
