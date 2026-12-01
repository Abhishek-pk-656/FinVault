import React, { useRef } from 'react';
import { Delete } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { TactileSurface } from './TactileSurface';
import type { HapticFeedbackKind } from './tokens';

export type KeypadKey =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | '0'
  | 'backspace';

const KEYPAD_KEYS: readonly KeypadKey[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '.',
  '0',
  'backspace',
];

export interface TactileKeypadProps {
  onDigit: (digit: string) => void;
  onDecimal: () => void;
  onBackspace: () => void;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * TactileKeypad
 * Fires immediately onPointerDown (0ms perceived delay), crisp 90ms press scale,
 * >= 48px touch targets, monochrome 1.75px Lucide Delete icon, zero emojis.
 */
export const TactileKeypad: React.FC<TactileKeypadProps> = ({
  onDigit,
  onDecimal,
  onBackspace,
  onHaptic,
  disabled = false,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const handledPointerRef = useRef(false);

  const dispatchKey = (key: KeypadKey) => {
    if (disabled) return;
    if (key === 'backspace') {
      onBackspace();
    } else if (key === '.') {
      onDecimal();
    } else {
      onDigit(key);
    }
  };

  return (
    <div
      className={`grid grid-cols-3 gap-2 select-none ${className}`}
      role="group"
      aria-label="Numeric amount keypad"
    >
      {KEYPAD_KEYS.map((key) => {
        const isBackspace = key === 'backspace';
        return (
          <TactileSurface
            key={key}
            disabled={disabled}
            hapticType="light"
            onHaptic={onHaptic}
            pressedBackgroundColor={tokens.tabTrack}
            aria-label={isBackspace ? 'Backspace' : key === '.' ? 'Decimal point' : `Digit ${key}`}
            onPointerDown={() => {
              handledPointerRef.current = true;
              dispatchKey(key);
            }}
            onClick={() => {
              // Keyboard activation (Enter/Space) fires onClick without pointerdown
              if (handledPointerRef.current) {
                handledPointerRef.current = false;
                return;
              }
              dispatchKey(key);
            }}
            className="min-h-[52px] flex items-center justify-center rounded-2xl text-xl font-semibold focus-visible:outline-none"
            style={{
              backgroundColor: tokens.recessed,
              color: tokens.inkPrimary,
              border: `1px solid ${tokens.cardBorder}`,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {isBackspace ? (
              <Delete size={20} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              key
            )}
          </TactileSurface>
        );
      })}
    </div>
  );
};
