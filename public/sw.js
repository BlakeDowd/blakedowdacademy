/* Blake Dowd Golf — Web Push + home-screen app badge (v4) */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function pingClients(message) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) client.postMessage(message);
  });
}

/** Home-screen icon badge (installed PWA / Add to Home Screen). */
async function setHomeBadge(count) {
  try {
    const n = Math.max(0, Number(count) || 0);
    if (typeof navigator.setAppBadge === "function") {
      if (n > 0) await navigator.setAppBadge(n);
      else if (typeof navigator.clearAppBadge === "function") await navigator.clearAppBadge();
    } else if (n <= 0 && typeof navigator.clearAppBadge === "function") {
      await navigator.clearAppBadge();
    }
  } catch {
    /* Badging API not available on this device */
  }
}

self.addEventListener("push", (event) => {
  let data = {
    title: "Blake Dowd Golf",
    body: "You have a new update.",
    href: "/",
    unread: 1,
  };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    /* ignore */
  }

  const unread = Math.max(1, Number(data.unread) || 1);

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || "Blake Dowd Golf", {
        body: data.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { href: data.href || "/", unread },
      }),
      setHomeBadge(unread),
      pingClients({ type: "notifications-updated", unread }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/";
  event.waitUntil(
    Promise.all([
      setHomeBadge(0),
      self.registration.getNotifications().then((list) => {
        for (const n of list) n.close();
      }),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.postMessage({ type: "notification-click", href, clearBadge: true });
            return client.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(href);
      }),
    ]),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "set-app-badge") {
    event.waitUntil(setHomeBadge(data.unread ?? 0));
  }
  if (data.type === "clear-notifications") {
    event.waitUntil(
      Promise.all([
        setHomeBadge(0),
        self.registration.getNotifications().then((list) => {
          for (const n of list) n.close();
        }),
      ]),
    );
  }
});
