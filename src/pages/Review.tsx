import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, updateQuestion, type Question } from '../db/local';
import { INTERVAL_DAYS, endOfToday, onKnown, onUnknown } from '../lib/leitner';
import { useImageUrl } from '../lib/useImage';
import { Markdown } from '../lib/markdown';
import { ImageViewer, SubjectChips, TopBar, useSubjectMap } from '../components/ui';
import { Icon } from '../components/icons';

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export default function Review() {
  const subjects = useSubjectMap();
  const [subjectId, setSubjectId] = useState('');
  // Oturum başında listeyi sabitle (cevapladıkça değişmesin)
  const [session, setSession] = useState<string[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState({ known: 0, unknown: 0 });

  const due = useLiveQuery(
    () =>
      db.questions
        .where('nextReviewAt')
        .belowOrEqual(endOfToday())
        .filter((q) => q.deleted === 0 && q.status === 'open')
        .toArray(),
    [],
    [] as Question[],
  );
  const dueFiltered = useMemo(() => due.filter((q) => !subjectId || q.subjectId === subjectId), [due, subjectId]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    due.forEach((q) => m.set(q.subjectId, (m.get(q.subjectId) ?? 0) + 1));
    return m;
  }, [due]);

  const start = () => {
    setSession(shuffle(dueFiltered.map((q) => q.id)));
    setIdx(0);
    setResult({ known: 0, unknown: 0 });
  };

  // Başlangıç ekranı
  if (!session) {
    return (
      <div className="page">
        <TopBar title="Tekrar" />
        <div className="card">
          <p>
            Bugün tekrar zamanı gelen <b>{due.length}</b> soru var.
          </p>
          <p className="muted small">
            Bildiğin soru sırayla {INTERVAL_DAYS.join(' → ')} gün sonra tekrar gelir; son aşamayı da bilirsen “çözüldü” olur.
            Bilemediğin soru ertesi gün yeniden karşına çıkar.
          </p>
        </div>
        {due.length > 0 && <SubjectChips allowAll value={subjectId} onChange={setSubjectId} counts={counts} />}
        <button className="btn primary block big" disabled={!dueFiltered.length} onClick={start}>
          {dueFiltered.length ? <><Icon name="play" size={18} solid /> {dueFiltered.length} soruyu tekrar et</> : 'Tekrar edilecek soru yok'}
        </button>
      </div>
    );
  }

  // Bitiş ekranı
  if (idx >= session.length) {
    return (
      <div className="page">
        <TopBar title="Tekrar bitti" />
        <div className="card center">
          <div className="done-mark"><Icon name="check" size={34} strokeWidth={2.4} /></div>
          <p>
            <b>{result.known}</b> bildin · <b>{result.unknown}</b> bilemedin
          </p>
          <button className="btn primary" onClick={() => setSession(null)}>
            Tamam
          </button>
        </div>
      </div>
    );
  }

  return (
    <ReviewCard
      key={session[idx]}
      id={session[idx]}
      pos={`${idx + 1}/${session.length}`}
      progress={idx / session.length}
      subjects={subjects}
      onAnswer={(known) => {
        setResult((r) => (known ? { ...r, known: r.known + 1 } : { ...r, unknown: r.unknown + 1 }));
        setIdx((i) => i + 1);
      }}
      onSkip={() => setIdx((i) => i + 1)}
      onExit={() => setSession(null)}
    />
  );
}

function ReviewCard({
  id,
  pos,
  progress,
  subjects,
  onAnswer,
  onSkip,
  onExit,
}: {
  id: string;
  pos: string;
  progress: number;
  subjects: Map<string, { name: string; color: string }>;
  onAnswer: (known: boolean) => void;
  onSkip: () => void;
  onExit: () => void;
}) {
  const q = useLiveQuery(() => db.questions.get(id).then((x) => (x && !x.deleted ? x : null)), [id]);
  const { url } = useImageUrl(q?.imageId);
  const sol = useImageUrl(q?.solutionImageId);
  const [reveal, setReveal] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);

  useEffect(() => {
    if (q === null) onSkip(); // bu arada silinmiş
  }, [q, onSkip]);
  if (!q) return null;

  const s = subjects.get(q.subjectId);
  const hasSolution = !!(q.solutionImageId || q.solutionNote || q.aiSolution);

  const answer = async (known: boolean) => {
    const now = Date.now();
    if (known) {
      const r = onKnown(q.box, now);
      await updateQuestion(q.id, {
        box: r.box,
        nextReviewAt: r.nextReviewAt,
        status: r.solved ? 'solved' : 'open',
        reviewCount: q.reviewCount + 1,
        lastReviewedAt: now,
      });
    } else {
      const r = onUnknown(now);
      await updateQuestion(q.id, { ...r, reviewCount: q.reviewCount + 1, wrongCount: q.wrongCount + 1, lastReviewedAt: now });
    }
    onAnswer(known);
  };

  return (
    <div className="page review">
      <TopBar
        title={`Tekrar ${pos}`}
        right={
          <button className="btn small" onClick={onExit}>
            Bitir
          </button>
        }
      />
      <div className="progress">
        <div style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="review-meta">
        <span className="dot" style={{ background: s?.color }} /> {s?.name} {q.topic && `· ${q.topic}`} {q.source && <span className="muted">· {q.source}</span>}
      </p>
      {url && <img className="question-img" src={url} alt="Soru" onClick={() => setViewer(url)} />}
      {q.note && <p className="muted small">Notun: {q.note}</p>}

      {!reveal ? (
        <button className="btn block" onClick={() => setReveal(true)}>
          {hasSolution ? <><Icon name="bulb" size={18} /> Çözümü göster</> : 'Çözüm eklenmemiş — soruyu aç'}
        </button>
      ) : (
        <div className="card">
          {sol.url && <img className="question-img" src={sol.url} alt="Çözüm" onClick={() => setViewer(sol.url)} />}
          {q.solutionNote && <p className="pre">{q.solutionNote}</p>}
          {q.aiSolution && <Markdown text={q.aiSolution} />}
          {!hasSolution && <p className="muted">Bu soruya henüz çözüm eklemedin.</p>}
          <Link to={`/soru/${q.id}`} className="link small">
            Soruyu aç (yapay zekâya sor)
          </Link>
        </div>
      )}

      <div className="sticky-actions">
        <button className="btn danger grow" onClick={() => answer(false)}>
          <Icon name="x" size={18} strokeWidth={2.4} /> Bilemedim
        </button>
        <button className="btn success grow" onClick={() => answer(true)}>
          <Icon name="check" size={18} strokeWidth={2.4} /> Bildim
        </button>
      </div>
      {viewer && <ImageViewer src={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}
