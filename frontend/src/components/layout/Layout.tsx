'use client';

import { ReactNode } from 'react';
import Header from './Header';
import Footer from './Footer';
import EngineParallaxBackdrop from './EngineParallaxBackdrop';
import WhatsAppButton from '../ui/WhatsAppButton';
import { CartSidebar } from '../cart/CartSidebar';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="site-public min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <EngineParallaxBackdrop />
      <Header />
      <main className="flex-1">
        {children}
      </main>
      <Footer />
      <WhatsAppButton />
      <CartSidebar />
    </div>
  );
}
