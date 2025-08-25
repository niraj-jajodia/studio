
import { letterheadDataUri } from '@/lib/letterhead';

export function Footer() {
  return (
    <footer className="mt-auto flex justify-center py-8 pb-24 md:pb-8">
      <img
        src={letterheadDataUri}
        alt="JU Polymers Logo"
        width={120}
        height={33}
        data-ai-hint="company logo"
        className="dark:brightness-0 dark:invert"
      />
    </footer>
  );
}
