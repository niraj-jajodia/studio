
"use client";

import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import { useRouter } from 'next/navigation';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  link?: string;
  className?: string;
}

export function StatCard({ title, value, icon: Icon, link, className }: StatCardProps) {
  const { setIsNavigating } = useAuth();
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (link) {
      e.preventDefault();
      setIsNavigating(true);
      router.push(link);
    }
  }
  
  const displayValue = typeof value === 'number' ? value.toLocaleString('en-IN') : value;

  const content = (
    <Card 
      className={cn("hover:border-primary transition-colors", link && "cursor-pointer", className)}
      onClick={handleClick}
    >
      <CardContent className="flex items-center justify-start gap-4 p-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-6 w-6" />
        </div>
        <div className="flex flex-col">
          <p className="text-xs text-muted-foreground">{title}</p>
          <p className="font-headline text-lg font-bold">{displayValue}</p>
        </div>
      </CardContent>
    </Card>
  );

  return content;
}
