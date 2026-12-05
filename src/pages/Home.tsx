import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/local';
import { useSyncStatus } from '../db/sync';
import { AddButtons, useSubjects } from '../components/ui';
import { useDueCount } from '../App';
import { Icon } from '../components/icons';

function useInstallPrompt() {
  const [evt, setEvt] = useState<any>(null);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  return evt;
}

export function SyncBadge() {
  const s = useSyncStatus();
  const map: Record<string, [string, string]> = {
    off: ['', ''],
    'signed-out': ['Giriş yapılmadı', 'warn'],
    idle: ['Eşitlendi', 'ok'],
    syncing: ['Eşitleniyor…', ''],
    error: ['Eşitleme hatası', 'err'],
    offline: ['Çevrimdışı', 'warn'],
  };
  const [text, cls] = map[s.state];
  if (!text) return null;
  return (
    <Link to="/ayarlar#senkron" className={'sync-badge ' + cls}>
      <Icon name="cloud" size={14} /> {text}
    </Link>
  );
}

export default function Home() {
  const due = useDueCount();
  const subjects = useSubjects();
  const install = useInstallPrompt();
  const stats = useLiveQuery(async () => {
    const all = await db.questions.where('deleted').equals(0).toArray();
    const weekAgo = Date.now() - 7 * 864e5;
    const bySubject = new Map<string, { open: number; total: number }>();
    for (const q of all) {
      const s = bySubject.get(q.subjectId) ?? { open: 0, total: 0 };
      s.total++;
      if (q.status === 'open') s.open++;
      bySubject.set(q.subjectId, s);
    }
    return {
      total: all.length,
      open: all.filter((q) => q.status === 'open').length,
      solved: all.filter((q) => q.status === 'solved').length,
      week: all.filter((q) => q.createdAt > weekAgo).length,
      bySubject,
    };
  }, []);

  return (
    <div className="page">
      <header className="home-head">
        <div>
          <h1 className="brand"><img src="./logo.svg" alt="" /> Makonu</h1>
          <p className="muted">Yanlış soru defterin</p>
        </div>
        <SyncBadge />
      </header>

      {install && (
        <button className="banner" onClick={() => install.prompt()}>
          <Icon name="phone" size={18} /> Makonu'yu ana ekrana yükle — Paylaş menüsünde de çıksın
        </button>
      )}

      <AddButtons />

      <Link to="/tekrar" className={'review-card' + (due ? ' active' : '')}>
        <div>
          <div className="big-num">{due}</div>
          <div>{due ? 'soru bugün tekrarını bekliyor' : 'Bugünlük tekrar yok'}</div>
        </div>
        {due > 0 && <span className="btn primary">Tekrara başla</span>}
      </Link>

      {stats && (
        <div className="stats">
          <div>
            <b>{stats.total}</b>
            <span>Toplam</span>
          </div>
          <div>
            <b>{stats.open}</b>
            <span>Yapamadığım</span>
          </div>
          <div>
            <b>{stats.solved}</b>
            <span>Çözdüğüm</span>
          </div>
          <div>
            <b>{stats.week}</b>
            <span>Bu hafta</span>
          </div>
        </div>
      )}

      <h2 className="section-title">Dersler</h2>
      <div className="subject-grid">
        {subjects.map((s) => {
          const c = stats?.bySubject.get(s.id);
          return (
            <Link key={s.id} to={`/sorular?ders=${s.id}`} className="subject-tile" style={{ '--c': s.color } as CSSProperties}>
              <span className="name">{s.name}</span>
              <span className="muted small">
                {c ? `${c.open} açık / ${c.total}` : '0 soru'}
              </span>
            </Link>
          );
        })}
      </div>

      <Link to="/pdf" className="btn block" style={{ marginTop: 16 }}>
        <Icon name="file" size={18} /> PDF oluştur
      </Link>
    </div>
  );
}
