// Ajustes: puntos, avisos automáticos, modo demo y mayoría de edad.
import { Alert, Linking, ScrollView, Switch, Text, View } from "react-native";
import { pesos, pts, type Mall } from "../api";
import { COLORS, DEMO_DWELL_SECONDS, DWELL_SECONDS, MAX_NOTIFICATIONS_PER_DAY, WITHDRAW_MIN_POINTS } from "../config";
import { simulateArrival } from "../tracker";
import { Button, Card, Label, s } from "../ui";

type Props = {
  points: number;
  tracking: boolean;
  onToggleTracking: (on: boolean) => void;
  adultConfirmed: boolean;
  onToggleAdult: (on: boolean) => void;
  malls: Mall[];
  onRetry: () => void;
};

export function SettingsScreen({ points, tracking, onToggleTracking, adultConfirmed, onToggleAdult, malls, onRetry }: Props) {
  const missing = Math.max(0, WITHDRAW_MIN_POINTS - points);

  const demo = async (m: Mall) => {
    try {
      const ok = await simulateArrival(m);
      if (ok) {
        Alert.alert(
          "Simulación en marcha",
          `En ${DEMO_DWELL_SECONDS} segundos te llega el aviso de ${m.name}, como si llevaras un rato ahí. Puedes bloquear el celular para verlo.`,
        );
      } else {
        Alert.alert("Sin promos", `${m.name} no tiene promos vigentes en este momento, o no diste permiso de notificaciones.`);
      }
    } catch (e) {
      Alert.alert("No se pudo simular", e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
      <Text style={s.h1}>Ajustes</Text>

      <Card style={{ backgroundColor: COLORS.navy, borderColor: COLORS.navy }}>
        <Text style={{ color: "#C3CDD7", fontSize: 13, fontWeight: "700" }}>TUS PUNTOS</Text>
        <Text style={{ color: "#FFFFFF", fontSize: 34, fontWeight: "900" }}>{pts(points)}</Text>
        <Text style={{ color: "#C3CDD7", fontSize: 14 }}>
          Equivalen a {pesos(points)}. Los usas en las tiendas aliadas.{" "}
          {missing > 0 ? `Te faltan ${pts(missing)} para retirar a Nequi.` : "Ya puedes pedir el retiro a Nequi (próximamente)."}
        </Text>
      </Card>

      <Label>Avisos automáticos</Label>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={[s.h2, { flex: 1 }]}>Avisarme cuando llegue a un lugar aliado</Text>
          <Switch
            value={tracking}
            onValueChange={onToggleTracking}
            trackColor={{ true: COLORS.orange, false: COLORS.line }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Avisos automáticos"
          />
        </View>
        <Text style={s.small}>
          Usa la ubicación del celular cada minuto. El aviso llega después de {Math.round(DWELL_SECONDS / 60)} minutos dentro del lugar,
          máximo {MAX_NOTIFICATIONS_PER_DAY} al día. Mientras está activo verás un aviso fijo de Vitrinia en la barra de notificaciones: así Android
          deja que funcione con el celular bloqueado.
        </Text>
      </Card>

      <Label>Modo demo</Label>
      <Card>
        <Text style={s.body}>Para mostrar la app sin ir al centro comercial: simula que acabas de llegar y el aviso llega en {DEMO_DWELL_SECONDS} segundos.</Text>
        {!malls.length && <Button label="Cargar los lugares (revisa tu internet)" kind="ghost" onPress={onRetry} />}
        {malls.map((m) => (
          <Button key={m.id} label={`Simular llegada a ${m.name}${m.is_demo ? " (ejemplo)" : ""}`} kind="ghost" onPress={() => demo(m)} />
        ))}
      </Card>

      <Label>Mayoría de edad</Label>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={[s.body, { flex: 1 }]}>Soy mayor de 18 años (para ver promos de licores)</Text>
          <Switch
            value={adultConfirmed}
            onValueChange={onToggleAdult}
            trackColor={{ true: COLORS.orange, false: COLORS.line }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Soy mayor de 18 años"
          />
        </View>
      </Card>

      <Label>Acerca de</Label>
      <Card>
        <Text style={s.body}>Vitrinia · versión piloto para Android. No pedimos registro: tus puntos quedan guardados en este celular.</Text>
        <Button label="Abrir el panel de marcas" kind="ghost" onPress={() => Linking.openURL("https://app-promos-eta.vercel.app/panel")} />
      </Card>
    </ScrollView>
  );
}
