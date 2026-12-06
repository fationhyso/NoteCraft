import { Menu } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PagesProvider, usePages } from '../context/PagesContext';
import { cn } from '../lib/utils';
import MovePicker from './MovePicker';
import PageView from './PageView';
import SearchModal from './SearchModal';
import Sidebar from './Sidebar';
import { LoadingScreen } from './ui';

export default function WorkspaceLayout() {
  return <PagesProvider><Shell /></PagesProvider>;
}

/** The signed-in app: sidebar, the open page, and a side peek on the right. */
function Shell() {
  const { loaded, peek, setPeek, searchOpen, setSearchOpen } = usePages();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('notecraft.sidebar') === 'collapsed');
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 860px)').matches);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 860px)');
    const onChange = () => setMobile(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => { localStorage.setItem('notecraft.sidebar', collapsed ? 'collapsed' : 'open'); }, [collapsed]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true); }
      if (mod && event.key === '\\') { event.preventDefault(); if (mobile) setMobileOpen((o) => !o); else setCollapsed((c) => !c); }
      if (mod && event.key.toLowerCase() === 'p' && !event.shiftKey) { event.preventDefault(); setSearchOpen(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobile, setSearchOpen]);

  if (!loaded) return <LoadingScreen />;

  const sidebarHidden = mobile ? !mobileOpen : collapsed;

  return (
    <div className="flex h-screen overflow-hidden bg-paper text-ink">
      {mobile && mobileOpen && <button aria-label="Close sidebar" className="fixed inset-0 z-30 bg-black/30" onClick={() => setMobileOpen(false)} />}
      <aside
        className={cn(
          'z-40 h-full w-[248px] shrink-0 border-r border-line transition-[margin,transform] duration-200',
          mobile ? 'fixed left-0 top-0 shadow-dialog' : 'relative',
          sidebarHidden && (mobile ? '-translate-x-full' : '-ml-[248px]'),
        )}
      >
        <Sidebar onCollapse={() => (mobile ? setMobileOpen(false) : setCollapsed(true))} mobile={mobile} onNavigate={() => mobile && setMobileOpen(false)} />
      </aside>

      <main className="relative min-w-0 flex-1" style={{ '--topbar-pad': sidebarHidden ? '48px' : '12px' } as CSSProperties}>
        {sidebarHidden && (
          <button className="icon-btn absolute left-2.5 top-2 z-20" aria-label="Open sidebar" onClick={() => (mobile ? setMobileOpen(true) : setCollapsed(false))}><Menu size={17} /></button>
        )}
        <div className="h-full overflow-hidden"><Outlet /></div>
      </main>

      {peek !== null && (
        <>
          {mobile && <button aria-label="Close preview" className="fixed inset-0 z-30 bg-black/30" onClick={() => setPeek(null)} />}
          <aside className={cn('z-40 h-full shrink-0 border-l border-line bg-paper shadow-dialog animate-slide-in', mobile ? 'fixed right-0 top-0 w-full' : 'relative w-[min(46vw,760px)]')}>
            <PageView key={peek} id={peek} mode="peek" />
          </aside>
        </>
      )}

      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
      <MovePicker />
    </div>
  );
}
