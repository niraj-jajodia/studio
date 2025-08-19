
<<<<<<< HEAD
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, ChevronRight } from "lucide-react";
import Link from "next/link";

export default function SettingsPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />
                
                <Card>
                    <CardHeader>
                        <CardTitle>Documents</CardTitle>
                        <CardDescription>
                            Manage and upload shared documents like catalogues and price lists.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Link href="/settings/documents" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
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
=======
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SettingsPage() {
    return (
        <div className="flex flex-col gap-8">
            <PageHeader title="Settings" description="Manage your application settings." />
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
>>>>>>> 6bef031 (change the settings icon on the header to a user icon. also move the set)
    );
}
