import { useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type EventType } from '../db';
import { EVENT, dateDe, euro, monthDe } from '../format';
import { CardImg, Chips, Empty, go } from '../components/ui';

type F = 'alle' | EventType;

export function History() {
  const [f, setF] = useState<F>('alle');
  const data = useLiveQuery(async () => {
    const events = await db.events.toArray();
    events.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const ids = [...new Set(events.map(e => e.cardId))];
    const cards = await db.catalog.bulkGet(ids);
    const map = new Map(ids.map((id, i) => [id, cards[i]]));
    return { events, map };
  }, []);
  if (!data) return null;

  const list = data.events.filter(e => f === 'alle' || e.type === f);
  const soldSum = data.events.filter(e => e.type === 'sold' && e.price != null).reduce((s, e) => s + e.price!, 0);
  const n = (t: EventType) => data.events.filter(e => e.type === t).length;

  const months: [string, typeof list][] = [];
  for (const e of list) {
    const m = e.date.slice(0, 7);
    if (months.at(-1)?.[0] !== m) months.push([m, []]);
    months.at(-1)![1].push(e);
  }

  return (
    <>
      <header class="head">
        <div><h1>Verlauf</h1><p class="sub">Alles, was mit deinen Karten passiert ist.</p></div>
      </header>
      {data.events.length === 0 ? (
        <Empty title="Noch nichts passiert"><p>Sobald du Karten hinzufügst, tauschst oder verkaufst, steht es hier.</p></Empty>
      ) : (
        <>
          <div class="stats">
            <div><b>{n('added')}</b><span>dazubekommen</span></div>
            <div><b>{n('traded')}</b><span>getauscht</span></div>
            <div><b>{n('sold')}</b><span>verkauft</span></div>
            <div><b>{euro(soldSum)}</b><span>eingenommen</span></div>
          </div>
          <Chips label="Filter" value={f} onChange={setF} options={[['alle', 'Alle'], ['added', 'Neu dazu'], ['traded', 'Getauscht'], ['sold', 'Verkauft'], ['gifted', 'Verschenkt']]} />
          {months.map(([m, evs]) => (
            <section class="month">
              <h2>{monthDe(m + '-01')}</h2>
              <ul class="events">
                {evs.map(e => {
                  const c = data.map.get(e.cardId);
                  return (
                    <li>
                      <button class="event" onClick={() => go('karte/' + e.cardId)}>
                        <CardImg base={c?.image} name={c?.name ?? e.cardId} cls="mini" />
                        <span class="ev-text">
                          <b>{c?.name ?? e.cardId}</b>
                          <span>{[e.partner && (e.type === 'traded' ? 'mit ' : 'an ') + e.partner, e.counterpart && 'bekommen: ' + e.counterpart, e.price != null && euro(e.price), e.note].filter(Boolean).join(' · ')}</span>
                        </span>
                        <span class={`ev-tag ${e.type}`}>{EVENT[e.type]}</span>
                        <span class="ev-date">{dateDe(e.date)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
