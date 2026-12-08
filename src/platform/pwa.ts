import type { GameState } from '../game/types';

interface PwaOptions {
  onUpdateAvailable?: () => void;
}

/**
 * Gestiona el ciclo de vida del Service Worker.
 * Regla crítica: una actualización nunca se aplica en PLAYING / PAUSED.
 */
export class PwaUpdateManager {
  private waiting: ServiceWorker | null = null;
  private gameState: GameState = 'MENU';
  private applying = false;
  private reloading = false;
  private reloadPending = false;
  private onUpdateAvailable: (() => void) | null = null;
  private timers: number[] = [];

  init(options: PwaOptions = {}): void {
    this.onUpdateAvailable = options.onUpdateAvailable ?? null;
    if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;

    const base = import.meta.env.BASE_URL;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!this.applying || this.reloading) return;
      if (this.gameState === 'MENU') {
        this.reloading = true;
        window.location.reload();
      } else {
        this.reloadPending = true;
      }
    });

    void this.register(base);
  }

  private async register(base: string): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.register(`${base}sw.js`, {
        scope: base,
        updateViaCache: 'none',
      });

      if (registration.waiting && navigator.serviceWorker.controller) {
        this.setWaiting(registration.waiting);
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            this.setWaiting(registration.waiting ?? installing);
          }
        });
      });

      const update = () => {
        void registration.update().catch(() => undefined);
      };
      window.addEventListener('focus', update);
      const interval = window.setInterval(update, 60 * 60 * 1000);
      this.timers.push(interval);
    } catch {
      /* PWA no disponible: el juego sigue funcionando */
    }
  }

  private setWaiting(worker: ServiceWorker): void {
    this.waiting = worker;
    if (this.gameState === 'MENU') this.onUpdateAvailable?.();
  }

  setGameState(state: GameState): void {
    this.gameState = state;
    if (state === 'MENU') {
      if (this.reloadPending) {
        this.reloadPending = false;
        this.reloading = true;
        window.location.reload();
        return;
      }
      if (this.waiting) this.onUpdateAvailable?.();
    }
  }

  hasWaitingUpdate(): boolean {
    return this.waiting !== null;
  }

  /** Sólo se puede invocar desde el menú principal. */
  applyUpdate(): void {
    if (!this.waiting || this.gameState !== 'MENU') return;
    this.applying = true;
    this.waiting.postMessage({ type: 'SKIP_WAITING' });
    window.setTimeout(() => {
      if (this.reloading) return;
      if (this.gameState === 'MENU') {
        this.reloading = true;
        window.location.reload();
      } else {
        this.reloadPending = true;
      }
    }, 1500);
  }

  destroy(): void {
    for (const timer of this.timers) window.clearInterval(timer);
    this.timers = [];
  }
}
