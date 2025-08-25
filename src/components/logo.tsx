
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
    // Default filter for dark mode is handled by Tailwind's dark:invert class
    if (theme?.name === 'cyber') {
      setStyle({ filter: 'hue-rotate(200deg) saturate(2)' });
    } else if (theme?.name === 'sunset') {
      setStyle({ filter: 'hue-rotate(-40deg) saturate(1.5)' });
    } else if (theme?.name === 'rose') {
       setStyle({ filter: 'hue-rotate(-60deg) saturate(1.5)' });
    } else {
      setStyle({});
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
