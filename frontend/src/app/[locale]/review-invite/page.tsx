import { Suspense } from 'react';
import type { Metadata } from 'next';
import ReviewInviteClient from '@/components/product/ReviewInviteClient';

export const metadata: Metadata = {
  title: 'Verified Buyer Review | Kavten',
  description: 'Share a verified review for your Kavten model engine order.',
  robots: { index: false, follow: false },
};

export default function ReviewInvitePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-12"><div className="h-40 animate-pulse rounded-2xl bg-slate-100" /></div>}>
      <ReviewInviteClient />
    </Suspense>
  );
}
