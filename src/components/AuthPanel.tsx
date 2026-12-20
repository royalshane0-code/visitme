
import { useEffect, useState, type FormEvent } from 'react';
import {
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
};

type AuthMode = 'signin' | 'signup' | 'recovery';

export function AuthPanel({ isOpen, onClose }: AuthPanelProps) {
  const { passwordRecovery, clearPasswordRecovery } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!passwordRecovery) return;

    setMode('recovery');
    setPassword('');
    setShowPassword(false);
    setMessage('Choose a new password for your VISITME account.');
    setErrorMessage('');
  }, [passwordRecovery]);

  if (!isOpen) return null;

  const clearFeedback = () => {
    setMessage('');
    setErrorMessage('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (busy) return;

    clearFeedback();

    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Account services are not configured on this installation yet.'
      );
      return;
    }

    const cleanEmail = email.trim();

    if (mode !== 'recovery' && !cleanEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Your password must contain at least 8 characters.');
      return;
    }

    const cleanName = fullName.trim();

    if (
      mode === 'signup' &&
      (cleanName.length < 2 || cleanName.length > 100)
    ) {
      setErrorMessage(
        'Please enter your full name (between 2 and 100 characters).'
      );
      return;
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

        setPassword('');
        setShowPassword(false);

        if (data.session) {
          setMessage('Your account is ready. You are now signed in.');
          onClose();
        } else {
          setMessage(
            'Registration received. Check your email to confirm your account, then sign in.'
          );
          setMode('signin');
          setFullName('');
        }
      } else if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) throw error;

        setPassword('');
        setShowPassword(false);
        onClose();
      } else {
        const { error } = await supabase.auth.updateUser({
          password,
        });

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
    if (busy) return;

    clearFeedback();

    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Account services are not configured on this installation yet.'
      );
      return;
    }

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setErrorMessage('Enter your email address first.');
      return;
    }

    setBusy(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: 'https://visitme-7sy3.onrender.com',
        }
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

  const title =
    mode === 'signup'
      ? 'Create your account'
      : mode === 'recovery'
        ? 'Choose a new password'
        : 'Welcome back';

  return (
    <div
      className="auth-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        className="auth-dialog"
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

        <span className="auth-dialog-icon">
          <LockKeyhole size={22} />
        </span>

        <div className="eyebrow">
          <span className="eyebrow-line" />
          Your VISITME account
        </div>

        <h2 id="auth-dialog-title">{title}</h2>

        <p className="auth-dialog-copy">
          {mode === 'recovery'
            ? 'Create a new password to secure your account.'
            : 'Secure account access, with your session managed by Supabase.'}
        </p>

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
              <label htmlFor="visitme-auth-fullname">Full name</label>

              <div className="auth-input-wrap">
                <UserRound size={17} />

                <input
                  id="visitme-auth-fullname"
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
              disabled={busy}
              placeholder="At least 8 characters"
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

          {mode === 'signin' && (
            <button
              className="auth-forgot-password"
              type="button"
              onClick={handleForgotPassword}
              disabled={busy}
            >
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

        {mode !== 'recovery' && (
          <p className="auth-mode-switch">
            {mode === 'signup' ? 'Already registered?' : 'New to VISITME?'}

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(mode === 'signup' ? 'signin' : 'signup');
                setMessage('');
                setErrorMessage('');
                setPassword('');
                setShowPassword(false);
                setFullName('');
              }}
            >
              {mode === 'signup' ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        )}

        <p className="auth-safety-note">
          Member discovery and contact features remain restricted until their
          safety and privacy checks are completed.
        </p>
      </section>
    </div>
  );
}
