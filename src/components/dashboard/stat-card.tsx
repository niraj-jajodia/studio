
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  link?: string;
  className?: string;
}

export function StatCard({ title, value, icon: Icon, link, className }: StatCardProps) {
  const content = (
    <Card className={cn("hover:border-primary transition-colors", className)}>
      <CardContent className="flex items-center justify-start gap-4 p-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-6 w-6" />
        </div>
        <div className="flex flex-col">
          <p className="text-xs text-muted-foreground">{title}</p>
          <p className="font-headline text-lg font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );

  if (link) {
    return (
      <Link href={link} className="transition-transform duration-200 hover:-translate-y-1 block">
        {content}
      </Link>
    );
  }

  return content;
}
