import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, json } from '../lib/api';
import { meetingsDatabase, newDatabase } from '../lib/database';
import { uid } from '../lib/utils';
import type { Block, DatabaseDef, Page, PageSummary, Team, TeamRole, ViewType } from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

type Patch = Partial<Pick<Page, 'title' | 'icon' | 'cover' | 'content' | 'props' | 'database' | 'is_favorite' | 'full_width' | 'position' | 'parent_id' | 'team_id'>>;

interface CreateOptions {
  parent_id?: number | null;
  /** For a top-level page: the teamspace to put it in. */
  team_id?: number | null;
  kind?: 'page' | 'database';
  title?: string;
  icon?: string;
  content?: Block[];
  props?: PageSummary['props'];
  database?: DatabaseDef;
  position?: number;
}

interface PagesValue {
  pages: Record<number, PageSummary>;
  loaded: boolean;
  /** Pages that are not in the trash, nor under a page that is. */
  alive: (page?: PageSummary | null) => boolean;
  /** A page's sub-pages, or with a null parent the top-level pages of a teamspace (or of Private, when teamId is null). */
  childrenOf: (parentId: number | null, teamId?: number | null) => PageSummary[];
  ancestors: (id: number) => PageSummary[];
  create: (options?: CreateOptions) => Promise<Page>;
  createDatabase: (parentId: number | null, type?: ViewType, title?: string) => Promise<Page>;
  update: (id: number, patch: Patch) => Promise<Page | undefined>;
  /** Merges a full page from the server (after a content save) into the list. */
  absorb: (page: PageSummary) => void;
  trash: (id: number) => Promise<void>;
  restore: (id: number) => Promise<void>;
  destroy: (id: number) => Promise<void>;
  emptyTrash: () => Promise<void>;
  duplicate: (id: number) => Promise<PageSummary | undefined>;
  meetingsDb: PageSummary | undefined;
  newMeeting: () => Promise<Page>;
  peek: number | null;
  setPeek: (id: number | null) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  movingId: number | null;
  setMovingId: (id: number | null) => void;
  /** Recently opened pages, most recent first (kept in this browser). */
  recents: number[];
  visit: (id: number) => void;
  /** Fetches the page list again, to pick up teammates' changes. */
  reload: () => Promise<void>;
  teams: Team[];
  createTeam: (name: string, icon?: string) => Promise<Team | undefined>;
  updateTeam: (id: number, patch: { name?: string; icon?: string }) => Promise<void>;
  deleteTeam: (id: number) => Promise<void>;
  addMember: (teamId: number, email: string, role?: TeamRole) => Promise<boolean>;
  setMemberRole: (teamId: number, userId: number, role: TeamRole) => Promise<void>;
  removeMember: (teamId: number, userId: number) => Promise<void>;
  /** A person's name, for anyone in one of your teamspaces. */
  personName: (id?: number | null) => string;
}

const PagesContext = createContext<PagesValue | null>(null);
const RECENTS = 'notecraft.recents';

const strip = ({ content: _content, ...summary }: Page | PageSummary & { content?: Block[] }) => summary as PageSummary;

export function PagesProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [pages, setPages] = useState<Record<number, PageSummary>>({});
  const [teams, setTeams] = useState<Team[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [peek, setPeek] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [recents, setRecents] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(RECENTS) ?? '[]'); } catch { return []; } });
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const reload = useCallback(async () => {
    const [list, teamList] = await Promise.all([api<PageSummary[]>('/pages'), api<Team[]>('/teams')]);
    setPages(Object.fromEntries(list.map((p) => [p.id, p])));
    setTeams(teamList);
  }, []);

  useEffect(() => {
    reload().catch((error: Error) => toast(error.message, 'error')).finally(() => setLoaded(true));
  }, [reload, toast]);

  // Pick up what teammates changed when you come back to the tab, and now and then while it is open.
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 5_000) return;
      last = Date.now();
      reload().catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, [reload]);

  const merge = useCallback((list: PageSummary[]) => {
    setPages((current) => {
      const next = { ...current };
      for (const page of list) next[page.id] = strip(page);
      return next;
    });
  }, []);

  const absorb = useCallback((page: PageSummary) => merge([page]), [merge]);

  const alive = useCallback((page?: PageSummary | null) => {
    for (let p = page; p; p = p.parent_id ? pagesRef.current[p.parent_id] : undefined) {
      if (p.trashed_at) return false;
    }
    return !!page;
  }, []);

  const childrenOf = useCallback((parentId: number | null, teamId: number | null = null) =>
    Object.values(pages)
      .filter((p) => p.parent_id === parentId && !p.trashed_at && (parentId !== null || (p.team_id ?? null) === teamId))
      .sort((a, b) => a.position - b.position || a.id - b.id), [pages]);

  const ancestors = useCallback((id: number) => {
    const chain: PageSummary[] = [];
    for (let p = pages[id]?.parent_id ? pages[pages[id].parent_id!] : undefined; p; p = p.parent_id ? pages[p.parent_id] : undefined) chain.unshift(p);
    return chain;
  }, [pages]);

  const create = useCallback(async (options: CreateOptions = {}) => {
    const page = await api<Page>('/pages', json('POST', { kind: 'page', ...options }));
    merge([page]);
    return page;
  }, [merge]);

  const createDatabase = useCallback((parentId: number | null, type: ViewType = 'table', title = '') =>
    create({ parent_id: parentId, kind: 'database', title, database: newDatabase(type) }), [create]);

  const update = useCallback(async (id: number, patch: Patch) => {
    const before = pagesRef.current[id];
    if (before) {
      const { content: _content, ...rest } = patch;
      setPages((current) => ({ ...current, [id]: { ...current[id], ...rest, updated_at: new Date().toISOString() } }));
    }
    try {
      const page = await api<Page>(`/pages/${id}`, json('PATCH', patch));
      merge([page]);
      // A page that changed space takes its sub-pages with it: fetch them again.
      if (before && (page.team_id ?? null) !== (before.team_id ?? null)) void reload().catch(() => undefined);
      return page;
    } catch (error) {
      if (before) setPages((current) => ({ ...current, [id]: before }));
      toast(error instanceof Error ? error.message : 'Could not save', 'error');
      return undefined;
    }
  }, [merge, toast, reload]);

  const trash = useCallback(async (id: number) => {
    merge(await api<PageSummary[]>(`/pages/${id}/trash`, json('POST')));
    setPeek((current) => (current === id ? null : current));
    toast('Moved to Trash', 'info');
  }, [merge, toast]);

  const restore = useCallback(async (id: number) => {
    merge(await api<PageSummary[]>(`/pages/${id}/restore`, json('POST')));
    const page = await api<PageSummary>(`/pages/${id}`);
    merge([page]);
  }, [merge]);

  const removeTree = useCallback((ids: Set<number>) => {
    setPages((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(Number(id)))));
  }, []);

  const destroy = useCallback(async (id: number) => {
    await api(`/pages/${id}`, json('DELETE'));
    const doomed = new Set<number>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const page of Object.values(pagesRef.current)) {
        if (page.parent_id && doomed.has(page.parent_id) && !doomed.has(page.id)) { doomed.add(page.id); grew = true; }
      }
    }
    removeTree(doomed);
  }, [removeTree]);

  const emptyTrash = useCallback(async () => {
    await api('/pages/trash', json('DELETE'));
    await reload();
  }, [reload]);

  const duplicate = useCallback(async (id: number) => {
    const copies = await api<PageSummary[]>(`/pages/${id}/duplicate`, json('POST'));
    merge(copies);
    toast('Duplicated');
    return copies[0];
  }, [merge, toast]);

  const meetingsDb = useMemo(() => Object.values(pages).find((p) => p.database?.meetings && !p.trashed_at && !p.team_id), [pages]);

  const newMeeting = useCallback(async () => {
    const db = meetingsDb ?? await create({ kind: 'database', title: 'My meetings', database: meetingsDatabase() });
    const dateProp = db.database?.properties.find((p) => p.type === 'date')?.id;
    const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    return create({
      parent_id: db.id, title: 'New meeting',
      props: dateProp ? { [dateProp]: { start: nowLocal } } : {},
      content: [
        { id: uid(), type: 'h3', text: 'Agenda' }, { id: uid(), type: 'bullet', text: '' },
        { id: uid(), type: 'h3', text: 'Notes' }, { id: uid(), type: 'p', text: '' },
        { id: uid(), type: 'h3', text: 'Action items' }, { id: uid(), type: 'todo', text: '' },
      ],
    });
  }, [meetingsDb, create]);

  const visit = useCallback((id: number) => {
    setRecents((current) => {
      const next = [id, ...current.filter((x) => x !== id)].slice(0, 30);
      localStorage.setItem(RECENTS, JSON.stringify(next));
      return next;
    });
  }, []);

  const fail = useCallback((error: unknown) => toast(error instanceof Error ? error.message : 'Something went wrong', 'error'), [toast]);
  const putTeam = useCallback((team: Team) => setTeams((current) => {
    const next = current.some((t) => t.id === team.id) ? current.map((t) => (t.id === team.id ? team : t)) : [...current, team];
    return next.sort((a, b) => a.name.localeCompare(b.name));
  }), []);

  const createTeam = useCallback(async (name: string, icon = '') => {
    try { const team = await api<Team>('/teams', json('POST', { name, icon })); putTeam(team); return team; }
    catch (error) { fail(error); return undefined; }
  }, [putTeam, fail]);

  const updateTeam = useCallback(async (id: number, patch: { name?: string; icon?: string }) => {
    try { putTeam(await api<Team>(`/teams/${id}`, json('PATCH', patch))); } catch (error) { fail(error); }
  }, [putTeam, fail]);

  const deleteTeam = useCallback(async (id: number) => {
    try {
      await api(`/teams/${id}`, json('DELETE'));
      setTeams((current) => current.filter((t) => t.id !== id));
      setPages((current) => Object.fromEntries(Object.entries(current).filter(([, p]) => p.team_id !== id)));
      toast('Teamspace deleted', 'info');
    } catch (error) { fail(error); }
  }, [fail, toast]);

  const addMember = useCallback(async (teamId: number, email: string, role: TeamRole = 'member') => {
    try { putTeam(await api<Team>(`/teams/${teamId}/members`, json('POST', { email, role }))); return true; }
    catch (error) { fail(error); return false; }
  }, [putTeam, fail]);

  const setMemberRole = useCallback(async (teamId: number, userId: number, role: TeamRole) => {
    try { putTeam(await api<Team>(`/teams/${teamId}/members/${userId}`, json('PATCH', { role }))); } catch (error) { fail(error); }
  }, [putTeam, fail]);

  const removeMember = useCallback(async (teamId: number, userId: number) => {
    try {
      await api(`/teams/${teamId}/members/${userId}`, json('DELETE'));
      if (userId === user?.id) {
        setTeams((current) => current.filter((t) => t.id !== teamId));
        setPages((current) => Object.fromEntries(Object.entries(current).filter(([, p]) => p.team_id !== teamId)));
        toast('You left the teamspace', 'info');
      } else {
        setTeams((current) => current.map((t) => (t.id === teamId ? { ...t, members: t.members.filter((m) => m.id !== userId) } : t)));
      }
    } catch (error) { fail(error); }
  }, [user?.id, fail, toast]);

  const people = useMemo(() => {
    const names = new Map<number, string>();
    for (const team of teams) for (const member of team.members) names.set(member.id, member.name);
    if (user) names.set(user.id, user.name);
    return names;
  }, [teams, user]);
  const personName = useCallback((id?: number | null) => (id && people.get(id)) || 'Someone', [people]);

  const value = useMemo<PagesValue>(() => ({
    pages, loaded, alive, childrenOf, ancestors, create, createDatabase, update, absorb, trash, restore, destroy, emptyTrash, duplicate,
    meetingsDb, newMeeting, peek, setPeek, searchOpen, setSearchOpen, movingId, setMovingId, recents, visit,
    reload, teams, createTeam, updateTeam, deleteTeam, addMember, setMemberRole, removeMember, personName,
  }), [pages, loaded, alive, childrenOf, ancestors, create, createDatabase, update, absorb, trash, restore, destroy, emptyTrash, duplicate,
    meetingsDb, newMeeting, peek, searchOpen, movingId, recents, visit,
    reload, teams, createTeam, updateTeam, deleteTeam, addMember, setMemberRole, removeMember, personName]);

  return <PagesContext.Provider value={value}>{children}</PagesContext.Provider>;
}

export function usePages() {
  const context = useContext(PagesContext);
  if (!context) throw new Error('usePages must be used within PagesProvider');
  return context;
}

export const pageTitle = (page?: PageSummary | null) => page?.title?.trim() || (page?.kind === 'database' ? 'Untitled database' : 'Untitled');
