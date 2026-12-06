'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { toast } from 'react-hot-toast';
import {
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  MapPinIcon,
} from '@heroicons/react/24/outline';
import AccountShell from '@/components/account/AccountShell';
import { getErrorMessage } from '@/lib/errors';
import { useCustomer } from '@/store/customer.store';
import { CustomerService } from '@/services/customer.service';

const profileSchema = yup.object({
  full_name: yup.string().trim().required('Full name is required').max(120),
  phone: yup.string().defined().default('').max(40),
  company: yup.string().defined().default('').max(120),
  address: yup.string().defined().default('').max(500),
  city: yup.string().defined().default('').max(100),
  state: yup.string().defined().default('').max(100),
  country: yup.string().defined().default('').max(100),
  postal_code: yup.string().defined().default('').max(24),
  marketing_opt_in: yup.boolean().defined().default(false),
});

const passwordSchema = yup.object({
  old_password: yup.string().required('Current password is required'),
  new_password: yup.string().min(6, 'Password must be at least 6 characters').max(128).required('New password is required'),
  confirm_password: yup
    .string()
    .oneOf([yup.ref('new_password')], 'Passwords must match')
    .required('Please confirm your new password'),
});

type ProfileForm = yup.InferType<typeof profileSchema>;
type PasswordForm = yup.InferType<typeof passwordSchema>;

const inputClass =
  'mt-1.5 block w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3.5 py-2.5 text-sm text-[var(--site-ink)] placeholder:text-[var(--site-muted)]/60 focus:border-[var(--site-ink)] focus:bg-white focus:outline-none';

export default function AccountProfilePage() {
  const { customer, updateCustomer } = useCustomer();

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const defaults = useMemo<ProfileForm>(
    () => ({
      full_name: customer?.full_name || '',
      phone: customer?.phone || '',
      company: customer?.company || '',
      address: customer?.address || '',
      city: customer?.city || '',
      state: customer?.state || '',
      country: customer?.country || '',
      postal_code: customer?.postal_code || '',
      marketing_opt_in: Boolean(customer?.marketing_opt_in),
    }),
    [customer],
  );

  const profileForm = useForm<ProfileForm>({
    resolver: yupResolver(profileSchema),
    defaultValues: defaults,
  });

  useEffect(() => {
    profileForm.reset(defaults);
  }, [defaults, profileForm]);

  const passwordForm = useForm<PasswordForm>({
    resolver: yupResolver(passwordSchema),
    defaultValues: {
      old_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  const onSaveProfile = async (data: ProfileForm) => {
    setSavingProfile(true);
    try {
      const updated = await CustomerService.updateProfile(data);
      updateCustomer(updated);
      toast.success('Profile settings saved');
    } catch (e: unknown) {
      toast.error(getErrorMessage(e, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (data: PasswordForm) => {
    setSavingPassword(true);
    try {
      await CustomerService.changePassword({
        old_password: data.old_password,
        new_password: data.new_password,
      });
      passwordForm.reset({ old_password: '', new_password: '', confirm_password: '' });
      toast.success('Password updated');
    } catch (e: unknown) {
      toast.error(getErrorMessage(e, 'Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <AccountShell
      active="profile"
      title="Account Settings"
      subtitle="Manage your contact details, default shipping address, email updates, and password."
    >
      <div className="space-y-6">
        {/* Profile & Saved Shipping Address */}
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)] sm:p-6">
          <div className="flex items-center gap-2.5 border-b border-[#f1e8d9] pb-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#fdf1ee] text-[var(--site-primary)]">
              <MapPinIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">
                Personal Info &amp; Shipping Address
              </h3>
              <p className="text-xs text-[var(--site-muted)]">
                Pre-fills your contact details on future orders
              </p>
            </div>
          </div>

          <form className="mt-5 space-y-4" onSubmit={profileForm.handleSubmit(onSaveProfile)}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Full Name</label>
                <input {...profileForm.register('full_name')} className={inputClass} />
                {profileForm.formState.errors.full_name ? (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {profileForm.formState.errors.full_name.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Email Address</label>
                <input
                  value={customer?.email || ''}
                  disabled
                  className="mt-1.5 block w-full cursor-not-allowed rounded-[11px] border border-[#ebe1d1] bg-[#f5efe4] px-3.5 py-2.5 text-sm text-[var(--site-muted)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Phone</label>
                <input {...profileForm.register('phone')} placeholder="+1 555 010 2020" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">
                  Company / Workshop <span className="font-normal text-[var(--site-muted)]">(optional)</span>
                </label>
                <input {...profileForm.register('company')} placeholder="Optional" className={inputClass} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--site-ink)]">Street Address</label>
              <textarea
                rows={2}
                {...profileForm.register('address')}
                placeholder="Street address, apartment, suite"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">City</label>
                <input {...profileForm.register('city')} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">State / Province</label>
                <input {...profileForm.register('state')} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Postal Code</label>
                <input {...profileForm.register('postal_code')} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Country</label>
                <input {...profileForm.register('country')} placeholder="e.g., United States" className={inputClass} />
              </div>
            </div>

            {/* Email Newsletter Preference */}
            <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-[#ebe1d1] bg-[#fdfaf5] p-3.5">
              <input
                type="checkbox"
                {...profileForm.register('marketing_opt_in')}
                className="mt-0.5 h-4 w-4 rounded border-[#cfc0a8] text-[var(--site-primary)] focus:ring-[var(--site-primary)]"
              />
              <span className="text-xs leading-relaxed text-[var(--site-muted)]">
                <strong className="block text-[var(--site-ink)]">New engine releases &amp; workshop guides</strong>
                Receive occasional announcements on new model engine kits, restocks, and technical guides. Order confirmations and manuals are always sent regardless.
              </span>
            </label>

            <div className="flex justify-end border-t border-[#f1e8d9] pt-4">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center rounded-[11px] bg-[var(--site-primary)] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--site-primary-strong)] disabled:opacity-60 sm:text-sm"
              >
                {savingProfile ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Password & Security */}
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)] sm:p-6">
          <div className="flex items-center gap-2.5 border-b border-[#f1e8d9] pb-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#f1f6fa] text-sky-700">
              <KeyIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">
                Password &amp; Security
              </h3>
              <p className="text-xs text-[var(--site-muted)]">
                Use at least 6 characters with a mix of letters and numbers
              </p>
            </div>
          </div>

          <form className="mt-5 space-y-4" onSubmit={passwordForm.handleSubmit(onChangePassword)}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Current Password</label>
                <div className="relative">
                  <input
                    type={showOldPw ? 'text' : 'password'}
                    {...passwordForm.register('old_password')}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPw((v) => !v)}
                    aria-label="Toggle current password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
                  >
                    {showOldPw ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                  </button>
                </div>
                {passwordForm.formState.errors.old_password ? (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {passwordForm.formState.errors.old_password.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    {...passwordForm.register('new_password')}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label="Toggle new password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--site-muted)] hover:text-[var(--site-ink)]"
                  >
                    {showNewPw ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                  </button>
                </div>
                {passwordForm.formState.errors.new_password ? (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {passwordForm.formState.errors.new_password.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--site-ink)]">Confirm New Password</label>
                <input
                  type={showNewPw ? 'text' : 'password'}
                  {...passwordForm.register('confirm_password')}
                  className={inputClass}
                />
                {passwordForm.formState.errors.confirm_password ? (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {passwordForm.formState.errors.confirm_password.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end border-t border-[#f1e8d9] pt-4">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center rounded-[11px] bg-[var(--site-ink)] px-5 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[var(--site-primary)] disabled:opacity-60 sm:text-sm"
              >
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </AccountShell>
  );
}
