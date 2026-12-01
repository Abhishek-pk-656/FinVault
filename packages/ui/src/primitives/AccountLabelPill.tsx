import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';

export interface AccountLabelPillProps {
  label: string;
  highlighted?: boolean;
  className?: string;
}

export const AccountLabelPill: React.FC<AccountLabelPillProps> = ({
  label,
  highlighted = false,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const isPrimary = highlighted || label.trim().toLowerCase() === 'primary';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium leading-[14px] tracking-[0.2px] select-none ${className}`}
      style={{
        backgroundColor: isPrimary ? tokens.activeTabCapsule : tokens.recessed,
        color: isPrimary ? tokens.accent : tokens.inkSecondary,
        border: `1px solid ${isPrimary ? tokens.heroBorder : tokens.cardBorder}`,
      }}
    >
      {label}
    </span>
  );
};
