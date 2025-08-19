import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="font-headline text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );

  if (link) {
    return (
      <Link href={link} className="transition-transform duration-200 hover:-translate-y-1">
        {content}
      </Link>
    );
  }

  return content;
}
