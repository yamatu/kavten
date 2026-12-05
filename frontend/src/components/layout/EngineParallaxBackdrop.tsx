'use client';

import { useEffect, useRef } from 'react';

// Rendered tile sizes must match `.kv-engine-bg-{near,far}` in globals.css.
// LCM(680, 560) = 9520px, so the two planes feel organically scattered.
const NEAR_TILE = 680;
const FAR_TILE = 560;

// Two gentle parallax planes gliding noticeably slower than page scroll.
const NEAR_SPEED = 0.28;
const FAR_SPEED = 0.14;

// Subtle easing turns stepped mouse-wheel ticks into a silky glide, and the
// rAF loop halts completely once settled so idle CPU usage stays at 0%.
const LERP = 0.18;
const EPSILON = 0.25;

function positiveMod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

export default function EngineParallaxBackdrop() {
  const farRef = useRef<HTMLDivElement>(null);
  const nearRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const farEl = farRef.current;
    const nearEl = nearRef.current;
    if (!farEl || !nearEl) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    let rafId = 0;
    let currentY = window.scrollY || window.pageYOffset || 0;
    let targetY = currentY;

    const paint = (y: number) => {
      const nearOffset = -positiveMod(y * NEAR_SPEED, NEAR_TILE);
      const farOffset = -positiveMod(y * FAR_SPEED, FAR_TILE);
      nearEl.style.transform = `translate3d(0, ${nearOffset.toFixed(2)}px, 0)`;
      farEl.style.transform = `translate3d(0, ${farOffset.toFixed(2)}px, 0)`;
    };

    const tick = () => {
      const diff = targetY - currentY;
      if (Math.abs(diff) <= EPSILON) {
        currentY = targetY;
        paint(currentY);
        rafId = 0;
        return;
      }
      currentY += diff * LERP;
      paint(currentY);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      targetY = window.scrollY || window.pageYOffset || 0;
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        nearEl.style.transform = 'translate3d(0, 0, 0)';
        farEl.style.transform = 'translate3d(0, 0, 0)';
        window.removeEventListener('scroll', onScroll);
      } else {
        currentY = window.scrollY || window.pageYOffset || 0;
        targetY = currentY;
        paint(currentY);
        window.addEventListener('scroll', onScroll, { passive: true });
      }
    };

    paint(currentY);
    window.addEventListener('scroll', onScroll, { passive: true });
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div className="kv-engine-bg" aria-hidden="true">
      <div ref={farRef} className="kv-engine-bg-layer kv-engine-bg-far" />
      <div ref={nearRef} className="kv-engine-bg-layer kv-engine-bg-near" />
    </div>
  );
}
