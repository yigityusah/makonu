import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Question } from '../db/local';
import { Stars, SubjectChips } from './ui';

const parseTags = (s: string) => [...new Set(s.split(',').map((t) => t.trim()).filter(Boolean))];

export type FormValue = Pick<Question, 'subjectId' | 'topic' | 'source' | 'tags' | 'note' | 'difficulty'>;

/** Ders / konu / kaynak / etiket / zorluk / not alanları. Önceki girişlerden öneri sunar. */
export default function QuestionForm({ value, onChange }: { value: FormValue; onChange: (v: FormValue) => void }) {
  const set = (p: Partial<FormValue>) => onChange({ ...value, ...p });
  const [rawTags, setRawTags] = useState(value.tags.join(', '));

  const suggestions = useLiveQuery(async () => {
    const all = await db.questions.where('deleted').equals(0).toArray();
    const topics = new Set<string>();
    const sources = new Set<string>();
    const tags = new Set<string>();
    for (const q of all) {
      if (q.subjectId === value.subjectId && q.topic) topics.add(q.topic);
      if (q.source) sources.add(q.source);
      q.tags.forEach((t) => tags.add(t));
    }
    return { topics: [...topics].sort(), sources: [...sources].sort(), tags: [...tags].sort() };
  }, [value.subjectId]);

  return (
    <div className="form">
      <label className="field">
        <span>Ders</span>
        <SubjectChips value={value.subjectId} onChange={(subjectId) => set({ subjectId })} />
      </label>

      <label className="field">
        <span>Konu</span>
        <input
          list="topic-list"
          value={value.topic}
          placeholder="ör. Türev, Hareket, Paragraf"
          onChange={(e) => set({ topic: e.target.value })}
        />
        <datalist id="topic-list">{suggestions?.topics.map((t) => <option key={t} value={t} />)}</datalist>
      </label>

      <label className="field">
        <span>Kaynak</span>
        <input
          list="source-list"
          value={value.source}
          placeholder="ör. 345 TYT Mat, Deneme 5"
          onChange={(e) => set({ source: e.target.value })}
        />
        <datalist id="source-list">{suggestions?.sources.map((t) => <option key={t} value={t} />)}</datalist>
      </label>

      <div className="field-row">
        <label className="field">
          <span>Zorluk</span>
          <Stars value={value.difficulty} onChange={(difficulty) => set({ difficulty })} />
        </label>
        <label className="field grow">
          <span>Etiketler (virgülle)</span>
          <input
            list="tag-list"
            value={rawTags}
            placeholder="ör. dikkatsizlik, süre"
            onChange={(e) => {
              setRawTags(e.target.value);
              set({ tags: parseTags(e.target.value) });
            }}
          />
          <datalist id="tag-list">{suggestions?.tags.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
      </div>

      <label className="field">
        <span>Not</span>
        <textarea
          rows={2}
          value={value.note}
          placeholder="Neden yapamadım? Takıldığım yer…"
          onChange={(e) => set({ note: e.target.value })}
        />
      </label>
    </div>
  );
}
