import { Download, Monitor, Moon, Plus, Settings as SettingsIcon, Sun } from 'lucide-react';
import { useState } from 'react';
import TeamSettings, { NewTeam, TeamIcon } from '../components/TeamSettings';
import TopBar from '../components/TopBar';
import { Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePages } from '../context/PagesContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api, downloadText, json } from '../lib/api';
import { localDateString } from '../lib/utils';
import type { Page, User } from '../types';

export default function Settings() {
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pages, teams } = usePages();
  const [managing, setManaging] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const { toast } = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const saveName = async () => {
    setSaving(true);
    try { setUser(await api<User>('/auth/me', json('PATCH', { name }))); toast('Saved'); }
    catch (error) { toast(error instanceof Error ? error.message : 'Could not save', 'error'); }
    finally { setSaving(false); }
  };

  const exportAll = async () => {
    setExporting(true);
    try {
      const full = await Promise.all(Object.keys(pages).map((id) => api<Page>(`/pages/${id}`)));
      downloadText(`notecraft-export-${localDateString()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), pages: full }, null, 2), 'application/json');
    } finally { setExporting(false); }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Settings" icon={<SettingsIcon size={15} />} />
      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[720px] px-6 pb-16 pt-8 sm:px-12">
          <h1 className="mb-6 text-[32px] font-bold text-ink-strong">Settings</h1>

          <section className="mb-8">
            <h2 className="mb-3 border-b border-line pb-2 text-[15px] font-semibold text-ink-strong">Account</h2>
            <label className="label" htmlFor="name">Preferred name</label>
            <div className="flex max-w-md gap-2">
              <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              <Button onClick={() => void saveName()} loading={saving} disabled={!name.trim() || name === user?.name}>Save</Button>
            </div>
            <p className="mt-2 text-[13px] text-ink-faint">Signed in as {user?.email}</p>
          </section>

          <section className="mb-8">
            <h2 className="mb-3 border-b border-line pb-2 text-[15px] font-semibold text-ink-strong">Appearance</h2>
            <div className="flex items-center justify-between gap-4">
              <div><div className="text-[14px] text-ink">Theme</div><div className="text-[13px] text-ink-faint">Light or dark, for this browser.</div></div>
              <div className="flex rounded-lg bg-[rgb(var(--hover)/.06)] p-0.5">
                {(['light', 'dark'] as const).map((option) => (
                  <button key={option} onClick={() => theme !== option && toggleTheme()}
                    className={`flex h-7 items-center gap-1.5 rounded-md px-3 text-[13px] capitalize ${theme === option ? 'bg-paper text-ink shadow-card dark:bg-float' : 'text-ink-muted'}`}>
                    {option === 'light' ? <Sun size={14} /> : <Moon size={14} />}{option}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
              <h2 className="text-[15px] font-semibold text-ink-strong">Teamspaces</h2>
              <Button variant="ghost" className="h-7 px-2" onClick={() => setCreating(true)}><Plus size={15} />New teamspace</Button>
            </div>
            {teams.length ? (
              <div className="divide-y divide-line rounded-lg border border-line">
                {teams.map((team) => (
                  <div key={team.id} className="flex items-center gap-3 px-3 py-2.5">
                    <TeamIcon team={team} size={22} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-ink">{team.name}</span>
                      <span className="block text-[12px] text-ink-faint">{team.members.length} {team.members.length === 1 ? 'member' : 'members'} · you are {team.role === 'owner' ? 'an owner' : 'a member'}</span>
                    </span>
                    <Button variant="outline" className="h-7" onClick={() => setManaging(team.id)}>{team.role === 'owner' ? 'Manage' : 'View'}</Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[14px] text-ink-muted">Teamspaces hold pages you share with other people on this server. Everyone in a teamspace can read and edit its pages.</p>
            )}
          </section>

          <section>
            <h2 className="mb-3 border-b border-line pb-2 text-[15px] font-semibold text-ink-strong">Your data</h2>
            <div className="flex items-center justify-between gap-4">
              <div><div className="text-[14px] text-ink">Export workspace</div><div className="text-[13px] text-ink-faint">Every page, database and row you can open, as one JSON file.</div></div>
              <Button variant="outline" onClick={() => void exportAll()} loading={exporting}><Download size={15} />Export</Button>
            </div>
            <p className="mt-6 flex items-center gap-2 text-[13px] text-ink-faint"><Monitor size={14} />Notecraft is self-hosted: everything lives on your own server.</p>
          </section>
        </div>
      </div>
      {creating && <NewTeam onClose={() => setCreating(false)} onCreated={(team) => { setCreating(false); setManaging(team.id); }} />}
      {managing !== null && <TeamSettings teamId={managing} onClose={() => setManaging(null)} />}
    </div>
  );
}
