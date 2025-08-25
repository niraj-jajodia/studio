
"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { letterheadDataUri } from "@/lib/letterhead";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
       <img
         src={letterheadDataUri}
         alt="JU Polymers Logo"
         width={80}
         height={22}
         className="dark:brightness-0 dark:invert"
         data-ai-hint="company logo"
       />
    </Link>
  );
}
