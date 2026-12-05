import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteQuestion, setSolutionImage, updateQuestion, type Question } from '../db/local';
import { MAX_BOX, describeNext, firstReviewAt } from '../lib/leitner';
import { useImageUrl } from '../lib/useImage';
import CropEditor from '../components/CropEditor';
import QuestionForm, { type FormValue } from '../components/QuestionForm';
import AiPanel from '../components/AiPanel';
import { ImageViewer, TopBar, fmtDate, toast, useSubjectMap } from '../components/ui';

export default function QuestionDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const q = useLiveQuery(() => db.questions.get(id), [id]);
  const subjects = useSubjectMap();

  if (q === undefined) return <div className="page"><TopBar title="" back /></div>;
  if (!q || q.deleted) {
    return (
      <div className="page">
        <TopBar title="Soru bulunamadı" back />
        <button className="btn" onClick={() => nav('/sorular')}>Sorulara dön</button>
      </div>
    );
  }
  return <Detail key={q.id} q={q} subjectName={subjects.get(q.subjectId)?.name ?? ''} color={subjects.get(q.subjectId)?.color} />;
}

function Detail({ q, subjectName, color }: { q: Question; subjectName: string; color?: string }) {
  const nav = useNavigate();
  const { url } = useImageUrl(q.imageId);
  const sol = useImageUrl(q.solutionImageId);
  const [viewer, setViewer] = useState<string | null>(null);
  const [solFile, setSolFile] = useState<Blob | null>(null);
  const [solNote, setSolNote] = useState(q.solutionNote);

  // Form alanları: değiştikçe kısa gecikmeyle otomatik kaydet
  const [form, setForm] = useState<FormValue>({
    subjectId: q.subjectId,
    topic: q.topic,
    source: q.source,
    tags: q.tags,
    note: q.note,
    difficulty: q.difficulty,
  });
  // Bekleyen (henüz yazılmamış) değişiklikler: sayfadan hızlıca çıkılsa da kaybolmasın
  const pending = useRef<Partial<Question>>({});
  const timer = useRef<number | undefined>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    const changes = pending.current;
    pending.current = {};
    if (Object.keys(changes).length) void updateQuestion(q.id, changes);
  };
  const schedule = (changes: Partial<Question>) => {
    pending.current = { ...pending.current, ...changes };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const changeForm = (v: FormValue) => {
    setForm(v);
    schedule(v);
  };
  const changeSolNote = (v: string) => {
    setSolNote(v);
    schedule({ solutionNote: v });
  };

  // Not başka cihazdan değiştiyse (ve burada yazılmayı bekleyen bir değişiklik yoksa) ekrana yansıt;
  // eskiden ekrandaki eski metin geri yazılıp diğer cihazın değişikliğini siliyordu.
  useEffect(() => {
    if (!('solutionNote' in pending.current)) setSolNote(q.solutionNote);
  }, [q.solutionNote]);

  const pickSol = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // aynı fotoğraf yeniden seçilebilsin
    if (f) setSolFile(f);
  };

  if (solFile) {
    return (
      <div className="page full">
        <TopBar title="Çözüm fotoğrafını kırp" back />
        <CropEditor
          file={solFile}
          doneLabel="Kaydet ✓"
          onCancel={() => setSolFile(null)}
          onDone={async (b) => {
            await setSolutionImage(q.id, b);
            setSolFile(null);
            toast('Çözüm fotoğrafı eklendi');
          }}
        />
      </div>
    );
  }

  const toggleStatus = () =>
    updateQuestion(
      q.id,
      q.status === 'open'
        ? { status: 'solved' }
        : { status: 'open', box: 0, nextReviewAt: firstReviewAt() },
    );

  return (
    <div className="page">
      <TopBar
        title={
          <span>
            <span className="dot" style={{ background: color }} /> {subjectName || 'Soru'}
          </span>
        }
        back
        right={
          <button
            className="icon-btn danger"
            aria-label="Sil"
            onClick={async () => {
              if (!confirm('Bu soru silinsin mi?')) return;
              await deleteQuestion(q.id);
              toast('Soru silindi');
              nav(-1);
            }}
          >
            🗑️
          </button>
        }
      />

      <div className="detail-layout">
        <div className="detail-media">
          {url ? (
            <img className="question-img" src={url} alt="Soru" onClick={() => setViewer(url)} />
          ) : (
            <div className="question-img placeholder">Fotoğraf yükleniyor…</div>
          )}

          <div className="status-row">
            <button className={'btn ' + (q.status === 'solved' ? 'success' : '')} onClick={toggleStatus}>
              {q.status === 'solved' ? '✅ Çözdüm' : '❌ Hâlâ yapamıyorum'}
            </button>
            <span className="muted small">
              {q.status === 'open'
                ? `Tekrar: ${describeNext(q.nextReviewAt)} · kutu ${Math.min(q.box, MAX_BOX)}/${MAX_BOX}`
                : 'Tekrar listesinde değil'}
            </span>
          </div>

          <AiPanel q={q} subjectName={subjectName} />
        </div>

        <div className="detail-side">
          <section className="card">
            <h2>💡 Çözümüm</h2>
            {sol.url ? (
              <div className="sol-img-wrap">
                <img className="question-img" src={sol.url} alt="Çözüm" onClick={() => setViewer(sol.url)} />
                <button className="link small danger" onClick={() => confirm('Çözüm fotoğrafı kaldırılsın mı?') && setSolutionImage(q.id, null)}>
                  Fotoğrafı kaldır
                </button>
              </div>
            ) : (
              <div className="add-row compact">
                <label className="btn small">
                  📷 Çözüm fotoğrafı
                  <input type="file" accept="image/*" capture="environment" hidden onChange={pickSol} />
                </label>
                <label className="btn small">
                  🖼️ Galeriden
                  <input type="file" accept="image/*" hidden onChange={pickSol} />
                </label>
              </div>
            )}
            <textarea
              rows={4}
              value={solNote}
              placeholder="Çözüm notu… (Claude/ChatGPT'den gelen cevabı buraya yapıştırabilirsin)"
              onChange={(e) => changeSolNote(e.target.value)}
            />
          </section>

          <section className="card">
            <h2>📝 Bilgiler</h2>
            <QuestionForm value={form} onChange={changeForm} />
            <p className="muted small">
              Eklenme: {fmtDate(q.createdAt)} · {q.reviewCount} kez tekrar edildi · {q.wrongCount} kez bilemedin
            </p>
          </section>
        </div>
      </div>

      {viewer && <ImageViewer src={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}
