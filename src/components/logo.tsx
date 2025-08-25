"use client";

import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
       <img
         src="/resources/logo.png"
         alt="JU Polymers Logo"
         width={80}
         height={22}
         className="dark:brightness-0 dark:invert"
         data-ai-hint="company logo"
       />
    </Link>
  );
}
