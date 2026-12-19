import { useEffect, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, today, type Condition, type Item, type Variant } from '../db';
import { cardmarketUrl, loadDetail, valueOf } from '../api';
import { addItems, changeStatus, deleteItem, restoreItem, toggleWish, updateItem, type StatusChange } from '../actions';
import { CONDITION, LANG, STATUS, VARIANT, dateDe, euro, typeClass, ago } from '../format';
import { CardImg, Chips, Sheet, go, toast } from '../components/ui';

const VARIANT_ORDER: Variant[] = ['normal', 'holo', 'reverse', 'firstEdition'];

function lastLocation(): string { try { return localStorage.getItem('ks.location') ?? ''; } catch { return ''; } }

export function CardView({ id }: { id: string }) {
  const card = useLiveQuery(() => db.catalog.get(id), [id]);
  const set = useLiveQuery(async () => (card ? db.sets.get(card.setId) : undefined), [card?.setId]);
  const detail = useLiveQuery(() => db.details.get(id), [id]);
  const price = useLiveQuery(() => db.prices.get(id), [id]);
  const snaps = useLiveQuery(() => db.snaps.where('cardId').equals(id).sortBy('date'), [id]);
  const items = useLiveQuery(() => db.items.where('cardId').equals(id).sortBy('addedAt'), [id]);
  const wished = useLiveQuery(async () => !!(await db.wishes.get(id)), [id]);
  const events = useLiveQuery(() => db.events.where('cardId').equals(id).toArray(), [id]);

  const [loadErr, setLoadErr] = useState('');
  const [statusFor, setStatusFor] = useState<{ item: Item; status: StatusChange['status'] } | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);

  useEffect(() => {
    setLoadErr('');
    loadDetail(id).catch(() => setLoadErr('Kartendaten konnten nicht geladen werden. Ohne Internet siehst du nur, was schon gespeichert ist.'));
  }, [id]);

  const d = detail?.data;
  const name = card?.name ?? d?.name ?? '…';
  const variants = VARIANT_ORDER.filter(v => d?.variants?.[v]);
  const avail: Variant[] = variants.length ? variants : ['normal', 'reverse', 'holo'];
  const owned = (items ?? []).filter(i => i.status === 'owned');
  const gone = (items ?? []).filter(i => i.status !== 'owned');
  const lastEvent = (it: Item) => (events ?? []).filter(e => e.itemId === it.id && e.type !== 'added').sort((a, b) => b.createdAt - a.createdAt)[0];

  if (card === undefined && detail === undefined && !loadErr) return <p class="none">Lade …</p>;

  return (
    <>
      <div class="crumbs">
        <button class="link" onClick={() => history.length > 1 ? history.back() : go('')}>‹ Zurück</button>
      </div>

      <div class={`card-hero ${typeClass(d?.types)}`}>
        <div class="hero-img"><CardImg base={card?.image ?? d?.image} name={name} quality="high" /></div>
        <div class="hero-info">
          <h1>{name}</h1>
          <p class="sub">{set?.name ?? d?.set?.name ?? ''} · Nr. {card?.localId ?? d?.localId}{set?.official ? '/' + set.official : ''}{d?.set?.id && detail?.lang === 'en' ? ' · nur englische Daten' : ''}</p>
          <dl class="facts">
            {d?.category && <><dt>Art</dt><dd>{d.category}{d.trainerType ? ' · ' + d.trainerType : ''}{d.energyType ? ' · ' + d.energyType : ''}</dd></>}
            {d?.types?.length > 0 && <><dt>Typ</dt><dd>{d.types.join(', ')}</dd></>}
            {d?.stage && <><dt>Stufe</dt><dd>{d.stage}</dd></>}
            {d?.hp && <><dt>KP</dt><dd>{d.hp}</dd></>}
            {d?.rarity && <><dt>Seltenheit</dt><dd>{d.rarity}</dd></>}
            {d?.illustrator && <><dt>Illustration</dt><dd>{d.illustrator}</dd></>}
          </dl>

          <div class="price">
            <div>
              <span class="label">Cardmarket-Trend</span>
              <b>{euro(price?.trend)}</b>
              {price?.trendReverse != null && <span class="alt">Reverse Holo {euro(price.trendReverse)}</span>}
            </div>
            <Spark values={(snaps ?? []).map(s => s.trend).filter((v): v is number => v != null)} />
            <span class="note">{price ? `Stand ${ago(Date.now() - price.updated)} · Richtwert, Zustand und Sprache zählen nicht mit` : 'Noch kein Preis bekannt'}</span>
          </div>
          {loadErr && <p class="err">{loadErr}</p>}
          <div class="row">
            <button class={wished ? 'btn ghost on' : 'btn ghost'} onClick={() => toggleWish(id)} aria-pressed={!!wished}>{wished ? '★ Auf der Wunschliste' : '☆ Auf die Wunschliste'}</button>
            <a class="btn ghost" href={cardmarketUrl(name)} target="_blank" rel="noopener">Auf Cardmarket ansehen</a>
          </div>
        </div>
      </div>

      <AddForm cardId={id} name={name} variants={avail} />

      {owned.length > 0 && (
        <section class="panel">
          <h2>In deiner Sammlung · {owned.length}</h2>
          <ul class="copies">
            {owned.map(it => (
              <li>
                <div class="copy-info">
                  <b>{VARIANT[it.variant]} · {LANG[it.lang] ?? it.lang} · {CONDITION[it.condition]}</b>
                  <span>{it.location ? `Ablage: ${it.location} · ` : ''}seit {dateDe(today(new Date(it.addedAt)))} · {euro(valueOf(price, it.variant))}</span>
                </div>
                <label class="switch">
                  <input type="checkbox" checked={it.tradeList} onChange={e => updateItem(it.id, { tradeList: e.currentTarget.checked })} />
                  <span>Tauschliste</span>
                </label>
                <div class="copy-acts">
                  <button class="btn small" onClick={() => setStatusFor({ item: it, status: 'traded' })}>Getauscht</button>
                  <button class="btn small" onClick={() => setStatusFor({ item: it, status: 'sold' })}>Verkauft</button>
                  <button class="btn small ghost" onClick={() => setStatusFor({ item: it, status: 'gifted' })}>Verschenkt</button>
                  <button class="btn small ghost" onClick={() => setEditing(it)}>Mehr …</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {gone.length > 0 && (
        <section class="panel muted">
          <h2>Abgegeben · {gone.length}</h2>
          <ul class="copies">
            {gone.map(it => {
              const ev = lastEvent(it);
              return (
                <li>
                  <div class="copy-info">
                    <b>{STATUS[it.status]}{ev ? ' am ' + dateDe(ev.date) : ''}</b>
                    <span>
                      {[VARIANT[it.variant], ev?.partner && (it.status === 'sold' ? 'an ' : it.status === 'traded' ? 'mit ' : 'an ') + ev.partner,
                        ev?.counterpart && 'bekommen: ' + ev.counterpart, ev?.price != null && 'für ' + euro(ev.price), ev?.note].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <div class="copy-acts">
                    <button class="btn small ghost" onClick={async () => { await restoreItem(it.id); toast(`${name} ist wieder in der Sammlung`); }}>Zurückholen</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {statusFor && <StatusSheet name={name} {...statusFor} onClose={() => setStatusFor(null)} />}
      {editing && <EditSheet item={editing} name={name} variants={avail} onClose={() => setEditing(null)}
        onLost={() => { setStatusFor({ item: editing, status: 'lost' }); setEditing(null); }} />}
    </>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  return (
    <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={`Preisverlauf, ${up ? 'gestiegen' : 'gefallen'}`}>
      <polyline points={pts} fill="none" stroke={up ? 'var(--good)' : 'var(--red)'} stroke-width="2.5" vector-effect="non-scaling-stroke" />
    </svg>
  );
}

function AddForm({ cardId, name, variants }: { cardId: string; name: string; variants: Variant[] }) {
  const [variant, setVariant] = useState<Variant>(variants[0]);
  const [lang, setLang] = useState('de');
  const [condition, setCondition] = useState<Condition>('neu');
  const [count, setCount] = useState(1);
  const [location, setLocation] = useState(lastLocation);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!variants.includes(variant)) setVariant(variants[0]); }, [variants.join()]);

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    try {
      const ids = await addItems({ cardId, variant, lang, condition, location, count });
      try { localStorage.setItem('ks.location', location.trim()); } catch {}
      setCount(1);
      toast(`${count > 1 ? count + '× ' : ''}${name} ist jetzt in deiner Sammlung`, async () => { for (const i of ids) await deleteItem(i); });
    } finally { setBusy(false); }
  };

  return (
    <form class="panel add" onSubmit={submit}>
      <h2>Zur Sammlung hinzufügen</h2>
      <div class="field"><span>Version</span><Chips label="Version" value={variant} onChange={setVariant} options={variants.map(v => [v, VARIANT[v]])} /></div>
      <div class="field"><span>Sprache</span><Chips label="Sprache" value={lang} onChange={setLang} options={[['de', 'Deutsch'], ['en', 'Englisch'], ['other', 'Andere']]} /></div>
      <div class="field"><span>Zustand</span><Chips label="Zustand" value={condition} onChange={setCondition} options={[['neu', 'Wie neu'], ['gut', 'Gut'], ['bespielt', 'Bespielt']]} /></div>
      <div class="field two">
        <label><span>Wo liegt sie?</span>
          <input id="ablage" class="input" value={location} placeholder="z. B. Ordner 1, Seite 3" onInput={e => setLocation(e.currentTarget.value)} /></label>
        <div><span>Anzahl</span>
          <div class="stepper">
            <button type="button" aria-label="Eine weniger" onClick={() => setCount(c => Math.max(1, c - 1))}>−</button>
            <output aria-live="polite">{count}</output>
            <button type="button" aria-label="Eine mehr" onClick={() => setCount(c => Math.min(50, c + 1))}>+</button>
          </div>
        </div>
      </div>
      <button class="btn big" disabled={busy}>{count > 1 ? `${count} Karten hinzufügen` : 'Hinzufügen'}</button>
    </form>
  );
}

const STATUS_TEXT: Record<StatusChange['status'], { title: string; partner: string; save: string }> = {
  traded: { title: 'Getauscht', partner: 'Mit wem hast du getauscht?', save: 'Tausch speichern' },
  sold: { title: 'Verkauft', partner: 'An wen?', save: 'Verkauf speichern' },
  gifted: { title: 'Verschenkt', partner: 'An wen?', save: 'Speichern' },
  lost: { title: 'Verloren', partner: '', save: 'Als verloren markieren' },
};

function StatusSheet({ item, status, name, onClose }: { item: Item; status: StatusChange['status']; name: string; onClose: () => void }) {
  const t = STATUS_TEXT[status];
  const [date, setDate] = useState(today());
  const [partner, setPartner] = useState('');
  const [counterpart, setCounterpart] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');

  const save = async (e: Event) => {
    e.preventDefault();
    const p = parseFloat(price.replace(',', '.'));
    const undo = await changeStatus(item.id, {
      status, date, partner, note,
      counterpart: status === 'traded' ? counterpart : undefined,
      price: status === 'sold' && !isNaN(p) ? p : undefined,
    });
    onClose();
    toast(`${name}: ${t.title}`, undo);
  };

  return (
    <Sheet title={`${name} – ${t.title}`} onClose={onClose}>
      <form class="form" onSubmit={save}>
        {t.partner && <label><span>{t.partner}</span><input id="st-partner" class="input" value={partner} onInput={e => setPartner(e.currentTarget.value)} placeholder="Name" /></label>}
        {status === 'traded' && (
          <label><span>Was hast du dafür bekommen?</span>
            <input id="st-counter" class="input" value={counterpart} onInput={e => setCounterpart(e.currentTarget.value)} placeholder="z. B. Mewtu aus 151" />
            <small>Trag die neue Karte danach unter „Hinzufügen“ ein.</small></label>
        )}
        {status === 'sold' && (
          <label><span>Für wie viel? (€)</span><input id="st-price" class="input" inputMode="decimal" value={price} onInput={e => setPrice(e.currentTarget.value)} placeholder="0,00" /></label>
        )}
        <label><span>Wann?</span><input id="st-date" class="input" type="date" value={date} max={today()} onInput={e => setDate(e.currentTarget.value)} /></label>
        <label><span>Notiz</span><input id="st-note" class="input" value={note} onInput={e => setNote(e.currentTarget.value)} placeholder="optional" /></label>
        <button class="btn big">{t.save}</button>
      </form>
    </Sheet>
  );
}

function EditSheet({ item, name, variants, onClose, onLost }: { item: Item; name: string; variants: Variant[]; onClose: () => void; onLost: () => void }) {
  const [variant, setVariant] = useState(item.variant);
  const [lang, setLang] = useState(item.lang);
  const [condition, setCondition] = useState(item.condition);
  const [location, setLocation] = useState(item.location);
  const [note, setNote] = useState(item.note);
  const [confirmDel, setConfirmDel] = useState(false);
  const vs = variants.includes(item.variant) ? variants : [...variants, item.variant];

  return (
    <Sheet title={`${name} bearbeiten`} onClose={onClose}>
      <form class="form" onSubmit={async e => { e.preventDefault(); await updateItem(item.id, { variant, lang, condition, location: location.trim(), note }); onClose(); toast('Gespeichert'); }}>
        <div class="field"><span>Version</span><Chips label="Version" value={variant} onChange={setVariant} options={vs.map(v => [v, VARIANT[v]])} /></div>
        <div class="field"><span>Sprache</span><Chips label="Sprache" value={lang} onChange={setLang} options={[['de', 'Deutsch'], ['en', 'Englisch'], ['other', 'Andere']]} /></div>
        <div class="field"><span>Zustand</span><Chips label="Zustand" value={condition} onChange={setCondition} options={[['neu', 'Wie neu'], ['gut', 'Gut'], ['bespielt', 'Bespielt']]} /></div>
        <label><span>Wo liegt sie?</span><input id="ed-loc" class="input" value={location} onInput={e => setLocation(e.currentTarget.value)} /></label>
        <label><span>Notiz</span><input id="ed-note" class="input" value={note} onInput={e => setNote(e.currentTarget.value)} /></label>
        <button class="btn big">Speichern</button>
      </form>
      <div class="danger">
        <button class="btn ghost" onClick={onLost}>Verloren gegangen</button>
        {confirmDel ? (
          <button class="btn red" onClick={async () => { const undo = await deleteItem(item.id); onClose(); toast('Karte entfernt', undo); }}>Wirklich entfernen</button>
        ) : (
          <button class="btn ghost" onClick={() => setConfirmDel(true)}>Aus Versehen eingetragen – entfernen</button>
        )}
      </div>
    </Sheet>
  );
}
