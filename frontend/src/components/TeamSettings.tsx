import { LogOut, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePages } from '../context/PagesContext';
import { cn, initials } from '../lib/utils';
import type { Team, TeamRole } from '../types';
import { Button, Confirm, EmojiPicker, Modal, type Anchor } from './ui';

export function TeamIcon({ team, size = 18 }: { team?: Pick<Team, 'icon' | 'name'> | null; size?: number }) {
  if (team?.icon) return <span className="inline-flex shrink-0 items-center justify-center leading-none" style={{ fontSize: size - 2, width: size, height: size }}>{team.icon}</span>;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded bg-accent/15 font-semibold text-accent" style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}>
      {initials(team?.name ?? '?').slice(0, 1)}
    </span>
  );
}

/** Make a teamspace: a name and an icon. People are added afterwards. */
export function NewTeam({ onClose, onCreated }: { onClose: () => void; onCreated: (team: Team) => void }) {
  const { createTeam } = usePages();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [emoji, setEmoji] = useState<Anchor | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const team = await createTeam(name.trim(), icon);
    setBusy(false);
    if (team) onCreated(team);
  };
  return (
    <Modal onClose={onClose} label="Create a teamspace" className="max-w-[440px]">
      <form onSubmit={(e) => void submit(e)} className="p-6">
        <h2 className="text-[18px] font-semibold text-ink-strong">Create a teamspace</h2>
        <p className="mt-1 text-[14px] text-ink-muted">Pages in a teamspace are shared with everyone you add to it.</p>
        <label className="label mt-5" htmlFor="team-name">Icon and name</label>
        <div className="flex gap-2">
          <button type="button" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line hover:bg-hover" aria-label="Choose an icon"
            onClick={(e) => setEmoji(e.currentTarget.getBoundingClientRect())}>
            <TeamIcon team={{ icon, name: name || '?' }} size={20} />
          </button>
          <input id="team-name" className="field" autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Design" />
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>Create teamspace</Button>
        </div>
      </form>
      {emoji && <EmojiPicker anchor={emoji} onClose={() => setEmoji(null)} onPick={setIcon} onRemove={icon ? () => setIcon('') : undefined} />}
    </Modal>
  );
}

/** A teamspace's name, icon and people. Owners can change everything; members can see who is in it and leave. */
export default function TeamSettings({ teamId, onClose }: { teamId: number; onClose: () => void }) {
  const { teams, updateTeam, deleteTeam, addMember, setMemberRole, removeMember, pages } = usePages();
  const { user } = useAuth();
  const team = teams.find((t) => t.id === teamId);
  const [name, setName] = useState(team?.name ?? '');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('member');
  const [adding, setAdding] = useState(false);
  const [emoji, setEmoji] = useState<Anchor | null>(null);
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null);
  if (!team) return null;
  const owner = team.role === 'owner';
  const pageCount = Object.values(pages).filter((p) => p.team_id === team.id && !p.trashed_at).length;

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    if (await addMember(team.id, email.trim(), role)) { setEmail(''); setRole('member'); }
    setAdding(false);
  };
  const saveName = () => { if (name.trim() && name.trim() !== team.name) void updateTeam(team.id, { name: name.trim() }); else setName(team.name); };

  return (
    <Modal onClose={onClose} label={`${team.name} settings`} className="max-w-[560px]">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <Users size={16} className="text-ink-muted" />
        <span className="flex-1 text-[14px] font-medium text-ink">Teamspace settings</span>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-5 py-4 scroll-thin">
        <div className="flex items-center gap-2">
          <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line hover:bg-hover disabled:hover:bg-transparent" disabled={!owner}
            aria-label="Change icon" onClick={(e) => setEmoji(e.currentTarget.getBoundingClientRect())}>
            <TeamIcon team={team} size={26} />
          </button>
          <input className="field h-10 text-[16px] font-semibold" value={name} disabled={!owner} maxLength={80} aria-label="Teamspace name"
            onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </div>
        <p className="mt-2 text-[13px] text-ink-faint">{pageCount} {pageCount === 1 ? 'page' : 'pages'} · every member can read and edit them.</p>

        <h3 className="mb-2 mt-6 text-[13px] font-semibold text-ink-strong">Members · {team.members.length}</h3>
        {owner && (
          <form onSubmit={(e) => void invite(e)} className="mb-3 flex gap-2">
            <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email of someone with an account here" aria-label="Email" />
            <select className="field w-auto" value={role} onChange={(e) => setRole(e.target.value as TeamRole)} aria-label="Role">
              <option value="member">Member</option>
              <option value="owner">Owner</option>
            </select>
            <Button type="submit" loading={adding} disabled={!email.trim()}><UserPlus size={15} />Add</Button>
          </form>
        )}
        <div className="divide-y divide-line rounded-lg border border-line">
          {team.members.map((member) => {
            const me = member.id === user?.id;
            return (
              <div key={member.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-faint/20 text-[12px] font-semibold text-ink-muted">{initials(member.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-ink">{member.name}{me && <span className="text-ink-faint"> (you)</span>}</span>
                  <span className="block truncate text-[12px] text-ink-faint">{member.email}</span>
                </span>
                {owner ? (
                  <select className="h-7 rounded-md bg-transparent px-1 text-[13px] text-ink-muted hover:bg-hover" value={member.role} aria-label={`Role of ${member.name}`}
                    onChange={(e) => void setMemberRole(team.id, member.id, e.target.value as TeamRole)}>
                    <option value="member">Member</option>
                    <option value="owner">Owner</option>
                  </select>
                ) : <span className="text-[13px] capitalize text-ink-faint">{member.role}</span>}
                {owner && !me && (
                  <button className="icon-btn h-7 w-7" aria-label={`Remove ${member.name}`} title="Remove from teamspace" onClick={() => void removeMember(team.id, member.id)}><X size={15} /></button>
                )}
              </div>
            );
          })}
        </div>
        {owner && <p className="mt-2 text-[12px] text-ink-faint">People need an account on this Notecraft server before you can add them.</p>}

        <div className={cn('mt-6 flex flex-wrap gap-2 border-t border-line pt-4')}>
          <Button variant="outline" onClick={() => setConfirm('leave')}><LogOut size={15} />Leave teamspace</Button>
          {owner && <Button variant="outline" className="text-danger" onClick={() => setConfirm('delete')}><Trash2 size={15} />Delete teamspace</Button>}
        </div>
      </div>
      {emoji && <EmojiPicker anchor={emoji} onClose={() => setEmoji(null)} onPick={(icon) => void updateTeam(team.id, { icon })} onRemove={team.icon ? () => void updateTeam(team.id, { icon: '' }) : undefined} />}
      {confirm === 'delete' && (
        <Confirm title={`Delete ${team.name}?`} body={`This deletes the teamspace and all ${pageCount} of its pages for every member. It cannot be undone.`} confirm="Delete teamspace"
          onConfirm={() => { void deleteTeam(team.id); onClose(); }} onClose={() => setConfirm(null)} />
      )}
      {confirm === 'leave' && (
        <Confirm title={`Leave ${team.name}?`} body="You will lose access to its pages until an owner adds you again." confirm="Leave"
          onConfirm={() => { void removeMember(team.id, user!.id); onClose(); }} onClose={() => setConfirm(null)} />
      )}
    </Modal>
  );
}
