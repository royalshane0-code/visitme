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
    dimMode: boolean;
    contrast: 'standard' | 'high';
  };
  accessibility: {
    easyMode: boolean;
    textScale: 'standard' | 'large' | 'largest';
  };
};

const defaultPreferences: Preferences = {
  notifications: { connectionRequests: true, connectionUpdates: true },
  appearance: { reduceMotion: false, dimMode: false, contrast: 'standard' },
  accessibility: { easyMode: false, textScale: 'standard' },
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
      dimMode: saved.appearance?.dimMode ?? false,
      contrast: saved.appearance?.contrast === 'high' ? 'high' : 'standard',
    },
    accessibility: {
      easyMode: saved.accessibility?.easyMode ?? false,
      textScale: saved.accessibility?.textScale === 'large' || saved.accessibility?.textScale === 'largest'
        ? saved.accessibility.textScale
        : 'standard',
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
    document.documentElement.classList.toggle('visitme-dim-mode', next.appearance.dimMode);
    document.documentElement.dataset.visitmeContrast = next.appearance.contrast;
  }, [user]);

  useEffect(() => {
    const handleAccessibilityPreferencesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        userId: string;
        accessibility: Preferences['accessibility'];
      }>).detail;
      if (detail?.userId === userId) {
        setPreferences((current) => ({ ...current, accessibility: detail.accessibility }));
      }
    };
    window.addEventListener('visitme:accessibility-preferences-changed', handleAccessibilityPreferencesChanged);
    const handleAppearancePreferencesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; appearance: Preferences['appearance'] }>).detail;
      if (detail?.userId === userId) setPreferences((current) => ({ ...current, appearance: detail.appearance }));
    };
    window.addEventListener('visitme:appearance-preferences-changed', handleAppearancePreferencesChanged);
    return () => {
      window.removeEventListener('visitme:accessibility-preferences-changed', handleAccessibilityPreferencesChanged);
      window.removeEventListener('visitme:appearance-preferences-changed', handleAppearancePreferencesChanged);
    };
  }, [userId]);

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
    const previous = preferences;
    const root = document.documentElement;
    const applyPreferences = (value: Preferences) => {
      root.classList.toggle('visitme-reduce-motion', value.appearance.reduceMotion);
      root.classList.toggle('visitme-dim-mode', value.appearance.dimMode);
      root.dataset.visitmeContrast = value.appearance.contrast;
      root.classList.toggle('visitme-easy-mode', value.accessibility.easyMode);
      root.dataset.visitmeTextScale = value.accessibility.textScale;
    };

    // Apply immediately so the control responds without waiting for the network.
    // Roll back if Supabase rejects the account-metadata update.
    setPreferences(next);
    applyPreferences(next);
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
      window.dispatchEvent(new CustomEvent('visitme:accessibility-preferences-changed', {
        detail: { userId: user.id, accessibility: next.accessibility },
      }));
      window.dispatchEvent(new CustomEvent('visitme:appearance-preferences-changed', {
        detail: { userId: user.id, appearance: next.appearance },
      }));
      onShowToast('Preferences saved.');
    } catch (cause) {
      if (activeUserId.current === user.id) {
        setPreferences(previous);
        applyPreferences(previous);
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
        <header className="page-header"><div><h1>Settings</h1></div></header>
        <div className="settings-signin">
          <ShieldCheck size={28} />
          <h2>Sign in to manage your settings</h2>
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Sign in</button>
        </div>
      </section>
    );
  }

  return (
    <section className="view-stack settings-page">
      <header className="page-header">
        <div><h1>Settings</h1></div>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <a href="#settings-account"><UserRound size={16} /> Account</a>
          <a href="#settings-privacy"><ShieldCheck size={16} /> Privacy</a>
          <a href="#settings-notifications"><Bell size={16} /> Notifications</a>
          <a href="#settings-security"><KeyRound size={16} /> Security</a>
          <a href="#settings-appearance"><Monitor size={16} /> Appearance</a>
          <a href="#settings-accessibility"><Eye size={16} /> Accessibility</a>
          <a href="#settings-help"><Eye size={16} /> Help & Support</a>
          <a href="#settings-account-deletion">Account deletion</a>
        </nav>

        <div className="settings-content">
          {error && <p className="settings-error" role="alert">{error}</p>}

          <section className="settings-card" id="settings-account">
            <div className="settings-card-heading"><UserRound size={19} /><div><h2>Account</h2></div></div>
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
            <div className="settings-card-heading"><ShieldCheck size={19} /><div><h2>Privacy</h2></div></div>
            <div className="settings-form-grid">
              <label>Profile visibility
                <select value={visibility} onChange={(event) => setVisibility(event.target.value)} disabled={loading || savingPrivacy || !profile}>
                  <option value="private">Private</option>
                  <option value="connections">Connections only</option>
                  <option value="public">Public</option>
                </select>
              </label>
              <label className="settings-switch-row"><span><strong>Appear in People discovery</strong></span><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} disabled={loading || savingPrivacy || !profile} /></label>
            </div>
            <button className="button button-primary button-small" type="button" onClick={() => void savePrivacy()} disabled={loading || savingPrivacy || !profile}>{savingPrivacy ? 'Saving…' : 'Save privacy settings'}</button>
            <div className="settings-safety-wrap">
              <AccountSafetySettings userId={user.id} />
            </div>
          </section>

          <section className="settings-card" id="settings-notifications">
            <div className="settings-card-heading"><Bell size={19} /><div><h2>Notifications</h2></div></div>
            <label className="settings-switch-row"><span><strong>Connection requests</strong></span><input type="checkbox" checked={preferences.notifications.connectionRequests} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, notifications: { ...preferences.notifications, connectionRequests: event.target.checked } })} /></label>
            <label className="settings-switch-row"><span><strong>Connection updates</strong></span><input type="checkbox" checked={preferences.notifications.connectionUpdates} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, notifications: { ...preferences.notifications, connectionUpdates: event.target.checked } })} /></label>
          </section>

          <section className="settings-card" id="settings-security">
            <div className="settings-card-heading"><KeyRound size={19} /><div><h2>Security</h2></div></div>
            <form className="settings-password-form" onSubmit={(event) => void updatePassword(event)}>
              <label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} placeholder="At least 8 characters" /></label>
              <label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} placeholder="Enter the new password again" /></label>
              <button className="button button-primary button-small" type="submit" disabled={savingPassword || !password || !confirmPassword}>{savingPassword ? 'Updating…' : 'Update password'}</button>
            </form>
          </section>

          <section className="settings-card" id="settings-appearance">
            <div className="settings-card-heading"><Monitor size={19} /><div><h2>Appearance</h2></div></div>
            <label className="settings-switch-row">
              <span><strong>Dim Mode</strong><small>Use a softer, darker interface for low-light comfort.</small></span>
              <input type="checkbox" checked={preferences.appearance.dimMode} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, appearance: { ...preferences.appearance, dimMode: event.target.checked } })} />
            </label>
            <label className="settings-accessibility-scale">
              <span><strong>Contrast</strong><small>Increase separation between text, controls and backgrounds.</small></span>
              <select aria-label="Interface contrast" value={preferences.appearance.contrast} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, appearance: { ...preferences.appearance, contrast: event.target.value as Preferences['appearance']['contrast'] } })}>
                <option value="standard">Standard</option>
                <option value="high">High contrast</option>
              </select>
            </label>
            <label className="settings-switch-row"><span><strong>Reduce animation and motion</strong></span><input type="checkbox" checked={preferences.appearance.reduceMotion} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, appearance: { ...preferences.appearance, reduceMotion: event.target.checked } })} /></label>
          </section>

          <section className="settings-card settings-accessibility-card" id="settings-accessibility">
            <div className="settings-card-heading"><Eye size={19} /><div><h2>Accessibility & Easy Mode</h2></div></div>
            <label className="settings-switch-row">
              <span><strong>Easy Mode</strong><small>Use clearer, larger controls, more breathing room and simpler navigation.</small></span>
              <input type="checkbox" checked={preferences.accessibility.easyMode} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, accessibility: { ...preferences.accessibility, easyMode: event.target.checked } })} />
            </label>
            <label className="settings-accessibility-scale">
              <span><strong>Text size</strong><small>Choose a comfortable reading size throughout the app.</small></span>
              <select value={preferences.accessibility.textScale} disabled={savingPreferences} onChange={(event) => void savePreferences({ ...preferences, accessibility: { ...preferences.accessibility, textScale: event.target.value as Preferences['accessibility']['textScale'] } })}>
                <option value="standard">Standard</option>
                <option value="large">Large</option>
                <option value="largest">Extra large</option>
              </select>
            </label>
          </section>

          <section className="settings-card" id="settings-help">
            <div className="settings-card-heading"><Eye size={19} /><div><h2>Help & Support</h2></div></div>
            <div className="settings-help-actions">
              <button className="button button-outline button-small" type="button" onClick={onOpenProfile}>Profile and profile information</button>
              <button className="button button-outline button-small" type="button" onClick={onOpenConnections}>Connection requests and connections</button>
            </div>
            <p className="settings-muted">If you cannot access your account, use the password-recovery option on the sign-in screen.</p>
          </section>

          <section className="settings-card settings-deletion-card" id="settings-account-deletion">
            <div className="settings-card-heading"><ShieldCheck size={19} /><div><h2>Account deletion</h2></div></div>
            <p>Your profile and sign-in are removed. Posts, comments and conversations remain as “Former VISITME Member”.</p>
            <a href="#account-safety-delete-title">Go to the permanent account deletion controls</a>
          </section>
        </div>
      </div>
    </section>
  );
}
