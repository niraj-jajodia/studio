
import Image from 'next/image';

export function Footer() {
  return (
    <footer className="mt-auto flex justify-center py-8 pb-24 md:pb-8">
      <Image
        src="/resources/JU%20Logo.svg"
        alt="JU Polymers Logo"
        width={120}
        height={33}
        data-ai-hint="company logo"
        className="dark:brightness-0 dark:invert"
      />
    </footer>
  );
}
