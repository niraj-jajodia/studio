
"use client";

import * as React from "react";
import { CreditCard, ClipboardCheck, HandCoins, Loader2, Copy } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";
import { useAuth } from "@/context/auth-context";
import { getEmployees, getEmployee, uploadIdCard } from "@/data/employee-data";
import { Employee } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";

export default function EmployeeDashboardPage() {
    const { userDetails } = useAuth();
    const { toast } = useToast();
    const [employee, setEmployee] = React.useState<Employee | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [isGeneratingCard, setIsGeneratingCard] = React.useState(false);

    React.useEffect(() => {
        const fetchEmployee = async () => {
            if (!userDetails) return;
            try {
                // In a real-world scenario with many employees, this might be inefficient.
                // But for a smaller set, it's a reliable way to find the employee record by auth UID.
                const allEmployees = await getEmployees();
                const currentEmployee = allEmployees.find(e => e.uid === userDetails.uid);
                
                if (currentEmployee) {
                    // Fetch full, fresh details to ensure data is up-to-date
                    const fullDetails = await getEmployee(currentEmployee.id);
                    setEmployee(fullDetails);
                } else {
                     toast({ title: "Error", description: "Your employee record could not be found.", variant: "destructive" });
                }
            } catch (error) {
                 toast({ title: "Error", description: "Could not load your employee data.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchEmployee();
    }, [userDetails, toast]);

    const handleGenerateIdCard = async () => {
        if (!employee) {
            toast({ title: "Error", description: "Employee data not loaded yet.", variant: "destructive" });
            return;
        }
        
        setIsGeneratingCard(true);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            toast({ title: "Error", description: "Canvas not supported.", variant: "destructive" });
            setIsGeneratingCard(false);
            return;
        }

        const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = (e) => {
                console.error("Image failed to load:", src, e);
                reject(new Error(`Failed to load image from ${src}`));
            };
            img.src = src;
        });

        try {
            const logoUrl = "https://img1.wsimg.com/isteam/ip/e9d35c00-7097-44c7-b6ce-a35f0a588585/Logo-9619b9d.png";
            const photoUrl = employee.photoURL || 'https://placehold.co/400x400.png';

            const [logoImg, profilePicImg] = await Promise.all([
                loadImage(logoUrl),
                loadImage(photoUrl)
            ]);

            const cardWidth = 600;
            const cardHeight = 1050;
            const headerHeight = 220; 
            canvas.width = cardWidth;
            canvas.height = cardHeight;

            // --- Drawing Logic ---
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cardWidth, cardHeight);
            
            // Header bar
            ctx.fillStyle = '#E8EFFF';
            ctx.fillRect(0, 0, cardWidth, headerHeight);

            // Company Logo
            const logoAspectRatio = logoImg.width / logoImg.height;
            const logoHeight = 80;
            const logoWidth = logoHeight * logoAspectRatio;
            ctx.drawImage(logoImg, (cardWidth - logoWidth) / 2, 20, logoWidth, logoHeight);

            // "EMPLOYEE ID" text
            ctx.font = 'bold 30px Arial';
            ctx.fillStyle = '#004A99';
            ctx.textAlign = 'center';
            ctx.fillText("EMPLOYEE ID", cardWidth / 2, 145);

            // Profile picture
            const picSize = 200;
            const picX = (cardWidth - picSize) / 2;
            const picY = headerHeight - (picSize / 2) + 20; 
            ctx.save();
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(profilePicImg, picX, picY, picSize, picSize);
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 8;
            ctx.stroke();
            ctx.restore();

            // Text content
            let textYStart = picY + picSize + 60;
            ctx.textAlign = 'center';
            
            const fullName = `${employee.firstName} ${employee.middleName || ''} ${employee.lastName}`.replace(/ +/g, ' ');
            ctx.font = 'bold 48px Arial';
            ctx.fillStyle = '#000000';
            ctx.fillText(fullName, cardWidth / 2, textYStart);
            textYStart += 60;
            
            ctx.font = '36px Arial';
            ctx.fillStyle = '#555555';
            ctx.fillText(employee.jobTitle, cardWidth / 2, textYStart);
            textYStart += 60;
            
            ctx.font = 'bold 36px Arial';
            ctx.fillStyle = '#004A99';
            ctx.fillText(employee.employeeNumber, cardWidth / 2, textYStart);
            textYStart += 80;

            const dataUri = canvas.toDataURL('image/png');
            const { downloadUrl } = await uploadIdCard(employee.id, dataUri);

            window.open(downloadUrl, '_blank');
            toast({ 
                title: "ID Card Generated", 
                description: "The card has been generated and opened in a new tab.",
                action: (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            navigator.clipboard.writeText(downloadUrl);
                            toast({ description: "URL copied to clipboard!" });
                        }}
                    >
                        <Copy className="mr-2 h-4 w-4" />
                        Copy URL
                    </Button>
                ),
            });

        } catch (error) {
             console.error("ID card generation failed", error);
             toast({ title: "Error", description: "Could not generate ID card. An image may have failed to load or your employee record is incomplete.", variant: "destructive"});
        } finally {
            setIsGeneratingCard(false);
        }
    };


    const employeeSections = [
        {
            title: "ID Card",
            description: "Generate your official ID card.",
            icon: CreditCard,
            action: handleGenerateIdCard,
            disabled: isGeneratingCard,
        },
        {
            title: "View Attendance",
            description: "Check your daily attendance records.",
            icon: ClipboardCheck,
            link: "/accounts/attendance",
        },
        {
            title: "Salary Advance",
            description: "View your salary advance history.",
            icon: HandCoins,
            link: "/accounts/salary-advance",
        },
    ];

    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        );
    }
    
    const pageTitle = userDetails?.displayName ? `Welcome, ${userDetails.displayName}` : "Employee Dashboard";
    const pageDescription = "Access your personal employment information and tools.";


    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title={pageTitle}
                    description={pageDescription}
                />
                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
                    {employeeSections.map((module) => (
                        <div key={module.title} onClick={module.action && !module.disabled ? module.action : undefined}>
                            <ModuleCard {...module} />
                        </div>
                    ))}
                </div>
            </div>
        </MainLayout>
    );
}
