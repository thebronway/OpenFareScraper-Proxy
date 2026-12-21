'use client';

import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHydrated } from '@/hooks/useHydrated';
import { acquireModalLock, releaseModalLock } from './modalState';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type ModalTier = 'tier1' | 'tier2' | 'tier3';

interface ModalShellProps {
  isOpen: boolean;
  onClose?: () => void;
  tier?: ModalTier;
  zIndexClass?: string;
  disableEscape?: boolean;
  ariaLabelledBy?: string;
  panelClassName?: string;
  children: ReactNode;
}

const TIER_CLASSES: Record<ModalTier, { backdrop: string; panel: string }> = {
  tier1: {
    backdrop: 'p-3 sm:p-4',
    panel: 'max-w-md w-full max-h-[90vh] rounded-xl border border-gunmetal-border',
  },
  tier2: {
    backdrop: 'p-0 sm:p-4',
    panel:
      'max-w-2xl w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] rounded-none sm:rounded-2xl border-0 sm:border border-gunmetal-border',
  },
  tier3: {
    backdrop: 'p-0 sm:p-4 md:p-6',
    panel:
      'max-w-4xl lg:max-w-5xl xl:max-w-6xl w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] rounded-none sm:rounded-2xl border-0 sm:border border-gunmetal-border',
  },
};

export default function ModalShell({
  isOpen,
  onClose,
  tier = 'tier3',
  zIndexClass = 'z-50',
  disableEscape = false,
  ariaLabelledBy,
  panelClassName = '',
  children,
}: ModalShellProps) {
  const isHydrated = useHydrated();

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return;
    acquireModalLock();
    return () => {
      releaseModalLock();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !onClose || disableEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, disableEscape]);

  if (!isOpen) return null;

  const isNestedModal = zIndexClass !== 'z-50';
  const scrimClass = isNestedModal
    ? `fixed inset-0 ${zIndexClass} bg-black/70 pointer-events-none [contain:strict]`
    : `fixed inset-0 ${zIndexClass} bg-black/80 pointer-events-none [contain:strict]`;

  // Before hydration a portal is not possible, so render the scrim in place.
  // A window opened by the URL then covers the page from the first paint.
  if (!isHydrated) {
    return <div aria-hidden="true" className={scrimClass} />;
  }

  const tierStyle = TIER_CLASSES[tier];

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className={scrimClass}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        className={`fixed inset-0 ${zIndexClass} flex items-center justify-center ${tierStyle.backdrop}`}
      >
        <div
          className={`relative bg-gunmetal-card shadow-2xl flex flex-col overflow-hidden isolate [contain:paint] ${tierStyle.panel} ${panelClassName}`.trim()}
        >
          {children}
        </div>
      </div>
    </>,
    document.body
  );
}
