import { useEffect, useRef, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { catalogAge, refreshCards } from '../api';
import { exportBackup, lastBackupAt, readBackup, restoreBackup } from '../actions';
import { ago, euro } from '../format';
import { useCollection } from '../data';
import { toast } from '../components/ui';

export function Settings({ onResync, syncing }: { onResync: () => void; syncing: { msg: string; error?: string } | null }) {
  const data = useCollection();
  const catalogCount = useLiveQuery(() => db.catalog.count(), []);
  const [catAge, setCatAge] = useState<number | null>(null);
  const [backupAt, setBackupAt] = useState<number | undefined>();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  const [prog, setProg] = useState<string>('');
  const [pending, setPending] = useState<{ data: any; items: number; name: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const reload = () => {
    catalogAge().then(setCatAge);
    lastBackupAt().then(setBackupAt);
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {});
    navigator.storage?.estimate?.().then(e => setUsage(e.usage ? `${(e.usage / 1e6).toFixed(1)} MB belegt` : '')).catch(() => {});
  };
  useEffect(reload, [syncing]);

  const ownedIds = data ? data.groups.filter(g => g.owned.length).map(g => g.card.id) : [];

  return (
    <>
      <header class="head"><div><h1>Mehr</h1><p class="sub">Sicherung, Preise und Einstellungen</p></div></header>

      {data && (
        <div class="stats">
          <div><b>{data.ownedCount}</b><span>Karten</span></div>
          <div><b>{data.groups.filter(g => g.owned.length).length}</b><span>verschiedene</span></div>
          <div><b>{euro(data.value)}</b><span>Wert ca.</span></div>
          <div><b>{data.wishes.length}</b><span>Wünsche</span></div>
        </div>
      )}

      <section class="panel">
        <h2>Sicherung</h2>
        <p>Deine Sammlung ist nur auf diesem iPad gespeichert. Sichere sie regelmäßig in „Dateien“ (zum Beispiel iCloud Drive).</p>
        <p class="note">{backupAt ? `Letzte Sicherung ${ago(Date.now() - backupAt)}.` : 'Noch nie gesichert.'}</p>
        <div class="row">
          <button class="btn" onClick={async () => {
            const r = await exportBackup();
            if (r !== 'cancelled') toast('Sicherung erstellt');
            reload();
          }}>Sammlung sichern</button>
          <button class="btn ghost" onClick={() => file.current?.click()}>Sicherung laden</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!f) return;
            try { setPending({ ...(await readBackup(f)), name: f.name }); }
            catch (err: any) { toast(err?.message ?? 'Datei konnte nicht gelesen werden'); }
          }} />
        </div>
        {pending && (
          <div class="confirm">
            <p><b>{pending.name}</b> enthält {pending.items} Karten. Wenn du sie lädst, wird die Sammlung auf diesem iPad <b>ersetzt</b>.</p>
            <div class="row">
              <button class="btn red" onClick={async () => { await restoreBackup(pending.data); setPending(null); toast('Sicherung geladen'); }}>Ersetzen</button>
              <button class="btn ghost" onClick={() => setPending(null)}>Abbrechen</button>
            </div>
          </div>
        )}
      </section>

      <section class="panel">
        <h2>Preise</h2>
        <p>Preise kommen von Cardmarket über die freie Datenbank TCGdex und werden höchstens einmal am Tag automatisch erneuert.</p>
        <div class="row">
          <button class="btn" disabled={!!prog || !ownedIds.length} onClick={async () => {
            const r = await refreshCards(ownedIds, (d, t) => setProg(`${d} von ${t}`), 0);
            setProg('');
            toast(r.failed ? `${r.failed} Preise konnten nicht geladen werden` : 'Alle Preise sind aktuell');
          }}>{prog ? `Lade Preise … ${prog}` : 'Alle Preise jetzt aktualisieren'}</button>
        </div>
      </section>

      <section class="panel">
        <h2>Kartenliste</h2>
        <p>{catalogCount?.toLocaleString('de-DE')} Karten gespeichert{catAge != null ? `, Stand ${ago(catAge)}` : ''}. Neue Sets kommen beim Aktualisieren dazu (passiert auch automatisch einmal pro Woche).</p>
        <div class="row">
          <button class="btn ghost" disabled={!!syncing && !syncing.error} onClick={onResync}>{syncing && !syncing.error ? syncing.msg : 'Kartenliste aktualisieren'}</button>
        </div>
        {syncing?.error && <p class="err">{syncing.error}</p>}
      </section>

      <section class="panel">
        <h2>Speicher</h2>
        <p>{persisted ? 'Das iPad behält deine Daten dauerhaft.' : 'Das iPad darf deine Daten bei Platzmangel löschen. Installiere die App auf dem Home-Bildschirm und mach regelmäßig Sicherungen.'} {usage}</p>
        {!persisted && (
          <button class="btn ghost" onClick={async () => { const ok = await navigator.storage?.persist?.(); setPersisted(!!ok); toast(ok ? 'Daten werden dauerhaft gespeichert' : 'Das iPad hat das nicht erlaubt – bitte zum Home-Bildschirm hinzufügen'); }}>Dauerhaft speichern anfragen</button>
        )}
      </section>

      <section class="panel muted">
        <h2>Über Kartenschatz</h2>
        <p>Kartendaten, Bilder und Preise: <a href="https://tcgdex.dev" target="_blank" rel="noopener">TCGdex</a>. Preise sind Richtwerte von Cardmarket, der echte Wert hängt vom Zustand ab.</p>
        <p class="note">Privates, inoffizielles Hilfsmittel. Pokémon und zugehörige Namen sind Marken ihrer Inhaber.</p>
      </section>
    </>
  );
}
