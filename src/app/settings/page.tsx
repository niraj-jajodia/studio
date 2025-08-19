
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, ChevronRight, Wifi } from "lucide-react";
import Link from "next/link";

export default function SettingsPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />
                
                <Card>
                    <CardHeader>
                        <CardTitle>Application</CardTitle>
                        <CardDescription>
                            Manage and upload shared documents or test connectivity.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 md:grid-cols-2">
                        <Link href="/settings/documents" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <FileText className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manage Documents</p>
                                        <p className="text-sm text-muted-foreground">Upload & update PDFs</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                         <Link href="/settings/test-connectivity" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Wifi className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Test Connectivity</p>
                                        <p className="text-sm text-muted-foreground">Check Firebase Storage connection</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Appearance</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p>Theme settings will go here.</p>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader>
                        <CardTitle>Account</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p>Account settings will go here.</p>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
