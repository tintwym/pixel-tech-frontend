'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import {
  AuthFieldErrors,
  AuthMode,
  friendlyAuthError,
  hasAuthErrors,
  validateAuthForm,
  validateEmail,
  validateFirstName,
  validateLastName,
  validatePassword,
  validateUsername,
} from '@/lib/authValidation';
import {
  displayNameFromUser,
  fetchCurrentUser,
  loginUser,
  registerUser,
  storeToken,
  type AuthUser,
} from '@/lib/authApi';

export type AuthFormProps = {
  onAuthenticated: (user: AuthUser, displayName: string) => void;
  onAddToast: (title: string, msg: string, type: 'success' | 'warning' | 'info') => void;
  /** Called after a successful login/register (e.g. close modal). */
  onSuccess?: () => void;
  /** Optional guest bypass — shown under the form. */
  onContinueAsGuest?: () => void;
  initialMode?: AuthMode;
  /** Compact copy for the mobile profile panel. */
  variant?: 'modal' | 'panel';
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

function fieldClass(hasError: boolean) {
  return [
    'w-full rounded-lg border bg-white px-3.5 py-3 text-sm text-[#0f172a] outline-hidden transition-shadow',
    'placeholder:text-[#94a3b8] dark:placeholder:text-[#64748b]',
    'dark:bg-[#121a24] dark:text-[#e7eef5]',
    hasError
      ? 'border-red-400/80 ring-2 ring-red-400/25 dark:border-red-500/70'
      : 'border-black/[0.08] focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/20 dark:border-white/10',
  ].join(' ');
}

export default function AuthForm({
  onAuthenticated,
  onAddToast,
  onSuccess,
  onContinueAsGuest,
  initialMode = 'login',
  variant = 'modal',
}: AuthFormProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [didAttempt, setDidAttempt] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
    setDidAttempt(false);
    setShowPassword(false);
  };

  const revalidateLive = (patch: Partial<{
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    password: string;
  }>) => {
    if (!didAttempt) return;
    const nextValues = {
      firstName: patch.firstName ?? firstName,
      lastName: patch.lastName ?? lastName,
      username: patch.username ?? username,
      email: patch.email ?? email,
      password: patch.password ?? password,
    };
    setErrors(validateAuthForm(mode, nextValues));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDidAttempt(true);
    setFormError(null);

    const nextErrors = validateAuthForm(mode, {
      firstName,
      lastName,
      username,
      email,
      password,
    });
    setErrors(nextErrors);
    if (hasAuthErrors(nextErrors)) return;

    setIsLoading(true);
    try {
      const token =
        mode === 'login'
          ? await loginUser(username.trim(), password)
          : await registerUser({
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              username: username.trim(),
              email: email.trim(),
              password,
            });

      const user = await fetchCurrentUser(token);
      storeToken(token);
      const name = displayNameFromUser(user);
      onAuthenticated(user, name);
      onAddToast(
        mode === 'login' ? 'Welcome back' : 'Account created',
        mode === 'login'
          ? `Signed in as ${name}.`
          : `Welcome to Pixel Tech, ${name}.`,
        'success'
      );
      onSuccess?.();
    } catch (err) {
      storeToken(null);
      setFormError(friendlyAuthError(err, mode === 'register'));
    } finally {
      setIsLoading(false);
    }
  };

  const isPanel = variant === 'panel';

  return (
    <div>
      <div className={isPanel ? 'mb-4' : 'mb-5'}>
        <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0f172a] dark:text-[#e7eef5]">
          {mode === 'login' ? 'Welcome back' : 'Join Pixel Tech'}
        </h3>
        <p className="mt-1 text-sm text-[#64748b] dark:text-[#8a9eb0]">
          {mode === 'login'
            ? 'Sign in to sync your cart, orders, and delivery details.'
            : 'Create a free account — checkout and reorders stay easy.'}
        </p>
      </div>

      <div
        className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#f4f6f8] p-1 dark:bg-[#121a24]"
        role="tablist"
        aria-label="Account mode"
      >
        {([
          { id: 'login' as const, label: 'Sign in' },
          { id: 'register' as const, label: 'Join' },
        ]).map((tab) => {
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchMode(tab.id)}
              className={[
                'rounded-md py-2.5 text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-white text-[#0284c7] dark:bg-[#1a242f] dark:text-[#e7eef5]'
                  : 'text-[#64748b] hover:text-[#0f172a] dark:text-[#8a9eb0] dark:hover:text-white',
              ].join(' ')}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        {mode === 'register' && (
          <>
            <div>
              <label className={`mb-1 block text-xs font-semibold ${errors.firstName ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                First name
              </label>
              <input
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  revalidateLive({ firstName: e.target.value });
                }}
                onBlur={() =>
                  didAttempt &&
                  setErrors((prev) => ({ ...prev, firstName: validateFirstName(firstName) || undefined }))
                }
                autoComplete="given-name"
                placeholder="e.g. Thura"
                className={fieldClass(!!errors.firstName)}
                aria-invalid={!!errors.firstName}
              />
              <FieldError message={errors.firstName} />
            </div>

            <div>
              <label className={`mb-1 block text-xs font-semibold ${errors.lastName ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                Last name
              </label>
              <input
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  revalidateLive({ lastName: e.target.value });
                }}
                onBlur={() =>
                  didAttempt &&
                  setErrors((prev) => ({ ...prev, lastName: validateLastName(lastName) || undefined }))
                }
                autoComplete="family-name"
                placeholder="e.g. Kyaw"
                className={fieldClass(!!errors.lastName)}
                aria-invalid={!!errors.lastName}
              />
              <FieldError message={errors.lastName} />
            </div>
          </>
        )}

        <div>
          <label className={`mb-1 block text-xs font-semibold ${errors.username ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
            Username
          </label>
          <input
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              revalidateLive({ username: e.target.value });
            }}
            onBlur={() =>
              didAttempt &&
              setErrors((prev) => ({ ...prev, username: validateUsername(username, mode) || undefined }))
            }
            autoComplete="username"
            autoCapitalize="none"
            placeholder={mode === 'login' ? 'Enter your username' : 'Choose a username'}
            className={fieldClass(!!errors.username)}
            aria-invalid={!!errors.username}
          />
          <FieldError message={errors.username} />
        </div>

        {mode === 'register' && (
          <div>
            <label className={`mb-1 block text-xs font-semibold ${errors.email ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                revalidateLive({ email: e.target.value });
              }}
              onBlur={() =>
                didAttempt &&
                setErrors((prev) => ({ ...prev, email: validateEmail(email) || undefined }))
              }
              autoComplete="email"
              placeholder="you@example.com"
              className={fieldClass(!!errors.email)}
              aria-invalid={!!errors.email}
            />
            <FieldError message={errors.email} />
          </div>
        )}

        <div>
          <label className={`mb-1 block text-xs font-semibold ${errors.password ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
            Password
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                revalidateLive({ password: e.target.value });
              }}
              onBlur={() =>
                didAttempt &&
                setErrors((prev) => ({ ...prev, password: validatePassword(password, mode) || undefined }))
              }
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
              className={`${fieldClass(!!errors.password)} pr-11`}
              aria-invalid={!!errors.password}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError message={errors.password} />
          {mode === 'register' && !errors.password && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
              {password.length >= 8 ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0284c7]" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
              {password.length >= 8 ? 'Password looks good' : 'Use 8+ characters for your password'}
            </p>
          )}
        </div>

        {formError && (
          <div
            className="flex items-start gap-2 rounded-xl bg-red-500/10 px-3.5 py-3 text-sm font-medium text-red-700 dark:text-red-300"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full rounded-lg bg-[#0284c7] py-3.5 text-sm font-semibold text-white transition enabled:hover:bg-[#0369a1] disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>

            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="w-full py-2 text-sm font-medium text-[#0284c7] hover:text-[#0ea5e9] dark:text-sky-300 cursor-pointer"
            >
              {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </button>

            {onContinueAsGuest && (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="w-full py-2 text-sm font-medium text-[#64748b] hover:text-[#0284c7] dark:text-[#8a9eb0] dark:hover:text-sky-300 cursor-pointer"
              >
                Continue as guest
              </button>
            )}
      </form>
    </div>
  );
}
