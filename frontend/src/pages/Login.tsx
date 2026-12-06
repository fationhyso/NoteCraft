import { Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, Logo, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

/** A single, centred sign-in card that can switch to creating an account. */
export default function Login({ createAccount = false }: { createAccount?: boolean }) {
  const { user, loading: authLoading, login, signup } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>(createAccount ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (authLoading) return <div className="flex min-h-screen items-center justify-center"><Spinner /></div>;
  if (user) return <Navigate to="/" replace />;

  const isLogin = mode === 'login';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isLogin) await login(email, password);
      else await signup(name, email, password);
      navigate('/', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to log in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-paper px-4 py-10">
      <button className="icon-btn absolute right-4 top-4" onClick={toggleTheme} aria-label="Toggle color theme">
        {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      <div className="w-full max-w-[380px]">
        <div className="mb-8 flex flex-col items-center gap-3"><Logo size={44} /><h1 className="text-[26px] font-bold text-ink-strong">{isLogin ? 'Log in to Notecraft' : 'Create your Notecraft account'}</h1><p className="text-[14px] text-ink-muted">Your private notes, docs and databases.</p></div>

        <div>

          <form onSubmit={submit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isLogin ? '' : 'At least 8 characters'}
                minLength={8}
                maxLength={72}
                required
                autoComplete={isLogin ? 'current-password' : 'new-password'}
              />
            </div>

            {error && <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[14px] text-danger">{error}</div>}

            <Button type="submit" className="h-9 w-full" loading={submitting}>{isLogin ? 'Continue' : 'Create account'}</Button>
          </form>
        </div>

        <p className="mt-6 text-center text-[14px] text-ink-muted">
          {isLogin ? 'No account yet?' : 'Already have an account?'}{' '}
          <button className="font-medium text-accent hover:underline" onClick={() => { setMode(isLogin ? 'signup' : 'login'); setError(''); }}>
            {isLogin ? 'Create one' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  );
}
