# Kartenschatz

**App:** https://mclil.github.io/kartenschatz/

Sammelkarten-Inventar als PWA fürs iPad. Phase 1: Karten suchen und hinzufügen, Sammlung mit Wert,
Tausch/Verkauf/Verschenkt mit Verlauf, Wunschliste, Tauschliste, Sicherung als Datei, offline nutzbar.

Kartendaten, Bilder und Cardmarket-Preise kommen von [TCGdex](https://tcgdex.dev) (kostenlos, ohne Schlüssel,
direkt aus dem Browser abrufbar). Alle eigenen Daten liegen nur im Browser des Geräts (IndexedDB).

## Entwickeln

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # fertige App nach dist/
npm run preview    # dist/ lokal ansehen
npm run typecheck
```

## Veröffentlichen

`dist/` ist eine statische Seite und läuft auf jedem HTTPS-Hosting, auch in einem Unterordner
(z. B. GitHub Pages unter `https://<name>.github.io/kartenschatz/`). HTTPS ist Pflicht, sonst
gibt es keinen Service Worker (und in Phase 2 keine Kamera).

## Auf dem iPad installieren

1. Adresse in **Safari** öffnen.
2. **Teilen** → **„Zum Home-Bildschirm“**.
3. Ab jetzt über das Symbol starten. Nur so behält iPadOS die Daten dauerhaft.
4. Unter **Mehr → Sammlung sichern** regelmäßig eine Sicherung in „Dateien“ ablegen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/db.ts` | Datenbank (Dexie/IndexedDB): Katalog, Sets, Exemplare, Ereignisse, Preise, Wunschliste |
| `src/api.ts` | TCGdex: Katalog laden (DE + EN, ohne Pocket-Karten), Kartendetails, Preise |
| `src/search.ts` | Suche nach Name, Nummer und „Nummer/Setgröße“ (z. B. „6/165“) |
| `src/actions.ts` | Hinzufügen, Status ändern (mit Rückgängig), Sicherung exportieren/laden |
| `src/data.ts` | Sammlung zusammengefasst nach Karte, mit Wert |
| `src/views/*` | Bildschirme: Sammlung, Hinzufügen, Karte, Verlauf, Mehr |

### Preise

Cardmarket-Felder von TCGdex: `trend` = normale bzw. Holo-Version, `trend-holo` = **Reverse Holo**.
Bei reinen Holo-Karten steht der Preis im normalen Feld. Der Preis gilt über alle Sprachen hinweg.
Preise eigener Karten werden höchstens einmal am Tag erneuert; pro Tag wird ein Schnappschuss
gespeichert (Preisverlauf).

## Nächste Schritte

- Phase 2: Kamera-Scan mit Texterkennung (Tesseract.js im Web Worker) → Nummer und Name lesen → `searchCatalog`.
- Phase 3: Preisverlauf größer, Schatzkiste, Tausch-Check.
- Phase 4: Set-Fortschritt, Binder-Ansicht, Statistik.
