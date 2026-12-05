import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteQuestion, type Question } from '../db/local';
import { describeNext } from '../lib/leitner';
import { SubjectChips, Thumb, TopBar, toast, useSubjectMap } from '../components/ui';
import { Icon } from '../components/icons';

type Sort = 'new' | 'old' | 'review';
const PAGE = 60;

export default function QuestionList() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const subjectId = params.get('ders') ?? '';
  const status = (params.get('durum') ?? 'open') as 'all' | 'open' | 'solved';
  const sort = (params.get('sira') ?? 'new') as Sort;
  const [search, setSearch] = useState(params.get('ara') ?? '');
  const [limit, setLimit] = useState(PAGE);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const subjects = useSubjectMap();

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
    setLimit(PAGE);
  };

  useEffect(() => {
    const t = setTimeout(() => setParam('ara', search.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const all = useLiveQuery(() => db.questions.where('deleted').equals(0).toArray(), [], [] as Question[]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of all) if (status === 'all' || q.status === status) m.set(q.subjectId, (m.get(q.subjectId) ?? 0) + 1);
    return m;
  }, [all, status]);

  const list = useMemo(() => {
    const needle = (params.get('ara') ?? '').toLocaleLowerCase('tr');
    let l = all.filter(
      (q) =>
        (!subjectId || q.subjectId === subjectId) &&
        (status === 'all' || q.status === status) &&
        (!needle ||
          [q.topic, q.source, q.note, q.solutionNote, q.tags.join(' '), subjects.get(q.subjectId)?.name ?? '']
            .join(' ')
            .toLocaleLowerCase('tr')
            .includes(needle)),
    );
    l = l.sort((a, b) =>
      sort === 'new' ? b.createdAt - a.createdAt : sort === 'old' ? a.createdAt - b.createdAt : a.nextReviewAt - b.nextReviewAt,
    );
    return l;
  }, [all, subjectId, status, sort, params, subjects]);

  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSelected(s);
  };

  const removeSelected = async () => {
    if (!confirm(`${selected.size} soru silinsin mi? Bu işlem geri alınamaz.`)) return;
    for (const id of selected) await deleteQuestion(id);
    toast(`${selected.size} soru silindi`);
    setSelected(new Set());
    setSelecting(false);
  };

  return (
    <div className="page">
      <TopBar
        title="Sorular"
        right={
          <button
            className="btn small"
            onClick={() => {
              setSelecting(!selecting);
              setSelected(new Set());
            }}
          >
            {selecting ? 'Bitti' : 'Seç'}
          </button>
        }
      />
      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Konu, kaynak, not, etiket ara…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <SubjectChips allowAll value={subjectId} onChange={(id) => setParam('ders', id)} counts={counts} />
      <div className="toolbar">
        <div className="segmented">
          {(
            [
              ['open', 'Yapamadıklarım'],
              ['solved', 'Çözdüklerim'],
              ['all', 'Tümü'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setParam('durum', k === 'open' ? '' : k)}>
              {label}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setParam('sira', e.target.value === 'new' ? '' : e.target.value)}>
          <option value="new">En yeni</option>
          <option value="old">En eski</option>
          <option value="review">Tekrarı yaklaşan</option>
        </select>
      </div>

      <p className="muted small">{list.length} soru</p>

      {list.length === 0 ? (
        <div className="empty">
          <p>Burada henüz soru yok.</p>
          <Link to="/ekle" className="btn primary">
            <Icon name="plus" size={18} /> Soru ekle
          </Link>
        </div>
      ) : (
        <div className="grid">
          {list.slice(0, limit).map((q) => {
            const s = subjects.get(q.subjectId);
            const on = selected.has(q.id);
            return (
              <button
                key={q.id}
                className={'qcard' + (on ? ' selected' : '')}
                onClick={() => (selecting ? toggle(q.id) : nav(`/soru/${q.id}`))}
              >
                <Thumb imageId={q.imageId} />
                {selecting && <span className="check">{on && <Icon name="check" size={16} strokeWidth={3} />}</span>}
                <div className="qcard-info">
                  <span className="qcard-subject">
                    <span className="dot" style={{ background: s?.color }} />
                    {s?.name ?? '—'}
                  </span>
                  <span className="qcard-topic">{q.topic || <i className="muted">konu yok</i>}</span>
                  <span className="qcard-meta">
                    {q.status === 'solved' ? <span className="tag ok">çözüldü</span> : describeNext(q.nextReviewAt)}
                    {(q.aiSolution || q.solutionNote || q.solutionImageId) && <span className="tag">çözümlü</span>}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {list.length > limit && (
        <button className="btn block" onClick={() => setLimit(limit + PAGE)}>
          Daha fazla göster ({list.length - limit})
        </button>
      )}

      {selecting && (
        <div className="select-bar">
          <span>{selected.size} seçili</span>
          <button className="btn small" onClick={() => setSelected(new Set(list.map((q) => q.id)))}>
            Tümünü seç
          </button>
          <button className="btn small danger" disabled={!selected.size} onClick={removeSelected}>
            Sil
          </button>
          <button className="btn small primary" disabled={!selected.size} onClick={() => nav('/pdf', { state: { ids: [...selected] } })}>
            PDF yap
          </button>
        </div>
      )}
    </div>
  );
}
