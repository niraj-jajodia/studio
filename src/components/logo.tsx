import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
      <Image
        src="https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/JU%20Logo.jpeg?alt=media"
        alt="JU Polymers Logo"
        width={140}
        height={40}
        data-ai-hint="company logo"
        priority
      />
    </Link>
  );
}
