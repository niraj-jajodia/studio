import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
      <Image
        src="https://placehold.co/140x40.png"
        alt="JU Polymers Logo"
        width={140}
        height={40}
        data-ai-hint="company logo"
      />
    </Link>
  );
}
