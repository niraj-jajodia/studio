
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
            "transition-colors flex flex-col h-full", 
            disabled ? "bg-muted/50 cursor-not-allowed" : "hover:border-primary hover:-translate-y-1 transition-transform duration-200"
        )}
    >
        <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
                <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg text-primary", disabled ? "bg-muted-foreground/20 text-muted-foreground" : "bg-primary/10")}>
                    <Icon className="h-5 w-5" />
                </div>
                {disabled && <Badge variant="secondary">Coming Soon</Badge>}
            </div>
        </CardHeader>
      <CardContent className="flex flex-col gap-1 flex-grow">
        <CardTitle className={cn("text-sm font-semibold", disabled && "text-muted-foreground")}>{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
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
