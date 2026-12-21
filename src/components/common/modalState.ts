type ModalStateListener = (isOpen: boolean) => void;

let openModalCount = 0;
let previousBodyOverflow = '';
let previousBodyPaddingRight = '';
const listeners = new Set<ModalStateListener>();

function notifyListeners(): void {
  const isOpen = openModalCount > 0;
  listeners.forEach((listener) => listener(isOpen));
}

export function acquireModalLock(): void {
  const wasClosed = openModalCount === 0;
  openModalCount += 1;

  if (wasClosed) {
    if (typeof document !== 'undefined') {
      // With `scrollbar-gutter: stable` (set in globals.css) the gutter stays
      // when scrolling is locked, so adding padding would shift the page.
      let hasStableScrollbarGutter = false;
      if (
        typeof window !== 'undefined' &&
        typeof window.getComputedStyle === 'function' &&
        document.documentElement
      ) {
        const rootStyle = window.getComputedStyle(document.documentElement) as CSSStyleDeclaration & {
          scrollbarGutter?: string;
        };
        const gutterValue =
          typeof rootStyle?.getPropertyValue === 'function'
            ? rootStyle.getPropertyValue('scrollbar-gutter') || rootStyle.scrollbarGutter || ''
            : rootStyle?.scrollbarGutter || '';
        hasStableScrollbarGutter = /\bstable\b/i.test(gutterValue);
      }

      const scrollbarWidth =
        !hasStableScrollbarGutter && typeof window !== 'undefined' && document.documentElement
          ? Math.max(0, window.innerWidth - document.documentElement.clientWidth)
          : 0;
      previousBodyOverflow = document.body.style.overflow;
      previousBodyPaddingRight = document.body.style.paddingRight ?? '';
      document.body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) {
        const computedPaddingRight =
          typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
            ? parseFloat(window.getComputedStyle(document.body).paddingRight) || 0
            : 0;
        document.body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
      }
    }
    notifyListeners();
  }
}

export function releaseModalLock(): void {
  if (openModalCount === 0) return;
  openModalCount -= 1;

  if (openModalCount === 0) {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.paddingRight = previousBodyPaddingRight;
      previousBodyOverflow = '';
      previousBodyPaddingRight = '';
    }
    notifyListeners();
  }
}

export function isAnyModalOpen(): boolean {
  return openModalCount > 0;
}

export function getOpenModalCount(): number {
  return openModalCount;
}

export function subscribeModalState(listener: ModalStateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetModalLockState(): void {
  openModalCount = 0;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.paddingRight = previousBodyPaddingRight;
  }
  previousBodyOverflow = '';
  previousBodyPaddingRight = '';
  listeners.clear();
}