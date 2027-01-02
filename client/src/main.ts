import { createApp } from "vue";
import { registerSW } from "virtual:pwa-register";
import App from "@/gui/App.vue";
import SpinnerOverlay from "@/gui/ui/overlays/SpinnerOverlay.vue";
import { initializeApplication } from "@/init";
import { logger } from "@/logger.js";
import { router } from "@/router";
import { withLoading } from "@/state/loading";
import { isRemoteChangesError } from "@/sync";
import "@/styles/main.scss";

const updateInterval = 60 * 60 * 1000;

registerSW({
  immediate: true,
  onRegisteredSW: (_swUrl, registration) => {
    if (!registration) return;
    setInterval(() => {
      void registration.update().catch(error => logger.error(error));
    }, updateInterval);
  },
});

const main = async () => {
  const splash = createApp(SpinnerOverlay, { noText: true });
  splash.mount("#app");
  await withLoading(initializeApplication);
  splash.unmount();
  const app = createApp(App).use(router);
  app.config.errorHandler = error => {
    if (!isRemoteChangesError(error)) {
      logger.error(error);
    }
  };
  app.mount("#app");
};

const isServerReachable = async () => {
  try {
    // The query string bypasses the service worker precache
    const response = await fetch(`${import.meta.env.BASE_URL}config.json?_r=${Date.now()}`, { cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
};

const offlineNotice = "Go online to clear the cache. The app cannot be reinstalled offline.";

const clearCacheAndRestart = async () => {
  // Without the server, clearing the cache would leave no app to load
  if (!await isServerReachable()) {
    document.getElementById("offline")!.textContent = offlineNotice;
    return;
  }
  try {
    const registrations = await navigator.serviceWorker?.getRegistrations() ?? [];
    await Promise.all(registrations.map(r => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
  } catch (e) {
    logger.error(e);
  }
  location.replace(`${location.pathname}?_r=${Date.now()}`);
};

main().catch(error => {
  logger.error(error);
  document.body.innerHTML = `
    <h1>Startup failed</h1>
    <pre></pre>
    <button id="fix">Try to clear cache and restart/reinstall the app</button>
    <p id="offline"></p>
    <p>Your data is not deleted. Only the app cache is cleared.</p>
  `;
  document.querySelector("pre")!.textContent = String(error);
  const button = document.querySelector<HTMLButtonElement>("#fix")!;
  button.onclick = () => void clearCacheAndRestart();
  const updateButton = () => {
    button.disabled = !navigator.onLine;
    document.getElementById("offline")!.textContent = navigator.onLine ? "" : offlineNotice;
  };
  window.addEventListener("online", updateButton);
  window.addEventListener("offline", updateButton);
  updateButton();
});