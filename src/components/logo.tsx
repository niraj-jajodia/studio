
"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

const logoUrl = "https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/JU%20Logo.png?alt=media";

export function Logo() {
  const logoStyle = {
    maskImage: `url(${logoUrl})`,
    WebkitMaskImage: `url(${logoUrl})`,
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
  };
  
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
       {/* The logo is composed of two layers to handle primary and secondary colors from the theme */}
       <div 
         className="relative h-[22px] w-[80px]"
         data-ai-hint="company logo"
       >
         {/* Secondary color layer (for the grey part of the logo) */}
         <div 
            className="absolute inset-0 h-full w-full bg-secondary" 
            style={{ ...logoStyle, filter: 'grayscale(1) contrast(3)' }}
         ></div>
         {/* Primary color layer (for the blue part of the logo) */}
         <div 
            className="absolute inset-0 h-full w-full bg-primary"
            style={{ ...logoStyle, filter: 'grayscale(1) contrast(0) brightness(1.5)' }}
         ></div>
       </div>
    </Link>
  );
}

    