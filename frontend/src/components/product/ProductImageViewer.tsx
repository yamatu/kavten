'use client';

import { useState, useRef, type PointerEvent } from 'react';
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
  const imageRef = useRef<HTMLDivElement>(null);

  const currentImage = images.length > 0
    ? getProductImageUrlByIndex(images, selectedImageIndex)
    : (fallbackImage || '/images/default-product.svg');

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

  return (
    <div className="flex flex-col-reverse">
      {/* Image Thumbnails */}
      {images.length > 1 && (
        <div className="mx-auto mt-3 w-full max-w-2xl sm:mt-6 lg:max-w-none">
          <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:gap-6 sm:overflow-visible sm:pb-0">
            {images.map((_image, index: number) => (
              <button
                key={index}
                onClick={() => onImageChange(index)}
                className={`pdp-thumb relative h-16 w-16 shrink-0 bg-white rounded-md sm:h-24 sm:w-auto flex items-center justify-center text-sm font-medium uppercase text-slate-900 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-primary)] ${
                  index === selectedImageIndex ? 'ring-2 ring-[var(--site-ink)]' : 'ring-1 ring-[var(--site-line)]'
                }`}
              >
                <span className="sr-only">Image {index + 1}</span>
                <span className="absolute inset-0 rounded-md overflow-hidden">
                  <Image
                    src={getProductImageUrlByIndex(images, index)}
                    alt={getImageAlt(productName, productSku, categoryName, index)}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    className="object-contain object-center p-1"
                    loading="lazy"
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Image with Hover Zoom (central zone only) */}
      <div className="w-full aspect-w-1 aspect-h-1">
        <div
          ref={imageRef}
          className={`site-detail-panel relative h-72 overflow-hidden min-[400px]:h-80 sm:h-[500px] ${
            isZooming ? 'sm:cursor-zoom-out' : ''
          }`}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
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
                onClick={() => handleImageChange('prev')}
                aria-label="Previous image"
                className="absolute left-2 sm:left-4 top-1/2 z-10 transform -translate-y-1/2 pdp-arrow rounded-md border border-slate-200 bg-white/90 p-1.5 shadow-lg sm:p-2 hover:bg-white"
              >
                <ChevronLeftIcon className="h-5 w-5 text-slate-600" />
              </button>
              <button
                onClick={() => handleImageChange('next')}
                aria-label="Next image"
                className="absolute right-2 sm:right-4 top-1/2 z-10 transform -translate-y-1/2 pdp-arrow rounded-md border border-slate-200 bg-white/90 p-1.5 shadow-lg sm:p-2 hover:bg-white"
              >
                <ChevronRightIcon className="h-5 w-5 text-slate-600" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
