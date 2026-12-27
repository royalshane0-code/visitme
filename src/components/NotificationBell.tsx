import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { requireSupabase } from '@/lib/supabase';
import {
  getMyNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type VisitMeNotification,
} from '@/lib/visitme-api';
import './NotificationBell.css';

type Props = {
  userId: string | null;
  onOpenConnections: (tab: 'connections' | 'received' | 'sent') => void;
  onOpenVisitInvitations: (tab: 'received' | 'sent') => void;
};

function notificationMessage(item: VisitMeNotification) {
  const actor = item.actor?.display_name?.trim() || 'A VISITME member';
  const payload = item.payload as unknown as Record<string, unknown>;
  if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;
  switch (item.type) {
    case 'connection_request': return actor + ' sent you a connection request.';
    case 'connection_accepted': return actor + ' accepted your connection request.';
    case 'connection_declined': return actor + ' declined your connection request.';
    case 'connection_cancelled': return actor + ' cancelled a connection request.';
    case 'visit_invitation': return actor + ' sent you a Visit invitation.';
    case 'visit_response': return actor + ' responded to your Visit invitation.';
    default: return 'You have a new VISITME notification.';
  }
}

export function NotificationBell({ userId, onOpenConnections, onOpenVisitInvitations }: Props) {
  const [notifications, setNotifications] = useState<VisitMeNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);
  const activeUserId = useRef(userId);
  activeUserId.current = userId;

  const refresh = useCallback(async (showLoading = false) => {
    if (activeUserId.current !== userId) return;
    const version = ++requestVersion.current;
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      if (showLoading) setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    setError('');
    try {
      const [rows, count] = await Promise.all([
        getMyNotifications(userId, 20),
        getUnreadNotificationCount(userId),
      ]);
      if (version !== requestVersion.current) return;
      setNotifications(rows);
      setUnreadCount(count);
    } catch (cause) {
      if (version === requestVersion.current) {
        setError(cause instanceof Error ? cause.message : 'Notifications could not be loaded.');
      }
    } finally {
      if (version === requestVersion.current && showLoading) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    requestVersion.current += 1;
    setNotifications([]);
    setUnreadCount(0);
    setOpen(false);
    setBusyId(null);
    setError('');
    if (!userId) {
      setLoading(false);
      return;
    }
    void refresh(true);
    const client = requireSupabase();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (activeUserId.current !== userId) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void refresh();
      }, 250);
    };
    const channel = client.channel('visitme-notifications-' + userId)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: 'user_id=eq.' + userId,
      }, scheduleRefresh)
      .subscribe();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') scheduleRefresh();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      requestVersion.current += 1;
      if (activeUserId.current === userId) activeUserId.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (timer) clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [userId, refresh]);

  const markRead = async (item: VisitMeNotification): Promise<boolean> => {
    if (!userId) return false;
    if (item.read_at) return true;
    if (busyId) return false;
    setBusyId(item.id);
    setError('');
    try {
      await markNotificationRead(item.id, userId);
      if (activeUserId.current !== userId) return false;
      setNotifications((current) => current.map((row) => row.id === item.id
        ? { ...row, read_at: new Date().toISOString() }
        : row));
      setUnreadCount((current) => Math.max(0, current - 1));
      return true;
    } catch (cause) {
      if (activeUserId.current === userId) {
        setError(cause instanceof Error ? cause.message : 'This notification could not be marked as read.');
      }
      return false;
    } finally {
      if (activeUserId.current === userId) setBusyId(null);
    }
  };

  const markAllRead = async () => {
    if (!userId || unreadCount === 0 || busyId) return;
    setBusyId('all');
    setError('');
    try {
      await markAllNotificationsRead(userId);
      if (activeUserId.current !== userId) return;
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((row) => row.read_at ? row : { ...row, read_at: readAt }));
      setUnreadCount(0);
    } catch (cause) {
      if (activeUserId.current === userId) {
        setError(cause instanceof Error ? cause.message : 'Notifications could not be marked as read.');
      }
    } finally {
      if (activeUserId.current === userId) setBusyId(null);
    }
  };

  if (!userId) return null;

  return (
    <div className="notification-wrap">
      <button
        className={'notification-button' + (unreadCount > 0 ? ' is-vibrating' : '')}
        type="button"
        aria-label={unreadCount > 0 ? 'Notifications, ' + unreadCount + ' unread' : 'Notifications'}
        aria-expanded={open}
        aria-controls="visitme-notification-panel"
        onClick={() => {
          setOpen((current) => !current);
          if (!open) void refresh();
        }}
      >
        <Bell size={20} strokeWidth={2} />
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>

      {open && (
        <section className="notification-panel" id="visitme-notification-panel" aria-label="Notifications">
          <header className="notification-panel-header">
            <div><strong>Notifications</strong><span>{unreadCount} unread</span></div>
            <div className="notification-panel-actions">
              {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} disabled={busyId !== null}><CheckCheck size={15} /> Mark all read</button>}
              <button type="button" className="notification-close" onClick={() => setOpen(false)} aria-label="Close notifications"><X size={17} /></button>
            </div>
          </header>
          {error && <p className="notification-error" role="alert">{error}</p>}
          {loading ? (
            <p className="notification-empty">Loading notifications…</p>
          ) : notifications.length ? (
            <div className="notification-list">
              {notifications.map((item) => (
                <button
                  type="button"
                  className={'notification-item' + (item.read_at ? '' : ' unread')}
                  key={item.id}
                  disabled={busyId !== null}
                  onClick={() => {
                    void (async () => {
                      const marked = await markRead(item);
                      if (marked && activeUserId.current === userId && item.type.startsWith('connection_')) {
                        setOpen(false);
                        onOpenConnections(item.type === 'connection_request' ? 'received' : 'connections');
                      } else if (marked && activeUserId.current === userId && (item.type === 'visit_invitation' || item.type === 'visit_response')) {
                        setOpen(false);
                        onOpenVisitInvitations(item.type === 'visit_invitation' ? 'received' : 'sent');
                      }
                    })();
                  }}
                >
                  <span className="notification-item-dot" aria-hidden="true" />
                  <span className="notification-item-copy">
                    <strong>{notificationMessage(item)}</strong>
                    <small>{new Date(item.created_at).toLocaleString()}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="notification-empty">You’re all caught up. New notifications will appear here.</p>
          )}
        </section>
      )}
    </div>
  );
}
