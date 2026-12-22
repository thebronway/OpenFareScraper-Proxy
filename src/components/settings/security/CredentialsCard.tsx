'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2, Lock, X } from 'lucide-react';
import { goToLogin } from '@/components/common/signedOut';
import { PASSWORD_MAX_LENGTH, PASSWORD_RULES, USERNAME_MAX_LENGTH, USERNAME_PATTERN } from '@/services/auth/passwordRules';
import SettingsCard from '../shared/SettingsCard';

interface Props {
  username: string;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}

const INPUT_CLASS =
  'w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-slate-500 disabled:opacity-50';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1.5';
const REVEAL_CLASS =
  'absolute inset-y-0 right-0 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-3 flex items-center justify-center text-gunmetal-muted hover:text-slate-200 cursor-pointer';

/** Update Username & Password, modelled on FlightSentry's credentials card. */
export default function CredentialsCard({ username: savedUsername, onSaved, onError }: Props) {
  const router = useRouter();
  const [username, setUsername] = useState(savedUsername);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setUsername(savedUsername);
  }, [savedUsername]);

  const rules = PASSWORD_RULES.map((rule) => ({ label: rule.label, met: rule.test(newPassword) }));
  const allRulesMet = rules.every((rule) => rule.met);
  const trimmedUsername = username.trim();
  const usernameValid = trimmedUsername.length > 0 && trimmedUsername.length <= USERNAME_MAX_LENGTH && USERNAME_PATTERN.test(trimmedUsername);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = !saving && usernameValid && currentPassword.length > 0 && allRulesMet && passwordsMatch;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSaving(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateCredentials', username: trimmedUsername, currentPassword, newPassword, confirmNewPassword: confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (res.status === 401) {
          goToLogin();
          return;
        }
        setCurrentPassword('');
        onError(data.error || 'Failed to save credentials');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      router.refresh();
      onSaved('Credentials updated and other sessions signed out');
    } catch {
      onError('Network error while saving credentials');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard>
      <div className="flex items-start gap-2.5 mb-4">
        <Lock className="w-4 h-4 text-slate-300 mt-0.5 flex-shrink-0" />
        <div>
          <h3 className="text-sm font-bold text-slate-100">Update Username &amp; Password</h3>
          <p className="text-xs text-gunmetal-muted mt-0.5 leading-relaxed">
            Passwords are salted and hashed with Node <code className="text-slate-300">crypto.scrypt</code>. Updating your credentials immediately signs out all other sessions.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="security-username" className={LABEL_CLASS}>
              Username
            </label>
            <input
              id="security-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={USERNAME_MAX_LENGTH}
              disabled={saving}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className={INPUT_CLASS}
            />
            {!usernameValid && username.length > 0 && (
              <p className="text-[11px] text-rose-400 mt-1">Letters, numbers, and . _ @ - only, up to {USERNAME_MAX_LENGTH} characters.</p>
            )}
          </div>

          <div>
            <label htmlFor="security-current-password" className={LABEL_CLASS}>
              Current Password *
            </label>
            <div className="relative">
              <input
                id="security-current-password"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                maxLength={PASSWORD_MAX_LENGTH}
                disabled={saving}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Required to confirm changes"
                className={`${INPUT_CLASS} pr-10`}
              />
              <button type="button" onClick={() => setShowCurrent((prev) => !prev)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} className={REVEAL_CLASS}>
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="security-new-password" className={LABEL_CLASS}>
              New Password *
            </label>
            <div className="relative">
              <input
                id="security-new-password"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                disabled={saving}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 10 characters"
                className={`${INPUT_CLASS} pr-10`}
              />
              <button type="button" onClick={() => setShowNew((prev) => !prev)} aria-label={showNew ? 'Hide password' : 'Show password'} className={REVEAL_CLASS}>
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="security-confirm-password" className={LABEL_CLASS}>
              Confirm Password *
            </label>
            <input
              id="security-confirm-password"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={PASSWORD_MAX_LENGTH}
              disabled={saving}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className={INPUT_CLASS}
            />
            {confirmPassword.length > 0 && !passwordsMatch && <p className="text-[11px] text-rose-400 mt-1">Passwords do not match.</p>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {rules.map((rule) => (
            <span
              key={rule.label}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border ${
                rule.met ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-gunmetal-card border-gunmetal-border text-gunmetal-muted'
              }`}
            >
              {rule.met ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-slate-500" />}
              <span>{rule.label}</span>
            </span>
          ))}
        </div>

        <div className="pt-1 flex justify-end">
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save Updated Credentials'}</span>
          </button>
        </div>
      </form>
    </SettingsCard>
  );
}
