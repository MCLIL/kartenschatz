import { db, getMeta, setMeta, today, uid, type Condition, type EventType, type Item, type ItemEvent, type Status, type Variant } from './db';

export interface NewItem {
  cardId: string;
  variant: Variant;
  lang: string;
  condition: Condition;
  location: string;
  count: number;
}

export async function addItems(n: NewItem): Promise<string[]> {
  const now = Date.now();
  const items: Item[] = Array.from({ length: Math.max(1, n.count) }, () => ({
    id: uid(), cardId: n.cardId, variant: n.variant, lang: n.lang, condition: n.condition,
    status: 'owned', tradeList: false, location: n.location.trim(), note: '', addedAt: now, updatedAt: now,
  }));
  await db.transaction('rw', db.items, db.events, db.wishes, async () => {
    await db.items.bulkAdd(items);
    await db.events.bulkAdd(items.map(i => ({ itemId: i.id, cardId: i.cardId, type: 'added' as const, date: today(), createdAt: now })));
    await db.wishes.delete(n.cardId); // got it: no longer on the wish list
  });
  // ask Safari to keep our data (works best once the app is on the home screen)
  navigator.storage?.persist?.().catch(() => {});
  return items.map(i => i.id);
}

export interface StatusChange {
  status: Exclude<Status, 'owned'>;
  date: string;
  partner?: string;
  price?: number;
  counterpart?: string;
  note?: string;
}

const EVENT_OF: Record<StatusChange['status'], EventType> = { traded: 'traded', sold: 'sold', gifted: 'gifted', lost: 'lost' };

/** Marks a card as traded / sold / gifted / lost. Returns a function that undoes it. */
export async function changeStatus(itemId: string, ch: StatusChange): Promise<() => Promise<void>> {
  const item = await db.items.get(itemId);
  if (!item) throw new Error('Karte nicht gefunden');
  const before = { ...item };
  const ev: ItemEvent = {
    itemId, cardId: item.cardId, type: EVENT_OF[ch.status], date: ch.date || today(),
    partner: ch.partner?.trim() || undefined, price: ch.price, counterpart: ch.counterpart?.trim() || undefined,
    note: ch.note?.trim() || undefined, createdAt: Date.now(),
  };
  let evId = 0;
  await db.transaction('rw', db.items, db.events, async () => {
    await db.items.update(itemId, { status: ch.status, tradeList: false, updatedAt: Date.now() });
    evId = await db.events.add(ev);
  });
  return async () => {
    await db.transaction('rw', db.items, db.events, async () => {
      await db.items.put(before);
      await db.events.delete(evId);
    });
  };
}

/** Brings a traded / sold card back into the collection (e.g. if it was a mistake). */
export async function restoreItem(itemId: string) {
  const item = await db.items.get(itemId);
  if (!item) return;
  await db.transaction('rw', db.items, db.events, async () => {
    await db.items.update(itemId, { status: 'owned', updatedAt: Date.now() });
    await db.events.add({ itemId, cardId: item.cardId, type: 'restored', date: today(), createdAt: Date.now() });
  });
}

export async function updateItem(itemId: string, patch: Partial<Pick<Item, 'variant' | 'lang' | 'condition' | 'location' | 'note' | 'tradeList'>>) {
  await db.items.update(itemId, { ...patch, updatedAt: Date.now() });
}

/** Removes a card that was added by mistake, including its history. Returns undo. */
export async function deleteItem(itemId: string): Promise<() => Promise<void>> {
  const item = await db.items.get(itemId);
  const events = await db.events.where('itemId').equals(itemId).toArray();
  await db.transaction('rw', db.items, db.events, async () => {
    await db.items.delete(itemId);
    await db.events.where('itemId').equals(itemId).delete();
  });
  return async () => {
    if (!item) return;
    await db.transaction('rw', db.items, db.events, async () => {
      await db.items.put(item);
      await db.events.bulkPut(events);
    });
  };
}

export async function toggleWish(cardId: string) {
  if (await db.wishes.get(cardId)) await db.wishes.delete(cardId);
  else await db.wishes.put({ cardId, addedAt: Date.now() });
}

/* ---------- backup ---------- */

const BACKUP_TABLES = ['items', 'events', 'wishes', 'prices', 'snaps', 'details'] as const;

export async function buildBackup(): Promise<Blob> {
  const data: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) data[t] = await db.table(t).toArray();
  const json = JSON.stringify({ app: 'kartenschatz', version: 1, exportedAt: new Date().toISOString(), ...data });
  return new Blob([json], { type: 'application/json' });
}

/** Hands the backup to the iPad share sheet ("In Dateien sichern"), or downloads it. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await buildBackup();
  const name = `kartenschatz-sicherung-${today()}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Kartenschatz-Sicherung' });
      await setMeta('backupAt', Date.now());
      return 'shared';
    }
  } catch (e: any) {
    if (e?.name === 'AbortError') return 'cancelled';
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await setMeta('backupAt', Date.now());
  return 'downloaded';
}

export async function readBackup(file: File): Promise<{ data: any; items: number }> {
  const data = JSON.parse(await file.text());
  if (data?.app !== 'kartenschatz' || !Array.isArray(data.items)) throw new Error('Das ist keine Kartenschatz-Sicherung.');
  return { data, items: data.items.length };
}

/** Replaces the collection with the backup. */
export async function restoreBackup(data: any) {
  await db.transaction('rw', BACKUP_TABLES.map(t => db.table(t)), async () => {
    for (const t of BACKUP_TABLES) {
      await db.table(t).clear();
      if (Array.isArray(data[t])) await db.table(t).bulkPut(data[t]);
    }
  });
}

export async function lastBackupAt(): Promise<number | undefined> {
  return getMeta<number>('backupAt');
}
