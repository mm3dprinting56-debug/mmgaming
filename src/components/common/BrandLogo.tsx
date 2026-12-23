import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  businessName?: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  subtitle,
  businessName,
  className = '',
}) => {
  const rawName = (businessName || 'MM Gaming Cafe').trim();

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`.trim()}>
      <img
        src="/images/mm-gaming-cafe-logo.png"
        alt={rawName}
        className={compact ? 'h-10 w-10 object-contain' : 'h-12 w-12 object-contain'}
      />
      {subtitle && (
        <span className="text-xs font-semibold uppercase tracking-widest text-[var(--mm-text-dim)]">
          {subtitle}
        </span>
      )}
    </div>
  );
};
