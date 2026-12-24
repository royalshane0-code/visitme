import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Clock3, Heart, RefreshCw, Search, UserRound, Users, X,
} from 'lucide-react';
import {
  getMyConnectionsWithProfiles, getPublicProfileImage, respondToConnection,
  type VisitMeConnectionWithProfiles,
} from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import './ConnectionsView.css';

type Props = {
  userId: string | null;
  onOpenPeople: () => void;
  onRequireAuth: () => void;
  onShowToast: (message: string) => void;
  initialTab?: ConnectionTab;
};
type ConnectionTab = 'connections' | 'received' | 'sent';

function otherProfile(connection: VisitMeConnectionWithProfiles, userId: string) {
  return connection.requester_id === userId ? connection.recipient : connection.requester;
}

function displayName(profile: NonNullable<ReturnType<typeof otherProfile>>) {
  return profile.display_name?.trim() || 'VISITME member';
}

export function ConnectionsView({ userId, onOpenPeople, onRequireAuth, onShowToast, initialTab = 'connections' }: Props) {
  const requestVersion = useRef(0);
  const activeUserId = useRef(userId);
  activeUserId.current = userId;
  const [connections, setConnections] = useState<VisitMeConnectionWithProfiles[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [tab, setTab] = useState<ConnectionTab>(initialTab);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(Boolean(userId));
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async (quiet = false) => {
    if (activeUserId.current !== userId) return;
    const version = ++requestVersion.current;
    if (!userId) {
      setConnections([]);
      setAvatars({});
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (!quiet) setLoading(true);
    setRefreshing(true);
    setError('');
    try {
      const rows = await getMyConnectionsWithProfiles(userId);
      if (version !== requestVersion.current) return;
      const paths = [...new Set(rows.map((row) => otherProfile(row, userId)?.avatar_path).filter((path): path is string => Boolean(path)))];
      const resolved = await Promise.all(paths.map(async (path) => [path, await getPublicProfileImage(path, 'avatar')] as const));
      if (version !== requestVersion.current) return;
      setConnections(rows);
      setAvatars(Object.fromEntries(resolved));
    } catch (cause) {
      if (version !== requestVersion.current) return;
      setError(cause instanceof Error ? cause.message : 'Your connections could not be loaded.');
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [userId]);

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  useEffect(() => {
    setConnections([]);
    setAvatars({});
    setBusyId(null);
    setError('');
    void refresh();
    return () => { requestVersion.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const client = requireSupabase();
    const handleConnectionChange = (payload: { eventType: string; new: Record<string, unknown> }) => {
      if (activeUserId.current !== userId) return;
      if (payload.eventType === 'INSERT') {
        void refresh(true);
        return;
      }
      const changed = payload.new as { id?: string; status?: string; updated_at?: string };
      if (!changed.id || !changed.status) return;
      setConnections((current) => current.map((item) => item.id === changed.id
        ? { ...item, status: changed.status as VisitMeConnectionWithProfiles['status'], updated_at: changed.updated_at ?? item.updated_at }
        : item));
    };
    const channel = client.channel('visitme-connections-live-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections', filter: 'requester_id=eq.' + userId }, handleConnectionChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections', filter: 'recipient_id=eq.' + userId }, handleConnectionChange)
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [userId, refresh]);

  const filtered = useMemo(() => {
    if (!userId) return [];
    const term = search.trim().toLowerCase();
    return connections.filter((connection) => {
      const matchesTab = tab === 'connections'
        ? connection.status === 'accepted'
        : tab === 'received'
          ? connection.status === 'pending' && connection.recipient_id === userId
          : connection.status === 'pending' && connection.requester_id === userId;
      if (!matchesTab) return false;
      if (!term) return true;
      const profile = otherProfile(connection, userId);
      return [profile?.display_name ?? '', profile?.username ?? '', profile?.city ?? '', profile?.country_code ?? '']
        .join(' ').toLowerCase().includes(term);
    });
  }, [connections, search, tab, userId]);

  const counts = useMemo(() => ({
    accepted: connections.filter((item) => item.status === 'accepted').length,
    received: connections.filter((item) => item.status === 'pending' && item.recipient_id === userId).length,
    sent: connections.filter((item) => item.status === 'pending' && item.requester_id === userId).length,
  }), [connections, userId]);

  const respond = async (connection: VisitMeConnectionWithProfiles, status: 'accepted' | 'declined' | 'cancelled') => {
    if (busyId || !userId) return;
    const version = requestVersion.current;
    setBusyId(connection.id);
    setError('');
    try {
      await respondToConnection(connection.id, status);
      if (version !== requestVersion.current) return;
      setConnections((current) => current.map((item) => item.id === connection.id ? { ...item, status } : item));
      onShowToast(status === 'accepted' ? 'Connection accepted.' : status === 'cancelled' ? 'Request cancelled.' : 'Request declined.');
    } catch (cause) {
      if (version !== requestVersion.current) return;
      setError(cause instanceof Error ? cause.message : 'That connection could not be updated.');
    } finally {
      if (version === requestVersion.current) setBusyId(null);
    }
  };

  return (
    <section className="view-stack connections-page">
      <header className="page-header">
        <div>
          <h1>Connections</h1>
          <p>Your community, one connection at a time.</p>
        </div>
        {userId && (
          <button className="button button-outline" type="button" onClick={() => void refresh(true)} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'connections-spin' : ''} /> Refresh
          </button>
        )}
      </header>

      {!userId ? (
        <div className="connections-empty">
          <div className="connections-empty-icon"><Heart size={26} /></div>
          <h2>Your people are waiting</h2>
          <p>Sign in to send connection requests, accept invitations and keep up with the people you meet on VISITME.</p>
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Sign in to continue</button>
        </div>
      ) : (
        <>
          <div className="connections-overview" aria-label="Connection summary">
            <div><Users size={19} /><strong>{counts.accepted}</strong><span>Connected</span></div>
            <div><Clock3 size={19} /><strong>{counts.received}</strong><span>Received</span></div>
            <div><Heart size={19} /><strong>{counts.sent}</strong><span>Sent</span></div>
          </div>

          <div className="connections-toolbar">
            <div className="connections-tabs" role="tablist" aria-label="Connection categories">
              <button type="button" role="tab" aria-selected={tab === 'connections'} className={tab === 'connections' ? 'active' : ''} onClick={() => setTab('connections')}>Connected <span>{counts.accepted}</span></button>
              <button type="button" role="tab" aria-selected={tab === 'received'} className={tab === 'received' ? 'active' : ''} onClick={() => setTab('received')}>Received <span>{counts.received}</span></button>
              <button type="button" role="tab" aria-selected={tab === 'sent'} className={tab === 'sent' ? 'active' : ''} onClick={() => setTab('sent')}>Sent <span>{counts.sent}</span></button>
            </div>
            <label className="connections-search">
              <Search size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a connection" aria-label="Find a connection" />
            </label>
          </div>

          {error && <div className="connections-error" role="alert">{error}</div>}

          {loading ? (
            <div className="connections-loading" role="status"><span className="connections-loader" /> Loading your connections…</div>
          ) : filtered.length ? (
            <div className="connections-grid">
              {filtered.map((connection) => {
                const profile = otherProfile(connection, userId) ?? {
                  id: connection.requester_id === userId ? connection.recipient_id : connection.requester_id,
                  display_name: '', username: null, avatar_path: null, city: null, country_code: null,
                };
                const name = displayName(profile);
                const location = [profile.city, profile.country_code].filter(Boolean).join(', ');
                return (
                  <article className="connections-card" key={connection.id}>
                    <div className="connections-avatar">
                      {avatars[profile.avatar_path ?? ''] ? <img src={avatars[profile.avatar_path ?? ''] ?? ''} alt="" loading="lazy" /> : <UserRound size={25} />}
                    </div>
                    <div className="connections-person">
                      <h2>{name}</h2>
                      {profile.username && <span className="connections-username">@{profile.username}</span>}
                      {location && <small>{location}</small>}
                      {connection.status === 'accepted' && <span className="connections-status"><Check size={13} /> Connected</span>}
                      {connection.status === 'pending' && tab === 'received' && <span className="connections-status pending"><Clock3 size={13} /> Wants to connect</span>}
                      {connection.status === 'pending' && tab === 'sent' && <span className="connections-status pending"><Clock3 size={13} /> Awaiting response</span>}
                    </div>
                    <div className="connections-actions">
                      {tab === 'received' && <>
                        <button className="button button-primary button-small" type="button" disabled={busyId === connection.id} onClick={() => void respond(connection, 'accepted')}><Check size={14} /> Accept</button>
                        <button className="button button-outline button-small" type="button" disabled={busyId === connection.id} onClick={() => void respond(connection, 'declined')}><X size={14} /> Decline</button>
                      </>}
                      {tab === 'sent' && <button className="button button-outline button-small" type="button" disabled={busyId === connection.id} onClick={() => void respond(connection, 'cancelled')}>Cancel request</button>}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="connections-empty">
              <div className="connections-empty-icon">{tab === 'connections' ? <Users size={26} /> : <Heart size={26} />}</div>
              <h2>{search ? 'No matching people' : tab === 'connections' ? 'Your circle starts here' : tab === 'received' ? 'No new requests' : 'No sent requests'}</h2>
              <p>{search ? 'Try a different name, username or location.' : tab === 'connections' ? 'When you accept a request, that person will appear here.' : tab === 'received' ? 'Connection invitations from other members will appear here.' : 'Requests you send from People will be tracked here.'}</p>
              {!search && <button className="button button-primary" type="button" onClick={onOpenPeople}>Discover people</button>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
