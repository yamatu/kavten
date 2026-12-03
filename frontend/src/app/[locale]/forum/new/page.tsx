import type { Metadata } from 'next';
import { Suspense } from 'react';
import ForumComposer from '@/components/forum/ForumComposer';

export const metadata: Metadata = {
  title: 'Start a topic - Kavten Forum',
  robots: { index: false, follow: false },
};

export default function NewForumTopicPage() {
  return (
    <Suspense fallback={null}>
      <ForumComposer />
    </Suspense>
  );
}
