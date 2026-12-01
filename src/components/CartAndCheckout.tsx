'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  X, ShoppingCart, ShieldCheck, MapPin, CreditCard, Lock, ArrowRight, ArrowLeft,
  Coins, Smartphone, HelpCircle, Check, HelpCircle as HelpIcon, Globe, BadgeCheck,
  Calendar, Clock, Truck, Timer, Navigation, Zap, QrCode, Copy, CheckCircle2, Download, RefreshCw, Sparkles
} from 'lucide-react';
import { CartItem, UserProfile, DeliveryAddress, PaymentMethod, Order, GroceryItem } from '@/types';
import { motion, AnimatePresence } from 'motion/react';
import ProductImage from '@/components/ProductImage';
import Select from '@/components/Select';
import { DELIVERY_ZONES } from '@/data/products';
import {
  AddressFieldErrors,
  PaymentFieldErrors,
  cardDigitsOnly,
  formatCardExpiryInput,
  formatCardNumberInput,
  hasFieldErrors,
  validateCouponCode,
  validateManualAddress,
  validateManualPayment,
} from '@/lib/checkoutValidation';
import {
  AppliedPromo,
  deliveryAfterPromo,
  merchandiseDiscount,
  redeemPromoCode,
  resolvePromoCode,
} from '@/lib/promosApi';

interface CartAndCheckoutProps {
  cart: CartItem[];
  products: GroceryItem[];
  onUpdateCartQty: (
    itemId: string,
    isSub: boolean,
    qty: number,
    selectedColor?: string,
    selectedStorage?: string
  ) => void;
  onRemoveFromCart: (
    itemId: string,
    isSub: boolean,
    selectedColor?: string,
    selectedStorage?: string
  ) => void;
  onClearCart: () => void;
  profile: UserProfile;
  onUpdateProfile: (updatedProfile: UserProfile | ((prev: UserProfile) => UserProfile)) => void;
  onAddOrder: (order: Order) => void;
  onAddToast: (title: string, msg: string, type: 'success' | 'warning' | 'info') => void;
  onClose: () => void;
}

export default function CartAndCheckout({
  cart,
  products,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  profile,
  onUpdateProfile,
  onAddOrder,
  onAddToast,
  onClose
}: CartAndCheckoutProps) {
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'shipping' | 'payment' | 'confirm'>('cart');
  const [currency, setCurrency] = useState<'MMK' | 'USD'>('MMK');
  const exchangeRate = 3500; // 1 USD = 3500 MMK (simulated bank rate)

  // Address and payment selection
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    profile.addresses.find(a => a.isDefault)?.id || profile.addresses[0]?.id || ''
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(
    profile.paymentMethods.find(p => p.isDefault)?.id || profile.paymentMethods[0]?.id || ''
  );

  // Manual input fallback states
  const [manualAddress, setManualAddress] = useState({
    name: profile.name,
    addressLine: '',
    city: 'Yangon',
    state: 'Yangon Region',
    zipCode: '',
    phone: '',
    zone: 'Yankin' as any
  });
  const [manualPayment, setManualPayment] = useState({
    type: 'mmqr' as PaymentMethod['type'],
    accountName: profile.name,
    accountNumber: '',
    cardExpiry: '',
  });
  /** Ephemeral MPU CVV — never persisted to profile / order / localStorage. */
  const [mpuCvv, setMpuCvv] = useState('');

  // MMQR Payment Interaction States
  const [mmqrCopied, setMmqrCopied] = useState(false);
  const [mmqrVerified, setMmqrVerified] = useState(false);
  const MMQR_SESSION_SECONDS = 10 * 60;
  const [mmqrSecondsLeft, setMmqrSecondsLeft] = useState(MMQR_SESSION_SECONDS);
  const [mmqrSessionKey, setMmqrSessionKey] = useState(0);

  const resetMmqrSession = useCallback(() => {
    setMmqrVerified(false);
    setMmqrCopied(false);
    setMmqrSecondsLeft(MMQR_SESSION_SECONDS);
    setMmqrSessionKey((k) => k + 1);
  }, [MMQR_SESSION_SECONDS]);

  const mmqrTimerLabel = useMemo(() => {
    const m = Math.floor(mmqrSecondsLeft / 60);
    const s = mmqrSecondsLeft % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [mmqrSecondsLeft]);

  // Coupon state — store resolved promo so FREE_SHIPPING tracks live delivery fee
  const [couponCode, setCouponCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [addressErrors, setAddressErrors] = useState<AddressFieldErrors>({});
  const [paymentErrors, setPaymentErrors] = useState<PaymentFieldErrors>({});
  const [couponError, setCouponError] = useState<string | undefined>();
  const [couponBusy, setCouponBusy] = useState(false);

  // Secure processing animation state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');

  // Delivery arrival window states
  const availableDates = useMemo(() => {
    const dates = [];
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let i = 1; i <= 4; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      dates.push({
        value: d.toISOString().split('T')[0],
        label: `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`
      });
    }
    return dates;
  }, []);

  const timeSlots = [
    '08:00 AM - 11:00 AM (Morning Express)',
    '11:00 AM - 02:00 PM (Midday Express)',
    '02:00 PM - 05:00 PM (Afternoon Pack)',
    '05:00 PM - 08:00 PM (Sunset Delivery)'
  ];

  const [selectedDate, setSelectedDate] = useState<string>(availableDates[0]?.value || '');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(timeSlots[0]);

  // Calculations
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.item.price * item.quantity), 0);
  }, [cart]);

  const hasSubscription = useMemo(() => {
    return cart.some(item => item.isSubscription);
  }, [cart]);

  const FREE_DELIVERY_THRESHOLD = 500_000; // Keep in sync with hero free-delivery copy
  const baseDeliveryFee = subtotal > FREE_DELIVERY_THRESHOLD ? 0 : 2500;
  const deliveryFee = useMemo(
    () => deliveryAfterPromo(appliedPromo, baseDeliveryFee),
    [appliedPromo, baseDeliveryFee]
  );
  const appliedDiscount = useMemo(
    () => merchandiseDiscount(appliedPromo, subtotal),
    [appliedPromo, subtotal]
  );
  const grandTotal = Math.max(0, subtotal + deliveryFee - appliedDiscount);

  // Live MMQR countdown
  useEffect(() => {
    if (manualPayment.type !== 'mmqr' || selectedPaymentId !== 'manual') return;
    const id = window.setInterval(() => {
      setMmqrSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [manualPayment.type, selectedPaymentId, mmqrSessionKey]);

  useEffect(() => {
    if (mmqrSecondsLeft === 0) setMmqrVerified(false);
  }, [mmqrSecondsLeft]);

  // Reset MMQR verify / session when amount or payment type changes
  useEffect(() => {
    if (manualPayment.type === 'mmqr') {
      resetMmqrSession();
    } else {
      setMmqrVerified(false);
      setMmqrCopied(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: reset on amount/type only
  }, [grandTotal, manualPayment.type]);

  // Address & Payment Resolver
  const activeAddress = useMemo<DeliveryAddress | null>(() => {
    if (selectedAddressId && selectedAddressId !== 'manual') {
      return profile.addresses.find(a => a.id === selectedAddressId) || null;
    }
    if (!manualAddress.addressLine || !manualAddress.phone) return null;
    return {
      id: 'addr_temp',
      name: manualAddress.name,
      addressLine: `${manualAddress.addressLine} (${manualAddress.zone})`,
      city: manualAddress.city,
      state: manualAddress.state,
      zipCode: manualAddress.zipCode || '11201',
      phone: manualAddress.phone,
      isDefault: false
    };
  }, [selectedAddressId, profile.addresses, manualAddress]);

  const activePayment = useMemo<PaymentMethod | null>(() => {
    if (selectedPaymentId && selectedPaymentId !== 'manual') {
      return profile.paymentMethods.find(p => p.id === selectedPaymentId) || null;
    }
    if (manualPayment.type === 'mmqr') {
      if (!manualPayment.accountNumber) return null;
      return {
        id: 'pay_temp',
        type: 'mmqr',
        accountName: manualPayment.accountName,
        accountNumber: manualPayment.accountNumber,
        isDefault: false,
      };
    }
    if (manualPayment.type === 'mpu') {
      const digits = cardDigitsOnly(manualPayment.accountNumber);
      if (!digits) return null;
      return {
        id: 'pay_temp',
        type: 'mpu',
        accountName: manualPayment.accountName,
        accountNumber: `••••${digits.slice(-4)}`,
        isDefault: false,
        maskedCardNumber: `•••• •••• •••• ${digits.slice(-4)}`,
        cardExpiry: manualPayment.cardExpiry || undefined,
      };
    }
    if (!manualPayment.accountNumber) return null;
    return {
      id: 'pay_temp',
      type: manualPayment.type,
      accountName: manualPayment.accountName,
      accountNumber: manualPayment.accountNumber,
      isDefault: false,
    };
  }, [selectedPaymentId, profile.paymentMethods, manualPayment]);

  // Dynamic Expected Delivery Time calculation based on Zone and Time of Day
  const estimatedDeliveryInfo = useMemo(() => {
    let zoneName = 'Yankin';
    if (selectedAddressId === 'manual') {
      zoneName = manualAddress.zone || 'Yankin';
    } else if (activeAddress) {
      const line = activeAddress.addressLine.toLowerCase();
      if (line.includes('downtown')) zoneName = 'Downtown Yangon';
      else if (line.includes('bahan')) zoneName = 'Bahan';
      else if (line.includes('hlaing')) zoneName = 'Hlaing';
      else if (line.includes('yankin')) zoneName = 'Yankin';
      else zoneName = 'Yankin';
    }

    const zoneSpecs: Record<string, { min: number; max: number; km: number; hub: string }> = {
      'Downtown Yangon': { min: 25, max: 35, km: 2.8, hub: 'Downtown Hub' },
      'Yankin': { min: 30, max: 40, km: 3.5, hub: 'Yankin Express Depot' },
      'Bahan': { min: 35, max: 45, km: 4.2, hub: 'Golden Valley Depot' },
      'Hlaing': { min: 45, max: 55, km: 6.1, hub: 'West Campus Station' },
      'All Zones': { min: 35, max: 45, km: 4.0, hub: 'Central Yangon Hub' }
    };

    const spec = zoneSpecs[zoneName] || zoneSpecs['Yankin'];

    const now = new Date();
    const currentHour = now.getHours();
    let delayMins = 0;
    let trafficCondition = 'Optimal Clear Flow';
    let trafficTag = 'Fast Dispatch';
    let trafficBadgeStyle = 'bg-[#e0f2fe] text-[#0284c7] border-[#0284c7]/20';

    if (currentHour >= 7 && currentHour < 10) {
      delayMins = 15;
      trafficCondition = 'Morning Peak Commute (+15m traffic)';
      trafficTag = 'Heavy Traffic';
      trafficBadgeStyle = 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    } else if (currentHour >= 16 && currentHour < 20) {
      delayMins = 20;
      trafficCondition = 'Evening Rush Hour (+20m traffic)';
      trafficTag = 'Peak Rush';
      trafficBadgeStyle = 'bg-orange-500/10 text-orange-500 border-orange-500/20';
    } else if (currentHour >= 20 || currentHour < 7) {
      delayMins = 5;
      trafficCondition = 'Night Express Dispatch (+5m)';
      trafficTag = 'Night Routing';
      trafficBadgeStyle = 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
    } else {
      delayMins = 0;
      trafficCondition = 'Standard Midday Traffic (On Time)';
      trafficTag = 'Optimal Flow';
      trafficBadgeStyle = 'bg-[#e0f2fe] text-[#0284c7] border-[#0284c7]/20';
    }

    const minMins = spec.min + delayMins;
    const maxMins = spec.max + delayMins;

    const startTime = new Date(now.getTime() + minMins * 60 * 1000);
    const endTime = new Date(now.getTime() + maxMins * 60 * 1000);

    const formatClock = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const clockRange = `${formatClock(startTime)} – ${formatClock(endTime)}`;
    const durationRange = `${minMins}–${maxMins} mins`;

    const isToday = !selectedDate || selectedDate === availableDates[0]?.value;

    return {
      zone: zoneName,
      distanceKm: spec.km,
      hub: spec.hub,
      trafficCondition,
      trafficTag,
      trafficBadgeStyle,
      minMins,
      maxMins,
      durationRange,
      clockRange,
      isToday,
      formattedDate: selectedDate,
      selectedSlot: selectedTimeSlot
    };
  }, [selectedAddressId, activeAddress, manualAddress.zone, selectedDate, selectedTimeSlot, availableDates]);

  const formatPrice = (mmkAmount: number) => {
    if (currency === 'USD') {
      const usd = mmkAmount / exchangeRate;
      return `$${usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
    }
    return `${mmkAmount.toLocaleString()} MMK`;
  };

  const applyCoupon = async () => {
    const formatError = validateCouponCode(couponCode);
    if (formatError) {
      setCouponError(formatError);
      onAddToast('Invalid coupon', formatError, 'warning');
      return;
    }
    setCouponBusy(true);
    setCouponError(undefined);
    try {
      const result = await resolvePromoCode(couponCode, profile.redeemedCoupons || []);
      if (result.error || !result.promo) {
        setCouponError(result.error || 'This promotional code is not valid.');
        onAddToast('Invalid Coupon', result.error || 'This promotional code is not valid.', 'warning');
        return;
      }
      setAppliedPromo(result.promo);
      const label = result.promo.label || result.promo.code;
      onAddToast('Coupon Applied', `${label} applied to this order.`, 'success');
    } finally {
      setCouponBusy(false);
    }
  };

  const validateShippingStep = (): boolean => {
    if (selectedAddressId && selectedAddressId !== 'manual') {
      setAddressErrors({});
      return true;
    }
    const next = validateManualAddress(manualAddress);
    setAddressErrors(next);
    if (hasFieldErrors(next)) {
      onAddToast('Check delivery details', 'Fix the highlighted address fields to continue.', 'warning');
      return false;
    }
    return true;
  };

  const validatePaymentStep = (): boolean => {
    if (selectedPaymentId && selectedPaymentId !== 'manual') {
      setPaymentErrors({});
      return true;
    }
    const next = validateManualPayment({
      ...manualPayment,
      cvv: manualPayment.type === 'mpu' ? mpuCvv : undefined,
    });
    setPaymentErrors(next);
    if (hasFieldErrors(next)) {
      onAddToast('Check payment details', 'Fix the highlighted payment fields to continue.', 'warning');
      return false;
    }
    if (manualPayment.type === 'mmqr' && mmqrSecondsLeft <= 0) {
      onAddToast('MMQR session expired', 'Refresh the demo QR session, then confirm again.', 'warning');
      return false;
    }
    if (manualPayment.type === 'mmqr' && !mmqrVerified) {
      onAddToast('MMQR required', 'Tap “I’ve paid — confirm” after scanning the demo QR.', 'warning');
      return false;
    }
    // Clear ephemeral CVV once MPU validation passes (never leave step with CVV in memory longer than needed)
    if (manualPayment.type === 'mpu') {
      setMpuCvv('');
    }
    return true;
  };

  const handleCheckoutSubmit = async () => {
    if (!activeAddress) {
      onAddToast('Missing Address', 'Please configure your delivery destination.', 'warning');
      setCheckoutStep('shipping');
      return;
    }
    if (!activePayment) {
      onAddToast('Missing Billing', 'Please select or add your payment details.', 'warning');
      setCheckoutStep('payment');
      return;
    }

    // Re-check live stock before payment (aggregate all lines for the same SKU)
    const qtyBySku = new Map<string, { name: string; qty: number }>();
    for (const line of cart) {
      const prev = qtyBySku.get(line.item.id);
      qtyBySku.set(line.item.id, {
        name: line.item.name,
        qty: (prev?.qty ?? 0) + line.quantity,
      });
    }
    for (const [skuId, { name, qty }] of qtyBySku) {
      const live = products.find(g => g.id === skuId);
      if (!live || live.stock < qty) {
        onAddToast(
          'Stock changed',
          `${name} only has ${live?.stock ?? 0} left. Update your cart.`,
          'warning'
        );
        setCheckoutStep('cart');
        return;
      }
    }

    if (activePayment.type === 'mmqr' && !mmqrVerified) {
      onAddToast('MMQR required', 'Confirm the demo MMQR payment before placing the order.', 'warning');
      setCheckoutStep('payment');
      return;
    }

    // High-value orders: explicit confirmation (no hardcoded PIN)
    if (grandTotal >= 50000) {
      const approved = window.confirm(
        `High-value order (${formatPrice(grandTotal)}).\n\nConfirm you authorize this payment?`
      );
      if (!approved) {
        onAddToast('Auth canceled', 'High-value payment was not authorized.', 'warning');
        return;
      }
    }

    setIsProcessing(true);
    try {
      const paymentLabel = {
        kbzpay: 'KBZPay API Node',
        wavepay: 'WavePay Payment Hub',
        ayapay: 'AYA Pay Auth Gateway',
        mmqr: 'MMQR Interoperable Central Gateway',
        mpu: 'MPU PCI-DSS Secure Engine',
        digital_wallet: 'In-app Wallet',
        apple_pay: 'Apple Pay',
        google_pay: 'Google Pay'
      }[activePayment.type];

      setProcessingStatus(`Initiating encrypted connection with ${paymentLabel}...`);
      await new Promise(r => setTimeout(r, 1000));

      setProcessingStatus('Securing checkout payload under SSL 256-bit encryption...');
      await new Promise(r => setTimeout(r, 800));

      let nextBalance = profile.balance;
      if (activePayment.type === 'digital_wallet') {
        if (profile.balance < grandTotal) {
          throw new Error('Insufficient funds in pre-funded App Wallet. Please top up.');
        }
        setProcessingStatus('Authorizing and debiting funds from secure App Wallet balance...');
        await new Promise(r => setTimeout(r, 800));
        nextBalance = profile.balance - grandTotal;
      } else if (activePayment.type === 'mmqr') {
        setProcessingStatus('Confirming demo MMQR payment (no bank charge)...');
        await new Promise(r => setTimeout(r, 1000));
      } else {
        // External rails still require explicit user confirmation in this demo
        const authorized = window.confirm(
          `Authorize ${formatPrice(grandTotal)} via ${paymentLabel}?\n\n` +
          `(Demo: no real charge is sent to a bank.)`
        );
        if (!authorized) {
          throw new Error('Payment authorization was declined.');
        }
        setProcessingStatus('Verifying digital wallet handshake & billing authorization...');
        await new Promise(r => setTimeout(r, 1200));
      }

      setProcessingStatus('Finalizing order dispatch and compiling tracking live coordinates...');
      await new Promise(r => setTimeout(r, 800));

      const earnedPts = Math.floor(grandTotal / 1000);

      const zonesCoord = {
        'Downtown Yangon': { lat: 16.778, lng: 96.16 },
        'Yankin': { lat: 16.829, lng: 96.173 },
        'Bahan': { lat: 16.808, lng: 96.155 },
        'Hlaing': { lat: 16.837, lng: 96.126 },
        'All Zones': { lat: 16.8, lng: 96.15 }
      };

      const zoneFromAddress =
        activeAddress.addressLine.match(/\(([^)]+)\)\s*$/)?.[1] ||
        (selectedAddressId === 'manual' ? manualAddress.zone : null) ||
        'Yankin';
      const zoneKey = zoneFromAddress;
      const coords = zonesCoord[zoneKey as keyof typeof zonesCoord] || zonesCoord['Yankin'];

      const snapshotItems = cart.map(line => {
        const live = products.find(g => g.id === line.item.id) || line.item;
        return {
          ...line,
          item: {
            ...live,
            name: live.name,
            price: line.item.price,
            imageUrl: line.item.imageUrl || live.imageUrl,
          },
          selectedColor: line.selectedColor,
          selectedColorLabel: line.selectedColorLabel,
          selectedStorage: line.selectedStorage,
        };
      });

      const newOrder: Order = {
        id: 'ORD_' + Math.floor(Math.random() * 900000 + 100000),
        items: snapshotItems,
        totalAmount: grandTotal,
        currency: 'MMK',
        paymentMethod: activePayment,
        deliveryAddress: activeAddress,
        status: 'pending',
        createdAt: new Date().toISOString(),
        deliveryLat: coords.lat + (Math.random() - 0.5) * 0.01,
        deliveryLng: coords.lng + (Math.random() - 0.5) * 0.01,
        step: 0,
        deliveryDate: selectedDate,
        deliveryTimeSlot: selectedTimeSlot,
        estimatedDeliveryWindow: `${estimatedDeliveryInfo.clockRange} (${estimatedDeliveryInfo.durationRange} - ${estimatedDeliveryInfo.zone})`
      };

      if (hasSubscription) {
        const frequency = cart.find(i => i.isSubscription)?.frequency || 'weekly';
        const daysUntilBill = frequency === 'monthly' ? 30 : frequency === 'biweekly' ? 14 : 7;
        newOrder.subscriptionInfo = {
          frequency,
          nextBillingDate: new Date(Date.now() + daysUntilBill * 24 * 3600 * 1000).toLocaleDateString()
        };
      }

      onUpdateProfile(prev => {
        let updatedAddresses = [...prev.addresses];
        let updatedPayments = [...prev.paymentMethods];

        if (selectedAddressId === 'manual') {
          const savedAddr: DeliveryAddress = {
            ...activeAddress,
            id: 'addr_' + Date.now(),
            isDefault: updatedAddresses.length === 0
          };
          updatedAddresses.push(savedAddr);
        }
        if (selectedPaymentId === 'manual') {
          const savedPay: PaymentMethod = {
            ...activePayment,
            id: 'pay_' + Date.now(),
            isDefault: updatedPayments.length === 0
          };
          updatedPayments.push(savedPay);
        }

        const remainingCoupons =
          appliedPromo?.source === 'loyalty'
            ? (prev.redeemedCoupons || []).filter((c) => c !== appliedPromo.code)
            : (prev.redeemedCoupons || []);

        return {
          ...prev,
          balance: nextBalance,
          loyaltyPoints: prev.loyaltyPoints + earnedPts,
          addresses: updatedAddresses,
          paymentMethods: updatedPayments,
          redeemedCoupons: remainingCoupons,
          orderHistory: [newOrder, ...(prev.orderHistory || [])]
        };
      });

      if (appliedPromo?.source === 'api') {
        void redeemPromoCode(appliedPromo.code);
      }
      onAddOrder(newOrder);
      onClearCart();
      onAddToast('Order Dispatched', `Invoice generated! Earned +${earnedPts} Loyalty Points.`, 'success');
      onClose();
    } catch (err) {
      onAddToast('Gateway Rejection', err instanceof Error ? err.message : 'Transaction failed.', 'warning');
    } finally {
      setMpuCvv('');
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-end">
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-white dark:bg-[#0B1220] w-full max-w-xl h-full flex flex-col overflow-hidden border-l border-black/[0.06] dark:border-white/[0.08] font-sans"
      >
        {/* Header */}
        <div className="p-3 sm:p-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-mist dark:bg-[#0B1220] shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 pr-1">
            <ShoppingCart className="w-5 h-5 text-[#0284c7] shrink-0" />
            <h3 className="font-display font-semibold text-base sm:text-lg tracking-[-0.02em] text-[#0f172a] dark:text-[#e7eef5] truncate">
              {checkoutStep === 'cart' ? 'Your cart' : 'Checkout'}
            </h3>
            <span className="text-[11px] sm:text-xs bg-[#e0f2fe] text-[#0284c7] dark:bg-sky-500/15 dark:text-sky-300 font-medium px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
              {cart.length} {cart.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Multi Currency Switcher */}
            <button
              onClick={() => setCurrency(currency === 'MMK' ? 'USD' : 'MMK')}
              className="text-[10px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-[#121a24] text-slate-600 dark:text-slate-300 px-2 py-1 rounded-md flex items-center gap-1 transition-colors border border-slate-200 dark:border-white/5 shrink-0 cursor-pointer whitespace-nowrap"
              title="Toggle Currency"
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span>{currency === 'MMK' ? 'MMK' : 'USD'}</span>
            </button>

            <button
              id="close-cart-btn"
              onClick={onClose}
              className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-[#1a242f] text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-white transition-colors shrink-0"
              aria-label="Close cart drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Indicator Panel */}
        {checkoutStep !== 'cart' && (
          <div className="bg-mist dark:bg-[#121a24] p-3 border-b border-black/[0.06] dark:border-white/[0.08] flex justify-between items-center text-xs shrink-0 font-medium">
            {[
              { id: 'shipping', label: '1. Shipping' },
              { id: 'payment', label: '2. Billing' },
              { id: 'confirm', label: '3. Review' }
            ].map((step, idx) => {
              const active = checkoutStep === step.id;
              const completed =
                (checkoutStep === 'payment' && idx < 1) ||
                (checkoutStep === 'confirm' && idx < 2);

              return (
                <div key={step.id} className="flex items-center gap-1">
                  <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-semibold ${
                    active ? 'bg-[#0284c7] text-white' : completed ? 'bg-[#e0f2fe] text-[#0284c7]' : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                  }`}>
                    {completed ? '✓' : idx + 1}
                  </span>
                  <span className={active ? 'text-[#0284c7] font-semibold' : 'text-slate-400'}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Scrollable Container */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          {/* STEP 1: CART DETAILS */}
          {checkoutStep === 'cart' && (
            <div className="space-y-4">
              {cart.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <ShoppingCart className="w-12 h-12 mx-auto text-slate-300" />
                  <div>
                    <p className="font-semibold text-slate-700 dark:text-slate-300">Your shopping bag is empty</p>
                    <p className="text-xs text-slate-400 mt-1">Add flagship gadgets or specialty Shan tofu to get started.</p>
                  </div>
                  <button
                    onClick={onClose}
                    className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold rounded-lg"
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div
                      key={`${item.item.id}-${item.isSubscription}-${item.selectedColor || 'default'}-${item.selectedStorage || 'std'}`}
                      className="p-3 bg-white dark:bg-[#121a24] border border-slate-100 dark:border-white/5 rounded-xl flex gap-3 relative"
                    >
                      <ProductImage
                        src={item.item.imageUrl}
                        alt={item.item.name}
                        className="w-16 h-16 rounded-lg object-cover bg-slate-50 shrink-0"
                      />
                      <div className="flex-1 min-w-0 pr-6">
                        <div className="flex items-start justify-between">
                          <h4 className="font-bold text-sm text-slate-800 dark:text-white leading-tight truncate">
                            {item.item.name}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-400 font-medium">
                          {[item.selectedColorLabel, item.selectedStorage, item.item.unit]
                            .filter(Boolean)
                            .join(' · ') || `Unit: ${item.item.unit}`}
                        </p>

                        <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-50 dark:border-white/5">
                          {/* Qty edit */}
                          <div className="flex items-center border border-slate-100 dark:border-white/10 rounded-md bg-slate-50 dark:bg-[#121a24] overflow-hidden text-xs">
                            <button
                              onClick={() =>
                                onUpdateCartQty(
                                  item.item.id,
                                  item.isSubscription,
                                  item.quantity - 1,
                                  item.selectedColor,
                                  item.selectedStorage
                                )
                              }
                              className="px-2 py-0.5 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              -
                            </button>
                            <span className="px-2 font-mono font-semibold">{item.quantity}</span>
                            <button
                              onClick={() =>
                                onUpdateCartQty(
                                  item.item.id,
                                  item.isSubscription,
                                  item.quantity + 1,
                                  item.selectedColor,
                                  item.selectedStorage
                                )
                              }
                              className="px-2 py-0.5 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right">
                            <span className="text-xs text-slate-400 font-mono block">
                              {item.quantity}x {item.item.price.toLocaleString()} MMK
                            </span>
                            <span className="font-mono text-sm font-bold text-slate-800 dark:text-white">
                              {formatPrice(item.item.price * item.quantity)}
                            </span>
                          </div>
                        </div>

                        {/* Subscription badge details */}
                        {item.isSubscription && (
                          <div className="bg-[#e0f2fe]/40 px-2 py-1 rounded-md text-[10px] text-sky-400 font-bold uppercase mt-2 border border-[#0284c7]/10 flex justify-between items-center">
                            <span>🔁 Subscription: {item.frequency}</span>
                            <span className="text-[9px] lowercase text-slate-400">Cancel or skip anytime</span>
                          </div>
                        )}
                      </div>

                      {/* Remove button */}
                      <button
                        onClick={() =>
                          onRemoveFromCart(
                            item.item.id,
                            item.isSubscription,
                            item.selectedColor,
                            item.selectedStorage
                          )
                        }
                        className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a242f] hover:text-slate-600 dark:hover:text-white transition-colors"
                        aria-label="Remove item"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Dynamic Expected Delivery Time Feature Card in Step 1 */}
              {cart.length > 0 && (
                <div className="bg-linear-to-r from-sky-950/20 via-slate-900/40 to-slate-900/40 border border-[#0284c7]/20 rounded-2xl p-4 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-[#e0f2fe] text-[#0284c7] dark:text-sky-400 rounded-xl border border-[#0284c7]/20">
                        <Timer className="w-4 h-4" />
                      </div>
                      <div>
                        <h5 className="font-semibold text-xs text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                          Expected Delivery Time
                        </h5>
                        <p className="text-[11px] text-slate-400">Calculated for {estimatedDeliveryInfo.zone}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${estimatedDeliveryInfo.trafficBadgeStyle}`}>
                      {estimatedDeliveryInfo.trafficTag}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-black/30 p-3 rounded-xl border border-slate-200/80 dark:border-white/5 grid grid-cols-2 gap-3 items-center">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Estimated Arrival Window</span>
                      <span className="text-sm font-semibold font-mono text-[#0284c7] dark:text-sky-400 mt-0.5 block">
                        {estimatedDeliveryInfo.isToday ? estimatedDeliveryInfo.clockRange : estimatedDeliveryInfo.durationRange}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block font-mono">
                        {estimatedDeliveryInfo.isToday ? `Dispatch window: ${estimatedDeliveryInfo.durationRange}` : `Scheduled: ${estimatedDeliveryInfo.formattedDate}`}
                      </span>
                    </div>
                    <div className="border-l border-slate-200 dark:border-white/10 pl-3 space-y-1 text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-[#0284c7] shrink-0" />
                        <span className="truncate">{estimatedDeliveryInfo.hub} ({estimatedDeliveryInfo.distanceKm} km)</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <Truck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="truncate">{estimatedDeliveryInfo.trafficCondition}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: SHIPPING & DELIVERY */}
          {checkoutStep === 'shipping' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-display font-bold text-base text-slate-800 dark:text-white">Where should we deliver?</h4>
                <p className="text-xs text-slate-400">Select a pre-saved secure coordinate, or enter a new address.</p>
              </div>

              <div className="space-y-2.5">
                {profile.addresses.map(addr => (
                  <label
                    key={addr.id}
                    className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                      selectedAddressId === addr.id
                        ? 'border-[#0284c7] bg-[#e0f2fe]/40'
                        : 'border-slate-200 dark:border-white/10 hover:bg-[#161616]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryAddress"
                      checked={selectedAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                      className="mt-1"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-white">{addr.name}</span>
                        {addr.isDefault && <span className="text-[9px] bg-white/10 text-slate-500 border px-1 rounded-sm">Default</span>}
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-1">{addr.addressLine}, {addr.city}</p>
                      <p className="text-slate-400 font-mono mt-1">📞 {addr.phone}</p>
                    </div>
                  </label>
                ))}

                {/* Manual Address Selector */}
                <label
                  className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                    selectedAddressId === 'manual'
                      ? 'border-[#0284c7] bg-[#e0f2fe]/40'
                      : 'border-slate-200 dark:border-white/10 hover:bg-[#161616]'
                  }`}
                >
                  <input
                    type="radio"
                    name="deliveryAddress"
                    checked={selectedAddressId === 'manual'}
                    onChange={() => setSelectedAddressId('manual')}
                    className="mt-1"
                  />
                  <div className="flex-1 text-xs">
                    <span className="font-bold text-slate-800 dark:text-white">Custom / New Delivery Coordinates</span>
                    <p className="text-slate-400">Input a new delivery address.</p>
                  </div>
                </label>
              </div>

              {selectedAddressId === 'manual' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="p-4 bg-slate-50 dark:bg-[#121a24] border border-slate-200 dark:border-white/10 rounded-xl space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Recipient Name</label>
                      <input
                        type="text"
                        value={manualAddress.name}
                        onChange={e => {
                          setManualAddress({ ...manualAddress, name: e.target.value });
                          if (addressErrors.name) setAddressErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        aria-invalid={Boolean(addressErrors.name)}
                        className={`w-full px-3 py-1.5 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-md ${
                          addressErrors.name ? 'border-red-400' : 'border-slate-200 dark:border-white/10'
                        }`}
                      />
                      {addressErrors.name ? (
                        <p className="mt-1 text-[10px] text-red-500">{addressErrors.name}</p>
                      ) : null}
                    </div>
                    <div>
                      <label id="pickup-zone-label" className="block text-[10px] font-bold text-slate-500 uppercase">Pickup Zone</label>
                      <Select
                        size="sm"
                        aria-labelledby="pickup-zone-label"
                        value={manualAddress.zone}
                        onChange={(zone) => setManualAddress({ ...manualAddress, zone })}
                        options={DELIVERY_ZONES}
                        className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121a24] text-slate-800 dark:text-white rounded-md"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Delivery Address</label>
                      <input
                        type="text"
                        placeholder="No. 45, Golden Valley Road, Bahan"
                        value={manualAddress.addressLine}
                        onChange={e => {
                          setManualAddress({ ...manualAddress, addressLine: e.target.value });
                          if (addressErrors.addressLine) {
                            setAddressErrors((prev) => ({ ...prev, addressLine: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(addressErrors.addressLine)}
                        className={`w-full px-3 py-1.5 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-md ${
                          addressErrors.addressLine ? 'border-red-400' : 'border-slate-200 dark:border-white/10'
                        }`}
                      />
                      {addressErrors.addressLine ? (
                        <p className="mt-1 text-[10px] text-red-500">{addressErrors.addressLine}</p>
                      ) : null}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Contact Phone</label>
                      <input
                        type="tel"
                        placeholder="09971234567"
                        value={manualAddress.phone}
                        onChange={e => {
                          setManualAddress({ ...manualAddress, phone: e.target.value });
                          if (addressErrors.phone) setAddressErrors((prev) => ({ ...prev, phone: undefined }));
                        }}
                        aria-invalid={Boolean(addressErrors.phone)}
                        className={`w-full px-3 py-1.5 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-md ${
                          addressErrors.phone ? 'border-red-400' : 'border-slate-200 dark:border-white/10'
                        }`}
                      />
                      {addressErrors.phone ? (
                        <p className="mt-1 text-[10px] text-red-500">{addressErrors.phone}</p>
                      ) : null}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Zip Code</label>
                      <input
                        type="text"
                        placeholder="11201"
                        value={manualAddress.zipCode}
                        onChange={e => {
                          setManualAddress({ ...manualAddress, zipCode: e.target.value });
                          if (addressErrors.zipCode) setAddressErrors((prev) => ({ ...prev, zipCode: undefined }));
                        }}
                        aria-invalid={Boolean(addressErrors.zipCode)}
                        className={`w-full px-3 py-1.5 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-md ${
                          addressErrors.zipCode ? 'border-red-400' : 'border-slate-200 dark:border-white/10'
                        }`}
                      />
                      {addressErrors.zipCode ? (
                        <p className="mt-1 text-[10px] text-red-500">{addressErrors.zipCode}</p>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Dynamic Expected Delivery Time Indicator */}
              <div className="bg-[#e0f2fe]/40 border border-[#0284c7]/20 rounded-xl p-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 bg-[#e0f2fe] text-[#0284c7] dark:text-sky-400 rounded-lg">
                    <Timer className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-white block">
                      Estimated Arrival: {estimatedDeliveryInfo.clockRange}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {estimatedDeliveryInfo.zone} Zone • {estimatedDeliveryInfo.durationRange} ({estimatedDeliveryInfo.trafficCondition})
                    </span>
                  </div>
                </div>
                <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border ${estimatedDeliveryInfo.trafficBadgeStyle}`}>
                  {estimatedDeliveryInfo.trafficTag}
                </span>
              </div>

              {/* Delivery Scheduling picker */}
              <div className="border-t border-slate-150 dark:border-white/5 pt-4 mt-4 space-y-3">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-sky-400" />
                  <h5 className="font-display font-bold text-xs text-slate-800 dark:text-white uppercase tracking-wider">
                    Schedule Your Delivery
                  </h5>
                </div>
                <p className="text-[11px] text-slate-400">
                  Select your preferred dispatch arrival window. Sealed packaging protects devices in transit.                </p>

                {/* Date select row */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Available Dates</label>
                  <div className="grid grid-cols-2 gap-2">
                    {availableDates.map(d => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => setSelectedDate(d.value)}
                        className={`p-2.5 border rounded-xl text-xs font-bold transition-all text-center cursor-pointer flex flex-col items-center justify-center ${
                          selectedDate === d.value
                            ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0284c7] font-semibold shadow-xs'
                            : 'border-slate-200 dark:border-white/5 bg-white dark:bg-[#121a24] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/10'
                        }`}
                      >
                        <span className="text-[10px] opacity-75 font-mono">{d.value}</span>
                        <span className="mt-0.5 leading-none">{d.label.split(',')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Time slot select row */}
                <div className="space-y-1 pt-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> Choose Time Slot
                  </label>
                  <div className="space-y-1.5">
                    {timeSlots.map(slot => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedTimeSlot(slot)}
                        className={`w-full p-2.5 border rounded-xl text-xs text-left transition-all cursor-pointer flex items-center justify-between ${
                          selectedTimeSlot === slot
                            ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0284c7] font-bold shadow-xs'
                            : 'border-slate-200 dark:border-white/5 bg-white dark:bg-[#121a24] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/10'
                        }`}
                      >
                        <span className="font-mono">{slot.split(' (')[0]}</span>
                        <span className="text-[9px] font-semibold opacity-75 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-full">
                          {slot.substring(slot.indexOf('(') + 1, slot.indexOf(')'))}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* STEP 3: PAYMENT GATEWAY SELECTION */}
          {checkoutStep === 'payment' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-display font-bold text-base text-slate-800 dark:text-white">Secure Payment Methods</h4>
                <p className="text-xs text-slate-400">Select pre-saved details, choose an integrated digital wallet, or pay on delivery.</p>
              </div>

              {/* Saved payments lists */}
              <div className="space-y-2.5">
                {profile.paymentMethods.map(pay => {
                  const label = {
                    kbzpay: 'KBZPay Wallet',
                    wavepay: 'WavePay Wallet',
                    ayapay: 'AYA Pay Wallet',
                    mmqr: 'MMQR (National Standard QR)',
                    mpu: 'MPU Card',
                    digital_wallet: 'App Balance',
                    apple_pay: 'Apple Pay',
                    google_pay: 'Google Pay'
                  }[pay.type];

                  return (
                    <label
                      key={pay.id}
                      className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                        selectedPaymentId === pay.id
                          ? 'border-[#0284c7] bg-[#e0f2fe]/40'
                          : 'border-slate-200 dark:border-white/10 hover:bg-[#161616]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={selectedPaymentId === pay.id}
                        onChange={() => setSelectedPaymentId(pay.id)}
                        className="mt-1"
                      />
                      <div className="flex-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                            {label}
                            {pay.type === 'mmqr' && (
                              <span className="text-[9px] bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 px-1.5 py-0.2 rounded font-mono font-bold">INTEROPERABLE</span>
                            )}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 bg-white/10 dark:bg-white/10 px-1.5 rounded">
                            {pay.type === 'mpu' ? pay.maskedCardNumber : pay.accountNumber}
                          </span>
                        </div>
                        <p className="text-slate-400 mt-1">Holder: {pay.accountName}</p>
                      </div>
                    </label>
                  );
                })}

                {/* Custom input */}
                <label
                  className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                    selectedPaymentId === 'manual'
                      ? 'border-[#0284c7] bg-[#e0f2fe]/40'
                      : 'border-slate-200 dark:border-white/10 hover:bg-[#161616]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={selectedPaymentId === 'manual'}
                    onChange={() => setSelectedPaymentId('manual')}
                    className="mt-1"
                  />
                  <div className="flex-1 text-xs">
                    <span className="font-bold text-slate-800 dark:text-white">Pay via MMQR Code or Alternative Gateways</span>
                    <p className="text-slate-400">Generate instant MMQR Code or input KBZPay, WavePay, AYA Pay or MPU parameters.</p>
                  </div>
                </label>
              </div>

              {selectedPaymentId === 'manual' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="p-4 bg-slate-50 dark:bg-[#121a24] border border-slate-200 dark:border-white/10 rounded-xl space-y-4"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Provider / Gateway Selection</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {[
                        { id: 'mmqr', label: '🇲🇲 MMQR Standard' },
                        { id: 'kbzpay', label: 'KBZPay' },
                        { id: 'wavepay', label: 'WavePay' },
                        { id: 'ayapay', label: 'AYA Pay' },
                        { id: 'mpu', label: 'MPU Card' }
                      ].map(prov => (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => {
                            setManualPayment({
                              ...manualPayment,
                              type: prov.id as PaymentMethod['type'],
                              accountNumber: '',
                              cardExpiry: '',
                            });
                            setMpuCvv('');
                            setPaymentErrors({});
                          }}
                          className={`px-2.5 py-2 border rounded-lg text-xs font-bold transition-all text-center flex items-center justify-center ${
                            manualPayment.type === prov.id
                              ? 'bg-[#0284c7] border-[#0284c7] text-white font-semibold shadow-sm'
                              : 'bg-white dark:bg-[#121a24] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#0284c7]/50'
                          }`}
                        >
                          {prov.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* SPECIAL MMQR INTERACTIVE GENERATOR CARD */}
                  {manualPayment.type === 'mmqr' ? (
                    <div className="p-4 bg-white dark:bg-[#0B1220] border border-[#0284c7]/25 dark:border-[#0284c7]/20 rounded-xl space-y-4 shadow-sm">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-[#0284c7] text-white rounded-lg">
                            <QrCode className="w-5 h-5" />
                          </div>
                          <div>
                            <h5 className="font-semibold text-xs text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
                              Myanmar MMQR
                              <span className="bg-[#0284c7]/10 text-[#0284c7] dark:text-sky-400 text-[9px] px-1.5 py-0.5 rounded-full border border-[#0284c7]/20 uppercase font-mono">
                                Storefront demo
                              </span>
                            </h5>
                            <p className="text-[11px] text-slate-400">
                              Demo QR only — no real bank settlement. Confirm after you would scan in a live flow.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4 bg-mist/60 dark:bg-[#121a24] p-4 rounded-xl border border-slate-200/80 dark:border-white/5">
                        <div className="relative p-3 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col items-center shrink-0">
                          <div
                            key={mmqrSessionKey}
                            className={`relative w-32 h-32 bg-slate-900 rounded-lg p-2 flex flex-col justify-between overflow-hidden ${
                              mmqrSecondsLeft <= 0 ? 'opacity-40' : ''
                            }`}
                          >
                            <div className="grid grid-cols-6 gap-1 w-full h-full opacity-90">
                              {Array.from({ length: 36 }).map((_, i) => (
                                <div
                                  key={i}
                                  className={`${
                                    ((i + mmqrSessionKey) * 7 + 3) % 5 === 0 || i % 2 === 0
                                      ? 'bg-white'
                                      : 'bg-slate-900'
                                  } rounded-xs`}
                                />
                              ))}
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="bg-[#0284c7] text-white font-mono font-semibold text-[9px] px-1.5 py-0.5 rounded shadow-sm border border-white uppercase">
                                MMQR
                              </div>
                            </div>
                          </div>
                          <span className="text-[9px] font-mono font-bold text-slate-500 mt-1">
                            {mmqrSecondsLeft <= 0 ? 'SESSION EXPIRED' : 'DEMO QR PAYLOAD'}
                          </span>
                        </div>

                        <div className="flex-1 space-y-2 text-xs w-full">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Merchant</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">Pixel Tech</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Amount</span>
                            <span className="font-mono font-semibold text-[#0284c7] dark:text-sky-400 text-sm">
                              {formatPrice(grandTotal)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Session</span>
                            <span
                              className={`font-mono font-bold flex items-center gap-1 ${
                                mmqrSecondsLeft <= 0
                                  ? 'text-red-500'
                                  : mmqrSecondsLeft < 60
                                    ? 'text-orange-500'
                                    : 'text-[#0284c7] dark:text-sky-400'
                              }`}
                            >
                              <Timer className="w-3 h-3" />
                              {mmqrSecondsLeft <= 0 ? 'Expired' : mmqrTimerLabel}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center gap-1 overflow-x-auto">
                            {['KBZPay', 'CB Pay', 'WavePay', 'AYA Pay', 'UAB', 'Yoma'].map((bank) => (
                              <span
                                key={bank}
                                className="text-[9px] font-bold px-1.5 py-0.5 bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 rounded whitespace-nowrap"
                              >
                                {bank}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        {mmqrSecondsLeft <= 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              resetMmqrSession();
                              setManualPayment((prev) => ({
                                ...prev,
                                type: 'mmqr',
                                accountNumber: '',
                                accountName: profile.name,
                              }));
                              onAddToast('MMQR refreshed', 'New demo session started (10:00).', 'info');
                            }}
                            className="flex-1 py-2 px-3 border border-[#0284c7]/40 bg-[#0284c7]/5 hover:bg-[#0284c7]/10 text-[#0284c7] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Refresh demo session</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const mmqrPayload = `00020101021229370012MMQR.MYANMAR0115PIXELTECH_MMR5204541153031045405${grandTotal}5802MM5921Pixel Tech6006Yangon62170513PT_${Date.now().toString().slice(-6)}`;
                                try {
                                  await navigator.clipboard.writeText(mmqrPayload);
                                  setMmqrCopied(true);
                                  setTimeout(() => setMmqrCopied(false), 2500);
                                  onAddToast('Demo payload copied', 'MMQR demo string copied — not a live merchant code.', 'info');
                                } catch {
                                  onAddToast('Clipboard unavailable', 'Copy failed — try again.', 'warning');
                                }
                              }}
                              className="flex-1 py-2 px-3 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-[#1a242f] text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              {mmqrCopied ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#0284c7]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{mmqrCopied ? 'Copied' : 'Copy demo string'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={mmqrVerified}
                              onClick={() => {
                                const txnId = `MMQR_DEMO_${Math.floor(100000 + Math.random() * 900000)}`;
                                setManualPayment({
                                  ...manualPayment,
                                  type: 'mmqr',
                                  accountName: `${profile.name} (MMQR demo)`,
                                  accountNumber: txnId,
                                });
                                setMmqrVerified(true);
                                onAddToast(
                                  'Demo payment confirmed',
                                  `Storefront demo only — ${formatPrice(grandTotal)} marked confirmed. No bank charge.`,
                                  'success'
                                );
                              }}
                              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default ${
                                mmqrVerified
                                  ? 'bg-[#0284c7] text-white font-semibold'
                                  : 'bg-[#0284c7] hover:bg-[#0369a1] text-white shadow-sm'
                              }`}
                            >
                              {mmqrVerified ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                              <span>{mmqrVerified ? 'Confirmed (demo)' : 'I’ve paid — confirm'}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ) : manualPayment.type === 'mpu' ? (
                    <div className="space-y-3">
                      <p className="text-[11px] text-slate-400">
                        MPU debit demo — validated in-browser only. CVV is never saved.
                      </p>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Cardholder name
                        </label>
                        <input
                          type="text"
                          value={manualPayment.accountName}
                          onChange={(e) => {
                            setManualPayment({ ...manualPayment, accountName: e.target.value });
                            if (paymentErrors.accountName) {
                              setPaymentErrors((prev) => ({ ...prev, accountName: undefined }));
                            }
                          }}
                          aria-invalid={Boolean(paymentErrors.accountName)}
                          className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-lg ${
                            paymentErrors.accountName
                              ? 'border-red-400'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        />
                        {paymentErrors.accountName ? (
                          <p className="mt-1 text-[10px] text-red-500">{paymentErrors.accountName}</p>
                        ) : null}
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Card number
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-number"
                          placeholder="1234 5678 9012 3456"
                          value={manualPayment.accountNumber}
                          onChange={(e) => {
                            setManualPayment({
                              ...manualPayment,
                              accountNumber: formatCardNumberInput(e.target.value),
                            });
                            if (paymentErrors.accountNumber) {
                              setPaymentErrors((prev) => ({ ...prev, accountNumber: undefined }));
                            }
                          }}
                          aria-invalid={Boolean(paymentErrors.accountNumber)}
                          className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs font-mono text-slate-800 dark:text-white rounded-lg tracking-wider ${
                            paymentErrors.accountNumber
                              ? 'border-red-400'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        />
                        {paymentErrors.accountNumber ? (
                          <p className="mt-1 text-[10px] text-red-500">{paymentErrors.accountNumber}</p>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Expiry (MM/YY)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            placeholder="08/28"
                            value={manualPayment.cardExpiry}
                            onChange={(e) => {
                              setManualPayment({
                                ...manualPayment,
                                cardExpiry: formatCardExpiryInput(e.target.value),
                              });
                              if (paymentErrors.cardExpiry) {
                                setPaymentErrors((prev) => ({ ...prev, cardExpiry: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(paymentErrors.cardExpiry)}
                            className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs font-mono text-slate-800 dark:text-white rounded-lg ${
                              paymentErrors.cardExpiry
                                ? 'border-red-400'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          />
                          {paymentErrors.cardExpiry ? (
                            <p className="mt-1 text-[10px] text-red-500">{paymentErrors.cardExpiry}</p>
                          ) : null}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            CVV
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            placeholder="•••"
                            maxLength={4}
                            value={mpuCvv}
                            onChange={(e) => {
                              setMpuCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
                              if (paymentErrors.cvv) {
                                setPaymentErrors((prev) => ({ ...prev, cvv: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(paymentErrors.cvv)}
                            className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs font-mono text-slate-800 dark:text-white rounded-lg ${
                              paymentErrors.cvv
                                ? 'border-red-400'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          />
                          {paymentErrors.cvv ? (
                            <p className="mt-1 text-[10px] text-red-500">{paymentErrors.cvv}</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Holder full name
                        </label>
                        <input
                          type="text"
                          value={manualPayment.accountName}
                          onChange={(e) => {
                            setManualPayment({ ...manualPayment, accountName: e.target.value });
                            if (paymentErrors.accountName) {
                              setPaymentErrors((prev) => ({ ...prev, accountName: undefined }));
                            }
                          }}
                          aria-invalid={Boolean(paymentErrors.accountName)}
                          className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-lg ${
                            paymentErrors.accountName
                              ? 'border-red-400'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        />
                        {paymentErrors.accountName ? (
                          <p className="mt-1 text-[10px] text-red-500">{paymentErrors.accountName}</p>
                        ) : null}
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Associated phone number
                        </label>
                        <input
                          type="text"
                          placeholder="09971234567"
                          value={manualPayment.accountNumber}
                          onChange={(e) => {
                            setManualPayment({ ...manualPayment, accountNumber: e.target.value });
                            if (paymentErrors.accountNumber) {
                              setPaymentErrors((prev) => ({ ...prev, accountNumber: undefined }));
                            }
                          }}
                          aria-invalid={Boolean(paymentErrors.accountNumber)}
                          className={`w-full px-3 py-2 border bg-white dark:bg-[#121a24] text-xs text-slate-800 dark:text-white rounded-lg ${
                            paymentErrors.accountNumber
                              ? 'border-red-400'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        />
                        {paymentErrors.accountNumber ? (
                          <p className="mt-1 text-[10px] text-red-500">{paymentErrors.accountNumber}</p>
                        ) : null}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Digital Wallets shortcuts (Google Pay & Apple Pay) */}
              <div className="border-t border-slate-200 dark:border-white/10 pt-4">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2.5">Express Digital Wallets</p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      setManualPayment({
                        type: 'apple_pay',
                        accountName: profile.name,
                        accountNumber: 'ApplePay_Token',
                        cardExpiry: '',
                      });
                      setMpuCvv('');
                      setSelectedPaymentId('manual');
                      onAddToast('Apple Pay Linked', 'Authorizing via biometric face ID simulation...', 'success');
                    }}
                    className="h-10 bg-black dark:bg-white text-white dark:text-black rounded-xl font-bold flex items-center justify-center gap-1.5 text-xs transition-opacity hover:opacity-90 cursor-pointer shadow-sm"
                  >
                    <span> Apple Pay</span>
                  </button>
                  <button
                    onClick={() => {
                      setManualPayment({
                        type: 'google_pay',
                        accountName: profile.name,
                        accountNumber: 'GooglePay_Token',
                        cardExpiry: '',
                      });
                      setMpuCvv('');
                      setSelectedPaymentId('manual');
                      onAddToast('Google Pay Linked', 'Authorized payment token successfully.', 'success');
                    }}
                    className="h-10 bg-slate-50 hover:bg-slate-100 dark:bg-[#121a24] dark:hover:bg-[#1a242f] text-slate-800 dark:text-white border border-slate-200 dark:border-white/10 rounded-xl font-bold flex items-center justify-center gap-2 text-xs cursor-pointer shadow-sm"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.1-.21-.19-.43-.27-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Google Pay</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: ORDER CONFIRMATION & BILLING DISCLOSURES */}
          {checkoutStep === 'confirm' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-display font-bold text-base text-slate-800 dark:text-white">Review & Authorize</h4>
                <p className="text-xs text-slate-400">Finalize your order values, delivery coordinates, and recurring conditions.</p>
              </div>

              {/* Order summaries */}
              <div className="bg-slate-50 dark:bg-[#121a24] p-4 border border-slate-200 dark:border-white/10 rounded-xl space-y-3">
                <div className="flex items-center justify-between text-xs pb-3 border-b border-white/10">
                  <div>
                    <span className="font-semibold block text-slate-500">DELIVER TO</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{activeAddress?.name}</span>
                    <p className="text-slate-400">{activeAddress?.addressLine}</p>
                  </div>
                  <div>
                    <span className="font-semibold block text-slate-500">BILLING VIA</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">{activePayment?.type}</span>
                    <p className="text-slate-400 font-mono text-[10px]">{activePayment?.maskedCardNumber || activePayment?.accountNumber}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pb-3 border-b border-white/10">
                  <div>
                    <span className="font-semibold block text-slate-500">SCHEDULED ARRIVAL</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                      <Calendar className="w-3.5 h-3.5 text-sky-400" /> {selectedDate}
                    </span>
                    <p className="text-slate-400 flex items-center gap-1 mt-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500" /> {selectedTimeSlot}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold block text-slate-500">EXPECTED DELIVERY WINDOW</span>
                    <span className="font-semibold font-mono text-[#0284c7] dark:text-sky-400 text-xs block mt-0.5">
                      {estimatedDeliveryInfo.clockRange}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-1 font-mono">
                      {estimatedDeliveryInfo.durationRange} ({estimatedDeliveryInfo.zone})
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  {cart.map(itm => (
                    <div
                      key={`${itm.item.id}-${itm.isSubscription}-${itm.selectedColor || 'default'}-${itm.selectedStorage || 'std'}`}
                      className="flex justify-between items-baseline"
                    >
                      <span className="text-slate-600 dark:text-slate-300 truncate max-w-xs">
                        {itm.quantity}x {itm.item.name}
                        {[itm.selectedColorLabel, itm.selectedStorage].filter(Boolean).length
                          ? ` · ${[itm.selectedColorLabel, itm.selectedStorage].filter(Boolean).join(' · ')}`
                          : ''}
                      </span>
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                        {formatPrice(itm.item.price * itm.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recurring Subscription Disclosures */}
              {hasSubscription && (
                <div className="p-3.5 bg-sky-50/5 border border-[#0284c7]/10 rounded-xl flex gap-3">
                  <Smartphone className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-sky-200 space-y-1.5">
                    <p className="font-semibold uppercase tracking-wider text-[10px]">Recurring Subscription Disclosure</p>
                    <p className="leading-relaxed">
                      By placing this order, you authorize the secure payment gateway to bill your chosen method automatically. Your next delivery cycle begins in 7 days, fully customizable from your profile tab. Cancel or modify anytime with zero penalty.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Invoice Summary and action footer */}
        <div className="p-4 md:p-6 border-t border-black/[0.06] dark:border-white/[0.08] bg-mist dark:bg-[#0B1220] space-y-4 shrink-0">
          {checkoutStep === 'cart' && cart.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Promo or loyalty code (PIXEL10, WELCOME5K…)"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value);
                    if (couponError) setCouponError(undefined);
                  }}
                  aria-invalid={Boolean(couponError)}
                  className={`flex-1 px-3 py-1.5 border bg-white dark:bg-[#121a24] rounded-lg text-xs text-slate-800 dark:text-white focus:outline-hidden ${
                    couponError ? 'border-red-400' : 'border-slate-200 dark:border-[#161616]'
                  }`}
                />
                <button
                  onClick={() => void applyCoupon()}
                  disabled={couponBusy}
                  className="px-3 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {couponBusy ? '…' : 'Apply'}
                </button>
              </div>
              {couponError ? <p className="text-[10px] text-red-500">{couponError}</p> : null}
              {appliedPromo && !couponError ? (
                <p className="text-[10px] text-[#0284c7] dark:text-sky-400">
                  Applied {appliedPromo.code}
                  {appliedPromo.label ? ` · ${appliedPromo.label}` : ''}
                </p>
              ) : null}
            </div>
          )}

          {cart.length > 0 && (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{formatPrice(subtotal)}</span>
              </div>
              {appliedDiscount > 0 && (
                <div className="flex justify-between text-[#0284c7] font-bold">
                  <span>{appliedPromo?.code || 'Promo'} discount</span>
                  <span className="font-mono">-{formatPrice(appliedDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Delivery charges</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold">
                <span className="text-slate-800 dark:text-white">Grand Total</span>
                <span className="font-mono text-[#0284c7] dark:text-sky-300 font-semibold text-base">
                  {formatPrice(grandTotal)}
                </span>
              </div>
            </div>
          )}

          {/* Secure Gate Banner */}
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748b] dark:text-[#8a9eb0]">
            <Lock className="w-3.5 h-3.5" />
            <span>Secure checkout</span>
          </div>

          {/* Checkout Steps Control Buttons */}
          {cart.length > 0 && (
            <div className="flex gap-3">
              {checkoutStep !== 'cart' && (
                <button
                  onClick={() => {
                    if (checkoutStep === 'shipping') setCheckoutStep('cart');
                    else if (checkoutStep === 'payment') setCheckoutStep('shipping');
                    else if (checkoutStep === 'confirm') setCheckoutStep('payment');
                  }}
                  className="px-4 py-3 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-[#161616] text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
              )}

              <button
                id="main-checkout-action"
                onClick={() => {
                  if (checkoutStep === 'cart') setCheckoutStep('shipping');
                  else if (checkoutStep === 'shipping') {
                    if (!activeAddress && selectedAddressId !== 'manual') {
                      onAddToast('Missing Address', 'Add or select a delivery address first.', 'warning');
                      return;
                    }
                    if (!validateShippingStep()) return;
                    setCheckoutStep('payment');
                  } else if (checkoutStep === 'payment') {
                    if (!activePayment && selectedPaymentId !== 'manual') {
                      onAddToast('Missing Billing', 'Select or add a payment method first.', 'warning');
                      return;
                    }
                    if (!validatePaymentStep()) return;
                    setCheckoutStep('confirm');
                  } else if (checkoutStep === 'confirm') handleCheckoutSubmit();
                }}
                disabled={isProcessing}
                className="flex-1 py-3 bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>
                  {checkoutStep === 'cart' && 'Proceed to Shipping'}
                  {checkoutStep === 'shipping' && 'Proceed to Payment'}
                  {checkoutStep === 'payment' && 'Review final parameters'}
                  {checkoutStep === 'confirm' && (isProcessing ? 'Authorizing Gateway...' : `Authorize & Pay ${formatPrice(grandTotal)}`)}
                </span>
                {checkoutStep !== 'confirm' && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>

        {/* Secure Authorization Overlay */}
        <AnimatePresence>
          {isProcessing && (
            <div className="absolute inset-0 bg-black/80 backdrop-blur-xs z-50 flex flex-col items-center justify-center p-6 text-center">
              <div className="relative mb-6">
                <div className="w-16 h-16 border-4 border-[#0284c7] border-t-transparent rounded-full animate-spin" />
                <Lock className="w-6 h-6 text-sky-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h4 className="font-display font-semibold text-lg text-white">Bank Authorization In Progress</h4>
              <p className="text-xs text-sky-400 font-mono max-w-sm mt-3 animate-pulse">
                {processingStatus}
              </p>
              <p className="text-[10px] text-slate-500 mt-8">
                Compliance ID: MD_PCI_9921 • Please do not reload or leave this pane.
              </p>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
