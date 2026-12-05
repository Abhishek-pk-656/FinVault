'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface MotionShellContextValue {
  activeOverlayCount: number;
  registerOverlay: (open: boolean) => void;
  acquireOverlay: () => () => void;
  isQuickFinderOpen: boolean;
  openQuickFinder: () => void;
  closeQuickFinder: () => void;
  toggleQuickFinder: () => void;
  previousPathRef: React.MutableRefObject<string | null>;
}

const MotionShellContext = createContext<MotionShellContextValue | null>(null);

export const MotionShellProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [overlaySet] = useState(() => new Set<symbol>());
  const [activeOverlayCount, setActiveOverlayCount] = useState(0);
  const [isQuickFinderOpen, setIsQuickFinderOpen] = useState(false);
  const previousPathRef = useRef<string | null>(null);

  const acquireOverlay = useCallback(() => {
    const token = Symbol('overlay');
    overlaySet.add(token);
    setActiveOverlayCount(overlaySet.size);
    return () => {
      if (overlaySet.delete(token)) {
        setActiveOverlayCount(overlaySet.size);
      }
    };
  }, [overlaySet]);

  const registerOverlay = useCallback(
    (open: boolean) => {
      if (!open) return;
      // Imperative fallback handled preferentially by acquireOverlay via useOverlayDepth
    },
    [],
  );

  // Global Cmd+K / Ctrl+K shortcut to toggle FinVault Quick Finder
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsQuickFinderOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openQuickFinder = useCallback(() => setIsQuickFinderOpen(true), []);
  const closeQuickFinder = useCallback(() => setIsQuickFinderOpen(false), []);
  const toggleQuickFinder = useCallback(() => setIsQuickFinderOpen((p) => !p), []);

  const value = useMemo<MotionShellContextValue>(
    () => ({
      activeOverlayCount,
      registerOverlay,
      acquireOverlay,
      isQuickFinderOpen,
      openQuickFinder,
      closeQuickFinder,
      toggleQuickFinder,
      previousPathRef,
    }),
    [
      activeOverlayCount,
      registerOverlay,
      acquireOverlay,
      isQuickFinderOpen,
      openQuickFinder,
      closeQuickFinder,
      toggleQuickFinder,
    ],
  );

  return <MotionShellContext.Provider value={value}>{children}</MotionShellContext.Provider>;
};

export function useMotionShell(): MotionShellContextValue | null {
  return useContext(MotionShellContext);
}

/**
 * Registers an active modal, sheet, or drawer so NavigationShell applies subtle
 * background depth recession while the overlay is open.
 */
export function useOverlayDepth(open: boolean): void {
  const ctx = useMotionShell();
  const acquireOverlay = ctx?.acquireOverlay;

  useEffect(() => {
    if (!open || !acquireOverlay) return;
    return acquireOverlay();
  }, [open, acquireOverlay]);
}
