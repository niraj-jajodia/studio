
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { testStorageConnectivity } from "@/data/firebase-data";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CheckCircle, Loader2, Wifi, WifiOff, XCircle } from "lucide-react";

type TestResult = {
    success: boolean;
    message: string;
    data?: any;
}

export default function TestConnectivityPage() {
    const [loading, setLoading] = React.useState(false);
    const [result, setResult] = React.useState<TestResult | null>(null);

    const handleTest = async () => {
        setLoading(true);
        setResult(null);
        const testResult = await testStorageConnectivity();
        setResult(testResult);
        setLoading(false);
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title="Test Connectivity"
                    description="Verify that the application can successfully connect to Firebase Storage."
                />
                
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                           <Wifi className="h-5 w-5"/>
                           Firebase Storage
                        </CardTitle>
                        <CardDescription>
                            Click the button below to attempt to list the root folders in your storage bucket.
                            This confirms if your configuration and security rules are set up correctly for read access.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={handleTest} disabled={loading}>
                            {loading ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    <span>Testing...</span>
                                </>
                            ) : "Run Connection Test"}
                        </Button>
                    </CardContent>
                </Card>

                {result && (
                     <Alert variant={result.success ? "default" : "destructive"}>
                        {result.success ? (
                            <CheckCircle className="h-4 w-4" />
                        ) : (
                            <XCircle className="h-4 w-4" />
                        )}
                        <AlertTitle>{result.success ? "Connection Successful" : "Connection Failed"}</AlertTitle>
                        <AlertDescription>
                            {result.message}
                            {result.success && result.data?.folders?.length > 0 && (
                                <div className="mt-2">
                                    <p className="font-semibold">Folders found:</p>
                                    <ul className="list-disc pl-5">
                                        {result.data.folders.map((folder: string) => (
                                            <li key={folder}>{folder}/</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {result.success && result.data?.folders?.length === 0 && (
                                 <p className="mt-2">Your storage bucket is empty.</p>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
            </div>
        </MainLayout>
    );
}
