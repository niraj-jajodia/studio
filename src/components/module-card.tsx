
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
    <div className="flex flex-col items-center justify-center text-center gap-2 relative">
        <div className={cn("flex h-16 w-16 items-center justify-center rounded-full text-primary transition-colors", 
            disabled ? "bg-muted text-muted-foreground" : "bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground")}>
            <Icon className="h-8 w-8" />
        </div>
        <div className="flex flex-col">
            <p className="text-xs font-semibold">{title}</p>
        </div>
        {disabled && <Badge variant="secondary" className="absolute -top-2 right-0 text-[8px] px-1 py-0">Soon</Badge>}
    </div>
  );

  if (disabled) {
    return <div className="cursor-not-allowed opacity-60">{content}</div>;
  }

  return (
    <Link href={link} className="block group">
      {content}
    </Link>
  );
}
