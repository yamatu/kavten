'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { useCustomer, useCustomerStore } from '@/store/customer.store';
import { CustomerService } from '@/services/customer.service';
import { authUtils } from '@/lib/api';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import Layout from '@/components/layout/Layout';
import AuthShowcaseShell, { sanitizeReturnUrl } from '@/components/auth/AuthShowcaseShell';
import {
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';

const loginSchema = yup.object({
  email: yup.string().trim().email('Please enter a valid email address').required('Email is required'),
  password: yup.string().required('Password is required'),
});

type LoginFormData = yup.InferType<typeof loginSchema>;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = sanitizeReturnUrl(searchParams.get('returnUrl'), '/account');
  const [showPassword, setShowPassword] = useState(false);

  const { login, isLoading, isAuthenticated } = useCustomer();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: yupResolver(loginSchema),
  });

  // Handle Google OAuth callback redirect (?google_auth=success or ?google_error=...)
  useEffect(() => {
    const gAuth = searchParams.get('google_auth');
    const gErr = searchParams.get('google_error');
    if (gErr) {
      const errMap: Record<string, string> = {
        access_denied: 'Google sign-in was cancelled.',
        email_not_verified: 'Your Google email address is not verified.',
        account_inactive: 'This account is inactive. Please contact service@kavten.com.',
        not_configured: 'Google sign-in is not enabled yet.',
      };
      toast.error(errMap[gErr] || 'Google sign-in failed. Please try again.');
      return;
    }
    if (gAuth === 'success') {
      void CustomerService.getProfile()
        .then((cust) => {
          authUtils.setCustomerToken('oauth');
          useCustomerStore.setState({
            customer: cust,
            token: null,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
          toast.success('Signed in with Google!');
          router.replace(returnUrl);
        })
        .catch(() => {
          toast.error('Could not complete Google sign-in session. Please try again.');
        });
    }
  }, [searchParams, router, returnUrl]);

  useEffect(() => {
    if (isAuthenticated && searchParams.get('google_auth') !== 'success') {
      router.push(returnUrl);
    }
  }, [isAuthenticated, router, returnUrl, searchParams]);

  const onSubmit = async (data: LoginFormData) => {
    try {
      await login({
        email: data.email.trim().toLowerCase(),
        password: data.password,
      });
      toast.success('Welcome back!');
      router.push(returnUrl);
    } catch (error: any) {
      toast.error(error.message || 'Invalid email or password');
    }
  };

  const registerHref = returnUrl !== '/account' ? `/register?returnUrl=${encodeURIComponent(returnUrl)}` : '/register';
  const forgotHref = returnUrl !== '/account' ? `/forgot-password?returnUrl=${encodeURIComponent(returnUrl)}` : '/forgot-password';

  return (
    <AuthShowcaseShell
      mode="login"
      kicker="Kavten Community & Orders"
      title="Welcome back to the Kavten workshop."
      subtitle="Sign in to join engine discussions, share your builds, and track worldwide orders in one clean space."
      returnUrl={returnUrl}
    >
      <div>
        <h2 className="kv-display text-2xl font-extrabold text-[var(--site-ink)]">Sign in to your account</h2>
        <p className="mt-1.5 text-sm text-[var(--site-muted)]">
          New to Kavten?{' '}
          <Link href={registerHref} className="font-bold text-[var(--site-primary)] hover:underline">
            Create a free account
          </Link>
        </p>
      </div>

      <div className="mt-5">
        <GoogleSignInButton returnUrl={returnUrl} label="Continue with Google" />
      </div>

      <form className="mt-5 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Email */}
        <div>
          <label htmlFor="login-email" className="mb-1.5 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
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
              id="login-email"
              type="email"
              autoComplete="email"
              className="kv-auth-input pl-10"
              placeholder="builder@example.com"
            />
          </div>
          {errors.email && <p className="mt-1.5 text-xs font-semibold text-[var(--site-primary)]">{errors.email.message}</p>}
        </div>

        {/* Password */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
              Password <span className="text-[var(--site-primary)]">*</span>
            </label>
            <Link href={forgotHref} className="text-xs font-bold text-[var(--site-primary)] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <LockClosedIcon className="h-4.5 w-4.5 text-[var(--site-muted)]" aria-hidden="true" />
            </div>
            <input
              {...register('password')}
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="kv-auth-input pl-10 pr-10"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
            >
              {showPassword ? <EyeSlashIcon className="h-4.5 w-4.5" /> : <EyeIcon className="h-4.5 w-4.5" />}
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-xs font-semibold text-[var(--site-primary)]">{errors.password.message}</p>}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="pdp-action-btn pdp-action-btn--cart w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      {/* Balanced quick-access footer for visitors */}
      <div className="mt-7 border-t border-dashed border-[#e5d9c7] pt-5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-muted)]">
          Quick workshop shortcuts
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <Link
            href="/track-order"
            className="kv-auth-shortcut flex items-center justify-center gap-1.5 rounded-xl border border-[#dfd2be] bg-[var(--site-cream)]/80 px-3 py-2.5 text-xs font-bold text-[var(--site-ink)]"
          >
            <TruckIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
            <span>Track Order</span>
          </Link>
          <Link
            href="/forum"
            className="kv-auth-shortcut flex items-center justify-center gap-1.5 rounded-xl border border-[#dfd2be] bg-[var(--site-cream)]/80 px-3 py-2.5 text-xs font-bold text-[var(--site-ink)]"
          >
            <ChatBubbleLeftRightIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
            <span>Community</span>
          </Link>
        </div>
      </div>
    </AuthShowcaseShell>
  );
}

function LoginFormFallback() {
  return (
    <div className="kv-auth-shell flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--site-ink)] border-t-[var(--site-primary)]" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Layout>
      <Suspense fallback={<LoginFormFallback />}>
        <LoginForm />
      </Suspense>
    </Layout>
  );
}
