'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, ShoppingCart, Star, MapPin, ChevronLeft, ChevronRight, Share2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GroceryItem } from '@/types';
import ProductImage from '@/components/ProductImage';
import { resolveProductGallery } from '@/lib/productGallery';
import {
  MOBILE_STORAGE_OPTIONS,
  isSmartphoneCategory,
  mobileStoragePrice,
} from '@/data/mobileOptions';
import {
  LAPTOP_MEMORY_OPTIONS,
  LAPTOP_STORAGE_OPTIONS,
  formatLaptopConfig,
  isLaptopCategory,
  laptopConfigPrice,
  laptopSizeOptions,
  type LaptopMemory,
} from '@/data/laptopOptions';
import {
  formatTabletConfig,
  isConfigurableIpad,
  isTabletCategory,
  tabletConfigPrice,
  tabletSizeOptions,
  tabletStorageOptions,
} from '@/data/tabletOptions';

interface ProductDetailsModalProps {
  item: GroceryItem | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (
    item: GroceryItem,
    qty: number,
    isSub: boolean,
    freq?: 'weekly' | 'biweekly' | 'monthly',
    selectedColor?: string,
    selectedStorage?: string
  ) => boolean | void;
  onAddToast: (title: string, msg: string, type: 'success' | 'warning' | 'info') => void;
}

const chipClass = (selected: boolean) =>
  `min-h-10 md:min-h-11 rounded-xl px-3.5 md:px-4 py-2 text-xs md:text-[13px] font-medium border transition-colors cursor-pointer ${
    selected
      ? 'border-[#0284c7] bg-[#0284c7]/[0.08] text-[#0f172a] dark:bg-[#0284c7]/20 dark:text-[#e7eef5]'
      : 'border-black/[0.08] dark:border-white/12 text-[#475569] dark:text-[#94a3b8] hover:border-[#0284c7]/35 hover:text-[#0f172a] dark:hover:text-[#e7eef5]'
  }`;

const sectionLabelClass =
  'text-[11px] font-medium uppercase tracking-[0.14em] text-[#94a3b8] dark:text-[#64748b] mb-2.5';

export default function ProductDetailsModal({
  item,
  isOpen,
  onClose,
  onAddToCart,
  onAddToast,
}: ProductDetailsModalProps) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [selectedStorage, setSelectedStorage] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedMemory, setSelectedMemory] = useState<LaptopMemory | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [qty, setQty] = useState(1);

  const isPhone = isSmartphoneCategory(item?.category);
  const isLaptop = isLaptopCategory(item?.category);
  const isTablet = isTabletCategory(item?.category);
  const sizeOptions = useMemo(() => {
    if (!item) return [] as string[];
    if (isLaptop) return laptopSizeOptions(item.name, item.imageUrls || []);
    if (isTablet) return tabletSizeOptions(item.name, item.imageUrls || []);
    return [];
  }, [item, isLaptop, isTablet]);
  /** Configurable tablets: Apple iPads (size + storage) — fixed SKUs like Tab S9 do not. */
  const isConfigurableTablet =
    isTablet && !!item && (sizeOptions.length > 0 || isConfigurableIpad(item.name));
  const tabletStorage = useMemo(
    () => (item ? tabletStorageOptions(item.name) : []),
    [item]
  );

  const { colors, gallery } = useMemo(() => {
    if (!item) return { colors: [], gallery: [] as string[] };
    return resolveProductGallery(
      item.imageUrl,
      item.imageUrls,
      selectedColorId,
      isLaptop || (isConfigurableTablet && sizeOptions.length > 0) ? selectedSize : null
    );
  }, [item, selectedColorId, selectedSize, isLaptop, isConfigurableTablet, sizeOptions.length]);

  const activeColor = colors.find((c) => c.id === selectedColorId) || null;
  const displayPrice = item
    ? isPhone && selectedStorage
      ? mobileStoragePrice(item.price, selectedStorage)
      : isLaptop && selectedStorage && selectedMemory
        ? laptopConfigPrice(item.price, selectedSize, selectedMemory, selectedStorage)
        : isConfigurableTablet && (selectedSize || selectedStorage)
          ? tabletConfigPrice(
              item.price,
              selectedSize,
              selectedStorage || tabletStorage[0] || '256GB',
              item.name
            )
          : item.price
    : 0;

  useEffect(() => {
    if (!isOpen || !item) return;
    // Apple-style: nothing selected until the shopper chooses.
    setSelectedColorId(null);
    setSelectedStorage(null);
    setSelectedSize(null);
    setSelectedMemory(null);
    setActiveIndex(0);
    setQty(1);
  }, [isOpen, item?.id]);

  useEffect(() => {
    setActiveIndex(0);
  }, [selectedColorId, selectedSize]);

  // Apple buy flow: changing model/size clears finish (finish is size-specific).
  useEffect(() => {
    setSelectedColorId(null);
  }, [selectedSize]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && gallery.length > 1) {
        setActiveIndex((i) => (i + 1) % gallery.length);
      }
      if (e.key === 'ArrowLeft' && gallery.length > 1) {
        setActiveIndex((i) => (i - 1 + gallery.length) % gallery.length);
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, gallery.length, onClose]);

  if (!isOpen || !item) return null;

  const out = item.stock === 0;
  const low = item.stock > 0 && item.stock <= 5;
  const activeSrc = gallery[activeIndex] || item.imageUrl;
  const needsSizeFirst = sizeOptions.length > 0 && !selectedSize;

  const handleAdd = () => {
    if (out) return;
    if (item.stock < qty) {
      onAddToast('Insufficient Stock', `Only ${item.stock} items left in inventory.`, 'warning');
      return;
    }
    if ((isLaptop || isConfigurableTablet) && sizeOptions.length > 0 && !selectedSize) {
      onAddToast('Choose a size', 'Select a model size before adding to cart.', 'warning');
      return;
    }
    if (colors.length > 0 && !selectedColorId) {
      onAddToast(
        isLaptop || isConfigurableTablet ? 'Choose a finish' : 'Choose a color',
        isLaptop || isConfigurableTablet
          ? 'Select a finish before adding to cart.'
          : 'Select a color before adding to cart.',
        'warning'
      );
      return;
    }
    if (isLaptop && !selectedMemory) {
      onAddToast('Choose memory', 'Select memory before adding to cart.', 'warning');
      return;
    }
    if ((isPhone || isLaptop || isConfigurableTablet) && !selectedStorage) {
      onAddToast('Choose storage', 'Select storage before adding to cart.', 'warning');
      return;
    }
    const pricedItem: GroceryItem = {
      ...item,
      price: displayPrice,
      imageUrl: gallery[0] || item.imageUrl,
    };
    const configLabel = isLaptop
      ? formatLaptopConfig(selectedSize, selectedMemory || '', selectedStorage || '')
      : isConfigurableTablet
        ? formatTabletConfig(selectedSize, selectedStorage || '')
        : isPhone
          ? selectedStorage || undefined
          : undefined;
    const added = onAddToCart(
      pricedItem,
      qty,
      false,
      undefined,
      activeColor?.id,
      configLabel
    );
    if (added === false) {
      onAddToast('Cart limit reached', `You already have the max available stock of ${item.name}.`, 'warning');
      return;
    }
    const bits = [activeColor?.label, configLabel].filter(Boolean).join(' · ');
    onAddToast(
      'Added to Cart',
      bits ? `${qty}× ${item.name} · ${bits} added.` : `${qty}× ${item.name} added.`,
      'success'
    );
  };

  const shareProduct = async () => {
    if (!item) return;
    const key = item.apiId || item.id;
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/product/${encodeURIComponent(key)}`
        : `/product/${encodeURIComponent(key)}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: item.name, text: item.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      onAddToast('Link copied', 'Product link copied — paste to share.', 'success');
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      onAddToast('Share unavailable', url, 'info');
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-999 flex items-end sm:items-center justify-center p-0 sm:p-5 font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-details-title"
      >
        <motion.button
          type="button"
          aria-label="Close product details"
          className="absolute inset-0 bg-black/70 backdrop-blur-xs cursor-pointer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 flex w-full max-w-5xl lg:max-w-6xl max-h-[min(94vh,100dvh)] flex-col overflow-hidden rounded-t-[1.35rem] sm:rounded-2xl bg-white dark:bg-[#0B1220] border border-black/[0.05] dark:border-white/[0.07] shadow-market"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile title bar */}
          <div className="flex sm:hidden items-center justify-between gap-3 border-b border-black/[0.05] dark:border-white/[0.07] px-4 py-3 pt-[max(0.875rem,env(safe-area-inset-top))] bg-mist/80 dark:bg-[#0B1220]/90 backdrop-blur-md">
            <div className="min-w-0">
              {item.brand ? (
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#94a3b8] truncate">
                  {item.brand}
                </p>
              ) : null}
              <h2
                id="product-details-title"
                className="font-display font-medium text-[15px] text-[#0f172a] dark:text-[#e7eef5] truncate tracking-[-0.02em]"
              >
                {item.name}
              </h2>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => void shareProduct()}
                className="p-2 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/5 text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Share product"
              >
                <Share2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/5 text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto flex-1 min-h-0">
            <div className="grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
              {/* Gallery — showroom stage */}
              <div className="relative bg-linear-to-b from-[#eef2f6] via-[#e8edf2] to-[#e2e8ef] dark:from-[#121a24] dark:via-[#0e1620] dark:to-[#0a1018]">
                <div
                  className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-30"
                  style={{
                    background:
                      'radial-gradient(ellipse 65% 50% at 50% 40%, rgba(255,255,255,0.65), transparent 72%)',
                  }}
                  aria-hidden
                />
                <div className="hidden sm:flex absolute top-4 right-4 z-10 gap-2">
                  <button
                    type="button"
                    onClick={() => void shareProduct()}
                    className="inline-flex p-2.5 rounded-xl bg-white/85 dark:bg-[#121a24]/85 text-[#64748b] hover:text-[#0f172a] dark:hover:text-white backdrop-blur-sm cursor-pointer"
                    aria-label="Share product"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex p-2.5 rounded-xl bg-white/85 dark:bg-[#121a24]/85 text-[#64748b] hover:text-[#0f172a] dark:hover:text-white backdrop-blur-sm cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative aspect-[4/3] sm:aspect-square max-h-[46vh] sm:max-h-none">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeSrc}
                      initial={{ opacity: 0.35, scale: 0.985 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0"
                    >
                      <ProductImage
                        src={activeSrc}
                        alt={
                          activeColor
                            ? `${item.name} — ${activeColor.label}`
                            : item.name
                        }
                        className="h-full w-full object-contain p-7 sm:p-10 md:p-12 lg:p-14"
                      />
                    </motion.div>
                  </AnimatePresence>
                  {gallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex((i) => (i - 1 + gallery.length) % gallery.length)
                        }
                        className="hidden sm:inline-flex absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/80 dark:bg-[#121a24]/80 text-[#0f172a] dark:text-white backdrop-blur-sm cursor-pointer items-center justify-center"
                        aria-label="Previous image"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIndex((i) => (i + 1) % gallery.length)}
                        className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/80 dark:bg-[#121a24]/80 text-[#0f172a] dark:text-white backdrop-blur-sm cursor-pointer items-center justify-center"
                        aria-label="Next image"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {out && (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#0B1220]/30">
                      <span className="rounded-full bg-[#0B1220]/85 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-white">
                        Sold out
                      </span>
                    </span>
                  )}
                </div>

                {gallery.length > 1 && (
                  <>
                    <div className="flex sm:hidden justify-center gap-1.5 pb-5">
                      {gallery.map((src, index) => (
                        <button
                          key={`${src}-dot-${index}`}
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            index === activeIndex
                              ? 'w-5 bg-[#0284c7]'
                              : 'w-1.5 bg-black/15 dark:bg-white/25'
                          }`}
                          aria-label={`View image ${index + 1}`}
                          aria-current={index === activeIndex}
                        />
                      ))}
                    </div>
                    <div className="hidden sm:flex gap-2 overflow-x-auto px-6 pb-6 scrollbar-thin">
                      {gallery.map((src, index) => (
                        <button
                          key={`${src}-${index}`}
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border transition-colors cursor-pointer bg-white/50 dark:bg-white/[0.04] ${
                            index === activeIndex
                              ? 'border-[#0284c7] ring-1 ring-[#0284c7]/25'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                          aria-label={`View image ${index + 1}`}
                          aria-current={index === activeIndex}
                        >
                          <ProductImage src={src} alt="" className="h-full w-full object-contain p-1.5" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Config column */}
              <div className="flex flex-col min-h-0 bg-white dark:bg-[#0B1220]">
                <div className="flex-1 p-5 sm:p-7 lg:p-8 space-y-6 pb-5">
                  <div className="hidden sm:block space-y-2">
                    {item.brand ? (
                      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#94a3b8] dark:text-[#64748b]">
                        {item.brand}
                      </p>
                    ) : null}
                    <h2 className="font-display font-medium text-[1.65rem] lg:text-[1.85rem] text-[#0f172a] dark:text-[#e7eef5] leading-[1.15] tracking-[-0.025em]">
                      {item.name}
                    </h2>
                    <p className="pt-1 text-sm text-[#64748b] dark:text-[#8a9eb0]">
                      From{' '}
                      <span className="font-semibold tabular-nums text-[#0f172a] dark:text-[#e7eef5]">
                        {displayPrice.toLocaleString()} MMK
                      </span>
                    </p>
                  </div>

                  <div className="sm:hidden">
                    <p className="font-semibold tabular-nums text-[#0f172a] dark:text-[#e7eef5]">
                      <span className="text-[1.65rem] tracking-tight">{displayPrice.toLocaleString()}</span>
                      <span className="ml-1.5 text-xs font-medium text-[#94a3b8]">MMK</span>
                    </p>
                  </div>

                  {!out && low && (
                    <p className="text-xs font-medium text-[#0284c7] dark:text-sky-400">
                      Only {item.stock} left
                    </p>
                  )}

                  {/* Apple buy order: Model/size → Finish → Memory → Storage */}
                  {(isLaptop || isConfigurableTablet) && sizeOptions.length > 0 && (
                    <div>
                      <h3 className={sectionLabelClass}>
                        Model
                        <span className="ml-2 normal-case tracking-normal font-medium text-[#0f172a] dark:text-[#e7eef5]">
                          {selectedSize || 'Choose your size'}
                        </span>
                      </h3>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose size">
                        {sizeOptions.map((size) => {
                          const selected = selectedSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSelectedSize(size)}
                              className={chipClass(selected)}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {colors.length > 0 && (
                    <div
                      className={needsSizeFirst ? 'opacity-45 pointer-events-none' : undefined}
                      aria-disabled={needsSizeFirst ? true : undefined}
                    >
                      <h3 className={sectionLabelClass}>
                        {isLaptop || isConfigurableTablet ? 'Finish' : 'Color'}
                        <span className="ml-2 normal-case tracking-normal font-medium text-[#0f172a] dark:text-[#e7eef5]">
                          {needsSizeFirst
                            ? 'Select a size first'
                            : activeColor?.label || 'Pick your favorite'}
                        </span>
                      </h3>
                      <div
                        className="flex flex-wrap gap-3"
                        role="radiogroup"
                        aria-label={isLaptop || isConfigurableTablet ? 'Choose finish' : 'Choose color'}
                      >
                        {colors.map((color) => {
                          const selected = selectedColorId === color.id;
                          return (
                            <button
                              key={color.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={color.label}
                              title={color.label}
                              disabled={needsSizeFirst}
                              onClick={() => setSelectedColorId(color.id)}
                              className={`relative h-9 w-9 rounded-full border transition-shadow cursor-pointer disabled:cursor-not-allowed ${
                                selected
                                  ? 'border-[#0284c7] ring-2 ring-[#0284c7]/25 ring-offset-2 ring-offset-white dark:ring-offset-[#0B1220]'
                                  : 'border-black/10 dark:border-white/20 hover:border-[#0284c7]/40'
                              }`}
                              style={{ backgroundColor: color.swatch }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isLaptop && (
                    <div>
                      <h3 className={sectionLabelClass}>
                        Memory
                        <span className="ml-2 normal-case tracking-normal font-medium text-[#0f172a] dark:text-[#e7eef5]">
                          {selectedMemory || 'Select'}
                        </span>
                      </h3>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose memory">
                        {LAPTOP_MEMORY_OPTIONS.map((memory) => {
                          const selected = selectedMemory === memory;
                          return (
                            <button
                              key={memory}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSelectedMemory(memory)}
                              className={chipClass(selected)}
                            >
                              {memory}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(isPhone || isLaptop || isConfigurableTablet) && (
                    <div>
                      <h3 className={sectionLabelClass}>
                        Storage
                        <span className="ml-2 normal-case tracking-normal font-medium text-[#0f172a] dark:text-[#e7eef5]">
                          {selectedStorage || 'Select'}
                        </span>
                      </h3>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose storage">
                        {(isLaptop
                          ? LAPTOP_STORAGE_OPTIONS
                          : isConfigurableTablet
                            ? tabletStorage
                            : MOBILE_STORAGE_OPTIONS
                        ).map((storage) => {
                          const selected = selectedStorage === storage;
                          return (
                            <button
                              key={storage}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSelectedStorage(storage)}
                              className={chipClass(selected)}
                            >
                              {storage}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Secondary info — quiet showroom copy */}
                  <div className="pt-3 space-y-5 border-t border-black/[0.05] dark:border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#64748b] dark:text-[#8a9eb0]">
                      {item.rating > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#0f172a] dark:text-[#e7eef5]">
                          <Star className="w-3.5 h-3.5 fill-[#0284c7] text-[#0284c7]" />
                          {item.rating.toFixed(1)}
                        </span>
                      )}
                      {item.unit && <span>{item.unit}</span>}
                      {item.availabilityZone && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {item.availabilityZone}
                        </span>
                      )}
                      {!out && !low && <span>{item.stock} in stock</span>}
                    </div>

                    {item.description && (
                      <div>
                        <h3 className={sectionLabelClass}>About</h3>
                        <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94a3b8]">
                          {item.description}
                        </p>
                      </div>
                    )}

                    {item.featuresRestrictions?.length > 0 && (
                      <div>
                        <h3 className={sectionLabelClass}>Highlights</h3>
                        <ul className="space-y-1.5">
                          {item.featuresRestrictions.map((feature) => (
                            <li
                              key={feature}
                              className="text-sm text-[#334155] dark:text-[#cbd5e1] leading-snug before:content-['·'] before:mr-2 before:text-[#0284c7]"
                            >
                              {feature}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky buy bar */}
                <div className="sticky bottom-0 border-t border-black/[0.05] dark:border-white/[0.07] bg-white/92 dark:bg-[#0B1220]/92 backdrop-blur-md px-4 sm:px-7 py-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
                  <div className="flex items-center gap-3">
                    <div className="hidden sm:block min-w-0 flex-1">
                      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#94a3b8]">
                        Total
                      </p>
                      <p className="font-semibold tabular-nums text-[#0f172a] dark:text-[#e7eef5] leading-tight truncate">
                        <span className="text-lg tracking-tight">{displayPrice.toLocaleString()}</span>
                        <span className="ml-1.5 text-[10px] font-medium text-[#94a3b8]">MMK</span>
                      </p>
                    </div>

                    <div className="flex items-center rounded-xl border border-black/[0.08] dark:border-white/10 overflow-hidden h-11 md:h-12 bg-mist/80 dark:bg-[#121a24]">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="px-3.5 min-w-11 h-full text-[#64748b] hover:bg-black/[0.03] dark:hover:bg-white/5 font-medium cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(item.stock || 1, q + 1))}
                        disabled={out || qty >= item.stock}
                        className="px-3.5 min-w-11 h-full text-[#64748b] hover:bg-black/[0.03] dark:hover:bg-white/5 font-medium disabled:opacity-40 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>

                    <motion.button
                      type="button"
                      disabled={out}
                      onClick={handleAdd}
                      whileTap={out ? undefined : { scale: 0.97 }}
                      className={`flex-1 sm:flex-none sm:min-w-[10rem] h-11 md:h-12 min-h-11 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        out
                          ? 'bg-mist dark:bg-[#1a242f] text-[#94a3b8] cursor-not-allowed'
                          : 'bg-[#0284c7] hover:bg-[#0369a1] text-white'
                      }`}
                    >
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                      <span className="truncate">{out ? 'Sold out' : 'Add to cart'}</span>
                    </motion.button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
