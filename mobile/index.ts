import { registerRootComponent } from "expo";
import * as Notifications from "expo-notifications";

// La tarea de ubicación debe registrarse antes que la app para que funcione en segundo plano.
import "./src/tracker";
import App from "./App";

// Mostrar el aviso aunque la app esté abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

registerRootComponent(App);
