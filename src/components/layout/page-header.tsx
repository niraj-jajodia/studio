
interface PageHeaderProps {
    title: string;
    description?: string;
}

export function PageHeader({ title, description }: PageHeaderProps) {
    return (
        <div>
            <h1 className="font-headline text-xl font-bold tracking-tight text-foreground md:text-2xl">
                {title}
            </h1>
            {description && (
                <p className="mt-1 text-xs text-muted-foreground">
                    {description}
                </p>
            )}
        </div>
    );
}
