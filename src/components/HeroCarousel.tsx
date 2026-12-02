'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HERO_SLIDES } from '@/data/heroSlides';

const AUTO_MS = 6500;

function jumpToCatalog(category?: string) {
  if (typeof window === 'undefined') return;
  if (category) {
    window.dispatchEvent(new CustomEvent('pixel-filter-category', { detail: category }));
  }
  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function HeroCarousel({ slides = HERO_SLIDES }: { slides?: typeof HERO_SLIDES }) {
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
  const stageBg = isDark ? 'bg-[#0a0a0a]' : 'bg-[#e8edf2] dark:bg-[#121a24]';
  const headlineClass = isDark ? 'text-white' : 'text-[#0f172a] dark:text-[#e7eef5]';
  const supportClass = isDark ? 'text-white/65' : 'text-[#64748b] dark:text-[#8a9eb0]';
  const kindClass = isDark ? 'text-white/45' : 'text-[#64748b]/90 dark:text-[#8a9eb0]';
  const outlineCta = isDark
    ? 'border-white/50 text-white hover:bg-white/8'
    : 'border-[#0284c7]/35 text-[#0284c7] hover:bg-[#0284c7]/05 dark:border-sky-400/40 dark:text-sky-300';
  const controlClass = isDark
    ? 'text-white/70 hover:text-white'
    : 'text-[#0f172a]/50 hover:text-[#0f172a] dark:text-white/55 dark:hover:text-white';

  const imageFocal =
    slide.id === 'iphone-duo'
      ? 'object-[center_38%]'
      : slide.id === 'macbook-pro-m6'
        ? 'object-[center_48%]'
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
      {/*
        Split stage on desktop (copy | product plane).
        Mobile stacks: copy → framed product → controls.
      */}
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 sm:min-h-[420px] sm:h-[min(50vh,540px)] sm:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] md:min-h-[460px] lg:min-h-[500px] lg:h-[min(52vh,560px)]">
        {/* Copy column */}
        <div className="relative z-10 flex flex-col px-5 pt-5 pb-2 text-center sm:justify-between sm:px-8 sm:py-12 sm:text-left md:px-10 md:py-14 lg:px-14 lg:py-16">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center sm:mx-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${slide.id}-copy`}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              >
                <p className={`text-[10px] font-medium uppercase tracking-[0.22em] sm:text-[11px] ${kindClass}`}>
                  {slide.kind}
                </p>
                <h2
                  className={`mt-2.5 font-display text-[1.85rem] font-semibold leading-[1.08] tracking-[-0.02em] text-balance sm:mt-3 sm:text-[2.05rem] md:text-[2.25rem] lg:text-[2.5rem] ${headlineClass}`}
                >
                  {slide.headline}
                </h2>
                <p
                  className={`mx-auto mt-3 max-w-[18.5rem] text-[13px] leading-relaxed sm:mx-0 sm:mt-3.5 sm:max-w-sm sm:text-[14px] md:text-[15px] ${supportClass}`}
                >
                  {slide.support}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-7 sm:justify-start sm:gap-3">
                  <button
                    type="button"
                    onClick={() => jumpToCatalog(slide.category)}
                    className="inline-flex min-h-10 items-center justify-center rounded-full sm:rounded-xl bg-[#0284c7] px-6 py-2.5 text-[13px] font-medium tracking-wide text-white transition-colors hover:bg-[#0369a1] cursor-pointer sm:min-h-11 sm:text-[14px]"
                  >
                    {slide.ctaLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToCatalog()}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full sm:rounded-xl border px-5 py-2.5 text-[13px] font-medium tracking-wide transition-colors cursor-pointer sm:min-h-11 sm:text-[14px] ${outlineCta}`}
                  >
                    Browse all
                    <ArrowDown className="h-3.5 w-3.5 opacity-70" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Desktop controls under copy */}
          {count > 1 && (
            <div className="mt-8 hidden items-center gap-2 sm:flex">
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

        {/* Product stage — full column on desktop, inset frame on mobile */}
        <div className="relative">
          <div
            className={`relative mx-auto mt-4 aspect-[5/4] w-[78%] max-w-[300px] overflow-hidden sm:mx-0 sm:mt-0 sm:aspect-auto sm:h-full sm:w-full sm:max-w-none ${stageBg}`}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-55 dark:opacity-30"
              style={{
                background:
                  'radial-gradient(ellipse 70% 55% at 50% 42%, rgba(255,255,255,0.35), transparent 70%)',
              }}
              aria-hidden
            />
            <AnimatePresence mode="sync" initial={false}>
              <motion.img
                key={`stage-${slide.id}`}
                src={slide.imageUrl}
                alt={slide.alt}
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
                transition={{ duration: reduceMotion ? 0.15 : 0.65, ease: [0.22, 1, 0.36, 1] }}
                className={`absolute inset-0 h-full w-full object-cover ${imageFocal}`}
                fetchPriority={index === 0 ? 'high' : 'auto'}
                draggable={false}
              />
            </AnimatePresence>
          </div>

          {/* Mobile controls */}
          {count > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 px-4 pb-5 sm:hidden">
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
    </section>
  );
}
