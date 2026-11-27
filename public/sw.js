// Service worker mínimo: permite mostrar notificaciones del sistema y abrir la app al tocarlas.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((list) => {
      const open = list.find((c) => c.url.includes("/app"));
      return open ? open.focus() : self.clients.openWindow("/app");
    }),
  );
});
