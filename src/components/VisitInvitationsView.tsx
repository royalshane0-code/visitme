import { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, Mail, RefreshCw, X } from 'lucide-react';
import { requireSupabase } from '@/lib/supabase';
import './VisitInvitationsView.css';

type Invitation = {
  id: string;
  sender_id: string;
  recipient_id: string;
  direction: string;
  custom_direction: string;
  interests: string[];
  custom_interest: string;
  reciprocal_answer: string | null;
  sender_note: string;
  status: string;
  response_note: string;
  responded_at: string | null;
  created_at: string;
  sender_name: string;
  recipient_name: string;
  sender_username: string | null;
  recipient_username: string | null;
};

type InvitationTab = 'received' | 'sent';

type Props = {
  userId: string | null;
  onShowToast: (message: string) => void;
  initialTab?: InvitationTab;
  embedded?: boolean;
  onRequireAuth?: () => void;
  onOpenMember?: (memberId: string) => void;
};

export function VisitInvitationsView({
  userId,
  onShowToast,
  initialTab = 'received',
  embedded = false,
  onRequireAuth,
  onOpenMember,
}: Props) {
  const [rows, setRows] = useState<Invitation[]>([]);
  const [tab, setTab] = useState<InvitationTab>(initialTab);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { data, error: queryError } = await requireSupabase().rpc('get_my_visit_invitations');
      if (queryError) throw queryError;
      setRows((data ?? []) as Invitation[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Visit invitations could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const respond = async (id: string, response: 'accepted' | 'maybe' | 'declined') => {
    if (!userId || busyId) return;
    setBusyId(id);
    setError('');
    try {
      const { error: responseError } = await requireSupabase().rpc('respond_to_visit_invitation', {
        _invitation_id: id,
        _response: response,
        _response_note: (replies[id] ?? '').trim(),
      });
      if (responseError) throw responseError;

      onShowToast(
        response === 'accepted'
          ? 'Visit invitation accepted.'
          : response === 'maybe'
            ? 'Your response was sent.'
            : 'Invitation declined.',
      );
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your response could not be sent.');
    } finally {
      setBusyId(null);
    }
  };

  const activeTab = embedded ? initialTab : tab;
  const visible = rows.filter((row) => activeTab === 'received'
    ? row.recipient_id === userId
    : row.sender_id === userId);
  const receivedCount = rows.filter((row) => row.recipient_id === userId && row.status === 'pending').length;
  const sentCount = rows.filter((row) => row.sender_id === userId).length;

  const direction = (row: Invitation) => row.direction === 'visit_you'
    ? 'Visit you'
    : row.direction === 'welcome_you'
      ? 'Welcome you'
      : row.direction === 'meet_somewhere'
        ? 'Meet somewhere'
        : row.custom_direction || 'A visit together';

  const status = (value: string) => value === 'accepted'
    ? "Yes, let's plan it"
    : value === 'maybe'
      ? "Maybe, let's talk"
      : value === 'declined'
        ? 'Not now'
        : 'Awaiting response';

  const title = embedded
    ? activeTab === 'received' ? 'Received invitations' : 'Sent invitations'
    : 'Visit Invitations';

  return (
    <section className={'view-stack visit-invitations-page' + (embedded ? ' is-embedded' : '')}>
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p>VISIT ME. I VISIT YOU.</p>
        </div>
        <button className="button button-outline" type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'visit-invitations-spin' : ''} /> Refresh
        </button>
      </header>

      {!userId ? (
        <div className="visit-invitations-empty">
          <Mail size={23} />
          <strong>Sign in to view your invitations.</strong>
          <span>Your private visit invitations will be waiting here.</span>
          {onRequireAuth && <button className="button button-primary button-small" type="button" onClick={onRequireAuth}>Sign in to continue</button>}
        </div>
      ) : (
        <>
          {!embedded && (
            <div className="visit-invitations-tabs" role="tablist" aria-label="Visit invitations">
              <button type="button" role="tab" aria-selected={tab === 'received'} className={tab === 'received' ? 'active' : ''} onClick={() => setTab('received')}>
                Received <span>{receivedCount}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'sent'} className={tab === 'sent' ? 'active' : ''} onClick={() => setTab('sent')}>
                Sent <span>{sentCount}</span>
              </button>
            </div>
          )}

          {error && <p className="visit-invitations-error" role="alert">{error}</p>}

          {loading ? (
            <div className="visit-invitations-empty" role="status">Loading your invitations…</div>
          ) : visible.length ? (
            <div className="visit-invitations-list">
              {visible.map((row) => {
                const incoming = row.recipient_id === userId;
                const interests = row.interests ?? [];
                return (
                  <article className="visit-invitation-row" key={row.id}>
                    <div className="visit-invitation-heading">
                      <span><Mail size={16} />{incoming ? 'From' : 'To'} {onOpenMember ? <button className="visit-invitation-member-link" type="button" onClick={() => onOpenMember(incoming ? row.sender_id : row.recipient_id)}>{incoming ? row.sender_name : row.recipient_name}</button> : (incoming ? row.sender_name : row.recipient_name)}</span>
                      <small>{new Date(row.created_at).toLocaleDateString()}</small>
                    </div>
                    <h2>{direction(row)}</h2>
                    {!!interests.length && (
                      <p className="visit-invitation-interests">
                        {interests.join(' · ')}{row.custom_interest ? ' · ' + row.custom_interest : ''}
                      </p>
                    )}
                    {row.sender_note && <blockquote>{row.sender_note}</blockquote>}

                    {incoming && row.status === 'pending' ? (
                      <>
                        <p className="visit-invitation-question">Would you visit me too?</p>
                        <p className="visit-invitation-safety">Never share addresses. Involve a trusted adult or guardian when arranging visits.</p>
                        <label className="visit-invitation-reply-label" htmlFor={'visit-reply-' + row.id}>Your reply</label>
                        <textarea
                          id={'visit-reply-' + row.id}
                          maxLength={500}
                          value={replies[row.id] ?? ''}
                          onChange={(event) => setReplies((current) => ({ ...current, [row.id]: event.target.value }))}
                          placeholder="Write a few words…"
                        />
                        <div className="visit-invitation-actions">
                          <button type="button" className="button button-primary" disabled={busyId !== null} onClick={() => void respond(row.id, 'accepted')}>
                            <Check size={15} /> Yes, let's plan it
                          </button>
                          <button type="button" className="button button-outline" disabled={busyId !== null} onClick={() => void respond(row.id, 'maybe')}>
                            <Clock3 size={15} /> Maybe, let's talk
                          </button>
                          <button type="button" className="button button-quiet" disabled={busyId !== null} onClick={() => void respond(row.id, 'declined')}>
                            <X size={15} /> Not now
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={'visit-invitation-status ' + row.status}>{status(row.status)}</div>
                    )}

                    {row.response_note && <blockquote className="visit-invitation-response">{row.response_note}</blockquote>}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="visit-invitations-empty">
              <Mail size={23} />
              <strong>No {activeTab} invitations yet.</strong>
              <span>{activeTab === 'received' ? 'New invitations from other members will appear here.' : 'Invitations you send will be collected here.'}</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
