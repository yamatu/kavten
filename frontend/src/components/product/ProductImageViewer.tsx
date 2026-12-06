'use client';

import { useState, useRef, useEffect, useCallback, type PointerEvent, type TouchEvent } from 'react';
import Image from 'next/image';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { getProductImageUrlByIndex } from '@/lib/utils';
import type { ProductImage } from '@/types';

interface ProductImageViewerProps {
  images: Array<string | ProductImage>;
  productName: string;
  selectedImageIndex: number;
  onImageChange: (index: number) => void;
  fallbackImage?: string;
  productSku?: string;
  categoryName?: string;
}

// Zoom only kicks in when the mouse is inside this central box (percent of the
// panel). The left/right strips hold the prev/next arrows, so moving towards
// them no longer magnifies the picture.
const ZOOM_SCALE = 1.6;
const ZOOM_X_MIN = 20;
const ZOOM_X_MAX = 80;
const ZOOM_Y_MIN = 10;
const ZOOM_Y_MAX = 90;

function getImageAlt(productName: string, productSku?: string, categoryName?: string, index: number = 0): string {
  const sku = productSku || '';
  const cat = categoryName || 'Model Engine Part';
  switch (index) {
    case 0:
      return `${sku} ${productName} - Product View | Kavten`.trim();
    case 1:
      return `${sku} ${productName} - Detail View | ${cat}`.trim();
    default:
      return `${sku} ${productName} - View ${index + 1} | Model Engine Part`.trim();
  }
}

export default function ProductImageViewer({
  images,
  productName,
  selectedImageIndex,
  onImageChange,
  fallbackImage,
  productSku,
  categoryName
}: ProductImageViewerProps) {
  const [isZooming, setIsZooming] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 50, y: 50 });
  const [thumbScroll, setThumbScroll] = useState({ ratio: 0, thumbWidthPct: 100, scrollable: false });
  const imageRef = useRef<HTMLDivElement>(null);
  const thumbStripRef = useRef<HTMLDivElement>(null);
  const thumbButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentImage = images.length > 0
    ? getProductImageUrlByIndex(images, selectedImageIndex)
    : (fallbackImage || '/images/default-product.svg');

  const syncThumbProgress = useCallback(() => {
    const el = thumbStripRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setThumbScroll({ ratio: 0, thumbWidthPct: 100, scrollable: false });
      return;
    }
    const visibleRatio = Math.max(0.22, Math.min(0.85, el.clientWidth / el.scrollWidth));
    const progress = Math.max(0, Math.min(1, el.scrollLeft / maxScroll));
    setThumbScroll({
      ratio: progress,
      thumbWidthPct: visibleRatio * 100,
      scrollable: true,
    });
  }, []);

  useEffect(() => {
    syncThumbProgress();
    window.addEventListener('resize', syncThumbProgress);
    return () => window.removeEventListener('resize', syncThumbProgress);
  }, [images.length, syncThumbProgress]);

  useEffect(() => {
    const activeBtn = thumbButtonRefs.current[selectedImageIndex];
    const strip = thumbStripRef.current;
    if (!activeBtn || !strip) return;
    if (strip.scrollWidth > strip.clientWidth + 2) {
      const targetLeft = activeBtn.offsetLeft - strip.clientWidth / 2 + activeBtn.clientWidth / 2;
      strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [selectedImageIndex]);

  // Hover zoom is mouse-only: on touch screens a tap fired mouseenter and left
  // the image stuck zoomed with nothing to move it.
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !imageRef.current) return;

    // Hovering an arrow button never zooms.
    if ((e.target as HTMLElement).closest('button')) {
      if (isZooming) setIsZooming(false);
      return;
    }

    const rect = imageRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const inZone = x >= ZOOM_X_MIN && x <= ZOOM_X_MAX && y >= ZOOM_Y_MIN && y <= ZOOM_Y_MAX;

    if (inZone) {
      // Map the zone onto 0-100% so the whole picture is still reachable.
      const ox = ((x - ZOOM_X_MIN) / (ZOOM_X_MAX - ZOOM_X_MIN)) * 100;
      const oy = ((y - ZOOM_Y_MIN) / (ZOOM_Y_MAX - ZOOM_Y_MIN)) * 100;
      setMousePosition({ x: ox, y: oy });
    }
    if (inZone !== isZooming) setIsZooming(inZone);
  };

  const handlePointerLeave = () => {
    setIsZooming(false);
  };

  const handleImageChange = (direction: 'prev' | 'next') => {
    if (!images.length) return;
    setIsZooming(false);

    if (direction === 'prev') {
      const newIndex = selectedImageIndex === 0 ? images.length - 1 : selectedImageIndex - 1;
      onImageChange(newIndex);
    } else {
      const newIndex = selectedImageIndex === images.length - 1 ? 0 : selectedImageIndex + 1;
      onImageChange(newIndex);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (images.length <= 1 || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      handleImageChange(dx < 0 ? 'next' : 'prev');
    }
  };

  const indicatorWidthPct = thumbScroll.scrollable
    ? thumbScroll.thumbWidthPct
    : images.length > 0
      ? Math.max(20, 100 / images.length)
      : 100;
  const indicatorLeftPct = thumbScroll.scrollable
    ? thumbScroll.ratio * (100 - indicatorWidthPct)
    : images.length > 1
      ? (selectedImageIndex / (images.length - 1)) * (100 - indicatorWidthPct)
      : 0;

  return (
    <div className="flex flex-col-reverse">
      {/* Image Thumbnails */}
      {images.length > 1 && (
        <div className="mx-auto mt-4 w-full max-w-2xl sm:mt-6 lg:max-w-none">
          {/* Generous padding prevents active border/shadow clipping inside overflow-x scroll,
              and hides the raw native scrollbar so our spaced progress bar sits cleanly below. */}
          <div
            ref={thumbStripRef}
            onScroll={syncThumbProgress}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:p-0"
          >
            {images.map((_image, index: number) => {
              const active = index === selectedImageIndex;
              return (
                <button
                  key={index}
                  ref={(el) => {
                    thumbButtonRefs.current[index] = el;
                  }}
                  type="button"
                  onClick={() => onImageChange(index)}
                  aria-current={active ? 'true' : undefined}
                  className={`pdp-thumb relative h-[72px] w-[72px] shrink-0 snap-start rounded-[12px] bg-white transition-all duration-150 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-primary)] sm:h-24 sm:w-auto sm:rounded-[14px] ${
                    active
                      ? 'border-2 border-[var(--site-ink)] shadow-[0_3px_0_0_var(--site-ink)] -translate-y-0.5'
                      : 'border border-[#dfd2be] opacity-85 hover:opacity-100 hover:border-[var(--site-ink)]/50'
                  }`}
                >
                  <span className="sr-only">Image {index + 1}</span>
                  <span className="relative block h-full w-full overflow-hidden rounded-[10px] sm:rounded-[12px]">
                    <Image
                      src={getProductImageUrlByIndex(images, index)}
                      alt={getImageAlt(productName, productSku, categoryName, index)}
                      fill
                      sizes="(max-width: 640px) 80px, (max-width: 1024px) 25vw, 180px"
                      className="object-contain object-center p-1.5"
                      loading="lazy"
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dedicated spaced progress bar on mobile so thumbnails never collide with a scrollbar */}
          <div className="mt-2.5 px-1 sm:hidden" aria-hidden="true">
            <div className="relative h-1 w-full overflow-hidden rounded-full bg-[#e6dac6]">
              <div
                className="absolute inset-y-0 rounded-full bg-[var(--site-ink)] transition-[left,width] duration-150 ease-out"
                style={{
                  width: `${indicatorWidthPct}%`,
                  left: `${indicatorLeftPct}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Image with Hover Zoom (central zone only) & Mobile Touch Swipe */}
      <div className="w-full aspect-w-1 aspect-h-1">
        <div
          ref={imageRef}
          className={`site-detail-panel relative h-72 overflow-hidden min-[400px]:h-80 sm:h-[500px] ${
            isZooming ? 'sm:cursor-zoom-out' : ''
          }`}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <Image
            src={currentImage}
            alt={getImageAlt(productName, productSku, categoryName, selectedImageIndex)}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 50vw"
            className="object-contain object-center p-3 transition-transform duration-300 ease-out sm:p-5"
            style={{
              transform: isZooming ? `scale(${ZOOM_SCALE})` : 'scale(1)',
              transformOrigin: `${mousePosition.x}% ${mousePosition.y}%`
            }}
            priority
          />

          {/* Image Navigation */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => handleImageChange('prev')}
                aria-label="Previous image"
                className="pdp-arrow absolute left-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#e2d5c1] bg-white/95 shadow-md active:scale-95 sm:left-4 sm:h-10 sm:w-10 sm:rounded-md sm:border-slate-200 sm:bg-white/90 sm:shadow-lg hover:bg-white"
              >
                <ChevronLeftIcon className="h-5 w-5 text-slate-700" />
              </button>
              <button
                type="button"
                onClick={() => handleImageChange('next')}
                aria-label="Next image"
                className="pdp-arrow absolute right-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#e2d5c1] bg-white/95 shadow-md active:scale-95 sm:right-4 sm:h-10 sm:w-10 sm:rounded-md sm:border-slate-200 sm:bg-white/90 sm:shadow-lg hover:bg-white"
              >
                <ChevronRightIcon className="h-5 w-5 text-slate-700" />
              </button>
              <span className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-[var(--site-ink)]/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-sm sm:hidden">
                {selectedImageIndex + 1} / {images.length}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
