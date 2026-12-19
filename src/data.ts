import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CatalogCard, type CardDetail, type Item, type Price, type SetInfo } from './db';
import { valueOf } from './api';

/** Everything about one card that we own (or owned) in one place. */
export interface Group {
  card: CatalogCard;
  set?: SetInfo;
  detail?: CardDetail;
  price?: Price;
  items: Item[];        // all copies, any status
  owned: Item[];        // copies still in the collection
  value: number;        // value of the owned copies
  lastAdded: number;
}

export interface CollectionData {
  groups: Group[];
  wishes: { card: CatalogCard; set?: SetInfo; price?: Price; detail?: CardDetail }[];
  ownedCount: number;
  value: number;
}

export function useCollection(): CollectionData | undefined {
  return useLiveQuery(async () => {
    const [items, wishes] = await Promise.all([db.items.toArray(), db.wishes.toArray()]);
    const ids = [...new Set([...items.map(i => i.cardId), ...wishes.map(w => w.cardId)])];
    const [cards, details, prices] = await Promise.all([db.catalog.bulkGet(ids), db.details.bulkGet(ids), db.prices.bulkGet(ids)]);
    const setIds = [...new Set(cards.filter(Boolean).map(c => c!.setId))];
    const sets = await db.sets.bulkGet(setIds);
    const setMap = new Map(sets.filter(Boolean).map(s => [s!.id, s!]));
    const info = new Map(ids.map((id, i) => [id, { card: cards[i], detail: details[i], price: prices[i] }]));

    const byCard = new Map<string, Item[]>();
    for (const it of items) (byCard.get(it.cardId) ?? byCard.set(it.cardId, []).get(it.cardId)!).push(it);

    const groups: Group[] = [];
    let ownedCount = 0;
    let value = 0;
    for (const [cardId, list] of byCard) {
      const inf = info.get(cardId)!;
      // a card that vanished from the catalog still shows with what we know
      const card = inf.card ?? { id: cardId, localId: cardId.split('-').pop() ?? '', setId: '', name: inf.detail?.data?.name ?? cardId, norm: '', order: -1 };
      const owned = list.filter(i => i.status === 'owned');
      const v = owned.reduce((s, i) => s + (valueOf(inf.price, i.variant) ?? 0), 0);
      ownedCount += owned.length;
      value += v;
      groups.push({
        card, set: setMap.get(card.setId), detail: inf.detail, price: inf.price, items: list, owned,
        value: v, lastAdded: Math.max(...list.map(i => i.addedAt)),
      });
    }
    const wishList = wishes
      .map(w => info.get(w.cardId))
      .filter(x => x?.card)
      .map(x => ({ card: x!.card!, set: setMap.get(x!.card!.setId), price: x!.price, detail: x!.detail }));
    return { groups, wishes: wishList, ownedCount, value };
  }, []);
}
