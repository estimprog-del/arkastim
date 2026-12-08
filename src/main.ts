import './style.css';
import { AudioEngine } from './game/audio';
import { Game } from './game/Game';
import { LEVELS } from './game/levels';
import { getHighScore, getUnlocked, loadProgress } from './game/progress';
import type { GameState } from './game/types';
import { AdsManager } from './platform/ads';
import { hasConsentDecision, loadConsent, saveConsent } from './platform/consent';
import { PwaUpdateManager } from './platform/pwa';
import { fetchVisitCount, getCachedVisitCount } from './platform/visits';
import { UI } from './ui/UI';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('No se encontró el canvas del juego');
}

const audio = new AudioEngine();
const ads = new AdsManager();
const pwa = new PwaUpdateManager();

let game: Game;

const ui = new UI({
  onPlay: () => game.startCampaign(Math.max(0, loadProgress().lastLevel - 1)),
  onLevels: () => {
    ui.renderLevels(LEVELS, getUnlocked(), loadProgress().levelScores);
    game.showLevelSelect();
  },
  onLevelsBack: () => game.showMenu(),
  onSelectLevel: (index) => game.startCampaign(index),
  onPauseToggle: () => game.togglePause(),
  onResume: () => game.resume(),
  onRestart: () => game.retryLevel(),
  onRetry: () => game.retryLevel(),
  onNext: () => {
    if (game.getState() === 'VICTORY') game.showMenu();
    else game.nextLevel();
  },
  onMenu: () => game.showMenu(),
  onHome: () => {
    const state = game.getState();
    if (state === 'PLAYING') game.pause();
    else if (state !== 'MENU') game.showMenu();
  },
  onMute: () => {
    audio.unlock();
    ui.setMuted(audio.toggleMuted());
  },
  onUpdate: () => pwa.applyUpdate(),
  onCookiePreferences: () => {
    if (game.getState() === 'PLAYING') game.pause();
    ui.openCookieConfig(loadConsent()?.ads ?? false);
  },
  onConsent: (adsGranted) => {
    saveConsent(adsGranted);
    ui.hideCookieBanner();
    ads.applyConsent(adsGranted);
  },
  onLegal: (kind) => {
    if (game.getState() === 'PLAYING') game.pause();
    ui.openLegal(kind);
  },
});

function syncMusic(state: GameState): void {
  if (state === 'PLAYING' || state === 'MENU' || state === 'LEVEL_SELECT') audio.startMusic();
  else audio.stopMusic();
}

function updateCookieBanner(state: GameState): void {
  if (hasConsentDecision()) {
    ui.hideCookieBanner();
    return;
  }
  if (state === 'MENU' || state === 'LEVEL_SELECT') ui.showCookieBanner();
  else ui.hideCookieBanner();
}

game = new Game(canvas, {
  onStateChange: (state) => {
    ui.setState(state);
    pwa.setGameState(state);
    syncMusic(state);
    updateCookieBanner(state);
    if (state === 'MENU') {
      ui.setMenuHighScore(getHighScore());
      ui.setUpdateAvailable(pwa.hasWaitingUpdate());
    }
  },
  onHud: (hud) => ui.updateHud(hud),
  onLevelEnd: (result) => {
    ui.showLevelEnd(result);
    ads.refreshSlots();
  },
  onGameOver: (result) => {
    ui.showGameOver(result);
    ads.refreshSlots();
  },
  onToast: (message) => ui.showToast(message),
  onSfx: (name) => audio.play(name),
});

pwa.init({
  onUpdateAvailable: () => ui.setUpdateAvailable(true),
});

const consent = loadConsent();
ads.applyConsent(consent?.ads ?? false);
if (!consent) ui.showCookieBanner();

ui.setMuted(audio.isMuted());
ui.setMenuHighScore(getHighScore());
ui.renderLevels(LEVELS, getUnlocked(), loadProgress().levelScores);
ui.setVersion(__APP_VERSION__);
ui.setState('MENU');

if (import.meta.env.DEV) {
  (window as unknown as { __arkastim?: Game }).__arkastim = game;
}

const cachedVisits = getCachedVisitCount();
ui.setVisits(cachedVisits);
void fetchVisitCount().then((count) => ui.setVisits(count));

const unlockAudio = (): void => audio.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.stopMusic();
  else syncMusic(game.getState());
});

game.start();
