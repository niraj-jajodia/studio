
"use client";

import Image from "next/image";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function Logo() {
  const { resolvedTheme } = useTheme();
  const [logoSrc, setLogoSrc] = useState("https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/JU%20Logo.png?alt=media");

  useEffect(() => {
    if (resolvedTheme === 'dark') {
      setLogoSrc("https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/resources%2FJU_Logo_Dark.png?alt=media");
    } else {
      setLogoSrc("https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/JU%20Logo.png?alt=media");
    }
  }, [resolvedTheme]);


  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
      <Image
        src={logoSrc}
        alt="JU Polymers Logo"
        width={80}
        height={22}
        data-ai-hint="company logo"
        priority
      />
    </Link>
  );
}
