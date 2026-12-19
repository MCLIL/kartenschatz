import type { Condition, EventType, Status, Variant } from './db';

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const euro = (n: number | null | undefined) => (n == null ? '–' : eur.format(n));

export const VARIANT: Record<Variant, string> = { normal: 'Normal', holo: 'Holo', reverse: 'Reverse Holo', firstEdition: '1. Edition' };
export const CONDITION: Record<Condition, string> = { neu: 'Wie neu', gut: 'Gut', bespielt: 'Bespielt' };
export const LANG: Record<string, string> = { de: 'Deutsch', en: 'Englisch', other: 'Andere' };
export const STATUS: Record<Status, string> = { owned: 'In der Sammlung', traded: 'Getauscht', sold: 'Verkauft', gifted: 'Verschenkt', lost: 'Verloren' };
export const EVENT: Record<EventType, string> = { added: 'Neu dazu', traded: 'Getauscht', sold: 'Verkauft', gifted: 'Verschenkt', lost: 'Verloren', restored: 'Zurückgeholt' };

export function dateDe(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function monthDe(iso: string) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
}
export function ago(ms: number) {
  const d = Math.floor(ms / 86_400_000);
  if (d < 1) return 'heute';
  if (d === 1) return 'gestern';
  return `vor ${d} Tagen`;
}

/** Card colours by energy type (German and English names). */
const TYPE_COLOR: Record<string, string> = {
  Feuer: 'fire', Fire: 'fire', Wasser: 'water', Water: 'water', Pflanze: 'grass', Grass: 'grass',
  Elektro: 'elec', Lightning: 'elec', Psycho: 'psy', Psychic: 'psy', Kampf: 'fgt', Fighting: 'fgt',
  Finsternis: 'drk', Darkness: 'drk', Metall: 'mtl', Metal: 'mtl', Drache: 'drg', Dragon: 'drg',
  Fee: 'fairy', Fairy: 'fairy', Farblos: 'col', Colorless: 'col',
};
export const typeClass = (types?: string[]) => (types?.length ? TYPE_COLOR[types[0]] ?? 'col' : 'trn');
