
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';

type AuthPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  variant?: 'dialog' | 'page';
  initialMode?: 'signin' | 'signup';
  onContinueAsGuest?: () => void;
};

type AuthMode = 'signin' | 'signup' | 'recovery';

export function AuthPanel({ isOpen, onClose, variant = 'dialog', initialMode, onContinueAsGuest }: AuthPanelProps) {
  const { passwordRecovery, clearPasswordRecovery } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode ?? (variant === 'page' ? 'signin' : 'signup'));
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmationPending, setConfirmationPending] = useState(false);

  useEffect(() => {
    if (passwordRecovery) {
      setMode('recovery');
      setPassword('');
      setShowPassword(false);
      setMessage('Choose a new password for your VISITME account.');
      setErrorMessage('');
    }
  }, [passwordRecovery]);

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setMessage('');
    setErrorMessage('');

    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Account services are not configured on this installation yet.'
      );
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Your password must contain at least 8 characters.');
      return;
    }

    const cleanEmail = email.trim();

    if (mode !== 'recovery' && !cleanEmail) {
      setErrorMessage('Enter your email address.');
      return;
    }

    let cleanName = '';

    if (mode === 'signup') {
      cleanName = fullName.trim();

      if (cleanName.length < 2 || cleanName.length > 100) {
        setErrorMessage('Enter your full name (2–100 characters).');
        return;
      }
    }

    setBusy(true);

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: cleanName,
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          setMessage('Your account is ready. You are now signed in.');
          onClose();
        } else {
          setConfirmationPending(true);
          setEmail(cleanEmail);
          setPassword('');
          setMode('signin');
          setMessage('Registration received. Check your inbox for a confirmation link before signing in.');
        }
      } else if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) throw error;

        setMessage('You are signed in.');
        onClose();
      } else {
        const { error } = await supabase.auth.updateUser({ password });

        if (error) throw error;

        clearPasswordRecovery();
        setMode('signin');
        setPassword('');
        setShowPassword(false);
        setMessage(
          'Your password has been updated. You can now sign in with your new password.'
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'We could not complete that account request.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setMessage('');
    setErrorMessage('');

    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Account services are not configured on this installation yet.'
      );
      return;
    }

    if (!email.trim()) {
      setErrorMessage('Enter your email address first.');
      return;
    }

    setBusy(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: window.location.origin }
      );

      if (error) throw error;

      setMessage(
        'If an account exists for this email, a password reset link has been sent. Please check your inbox.'
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'We could not send the password reset email. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    setMessage('');
    setErrorMessage('');
    if (!supabase || !isSupabaseConfigured || !email.trim()) {
      setErrorMessage('Enter the email address you used to register.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (error) throw error;
      setMessage('A new confirmation email has been requested. Check your inbox and spam folder.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'We could not resend the confirmation email. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'signup'
      ? 'Create your account'
      : mode === 'recovery'
        ? 'Choose a new password'
        : 'Welcome back';

  return (
    <div
      className={variant === 'page' ? 'auth-dialog-backdrop auth-page-backdrop' : 'auth-dialog-backdrop'}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      {variant === 'page' && (
        <button className="auth-page-back" type="button" onClick={onClose} disabled={busy}>
          <span className="auth-page-back-icon" aria-hidden="true"><ArrowLeft size={17} /></span>
          <span>Back to welcome</span>
        </button>
      )}
      {variant === 'page' && (
        <div className="auth-page-orbs" aria-hidden="true">
          <span className="auth-orb auth-orb-gold auth-orb-one" />
          <span className="auth-orb auth-orb-blue auth-orb-two" />
          <span className="auth-orb auth-orb-gold auth-orb-three" />
          <span className="auth-orb auth-orb-blue auth-orb-four" />
          <span className="auth-orb auth-orb-gold auth-orb-five" />
        </div>
      )}
      <section
        className={variant === 'page' ? 'auth-dialog auth-page-dialog' : 'auth-dialog'}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
      >
        <button
          className="icon-button auth-dialog-close"
          type="button"
          onClick={onClose}
          aria-label="Close account dialog"
          disabled={busy}
        >
          <X size={20} />
        </button>

        {variant !== 'page' && <span className="auth-dialog-icon"><LockKeyhole size={22} /></span>}

        <div className="eyebrow auth-page-eyebrow">
          <span className="eyebrow-line" /> Your VISITME account
        </div>

        <h2 id="auth-dialog-title">{variant === 'page' && mode === 'signin' ? 'LOGIN' : title}</h2>

        {variant !== 'page' && <p className="auth-dialog-copy">{mode === 'recovery' ? 'Create a new password to secure your account.' : 'Secure account access, with your session managed by Supabase.'}</p>}

        {!isSupabaseConfigured && (
          <div className="auth-feedback auth-feedback-error">
            The local Supabase connection is not configured. Add the two
            VITE_SUPABASE values to .env.local and restart the development
            server.
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <>
              <label htmlFor="visitme-auth-full-name">Full name</label>
              <div className="auth-input-wrap">
                <UserRound size={17} />
                <input
                  id="visitme-auth-full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Enter your full name"
                  minLength={2}
                  maxLength={100}
                  required
                  disabled={busy}
                />
              </div>
            </>
          )}

          {mode !== 'recovery' && (
            <>
              <label htmlFor="visitme-auth-email">Email address</label>
              <div className="auth-input-wrap">
                <Mail size={17} />
                <input
                  id="visitme-auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  disabled={busy}
                />
              </div>
            </>
          )}

          <label htmlFor="visitme-auth-password">
            {mode === 'recovery' ? 'New password' : 'Password'}
          </label>

          <div className="auth-input-wrap">
            <LockKeyhole size={17} />
            <input
              id="visitme-auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={
                mode === 'signin' ? 'current-password' : 'new-password'
              }
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              placeholder="At least 8 characters"
              disabled={busy}
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              disabled={busy}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {mode === 'signin' && variant !== 'page' && (
            <button className="auth-forgot-password" type="button" onClick={handleForgotPassword} disabled={busy}>
              Forgot password?
            </button>
          )}

          {errorMessage && (
            <p className="auth-feedback auth-feedback-error" role="alert">
              {errorMessage}
            </p>
          )}

          {message && (
            <p className="auth-feedback" role="status">
              {message}
            </p>
          )}

          <button
            className="button button-primary full-width"
            type="submit"
            disabled={busy || !isSupabaseConfigured}
          >
            {busy
              ? 'Please wait…'
              : mode === 'signup'
                ? 'Create account'
                : mode === 'recovery'
                  ? 'Update password'
                  : 'Sign in'}
            <ArrowRight size={16} />
          </button>
        </form>

        {confirmationPending && mode === 'signin' && (
          <button className="auth-forgot-password" type="button" onClick={handleResendConfirmation} disabled={busy}>Resend confirmation email</button>
        )}

        {mode === 'recovery' && (
          <div className={variant === 'page' ? 'auth-mode-switch auth-page-links' : 'auth-mode-switch'}>
            <button type="button" disabled={busy} onClick={() => { clearPasswordRecovery(); setMode('signin'); setPassword(''); setMessage(''); setErrorMessage(''); }}>Back to Sign in</button>
          </div>
        )}

        {mode !== 'recovery' && (
          <div className={variant === 'page' ? 'auth-mode-switch auth-page-links' : 'auth-mode-switch'}>
            {variant === 'page' && mode === 'signin' && (
              <>
                <button className="auth-forgot-password" type="button" onClick={handleForgotPassword} disabled={busy}>Forgot password?</button>
                <button
                  className="auth-signup-cta"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode('signup');
                    setMessage('');
                    setErrorMessage('');
                    setPassword('');
                    setShowPassword(false);
                  }}
                >
                  Sign up
                </button>
              </>
            )}
            {mode === 'signup' && <span>Already registered?</span>}
            {(variant !== 'page' || mode === 'signup') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup');
                  setMessage('');
                  setErrorMessage('');
                  setPassword('');
                  setShowPassword(false);
                }}
              >
                Sign in
              </button>
            )}
          </div>
        )}

        {variant !== 'page' && <p className="auth-safety-note">Member discovery and contact features remain restricted until their safety and privacy checks are completed.</p>}
        {variant === 'page' && onContinueAsGuest && <button className="auth-page-guest" type="button" onClick={onContinueAsGuest}>Continue as a guest</button>}
      </section>
    </div>
  );
}
