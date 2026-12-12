export const pesos = (n: number | null | undefined) => (n == null ? "" : "$" + Math.round(n).toLocaleString("es-CO"));
export const pts = (n: number) => Math.round(n).toLocaleString("es-CO") + " pts";

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Algo salió mal. Intenta de nuevo.";
}
