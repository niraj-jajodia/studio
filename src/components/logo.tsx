
"use client";

import Image from "next/image";
import Link from "next/link";
import { useTheme } from "@/context/theme-context";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const logoUrl = "https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/JU%20Logo.png?alt=media"

export function Logo() {
  const { theme } = useTheme();
  const [style, setStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    // This is a trick to colorize a monochrome image using CSS filters.
    // It inverts the image, applies a sepia filter, then uses hue-rotate
    // to get to the target color, and adjusts saturation/brightness.
    // The initial logo is blue, so we'll treat it as such.
    
    // We are not applying any filter for the default 'ocean' theme as the logo color matches.
    if (theme?.name === 'forest') {
      setStyle({ filter: 'grayscale(100%) brightness(50%) sepia(100%) hue-rotate(60deg) saturate(500%) contrast(0.8)' });
    } else if (theme?.name === 'sunset') {
       setStyle({ filter: 'grayscale(100%) brightness(50%) sepia(100%) hue-rotate(-20deg) saturate(600%) contrast(0.9)' });
    } else if (theme?.name === 'amethyst') {
       setStyle({ filter: 'grayscale(100%) brightness(50%) sepia(100%) hue-rotate(200deg) saturate(600%) contrast(0.9)' });
    } else if (theme?.name === 'sandstone') {
       setStyle({ filter: 'grayscale(100%) brightness(50%) sepia(100%) hue-rotate(-10deg) saturate(300%) contrast(0.8)' });
    } else if (theme?.name === 'rose') {
       setStyle({ filter: 'grayscale(100%) brightness(50%) sepia(100%) hue-rotate(280deg) saturate(600%) contrast(0.9)' });
    } else if (theme?.name === 'slate') {
       setStyle({ filter: 'grayscale(100%) brightness(40%) sepia(100%) hue-rotate(150deg) saturate(300%) contrast(0.9)' });
    } else if (theme?.name === 'cyber') {
      setStyle({ filter: 'hue-rotate(200deg) saturate(2)' });
    } else if (theme?.name === 'coffee') {
       setStyle({ filter: 'grayscale(100%) brightness(40%) sepia(100%) hue-rotate(-15deg) saturate(400%) contrast(0.8)' });
    } else {
      setStyle({}); // Default 'ocean' theme or no theme
    }
  }, [theme]);


  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
      <Image
        src={logoUrl}
        alt="JU Polymers Logo"
        width={80}
        height={22}
        data-ai-hint="company logo"
        priority
        className="dark:invert transition-all"
        style={style}
      />
    </Link>
  );
}
