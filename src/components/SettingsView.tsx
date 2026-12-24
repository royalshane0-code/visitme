import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { ArrowRight, Bell, Eye, KeyRound, Monitor, ShieldCheck, UserRound } from 'lucide-react';
import { AccountSafetySettings } from '@/components/AccountSafetySettings';
import { getMyProfile, updateMyProfile } from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import './SettingsView.css';

type Preferences = {
  notifications: {
    connectionRequests: boolean;
    connectionUpdates: boolean;
  };
  appearance: {
    reduceMotion: boolean;
  };
};

const defaultPreferences: Preferences = {
  notifications: { connectionRequests: true, connectionUpdates: true },
  appearance: { reduceMotion: false },
};

function readPreferences(user: User): Preferences {
  const saved = (user.user_metadata?.visitme_preferences ?? {}) as Partial<Preferences>;
  return {
    notifications: {
      connectionRequests: saved.notifications?.connectionRequests ?? true,
      connectionUpdates: saved.notifications?.connectionUpdates ?? true,
    },
    appearance: {
      reduceMotion: saved.appearance?.reduceMotion ?? false,
    },
  };
}

type Props = {
  user: User | null;
  onOpenProfile: () => void;
  onOpenConnections: () => void;
  onRequireAuth: () => void;
  onShowToast: (message: string) => void;
};

export function SettingsView({ user, onOpenProfile, onOpenConnections, onRequireAuth, onShowToast }: Props) {
  const userId = user?.id ?? null;
  const activeUserId = useRef(userId);
  activeUserId.current = userId;
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof getMyProfile>>>(null);
  const [visibility, setVisibility] = useState('private');
  const [discoverable, setDiscoverable] = useState(false);
  const [loading, setLoading] = useState(Boolean(userId));
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(() => user ? readPreferences(user) : defaultPreferences);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setVisibility('private');
      setDiscoverable(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await getMyProfile(userId);
      if (activeUserId.current !== userId) return;
      setProfile(result);
      setVisibility(result?.profile_visibility ?? 'private');
      setDiscoverable(Boolean(result?.is_discoverable));
    } catch (cause) {
      if (activeUserId.current !== userId) return;
      setProfile(null);
      setVisibility('private');
      setDiscoverable(false);
      setError(cause instanceof Error ? cause.message : 'Your account settings could not be loaded.');
    } finally {
      if (activeUserId.current === userId) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadProfile();
    return () => {
      if (activeUserId.current === userId) activeUserId.current = null;
    };
  }, [loadProfile, userId]);
  useEffect(() => {
    const next = user ? readPreferences(user) : defaultPreferences;
    setPreferences(next);
    document.documentElement.classList.toggle('visitme-reduce-motion', next.appearance.reduceMotion);
  }, [user]);

  const savePrivacy = async () => {
    if (!userId || !profile || loading || savingPrivacy) return;
    setSavingPrivacy(true);
    setError('');
    try {
      const updated = await updateMyProfile(userId, {
        profile_visibility: visibility,
        is_discoverable: discoverable,
      });
      if (activeUserId.current !== userId) return;
      setProfile(updated);
      onShowToast('Privacy settings saved.');
    } catch (cause) {
      if (activeUserId.current === userId) {
        setError(cause instanceof Error ? cause.message : 'Privacy settings could not be saved.');
      }
    } finally {
      if (activeUserId.current === userId) setSavingPrivacy(false);
    }
  };

  const savePreferences = async (next: Preferences) => {
    if (!user || savingPreferences) return;
    setSavingPreferences(true);
    setError('');
    try {
      const { error: saveError } = await requireSupabase().auth.updateUser({
        data: {
          ...user.user_metadata,
          visitme_preferences: next,
        },
      });
      if (saveError) throw saveError;
      if (activeUserId.current !== user.id) return;
      setPreferences(next);
      document.documentElement.classList.toggle('visitme-reduce-motion', next.appearance.reduceMotion);
      onShowToast('Preferences saved.');
    } catch (cause) {
      if (activeUserId.current === user.id) {
        setError(cause instanceof Error ? cause.message : 'Your preferences could not be saved.');
      }
    } finally {
      if (activeUserId.current === user.id) setSavingPreferences(false);
    }
  };

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password || password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    if (savingPassword) return;
    setSavingPassword(true);
    setError('');
    try {
      const { error: passwordError } = await requireSupabase().auth.updateUser({ password });
      if (passwordError) throw passwordError;
      if (activeUserId.current !== userId) return;
      setPassword('');
      setConfirmPassword('');
      onShowToast('Your password has been updated.');
    } catch (cause) {
      if (activeUserId.current === userId) {
        setError(cause instanceof Error ? cause.message : 'Your password could not be updated.');
      }
    } finally {
      if (activeUserId.current === userId) setSavingPassword(false);
    }
  };

  if (!user) {
    return (
      <section className="view-stack settings-page">
        <header className="page-header"><div><h1>Settings</h1><p>Manage your VISITME account and preferences.</p></div></header>
        <div className="settings-signin">
          <ShieldCheck size={28} />
          <h2>Sign in to manage your settings</h2>
          <p>Your account preferences and privacy controls are available after signing in.</p>
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Sign in</button>
        </div>
      </section>
    );
  }

  return (
    <section className="view-stack settings-page">
      <header className="page-header">
        <div><h1>Settings</h1><p>Manage your account, privacy and VISITME experience.</p></div>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <a href="#settings-account"><UserRound size={16} /> Account</a>
          <a href="#settings-privacy"><ShieldCheck size={16} /> Privacy</a>
          <a href="#settings-notifications"><Bell size={16} /> Notifications</a>
          <a href="#settings-security"><KeyRound size={16} /> Security</a>
          <a href="#settings-appearance"><Monitor size={16} /> Appearance</a>
          <a href="#settings-help"><Eye size={16} /> Help & Support</a>
          <a href="#settings-account-deletion">Account deletion</a>
        </nav>

        <div className="settings-content">
          {error && <p className="settings-error" role="alert">{error}</p>}

          <section className="settings-card" id="settings-account">
            <div className="settings-card-heading"><UserRound size={19} /><div><h2>Account</h2><p>Your VISITME account information.</p></div></div>
            {loading ? <p className="settings-muted">Loading account information…</p> : (
              <div className="settings-account-details">
                <div><span>Email address</span><strong>{user.email || 'Not available'}</strong></div>
                <div><span>Display name</span><strong>{profile?.display_name || 'VISITME member'}</strong></div>
                <div><span>Username</span><strong>{profile?.username ? '@' + profile.username : 'Not set'}</strong></div>
                <div><span>Member since</span><strong>{profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : '—'}</strong></div>
              </div>
            )}
            <button className="button button-outline button-small" type="button" onClick={onOpenProfile}>Edit profile <ArrowRight size={14} /></button>
          </section>

          <section className="settings-card" id="settings-privacy">
            <div className="settings-card-heading"><ShieldCheck size={19} /><div><h2>Privacy</h2><p>Choose how your profile appears to other VISITME members.</p></div></div>
            <div className="settings-form-grid">
              <label>Profile visibility
                <select value={visibility} onChange={(event) => setVisibility(event.target.value)} disabled={loading || savingPrivacy || !profile}>
                  <option value="private">Private</option>
                  <option value="connections">Connections only</option>
                  <option value="public">Public</option>
                </select>
              </label>
              <label className="settings-switch-row"><span><strong>Appear in People discovery</strong><small>Allow other members to find your profile.</small></span><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} disabled={loading || savingPrivacy || !profile} /></label>
            </div>
            <button className="button button-primary button-small" type="button" onClick={() => void savePrivacy()} disabled={loading || savingPrivacy || !profile}>{savingPrivacy ? 'Saving…' : 'Save privacy settings'}</button>
            <div className="settings-safety-wrap">
              <h3>Member safety and account controls</h3>
              <p>Manage members you block, mute or restrict. Your account deletion controls are included below.</p>
              <AccountSafetySettings userId={user.id} />
            </div>
          </section>

          <section className="settings-card" id="settings-notifications">
            <div className="settings-card-heading"><Bell size={19} /><div><h2>Notifications</h2><p>Choose which connection activity creates in-app notifications.</p></div></div>
            <label className="settings-switch-row"><span><strong>Connection requests</strong><small>When someone sends you a connection request.</small></span><input type="checkbox" checked={preferences.notifications.connectionRequests} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, notifications: { ...preferences.notifications, connectionRequests: event.target.checked } })} /></label>
            <label className="settings-switch-row"><span><strong>Connection updates</strong><small>When a request is accepted, declined or cancelled.</small></span><input type="checkbox" checked={preferences.notifications.connectionUpdates} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, notifications: { ...preferences.notifications, connectionUpdates: event.target.checked } })} /></label>
          </section>

          <section className="settings-card" id="settings-security">
            <div className="settings-card-heading"><KeyRound size={19} /><div><h2>Security</h2><p>Change the password used to sign in to VISITME.</p></div></div>
            <form className="settings-password-form" onSubmit={(event) => void updatePassword(event)}>
              <label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} placeholder="At least 8 characters" /></label>
              <label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} placeholder="Enter the new password again" /></label>
              <button className="button button-primary button-small" type="submit" disabled={savingPassword || !password || !confirmPassword}>{savingPassword ? 'Updating…' : 'Update password'}</button>
            </form>
          </section>

          <section className="settings-card" id="settings-appearance">
            <div className="settings-card-heading"><Monitor size={19} /><div><h2>Appearance</h2><p>Adjust motion while keeping the established VISITME look.</p></div></div>
            <label className="settings-switch-row"><span><strong>Reduce animation and motion</strong><small>Keep the same colours and layout, but reduce movement effects.</small></span><input type="checkbox" checked={preferences.appearance.reduceMotion} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, appearance: { reduceMotion: event.target.checked } })} /></label>
            <p className="settings-muted">VISITME’s current colour theme and layout remain unchanged.</p>
          </section>

          <section className="settings-card" id="settings-help">
            <div className="settings-card-heading"><Eye size={19} /><div><h2>Help & Support</h2><p>Quick routes to the most common account tasks.</p></div></div>
            <div className="settings-help-actions">
              <button className="button button-outline button-small" type="button" onClick={onOpenProfile}>Profile and profile information</button>
              <button className="button button-outline button-small" type="button" onClick={onOpenConnections}>Connection requests and connections</button>
            </div>
            <p className="settings-muted">If you cannot access your account, use the password-recovery option on the sign-in screen.</p>
          </section>

          <section className="settings-card settings-deletion-card" id="settings-account-deletion">
            <div className="settings-card-heading"><ShieldCheck size={19} /><div><h2>Account deletion</h2><p>Understand what happens before permanently deleting your account.</p></div></div>
            <p>Deleting your account removes your personal profile and sign-in information. Your published posts, comments and shared conversation history remain under an anonymous identity, such as “Former VISITME Member”.</p>
            <a href="#account-safety-delete-title">Go to the permanent account deletion controls</a>
          </section>
        </div>
      </div>
    </section>
  );
}
