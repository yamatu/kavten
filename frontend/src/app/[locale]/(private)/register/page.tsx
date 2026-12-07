'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { useCustomer } from '@/store/customer.store';
import { CustomerService } from '@/services/customer.service';
import { EmailService } from '@/services/email.service';
import Layout from '@/components/layout/Layout';
import AuthShowcaseShell, { sanitizeReturnUrl } from '@/components/auth/AuthShowcaseShell';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import {
  BuildingOfficeIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  ExclamationCircleIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  PhoneIcon,
  SparklesIcon,
  UserIcon,
} from '@heroicons/react/24/outline';

const DISPLAY_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,28}[A-Za-z0-9_]$/;

const registerSchema = yup.object({
  email: yup.string().trim().email('Please enter a valid email address').required('Email is required'),
  email_code: yup.string().defined().default(''),
  display_name: yup
    .string()
    .defined()
    .default('')
    .test(
      'display-name',
      '3–30 characters: letters, numbers, spaces, dot, dash or underscore',
      (v) => !v || !v.trim() || DISPLAY_NAME_RE.test(v.trim())
    ),
  password: yup.string().min(6, 'Password must be at least 6 characters').required('Password is required'),
  confirmPassword: yup
    .string()
    .oneOf([yup.ref('password')], 'Passwords do not match')
    .required('Please confirm your password'),
  full_name: yup.string().defined().default(''),
  phone: yup.string().defined().default(''),
  company: yup.string().defined().default(''),
  marketing_opt_in: yup.boolean().defined().default(false),
  terms: yup.boolean().oneOf([true], 'Please accept the Terms and Privacy Policy').required(),
});

type RegisterFormData = yup.InferType<typeof registerSchema>;

function OptionalBadge() {
  return (
    <span className="rounded-full border border-[#e3d7c6] bg-[var(--site-cream)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--site-muted)]">
      Optional
    </span>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = sanitizeReturnUrl(searchParams.get('returnUrl'), '/account');
  const { register: registerUser, isLoading, isAuthenticated } = useCustomer();

  const [emailCfg, setEmailCfg] = useState<{
    enabled: boolean;
    verification_enabled: boolean;
    code_resend_seconds: number;
  } | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showOptionalProfile, setShowOptionalProfile] = useState(false);
  const [handleStatus, setHandleStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken';
    message?: string;
  }>({ state: 'idle' });
  const handleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      email: '',
      email_code: '',
      display_name: '',
      password: '',
      confirmPassword: '',
      full_name: '',
      phone: '',
      company: '',
      marketing_opt_in: false, // Default UNCHECKED
      terms: false,
    },
  });

  const emailValue = watch('email');
  const displayNameValue = watch('display_name');
  const passwordValue = watch('password');
  const marketingChecked = watch('marketing_opt_in');
  const verificationRequired = Boolean(emailCfg?.enabled && emailCfg?.verification_enabled);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await EmailService.getPublicConfig();
        setEmailCfg({
          enabled: cfg.enabled,
          verification_enabled: cfg.verification_enabled,
          code_resend_seconds: cfg.code_resend_seconds || 60,
        });
      } catch {
        setEmailCfg({ enabled: false, verification_enabled: false, code_resend_seconds: 60 });
      }
    })();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (isAuthenticated) {
      router.push(returnUrl);
    }
  }, [isAuthenticated, router, returnUrl]);

  // Live debounced display-name availability check
  useEffect(() => {
    if (handleTimerRef.current) clearTimeout(handleTimerRef.current);
    const trimmed = String(displayNameValue || '').trim();
    if (!trimmed) {
      setHandleStatus({ state: 'idle' });
      return;
    }
    if (!DISPLAY_NAME_RE.test(trimmed)) {
      setHandleStatus({ state: 'idle' });
      return;
    }
    setHandleStatus({ state: 'checking' });
    handleTimerRef.current = setTimeout(async () => {
      try {
        const res = await CustomerService.checkDisplayName(trimmed);
        if (res.available) {
          setHandleStatus({ state: 'available', message: 'Handle is available' });
        } else {
          setHandleStatus({ state: 'taken', message: res.message || 'Already taken' });
        }
      } catch {
        setHandleStatus({ state: 'idle' });
      }
    }, 350);

    return () => {
      if (handleTimerRef.current) clearTimeout(handleTimerRef.current);
    };
  }, [displayNameValue]);

  const sendCode = async () => {
    const email = String(emailValue || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      toast.error('Please enter a valid email address first');
      return;
    }
    if (!verificationRequired) {
      toast.error('Email verification is currently disabled');
      return;
    }
    if (cooldown > 0) return;
    setSendingCode(true);
    try {
      await EmailService.sendCode({ email, purpose: 'register' });
      toast.success('6-digit verification code sent — check your inbox');
      setCooldown(emailCfg?.code_resend_seconds || 60);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to send verification code');
    } finally {
      setSendingCode(false);
    }
  };

  const onSubmit = async (data: RegisterFormData) => {
    try {
      if (verificationRequired && !String(data.email_code || '').trim()) {
        toast.error('Please enter the 6-digit email verification code');
        return;
      }
      if (handleStatus.state === 'taken') {
        toast.error(handleStatus.message || 'That forum display name is already taken');
        return;
      }

      await registerUser({
        email: data.email.trim().toLowerCase(),
        email_code: verificationRequired ? data.email_code.trim() : undefined,
        password: data.password,
        full_name: data.full_name.trim() || undefined,
        display_name: data.display_name.trim() || undefined,
        phone: data.phone.trim() || undefined,
        company: data.company.trim() || undefined,
        marketing_opt_in: Boolean(data.marketing_opt_in),
      });

      toast.success('Account created! Welcome to the Kavten community.');
      router.push(returnUrl);
    } catch (error: any) {
      toast.error(error.message || 'Registration failed');
    }
  };

  const passwordStrength = (() => {
    const p = passwordValue || '';
    if (!p) return 0;
    let score = 0;
    if (p.length >= 6) score++;
    if (p.length >= 10) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/[0-9]/.test(p) || /[^A-Za-z0-9]/.test(p)) score++;
    return score;
  })();

  const loginHref = returnUrl !== '/account' ? `/login?returnUrl=${encodeURIComponent(returnUrl)}` : '/login';

  return (
    <AuthShowcaseShell
      mode="register"
      kicker="Kavten Builders Club"
      title="Join builders, share engine runs & track every kit."
      subtitle="Create a free account in under a minute. Only your email and password are required — you stay in control of what you share."
      returnUrl={returnUrl}
    >
      <div>
        <h2 className="kv-display text-2xl font-extrabold text-[var(--site-ink)]">Create your account</h2>
        <p className="mt-1.5 text-xs font-medium text-[var(--site-muted)]">
          Only fields marked <span className="font-extrabold text-[var(--site-primary)]">*</span> are required. Already a member?{' '}
          <Link href={loginHref} className="font-bold text-[var(--site-primary)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>

      <div className="mt-5">
        <GoogleSignInButton returnUrl={returnUrl} label="Sign up with Google" />
      </div>

      <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Email (Required) */}
        <div>
          <label htmlFor="reg-email" className="mb-1.5 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
            <span>
              Email address <span className="text-[var(--site-primary)]">*</span>
            </span>
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <EnvelopeIcon className="h-4.5 w-4.5 text-[var(--site-muted)]" aria-hidden="true" />
            </div>
            <input
              {...register('email')}
              id="reg-email"
              type="email"
              autoComplete="email"
              className="kv-auth-input pl-10"
              placeholder="builder@example.com"
            />
          </div>
          {errors.email && <p className="mt-1.5 text-xs font-semibold text-[var(--site-primary)]">{errors.email.message}</p>}
        </div>

        {/* Email Verification Code — ONLY shown when enabled in /admin/email */}
        {verificationRequired ? (
          <div className="rounded-xl border border-[#e5d9c7] bg-[var(--site-cream)]/70 p-3.5">
            <label htmlFor="reg-code" className="mb-1.5 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
              <span>
                Email verification code <span className="text-[var(--site-primary)]">*</span>
              </span>
              <span className="text-[11px] font-semibold normal-case text-[var(--site-muted)]">6-digit code</span>
            </label>
            <div className="flex gap-2">
              <input
                {...register('email_code')}
                id="reg-code"
                type="text"
                inputMode="numeric"
                maxLength={8}
                className="kv-auth-input flex-1 tracking-[0.2em]"
                placeholder="123456"
              />
              <button
                type="button"
                onClick={sendCode}
                disabled={sendingCode || cooldown > 0}
                className="shrink-0 rounded-xl border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)] transition hover:bg-[var(--site-yellow)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cooldown > 0 ? `${cooldown}s` : sendingCode ? 'Sending...' : 'Send code'}
              </button>
            </div>
          </div>
        ) : null}

        {/* Community Display Name (Optional) */}
        <div>
          <label htmlFor="reg-display-name" className="mb-1.5 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
            <span>Forum display name</span>
            <OptionalBadge />
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <UserIcon className="h-4.5 w-4.5 text-[var(--site-muted)]" aria-hidden="true" />
            </div>
            <input
              {...register('display_name')}
              id="reg-display-name"
              type="text"
              maxLength={30}
              className="kv-auth-input pl-10 pr-9"
              placeholder="e.g. SteamWorkshop42"
            />
            {handleStatus.state === 'available' ? (
              <CheckCircleIcon className="pointer-events-none absolute right-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#16a34a]" aria-hidden="true" />
            ) : handleStatus.state === 'taken' ? (
              <ExclamationCircleIcon className="pointer-events-none absolute right-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--site-primary)]" aria-hidden="true" />
            ) : null}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--site-muted)]">
            Shown on community posts instead of your real name. Leave blank to auto-generate one — editable anytime.
          </p>
          {handleStatus.state === 'available' ? (
            <p className="mt-1 text-xs font-semibold text-[#15803d]">{handleStatus.message}</p>
          ) : handleStatus.state === 'taken' ? (
            <p className="mt-1 text-xs font-semibold text-[var(--site-primary)]">{handleStatus.message}</p>
          ) : null}
          {errors.display_name && <p className="mt-1 text-xs font-semibold text-[var(--site-primary)]">{errors.display_name.message}</p>}
        </div>

        {/* Password & Confirm Password (Required) */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-password" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
              Password <span className="text-[var(--site-primary)]">*</span>
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                <LockClosedIcon className="h-4.5 w-4.5 text-[var(--site-muted)]" aria-hidden="true" />
              </div>
              <input
                {...register('password')}
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className="kv-auth-input pl-10 pr-9"
                placeholder="Min 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
              >
                {showPassword ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
              </button>
            </div>
            {passwordValue ? (
              <div className="mt-1.5 flex items-center gap-1">
                {[1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      passwordStrength >= lvl
                        ? passwordStrength <= 1
                          ? 'bg-[var(--site-primary)]'
                          : passwordStrength === 2
                            ? 'bg-amber-500'
                            : 'bg-[#16a34a]'
                        : 'bg-[#e9dfd0]'
                    }`}
                  />
                ))}
              </div>
            ) : null}
            {errors.password && <p className="mt-1 text-xs font-semibold text-[var(--site-primary)]">{errors.password.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-confirm" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
              Confirm Password <span className="text-[var(--site-primary)]">*</span>
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                <LockClosedIcon className="h-4.5 w-4.5 text-[var(--site-muted)]" aria-hidden="true" />
              </div>
              <input
                {...register('confirmPassword')}
                id="reg-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                className="kv-auth-input pl-10 pr-9"
                placeholder="Re-enter password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
              >
                {showConfirm ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="mt-1 text-xs font-semibold text-[var(--site-primary)]">{errors.confirmPassword.message}</p>
            )}
          </div>
        </div>

        {/* Collapsible Optional Profile Info — avoids making users feel interrogated */}
        <div className="rounded-xl border border-[#e6dccd] bg-[#fcf9f3]">
          <button
            type="button"
            onClick={() => setShowOptionalProfile((v) => !v)}
            aria-expanded={showOptionalProfile}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
          >
            <span className="flex items-center gap-2">
              <span>Add optional profile details</span>
              <OptionalBadge />
            </span>
            <ChevronDownIcon
              className={`h-4 w-4 text-[var(--site-muted)] transition-transform duration-200 ${showOptionalProfile ? 'rotate-180' : ''}`}
            />
          </button>

          {showOptionalProfile ? (
            <div className="space-y-3 border-t border-[#ebe1d2] px-3.5 pb-3.5 pt-3">
              <p className="text-[11px] text-[var(--site-muted)]">
                None of these are required. Add them now only if you want faster checkout later.
              </p>

              <div>
                <label htmlFor="reg-fullname" className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--site-ink)]">
                  <span>Full Name</span>
                  <OptionalBadge />
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-muted)]" />
                  <input
                    {...register('full_name')}
                    id="reg-fullname"
                    type="text"
                    autoComplete="name"
                    className="kv-auth-input pl-9"
                    placeholder="For shipping labels (never shown in forum)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-phone" className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--site-ink)]">
                    <span>Phone</span>
                    <OptionalBadge />
                  </label>
                  <div className="relative">
                    <PhoneIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-muted)]" />
                    <input
                      {...register('phone')}
                      id="reg-phone"
                      type="tel"
                      autoComplete="tel"
                      className="kv-auth-input pl-9"
                      placeholder="+1 (555) 000-0000"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-company" className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--site-ink)]">
                    <span>Workshop / Club</span>
                    <OptionalBadge />
                  </label>
                  <div className="relative">
                    <BuildingOfficeIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-muted)]" />
                    <input
                      {...register('company')}
                      id="reg-company"
                      type="text"
                      className="kv-auth-input pl-9"
                      placeholder="Club or company"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Marketing Opt-In (Default UNCHECKED, compelling hobbyist copy) */}
        <label
          htmlFor="reg-marketing"
          className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 transition-colors ${
            marketingChecked
              ? 'border-[var(--site-ink)] bg-[#fff8e4]'
              : 'border-[#ead9b7] bg-[#fffcf4] hover:border-[var(--site-ink)]/50'
          }`}
        >
          <input
            {...register('marketing_opt_in')}
            id="reg-marketing"
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-2 border-[var(--site-ink)] text-[var(--site-primary)] focus:ring-[var(--site-primary)]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-[var(--site-ink)]">
              <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-[var(--site-primary)]" aria-hidden="true" />
              <span>Yes, send me new working-engine launches &amp; rare workshop drops</span>
              <OptionalBadge />
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--site-muted)]">
              Get early looks at the newest, coolest working V8, Stirling &amp; micro-turbine engines, standout collector builds, tuning guides, and member-only deals. No spam — unsubscribe in one click anytime.
            </p>
          </div>
        </label>

        {/* Terms & Privacy (Required, real routes) */}
        <div>
          <label htmlFor="reg-terms" className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--site-muted)]">
            <input
              {...register('terms')}
              id="reg-terms"
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-2 border-[var(--site-ink)] text-[var(--site-primary)] focus:ring-[var(--site-primary)]"
            />
            <span className="leading-relaxed">
              I agree to the{' '}
              <Link href="/terms" target="_blank" className="font-bold text-[var(--site-ink)] underline decoration-[var(--site-primary)] underline-offset-2 hover:text-[var(--site-primary)]">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/privacy" target="_blank" className="font-bold text-[var(--site-ink)] underline decoration-[var(--site-primary)] underline-offset-2 hover:text-[var(--site-primary)]">
                Privacy Policy
              </Link>
              <span className="text-[var(--site-primary)]"> *</span>
            </span>
          </label>
          {errors.terms && <p className="mt-1 text-xs font-semibold text-[var(--site-primary)]">{errors.terms.message}</p>}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading}
          className="pdp-action-btn pdp-action-btn--cart w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? 'Creating your account...' : 'Create free account'}
        </button>
      </form>
    </AuthShowcaseShell>
  );
}

function RegisterFormFallback() {
  return (
    <div className="kv-auth-shell flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--site-ink)] border-t-[var(--site-primary)]" />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Layout>
      <Suspense fallback={<RegisterFormFallback />}>
        <RegisterForm />
      </Suspense>
    </Layout>
  );
}
