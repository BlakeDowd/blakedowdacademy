/* Blake Dowd Golf — Web Push + home-screen app badge (v5 — gym rest → next exercise) */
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
  const data = event.notification.data || {};
  const href = data.href || "/";
  const exerciseId = data.exerciseId || null;
  event.waitUntil(
    Promise.all([
      setHomeBadge(0),
      self.registration.getNotifications().then((list) => {
        for (const n of list) n.close();
      }),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.postMessage({
              type: "notification-click",
              href,
              exerciseId,
              clearBadge: true,
            });
            if (typeof client.navigate === "function" && href) {
              try {
                client.navigate(href);
              } catch (_) {
                /* ignore */
              }
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(href);
      }),
    ]),
  );
});

const workoutRestTimers = new Map();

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
  if (data.type === "schedule-workout-rest") {
    const tag = data.tag || "workout-rest";
    const existing = workoutRestTimers.get(tag);
    if (existing) clearTimeout(existing);
    const delay = Math.max(0, Number(data.delayMs) || 0);
    const title = data.title || "Rest done";
    const body = data.body || "";
    const href = data.href || "/weight-training";
    const exerciseId = data.exerciseId || null;
    const id = setTimeout(() => {
      workoutRestTimers.delete(tag);
      void self.registration.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag,
        data: { href, exerciseId, action: "focus-exercise" },
      });
    }, delay);
    workoutRestTimers.set(tag, id);
  }
  if (data.type === "cancel-workout-rest") {
    const tag = data.tag || "workout-rest";
    const existing = workoutRestTimers.get(tag);
    if (existing) clearTimeout(existing);
    workoutRestTimers.delete(tag);
    event.waitUntil(
      self.registration.getNotifications({ tag }).then((list) => {
        for (const n of list) n.close();
      }),
    );
  }
});
