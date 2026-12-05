'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Layout from '@/components/layout/Layout';
import AuthShowcaseShell, { sanitizeReturnUrl } from '@/components/auth/AuthShowcaseShell';
import { EmailService } from '@/services/email.service';
import { toast } from 'react-hot-toast';
import Link from 'next/link';
import {
  ArrowLeftIcon,
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return fallback;
}

function ForgotPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = sanitizeReturnUrl(searchParams.get('returnUrl'), '/account');

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [sending, setSending] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [resendSeconds, setResendSeconds] = useState(60);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await EmailService.getPublicConfig();
        setEnabled(Boolean(cfg.enabled && cfg.verification_enabled));
        setResendSeconds(cfg.code_resend_seconds || 60);
      } catch {
        setEnabled(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const sendCode = async () => {
    const e = email.trim().toLowerCase();
    if (!e || !e.includes('@')) return toast.error('Please enter a valid email address');
    if (!enabled) return toast.error('Password reset via email is currently unavailable');
    if (cooldown > 0) return;
    setSending(true);
    try {
      await EmailService.requestPasswordReset(e);
      toast.success('If an account exists for this email, a 6-digit reset code has been sent.');
      setCooldown(resendSeconds);
      setStep('confirm');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to send reset code'));
    } finally {
      setSending(false);
    }
  };

  const resetPassword = async () => {
    const e = email.trim().toLowerCase();
    if (!e) return toast.error('Please enter your email');
    if (!code.trim()) return toast.error('Please enter the 6-digit code');
    if (newPassword.length < 6) return toast.error('Password must be at least 6 characters');
    if (newPassword !== confirmPassword) return toast.error('Passwords do not match');

    setResetting(true);
    try {
      await EmailService.confirmPasswordReset({
        email: e,
        code: code.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      toast.success('Password updated! You can now sign in.');
      router.push(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to reset password'));
    } finally {
      setResetting(false);
    }
  };

  const loginHref = returnUrl !== '/account' ? `/login?returnUrl=${encodeURIComponent(returnUrl)}` : '/login';

  return (
    <AuthShowcaseShell
      mode="forgot"
      kicker="Account Recovery"
      title="Get back to your workbench in minutes."
      subtitle="Verify your registered email to set a new password and jump right back into the Kavten community and your orders."
      returnUrl={returnUrl}
    >
      <div className="space-y-5">
        <div>
          <Link href={loginHref} className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--site-muted)] hover:text-[var(--site-primary)]">
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
          <h2 className="kv-display mt-3 text-2xl font-extrabold text-[var(--site-ink)]">Reset your password</h2>
          <p className="mt-1 text-sm text-[var(--site-muted)]">
            Enter your account email to receive a 6-digit recovery code.
          </p>
        </div>

        <div>
          <label htmlFor="fp-email" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
            Email address <span className="text-[var(--site-primary)]">*</span>
          </label>
          <div className="relative">
            <EnvelopeIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--site-muted)]" />
            <input
              id="fp-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              className="kv-auth-input pl-10"
              placeholder="builder@example.com"
            />
          </div>
        </div>

        {step === 'confirm' ? (
          <>
            <div>
              <label htmlFor="fp-code" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
                Verification code <span className="text-[var(--site-primary)]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="fp-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  inputMode="numeric"
                  className="kv-auth-input flex-1 tracking-[0.2em]"
                  placeholder="123456"
                />
                <button
                  type="button"
                  onClick={sendCode}
                  disabled={sending || cooldown > 0 || !enabled}
                  className="shrink-0 rounded-xl border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)] transition hover:bg-[var(--site-yellow)] disabled:opacity-50"
                >
                  {cooldown > 0 ? `${cooldown}s` : sending ? 'Sending...' : 'Resend'}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="fp-new-pw" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
                New password <span className="text-[var(--site-primary)]">*</span>
              </label>
              <div className="relative">
                <LockClosedIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--site-muted)]" />
                <input
                  id="fp-new-pw"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  type={showPassword ? 'text' : 'password'}
                  className="kv-auth-input pl-10 pr-10"
                  placeholder="Min 6 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
                >
                  {showPassword ? <EyeSlashIcon className="h-4.5 w-4.5" /> : <EyeIcon className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="fp-confirm-pw" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
                Confirm new password <span className="text-[var(--site-primary)]">*</span>
              </label>
              <div className="relative">
                <LockClosedIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--site-muted)]" />
                <input
                  id="fp-confirm-pw"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={showPassword ? 'text' : 'password'}
                  className="kv-auth-input pl-10"
                  placeholder="Re-enter new password"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={resetting}
              onClick={resetPassword}
              className="pdp-action-btn pdp-action-btn--cart w-full disabled:opacity-50"
            >
              {resetting ? 'Updating password...' : 'Update password'}
            </button>
          </>
        ) : (
          <>
            {enabled === false ? (
              <div className="rounded-xl border border-[#e7d6b5] bg-[#fffaf0] p-4 text-xs leading-relaxed text-[var(--site-muted)]">
                <p className="font-bold text-[var(--site-ink)]">Automated email reset is not active yet.</p>
                <p className="mt-1">
                  Need help recovering your account?{' '}
                  <Link href="/contact" className="font-bold text-[var(--site-primary)] underline">
                    Contact our support team
                  </Link>{' '}
                  and we will reset it for you right away.
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-[#e6dccd] bg-[var(--site-cream)] px-3.5 py-2.5 text-xs text-[var(--site-muted)]">
                We will send a 6-digit recovery code to your inbox.
              </p>
            )}
            <button
              type="button"
              disabled={sending || !enabled}
              onClick={sendCode}
              className="pdp-action-btn pdp-action-btn--cart w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? 'Sending code...' : 'Send reset code'}
            </button>
          </>
        )}
      </div>
    </AuthShowcaseShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Layout>
      <Suspense fallback={<div className="kv-auth-shell min-h-[60vh]" />}>
        <ForgotPasswordForm />
      </Suspense>
    </Layout>
  );
}
