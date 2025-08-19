import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center space-x-2" aria-label="JU Polymers Home">
      <div className="flex items-center justify-center font-headline text-xl font-bold text-primary sm:text-2xl">
        <svg
          width="140"
          height="40"
          viewBox="0 0 140 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* J part */}
          <path 
            d="M30 10 V 30 C 30 35, 25 40, 20 40 H 10" 
            stroke="hsl(var(--primary))"
            strokeWidth="8" 
            fill="none" 
          />
          <rect x="26" y="0" width="8" height="20" fill="hsl(var(--primary))" />

          {/* U part */}
          <path 
            d="M50 0 V 30 C 50 35, 55 40, 60 40 H 70 C 75 40, 80 35, 80 30 V 0"
            stroke="hsl(var(--foreground))"
            strokeOpacity="0.7"
            strokeWidth="8"
            fill="none"
          />
           <path 
            d="M100 0 V 30 C 100 35, 105 40, 110 40 H 120 C 125 40, 130 35, 130 30 V 0"
            stroke="hsl(var(--foreground))"
            strokeOpacity="0.7"
            strokeWidth="8"
            fill="none"
          />
          <text 
            x="79" 
            y="28" 
            fontFamily="Space Grotesk, sans-serif" 
            fontSize="10" 
            fill="hsl(var(--primary))" 
            textAnchor="middle"
            fontWeight="bold"
          >
            POLYMERS
          </text>
        </svg>
      </div>
    </Link>
  );
}
