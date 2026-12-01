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
  const sectionBg = isDark ? 'bg-[#000000]' : 'bg-mist dark:bg-[#0B1220]';
  const headlineClass = isDark ? 'text-white' : 'text-[#0f172a] dark:text-[#e7eef5]';
  const supportClass = isDark ? 'text-white/70' : 'text-[#64748b] dark:text-[#8a9eb0]';
  const kindClass = isDark ? 'text-white/50' : 'text-[#64748b] dark:text-[#8a9eb0]';
  const outlineCta = isDark
    ? 'border-white/70 text-white hover:bg-white/10'
    : 'border-[#0284c7]/40 text-[#0284c7] hover:bg-[#0284c7]/06 dark:border-sky-400/50 dark:text-sky-300';
  const controlClass = isDark
    ? 'text-white/80 hover:text-white'
    : 'text-[#0f172a]/55 hover:text-[#0f172a] dark:text-white/60 dark:hover:text-white';
  const desktopOverlay = isDark
    ? 'bg-linear-to-t from-black/70 via-black/15 to-transparent'
    : 'bg-linear-to-t from-[#f4f6f8]/80 via-transparent to-transparent';

  /** Keep product subject smaller in frame — cover crops too aggressively at full size. */
  const desktopFocal =
    slide.id === 'iphone-duo'
      ? 'object-[center_32%]'
      : slide.id === 'macbook-pro-m6'
        ? 'object-[center_55%]'
        : 'object-center';

  const mobileFocal =
    slide.id === 'iphone-duo'
      ? 'object-[center_42%]'
      : slide.id === 'macbook-pro-m6'
        ? 'object-[center_50%]'
        : 'object-center';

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
      {/* Desktop: scaled-down product plane so the device doesn’t dominate the viewport */}
      <div className="pointer-events-none absolute inset-0 z-0 hidden sm:block">
        <div className="absolute inset-0 flex items-end justify-center sm:items-center lg:justify-end lg:pr-[4%]">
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
              className={`h-[72%] max-h-[480px] w-auto max-w-[min(52vw,640px)] object-contain ${desktopFocal} lg:h-[76%] lg:max-h-[520px]`}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              draggable={false}
            />
          </AnimatePresence>
        </div>
        <div className={`absolute inset-0 ${desktopOverlay}`} aria-hidden />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col sm:min-h-[48vh] lg:min-h-[52vh] sm:justify-end">
        <div className="flex flex-col sm:pb-14 sm:pt-16 lg:pb-16">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${slide.id}-copy`}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-xl px-4 pt-3 text-center sm:mx-0 sm:max-w-2xl sm:px-10 sm:pt-0 sm:text-left lg:px-16"
            >
              {/* Brand lives in the header — keep hero focused on the product */}
              <p
                className={`text-[10px] font-medium uppercase tracking-[0.16em] sm:text-xs sm:tracking-[0.18em] ${kindClass}`}
              >
                {slide.kind}
              </p>
              <h2
                className={`mt-1.5 font-display text-[1.75rem] font-semibold leading-[1.12] text-balance sm:mt-2 sm:text-3xl md:text-4xl ${headlineClass}`}
              >
                {slide.headline}
              </h2>
              <p
                className={`mx-auto mt-2 max-w-[20rem] text-[13px] leading-snug sm:mx-0 sm:mt-3 sm:max-w-md sm:text-[15px] sm:leading-relaxed ${supportClass}`}
              >
                {slide.support}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:mt-7 sm:justify-start sm:gap-3">
                <button
                  type="button"
                  onClick={() => jumpToCatalog(slide.category)}
                  className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[#0284c7] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#0ea5e9] cursor-pointer sm:min-h-10 sm:text-[14px]"
                >
                  {slide.ctaLabel}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCatalog()}
                  className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-5 py-2 text-[13px] font-medium transition-colors cursor-pointer sm:min-h-10 sm:text-[14px] ${outlineCta}`}
                >
                  Browse all
                  <ArrowDown className="h-3.5 w-3.5 opacity-80" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="relative mt-3 w-full sm:hidden">
            <div
              className={`relative mx-auto w-[68%] max-w-[260px] overflow-hidden rounded-xl ${
                isDark ? 'bg-black' : 'bg-mist dark:bg-[#0B1220]'
              } aspect-[4/3]`}
            >
              <AnimatePresence mode="sync" initial={false}>
                <motion.img
                  key={`mob-${slide.id}`}
                  src={slide.imageUrl}
                  alt={slide.alt}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0.15 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute inset-0 h-full w-full object-cover ${mobileFocal}`}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  draggable={false}
                />
              </AnimatePresence>
            </div>

            {count > 1 && (
              <div className="mt-3 flex items-center justify-center gap-3 px-4">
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
                        className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                          active
                            ? isDark
                              ? 'w-5 bg-white'
                              : 'w-5 bg-[#0f172a]'
                            : isDark
                              ? 'w-1.5 bg-white/35'
                              : 'w-1.5 bg-black/20'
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
          <div className="absolute bottom-8 left-10 hidden items-center gap-2 sm:flex lg:left-16">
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
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      active
                        ? isDark
                          ? 'w-6 bg-white'
                          : 'w-6 bg-[#0f172a]'
                        : isDark
                          ? 'w-2 bg-white/35 hover:bg-white/55'
                          : 'w-2 bg-black/20 hover:bg-black/35'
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
