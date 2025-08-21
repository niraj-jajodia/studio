
"use client";

import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";

interface ImportProgressBarProps {
    progress: {
        processed: number;
        total: number;
    } | null;
}

export function ImportProgressBar({ progress }: ImportProgressBarProps) {
    if (!progress) return null;

    const percentage = progress.total > 0 ? (progress.processed / progress.total) * 100 : 0;

    return (
         <Card>
            <CardHeader className="p-4">
                <CardTitle className="text-sm font-medium">Importing Orders...</CardTitle>
                <CardDescription className="text-xs">
                    Processing record {progress.processed.toLocaleString()} of {progress.total.toLocaleString()}
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0">
                <Progress value={percentage} />
            </CardContent>
        </Card>
    )
}
