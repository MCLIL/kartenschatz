import { useEffect, useRef, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CatalogCard } from '../db';
import { searchCatalog } from '../search';
import { CardImg, go } from '../components/ui';

const KEY = 'ks.search';

export function Search() {
  const [text, setText] = useState(() => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } });
  const [res, setRes] = useState<{ cards: CatalogCard[]; more: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const owned = useLiveQuery(async () => {
    const m = new Map<string, number>();
    (await db.items.where('status').equals('owned').toArray()).forEach(i => m.set(i.cardId, (m.get(i.cardId) ?? 0) + 1));
    return m;
  }, []);
  const sets = useLiveQuery(async () => new Map((await db.sets.toArray()).map(s => [s.id, s])), []);

  useEffect(() => { if (!text) input.current?.focus(); }, []);
  useEffect(() => {
    try { sessionStorage.setItem(KEY, text); } catch {}
    const h = setTimeout(() => searchCatalog(text).then(setRes), 180);
    return () => clearTimeout(h);
  }, [text]);

  return (
    <>
      <header class="head">
        <div>
          <h1>Karte hinzufügen</h1>
          <p class="sub">Tippe den Namen oder die Nummer unten links auf der Karte.</p>
        </div>
      </header>
      <form class="searchbar" onSubmit={e => { e.preventDefault(); input.current?.blur(); }}>
        <input ref={input} id="karte-suchen" type="search" class="input big" placeholder="z. B. Pikachu oder 25/165" value={text}
          autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="search"
          onInput={e => setText(e.currentTarget.value)} aria-label="Karte suchen" />
      </form>
      <div class="scan-soon" aria-hidden="true">Kamera-Scan kommt in Phase 2</div>

      {!text.trim() ? (
        <div class="hints">
          <h2>So findest du deine Karte am schnellsten</h2>
          <ul>
            <li><b>Nummer mit Schrägstrich</b> – „6/165“ oder „006/165“ findet fast immer genau die richtige Karte.</li>
            <li><b>Name und Nummer</b> – „Glurak 6“ grenzt die vielen Gluraks ein.</li>
            <li><b>Nur der Name</b> – zeigt alle Versionen, die neuesten zuerst. Deutsche und englische Namen gehen beide.</li>
          </ul>
        </div>
      ) : res && res.cards.length === 0 ? (
        <p class="none">Keine Karte gefunden. Prüfe die Schreibweise oder versuche es nur mit der Nummer, zum Beispiel „25/165“.</p>
      ) : (
        <>
          <div class="grid">
            {res?.cards.map(c => {
              const n = owned?.get(c.id);
              return (
                <button class="tile" onClick={() => go('karte/' + c.id)}>
                  {n ? <span class="count have">{n}× da</span> : null}
                  <CardImg base={c.image} name={c.name} />
                  <span class="t-name">{c.name}</span>
                  <span class="t-meta"><span>{sets?.get(c.setId)?.name ?? c.setId}</span><span>{c.localId}{sets?.get(c.setId)?.official ? '/' + sets.get(c.setId)!.official : ''}</span></span>
                </button>
              );
            })}
          </div>
          {res?.more && <p class="none">Es gibt noch mehr Treffer. Gib die Nummer dazu, um genauer zu suchen.</p>}
        </>
      )}
    </>
  );
}
