import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, BellOff, Search, ShieldAlert, X } from 'lucide-react';
import { requireSupabase } from '@/lib/supabase';
import './AccountSafetySettings.css';
import { ModeratorCaseConsole, ReportHistory } from '@/components/ReportWorkflow';

type ControlType = 'block' | 'mute' | 'restrict';
type Member = { id: string; display_name: string; username: string | null };
type ActiveControl = { targetId: string; type: ControlType; member: Member | null };
type AdminMember = Member & { email: string | null };
type AuditEntry = { id: string; actor_id: string | null; target_user_id: string | null; action: string; reason: string; details: Record<string, unknown>; created_at: string };

export function AccountSafetySettings({ userId }: { userId: string }) {
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [active, setActive] = useState<ActiveControl[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletionPhrase, setDeletionPhrase] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [moderatorPermissions, setModeratorPermissions] = useState<string[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminMembers, setAdminMembers] = useState<AdminMember[]>([]);
  const [adminReason, setAdminReason] = useState('');
  const [adminDuration, setAdminDuration] = useState('720h');
  const [adminBusy, setAdminBusy] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  const load = useCallback(async () => {
    const client = requireSupabase();
    setLoading(true);
    setError('');
    try {
      const [{ data: adminStatus, error: adminStatusError }, { data: permissionData, error: permissionError }] = await Promise.all([
        client.rpc('is_visitme_admin'),
        client.rpc('get_my_report_moderator_permissions'),
      ]);
      if (!adminStatusError) {
        const admin = adminStatus === true;
        setIsAdmin(admin);
        setModeratorPermissions(admin
          ? ['case_view', 'case_decide', 'case_assign', 'appeal_view', 'appeal_decide', 'enforce_content', 'enforce_account', 'manage_moderators']
          : !permissionError && Array.isArray(permissionData) ? permissionData as string[] : []);
        if (admin) {
          const { data: auditData, error: auditError } = await client.rpc('get_visitme_admin_audit');
          if (!auditError) setAuditEntries((auditData ?? []) as AuditEntry[]);
        } else {
          setAuditEntries([]);
        }
      } else {
        setModeratorPermissions([]);
      }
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
    const client = requireSupabase();
    setBusy('search');
    setError('');
    try {
      const escaped = term.replace(/[,%()]/g, ' ').trim();
      const { data, error: searchError } = await client.from('profiles')
        .select('id, display_name, username')
        .neq('id', userId)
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
    const client = requireSupabase();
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
    const client = requireSupabase();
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

  const searchAdminMembers = async () => {
    if (!isAdmin || adminSearch.trim().length < 2 || adminBusy) return;
    setAdminBusy('search');
    setError('');
    try {
      const { data, error: invokeError } = await requireSupabase().functions.invoke('manage-accounts', {
        body: { action: 'list-users', query: adminSearch.trim() },
      });
      if (invokeError) throw invokeError;
      if (!Array.isArray(data?.users)) throw new Error(data?.error || 'Member search failed.');
      setAdminMembers(data.users as AdminMember[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member search failed.');
    } finally {
      setAdminBusy(null);
    }
  };

  const runAdminAction = async (member: AdminMember, action: 'suspend' | 'delete') => {
    if (!isAdmin || adminBusy || adminReason.trim().length < 8) {
      setError('Enter an administrative reason of at least 8 characters.');
      return;
    }
    if (action === 'suspend' && !window.confirm('Suspend this member account for the selected duration?')) return;
    if (action === 'delete' && !window.confirm('Permanently delete this member account? Their published content will remain anonymously.')) return;
    setAdminBusy(member.id + ':' + action);
    setError('');
    try {
      const { data, error: invokeError } = await requireSupabase().functions.invoke('manage-accounts', {
        body: { action, target_user_id: member.id, reason: adminReason.trim(), duration: adminDuration },
      });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || 'The administrator action failed.');
      setAdminMembers((current) => action === 'delete' ? current.filter((item) => item.id !== member.id) : current);
      setAdminReason('');
      setError('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The administrator action failed.');
    } finally {
      setAdminBusy(null);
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
      try { await client.auth.signOut(); } catch { /* The account has already been deleted; clear the page regardless. */ }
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
      <ReportHistory />
      {moderatorPermissions.includes('case_view') && <ModeratorCaseConsole permissions={moderatorPermissions} />}
      {isAdmin && <section className="account-safety-admin" aria-labelledby="account-safety-admin-title">
        <div><span>ADMINISTRATOR TOOLS</span><h3 id="account-safety-admin-title">Member moderation</h3><p>Search member accounts, suspend harmful accounts or permanently remove accounts when necessary. Every action requires a reason and is audited.</p></div>
        <form className="account-safety-search" onSubmit={(event) => { event.preventDefault(); void searchAdminMembers(); }}>
          <label htmlFor="account-safety-admin-search">Search members by name, username or email</label>
          <div><Search size={17} /><input id="account-safety-admin-search" value={adminSearch} onChange={(event) => setAdminSearch(event.target.value)} placeholder="Name, username or email" /><button type="submit" disabled={adminBusy === 'search' || adminSearch.trim().length < 2}>{adminBusy === 'search' ? 'Searching…' : 'Search'}</button></div>
        </form>
        {adminMembers.length > 0 && <div className="account-safety-admin-results">{adminMembers.map((member) => <article key={member.id}>
          <div><strong>{member.display_name || 'VISITME member'}</strong><small>{member.email || member.username || member.id}</small></div>
          <div className="account-safety-admin-actions"><button type="button" disabled={Boolean(adminBusy)} onClick={() => void runAdminAction(member, 'suspend')}>Suspend</button><button type="button" disabled={Boolean(adminBusy)} onClick={() => void runAdminAction(member, 'delete')}>Delete account</button></div>
        </article>)}</div>}
        <label className="account-safety-admin-reason">Reason for this action<textarea spellCheck={true} value={adminReason} onChange={(event) => setAdminReason(event.target.value)} minLength={8} maxLength={1000} rows={2} placeholder="Record the reason for the moderation decision…" /></label>
        <label className="account-safety-admin-duration">Suspension duration<select value={adminDuration} onChange={(event) => setAdminDuration(event.target.value)}><option value="24h">24 hours</option><option value="168h">7 days</option><option value="720h">30 days</option><option value="876000h">Permanent (100 years)</option></select></label>
        <div className="account-safety-audit"><div><h4>Recent administrator audit log</h4><button type="button" disabled={Boolean(adminBusy)} onClick={() => void load()}>Refresh</button></div>
          {auditEntries.length ? auditEntries.map((entry) => <article key={entry.id}><div><strong>{entry.action.toUpperCase()} · {entry.details?.phase === 'completed' ? 'Completed' : 'Requested'}</strong><small>Target: {entry.target_user_id ? entry.target_user_id.slice(0, 8) : 'Unknown'} · {new Date(entry.created_at).toLocaleString()}</small><p>{entry.reason}</p></div></article>) : <p>No administrator actions have been recorded yet.</p>}
        </div>
      </section>}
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
