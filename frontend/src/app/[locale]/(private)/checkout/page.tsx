'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Layout from '@/components/layout/Layout';
import { useCustomer } from '@/store/customer.store';

export interface CheckoutFormData {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  shipping_country: string;
  billing_address: string;
  notes: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { isAuthenticated, hasHydrated } = useCustomer();

  useEffect(() => {
    if (!hasHydrated) return;
    if (isAuthenticated) {
      router.replace('/checkout/guest');
    } else {
      router.replace('/login?returnUrl=/checkout/guest');
    }
  }, [hasHydrated, isAuthenticated, router]);

  return (
    <Layout>
      <div className="site-page-shell flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#e5d9c6] border-t-[var(--site-primary)]" />
          <p className="text-sm font-medium text-slate-600">Opening secure checkout…</p>
        </div>
      </div>
    </Layout>
  );
}
