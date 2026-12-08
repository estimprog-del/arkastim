import { STORAGE_KEYS } from '../game/constants';
import { readSession, readStorage, writeSession, writeStorage } from './storage';

/**
 * Contador anónimo sin servidor propio: Abacus (https://abacus.jasoncameron.dev).
 * El endpoint /hit incrementa una clave y devuelve { "value": n }.
 * Cualquier fallo de red o bloqueo se traduce en null y la UI lo oculta.
 */
const API_BASE = 'https://abacus.jasoncameron.dev';
const DEFAULT_NAMESPACE = 'estimprog';
const DEFAULT_COUNTER = 'arkastim';

function extractCount(data: unknown): number | null {
  if (typeof data === 'number' && Number.isFinite(data)) return data;
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  for (const key of ['value', 'count', 'total']) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

export function getCachedVisitCount(): number | null {
  const raw = readStorage(STORAGE_KEYS.visitsCache);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Incrementa el contador una sola vez por sesión. */
export async function fetchVisitCount(): Promise<number | null> {
  const cached = getCachedVisitCount();
  if (readSession(STORAGE_KEYS.visitsSession)) return cached;

  const namespace = (import.meta.env.VITE_VISITS_NAMESPACE ?? '').trim() || DEFAULT_NAMESPACE;
  const counter = (import.meta.env.VITE_VISITS_KEY ?? '').trim() || DEFAULT_COUNTER;
  const url = `${API_BASE}/hit/${encodeURIComponent(namespace)}/${encodeURIComponent(counter)}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const count = extractCount(data);
    if (count === null) return null;
    writeSession(STORAGE_KEYS.visitsSession, '1');
    writeStorage(STORAGE_KEYS.visitsCache, String(count));
    return count;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
