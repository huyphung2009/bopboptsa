import React from 'react';
import { ParabolLogo } from './ParabolLogo';

interface LogoProps {
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({ className = '' }) => {
  return <ParabolLogo size={24} showText={false} className={className} />;
};
