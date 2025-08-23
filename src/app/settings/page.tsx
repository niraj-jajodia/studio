
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight, Palette, FileText, User as UserIcon, Wrench, Weight, DatabaseZap, Landmark } from "lucide-react";
import Link from "next/link";
import { DataMigrationCard } from "@/components/settings/data-migration-card";

export default function SettingsPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />
                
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
                        <CardTitle>Product Variables</CardTitle>
                         <CardDescription>
                            Manage the options available in the order form.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/products" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Wrench className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Edit Product Options</p>
                                        <p className="text-sm text-muted-foreground">Update board types, designs, etc.</p>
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
                        <CardTitle>Board Weight</CardTitle>
                         <CardDescription>
                            Configure the weight for each board combination.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/board-weight" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Weight className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Configure Weights</p>
                                        <p className="text-sm text-muted-foreground">Set weight (kgs) for each board type</p>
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
                        <CardTitle>Salary Advance</CardTitle>
                         <CardDescription>
                            Set the maximum amount a manager can approve.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/advance-limit" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Landmark className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manager Approval Limit</p>
                                        <p className="text-sm text-muted-foreground">Define salary advance limit</p>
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

                <DataMigrationCard />

            </div>
        </MainLayout>
    );
}
