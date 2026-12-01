'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HERO_SLIDES, type HeroSlide } from '@/data/heroSlides';

const AUTO_MS = 6500;

function jumpToCatalog(category?: string) {
  if (typeof window === 'undefined') return;
  if (category) {
    window.dispatchEvent(new CustomEvent('pixel-filter-category', { detail: category }));
  }
  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function HeroCarousel({ slides = HERO_SLIDES }: { slides?: HeroSlide[] }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const slide = slides[index] ?? slides[0];

  const go = useCallback(
    (next: number) => {
      if (!count) return;
      setIndex(((next % count) + count) % count);
    },
    [count]
  );

  useEffect(() => {
    if (reduceMotion || paused || count < 2) return;
    const id = window.setInterval(() => go(index + 1), AUTO_MS);
    return () => window.clearInterval(id);
  }, [index, paused, reduceMotion, count, go]);

  if (!slide) return null;

  const isDark = slide.tone === 'dark';
  const sectionBg = isDark ? 'bg-[#050505]' : 'bg-mist dark:bg-[#0B1220]';
  const headlineClass = isDark ? 'text-white' : 'text-[#0f172a] dark:text-[#e7eef5]';
  const supportClass = isDark ? 'text-white/65' : 'text-[#64748b] dark:text-[#8a9eb0]';
  const kindClass = isDark ? 'text-white/45' : 'text-[#64748b]/90 dark:text-[#8a9eb0]';
  const outlineCta = isDark
    ? 'border-white/50 text-white hover:bg-white/8'
    : 'border-[#0284c7]/35 text-[#0284c7] hover:bg-[#0284c7]/05 dark:border-sky-400/40 dark:text-sky-300';
  const controlClass = isDark
    ? 'text-white/70 hover:text-white'
    : 'text-[#0f172a]/50 hover:text-[#0f172a] dark:text-white/55 dark:hover:text-white';
  const desktopOverlay = isDark
    ? 'bg-linear-to-r from-black/55 via-black/15 to-transparent'
    : 'bg-linear-to-r from-[#f4f6f8]/90 via-[#f4f6f8]/35 to-transparent';

  // Desktop crop: keep product denser on the right so wide screens don’t look stretched thin
  const imageFocal =
    slide.id === 'iphone-duo'
      ? 'object-[72%_36%]'
      : slide.id === 'macbook-pro-m6'
        ? 'object-[78%_48%]'
        : 'object-[70%_center]';

  return (
    <section
      className={`relative isolate w-full overflow-hidden ${sectionBg}`}
      aria-roledescription="carousel"
      aria-label="New and trending devices"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      {/* Desktop — edge-to-edge fill, capped height (no letterbox scale) */}
      <div className="pointer-events-none absolute inset-0 z-0 hidden sm:block overflow-hidden">
        <AnimatePresence mode="sync" initial={false}>
          <motion.img
            key={`desk-${slide.id}`}
            src={slide.imageUrl}
            alt=""
            aria-hidden
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.2 : 0.7, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute inset-0 h-full w-full object-cover ${imageFocal}`}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            draggable={false}
          />
        </AnimatePresence>
        <div className={`absolute inset-0 ${desktopOverlay}`} aria-hidden />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col sm:h-[min(48vh,520px)] sm:min-h-[420px] sm:justify-end">
        <div className="flex flex-col sm:pb-12 sm:pt-14 lg:pb-14">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${slide.id}-copy`}
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-xl px-5 pt-4 text-center sm:mx-0 sm:max-w-md sm:px-10 sm:pt-0 sm:text-left lg:px-14"
            >
              <p
                className={`text-[10px] font-medium uppercase tracking-[0.22em] sm:text-[11px] ${kindClass}`}
              >
                {slide.kind}
              </p>
              <h2
                className={`mt-2.5 font-display text-[1.85rem] font-semibold leading-[1.08] tracking-[-0.02em] text-balance sm:mt-3 sm:text-[2.1rem] lg:text-[2.35rem] ${headlineClass}`}
              >
                {slide.headline}
              </h2>
              <p
                className={`mx-auto mt-3 max-w-[18.5rem] text-[13px] leading-relaxed sm:mx-0 sm:mt-3.5 sm:max-w-sm sm:text-[14px] ${supportClass}`}
              >
                {slide.support}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 sm:justify-start sm:gap-3">
                <button
                  type="button"
                  onClick={() => jumpToCatalog(slide.category)}
                  className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#0284c7] px-6 py-2.5 text-[13px] font-medium tracking-wide text-white transition-colors hover:bg-[#0369a1] cursor-pointer sm:min-h-10 sm:text-[14px]"
                >
                  {slide.ctaLabel}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCatalog()}
                  className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-5 py-2.5 text-[13px] font-medium tracking-wide transition-colors cursor-pointer sm:min-h-10 sm:text-[14px] ${outlineCta}`}
                >
                  Browse all
                  <ArrowDown className="h-3.5 w-3.5 opacity-70" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Mobile — balanced product frame (not stamp-small, not edge-huge) */}
          <div className="relative mt-5 w-full sm:hidden">
            <div
              className={`relative mx-auto w-[78%] max-w-[300px] overflow-hidden ${
                isDark ? 'bg-[#050505]' : 'bg-mist dark:bg-[#0B1220]'
              } aspect-[5/4]`}
            >
              <AnimatePresence mode="sync" initial={false}>
                <motion.img
                  key={`mob-${slide.id}`}
                  src={slide.imageUrl}
                  alt={slide.alt}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0.15 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute inset-0 h-full w-full object-cover ${imageFocal}`}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  draggable={false}
                />
              </AnimatePresence>
            </div>

            {count > 1 && (
              <div className="mt-4 flex items-center justify-center gap-3 px-4">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => go(index - 1)}
                  className={`inline-flex h-8 w-8 items-center justify-center transition-colors cursor-pointer ${controlClass}`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Hero slides">
                  {slides.map((s, i) => {
                    const active = i === index;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Show ${s.headline}`}
                        onClick={() => go(i)}
                        className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                          active
                            ? isDark
                              ? 'w-5 bg-white'
                              : 'w-5 bg-[#0f172a]'
                            : isDark
                              ? 'w-1.5 bg-white/30'
                              : 'w-1.5 bg-black/18'
                        }`}
                      />
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => go(index + 1)}
                  className={`inline-flex h-8 w-8 items-center justify-center transition-colors cursor-pointer ${controlClass}`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {count > 1 && (
          <div className="absolute bottom-6 left-10 hidden items-center gap-2 sm:flex lg:left-14">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => go(index - 1)}
              className={`inline-flex h-9 w-9 items-center justify-center transition-colors cursor-pointer ${controlClass}`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2" role="tablist" aria-label="Hero slides">
              {slides.map((s, i) => {
                const active = i === index;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Show ${s.headline}`}
                    onClick={() => go(i)}
                    className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                      active
                        ? isDark
                          ? 'w-6 bg-white'
                          : 'w-6 bg-[#0f172a]'
                        : isDark
                          ? 'w-2 bg-white/30 hover:bg-white/50'
                          : 'w-2 bg-black/18 hover:bg-black/30'
                    }`}
                  />
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => go(index + 1)}
              className={`inline-flex h-9 w-9 items-center justify-center transition-colors cursor-pointer ${controlClass}`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
