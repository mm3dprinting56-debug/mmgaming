import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  showName?: boolean;
  businessName?: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  subtitle,
  showName = false,
  businessName,
  className = '',
}) => {
  const rawName = (businessName || 'MM Gaming Cafe').trim();

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`.trim()}>
      <img
        src="/images/mm-gaming-cafe-logo.png"
        alt={showName ? '' : rawName}
        aria-hidden={showName}
        className={
          compact
            ? 'mm-brand-icon h-10 w-10 object-contain'
            : showName
                ? 'mm-brand-icon h-12 w-12 object-contain lg:h-[72px] lg:w-[72px]'
              : 'mm-brand-icon h-12 w-12 object-contain'
        }
      />
      {showName && <span className="mm-brand-wordmark">{rawName}</span>}
      {subtitle && (
        <span className="text-xs font-semibold uppercase tracking-widest text-[var(--mm-text-dim)]">
          {subtitle}
        </span>
      )}
    </div>
  );
};
