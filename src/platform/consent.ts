import { STORAGE_KEYS } from '../game/constants';
import { readJson, writeJson } from './storage';

export interface Consent {
  necessary: true;
  ads: boolean;
  ts: number;
  version: 1;
}

const CONSENT_VERSION = 1;

export function loadConsent(): Consent | null {
  const stored = readJson<Partial<Consent> | null>(STORAGE_KEYS.consent, null);
  if (!stored || stored.version !== CONSENT_VERSION || typeof stored.ads !== 'boolean') {
    return null;
  }
  return {
    necessary: true,
    ads: stored.ads,
    ts: typeof stored.ts === 'number' ? stored.ts : Date.now(),
    version: CONSENT_VERSION,
  };
}

export function saveConsent(ads: boolean): Consent {
  const consent: Consent = {
    necessary: true,
    ads,
    ts: Date.now(),
    version: CONSENT_VERSION,
  };
  writeJson(STORAGE_KEYS.consent, consent);
  return consent;
}

export function hasConsentDecision(): boolean {
  return loadConsent() !== null;
}
