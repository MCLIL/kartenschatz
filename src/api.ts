import { db, getMeta, setMeta, today, type CatalogCard, type CardDetail, type Price, type SetInfo, type Variant } from './db';

const API = 'https://api.tcgdex.net/v2';
const DAY = 24 * 60 * 60 * 1000;
export const CATALOG_MAX_AGE = 7 * DAY;
export const PRICE_MAX_AGE = DAY;

async function getJSON(url: string): Promise<any> {
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Server antwortet mit ${r.status}`);
  return r.json();
}

/** Lower-case, no accents, letters and digits only: "Glurak-ex" and "glurak ex" both become "glurakex". */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** "006" -> "6", "SM226" -> "sm226": compare card numbers without leading zeros. */
export function normNumber(s: string): string {
  return s.toLowerCase().replace(/^0+(?=\d)/, '');
}

export function imageUrl(base: string | undefined, quality: 'low' | 'high' = 'low'): string | undefined {
  return base ? `${base}/${quality}.webp` : undefined;
}

function setIdOf(id: string, localId: string): string {
  return id.endsWith('-' + localId) ? id.slice(0, -(localId.length + 1)) : id.slice(0, id.lastIndexOf('-'));
}

/**
 * Downloads the list of all cards (German and English) and all sets, and stores
 * them for offline search. Cards from the Pocket smartphone game are left out.
 */
export async function syncCatalog(onStep?: (msg: string) => void): Promise<number> {
  onStep?.('Sets laden …');
  const [setsDe, setsEn, pocket] = await Promise.all([
    getJSON(`${API}/de/sets`), getJSON(`${API}/en/sets`), getJSON(`${API}/de/series/tcgp`),
  ]);
  const skip = new Set<string>((pocket?.sets ?? []).map((s: any) => s.id));

  const sets = new Map<string, SetInfo>();
  // English list first, German list overrides names; order follows release order of the API lists
  for (const [list, ofs] of [[setsEn, 0], [setsDe, 0]] as const) {
    (list as any[]).forEach((s, i) => {
      if (skip.has(s.id)) return;
      const prev = sets.get(s.id);
      sets.set(s.id, {
        id: s.id,
        name: s.name,
        official: s.cardCount?.official ?? prev?.official ?? 0,
        total: s.cardCount?.total ?? prev?.total ?? 0,
        logo: s.logo ?? prev?.logo,
        symbol: s.symbol ?? prev?.symbol,
        order: prev?.order ?? i + ofs,
      });
    });
  }

  onStep?.('Kartenliste laden (ca. 4 MB) …');
  const [cardsDe, cardsEn] = await Promise.all([getJSON(`${API}/de/cards`), getJSON(`${API}/en/cards`)]);

  const cards = new Map<string, CatalogCard>();
  const add = (c: any, lang: 'de' | 'en') => {
    const setId = setIdOf(c.id, c.localId);
    if (skip.has(setId)) return;
    const prev = cards.get(c.id);
    const name = lang === 'de' ? c.name : prev?.name ?? c.name;
    const nameEn = lang === 'en' ? c.name : prev?.nameEn;
    cards.set(c.id, {
      id: c.id,
      localId: c.localId,
      setId,
      name,
      nameEn,
      norm: normalize(name) + (nameEn ? '|' + normalize(nameEn) : ''),
      // prefer the German picture, fall back to the English one
      image: (lang === 'de' ? c.image ?? prev?.image : prev?.image ?? c.image) ?? undefined,
      order: sets.get(setId)?.order ?? -1,
    });
  };
  for (const c of cardsEn as any[]) add(c, 'en');
  for (const c of cardsDe as any[]) add(c, 'de');

  onStep?.('Speichern …');
  await db.transaction('rw', db.catalog, db.sets, db.meta, async () => {
    await db.catalog.clear();
    await db.sets.clear();
    await db.sets.bulkPut([...sets.values()]);
    await db.catalog.bulkPut([...cards.values()]);
    await setMeta('catalogAt', Date.now());
  });
  return cards.size;
}

export async function catalogAge(): Promise<number | null> {
  const at = await getMeta<number>('catalogAt');
  return at ? Date.now() - at : null;
}

/** Full card data, German first, English as fallback. Uses the cache unless it is older than maxAge. */
export async function loadDetail(id: string, maxAge = PRICE_MAX_AGE): Promise<CardDetail | undefined> {
  const cached = await db.details.get(id);
  if (cached && Date.now() - cached.fetchedAt < maxAge) return cached;
  if (!navigator.onLine && cached) return cached;
  try {
    let lang: 'de' | 'en' = 'de';
    let data = await getJSON(`${API}/de/cards/${encodeURIComponent(id)}`);
    if (!data) { lang = 'en'; data = await getJSON(`${API}/en/cards/${encodeURIComponent(id)}`); }
    if (!data) return cached;
    const detail: CardDetail = { id, lang, data, fetchedAt: Date.now() };
    await db.details.put(detail);
    await storePrice(id, data);
    return detail;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

const num = (v: any): number | null => (typeof v === 'number' && v > 0 ? v : null);

/**
 * Cardmarket prices from TCGdex. Note: the "-holo" fields are the REVERSE holo
 * version; for holo-only cards the price sits in the plain fields.
 */
export function pricesFrom(data: any): Omit<Price, 'cardId' | 'updated'> | null {
  const cm = data?.pricing?.cardmarket;
  if (!cm) return null;
  return {
    trend: num(cm.trend) ?? num(cm.avg) ?? num(cm.avg30),
    trendReverse: num(cm['trend-holo']) ?? num(cm['avg-holo']) ?? num(cm['avg30-holo']),
    avg30: num(cm.avg30),
  };
}

async function storePrice(cardId: string, data: any) {
  const p = pricesFrom(data);
  if (!p) return;
  await db.prices.put({ cardId, ...p, updated: Date.now() });
  const date = today();
  const existing = await db.snaps.where('[cardId+date]').equals([cardId, date]).first();
  await db.snaps.put({ id: existing?.id, cardId, date, trend: p.trend, trendReverse: p.trendReverse });
}

/** Value of one physical card, depending on its variant. */
export function valueOf(price: Price | undefined, variant: Variant): number | null {
  if (!price) return null;
  if (variant === 'reverse') return price.trendReverse ?? price.trend;
  return price.trend;
}

/** Refresh details and prices for many cards, a few at a time. */
export async function refreshCards(ids: string[], onProgress?: (done: number, total: number) => void, maxAge = PRICE_MAX_AGE) {
  let done = 0;
  let failed = 0;
  const queue = [...ids];
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift()!;
      try { await loadDetail(id, maxAge); } catch { failed++; }
      onProgress?.(++done, ids.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { done, failed };
}

export function cardmarketUrl(name: string): string {
  return `https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`;
}
