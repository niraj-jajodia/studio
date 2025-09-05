
"use client";

import * as React from "react";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import { Loader2, AlertTriangle, Users as PartiesIcon } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText, Undo2, FileBadge } from "lucide-react";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { getCertificates, sendExpiryNotifications } from "@/data/firebase-data";
import { Certificate } from "@/lib/types";
import { differenceInDays, isBefore, startOfToday, format } from "date-fns";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Link from "next/link";
import { cn } from "@/lib/utils";


export default function ModulesPage() {
    const { user, userDetails, loading, setIsNavigating } = useAuth();
    const router = useRouter();
    const [loadingModule, setLoadingModule] = React.useState<string | null>(null);
    const [expiringCerts, setExpiringCerts] = React.useState<Certificate[]>([]);


    const modules = [
        {
        title: "Orders",
        description: "Manage sales and customer orders.",
        icon: Boxes,
        link: "/orders/dashboard",
        },
        {
        title: "Production",
        description: "Oversee the production schedule.",
        icon: Factory,
        link: "/production/dashboard",
        },
        {
        title: "Dispatch",
        description: "Coordinate delivery and logistics.",
        icon: Truck,
        link: "/dispatch/dashboard",
        disabled: false,
        },
        {
        title: "Goods Returns",
        description: "Manage returned goods.",
        icon: Undo2,
        link: "/goods-returns",
        disabled: false,
        },
        {
        title: "Inventory",
        description: "Track stock and materials.",
        icon: GanttChartSquare,
        link: "/inventory",
        disabled: false,
        },
         {
        title: "Parties",
        description: "Manage customer information.",
        icon: PartiesIcon,
        link: "/parties",
        disabled: false,
        },
        {
        title: "Accounts",
        description: "Handle billing, expenses, and staff.",
        icon: Receipt,
        link: "/accounts/dashboard",
        disabled: false,
        },
        {
        title: "Share Documents",
        description: "Share catalogues and price lists.",
        icon: FileText,
        link: "/share",
        disabled: false,
        },
        {
        title: "Licenses and Certificates",
        description: "Manage licenses and certificates.",
        icon: FileBadge,
        link: "/certificates",
        disabled: false,
        },
        {
        title: "Employee",
        description: "Manage employee information.",
        icon: Users,
        link: "/employee/dashboard",
        disabled: false,
        }
    ]
    
    const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';

    React.useEffect(() => {
        if (!loading && !userDetails) {
             router.replace('/login');
        }
        
        if (isManagerOrAdmin) {
            const checkCertificates = async () => {
                // This will now generate bell-icon notifications as well.
                await sendExpiryNotifications();

                const certs = await getCertificates();
                const today = new Date();
                
                const expiringOrExpired = certs.filter(cert => {
                    if (!cert.expiresAt) return false;
                    const expiryDate = new Date(cert.expiresAt);
                    const daysUntilExpiry = differenceInDays(expiryDate, today);
                    return daysUntilExpiry <= 30;
                });

                expiringOrExpired.sort((a,b) => new Date(a.expiresAt!).getTime() - new Date(b.expiresAt!).getTime());

                setExpiringCerts(expiringOrExpired);
            };
            checkCertificates();
        }
    }, [userDetails, loading, router, isManagerOrAdmin]);
    
    if (loading || !userDetails) {
        return (
             <div className="flex h-screen w-full items-center justify-center bg-background">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }
    
    if (!isManagerOrAdmin) {
        // Non-admin users are redirected from the root page
        router.replace('/employee/dashboard');
         // Render loader while redirecting
        return (
             <div className="flex h-screen w-full items-center justify-center bg-background">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    const visibleModules = modules.filter(module => {
        if (module.title === 'Employee') {
             return !isManagerOrAdmin;
        }
        return true;
    });

    const handleModuleClick = (link: string, title: string) => {
        setLoadingModule(title);
        setIsNavigating(true);
        router.push(link);
    }

    const videoUrl = "https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/resources%2FJU_Colorstar_Video.mp4?alt=media";

    return (
        <div className="relative flex min-h-screen w-full flex-col bg-header-background">
            <Header />
            <main className="container flex-1 py-8 bg-background rounded-t-3xl pb-8">
                <div className="flex flex-col gap-8">
                    {isManagerOrAdmin && expiringCerts.length > 0 && (
                        <Alert variant="destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Licenses Expiring Soon or Expired</AlertTitle>
                            <AlertDescription>
                                <ul className="list-disc list-inside mt-2">
                                    {expiringCerts.map(cert => {
                                        const expiryDate = new Date(cert.expiresAt!);
                                        const isExpired = isBefore(expiryDate, new Date());
                                        const textColor = isExpired ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400';
                                        return (
                                            <li key={cert.id} className={cn("font-semibold", textColor)}>
                                                <Link href="/certificates" className="hover:underline">
                                                    {cert.title} {isExpired ? 'expired' : 'expires'} on {format(expiryDate, 'PPP')}
                                                </Link>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="max-w-xs mx-auto rounded-lg overflow-hidden shadow-lg border">
                        <video
                            src={videoUrl}
                            width="100%"
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="aspect-video object-cover"
                            data-ai-hint="promotional video"
                        >
                            Your browser does not support the video tag.
                        </video>
                    </div>

                    <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
                    {visibleModules.map((module) => (
                        <ModuleCard 
                            key={module.title}
                            {...module}
                            onClick={module.link && !module.disabled ? () => handleModuleClick(module.link, module.title) : undefined}
                            link={undefined} // We are using onClick now
                            loading={loadingModule === module.title}
                        />
                    ))}
                    </div>
                </div>
            </main>
             <div className="bg-background">
                <Footer />
            </div>
        </div>
    );
}
