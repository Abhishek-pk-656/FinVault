import React from 'react';
import { Lock } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { TactileSurface } from '../motion/TactileSurface';
import type { HapticFeedbackKind } from '../motion/tokens';

export interface VaultPocketCardPreview {
  id: string;
  label: string;
  last4?: string | null;
  themeColor?: string;
}

export interface CardVaultPocketProps {
  cards: ReadonlyArray<VaultPocketCardPreview>;
  onUnlock: () => void;
  title?: string;
  subtitle?: string;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  className?: string;
}

/**
 * CardVaultPocket
 * Tactile #1E2B25 cardholder wallet pocket showing up to 3 fanned card tops
 * and an Unlock trigger with Lucide 1.75px Lock icon and 90ms tactile press.
 */
export const CardVaultPocket: React.FC<CardVaultPocketProps> = ({
  cards,
  onUnlock,
  title = 'My Cards Vault',
  subtitle,
  onHaptic,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const fanned = [...cards.slice(0, 3)].reverse();
  const fallbackSwatches = ['#3A473E', '#46524B', '#1F2D27'];
  const countLabel = subtitle ?? `${cards.length} ${cards.length === 1 ? 'card' : 'cards'} secured`;

  const fanHeightPx = fanned.length <= 1 ? 36 : fanned.length === 2 ? 58 : 80;

  return (
    <div className={`relative pt-2 ${className}`}>
      {/* Up to 3 fanned card tops peeking visibly above the sleeve */}
      <div
        className="relative mx-4"
        style={{ height: fanHeightPx }}
        aria-hidden="true"
      >
        {fanned.map((card, idx) => {
          const topPx = idx * 22;
          const insetPx = (fanned.length - 1 - idx) * 10;
          return (
            <div
              key={card.id}
              className="absolute left-0 right-0 h-11 rounded-t-2xl px-4 pt-2 flex items-start justify-between border border-white/15"
              style={{
                top: topPx,
                marginLeft: insetPx,
                marginRight: insetPx,
                backgroundColor: card.themeColor ?? fallbackSwatches[idx % fallbackSwatches.length],
                zIndex: idx + 1,
              }}
            >
              <span className="text-[11px] font-medium text-[#F1EDE4] truncate">
                {card.label}
              </span>
              {card.last4 && (
                <span
                  className="text-[11px] text-[#C0CEC5] shrink-0"
                  style={{ fontFamily: '"Spline Sans Mono", monospace' }}
                >
                  ••{card.last4}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Tactile #1E2B25 Cardholder Sleeve */}
      <div
        className="relative z-10 rounded-[24px] p-5 flex items-center justify-between gap-4 border border-white/10"
        style={{
          backgroundColor: tokens.cardVaultPocket,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.10), 0 12px 26px -8px rgba(24, 33, 28, 0.36)',
        }}
      >
        <div className="min-w-0">
          <p className="text-base font-semibold text-[#F5F2EB] truncate">{title}</p>
          <p className="text-xs text-[#9DA69F] mt-0.5 tabular-nums">{countLabel}</p>
        </div>

        <TactileSurface
          hapticType="medium"
          onHaptic={onHaptic}
          onClick={onUnlock}
          pressedBackgroundColor="#2E3D33"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold shrink-0 focus-visible:outline-none"
          style={{
            backgroundColor: '#293A32',
            color: '#F5F2EB',
            border: '1px solid rgba(213, 224, 210, 0.22)',
          }}
        >
          <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Unlock</span>
        </TactileSurface>
      </div>
    </div>
  );
};
