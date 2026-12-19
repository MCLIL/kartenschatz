import { db, type CatalogCard } from './db';
import { normalize, normNumber } from './api';

export interface Query {
  text: string;          // normalised name part
  number?: string;       // card number without leading zeros
  setSize?: number;      // the "/165" part
}

/**
 * Understands what a child would type or what OCR would read:
 *   "glurak"            -> name
 *   "glurak ex 6"       -> name + number
 *   "006/165"           -> number + set size
 *   "pikachu 25/165"    -> all three
 */
export function parseQuery(input: string): Query {
  let rest = input.trim();
  const q: Query = { text: '' };
  const slash = rest.match(/([a-z]*\d+[a-z]?)\s*\/\s*([a-z]*\d+)/i);
  if (slash) {
    q.number = normNumber(slash[1]);
    const size = parseInt(slash[2].replace(/\D/g, ''), 10);
    if (size) q.setSize = size;
    rest = rest.replace(slash[0], ' ');
  } else {
    const trailing = rest.match(/(?:^|\s)#?(\d{1,3})$/);
    if (trailing && rest.replace(trailing[0], '').trim()) {
      q.number = normNumber(trailing[1]);
      rest = rest.replace(trailing[0], ' ');
    }
  }
  q.text = normalize(rest);
  return q;
}

export async function searchCatalog(input: string, limit = 80): Promise<{ cards: CatalogCard[]; more: boolean }> {
  const q = parseQuery(input);
  if (!q.text && !q.number) return { cards: [], more: false };

  let candidates: CatalogCard[];
  if (q.setSize) {
    // the printed set size narrows it down to very few sets
    const sets = await db.sets.where('official').equals(q.setSize).primaryKeys();
    candidates = sets.length ? await db.catalog.where('setId').anyOf(sets as string[]).toArray() : [];
  } else {
    candidates = await db.catalog.toArray();
  }

  const hits = candidates.filter(c =>
    (!q.number || normNumber(c.localId) === q.number) &&
    (!q.text || c.norm.includes(q.text)));

  const exact = (c: CatalogCard) => (q.text && c.norm.split('|').includes(q.text) ? 1 : 0);
  hits.sort((a, b) => exact(b) - exact(a) || b.order - a.order || a.localId.localeCompare(b.localId, 'de', { numeric: true }));
  return { cards: hits.slice(0, limit), more: hits.length > limit };
}
