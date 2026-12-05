import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, type Subject } from '../db/local';
import { useImageUrl } from '../lib/useImage';
import { Icon } from './icons';

// ---------------- Toast ----------------
let toastMsg: { text: string; id: number } | null = null;
const toastListeners = new Set<() => void>();
export function toast(text: string) {
  toastMsg = { text, id: Date.now() };
  toastListeners.forEach((l) => l());
}
export function ToastHost() {
  const msg = useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toastMsg,
  );
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!msg) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return msg && visible ? <div className="toast">{msg.text}</div> : null;
}

// ---------------- Paylaşımdan / kameradan gelen dosyalar ----------------
let pendingFiles: Blob[] = [];
export function setPendingFiles(f: Blob[]) {
  pendingFiles = f;
}
export function peekPendingFiles() {
  return pendingFiles;
}
export function clearPendingFiles() {
  pendingFiles = [];
}

/** Kamera / galeri seçicileri. `label` öğeleri sayesinde dokunuş doğrudan dosya seçiciyi açar. */
export function AddButtons({ compact, onPick }: { compact?: boolean; onPick?: (files: Blob[]) => void }) {
  const nav = useNavigate();
  const onFiles = (list: FileList | null) => {
    if (!list || !list.length) return;
    const files = Array.from(list);
    if (onPick) return onPick(files);
    setPendingFiles(files);
    nav('/ekle');
  };
  return (
    <div className={compact ? 'add-row compact' : 'add-row'}>
      <label className="btn primary big">
        <Icon name="camera" size={22} /> Soru çek
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFiles(e.target.files)} />
      </label>
      <label className="btn big">
        <Icon name="image" size={22} /> Galeriden
        <input type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      </label>
    </div>
  );
}

// ---------------- Dersler ----------------
export function useSubjects() {
  return useLiveQuery(() => db.subjects.where('deleted').equals(0).sortBy('sort'), [], [] as Subject[]);
}

export function useSubjectMap() {
  const list = useSubjects();
  return new Map(list.map((s) => [s.id, s]));
}

export function SubjectChips({
  value,
  onChange,
  allowAll,
  counts,
}: {
  value: string;
  onChange: (id: string) => void;
  allowAll?: boolean;
  counts?: Map<string, number>;
}) {
  const subjects = useSubjects();
  return (
    <div className="chips">
      {allowAll && (
        <button type="button" className={'chip' + (value === '' ? ' on' : '')} onClick={() => onChange('')}>
          Tümü
        </button>
      )}
      {subjects.map((s) => (
        <button
          type="button"
          key={s.id}
          className={'chip' + (value === s.id ? ' on' : '')}
          style={{ '--c': s.color } as CSSProperties}
          onClick={() => onChange(s.id)}
        >
          <span className="dot" />
          {s.name}
          {counts && <span className="count">{counts.get(s.id) ?? 0}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------------- Görseller ----------------
/** Ekrana girince yüklenen küçük resim. */
export function Thumb({ imageId, alt }: { imageId: string; alt?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className="thumb">{seen ? <ThumbImg imageId={imageId} alt={alt} /> : null}</div>;
}
function ThumbImg({ imageId, alt }: { imageId: string; alt?: string }) {
  const { url, missing } = useImageUrl(imageId);
  if (missing) return <span className="thumb-missing"><Icon name="cloud" size={28} /></span>;
  return url ? <img src={url} alt={alt ?? ''} draggable={false} /> : null;
}

/** Tam ekran, iki parmakla yakınlaştırılabilen görüntüleyici. */
export function ImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const [t, setT] = useState({ x: 0, y: 0, s: 1 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ t: typeof t; d: number; cx: number; cy: number } | null>(null);
  const lastTap = useRef(0);

  const snapshot = (cur: typeof t) => {
    const p = [...pts.current.values()];
    const cx = p.reduce((a, b) => a + b.x, 0) / p.length;
    const cy = p.reduce((a, b) => a + b.y, 0) / p.length;
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    start.current = { t: cur, d, cx, cy };
  };

  return (
    <div
      className="viewer"
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        snapshot(t);
        if (pts.current.size === 1) {
          const now = Date.now();
          if (now - lastTap.current < 300) setT(t.s > 1 ? { x: 0, y: 0, s: 1 } : { x: 0, y: 0, s: 2.5 });
          lastTap.current = now;
        }
      }}
      onPointerMove={(e) => {
        if (!pts.current.has(e.pointerId) || !start.current) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p = [...pts.current.values()];
        const cx = p.reduce((a, b) => a + b.x, 0) / p.length;
        const cy = p.reduce((a, b) => a + b.y, 0) / p.length;
        const st = start.current;
        let s = st.t.s;
        if (p.length > 1 && st.d > 0) {
          const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          s = Math.min(6, Math.max(1, (st.t.s * d) / st.d));
        }
        setT({ s, x: st.t.x + (cx - st.cx), y: st.t.y + (cy - st.cy) });
      }}
      onPointerUp={(e) => {
        pts.current.delete(e.pointerId);
        if (pts.current.size) snapshot(t);
        else if (t.s <= 1.02) setT({ x: 0, y: 0, s: 1 });
      }}
      onPointerCancel={(e) => pts.current.delete(e.pointerId)}
    >
      <img src={src} alt="" draggable={false} style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }} />
      <button className="viewer-close" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label="Kapat">
        <Icon name="x" size={22} />
      </button>
      <div className="viewer-hint">İki parmakla yakınlaştır · çift dokun</div>
    </div>
  );
}

// ---------------- Diğer ----------------
export function Stars({ value, onChange }: { value: number; onChange?: (v: 1 | 2 | 3) => void }) {
  return (
    <span className="stars" aria-label={`Zorluk ${value}/3`}>
      {[1, 2, 3].map((i) => (
        <button
          type="button"
          key={i}
          className={i <= value ? 'on' : ''}
          disabled={!onChange}
          onClick={() => onChange?.(i as 1 | 2 | 3)}
        >
          <Icon name="star" size={24} solid={i <= value} strokeWidth={1.6} />
        </button>
      ))}
    </span>
  );
}

export function TopBar({ title, back, right }: { title: ReactNode; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="topbar">
      {back && (
        <button className="icon-btn" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="Geri">
          <Icon name="back" size={24} />
        </button>
      )}
      <h1>{title}</h1>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {hint && <p className="muted small">{hint}</p>}
      {children}
    </section>
  );
}

export function fmtDate(t: number) {
  return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtBytes(b: number) {
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB';
  if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + ' MB';
  return (b / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}
