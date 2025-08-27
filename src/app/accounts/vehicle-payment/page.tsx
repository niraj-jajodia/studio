
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft, ChevronsUpDown, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Vehicle } from "@/lib/types";
import { getVehicles } from "@/data/vehicle-data";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export default function VehiclePaymentPage() {
    const { setIsNavigating } = useAuth();
    const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const [selectedVehicle, setSelectedVehicle] = React.useState<Vehicle | null>(null);

    React.useEffect(() => {
        const fetchVehicleData = async () => {
            setLoading(true);
            try {
                const allVehicles = await getVehicles();
                const vehiclesWithPending = allVehicles.filter(v => v.pendingPayments && Object.keys(v.pendingPayments).length > 0);
                setVehicles(vehiclesWithPending);
            } catch (error) {
                toast({
                    title: "Error fetching vehicles",
                    description: "Could not load the vehicle list. Please try again.",
                    variant: "destructive"
                });
            } finally {
                setLoading(false);
            }
        };

        fetchVehicleData();
    }, [toast]);
    
    if (loading) {
        return (
            <MainLayout>
                <div className="flex items-center justify-center p-8 h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
             {selectedVehicle && (
                <Dialog open={!!selectedVehicle} onOpenChange={() => setSelectedVehicle(null)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{selectedVehicle.vehicleNumber}</DialogTitle>
                            <DialogDescription>{selectedVehicle.ownerName} ({selectedVehicle.ownerType})</DialogDescription>
                        </DialogHeader>
                        <div className="text-sm">
                            <p><strong>Contact:</strong> {selectedVehicle.ownerContactNumber || 'N/A'}</p>
                            <p><strong>Vehicle Type:</strong> {selectedVehicle.vehicleType}</p>
                            <h4 className="font-semibold mt-4 mb-2">Bank Details</h4>
                            <p><strong>A/C Holder:</strong> {selectedVehicle.ownerBankDetails?.accountHolderName || 'N/A'}</p>
                            <p><strong>Bank:</strong> {selectedVehicle.ownerBankDetails?.bankName || 'N/A'}</p>
                            <p><strong>A/C No:</strong> {selectedVehicle.ownerBankDetails?.accountNumber || 'N/A'}</p>
                            <p><strong>IFSC:</strong> {selectedVehicle.ownerBankDetails?.ifscCode || 'N/A'}</p>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setSelectedVehicle(null)}>Close</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Vehicle Payments"
                        description="Manage outstanding payments for vehicles."
                    />
                    <Button asChild variant="outline">
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Pending Payments</CardTitle>
                        <CardDescription>
                            List of all vehicles with pending payments from dispatches.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                       {vehicles.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">
                                No pending vehicle payments found.
                            </div>
                       ) : (
                           <Accordion type="multiple" className="w-full space-y-2">
                                {vehicles.map(vehicle => {
                                    const totalPending = Object.values(vehicle.pendingPayments || {}).reduce((sum, amount) => sum + amount, 0);
                                    
                                    return (
                                         <AccordionItem value={vehicle.vehicleNumber} key={vehicle.vehicleNumber} className="border rounded-md px-4">
                                            <AccordionTrigger className="hover:no-underline">
                                                <div className="flex justify-between items-center w-full">
                                                    <div className="flex items-center gap-2">
                                                         <span 
                                                            className={cn("p-0 h-auto font-semibold text-primary underline-offset-4 hover:underline")}
                                                            onClick={(e) => { e.stopPropagation(); setSelectedVehicle(vehicle);}}
                                                          >
                                                            {vehicle.vehicleNumber}
                                                         </span>
                                                        <span className="text-sm text-muted-foreground">{vehicle.ownerName}</span>
                                                    </div>
                                                    <span className="font-bold text-destructive pr-4">₹{totalPending.toLocaleString()}</span>
                                                </div>
                                            </AccordionTrigger>
                                            <AccordionContent>
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Dispatch ID</TableHead>
                                                            <TableHead className="text-right">Pending Amount</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {Object.entries(vehicle.pendingPayments || {}).map(([dispatchId, amount]) => (
                                                            <TableRow key={dispatchId}>
                                                                <TableCell className="font-mono text-xs">{dispatchId}</TableCell>
                                                                <TableCell className="text-right font-medium">₹{amount.toLocaleString()}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </AccordionContent>
                                         </AccordionItem>
                                    );
                                })}
                           </Accordion>
                       )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
