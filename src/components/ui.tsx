import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { imageUrl } from '../api';

/* ---------- navigation ---------- */

export function go(path: string) {
  location.hash = path ? '#/' + path : '';
}

export function useRoute(): string[] {
  const read = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const [r, setR] = useState(read);
  useEffect(() => {
    const on = () => { setR(read()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}

/* ---------- toast with optional undo ---------- */

interface ToastMsg { text: string; undo?: () => Promise<void> | void; id: number }
let pushToast: (t: ToastMsg) => void = () => {};
let toastId = 0;
export function toast(text: string, undo?: () => Promise<void> | void) {
  pushToast({ text, undo, id: ++toastId });
}

export function Toasts() {
  const [t, setT] = useState<ToastMsg | null>(null);
  useEffect(() => { pushToast = setT; }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => setT(cur => (cur?.id === t.id ? null : cur)), t.undo ? 7000 : 3500);
    return () => clearTimeout(h);
  }, [t]);
  if (!t) return null;
  return (
    <div class="toast" role="status">
      <span>{t.text}</span>
      {t.undo && <button class="link" onClick={async () => { await t.undo!(); setT(null); }}>Rückgängig</button>}
    </div>
  );
}

/* ---------- bottom sheet / dialog ---------- */

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.classList.add('locked');
    return () => { removeEventListener('keydown', k); document.body.classList.remove('locked'); };
  }, []);
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div class="sheet-head">
          <h2>{title}</h2>
          <button class="icon" aria-label="Schließen" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- choice chips ---------- */

export function Chips<T extends string>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div class="chips" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button type="button" role="radio" aria-checked={v === value} class={v === value ? 'chip on' : 'chip'} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

/* ---------- card picture ---------- */

export function CardImg({ base, name, cls, quality = 'low' }: { base?: string; name: string; cls?: string; quality?: 'low' | 'high' }) {
  const [broken, setBroken] = useState(false);
  const src = imageUrl(base, quality);
  if (!src || broken) {
    return <div class={`card-img ph ${cls ?? ''}`}><span>{name}</span></div>;
  }
  return <img class={`card-img ${cls ?? ''}`} src={src} alt={name} loading="lazy" decoding="async" onError={() => setBroken(true)} />;
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <div class="empty-art" aria-hidden="true"><span /><span /><span /></div>
      <h2>{title}</h2>
      {children}
    </div>
  );
}
