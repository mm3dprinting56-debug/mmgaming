import React, { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { PosterFocalStyle } from '../../types/models';

interface PosterVisualProps {
  imagePath: string;
  title: string;
  subtitle?: string;
  alt: string;
  className?: string;
  showTitleOverlay?: boolean;
  compact?: boolean;
  focalStyle?: PosterFocalStyle;
}

export const PosterVisual: React.FC<PosterVisualProps> = ({
  imagePath,
  title,
  subtitle,
  alt,
  className = '',
  showTitleOverlay = false,
  compact = false,
  focalStyle = 'full',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imagePath]);

  if (!imagePath || imagePath.startsWith('svg:') || failed) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden flex flex-col justify-between bg-gradient-to-br from-[#1f0d38] via-[#5b145a] to-[#b8336a] ${
          compact ? 'p-2.5' : 'p-4'
        } select-none ${className}`}
        role="img"
        aria-label={title}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-wider uppercase text-white/85 bg-black/40 px-2 py-0.5 rounded">
            GAME
          </span>
          <Gamepad2 className="w-4 h-4 text-white/65" aria-hidden="true" />
        </div>
        <div>
          <p className="font-display font-bold uppercase tracking-wide text-white text-base leading-tight">
            {title}
          </p>
          {subtitle && <p className="text-xs text-white/80 truncate mt-0.5">{subtitle}</p>}
        </div>
      </div>
    );
  }

  const imgStyleClass =
    focalStyle === 'zoom-upper'
      ? 'object-cover object-top scale-[1.03] transition-transform duration-500'
      : focalStyle === 'zoom-lower'
      ? 'object-cover object-bottom scale-[1.03] transition-transform duration-500'
      : focalStyle === 'warm-dusk'
      ? 'object-cover object-center brightness-95 contrast-105 saturate-115 transition-all duration-500'
      : 'object-cover object-center transition-transform duration-500';

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#120822] ${className}`}>
      <img
        src={imagePath}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full block ${imgStyleClass}`}
      />
      {focalStyle === 'warm-dusk' && (
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#3b0a45]/35 via-transparent to-[#ff6b4a]/20"
          aria-hidden="true"
        />
      )}
      {showTitleOverlay && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090412]/95 via-[#0b0516]/65 to-transparent ${
            compact ? 'px-2.5 pt-6 pb-2' : 'px-4 pt-10 pb-3.5'
          }`}
        >
          <p
            className={`font-display font-bold uppercase tracking-wide text-white leading-tight truncate ${
              compact ? 'text-xs' : 'text-lg sm:text-xl'
            }`}
          >
            {title}
          </p>
          {subtitle && (
            <p className={`text-[#e2d6f0] truncate mt-0.5 ${compact ? 'text-[10px]' : 'text-xs'}`}>
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
