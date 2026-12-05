'use client';

import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { Draggable } from 'gsap/Draggable';
import { CHOREOGRAPHY_TOKENS } from '@finvault/ui/motion';

let pluginsRegistered = false;

export function ensureGsapPlugins(): void {
  if (typeof window === 'undefined' || pluginsRegistered) return;
  gsap.registerPlugin(Flip, Draggable);
  pluginsRegistered = true;
}

ensureGsapPlugins();

export { gsap, Flip, Draggable };

export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const ROUTE_ORDER: ReadonlyArray<{ prefix: string; index: number }> = [
  { prefix: '/activity', index: 1 },
  { prefix: '/wallet', index: 2 },
  { prefix: '/contacts', index: 3 },
  { prefix: '/settings', index: 4 },
  { prefix: '/', index: 0 },
];

export function getRouteIndex(pathname: string): number {
  if (pathname === '/') return 0;
  for (const entry of ROUTE_ORDER) {
    if (entry.prefix !== '/' && (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`))) {
      return entry.index;
    }
  }
  return 0;
}

export function getRouteDirection(fromPath: string | null, toPath: string): -1 | 0 | 1 {
  if (!fromPath || fromPath === toPath) return 0;
  const fromIdx = getRouteIndex(fromPath);
  const toIdx = getRouteIndex(toPath);
  if (toIdx > fromIdx) return 1;
  if (toIdx < fromIdx) return -1;
  return 0;
}

/**
 * Directional page entrance & micro-staggered group cascade across FinVault routes.
 * Respects prefers-reduced-motion with instant settles and clears residual transform
 * so descendants with fixed positioning remain unaffected.
 */
export function animatePageEnter(
  container: HTMLElement | null,
  direction: -1 | 0 | 1,
): () => void {
  if (!container || typeof window === 'undefined') return () => {};
  ensureGsapPlugins();

  const ctx = gsap.context(() => {
    const groups = Array.from(container.querySelectorAll<HTMLElement>('[data-motion-group]'));
    if (shouldReduceMotion()) {
      gsap.set(container, { opacity: 1, x: 0, y: 0, clearProps: 'transform,opacity' });
      if (groups.length > 0) {
        gsap.set(groups, { opacity: 1, x: 0, y: 0, clearProps: 'transform,opacity' });
      }
      return;
    }

    const duration = CHOREOGRAPHY_TOKENS.durations.pageEnter / 1000;
    const xOffset = direction * 14;

    if (groups.length > 0) {
      gsap.fromTo(
        groups,
        { opacity: 0, x: xOffset, y: 8 },
        {
          opacity: 1,
          x: 0,
          y: 0,
          duration,
          stagger: CHOREOGRAPHY_TOKENS.staggerSec,
          ease: CHOREOGRAPHY_TOKENS.eases.glide,
          clearProps: 'transform,opacity',
          overwrite: 'auto',
        },
      );
    } else {
      gsap.fromTo(
        container,
        { opacity: 0, x: xOffset, y: 8 },
        {
          opacity: 1,
          x: 0,
          y: 0,
          duration,
          ease: CHOREOGRAPHY_TOKENS.eases.glide,
          clearProps: 'transform,opacity',
          overwrite: 'auto',
        },
      );
    }
  }, container);

  return () => ctx.revert();
}

/**
 * Micro-staggered cascade for local tab switches (Activity Feed/Stats, Wallet tabs, Contacts/Trips).
 */
export function animateStaggerGroups(
  container: HTMLElement | null,
  selector = '[data-motion-group]',
): () => void {
  if (!container || typeof window === 'undefined') return () => {};
  ensureGsapPlugins();

  const ctx = gsap.context(() => {
    const groups = Array.from(container.querySelectorAll<HTMLElement>(selector));
    if (groups.length === 0) return;

    if (shouldReduceMotion()) {
      gsap.set(groups, { opacity: 1, y: 0, clearProps: 'transform,opacity' });
      return;
    }

    gsap.fromTo(
      groups,
      { opacity: 0, y: 8 },
      {
        opacity: 1,
        y: 0,
        duration: CHOREOGRAPHY_TOKENS.durations.overlayGlide / 1000,
        stagger: CHOREOGRAPHY_TOKENS.staggerSec,
        ease: CHOREOGRAPHY_TOKENS.eases.glide,
        clearProps: 'transform,opacity',
        overwrite: 'auto',
      },
    );
  }, container);

  return () => ctx.revert();
}

/**
 * Visual-only rolling BigInt currency counter.
 * Uses integer basis-point snapping (`0..10000n`) so zero floating-point currency math occurs.
 */
export function animateNumberRoll(
  el: HTMLElement | null,
  fromMinor: bigint,
  toMinor: bigint,
  formatter: (value: bigint) => string,
): () => void {
  if (!el) return () => {};

  if (typeof window === 'undefined' || shouldReduceMotion() || fromMinor === toMinor) {
    el.textContent = formatter(toMinor);
    return () => {};
  }

  ensureGsapPlugins();
  const proxy = { bp: 0 };
  const delta = toMinor - fromMinor;

  const tween = gsap.to(proxy, {
    bp: 10000,
    duration: CHOREOGRAPHY_TOKENS.durations.numberRoll / 1000,
    ease: CHOREOGRAPHY_TOKENS.eases.counter,
    snap: { bp: 1 },
    overwrite: 'auto',
    onUpdate: () => {
      const current = fromMinor + (delta * BigInt(proxy.bp)) / 10000n;
      el.textContent = formatter(current);
    },
    onComplete: () => {
      el.textContent = formatter(toMinor);
    },
  });

  return () => tween.kill();
}

/**
 * Organic overlay modal/sheet entrance glide (340ms power3.out).
 */
export function animateOverlayEnter(
  sheetEl: HTMLElement | null,
  backdropEl?: HTMLElement | null,
  options?: { centered?: boolean },
): () => void {
  if (!sheetEl || typeof window === 'undefined') return () => {};
  ensureGsapPlugins();

  const ctx = gsap.context(() => {
    if (shouldReduceMotion()) {
      if (backdropEl) gsap.set(backdropEl, { opacity: 1 });
      gsap.set(sheetEl, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,opacity' });
      return;
    }

    const duration = CHOREOGRAPHY_TOKENS.durations.overlayGlide / 1000;
    if (backdropEl) {
      gsap.fromTo(
        backdropEl,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: 'power2.out', overwrite: 'auto' },
      );
    }

    gsap.fromTo(
      sheetEl,
      {
        opacity: 0,
        y: options?.centered ? 16 : 24,
        scale: options?.centered ? 0.96 : 0.985,
      },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration,
        ease: CHOREOGRAPHY_TOKENS.eases.glide,
        clearProps: 'transform',
        overwrite: 'auto',
      },
    );
  }, sheetEl);

  return () => ctx.revert();
}

/**
 * Subtle shell background depth recession when an elevated modal/drawer opens.
 */
export function animateShellRecession(shellEl: HTMLElement | null, recessed: boolean): void {
  if (!shellEl || typeof window === 'undefined') return;
  ensureGsapPlugins();

  const { scale, borderRadiusPx, opacity } = CHOREOGRAPHY_TOKENS.overlayRecede;

  if (shouldReduceMotion()) {
    gsap.set(shellEl, {
      scale: 1,
      borderRadius: '0px',
      opacity: recessed ? opacity : 1,
      clearProps: recessed ? undefined : 'transform,borderRadius,opacity',
    });
    return;
  }

  if (recessed) {
    gsap.to(shellEl, {
      scale,
      borderRadius: `${borderRadiusPx}px`,
      opacity,
      transformOrigin: 'center top',
      duration: CHOREOGRAPHY_TOKENS.durations.overlayGlide / 1000,
      ease: CHOREOGRAPHY_TOKENS.eases.glide,
      overwrite: 'auto',
    });
  } else {
    gsap.to(shellEl, {
      scale: 1,
      borderRadius: '0px',
      opacity: 1,
      duration: CHOREOGRAPHY_TOKENS.durations.sidebarCollapse / 1000,
      ease: CHOREOGRAPHY_TOKENS.eases.glide,
      clearProps: 'transform,borderRadius,opacity',
      overwrite: 'auto',
    });
  }
}

/**
 * Refills chart bars smoothly from baseline using GPU scaleY transforms.
 */
export function animateBarsRefill(container: HTMLElement | null, selector = '[data-motion-bar]'): () => void {
  if (!container || typeof window === 'undefined') return () => {};
  ensureGsapPlugins();

  const ctx = gsap.context(() => {
    const bars = Array.from(container.querySelectorAll<HTMLElement | SVGElement>(selector));
    if (bars.length === 0 || shouldReduceMotion()) return;

    gsap.fromTo(
      bars,
      { scaleY: 0, transformOrigin: 'bottom center' },
      {
        scaleY: 1,
        duration: CHOREOGRAPHY_TOKENS.durations.barRefill / 1000,
        stagger: CHOREOGRAPHY_TOKENS.staggerSec,
        ease: CHOREOGRAPHY_TOKENS.eases.glide,
        clearProps: 'transform',
        overwrite: 'auto',
      },
    );
  }, container);

  return () => ctx.revert();
}

/**
 * Animates liquid jar fill height smoothly on mount / value change.
 */
export function animateLiquidLevel(target: HTMLElement | null, targetPct: number): () => void {
  if (!target || typeof window === 'undefined') return () => {};
  const clamped = targetPct < 0 ? 0 : targetPct > 100 ? 100 : targetPct;
  if (shouldReduceMotion()) {
    target.style.height = `${clamped}%`;
    return () => {};
  }

  ensureGsapPlugins();
  const tween = gsap.to(target, {
    height: `${clamped}%`,
    duration: CHOREOGRAPHY_TOKENS.durations.liquidLevel / 1000,
    ease: CHOREOGRAPHY_TOKENS.eases.glide,
    overwrite: 'auto',
  });
  return () => tween.kill();
}

/**
 * Smooth Flip helper for active navigation capsule and segmented control glides.
 */
export function captureFlipState(target: gsap.DOMTarget): Flip.FlipState | null {
  if (typeof window === 'undefined' || shouldReduceMotion()) return null;
  ensureGsapPlugins();
  return Flip.getState(target);
}

export function runFlipTransition(
  state: Flip.FlipState | null,
  vars?: Partial<Flip.FromToVars>,
): void {
  if (!state || typeof window === 'undefined' || shouldReduceMotion()) return;
  ensureGsapPlugins();
  Flip.from(state, {
    duration: CHOREOGRAPHY_TOKENS.durations.pillGlide / 1000,
    ease: CHOREOGRAPHY_TOKENS.eases.glide,
    absolute: false,
    prune: true,
    ...vars,
  });
}
