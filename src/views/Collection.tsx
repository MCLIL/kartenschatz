import { useEffect, useMemo, useState } from 'preact/hooks';
import { useCollection, type Group } from '../data';
import { normalize, refreshCards, PRICE_MAX_AGE } from '../api';
import { lastBackupAt } from '../actions';
import { euro, typeClass } from '../format';
import { CardImg, Empty, go } from '../components/ui';

type Filter = string; // 'alle' | 'pokemon' | 'trainer' | 'energie' | 'tausch' | 'doppelt' | 'wunsch' | 'weg' | 'typ:<Typ>'
type Sort = 'neu' | 'wert' | 'name' | 'set';

const SORTS: [Sort, string][] = [['neu', 'Neueste zuerst'], ['wert', 'Wertvollste zuerst'], ['name', 'Name A–Z'], ['set', 'Nach Set']];

function remembered<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => { try { return (localStorage.getItem(key) as T) || fallback; } catch { return fallback; } });
  return [v, (n: T) => { setV(n); try { localStorage.setItem(key, n); } catch {} }];
}

export function Collection() {
  const data = useCollection();
  const [filter, setFilter] = remembered<Filter>('ks.filter', 'alle');
  const [sort, setSort] = remembered<Sort>('ks.sort', 'neu');
  const [text, setText] = useState('');
  const [banner, setBanner] = useState<'install' | 'backup' | null>(null);

  // quietly refresh prices of owned cards that are older than a day
  useEffect(() => {
    if (!data || !navigator.onLine) return;
    const stale = data.groups.filter(g => g.owned.length && (!g.price || Date.now() - g.price.updated > PRICE_MAX_AGE)).map(g => g.card.id);
    if (stale.length) refreshCards(stale.slice(0, 200)).catch(() => {});
  }, [!!data]);

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (navigator as any).standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !standalone) { setBanner('install'); return; }
    if (!data?.ownedCount) return;
    lastBackupAt().then(at => { if (!at || Date.now() - at > 30 * 86_400_000) setBanner('backup'); });
  }, [!!data?.ownedCount]);

  const types = useMemo(() => {
    const t = new Map<string, number>();
    data?.groups.forEach(g => g.owned.length && g.detail?.data?.types?.forEach((x: string) => t.set(x, (t.get(x) ?? 0) + 1)));
    return [...t.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [data]);

  if (!data) return null;

  const filters: [Filter, string][] = [
    ['alle', 'Alle'], ['pokemon', 'Pokémon'], ['trainer', 'Trainer'], ['energie', 'Energie'],
    ['tausch', 'Tauschliste'], ['doppelt', 'Doppelte'], ['wunsch', `Wunschliste${data.wishes.length ? ' · ' + data.wishes.length : ''}`], ['weg', 'Abgegeben'],
    ...types.map(t => ['typ:' + t, t] as [Filter, string]),
  ];

  const q = normalize(text);
  const cat = (g: { detail?: any }) => normalize(g.detail?.data?.category ?? '');
  let list: Group[] = data.groups.filter(g => {
    if (filter === 'weg') return g.items.some(i => i.status !== 'owned');
    if (!g.owned.length) return false;
    if (filter === 'pokemon') return cat(g) === 'pokemon';
    if (filter === 'trainer') return cat(g) === 'trainer';
    if (filter === 'energie') return cat(g) === 'energie' || cat(g) === 'energy';
    if (filter === 'tausch') return g.owned.some(i => i.tradeList);
    if (filter === 'doppelt') return g.owned.length > 1;
    if (filter.startsWith('typ:')) return g.detail?.data?.types?.includes(filter.slice(4));
    return true;
  });
  if (q) list = list.filter(g => g.card.norm.includes(q) || normalize(g.set?.name ?? '').includes(q));
  list.sort((a, b) =>
    sort === 'wert' ? b.value - a.value :
    sort === 'name' ? a.card.name.localeCompare(b.card.name, 'de') :
    sort === 'set' ? b.card.order - a.card.order || a.card.localId.localeCompare(b.card.localId, 'de', { numeric: true }) :
    b.lastAdded - a.lastAdded);

  const distinct = data.groups.filter(g => g.owned.length).length;

  return (
    <>
      <header class="head">
        <div>
          <h1>Meine Sammlung</h1>
          <p class="sub">{data.ownedCount} Karten · {distinct} verschiedene</p>
        </div>
        <div class="worth" title="Cardmarket-Trendpreise">
          <span>Wert ca.</span>
          <b>{euro(data.value)}</b>
        </div>
      </header>

      {banner === 'install' && (
        <div class="banner">
          <p><b>Tipp:</b> Tippe in Safari auf <b>Teilen</b> und dann <b>„Zum Home-Bildschirm“</b>. Dann startet Kartenschatz wie eine App und deine Sammlung bleibt sicher gespeichert.</p>
          <button class="icon" aria-label="Hinweis schließen" onClick={() => setBanner(null)}>✕</button>
        </div>
      )}
      {banner === 'backup' && (
        <div class="banner">
          <p><b>Zeit für eine Sicherung!</b> Speichere deine Sammlung einmal in „Dateien“, damit nichts verloren geht.</p>
          <button class="btn small" onClick={() => go('mehr')}>Sichern</button>
          <button class="icon" aria-label="Hinweis schließen" onClick={() => setBanner(null)}>✕</button>
        </div>
      )}

      {data.groups.length === 0 && data.wishes.length === 0 ? (
        <Empty title="Noch keine Karten">
          <p>Füge deine erste Karte hinzu: Name eintippen oder die Nummer unten auf der Karte, zum Beispiel „25/165“.</p>
          <button class="btn big" onClick={() => go('neu')}>Erste Karte hinzufügen</button>
        </Empty>
      ) : (
        <>
          <div class="tools">
            <input type="search" class="input" placeholder="In der Sammlung suchen" value={text} onInput={e => setText(e.currentTarget.value)} aria-label="In der Sammlung suchen" />
            <select class="input select" value={sort} onChange={e => setSort(e.currentTarget.value as Sort)} aria-label="Sortieren">
              {SORTS.map(([v, l]) => <option value={v}>{l}</option>)}
            </select>
          </div>
          <div class="chips scrollx" role="tablist" aria-label="Filter">
            {filters.map(([v, l]) => (
              <button role="tab" aria-selected={filter === v} class={filter === v ? 'chip on' : 'chip'} onClick={() => setFilter(v)}>{l}</button>
            ))}
          </div>

          {filter === 'wunsch' ? (
            data.wishes.length ? (
              <div class="grid">
                {data.wishes.map(w => (
                  <button class="tile wish" onClick={() => go('karte/' + w.card.id)}>
                    <CardImg base={w.card.image} name={w.card.name} />
                    <span class="t-name">{w.card.name}</span>
                    <span class="t-meta"><span>{w.set?.name ?? ''} · {w.card.localId}</span><b>{euro(w.price?.trend)}</b></span>
                  </button>
                ))}
              </div>
            ) : <p class="none">Deine Wunschliste ist leer. Auf jeder Karte gibt es einen Stern-Knopf.</p>
          ) : list.length ? (
            <div class="grid">
              {list.map(g => {
                const gone = filter === 'weg';
                const n = gone ? g.items.filter(i => i.status !== 'owned').length : g.owned.length;
                return (
                  <button class={`tile ${typeClass(g.detail?.data?.types)}`} onClick={() => go('karte/' + g.card.id)}>
                    {n > 1 && <span class="count">{n}×</span>}
                    {!gone && g.owned.some(i => i.tradeList) && <span class="flag">Tausch</span>}
                    <CardImg base={g.card.image} name={g.card.name} cls={gone ? 'gone' : ''} />
                    <span class="t-name">{g.card.name}</span>
                    <span class="t-meta"><span>{g.set?.name ?? ''} · {g.card.localId}</span><b>{gone ? '' : euro(g.value || null)}</b></span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p class="none">Hier ist gerade nichts. Probiere einen anderen Filter.</p>
          )}
        </>
      )}
    </>
  );
}
