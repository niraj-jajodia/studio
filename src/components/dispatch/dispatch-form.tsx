
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "../ui/form";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { getOrdersFirebase } from "@/data/firebase-data";
import { OrderItem, Order, DispatchPlanItem, Vehicle, DispatchPlan } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, Weight, Check, ChevronsUpDown, ChevronDown } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Checkbox } from "../ui/checkbox";
import { format } from "date-fns";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDispatchPlan, updateDispatchPlan } from "@/data/dispatch-data";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Badge } from "../ui/badge";
import { getVehicles } from "@/data/vehicle-data";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { Textarea } from "../ui/textarea";

const dispatchFormSchema = z.object({
  dispatchDate: z.date({ required_error: "A dispatch date is required." }),
  vehicleType: z.enum(["Truck", "DI"], { required_error: "Vehicle type is required." }),
  vehicleNumber: z.string().min(1, "Vehicle number is required."),
  permittedWeight: z.coerce.number().optional(),
  ownerType: z.enum(["Transport", "Individual"], { required_error: "Owner type is required." }),
  ownerName: z.string().min(1, "Owner/Transport name is required."),
  ownerContactNumber: z.string().optional(),
  ownerBankDetails: z.object({
    accountHolderName: z.string().optional(),
    bankName: z.string().optional(),
    ifscCode: z.string().optional(),
    accountNumber: z.string().optional(),
  }).optional(),
  selectedItems: z.array(z.string()).min(1, "You must select at least one item to dispatch."),
});

type DispatchFormValues = z.infer<typeof dispatchFormSchema>;

type ItemForDispatch = OrderItem & {
  orderId: string;
  customerName: string;
  orderStatus: string;
};

interface DispatchFormProps {
    plan?: DispatchPlan | null;
    defaultDate?: Date;
}

export function DispatchForm({ plan, defaultDate }: DispatchFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { setIsNavigating } = useAuth();
  const [loading, setLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [items, setItems] = React.useState<ItemForDispatch[]>([]);
  const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
  const [isVehiclePopoverOpen, setIsVehiclePopoverOpen] = React.useState(false);
  const [isDetailsExpanded, setIsDetailsExpanded] = React.useState(false);

  const isEditMode = !!plan?.id;

  const form = useForm<DispatchFormValues>({
    resolver: zodResolver(dispatchFormSchema),
    defaultValues: plan ? {
        ...plan,
        dispatchDate: new Date(plan.dispatchDate),
        selectedItems: plan.items.map(i => i.item.id!),
    } : {
      dispatchDate: defaultDate || new Date(),
      selectedItems: [],
      ownerContactNumber: '',
      ownerBankDetails: {
          accountHolderName: '',
          bankName: '',
          ifscCode: '',
          accountNumber: '',
      },
      vehicleNumber: '',
      ownerName: '',
    },
  });

  React.useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [orders, fetchedVehicles] = await Promise.all([
          getOrdersFirebase(),
          getVehicles()
        ]);
        
        const dispatchableItems: ItemForDispatch[] = orders
            .filter(order => order.customerName.toLowerCase() !== 'stock')
            .flatMap(order => 
                order.items
                    .filter(item => item.orderItemStatus === 'Completed' || item.orderItemStatus === 'Fulfilled from Ready Stock')
                    .map(item => ({
                        ...item,
                        orderId: order.id,
                        customerName: order.customerName,
                        orderStatus: order.status
                    }))
            );
        
        // If editing, also include the items already in the plan, even if their status changed
        if(plan) {
            plan.items.forEach(planItem => {
                if (!dispatchableItems.some(di => di.id === planItem.item.id)) {
                     dispatchableItems.push({
                         ...planItem.item,
                         orderId: planItem.orderId,
                         customerName: planItem.customerName,
                         orderStatus: 'Unknown'
                     });
                }
            });
        }


        setItems(dispatchableItems);
        setVehicles(fetchedVehicles);

      } catch (error) {
        toast({ title: "Error", description: "Could not fetch dispatchable items or vehicles.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, [toast, plan]);
  
  const onSubmit = async (data: DispatchFormValues) => {
    setIsSaving(true);
    try {
        const planItems: DispatchPlanItem[] = data.selectedItems.map(itemId => {
            const originalItem = items.find(i => i.id === itemId);
            if (!originalItem) throw new Error("Could not find selected item details.");
            
            const { customerName, orderStatus, ...itemForPlan } = originalItem;

            return {
                orderId: originalItem.orderId,
                customerName: originalItem.customerName,
                item: itemForPlan,
            };
        });

        if (isEditMode && plan) {
             const planPayload = {
                ...data,
                dispatchDate: data.dispatchDate,
                items: planItems,
            };
            await updateDispatchPlan(plan.dispatchDate, plan.id, planPayload);
            toast({ title: "Success", description: "Dispatch plan updated successfully." });
        } else {
            const planPayload = {
                ...data,
                items: planItems,
            };
            await addDispatchPlan(data.dispatchDate, planPayload);
            toast({ title: "Success", description: "Dispatch plan created successfully." });
        }
        
        setIsNavigating(true);
        router.push(`/dispatch/dashboard?date=${format(data.dispatchDate, "yyyy-MM-dd")}`);

    } catch (error) {
        console.error(error);
        const action = isEditMode ? 'update' : 'create';
        toast({ title: "Error", description: `Failed to ${action} dispatch plan.`, variant: "destructive" });
    } finally {
        setIsSaving(false);
    }
  };
  
  const handleCancel = () => {
    setIsNavigating(true);
    router.push('/dispatch/dashboard');
  }

  const handleVehicleSelect = (vehicle: Vehicle | null) => {
    if (vehicle) {
        form.setValue('vehicleNumber', vehicle.vehicleNumber);
        form.setValue('vehicleType', vehicle.vehicleType);
        form.setValue('permittedWeight', vehicle.permittedWeight || undefined);
        form.setValue('ownerType', vehicle.ownerType);
        form.setValue('ownerName', vehicle.ownerName);
        form.setValue('ownerContactNumber', vehicle.ownerContactNumber || '');
        form.setValue('ownerBankDetails', {
            accountHolderName: vehicle.ownerBankDetails?.accountHolderName || '',
            bankName: vehicle.ownerBankDetails?.bankName || '',
            ifscCode: vehicle.ownerBankDetails?.ifscCode || '',
            accountNumber: vehicle.ownerBankDetails?.accountNumber || '',
        });
        setIsDetailsExpanded(false); // Collapse details when an existing vehicle is selected
    } else {
        // This case is for when a new vehicle number is typed.
        // We only update the vehicleNumber field and expand the details section.
        const currentInput = form.getValues('vehicleNumber');
        form.reset({
            ...form.getValues(),
            vehicleNumber: currentInput,
            vehicleType: undefined,
            permittedWeight: undefined,
            ownerType: undefined,
            ownerName: '',
            ownerContactNumber: '',
            ownerBankDetails: { accountHolderName: '', bankName: '', ifscCode: '', accountNumber: '' },
        });
        setIsDetailsExpanded(true); // Expand for new vehicle entry
    }
    setIsVehiclePopoverOpen(false);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Dispatch Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
              control={form.control}
              name="dispatchDate"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Dispatch Date</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
                          {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={field.value} onSelect={field.onChange} initialFocus />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="vehicleNumber"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Vehicle Number</FormLabel>
                   <Popover open={isVehiclePopoverOpen} onOpenChange={setIsVehiclePopoverOpen}>
                        <PopoverTrigger asChild>
                            <FormControl>
                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                    {field.value || "Select or type vehicle number"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                                <CommandInput
                                    placeholder="Search or type new vehicle..."
                                    onValueChange={(search) => field.onChange(search)}
                                    value={field.value || ''}
                                />
                                <CommandList>
                                    <CommandEmpty onSelect={() => handleVehicleSelect(null)}>
                                        <div className="p-2 text-sm">No vehicle found. Click to add "{field.value}".</div>
                                    </CommandEmpty>
                                    <CommandGroup>
                                        {vehicles
                                            .filter(v => v.vehicleNumber.toLowerCase().includes(field.value?.toLowerCase() || ''))
                                            .map((vehicle) => (
                                            <CommandItem
                                                value={vehicle.vehicleNumber}
                                                key={vehicle.vehicleNumber}
                                                onSelect={() => handleVehicleSelect(vehicle)}
                                            >
                                                <Check className={cn("mr-2 h-4 w-4", vehicle.vehicleNumber === field.value ? "opacity-100" : "opacity-0")} />
                                                {vehicle.vehicleNumber}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Collapsible open={isDetailsExpanded} onOpenChange={setIsDetailsExpanded}>
            <Card>
                <CollapsibleTrigger asChild>
                    <CardHeader className="flex flex-row items-center justify-between cursor-pointer">
                        <CardTitle>Vehicle & Owner Details</CardTitle>
                        <Button variant="ghost" size="sm" className="w-9 p-0">
                            <ChevronDown className="h-4 w-4 transition-transform duration-200 data-[state=open]:rotate-180" />
                            <span className="sr-only">Toggle</span>
                        </Button>
                    </CardHeader>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <CardContent className="space-y-6">
                       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                         <FormField
                            control={form.control}
                            name="vehicleType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                <FormLabel>Vehicle Type</FormLabel>
                                <FormControl>
                                    <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4">
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Truck" /></FormControl><FormLabel className="font-normal">Truck</FormLabel></FormItem>
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="DI" /></FormControl><FormLabel className="font-normal">DI</FormLabel></FormItem>
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                             <FormField
                            control={form.control}
                            name="ownerType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                <FormLabel>Owner Type</FormLabel>
                                <FormControl>
                                    <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4">
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Transport" /></FormControl><FormLabel className="font-normal">Transport</FormLabel></FormItem>
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Individual" /></FormControl><FormLabel className="font-normal">Individual</FormLabel></FormItem>
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                             <FormField control={form.control} name="ownerName" render={({ field }) => (<FormItem><FormLabel>Owner/Transport Name</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="ownerContactNumber" render={({ field }) => (<FormItem><FormLabel>Contact Number</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="permittedWeight" render={({ field }) => (<FormItem><FormLabel>Permitted Weight (MT)</FormLabel><FormControl><Input type="number" {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                       </div>
                        <div className="pt-4 border-t">
                            <h4 className="text-sm font-medium mb-4">Owner/Transport Bank Details</h4>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                 <FormField control={form.control} name="ownerBankDetails.accountHolderName" render={({ field }) => (<FormItem><FormLabel>Name as per Bank</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                 <FormField control={form.control} name="ownerBankDetails.bankName" render={({ field }) => (<FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                 <FormField control={form.control} name="ownerBankDetails.accountNumber" render={({ field }) => (<FormItem><FormLabel>Account Number</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                 <FormField control={form.control} name="ownerBankDetails.ifscCode" render={({ field }) => (<FormItem><FormLabel>IFSC Code</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                        </div>
                    </CardContent>
                </CollapsibleContent>
            </Card>
        </Collapsible>
        
        <Card>
            <CardHeader>
                <CardTitle>Select Items for Dispatch</CardTitle>
                <CardDescription>Choose from items marked as 'Completed' or 'Fulfilled from Ready Stock'.</CardDescription>
            </CardHeader>
            <CardContent>
                {loading ? <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div> : (
                    <FormField
                        control={form.control}
                        name="selectedItems"
                        render={({ field }) => (
                            <FormItem>
                                 <div className="border rounded-md max-h-[50vh] overflow-y-auto">
                                    <Table>
                                        <TableHeader className="sticky top-0 bg-background">
                                            <TableRow>
                                                <TableHead className="w-10"></TableHead>
                                                <TableHead>Customer</TableHead>
                                                <TableHead>Details</TableHead>
                                                <TableHead>Qty</TableHead>
                                                <TableHead>Approx Net Wt</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {items.map((item, index) => {
                                                const details = [
                                                    item.boardType,
                                                    `${item.thickness}mm`,
                                                    `${item.size}ft`,
                                                    item.lamination,
                                                    item.laminateFinish,
                                                    item.pvc,
                                                    item.side1Design,
                                                    item.side2Design,
                                                ].filter(Boolean).join(' | ');

                                                return (
                                                    <TableRow key={`${item.orderId}-${item.id}-${index}`}>
                                                        <TableCell>
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value?.includes(item.id!)}
                                                                    onCheckedChange={(checked) => {
                                                                        return checked
                                                                            ? field.onChange([...(field.value || []), item.id!])
                                                                            : field.onChange(field.value?.filter(id => id !== item.id))
                                                                    }}
                                                                />
                                                            </FormControl>
                                                        </TableCell>
                                                        <TableCell>{item.customerName}<br/><span className="text-xs text-muted-foreground">Order #{item.orderId.substring(0,6)}...</span></TableCell>
                                                        <TableCell className="text-xs">{details}</TableCell>
                                                        <TableCell>{item.quantity}</TableCell>
                                                         <TableCell>
                                                            {item.weight ? (
                                                                <Badge variant="secondary">
                                                                    <Weight className="mr-1 h-3 w-3"/>
                                                                    {item.weight.toFixed(2)} kg
                                                                </Badge>
                                                            ) : 'N/A'}
                                                         </TableCell>
                                                    </TableRow>
                                                )
                                            })}
                                        </TableBody>
                                    </Table>
                                 </div>
                                 <FormMessage />
                            </FormItem>
                        )}
                    />
                )}
            </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleCancel}>Cancel</Button>
            <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="mr-2 animate-spin" />}
                <Save className="mr-2" />
                {isEditMode ? 'Update Dispatch Plan' : 'Create Dispatch Plan'}
            </Button>
        </div>
      </form>
    </Form>
  );
}
