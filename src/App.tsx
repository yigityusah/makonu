import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/local';
import { endOfToday } from './lib/leitner';
import { ToastHost } from './components/ui';
import { Icon } from './components/icons';
import PullToRefresh from './components/PullToRefresh';
import Home from './pages/Home';
import Capture from './pages/Capture';
import QuestionList from './pages/QuestionList';
import QuestionDetail from './pages/QuestionDetail';
import Review from './pages/Review';
import Export from './pages/Export';
import Settings from './pages/Settings';

export function useDueCount() {
  return useLiveQuery(
    () =>
      db.questions
        .where('nextReviewAt')
        .belowOrEqual(endOfToday())
        .filter((q) => q.deleted === 0 && q.status === 'open')
        .count(),
    [],
    0,
  );
}

function BottomNav() {
  const due = useDueCount();
  return (
    <nav className="bottomnav">
      <NavLink to="/" end>
        <span className="ico"><Icon name="home" size={22} /></span>Ana sayfa
      </NavLink>
      <NavLink to="/sorular">
        <span className="ico"><Icon name="stack" size={22} /></span>Sorular
      </NavLink>
      <NavLink to="/ekle" className="nav-add">
        <span className="ico"><Icon name="plus" size={24} strokeWidth={2.2} /></span>Ekle
      </NavLink>
      <NavLink to="/tekrar">
        <span className="ico">
          <Icon name="repeat" size={22} />
          {due > 0 && <span className="badge">{due > 99 ? '99+' : due}</span>}
        </span>
        Tekrar
      </NavLink>
      <NavLink to="/ayarlar">
        <span className="ico"><Icon name="settings" size={22} /></span>Ayarlar
      </NavLink>
    </nav>
  );
}

export default function App() {
  const loc = useLocation();
  const hideNav = loc.pathname.startsWith('/soru/') || loc.pathname === '/ekle';
  return (
    <div className={'app' + (hideNav ? ' no-nav' : '')}>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ekle" element={<Capture />} />
          <Route path="/sorular" element={<QuestionList />} />
          <Route path="/soru/:id" element={<QuestionDetail />} />
          <Route path="/tekrar" element={<Review />} />
          <Route path="/pdf" element={<Export />} />
          <Route path="/ayarlar" element={<Settings />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      {!hideNav && <BottomNav />}
      <PullToRefresh />
      <ToastHost />
    </div>
  );
}
