import { POWERUP_ICON, POWERUP_LABEL } from '../game/constants';
import type { LevelDefinition } from '../game/levels';
import { formatCompact, formatNumber } from '../game/math';
import type { GameOverResult, GameState, HudSnapshot, LevelResult, PowerUpType } from '../game/types';
import { LEGAL_TITLES, legalContent, type LegalKind } from './legal';

export interface UICallbacks {
  onPlay: () => void;
  onLevels: () => void;
  onLevelsBack: () => void;
  onSelectLevel: (index: number) => void;
  onPauseToggle: () => void;
  onResume: () => void;
  onRestart: () => void;
  onRetry: () => void;
  onNext: () => void;
  onMenu: () => void;
  onHome: () => void;
  onMute: () => void;
  onUpdate: () => void;
  onCookiePreferences: () => void;
  onConsent: (ads: boolean) => void;
  onLegal: (kind: LegalKind) => void;
}

type ScreenName = 'menu' | 'levels' | 'pause' | 'gameover' | 'levelend';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Elemento requerido ausente: #${id}`);
  return element as T;
}

export class UI {
  private callbacks: UICallbacks;
  private screens: Record<ScreenName, HTMLElement>;
  private currentState: GameState = 'MENU';
  private toastTimer = 0;

  private hud = byId('hud');
  private hudScore = byId('hud-score');
  private hudLevel = byId('hud-level');
  private hudLevelName = byId('hud-level-name');
  private hudLives = byId('hud-lives');
  private hudComboWrap = byId('hud-combo-wrap');
  private hudCombo = byId('hud-combo');
  private hudPowerups = byId('hud-powerups');

  private btnMute = byId<HTMLButtonElement>('btn-mute');
  private btnPause = byId<HTMLButtonElement>('btn-pause');
  private brandHome = byId<HTMLButtonElement>('brand-home');

  private menuHighscore = byId('menu-highscore');
  private visitsBadge = byId('visits-badge');
  private updatePrompt = byId('update-prompt');
  private btnUpdate = byId<HTMLButtonElement>('btn-update');
  private btnPlay = byId<HTMLButtonElement>('btn-play');
  private btnLevels = byId<HTMLButtonElement>('btn-levels');
  private btnHowto = byId<HTMLButtonElement>('btn-howto');

  private levelGrid = byId('level-grid');
  private btnLevelsBack = byId<HTMLButtonElement>('btn-levels-back');

  private btnResume = byId<HTMLButtonElement>('btn-resume');
  private btnRestart = byId<HTMLButtonElement>('btn-restart');
  private btnPauseMenu = byId<HTMLButtonElement>('btn-pause-menu');

  private gameoverScore = byId('gameover-score');
  private gameoverHighscore = byId('gameover-highscore');
  private gameoverLevel = byId('gameover-level');
  private gameoverRecord = byId('gameover-record');
  private btnRetry = byId<HTMLButtonElement>('btn-retry');
  private btnGameoverMenu = byId<HTMLButtonElement>('btn-gameover-menu');

  private levelendTitle = byId('levelend-title');
  private levelendSubtitle = byId('levelend-subtitle');
  private levelendScore = byId('levelend-score');
  private levelendHighscore = byId('levelend-highscore');
  private levelendRecord = byId('levelend-record');
  private btnNext = byId<HTMLButtonElement>('btn-next');
  private btnLevelendMenu = byId<HTMLButtonElement>('btn-levelend-menu');

  private footerLinks = byId('footer-links');
  private yearEl = byId('year');

  private cookieBanner = byId('cookie-banner');
  private cookieAccept = byId<HTMLButtonElement>('cookie-accept');
  private cookieReject = byId<HTMLButtonElement>('cookie-reject');
  private cookieConfig = byId<HTMLButtonElement>('cookie-config');

  private modal = byId<HTMLDialogElement>('modal');
  private modalTitle = byId('modal-title');
  private modalBody = byId('modal-body');
  private modalFooter = byId('modal-footer');
  private modalClose = byId<HTMLButtonElement>('modal-close');

  private toast = byId('toast');

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;
    this.screens = {
      menu: byId('screen-menu'),
      levels: byId('screen-levels'),
      pause: byId('screen-pause'),
      gameover: byId('screen-gameover'),
      levelend: byId('screen-levelend'),
    };
    this.yearEl.textContent = String(new Date().getFullYear());
    this.bind();
  }

  private bind(): void {
    this.btnPlay.addEventListener('click', () => this.callbacks.onPlay());
    this.btnLevels.addEventListener('click', () => this.callbacks.onLevels());
    this.btnHowto.addEventListener('click', () => this.openHowTo());
    this.btnLevelsBack.addEventListener('click', () => this.callbacks.onLevelsBack());
    this.btnPause.addEventListener('click', () => this.callbacks.onPauseToggle());
    this.btnMute.addEventListener('click', () => this.callbacks.onMute());
    this.brandHome.addEventListener('click', () => this.callbacks.onHome());
    this.btnUpdate.addEventListener('click', () => this.callbacks.onUpdate());

    this.btnResume.addEventListener('click', () => this.callbacks.onResume());
    this.btnRestart.addEventListener('click', () => this.callbacks.onRestart());
    this.btnPauseMenu.addEventListener('click', () => this.callbacks.onMenu());

    this.btnRetry.addEventListener('click', () => this.callbacks.onRetry());
    this.btnGameoverMenu.addEventListener('click', () => this.callbacks.onMenu());
    this.btnNext.addEventListener('click', () => this.callbacks.onNext());
    this.btnLevelendMenu.addEventListener('click', () => this.callbacks.onMenu());

    this.cookieAccept.addEventListener('click', () => this.callbacks.onConsent(true));
    this.cookieReject.addEventListener('click', () => this.callbacks.onConsent(false));
    this.cookieConfig.addEventListener('click', () => this.callbacks.onCookiePreferences());

    this.footerLinks.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const legalButton = target.closest<HTMLElement>('[data-legal]');
      if (legalButton) {
        const kind = legalButton.dataset.legal;
        if (kind === 'privacy' || kind === 'cookies' || kind === 'legal') {
          this.callbacks.onLegal(kind);
        }
        return;
      }
      if (target.closest('#btn-cookie-settings')) this.callbacks.onCookiePreferences();
    });

    this.levelGrid.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const card = target.closest<HTMLButtonElement>('.level-card');
      if (!card || card.disabled) return;
      const index = Number(card.dataset.index);
      if (Number.isFinite(index)) this.callbacks.onSelectLevel(index);
    });

    this.modalClose.addEventListener('click', () => this.closeModal());
    this.modal.addEventListener('click', (event) => {
      if (event.target === this.modal) this.closeModal();
    });
    this.modalFooter.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const button = target.closest<HTMLButtonElement>('[data-cookie-choice]');
      if (!button) return;
      const choice = button.dataset.cookieChoice;
      if (choice === 'accept') this.callbacks.onConsent(true);
      else if (choice === 'reject') this.callbacks.onConsent(false);
      else {
        const checkbox = document.getElementById('cookie-ads');
        this.callbacks.onConsent(checkbox instanceof HTMLInputElement ? checkbox.checked : false);
      }
      this.closeModal();
    });
  }

  setState(state: GameState): void {
    this.currentState = state;
    switch (state) {
      case 'MENU':
        this.showScreen('menu');
        break;
      case 'LEVEL_SELECT':
        this.showScreen('levels');
        break;
      case 'PLAYING':
        this.showScreen(null);
        break;
      case 'PAUSED':
        this.showScreen('pause');
        this.btnResume.focus({ preventScroll: true });
        break;
      case 'GAME_OVER':
      case 'LEVEL_COMPLETE':
      case 'VICTORY':
        this.showScreen(null);
        break;
    }

    this.hud.hidden = state === 'MENU' || state === 'LEVEL_SELECT';
    this.btnPause.hidden = !(state === 'PLAYING' || state === 'PAUSED');
    this.btnPause.textContent = state === 'PAUSED' ? '▶' : '⏸';
    this.btnPause.setAttribute('aria-label', state === 'PAUSED' ? 'Reanudar partida' : 'Pausar partida');
  }

  getState(): GameState {
    return this.currentState;
  }

  private showScreen(name: ScreenName | null): void {
    for (const key of Object.keys(this.screens) as ScreenName[]) {
      this.screens[key].hidden = key !== name;
    }
  }

  updateHud(hud: HudSnapshot): void {
    this.hudScore.textContent = formatNumber(hud.score);
    this.hudLevel.textContent = String(hud.level).padStart(2, '0');
    this.hudLevelName.textContent = hud.levelName;
    this.hudLives.textContent = hud.lives > 0 ? '♥'.repeat(Math.min(9, hud.lives)) : '—';
    this.hudCombo.textContent = `x${hud.multiplier.toFixed(1)}`;
    this.hudComboWrap.classList.toggle('is-hot', hud.combo > 0);
    this.hudComboWrap.title = `${hud.combo} ladrillos en combo`;

    const chips = hud.powerups.map((powerup) => {
      const chip = document.createElement('span');
      chip.className = `powerup-chip powerup-${powerup.type}`;
      chip.textContent = `${POWERUP_ICON[powerup.type] ?? '?'} ${Math.ceil(powerup.remaining)}s`;
      chip.title = POWERUP_LABEL[powerup.type] ?? powerup.type;
      return chip;
    });
    this.hudPowerups.replaceChildren(...chips);
  }

  renderLevels(levels: LevelDefinition[], unlocked: number, scores: Record<string, number>): void {
    const cards: HTMLElement[] = [];
    levels.forEach((level, index) => {
      const locked = level.id > unlocked;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card${locked ? ' is-locked' : ''}`;
      card.dataset.index = String(index);
      card.disabled = locked;
      card.setAttribute(
        'aria-label',
        locked ? `Nivel ${level.id} bloqueado` : `Jugar nivel ${level.id}: ${level.name}`,
      );

      const num = document.createElement('span');
      num.className = 'level-num';
      num.textContent = String(level.id).padStart(2, '0');

      const name = document.createElement('span');
      name.className = 'level-name';
      name.textContent = level.name;

      const subtitle = document.createElement('span');
      subtitle.className = 'level-sub';
      subtitle.textContent = level.subtitle;

      const difficulty = document.createElement('span');
      difficulty.className = 'level-diff';
      difficulty.textContent = '●'.repeat(level.difficulty) + '○'.repeat(5 - level.difficulty);
      difficulty.setAttribute('aria-label', `Dificultad ${level.difficulty} de 5`);

      const best = document.createElement('span');
      best.className = 'level-best';
      const score = scores[String(level.id)] ?? 0;
      best.textContent = score > 0 ? `MEJOR ${formatNumber(score)}` : 'SIN RÉCORD';

      const lock = document.createElement('span');
      lock.className = 'level-lock';
      lock.textContent = locked ? '🔒' : '▶';
      lock.setAttribute('aria-hidden', 'true');

      card.append(num, name, subtitle, difficulty, best, lock);
      cards.push(card);
    });
    this.levelGrid.replaceChildren(...cards);
  }

  setMenuHighScore(score: number): void {
    this.menuHighscore.textContent = formatNumber(score);
  }

  setVisits(count: number | null): void {
    if (count === null || count <= 0) {
      this.visitsBadge.hidden = true;
      return;
    }
    this.visitsBadge.hidden = false;
    this.visitsBadge.textContent = `◉ ${formatCompact(count)} visitas`;
    this.visitsBadge.title = `${formatNumber(count)} visitas acumuladas`;
  }

  setMuted(muted: boolean): void {
    this.btnMute.textContent = muted ? '🔇' : '🔊';
    this.btnMute.setAttribute('aria-pressed', String(muted));
    this.btnMute.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
    this.btnMute.title = muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)';
  }

  setUpdateAvailable(available: boolean): void {
    this.updatePrompt.hidden = !available;
  }

  showCookieBanner(): void {
    this.cookieBanner.hidden = false;
  }

  hideCookieBanner(): void {
    this.cookieBanner.hidden = true;
  }

  isCookieBannerVisible(): boolean {
    return !this.cookieBanner.hidden;
  }

  openCookieConfig(adsGranted: boolean): void {
    this.openModal(
      'Preferencias de cookies',
      `
        <p>Elige qué tecnologías puedes aceptar. Las necesarias no se pueden desactivar porque el juego no funcionaría.</p>
        <div class="cookie-option">
          <div><strong>Necesarias</strong><span>Progreso, récords, sonido y tu elección. Sólo en tu dispositivo.</span></div>
          <span class="cookie-pill">Siempre activas</span>
        </div>
        <label class="cookie-option" for="cookie-ads">
          <div><strong>Publicidad</strong><span>Google AdSense. Permite anuncios y su medición.</span></div>
          <input type="checkbox" id="cookie-ads" ${adsGranted ? 'checked' : ''} />
        </label>
        <p class="muted">Puedes cambiar tu elección cuando quieras desde el pie de página.</p>
      `,
      `
        <button type="button" class="btn btn-small" data-cookie-choice="reject">Rechazar</button>
        <button type="button" class="btn btn-small btn-primary" data-cookie-choice="save">Guardar</button>
        <button type="button" class="btn btn-small btn-primary" data-cookie-choice="accept">Aceptar todo</button>
      `,
    );
  }

  openLegal(kind: LegalKind): void {
    this.openModal(LEGAL_TITLES[kind], legalContent(kind));
  }

  openHowTo(): void {
    this.openModal(
      'Cómo jugar',
      `
        <p>Rompe todos los ladrillos destructibles sin dejar caer la bola. Tienes 3 vidas y 10 niveles.</p>
        <h3>Controles</h3>
        <ul>
          <li><strong>Ratón:</strong> mueve la paleta.</li>
          <li><strong>Táctil:</strong> arrastra el dedo por el campo de juego.</li>
          <li><strong>Teclado:</strong> ← → o A / D. <kbd>Espacio</kbd> lanza la bola o dispara el láser.</li>
          <li><kbd>P</kbd> o <kbd>Esc</kbd> pausa · <kbd>M</kbd> silencia.</li>
        </ul>
        <h3>Ladrillos</h3>
        <ul>
          <li><strong>Normales:</strong> un golpe.</li>
          <li><strong>Reforzados / resistentes:</strong> 2 y 3 golpes.</li>
          <li><strong>Indestructibles:</strong> grises con remaches; rebotan siempre.</li>
          <li><strong>Explosivos:</strong> rompen en cadena los ladrillos cercanos.</li>
        </ul>
        <h3>Power-ups</h3>
        <ul>
          <li><strong>▬ Paleta ancha:</strong> más superficie durante 16 s.</li>
          <li><strong>●●● Multibola:</strong> duplica la bola.</li>
          <li><strong>↟ Láser:</strong> dispara con Espacio o toque.</li>
          <li><strong>🔥 Bola de fuego:</strong> atraviesa ladrillos 11 s.</li>
          <li><strong>♥ Vida extra:</strong> suma una vida.</li>
          <li><strong>∩ Imán:</strong> la bola se pega a la paleta.</li>
        </ul>
        <h3>Combo</h3>
        <p>Cada ladrillo roto seguido sin tocar la paleta aumenta el combo. Cada 6 impactos sube el multiplicador, hasta x5.</p>
      `,
    );
  }

  private openModal(title: string, body: string, footer = ''): void {
    this.modalTitle.textContent = title;
    this.modalBody.innerHTML = body;
    this.modalFooter.innerHTML = footer;
    this.modalFooter.hidden = footer === '';
    if (!this.modal.open) this.modal.showModal();
    this.modalBody.scrollTop = 0;
  }

  private closeModal(): void {
    if (this.modal.open) this.modal.close();
  }

  showLevelEnd(result: LevelResult): void {
    this.levelendTitle.textContent = result.isVictory ? '¡VICTORIA!' : 'NIVEL COMPLETADO';
    this.levelendSubtitle.textContent = result.isVictory
      ? `Has conquistado los 10 niveles. Puntuación final: ${formatNumber(result.score)}`
      : `${String(result.level).padStart(2, '0')} · ${result.levelName}`;
    this.levelendScore.textContent = formatNumber(result.score);
    this.levelendHighscore.textContent = formatNumber(result.highScore);
    this.levelendRecord.hidden = !result.isNewRecord;
    this.btnNext.textContent = result.isVictory ? 'VOLVER AL MENÚ' : 'SIGUIENTE NIVEL';
    this.showScreen('levelend');
    this.btnNext.focus({ preventScroll: true });
  }

  showGameOver(result: GameOverResult): void {
    this.gameoverScore.textContent = formatNumber(result.score);
    this.gameoverHighscore.textContent = formatNumber(result.highScore);
    this.gameoverLevel.textContent = `${String(result.level).padStart(2, '0')} · ${result.levelName}`;
    this.gameoverRecord.hidden = !result.isNewRecord;
    this.showScreen('gameover');
    this.btnRetry.focus({ preventScroll: true });
  }

  showToast(message: string): void {
    window.clearTimeout(this.toastTimer);
    this.toast.textContent = message;
    this.toast.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-visible'), 2300);
  }

  setVersion(version: string): void {
    const element = document.getElementById('app-version');
    if (element) element.textContent = `v${version}`;
  }

  focusPauseButton(): void {
    if (!this.btnPause.hidden) this.btnPause.focus();
  }

  powerUpClass(type: PowerUpType): string {
    return `powerup-${type}`;
  }
}
