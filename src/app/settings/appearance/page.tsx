

"use client";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { themes, ThemeName } from "@/lib/themes";
import { useTheme } from "@/context/theme-context";
import { cn } from "@/lib/utils";
import { Check, Laptop, Moon, Sun } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function AppearancePage() {
    const { theme: currentTheme, setTheme: setThemePalette, mode, setMode } = useTheme();
    const { updateUser } = useAuth();

    const handleThemeChange = (name: ThemeName) => {
        setThemePalette(name);
        updateUser({ theme: name });
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title="Appearance"
                    description="Customize the look and feel of the app."
                />
                 <Card>
                    <CardHeader>
                        <CardTitle>Color Mode</CardTitle>
                        <CardDescription>Select the color scheme for the application.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                        <div className="grid grid-cols-3 gap-2">
                            <Button variant={mode === 'light' ? 'default' : 'outline'} onClick={() => setMode('light')}>
                                <Sun className="mr-2" /> Light
                            </Button>
                             <Button variant={mode === 'dark' ? 'default' : 'outline'} onClick={() => setMode('dark')}>
                                <Moon className="mr-2" /> Dark
                            </Button>
                             <Button variant={mode === 'system' ? 'default' : 'outline'} onClick={() => setMode('system')}>
                                <Laptop className="mr-2" /> System
                            </Button>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Select a Theme</CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                        {themes.map((theme) => (
                             <div key={theme.name} className="space-y-2">
                                <button
                                    onClick={() => handleThemeChange(theme.name)}
                                    className={cn(
                                        "flex flex-col items-start gap-2 rounded-lg border-2 p-2 w-full transition-all",
                                        currentTheme?.name === theme.name ? "border-primary" : "border-transparent hover:border-primary/50"
                                    )}
                                    aria-label={`Select ${theme.label} theme`}
                                >
                                    <div className="flex items-center gap-2">
                                        <div
                                            className="h-8 w-8 rounded-full"
                                            style={{ backgroundColor: `hsl(${theme.light.primary})` }}
                                        />
                                        <div
                                            className="h-8 w-8 rounded-full"
                                            style={{ backgroundColor: `hsl(${theme.light.accent})` }}
                                        />
                                        <div
                                            className="h-8 w-8 rounded-full"
                                            style={{ backgroundColor: `hsl(${theme.light.background})`, border: '1px solid hsl(var(--border))' }}
                                        />
                                    </div>
                                    
                                </button>
                                <div className="flex items-center justify-center">
                                    {currentTheme?.name === theme.name && <Check className="h-5 w-5 text-primary" />}
                                    <span className="text-sm font-medium ml-2">{theme.label}</span>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
