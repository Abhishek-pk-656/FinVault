import { useFinVaultTheme } from '../theme/ThemeProvider';
import {
  computeSegmentedIndicator,
  getEffectiveDuration,
  MOTION_TOKENS,
  type HapticFeedbackKind,
} from './tokens';
import { usePrefersReducedMotion } from './useReducedMotion';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  testID?: string;
}

export interface SlidingSegmentedControlProps<T extends string = string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  accentPill?: boolean;
  className?: string;
}

export function SlidingSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Segmented control',
  onHaptic,
  accentPill = false,
  className = '',
}: SlidingSegmentedControlProps<T>) {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('tab', reducedMotion);

  const activeIdx = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const metrics = computeSegmentedIndicator(activeIdx, options.length);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid p-1 rounded-full select-none ${className}`}
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`,
        backgroundColor: tokens.tabTrack,
        border: `1px solid ${tokens.cardBorder}`,
      }}
    >
      {options.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full"
          style={{
            width: `calc((100% - 8px) / ${options.length})`,
            transform: `translateX(${metrics.translateXPct}%)`,
            backgroundColor: accentPill ? tokens.accent : tokens.card,
            boxShadow: tokens.ambientShadow,
            transitionProperty: 'transform, background-color',
            transitionDuration: `${duration > 0 ? 280 : 0}ms`,
            transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
          }}
        />
      )}
      {options.map((opt) => {
        const isActive = opt.value === value;
        const activeColor = accentPill ? tokens.onAccent : tokens.inkPrimary;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={opt.testID}
            onClick={() => {
              if (!isActive) {
                onHaptic?.('selection');
                onChange(opt.value);
              }
            }}
            className="relative z-10 py-1.5 px-2.5 text-center rounded-full focus-visible:outline-none"
            style={{
              color: isActive ? activeColor : tokens.inkSecondary,
              fontFamily: 'inherit',
              fontSize: 13,
              fontWeight: isActive ? 600 : 500,
              transitionProperty: 'color',
              transitionDuration: `${duration}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.standard,
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
