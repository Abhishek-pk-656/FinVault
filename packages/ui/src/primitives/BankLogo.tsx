import React from 'react';
import { Landmark } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getBankMetadata } from './geometry';

export interface BankLogoProps {
  bankSlug?: string | null;
  size?: number;
  className?: string;
}

/**
 * BankLogo
 * Renders clean MIT-safe geometric SVG emblems for recognized Indian banks
 * (HDFC, SBI, Axis, ICICI, Kotak, Federal) with monochrome 1.75px Lucide fallback.
 */
export const BankLogo: React.FC<BankLogoProps> = ({
  bankSlug,
  size = 28,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const meta = getBankMetadata(bankSlug);

  if (!meta) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
        style={{
          width: size,
          height: size,
          backgroundColor: tokens.recessed,
          border: `1px solid ${tokens.cardBorder}`,
          color: tokens.inkSecondary,
        }}
        aria-hidden="true"
      >
        <Landmark size={size > 20 ? 15 : 12} strokeWidth={1.75} />
      </span>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      role="img"
      aria-label={meta.displayName}
      className={`shrink-0 ${className}`}
    >
      <rect width="28" height="28" rx="8" fill={meta.primaryColor} />
      {meta.slug === 'hdfc' && (
        <>
          <rect x="6" y="6" width="16" height="16" stroke="#FFFFFF" strokeWidth="2.4" />
          <rect x="11" y="11" width="6" height="6" fill={meta.accentColor} />
          <rect x="12.8" y="5" width="2.4" height="18" fill={meta.primaryColor} />
          <rect x="5" y="12.8" width="18" height="2.4" fill={meta.primaryColor} />
        </>
      )}
      {meta.slug === 'sbi' && (
        <>
          <circle cx="14" cy="14" r="7.5" fill={meta.accentColor} />
          <circle cx="14" cy="14" r="2.6" fill={meta.primaryColor} />
          <rect x="12.9" y="15.5" width="2.2" height="6.5" fill={meta.primaryColor} />
        </>
      )}
      {meta.slug === 'axis' && (
        <>
          <path d="M14 6L21.5 20.5H17.2L14 14L10.8 20.5H6.5L14 6Z" fill="#FFFFFF" />
          <path d="M14 16.5L16 20.5H12L14 16.5Z" fill={meta.accentColor} />
        </>
      )}
      {meta.slug === 'icici' && (
        <>
          <circle cx="14" cy="14" r="7" stroke={meta.accentColor} strokeWidth="2.2" />
          <path d="M11 19L17 9" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {meta.slug === 'kotak' && (
        <>
          <circle cx="10.5" cy="14" r="4" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="17.5" cy="14" r="4" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M10.5 14H17.5" stroke={meta.accentColor} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {meta.slug === 'federal' && (
        <>
          <path d="M8 8H20V11.5H11.5V13.2H18V16.4H11.5V20H8V8Z" fill={meta.accentColor} />
        </>
      )}
    </svg>
  );
};
