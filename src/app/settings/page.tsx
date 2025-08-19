
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight, Palette, FileText, User as UserIcon } from "lucide-react";
import Link from "next/link";

export default function SettingsPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />
                
                <Card>
                    <CardHeader>
                        <CardTitle>Appearance</CardTitle>
                         <CardDescription>
                            Customize the look and feel of the application.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/appearance" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Palette className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Change Theme</p>
                                        <p className="text-sm text-muted-foreground">Select from 10 different color palettes</p>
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
                        <CardTitle>Documents</CardTitle>
                         <CardDescription>
                            Manage shared company documents like catalogues and price lists.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/documents" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <FileText className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manage Documents</p>
                                        <p className="text-sm text-muted-foreground">Upload and update shared PDFs</p>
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
                        <CardTitle>Account</CardTitle>
                         <CardDescription>
                            Manage your personal information and preferences.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/account" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <UserIcon className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manage Account</p>
                                        <p className="text-sm text-muted-foreground">Update your profile and settings</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
