

"use client";

import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { useAuth } from "@/context/auth-context";

export function ImportProgressBar() {
    const { importProgress } = useAuth();
    if (!importProgress) return null;

    const percentage = importProgress.total > 0 ? (importProgress.processed / importProgress.total) * 100 : 0;
    const isIndeterminate = importProgress.total === 1 && importProgress.processed === 0;

    return (
         <Card>
            <CardHeader className="p-4">
                <CardTitle className="text-sm font-medium">Importing Orders...</CardTitle>
                 {!isIndeterminate && (
                    <CardDescription className="text-xs">
                        Processing record {importProgress.processed.toLocaleString()} of {importProgress.total.toLocaleString()}
                    </CardDescription>
                )}
            </CardHeader>
            <CardContent className="p-4 pt-0">
                 <Progress value={isIndeterminate ? undefined : percentage} />
            </CardContent>
        </Card>
    )
}
