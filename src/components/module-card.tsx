
"use client";

import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from './ui/badge';

interface ModuleCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  link: string;
  disabled?: boolean;
}

export function ModuleCard({ title, description, icon: Icon, link, disabled = false }: ModuleCardProps) {
  const content = (
    <Card 
        className={cn(
            "transition-colors", 
            disabled ? "bg-muted/50 cursor-not-allowed" : "hover:border-primary hover:-translate-y-1 transition-transform duration-200"
        )}
    >
        <CardHeader>
            <div className="flex items-center justify-between">
                <div className={cn("flex h-12 w-12 items-center justify-center rounded-lg text-primary", disabled ? "bg-muted-foreground/20 text-muted-foreground" : "bg-primary/10")}>
                    <Icon className="h-6 w-6" />
                </div>
                {disabled && <Badge variant="secondary">Coming Soon</Badge>}
            </div>
        </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <CardTitle className={cn(disabled && "text-muted-foreground")}>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardContent>
    </Card>
  );

  if (disabled) {
    return <div className="h-full">{content}</div>;
  }

  return (
    <Link href={link} className="block h-full">
      {content}
    </Link>
  );
}
