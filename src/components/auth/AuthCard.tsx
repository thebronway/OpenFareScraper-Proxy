'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Eye, EyeOff, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RULES,
  USERNAME_MAX_LENGTH,
} from '@/services/auth/passwordRules';

interface AuthCardProps {
  mode: 'setup' | 'login';
  defaultUsername: string;
  /** The page to open after sign-in, already checked by sanitizeRedirectPath. */
  nextPath: string;
}

const INPUT_CLASS =
  'w-full min-h-[44px] px-3 py-2 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-slate-400 transition-colors disabled:opacity-50';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1.5';

/** First-start password setup and sign-in, matching OpenFareScraper's sign-in card. */
export default function AuthCard({ mode, defaultUsername, nextPath }: AuthCardProps) {
  const router = useRouter();
  const isSetup = mode === 'setup';

  const [username, setUsername] = useState(isSetup ? defaultUsername : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const ruleResults = PASSWORD_RULES.map((rule) => ({ label: rule.label, met: rule.test(password) }));
  const setupValid = ruleResults.every((rule) => rule.met) && password === confirmPassword;
  const locked = cooldownSeconds > 0;

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || locked) return;
    setError('');
    setSubmitting(true);

    try {
      const payload = isSetup
        ? { action: 'setup', username: username.trim(), password, confirmPassword }
        : { action: 'login', username: username.trim(), password };
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.ok) {
        router.replace(nextPath);
        return;
      }

      const retryAfter = Number(res.headers.get('Retry-After'));
      if (Number.isFinite(retryAfter) && retryAfter > 0) {
        setCooldownSeconds(retryAfter);
      }
      setError(data.error || 'Authentication failed. Please check your credentials.');
      setPassword('');
    } catch {
      setError('Unable to reach OpenFareScraper-Proxy. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-gunmetal-card border border-gunmetal-border rounded-xl shadow-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <Image
            src="/OpenFareScraper-Proxy-icon-sm.png"
            alt="OpenFareScraper-Proxy Logo"
            width={160}
            height={46}
            priority
            className="h-[46px] w-auto object-contain rounded mb-3"
          />
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
            {isSetup ? 'Set Up' : 'Sign in to'}{' '}
            <span className="whitespace-nowrap">OpenFareScraper-Proxy</span>
          </h1>
          <p className="text-xs text-gunmetal-muted mt-1 leading-relaxed">
            {isSetup
              ? 'Create an administrator account to secure this relay’s admin page.'
              : 'Enter your administrator credentials to manage this relay.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-md bg-rose-950/45 border border-rose-700/70 text-rose-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <span>
              {error}
              {locked ? ` (${cooldownSeconds}s remaining)` : ''}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ofsp-admin-username" className={LABEL_CLASS}>
              Username
            </label>
            <input
              id="ofsp-admin-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={USERNAME_MAX_LENGTH}
              disabled={submitting || locked}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="ofsp-admin-password" className={LABEL_CLASS}>
              {isSetup ? `New Password (min ${PASSWORD_MIN_LENGTH} characters)` : 'Password'}
            </label>
            <div className="relative">
              <input
                id="ofsp-admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                required
                minLength={isSetup ? PASSWORD_MIN_LENGTH : 1}
                maxLength={PASSWORD_MAX_LENGTH}
                disabled={submitting || locked}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className={`${INPUT_CLASS} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 min-h-[44px] min-w-[44px] flex items-center justify-center text-gunmetal-muted hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <>
              <div>
                <label htmlFor="ofsp-confirm-password" className={LABEL_CLASS}>
                  Confirm Password
                </label>
                <input
                  id="ofsp-confirm-password"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  disabled={submitting}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[...ruleResults, { label: 'Passwords match', met: password !== '' && password === confirmPassword }].map(
                  (rule) => (
                    <span
                      key={rule.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                        rule.met
                          ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                          : 'bg-gunmetal-canvas border-gunmetal-border text-gunmetal-muted'
                      }`}
                    >
                      {rule.met ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <X className="w-3 h-3 text-slate-500" />
                      )}
                      <span>{rule.label}</span>
                    </span>
                  )
                )}
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={
              submitting || locked || !username.trim() || !password || (isSetup && !setupValid)
            }
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isSetup ? 'Saving Credentials...' : 'Signing In...'}</span>
              </>
            ) : locked ? (
              <>
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Locked ({cooldownSeconds}s)</span>
              </>
            ) : isSetup ? (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Save Credentials &amp; Continue</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Sign In</span>
              </>
            )}
          </button>
        </form>

        {!isSetup && (
          <p className="mt-5 pt-4 border-t border-gunmetal-border text-[11px] text-gunmetal-muted leading-relaxed">
            Forgot the password? On the host, run{' '}
            <code className="px-1.5 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-300 break-all">
              docker exec -it openfarescraper-proxy node dist/reset-password.cjs
            </code>
          </p>
        )}
      </div>
    </div>
  );
}
