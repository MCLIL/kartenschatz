import Dexie, { type Table } from 'dexie';

/** One entry of the card catalog: every card that exists (not what we own). */
export interface CatalogCard {
  id: string;          // TCGdex id, e.g. "sv03.5-006"
  localId: string;     // number printed on the card, e.g. "006"
  setId: string;       // e.g. "sv03.5"
  name: string;        // German name if known, else English
  nameEn?: string;
  norm: string;        // normalised names for search (de + en)
  image?: string;      // base image URL without quality/extension
  order: number;       // set order, higher = newer
}

export interface SetInfo {
  id: string;
  name: string;
  official: number;    // the "/165" printed on the cards
  total: number;
  logo?: string;
  symbol?: string;
  order: number;
}

/** Full card data from the API, cached. */
export interface CardDetail {
  id: string;
  lang: 'de' | 'en';
  data: any;
  fetchedAt: number;
}

export type Variant = 'normal' | 'holo' | 'reverse' | 'firstEdition';
export type Condition = 'neu' | 'gut' | 'bespielt';
export type Status = 'owned' | 'traded' | 'sold' | 'gifted' | 'lost';

/** A physical card in the collection. */
export interface Item {
  id: string;
  cardId: string;
  variant: Variant;
  lang: string;        // de, en, other
  condition: Condition;
  status: Status;
  tradeList: boolean;
  location: string;
  note: string;
  addedAt: number;
  updatedAt: number;
}

export type EventType = 'added' | 'traded' | 'sold' | 'gifted' | 'lost' | 'restored';

export interface ItemEvent {
  id?: number;
  itemId: string;
  cardId: string;
  type: EventType;
  date: string;        // local date YYYY-MM-DD
  partner?: string;
  price?: number;
  counterpart?: string;
  note?: string;
  createdAt: number;
}

/** Latest price per card (Cardmarket, EUR). */
export interface Price {
  cardId: string;
  trend: number | null;        // normal / holo version
  trendReverse: number | null; // reverse holo version
  avg30: number | null;
  updated: number;
}

/** One price per card and day, so a price history builds up over time. */
export interface PriceSnap {
  id?: number;
  cardId: string;
  date: string;
  trend: number | null;
  trendReverse: number | null;
}

export interface Wish { cardId: string; addedAt: number }
export interface Meta { key: string; value: any }

class KartenDB extends Dexie {
  catalog!: Table<CatalogCard, string>;
  sets!: Table<SetInfo, string>;
  details!: Table<CardDetail, string>;
  items!: Table<Item, string>;
  events!: Table<ItemEvent, number>;
  prices!: Table<Price, string>;
  snaps!: Table<PriceSnap, number>;
  wishes!: Table<Wish, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('kartenschatz');
    this.version(1).stores({
      catalog: 'id, setId, localId',
      sets: 'id, official',
      details: 'id',
      items: 'id, cardId, status, addedAt',
      events: '++id, itemId, cardId, date, createdAt',
      prices: 'cardId',
      snaps: '++id, &[cardId+date], cardId',
      wishes: 'cardId',
      meta: 'key',
    });
  }
}

export const db = new KartenDB();

export async function getMeta<T = any>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value;
}
export async function setMeta(key: string, value: any) {
  await db.meta.put({ key, value });
}

/** Local date as YYYY-MM-DD (not UTC). */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function uid(): string {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
}
