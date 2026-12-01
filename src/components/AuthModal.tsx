'use client';

import React, { useEffect, useState } from 'react';
import { Cpu, X } from 'lucide-react';
import { motion } from 'motion/react';
import { AuthMode } from '@/lib/authValidation';
import type { AuthUser } from '@/lib/authApi';
import AuthForm from '@/components/AuthForm';

type AuthModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, displayName: string) => void;
  onAddToast: (title: string, msg: string, type: 'success' | 'warning' | 'info') => void;
  initialMode?: AuthMode;
};

export default function AuthModal({
  isOpen,
  onClose,
  onAuthenticated,
  onAddToast,
  initialMode = 'login',
}: AuthModalProps) {
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setFormKey((k) => k + 1);
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-end justify-center sm:items-center p-0 sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/45 cursor-pointer"
        aria-label="Close sign in"
        onClick={onClose}
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-black/[0.06] bg-mist shadow-market dark:border-white/[0.08] dark:bg-[#0B1220] sm:rounded-xl"
      >
        <div className="relative flex items-start justify-between gap-3 px-5 pt-5 pb-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0284c7] text-white">
              <Cpu className="h-4.5 w-4.5" aria-hidden />
            </div>
            <div>
              <p
                id="auth-modal-title"
                className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0f172a] dark:text-[#e7eef5]"
              >
                Pixel Tech
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#64748b] dark:text-[#8a9eb0]">
                Yangon
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#94a3b8] hover:bg-black/[0.04] hover:text-[#0f172a] dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative overflow-y-auto px-5 pb-6 pt-2">
          <AuthForm
            key={formKey}
            initialMode={initialMode}
            onAuthenticated={onAuthenticated}
            onAddToast={onAddToast}
            onSuccess={onClose}
            variant="modal"
          />
        </div>
      </motion.div>
    </div>
  );
}
