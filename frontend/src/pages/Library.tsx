import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Clock, Lock, NotebookPen, Search, Star, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageIcon from '../components/PageIcon';
import { TeamIcon } from '../components/TeamSettings';
import TopBar from '../components/TopBar';
import { pageTitle, usePages } from '../context/PagesContext';
import { ago, cn } from '../lib/utils';
import type { PageSummary } from '../types';

const tabs = [
  { key: 'recents', label: 'Recents', icon: Clock },
  { key: 'favorites', label: 'Favorites', icon: Star },
  { key: 'private', label: 'Private', icon: Lock },
  { key: 'shared', label: 'Teamspaces', icon: Users },
  { key: 'meetings', label: 'Meeting notes', icon: NotebookPen },
] as const;

type Tab = (typeof tabs)[number]['key'];

const bucket = (iso: string) => {
  const days = differenceInCalendarDays(new Date(), parseISO(iso));
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days <= 7 ? 'Previous 7 days' : days <= 30 ? 'Previous 30 days' : 'Older';
};

export default function Library() {
  const { pages, alive, recents, newMeeting, meetingsDb, setPeek, teams } = usePages();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'recents') as Tab;
  const [search, setSearch] = useState<string | null>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const isRow = (p: PageSummary) => !!p.parent_id && pages[p.parent_id]?.kind === 'database';
  const attendeesProp = meetingsDb?.database?.properties.find((p) => p.name.toLowerCase() === 'attendees');

  const list = useMemo(() => {
    const living = Object.values(pages).filter((p) => alive(p));
    let items: PageSummary[];
    if (tab === 'recents') {
      const seen = new Set<number>();
      items = [...recents.map((id) => pages[id]).filter(Boolean), ...living.filter((p) => !isRow(p)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))]
        .filter((p) => alive(p) && !seen.has(p.id) && seen.add(p.id));
    } else if (tab === 'favorites') items = living.filter((p) => p.is_favorite);
    else if (tab === 'private') items = living.filter((p) => !isRow(p) && !p.team_id);
    else if (tab === 'shared') items = living.filter((p) => !isRow(p) && p.team_id);
    else items = meetingsDb ? living.filter((p) => p.parent_id === meetingsDb.id) : [];
    if (search?.trim()) items = items.filter((p) => pageTitle(p).toLowerCase().includes(search.trim().toLowerCase()));
    if (tab !== 'recents') items = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return items;
  }, [pages, alive, recents, tab, meetingsDb, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const out: [string, PageSummary[]][] = [];
    for (const page of list) {
      const name = bucket(tab === 'recents' ? page.updated_at : page.created_at);
      const group = out.find(([g]) => g === name);
      if (group) group[1].push(page); else out.push([name, [page]]);
    }
    return out;
  }, [list, tab]);

  const openMeeting = async () => { const page = await newMeeting(); navigate(`/p/${page.id}`); };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Library" />
      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[1100px] px-6 pb-16 pt-8 sm:px-12">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h1 className="text-[32px] font-bold text-ink-strong">Library</h1>
            <button className="btn btn-primary" onClick={() => void openMeeting()}>New meeting note</button>
          </div>
          <div className="mb-3 flex items-center gap-1 border-b border-line pb-2">
            <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto scroll-thin">
              {tabs.map(({ key, label, icon: Icon }) => (
                <button key={key} className={cn('tab-pill', tab === key && 'is-current')} onClick={() => setParams(key === 'recents' ? {} : { tab: key })}>
                  <Icon size={15} />{label}
                </button>
              ))}
            </div>
            {search === null
              ? <button className="icon-btn" aria-label="Search the library" onClick={() => setSearch('')}><Search size={16} /></button>
              : (
                <div className="flex h-7 items-center gap-1 rounded-md px-1.5 ring-1 ring-line">
                  <Search size={14} className="text-ink-faint" />
                  <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by title…" className="w-36 bg-transparent text-[14px] outline-none" />
                  <button className="icon-btn-sm" aria-label="Clear" onClick={() => setSearch(null)}><X size={12} /></button>
                </div>
              )}
          </div>

          <table className="w-full table-fixed text-[14px]">
            <thead>
              <tr className="text-left text-ink-faint">
                <th className="h-9 w-[44%] px-2 font-normal">Title</th>
                {tab === 'meetings' && <th className="h-9 px-2 font-normal"><span className="flex items-center gap-1.5"><Users size={14} />Attendees</span></th>}
                <th className="h-9 px-2 font-normal"><span className="flex items-center gap-1.5"><Clock size={14} />{tab === 'recents' ? 'Last edited' : 'Created time'}</span></th>
                <th className="h-9 px-2 font-normal">Filed in</th>
              </tr>
            </thead>
            {groups.map(([name, items]) => (
              <tbody key={name}>
                <tr>
                  <td colSpan={4} className="pt-3">
                    <button className="flex items-center gap-1.5 px-1 py-1 text-[14px] font-semibold text-ink" onClick={() => setClosed((c) => { const n = new Set(c); if (n.has(name)) n.delete(name); else n.add(name); return n; })}>
                      <span className={cn('text-[10px] transition-transform', !closed.has(name) && 'rotate-90')}>▶</span>{name}
                      <span className="text-[12px] font-normal text-ink-faint">{items.length}</span>
                    </button>
                  </td>
                </tr>
                {!closed.has(name) && items.map((page) => {
                  const parent = page.parent_id ? pages[page.parent_id] : undefined;
                  return (
                    <tr key={page.id} className="cursor-pointer border-b border-line hover:bg-hover" onClick={(e) => (e.altKey ? setPeek(page.id) : navigate(`/p/${page.id}`))}>
                      <td className="h-10 px-2"><span className="flex min-w-0 items-center gap-2"><PageIcon page={page} size={18} /><span className="truncate font-medium">{pageTitle(page)}</span></span></td>
                      {tab === 'meetings' && <td className="truncate px-2 text-ink-muted">{attendeesProp ? String(page.props[attendeesProp.id] ?? '') : ''}</td>}
                      <td className="truncate px-2 text-ink-muted">{ago(tab === 'recents' ? page.updated_at : page.created_at)}</td>
                      <td className="px-2">
                        {parent
                          ? <span className="flex min-w-0 items-center gap-1.5 text-ink-muted"><PageIcon page={parent} size={16} /><span className="truncate">{pageTitle(parent)}</span></span>
                          : page.team_id
                            ? <span className="flex min-w-0 items-center gap-1.5 text-ink-muted"><TeamIcon team={teams.find((t) => t.id === page.team_id)} size={16} /><span className="truncate">{teams.find((t) => t.id === page.team_id)?.name ?? 'Teamspace'}</span></span>
                            : <span className="flex items-center gap-1.5 text-ink-faint"><Lock size={13} />Private</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          {!list.length && (
            <div className="py-16 text-center text-[14px] text-ink-faint">
              {tab === 'meetings' ? <>No meeting notes yet. <button className="text-accent" onClick={() => void openMeeting()}>Create one</button></> : tab === 'favorites' ? 'Star a page to keep it here.' : tab === 'shared' ? 'Pages in your teamspaces show up here.' : 'Nothing here yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
