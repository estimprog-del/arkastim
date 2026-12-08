declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const clientId = (import.meta.env.VITE_ADSENSE_CLIENT_ID ?? '').trim();
const bannerSlot = (import.meta.env.VITE_ADSENSE_SLOT_BANNER ?? '').trim();
const interstitialSlot = (import.meta.env.VITE_ADSENSE_SLOT_INTERSTITIAL ?? '').trim();

function isValidClientId(value: string): boolean {
  return /^ca-pub-\d{10,}$/.test(value);
}

function isValidSlot(value: string): boolean {
  return /^\d{6,}$/.test(value);
}

export const ADS_CONFIG = {
  clientId,
  bannerSlot,
  interstitialSlot,
  enabled: isValidClientId(clientId) && (isValidSlot(bannerSlot) || isValidSlot(interstitialSlot)),
  bannerEnabled: isValidClientId(clientId) && isValidSlot(bannerSlot),
  interstitialEnabled: isValidClientId(clientId) && isValidSlot(interstitialSlot),
  isDev: import.meta.env.DEV,
} as const;

type SlotKind = 'banner' | 'interstitial';

export class AdsManager {
  private consentGranted = false;
  private scriptLoading: Promise<void> | null = null;
  private scriptLoaded = false;
  private filled = new WeakSet<HTMLElement>();

  applyConsent(granted: boolean): void {
    this.consentGranted = granted;
    if (granted) {
      void this.enable();
    } else {
      this.disable();
    }
  }

  refreshSlots(): void {
    if (!this.consentGranted) return;
    if (!ADS_CONFIG.enabled) {
      this.renderPlaceholders();
      return;
    }
    for (const container of document.querySelectorAll<HTMLElement>('.ad-slot[data-ad]')) {
      const kind = (container.dataset.ad === 'interstitial' ? 'interstitial' : 'banner') as SlotKind;
      // El propio contenedor arranca oculto; lo que importa es que su pantalla esté visible.
      if (kind === 'interstitial' && container.parentElement?.closest('[hidden]')) continue;
      const slot = kind === 'banner' ? ADS_CONFIG.bannerSlot : ADS_CONFIG.interstitialSlot;
      const slotEnabled = kind === 'banner' ? ADS_CONFIG.bannerEnabled : ADS_CONFIG.interstitialEnabled;
      if (!slotEnabled) {
        container.hidden = !ADS_CONFIG.isDev;
        continue;
      }
      this.fillSlot(container, slot);
    }
  }

  private async enable(): Promise<void> {
    if (!this.consentGranted) return;
    if (!ADS_CONFIG.enabled) {
      this.renderPlaceholders();
      return;
    }
    try {
      await this.loadScript();
      this.refreshSlots();
    } catch {
      this.renderPlaceholders();
    }
  }

  private disable(): void {
    for (const container of document.querySelectorAll<HTMLElement>('.ad-slot[data-ad]')) {
      container.hidden = true;
    }
  }

  private loadScript(): Promise<void> {
    if (this.scriptLoaded) return Promise.resolve();
    if (this.scriptLoading) return this.scriptLoading;

    this.scriptLoading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADS_CONFIG.clientId)}`;
      script.onload = () => {
        this.scriptLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error('No se pudo cargar AdSense'));
      document.head.appendChild(script);
    });
    return this.scriptLoading;
  }

  private fillSlot(container: HTMLElement, slot: string): void {
    container.hidden = false;
    if (this.filled.has(container)) return;
    this.filled.add(container);

    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ADS_CONFIG.clientId;
    ins.dataset.adSlot = slot;
    ins.dataset.adFormat = container.dataset.ad === 'banner' ? 'horizontal' : 'rectangle';
    ins.dataset.fullWidthResponsive = 'true';
    container.replaceChildren(ins);

    try {
      window.adsbygoogle = window.adsbygoogle ?? [];
      window.adsbygoogle.push({});
    } catch {
      container.hidden = true;
    }
  }

  private renderPlaceholders(): void {
    for (const container of document.querySelectorAll<HTMLElement>('.ad-slot[data-ad]')) {
      if (!ADS_CONFIG.isDev || container.dataset.ad === 'interstitial') {
        container.hidden = true;
        continue;
      }
      container.hidden = false;
      container.textContent = 'PUBLICIDAD · ESPACIO RESERVADO';
    }
  }
}
