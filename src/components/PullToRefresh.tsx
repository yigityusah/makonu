import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

const TRIGGER = 80; // bu kadar çekilince bırakınca yenilenir
const MAX = 120;

/**
 * Aşağı çekip yenileme. Tarayıcının kendi özelliği ana ekrana yüklenmiş uygulamada çalışmadığı
 * (ve kaydırmayı bozmasın diye kapatıldığı) için uygulama içinde yapılır.
 * Dinleyiciler pasif: normal kaydırmaya hiç karışmaz.
 */
export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dist = useRef(0);

  useEffect(() => {
    const blocked = (t: EventTarget | null) =>
      t instanceof Element && !!t.closest('.viewer, .crop-area, textarea, .no-ptr');

    const onStart = (e: TouchEvent) => {
      if (busy || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) return (start.current = null);
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      dist.current = 0;
    };
    const onMove = (e: TouchEvent) => {
      const s = start.current;
      if (!s) return;
      const dy = e.touches[0].clientY - s.y;
      const dx = Math.abs(e.touches[0].clientX - s.x);
      if (window.scrollY > 0 || dy <= 0 || dx > dy) {
        start.current = null;
        dist.current = 0;
        setPull(0);
        return;
      }
      dist.current = Math.min(MAX, dy * 0.5);
      setPull(dist.current);
    };
    const onEnd = async () => {
      if (!start.current) return;
      start.current = null;
      const d = dist.current;
      dist.current = 0;
      if (d < TRIGGER) return setPull(0);
      setBusy(true);
      setPull(TRIGGER * 0.7);
      try {
        // Yeni sürüm varsa onu da getir
        const reg = await navigator.serviceWorker?.getRegistration();
        await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 1500))]);
      } catch {
        /* çevrimdışı olabilir */
      }
      location.reload();
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [busy]);

  if (!pull && !busy) return null;
  const ready = pull >= TRIGGER || busy;
  return (
    <div className="ptr" style={{ transform: `translate(-50%, ${pull - 44}px)`, opacity: Math.min(1, pull / 40) }}>
      <span className={busy ? 'ptr-spin' : ''} style={{ transform: busy ? undefined : `rotate(${pull * 3}deg)` }}>
        <Icon name="repeat" size={20} strokeWidth={ready ? 2.4 : 1.8} />
      </span>
    </div>
  );
}
