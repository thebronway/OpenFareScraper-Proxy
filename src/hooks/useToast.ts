'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

export interface ToastMessage {
  message: string;
  type: 'success' | 'error';
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remainingRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    remainingRef.current = 0;
    pausedRef.current = false;
    setToast(null);
  }, []);

  const scheduleDismiss = useCallback((durationMs: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    remainingRef.current = durationMs;
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      remainingRef.current = 0;
      pausedRef.current = false;
      setToast(null);
    }, durationMs);
  }, []);

  const pauseToastTimer = useCallback(() => {
    if (!timerRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(500, remainingRef.current - elapsed);
    pausedRef.current = true;
  }, []);

  const resumeToastTimer = useCallback(() => {
    if (!pausedRef.current) return;
    pausedRef.current = false;
    scheduleDismiss(remainingRef.current > 0 ? remainingRef.current : 1500);
  }, [scheduleDismiss]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      setToast({ message, type });
      pausedRef.current = false;
      scheduleDismiss(type === 'error' ? 8000 : 5000);
    },
    [scheduleDismiss]
  );

  return {
    toast,
    showToast,
    dismissToast,
    pauseToastTimer,
    resumeToastTimer,
  };
}