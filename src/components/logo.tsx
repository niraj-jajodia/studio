
"use client";

import Link from "next/link";
import Image from 'next/image';
import { cn } from "@/lib/utils";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
       <Image
         src="/resources/JU%20Logo.svg"
         alt="JU Polymers Logo"
         width={80}
         height={22}
         className="dark:brightness-0 dark:invert"
         data-ai-hint="company logo"
         priority
       />
    </Link>
  );
}
