import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Question } from '../db/local';
import { buildPdf, type PdfOptions } from '../lib/pdf';
import { downloadBlob, shareOrDownload } from '../lib/backup';
import { Section, TopBar, toast, useSubjects } from '../components/ui';
import { Icon } from '../components/icons';

type Range = 'all' | '7' | '30';

export default function Export() {
  const loc = useLocation();
  const presetIds = (loc.state as { ids?: string[] } | null)?.ids;
  const subjects = useSubjects();
  const [subjectIds, setSubjectIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<'open' | 'solved' | 'all'>('open');
  const [range, setRange] = useState<Range>('all');
  const [onlyDue, setOnlyDue] = useState(false);
  const [opts, setOpts] = useState<PdfOptions>({
    title: 'Yanlış Sorularım',
    perPage: 2,
    includeNotes: true,
    includeSolutions: true,
    solutionsAtEnd: true,
  });
  const [progress, setProgress] = useState<string | null>(null);
  const [pdf, setPdf] = useState<Blob | null>(null);

  const all = useLiveQuery(() => db.questions.where('deleted').equals(0).toArray(), [], [] as Question[]);

  const list = useMemo(() => {
    if (presetIds) {
      const order = new Map(presetIds.map((id, i) => [id, i]));
      return all.filter((q) => order.has(q.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    }
    const since = range === 'all' ? 0 : Date.now() - Number(range) * 864e5;
    const subjOrder = new Map(subjects.map((s, i) => [s.id, i]));
    return all
      .filter(
        (q) =>
          (subjectIds.size === 0 || subjectIds.has(q.subjectId)) &&
          (status === 'all' || q.status === status) &&
          q.createdAt >= since &&
          (!onlyDue || q.nextReviewAt <= Date.now()),
      )
      .sort((a, b) => (subjOrder.get(a.subjectId) ?? 99) - (subjOrder.get(b.subjectId) ?? 99) || a.topic.localeCompare(b.topic, 'tr') || a.createdAt - b.createdAt);
  }, [all, presetIds, subjectIds, status, range, onlyDue, subjects]);

  const make = async () => {
    setPdf(null);
    setProgress('Hazırlanıyor…');
    try {
      const map = new Map(subjects.map((s) => [s.id, s]));
      const blob = await buildPdf(list, map, opts, (d, t) => setProgress(`Sayfalar hazırlanıyor… ${d}/${t}`));
      setPdf(blob);
    } catch (e) {
      toast('PDF oluşturulamadı: ' + (e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const fileName = `${opts.title.replace(/[\\/:*?"<>|]/g, '') || 'sorular'} ${new Date().toLocaleDateString('tr-TR').replace(/\./g, '-')}.pdf`;
  const toggleSubject = (id: string) => {
    const s = new Set(subjectIds);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSubjectIds(s);
  };

  return (
    <div className="page">
      <TopBar title="PDF oluştur" back />

      {presetIds ? (
        <p className="card">Seçtiğin <b>{list.length}</b> soru PDF'e eklenecek.</p>
      ) : (
        <Section title="Hangi sorular?">
          <div className="chips">
            <button className={'chip' + (subjectIds.size === 0 ? ' on' : '')} onClick={() => setSubjectIds(new Set())}>
              Tüm dersler
            </button>
            {subjects.map((s) => (
              <button key={s.id} className={'chip' + (subjectIds.has(s.id) ? ' on' : '')} onClick={() => toggleSubject(s.id)}>
                <span className="dot" style={{ background: s.color }} />
                {s.name}
              </button>
            ))}
          </div>
          <div className="segmented">
            {(
              [
                ['open', 'Yapamadıklarım'],
                ['solved', 'Çözdüklerim'],
                ['all', 'Tümü'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>
                {l}
              </button>
            ))}
          </div>
          <div className="segmented">
            {(
              [
                ['all', 'Tüm zamanlar'],
                ['30', 'Son 30 gün'],
                ['7', 'Son 7 gün'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>
                {l}
              </button>
            ))}
          </div>
          <label className="check-row">
            <input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
            Sadece tekrar zamanı gelenler
          </label>
          <p>
            <b>{list.length}</b> soru seçildi.
          </p>
        </Section>
      )}

      <Section title="Görünüm">
        <label className="field">
          <span>Başlık</span>
          <input value={opts.title} onChange={(e) => setOpts({ ...opts, title: e.target.value })} />
        </label>
        <div className="segmented">
          {([1, 2, 3] as const).map((n) => (
            <button key={n} className={opts.perPage === n ? 'on' : ''} onClick={() => setOpts({ ...opts, perPage: n })}>
              Sayfada {n} soru
            </button>
          ))}
        </div>
        <label className="check-row">
          <input type="checkbox" checked={opts.includeNotes} onChange={(e) => setOpts({ ...opts, includeNotes: e.target.checked })} />
          Notlarımı ekle
        </label>
        <label className="check-row">
          <input type="checkbox" checked={opts.includeSolutions} onChange={(e) => setOpts({ ...opts, includeSolutions: e.target.checked })} />
          Çözümleri ekle (fotoğraf, not, yapay zekâ)
        </label>
        {opts.includeSolutions && (
          <label className="check-row indent">
            <input type="checkbox" checked={opts.solutionsAtEnd} onChange={(e) => setOpts({ ...opts, solutionsAtEnd: e.target.checked })} />
            Çözümleri en sona koy (önce kendim çözeyim)
          </label>
        )}
      </Section>

      <button className="btn primary block big" disabled={!list.length || !!progress} onClick={make}>
        {progress ?? `${list.length} soruyla PDF oluştur`}
      </button>

      {pdf && (
        <div className="card success-box">
          <p>PDF hazır ({(pdf.size / 1024 / 1024).toFixed(1)} MB)</p>
          <div className="add-row compact">
            <button className="btn primary" onClick={() => shareOrDownload(pdf, fileName, 'application/pdf')}>
              <Icon name="share" size={18} /> Paylaş / yazdır
            </button>
            <button className="btn" onClick={() => downloadBlob(pdf, fileName)}>
              <Icon name="download" size={18} /> İndir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
