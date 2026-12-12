// Service worker registration and the "update ready" prompt.

import { signal } from '@preact/signals';
import { toast } from './actions';

/** offline: cached and ready. update: a new version is waiting. */
export const swState = signal<'none' | 'installing' | 'offline' | 'update' | 'unsupported'>('none');

let waiting: ServiceWorker | null = null;
let registration: ServiceWorkerRegistration | null = null;

function announce(sw: ServiceWorker) {
  waiting = sw;
  swState.value = 'update';
  toast('A new version of Cubit is ready', {
    sticky: true,
    kind: 'ok',
    action: { label: 'Update now', run: applyUpdate },
  });
}

export function applyUpdate(): void {
  if (!waiting) {
    location.reload();
    return;
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function checkForUpdate(): void {
  if (!registration) return;
  registration.update().catch(() => { /* offline: try again later */ });
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) {
    swState.value = 'unsupported';
    return;
  }
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // First install claims the page quietly; later ones mean "update applied".
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
        else if (reg.active) swState.value = 'offline';

        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          if (!sw) return;
          if (!navigator.serviceWorker.controller) swState.value = 'installing';
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed') {
              if (navigator.serviceWorker.controller) announce(sw);
              else swState.value = 'offline';
            } else if (sw.state === 'activated' && swState.value !== 'update') swState.value = 'offline';
          });
        });

        // Look for a new version whenever the app comes back to the front.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate();
        });
        setInterval(checkForUpdate, 60 * 60 * 1000);
      })
      .catch(() => {
        swState.value = 'unsupported';
      });
  });
}
