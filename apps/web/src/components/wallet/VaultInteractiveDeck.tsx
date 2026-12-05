'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Eye, EyeOff, RotateCw } from 'lucide-react';
import { PhysicalCard, TactileSurface, useFinVaultTheme } from '@finvault/ui';
import { CHOREOGRAPHY_TOKENS } from '@finvault/ui/motion';
import { Draggable, gsap, ensureGsapPlugins, shouldReduceMotion } from '../../lib/motion';
import type { VaultCardPlaintextPayload } from '../../lib/crypto/vault';
import type { SerializedVaultSecret } from '../providers/FinVaultWebProvider';

interface VaultInteractiveDeckProps {
  secrets: SerializedVaultSecret[];
  decryptedById: Record<string, VaultCardPlaintextPayload>;
  revealedCardId: string | null;
  onRevealAndCopy: (secret: SerializedVaultSecret) => void | Promise<void>;
}

interface HoldRevealButtonProps {
  isRevealed: boolean;
  onTriggerReveal: () => void;
}

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * 500ms press-and-hold reveal ring with immediate single-tap/Enter accessibility fallback.
 */
const HoldRevealButton: React.FC<HoldRevealButtonProps> = ({
  isRevealed,
  onTriggerReveal,
}) => {
  const [holdProgress, setHoldProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const downAtRef = useRef<number | null>(null);
  const completedHoldRef = useRef(false);

  const cancelHold = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    downAtRef.current = null;
    setHoldProgress(0);
  };

  useEffect(() => cancelHold, []);

  const startHold = () => {
    cancelHold();
    completedHoldRef.current = false;

    if (shouldReduceMotion()) {
      completedHoldRef.current = true;
      onTriggerReveal();
      return;
    }

    const holdMs = CHOREOGRAPHY_TOKENS.gestures.cardHoldRevealMs;
    downAtRef.current = performance.now();

    const tick = (now: number) => {
      if (downAtRef.current === null) return;
      const elapsed = now - downAtRef.current;
      const ratio = elapsed / holdMs;
      if (ratio >= 1) {
        completedHoldRef.current = true;
        cancelHold();
        onTriggerReveal();
        return;
      }
      setHoldProgress(ratio);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const dashOffset = CIRCUMFERENCE * (1 - holdProgress);

  return (
    <button
      type="button"
      data-testid="vault-hold-reveal-button"
      data-no-drag="true"
      aria-label={isRevealed ? 'Hide card credentials' : 'Reveal card credentials'}
      title="Hold 0.5s or click to reveal"
      onPointerDown={(e) => {
        e.stopPropagation();
        startHold();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        cancelHold();
      }}
      onPointerLeave={() => cancelHold()}
      onPointerCancel={() => cancelHold()}
      onClick={(e) => {
        e.stopPropagation();
        if (completedHoldRef.current) {
          completedHoldRef.current = false;
          return;
        }
        cancelHold();
        onTriggerReveal();
      }}
      className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[#F5F2EB] inline-flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-none"
    >
      <svg
        width="32"
        height="32"
        viewBox="0 0 34 34"
        className="pointer-events-none absolute inset-0 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="17"
          cy="17"
          r={RADIUS}
          fill="none"
          stroke="rgba(245, 242, 235, 0.2)"
          strokeWidth="2"
        />
        {holdProgress > 0 && (
          <circle
            cx="17"
            cy="17"
            r={RADIUS}
            fill="none"
            stroke="#F5F2EB"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        )}
      </svg>
      {isRevealed ? (
        <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
};

export const VaultInteractiveDeck: React.FC<VaultInteractiveDeckProps> = ({
  secrets,
  decryptedById,
  revealedCardId,
  onRevealAndCopy,
}) => {
  const { tokens } = useFinVaultTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const topCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeIndex >= secrets.length) {
      setActiveIndex(0);
    }
  }, [secrets.length, activeIndex]);

  const orderedSecrets = React.useMemo(() => {
    if (secrets.length === 0) return [];
    const safeIdx = activeIndex % secrets.length;
    return [...secrets.slice(safeIdx), ...secrets.slice(0, safeIdx)];
  }, [secrets, activeIndex]);

  const topSecret = orderedSecrets[0];

  const cycleCard = (delta: 1 | -1) => {
    if (secrets.length <= 1) return;
    setFlippedCardId(null);
    setActiveIndex((prev) => (prev + delta + secrets.length) % secrets.length);
  };

  // Setup GSAP Draggable on top deck card + smooth settle entrance when active card changes
  useLayoutEffect(() => {
    const cardEl = topCardRef.current;
    if (!cardEl || !topSecret || typeof window === 'undefined') return;
    ensureGsapPlugins();

    if (!shouldReduceMotion()) {
      gsap.fromTo(
        cardEl,
        { scale: 0.96, y: 12, opacity: 0.85, x: 0, rotation: 0 },
        {
          scale: 1,
          y: 0,
          opacity: 1,
          x: 0,
          rotation: 0,
          duration: CHOREOGRAPHY_TOKENS.durations.overlayGlide / 1000,
          ease: CHOREOGRAPHY_TOKENS.eases.glide,
          clearProps: 'transform,opacity',
          overwrite: 'auto',
        },
      );
    }

    if (secrets.length <= 1 || shouldReduceMotion()) return;

    const draggables = Draggable.create(cardEl, {
      type: 'x',
      trigger: cardEl,
      allowNativeTouchScrolling: true,
      dragClickables: false,
      onDrag() {
        gsap.set(cardEl, { rotation: this.x * 0.035 });
      },
      onDragEnd() {
        const dx = this.x;
        if (Math.abs(dx) >= 64) {
          const dir = dx > 0 ? 1 : -1;
          gsap.to(cardEl, {
            x: dir * 180,
            opacity: 0,
            duration: 0.18,
            ease: 'power2.in',
            onComplete: () => {
              gsap.set(cardEl, { x: 0, rotation: 0, opacity: 1, clearProps: 'transform,opacity' });
              cycleCard(dir > 0 ? -1 : 1);
            },
          });
        } else {
          gsap.to(cardEl, {
            x: 0,
            rotation: 0,
            duration: 0.28,
            ease: CHOREOGRAPHY_TOKENS.eases.glide,
            clearProps: 'transform',
          });
        }
      },
    });

    return () => {
      draggables.forEach((d) => d.kill());
    };
  }, [topSecret?.id, secrets.length]);

  if (!topSecret) {
    return (
      <div
        className="rounded-2xl p-6 text-center text-xs"
        style={{
          backgroundColor: tokens.card,
          border: `1px solid ${tokens.cardBorder}`,
          color: tokens.inkSecondary,
        }}
      >
        No cards match this filter.
      </div>
    );
  }

  const stackBehind = orderedSecrets.slice(1, 3);
  const topDec = decryptedById[topSecret.id];
  const isTopRevealed = revealedCardId === topSecret.id;
  const isFlipped = flippedCardId === topSecret.id;
  const flipDurationMs = shouldReduceMotion() ? 0 : CHOREOGRAPHY_TOKENS.durations.cardFlip;
  const surfaceGradient =
    topSecret.card_theme || 'linear-gradient(135deg, #1F2D27 0%, #293A32 100%)';

  return (
    <div className="space-y-4">
      {/* Stacked 3D Perspective Card Stage */}
      <div
        className="relative"
        style={{
          paddingBottom: stackBehind.length > 0 ? stackBehind.length * 14 : 0,
          perspective: '1100px',
        }}
      >
        {/* Depth Cards Behind Active Card */}
        {stackBehind
          .slice()
          .reverse()
          .map((behind, revIdx) => {
            const depth = stackBehind.length - revIdx;
            const translateY = depth * 12;
            const scale = 1 - depth * 0.045;
            return (
              <div
                key={behind.id}
                onClick={() => {
                  const targetIdx = secrets.findIndex((s) => s.id === behind.id);
                  if (targetIdx !== -1) {
                    setFlippedCardId(null);
                    setActiveIndex(targetIdx);
                  }
                }}
                aria-hidden="true"
                className="absolute inset-x-0 top-0 cursor-pointer pointer-events-auto"
                style={{
                  transform: `translateY(${translateY}px) scale(${scale})`,
                  transformOrigin: 'bottom center',
                  opacity: depth === 1 ? 0.84 : 0.62,
                  zIndex: 10 - depth,
                  transitionProperty: 'transform, opacity',
                  transitionDuration: `${shouldReduceMotion() ? 0 : 340}ms`,
                  transitionTimingFunction: CHOREOGRAPHY_TOKENS.eases.cssSpringGlide,
                }}
              >
                <PhysicalCard
                  label={behind.label}
                  bankSlug={behind.bank_slug}
                  network={behind.network}
                  last4={behind.last4}
                  cardType={behind.card_type}
                  surfaceGradient={behind.card_theme || undefined}
                />
              </div>
            );
          })}

        {/* Active Draggable + 3D Flippable Front/Back Container */}
        <div ref={topCardRef} className="relative z-20" data-testid="vault-active-deck-card">
          <div
            className="relative w-full"
            style={{
              transformStyle: 'preserve-3d',
              transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              transitionProperty: 'transform',
              transitionDuration: `${flipDurationMs}ms`,
              transitionTimingFunction: CHOREOGRAPHY_TOKENS.eases.cssSpringGlide,
            }}
          >
            {/* Front Face */}
            <div
              className={isFlipped ? 'pointer-events-none' : 'pointer-events-auto'}
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            >
              <PhysicalCard
                label={topSecret.label}
                bankSlug={topSecret.bank_slug}
                network={topSecret.network}
                last4={topSecret.last4}
                cardType={topSecret.card_type}
                revealedNumber={topDec?.fullNumber ?? null}
                expiry={topDec?.expiry ?? null}
                cvv={topDec?.cvv ?? null}
                isRevealed={isTopRevealed}
                surfaceGradient={surfaceGradient}
                topRightSlot={
                  <div className="flex items-center gap-1.5">
                    <HoldRevealButton
                      isRevealed={isTopRevealed}
                      onTriggerReveal={() => void onRevealAndCopy(topSecret)}
                    />
                    <TactileSurface
                      data-no-drag="true"
                      onClick={(e) => {
                        e?.stopPropagation?.();
                        void onRevealAndCopy(topSecret);
                      }}
                      aria-label="Copy card details"
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[#F5F2EB] inline-flex items-center justify-center focus-visible:outline-none"
                    >
                      <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                    </TactileSurface>
                    <TactileSurface
                      data-testid="vault-flip-card-button"
                      data-no-drag="true"
                      onClick={(e) => {
                        e?.stopPropagation?.();
                        setFlippedCardId(topSecret.id);
                      }}
                      aria-label="Flip card to security back"
                      title="Inspect CVV & card back"
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[#F5F2EB] inline-flex items-center justify-center focus-visible:outline-none"
                    >
                      <RotateCw size={14} strokeWidth={1.75} aria-hidden="true" />
                    </TactileSurface>
                  </div>
                }
              />
            </div>

            {/* Back Face (CVV, Expiry, IFSC, Holder Name) */}
            <div
              className={`absolute inset-0 w-full aspect-[1.586/1] rounded-[20px] p-5 flex flex-col justify-between text-[#F5F2EB] border border-white/15 select-none ${
                isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{
                background: surfaceGradient,
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 14px 30px -8px rgba(24,33,28,0.28)',
                transform: 'rotateY(180deg)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-[#C0CEC5]">
                  {topSecret.label} • Security Back
                </span>
                <TactileSurface
                  data-testid="vault-flip-front-button"
                  data-no-drag="true"
                  onClick={() => setFlippedCardId(null)}
                  aria-label="Flip card to front"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-[#F5F2EB]"
                >
                  <RotateCw size={12} strokeWidth={1.75} aria-hidden="true" />
                  <span>Front</span>
                </TactileSurface>
              </div>

              {/* Matte magnetic stripe & signature strip */}
              <div className="space-y-3">
                <div className="h-7 -mx-5 bg-[#111513]/85" aria-hidden="true" />
                <div className="rounded-lg px-3 py-2 bg-[#F5F2EB]/90 text-[#18211C] flex items-center justify-between text-xs tabular-nums">
                  <span className="truncate font-medium">
                    {topDec?.holderName || 'CARDHOLDER'}
                  </span>
                  <span
                    className="font-bold tracking-wider"
                    style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace' }}
                  >
                    CVV {isTopRevealed ? topDec?.cvv || '•••' : '•••'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#C0CEC5] tabular-nums">
                <span>EXP {isTopRevealed ? topDec?.expiry || '••/••' : '••/••'}</span>
                {topDec?.ifsc && <span>IFSC {topDec.ifsc}</span>}
                <HoldRevealButton
                  isRevealed={isTopRevealed}
                  onTriggerReveal={() => void onRevealAndCopy(topSecret)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Deck Navigation & Card Selector Pills */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
          {secrets.length > 1
            ? 'Drag sideways to cycle • Hold 0.5s or click Eye to reveal'
            : 'Tap Flip for back • Hold 0.5s or click Eye to reveal'}
        </span>
        {secrets.length > 1 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <TactileSurface
              data-testid="vault-deck-prev"
              onClick={() => cycleCard(-1)}
              aria-label="Previous card"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <ChevronLeft size={14} strokeWidth={1.75} />
            </TactileSurface>
            <span className="text-[11px] font-semibold tabular-nums" style={{ color: tokens.inkSecondary }}>
              {(activeIndex % secrets.length) + 1}/{secrets.length}
            </span>
            <TactileSurface
              data-testid="vault-deck-next"
              onClick={() => cycleCard(1)}
              aria-label="Next card"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <ChevronRight size={14} strokeWidth={1.75} />
            </TactileSurface>
          </div>
        )}
      </div>
    </div>
  );
};
