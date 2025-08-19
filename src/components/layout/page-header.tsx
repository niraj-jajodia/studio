interface PageHeaderProps {
    title: string;
    description?: string;
}

export function PageHeader({ title, description }: PageHeaderProps) {
    return (
        <div>
            <h1 className="font-headline text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                {title}
            </h1>
            {description && (
                <p className="mt-2 text-lg text-muted-foreground">
                    {description}
                </p>
            )}
        </div>
    );
}
