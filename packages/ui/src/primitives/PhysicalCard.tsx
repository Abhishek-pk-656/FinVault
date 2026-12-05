import React from 'react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import { MOTION_TOKENS, getEffectiveDuration, type HapticFeedbackKind } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { TactileSurface } from '../motion/TactileSurface';
import { BankLogo } from './BankLogo';

export interface PhysicalCardProps {
  label: string;
  bankSlug?: string | null;
  network?: string | null;
  last4?: string | null;
  cardType?: 'credit' | 'debit' | 'bank_info';
  revealedNumber?: string | null;
  expiry?: string | null;
  cvv?: string | null;
  isRevealed?: boolean;
  onToggleReveal?: () => void;
  onCopy?: () => void;
  topRightSlot?: React.ReactNode;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  surfaceGradient?: string;
  className?: string;
}

/**
 * PhysicalCard
 * 1.586:1 ISO matte card with BankLogo, brushed vector EMV chip, network badge,
 * Spline Sans Mono masked/revealed digits, and 160ms smooth reveal transition.
 */
export const PhysicalCard: React.FC<PhysicalCardProps> = ({
  label,
  bankSlug,
  network = 'Visa',
  last4 = '0000',
  cardType = 'credit',
  revealedNumber,
  expiry,
  cvv,
  isRevealed = false,
  onToggleReveal,
  onCopy,
  topRightSlot,
  onHaptic,
  surfaceGradient = 'linear-gradient(135deg, #1F2D27 0%, #293A32 100%)',
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);

  const displayDigits =
    isRevealed && revealedNumber
      ? revealedNumber
      : `••••  ••••  ••••  ${last4 ?? '0000'}`;

  return (
    <article
      aria-label={label}
      className={`w-full aspect-[1.586/1] rounded-[20px] p-5 flex flex-col justify-between text-[#F5F2EB] border border-white/15 select-none ${className}`}
      style={{
        background: surfaceGradient,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 14px 30px -8px rgba(24,33,28,0.28)',
      }}
    >
      {/* Top Row: Bank Mark + Card Title + Actions */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BankLogo bankSlug={bankSlug} size={28} />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#F5F2EB] truncate">{label}</h3>
            <p className="text-[11px] uppercase tracking-wider text-[#C0CEC5]">
              {cardType === 'bank_info' ? 'Bank Account' : `${cardType} card`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {topRightSlot}
          {onToggleReveal && (
            <TactileSurface
              hapticType="selection"
              onHaptic={onHaptic}
              onClick={onToggleReveal}
              aria-label={isRevealed ? 'Hide card credentials' : 'Reveal card credentials'}
              className="p-2 rounded-full bg-white/10 text-[#F5F2EB] focus-visible:outline-none"
            >
              {isRevealed ? (
                <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </TactileSurface>
          )}
          {onCopy && (
            <TactileSurface
              hapticType="light"
              onHaptic={onHaptic}
              onClick={onCopy}
              aria-label="Copy card details"
              className="p-2 rounded-full bg-white/10 text-[#F5F2EB] focus-visible:outline-none"
            >
              <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
            </TactileSurface>
          )}
        </div>
      </div>

      {/* Middle Row: Brushed Vector EMV Chip */}
      <div className="flex items-center justify-between">
        <svg width="36" height="26" viewBox="0 0 36 26" fill="none" aria-hidden="true">
          <rect
            x="0.75"
            y="0.75"
            width="34.5"
            height="24.5"
            rx="5"
            fill="#C7BFA9"
            fillOpacity="0.22"
            stroke="#D5E0D2"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <path
            d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35"
            stroke="#D5E0D2"
            strokeOpacity="0.4"
            strokeWidth="1"
          />
        </svg>
        {network && (
          <span className="text-xs font-semibold uppercase tracking-widest text-[#C0CEC5]">
            {network}
          </span>
        )}
      </div>

      {/* Bottom Row: Monospace Digits + Expiry / CVV */}
      <div
        className="flex flex-col gap-2"
        style={{
          opacity: 1,
          transform: isRevealed ? 'translateY(0px)' : 'translateY(0px)',
          transitionProperty: 'opacity, transform',
          transitionDuration: `${duration}ms`,
          transitionTimingFunction: MOTION_TOKENS.easing.standard,
        }}
      >
        <p
          className="text-[15px] font-medium tracking-[1.2px] text-[#F5F2EB] tabular-nums"
          style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace' }}
        >
          {displayDigits}
        </p>
        {(expiry || cvv) && (
          <div
            className="flex items-center gap-5 text-xs text-[#C0CEC5] tabular-nums"
            style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace' }}
          >
            {expiry && <span>EXP {isRevealed ? expiry : '••/••'}</span>}
            {cvv && <span>CVV {isRevealed ? cvv : '•••'}</span>}
          </div>
        )}
      </div>
    </article>
  );
};
