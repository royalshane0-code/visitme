import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole, Mail, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type AuthPanelProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function AuthPanel({ isOpen, onClose }: AuthPanelProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setErrorMessage('');

    try {
      if (!supabase || !isSupabaseConfigured) {
        throw new Error('Account services are not configured on this installation yet.');
      }

      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) {
          setMessage('Your account is ready. You are now signed in.');
          onClose();
        } else {
          setMessage('Registration received. Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setMessage('You are signed in.');
        onClose();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'We could not complete that account request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onClose();
    }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
        <button className="icon-button auth-dialog-close" type="button" onClick={onClose} aria-label="Close account dialog" disabled={busy}><X size={20} /></button>
        <span className="auth-dialog-icon"><LockKeyhole size={22} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Your VISITME account</div>
        <h2 id="auth-dialog-title">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
        <p className="auth-dialog-copy">Secure account access, with your session managed by Supabase.</p>
        {!isSupabaseConfigured && <div className="auth-feedback auth-feedback-error">The local Supabase connection is not configured. Add the two VITE_SUPABASE values to .env.local and restart the development server.</div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="visitme-auth-email">Email address</label>
          <div className="auth-input-wrap"><Mail size={17} /><input id="visitme-auth-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></div>
          <label htmlFor="visitme-auth-password">Password</label>
          <div className="auth-input-wrap"><LockKeyhole size={17} /><input id="visitme-auth-password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required placeholder="At least 8 characters" /></div>
          {errorMessage && <p className="auth-feedback auth-feedback-error" role="alert">{errorMessage}</p>}
          {message && <p className="auth-feedback" role="status">{message}</p>}
          <button className="button button-primary full-width" type="submit" disabled={busy || !isSupabaseConfigured}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={16} />
          </button>
        </form>
        <p className="auth-mode-switch">
          {mode === 'signup' ? 'Already registered?' : 'New to VISITME?'}
          <button type="button" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setMessage(''); setErrorMessage(''); }}>
            {mode === 'signup' ? 'Sign in' : 'Create an account'}
          </button>
        </p>
        <p className="auth-safety-note">Member discovery and contact features remain restricted until their safety and privacy checks are completed.</p>
      </section>
    </div>
  );
}
