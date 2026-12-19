import { useEffect, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { CATALOG_MAX_AGE, catalogAge, syncCatalog } from './api';
import { Toasts, go, useRoute } from './components/ui';
import { Collection } from './views/Collection';
import { Search } from './views/Search';
import { CardView } from './views/CardView';
import { History } from './views/History';
import { Settings } from './views/Settings';

const TABS: [string, string, string][] = [
  ['', 'Sammlung', 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z'],
  ['neu', 'Hinzufügen', 'M12 5v14M5 12h14'],
  ['verlauf', 'Verlauf', 'M12 7v5l3 3M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z'],
  ['mehr', 'Mehr', 'M5 12h.01M12 12h.01M19 12h.01'],
];

export function App() {
  const route = useRoute();
  const catalogCount = useLiveQuery(() => db.catalog.count(), [], -1);
  const [sync, setSync] = useState<{ msg: string; error?: string } | null>(null);

  const runSync = async () => {
    setSync({ msg: 'Verbinde …' });
    try {
      await syncCatalog(msg => setSync({ msg }));
      setSync(null);
    } catch (e: any) {
      setSync({ msg: '', error: navigator.onLine ? String(e?.message ?? e) : 'Keine Internetverbindung.' });
    }
  };

  // first start: load the catalog; later: refresh it quietly once a week
  useEffect(() => {
    if (catalogCount === 0) runSync();
    else if (catalogCount > 0) {
      catalogAge().then(age => {
        if (age != null && age > CATALOG_MAX_AGE && navigator.onLine) syncCatalog().catch(() => {});
      });
    }
  }, [catalogCount === 0, catalogCount > 0]);

  if (catalogCount === -1) return null;
  if (catalogCount === 0) {
    return (
      <main class="onboard">
        <img src="./icon.svg" alt="" width="96" height="96" />
        <h1>Kartenschatz</h1>
        <p>Beim ersten Start lädt die App die Liste aller Sammelkarten, damit du sie später auch ohne Internet findest.</p>
        {sync?.error ? (
          <>
            <p class="err">Das hat nicht geklappt: {sync.error}</p>
            <button class="btn" onClick={runSync}>Nochmal versuchen</button>
          </>
        ) : (
          <p class="loading"><span class="spinner" aria-hidden="true" />{sync?.msg || 'Starte …'}</p>
        )}
      </main>
    );
  }

  const [page, arg] = route;
  let view;
  if (page === 'neu') view = <Search />;
  else if (page === 'karte' && arg) view = <CardView id={arg} />;
  else if (page === 'verlauf') view = <History />;
  else if (page === 'mehr') view = <Settings onResync={runSync} syncing={sync} />;
  else view = <Collection />;

  const active = page === 'karte' ? null : page ?? '';
  return (
    <>
      <main class="page">{view}</main>
      <nav class="tabbar" aria-label="Hauptmenü">
        {TABS.map(([path, label, d]) => (
          <button class={active === path ? 'tab on' : path === 'neu' ? 'tab add' : 'tab'} aria-current={active === path ? 'page' : undefined} onClick={() => go(path)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <Toasts />
    </>
  );
}
