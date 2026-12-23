import React from 'react';
import { Gamepad2, Monitor, Construction } from 'lucide-react';
import { StationId } from '../../types/models';

interface StationIconProps {
  stationId: StationId;
  className?: string;
}

export const StationIcon: React.FC<StationIconProps> = ({ stationId, className = 'w-5 h-5' }) => {
  switch (stationId) {
    case 'ps5':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'ps4':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'system':
      return <Monitor className={className} aria-hidden="true" />;
    case 'jcb-sand':
      return <Construction className={`${className} text-amber-400`} aria-hidden="true" />;
    default:
      return <Gamepad2 className={className} aria-hidden="true" />;
  }
};
