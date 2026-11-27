// Llave aleatoria que identifica al comprador en este celular, sin pedirle registro.
const KEY = "app-promos:device-key";

export function getDeviceKey(): string {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && existing.length >= 24) return existing;
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const key = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, key);
    return key;
  } catch {
    // Sin almacenamiento (modo privado): llave de sesión
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sin almacenamiento */
  }
}
