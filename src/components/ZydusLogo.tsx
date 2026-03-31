import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ZydusLogo = ({ 
  className, 
  collapsed = false, 
  customLogo, 
  noReferrer = true 
}: { 
  className?: string, 
  collapsed?: boolean, 
  customLogo?: string, 
  noReferrer?: boolean 
}) => {
  const logoSrc = customLogo || "/logo.svg";

  return (
    <div className={cn("flex items-center justify-center overflow-hidden", collapsed ? "h-10 w-10" : "h-12", className)}>
      <img 
        src={logoSrc} 
        alt="Zydus Wellness" 
        className="w-full h-full object-contain" 
        {...(noReferrer ? { referrerPolicy: "no-referrer" } : {})}
      />
    </div>
  );
};
