import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, BellOff, Search, ShieldAlert, X } from 'lucide-react';
import { requireSupabase } from '@/lib/supabase';
import './AccountSafetySettings.css';

type ControlType = 'block' | 'mute' | 'restrict';
type Member = { id: string; display_name: string; username: string | null };
type ActiveControl = { targetId: string; type: ControlType; member: Member | null };

export function AccountSafetySettings({ userId }: { userId: string }) {
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [active, setActive] = useState<ActiveControl[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletionPhrase, setDeletionPhrase] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    const client = requireSupabase() as any;
    setLoading(true);
    setError('');
    try {
      const [{ data: blocks, error: blockError }, { data: controls, error: controlError }] = await Promise.all([
        client.from('user_blocks').select('blocked_id, target_display_name, target_username').eq('blocker_id', userId),
        client.from('user_account_controls').select('target_id, control_type, target_display_name, target_username').eq('owner_id', userId),
      ]);
      if (blockError) throw blockError;
      if (controlError) throw controlError;
      const entries: ActiveControl[] = [
        ...(blocks ?? []).map((row: { blocked_id: string; target_display_name: string | null; target_username: string | null }) => ({
          targetId: row.blocked_id, type: 'block' as const,
          member: { id: row.blocked_id, display_name: row.target_display_name || 'VISITME member', username: row.target_username },
        })),
        ...(controls ?? []).map((row: { target_id: string; control_type: 'mute' | 'restrict'; target_display_name: string | null; target_username: string | null }) => ({
          targetId: row.target_id, type: row.control_type,
          member: { id: row.target_id, display_name: row.target_display_name || 'VISITME member', username: row.target_username },
        })),
      ];
      setActive(entries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your safety settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  const searchMembers = async () => {
    const term = query.trim();
    if (term.length < 2) { setMembers([]); return; }
    const client = requireSupabase() as any;
    setBusy('search');
    setError('');
    try {
      const escaped = term.replace(/[,%()]/g, ' ').trim();
      const { data, error: searchError } = await client.from('profiles')
        .select('id, display_name, username')
        .neq('id', userId)
        .eq('is_discoverable', true)
        .eq('profile_visibility', 'public')
        .or(`display_name.ilike.%${escaped}%,username.ilike.%${escaped}%`)
        .limit(8);
      if (searchError) throw searchError;
      setMembers((data ?? []) as Member[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member search failed.');
    } finally {
      setBusy(null);
    }
  };

  const apply = async (member: Member, type: ControlType) => {
    const key = member.id + ':' + type;
    if (busy) return;
    const client = requireSupabase() as any;
    setBusy(key);
    setError('');
    try {
      if (type === 'block') {
        const { error: writeError } = await client.from('user_blocks').insert({ blocker_id: userId, blocked_id: member.id, target_display_name: member.display_name, target_username: member.username });
        if (writeError) throw writeError;
      } else {
        const { error: writeError } = await client.from('user_account_controls').insert({ owner_id: userId, target_id: member.id, control_type: type, target_display_name: member.display_name, target_username: member.username });
        if (writeError) throw writeError;
      }
      setMembers((current) => current.filter((item) => item.id !== member.id));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This safety setting could not be saved.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (entry: ActiveControl) => {
    const key = entry.targetId + ':' + entry.type;
    if (busy) return;
    const client = requireSupabase() as any;
    setBusy(key);
    setError('');
    try {
      const result = entry.type === 'block'
        ? await client.from('user_blocks').delete().eq('blocker_id', userId).eq('blocked_id', entry.targetId)
        : await client.from('user_account_controls').delete().eq('owner_id', userId).eq('target_id', entry.targetId).eq('control_type', entry.type);
      if (result.error) throw result.error;
      setActive((current) => current.filter((item) => !(item.targetId === entry.targetId && item.type === entry.type)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This safety setting could not be removed.');
    } finally {
      setBusy(null);
    }
  };

  const deleteAccount = async () => {
    if (deletionPhrase !== 'DELETE MY ACCOUNT' || deleting) return;
    if (!window.confirm('Permanently delete your VISITME account? Your profile and sign-in will be removed. Your published posts, comments and shared conversation history will remain anonymously.')) return;
    setDeleting(true);
    setError('');
    try {
      const client = requireSupabase();
      const { data, error: invokeError } = await client.functions.invoke('manage-accounts', {
        body: { action: 'self-delete', confirmation: deletionPhrase },
      });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || 'Your account could not be deleted.');
      await client.auth.signOut();
      window.location.assign('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your account could not be deleted.');
      setDeleting(false);
    }
  };

  const existing = useMemo(() => new Set(active.map((entry) => entry.targetId + ':' + entry.type)), [active]);
  const iconFor = (type: ControlType) => type === 'block' ? <Ban size={15} /> : type === 'mute' ? <BellOff size={15} /> : <ShieldAlert size={15} />;
  const labelFor = (type: ControlType) => type === 'block' ? 'Blocked' : type === 'mute' ? 'Muted' : 'Restricted';

  return (
    <section className="account-safety" aria-labelledby="account-safety-title">
      <div className="account-safety-heading">
        <div><span>PRIVACY & CONTROL</span><h2 id="account-safety-title">Account safety</h2><p>Choose who can interact with you and whose updates appear in your feed.</p></div>
        <ShieldAlert size={23} aria-hidden="true" />
      </div>
      <form className="account-safety-search" onSubmit={(event) => { event.preventDefault(); void searchMembers(); }}>
        <label htmlFor="account-safety-search">Find a member</label>
        <div><Search size={17} /><input id="account-safety-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by display name or username" /><button type="submit" disabled={busy === 'search' || query.trim().length < 2}>{busy === 'search' ? 'Searching…' : 'Search'}</button></div>
      </form>
      {error && <p className="account-safety-error" role="alert">{error}</p>}
      {members.length > 0 && <div className="account-safety-results"><h3>Search results</h3>{members.map((member) => <article key={member.id}><div><strong>{member.display_name || 'VISITME member'}</strong><small>{member.username ? '@' + member.username : 'Member'}</small></div><div className="account-safety-actions">{(['mute', 'restrict', 'block'] as ControlType[]).map((type) => <button key={type} type="button" disabled={Boolean(busy) || existing.has(member.id + ':' + type)} onClick={() => void apply(member, type)}>{iconFor(type)} {existing.has(member.id + ':' + type) ? labelFor(type) : type[0].toUpperCase() + type.slice(1)}</button>)}</div></article>)}</div>}
      <div className="account-safety-current"><h3>Your active controls</h3>{loading ? <p>Loading safety settings…</p> : active.length ? active.map((entry) => <article key={entry.targetId + ':' + entry.type}><div><strong>{entry.member?.display_name || 'VISITME member'}</strong><small>{entry.member?.username ? '@' + entry.member.username : 'Member'} · {labelFor(entry.type)}</small></div><button type="button" className="account-safety-remove" disabled={Boolean(busy)} onClick={() => void remove(entry)} aria-label={'Remove ' + entry.type + ' for ' + (entry.member?.display_name || 'member')}><X size={16} /> Remove</button></article>) : <p>You have not muted, restricted or blocked anyone.</p>}</div>
      <p className="account-safety-note"><strong>Block:</strong> hides each other's profiles and prevents new connections or messages. <strong>Mute:</strong> hides their posts from your feed. <strong>Restrict:</strong> prevents them from commenting on your posts or messaging you. These controls do not delete anyone's content.</p>
      <section className="account-safety-delete" aria-labelledby="account-safety-delete-title">
        <div><h3 id="account-safety-delete-title">Permanently delete my account</h3>
          <p>This removes your sign-in and private profile information, including your profile and cover photos. Your published posts, comments and shared conversation history remain under “Former VISITME Member”.</p>
          <p>For protection, you must have signed in again within the last 10 minutes.</p>
        </div>
        <label htmlFor="account-safety-delete-confirm">Type <strong>DELETE MY ACCOUNT</strong> to confirm</label>
        <input id="account-safety-delete-confirm" value={deletionPhrase} onChange={(event) => setDeletionPhrase(event.target.value)} autoComplete="off" placeholder="DELETE MY ACCOUNT" />
        <button type="button" disabled={deleting || deletionPhrase !== 'DELETE MY ACCOUNT'} onClick={() => void deleteAccount()}>{deleting ? 'Deleting account…' : 'Permanently delete my account'}</button>
      </section>
    </section>
  );
}
