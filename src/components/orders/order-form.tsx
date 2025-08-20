
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PlusCircle, ChevronsUpDown, Check, Play } from "lucide-react";
import { Textarea } from "../ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import type { Order, Customer, OrderStatus, RawBoardWeightConfig, OrderItem, ProductConfig } from "@/lib/types";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { OrderItemForm } from "./order-item-form";
import { addOrderFirebase, updateOrderFirebase, getCustomersFirebase, addCustomerFirebase, updateCustomerFirebase, getProductConfig, getRawBoardWeightConfig } from "@/data/firebase-data";
import { OrderItemCard } from "./order-item-card";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import useBeforeUnload from "@/hooks/use-before-unloaded";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { Badge } from "../ui/badge";

export const orderItemSchema = z.object({
  id: z.string().optional(),
  boardType: z.string().min(1, "Required"),
  thickness: z.coerce.number({invalid_type_error: "Required"}).min(0.1, "Must be > 0"), 
  size: z.string().min(1, "Required"),
  quantity: z.coerce.number({invalid_type_error: "Required"}).min(1, "Must be > 0"),
  lamination: z.string().min(1, "Required"),
  laminateFinish: z.string().optional(),
  pvc: z.string().optional(),
  side1Design: z.string().optional(),
  side2Design: z.string().optional(),
  orderItemStatus: z.string().optional(),
  weight: z.number().optional(),
});

export const orderFormSchema = z.object({
    customerName: z.string().min(1, 'Customer name is required.'),
    contactNumber: z.string().optional(),
    expectedDispatchDate: z.date(),
    specialNotes: z.string().optional(),
    items: z.array(orderItemSchema).min(1, 'Order must have at least one item.'),
    customerId: z.string().optional(),
    totalWeight: z.number().optional(),
});


export type OrderFormValues = z.infer<typeof orderFormSchema>;

const createEmptyItem = () => ({
    id: `new-${Date.now()}`,
    boardType: "",
    thickness: undefined as any,
    size: "",
    quantity: undefined as any,
    lamination: "",
    laminateFinish: "",
    pvc: "",
    side1Design: "",
    side2Design: "",
    orderItemStatus: "",
});

interface OrderFormProps {
    order?: Order | null;
}

const stickerOptions = [
    { id: 'colorStar', label: 'Add ColorStar sticker' },
    { id: 'eastLam', label: 'Add EastLam sticker' },
    { id: 'designName', label: 'Add Design Name sticker' },
] as const;

type StickerType = typeof stickerOptions[number]['id'];

export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [editingItemIndex, setEditingItemIndex] = React.useState<number | null>(null);
    const [showNewItemForm, setShowNewItemForm] = React.useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
    const [customers, setCustomers] = React.useState<Customer[]>([]);
    const [isCustomerPopoverOpen, setIsCustomerPopoverOpen] = React.useState(false);
    const [isConfirmingUpdate, setIsConfirmingUpdate] = React.useState(false);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<OrderFormValues | null>(null);
    const [statusToSubmit, setStatusToSubmit] = React.useState<OrderStatus>('active');
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [weightConfig, setWeightConfig] = React.useState<RawBoardWeightConfig>({});


    const isEditMode = !!order;

    const form = useForm<OrderFormValues>({
        resolver: zodResolver(orderFormSchema),
        defaultValues: isEditMode ? {
            ...order,
            expectedDispatchDate: order.expectedDispatchDate ? new Date(order.expectedDispatchDate) : new Date(),
            items: order.items.map(item => ({
                ...item,
                laminateFinish: item.laminateFinish || "",
                pvc: item.pvc || "",
                side1Design: item.side1Design || "",
                side2Design: item.side2Design || "",
                orderItemStatus: item.orderItemStatus || "",
            })) || [],
            contactNumber: order.contactNumber || "",
        } : {
        customerName: "",
        contactNumber: "",
        specialNotes: "",
        expectedDispatchDate: undefined,
        items: [],
        },
    });

    const { formState: { isDirty }, watch } = form;
    const { showDialog, UnsavedChangesConfirmationDialog } = useUnsavedChanges(isDirty);
    
    const watchedItems = watch('items');
    const totalOrderWeight = watch('totalWeight');
    
    React.useEffect(() => {
        let totalWeight = 0;
        const newItems = watchedItems.map(item => {
            const { boardType, thickness, size, quantity } = item;
            let itemWeight = 0;
            if (boardType && thickness && size && quantity > 0 && Object.keys(weightConfig).length > 0) {
                const weightKey = `${boardType}-${String(thickness).replace('.', '_')}-${size}`;
                const perItemWeight = weightConfig[weightKey];
                if (perItemWeight) {
                    itemWeight = perItemWeight * quantity;
                }
            }
            totalWeight += itemWeight;
            // Only update if the weight is different to avoid infinite loops
            if (item.weight !== itemWeight) {
                return { ...item, weight: itemWeight };
            }
            return item;
        });

        // Check if any item's weight actually changed
        if (JSON.stringify(newItems) !== JSON.stringify(watchedItems)) {
            form.setValue('items', newItems, { shouldDirty: true });
        }
        
        // Update total weight if it's different
        if (form.getValues('totalWeight') !== totalWeight) {
            form.setValue('totalWeight', totalWeight, { shouldDirty: true });
        }
    }, [watchedItems, weightConfig, form]);


    useBeforeUnload(isDirty);

    const handleCancel = () => {
        if (isDirty) {
            showDialog('/orders');
        } else {
            router.push('/orders');
        }
    }


    React.useEffect(() => {
        const fetchInitialData = async () => {
            const [fetchedCustomers, fetchedWeights, pConfig] = await Promise.all([
                getCustomersFirebase(),
                getRawBoardWeightConfig(),
                getProductConfig(),
            ]);
            setCustomers(fetchedCustomers);
            setWeightConfig(fetchedWeights);
            setProductConfig(pConfig);
        };
        fetchInitialData();
    }, []);

    const { fields, append, remove, update } = useFieldArray({
        control: form.control,
        name: "items",
    });

    const [stickerState, setStickerState] = React.useState<Record<StickerType, boolean>>({
        colorStar: false,
        eastLam: false,
        designName: false,
    });

    const specialNotes = form.watch('specialNotes');

    React.useEffect(() => {
        const initialStickerState: Record<StickerType, boolean> = { colorStar: false, eastLam: false, designName: false };
        let hasChanges = false;
        if (specialNotes) {
            for (const option of stickerOptions) {
                if (specialNotes.includes(option.label)) {
                    initialStickerState[option.id] = true;
                    hasChanges = true;
                }
            }
        }
        if(hasChanges) setStickerState(initialStickerState);
    }, []); // Run only once on mount

    React.useEffect(() => {
        const currentNotes = specialNotes || "";
        let newNotes = currentNotes;
        
        for (const option of stickerOptions) {
            const isChecked = stickerState[option.id];
            const hasNote = newNotes.includes(option.label);

            if (isChecked && !hasNote) {
                newNotes = newNotes ? `${newNotes}\\n${option.label}` : option.label;
            } else if (!isChecked && hasNote) {
                const lines = newNotes.split('\\n').filter(line => line !== option.label && line.trim() !== '');
                newNotes = lines.join('\\n');
            }
        }

        if (newNotes !== currentNotes) {
            form.setValue('specialNotes', newNotes, { shouldDirty: true });
        }
    }, [stickerState, form, specialNotes]);

  
  React.useEffect(() => {
    if (fields.length === 0 && !isEditMode) {
      setShowNewItemForm(true);
    } else {
      setShowNewItemForm(false);
    }
  }, [fields.length, isEditMode]);

  const proceedWithSubmit = async (data: OrderFormValues, status: OrderStatus) => {
    try {
        let customerId = data.customerId;
        const existingCustomer = customers.find(c => c.name.toLowerCase() === data.customerName.toLowerCase());

        if (existingCustomer) {
            customerId = existingCustomer.id;
            if (data.contactNumber && data.contactNumber !== existingCustomer.contactNumber) {
                await updateCustomerFirebase(existingCustomer.id, { contactNumber: data.contactNumber });
            }
        } else {
            const newCustomer = await addCustomerFirebase({
                name: data.customerName,
                contactNumber: data.contactNumber || ''
            });
            customerId = newCustomer.id;
        }

        const itemsWithWeight = data.items.map((item, index) => ({
            ...item,
            id: item.id && !item.id.startsWith('new-') ? item.id : `item-${Date.now()}-${index}`,
            weight: item.weight || 0,
        }));

        const totalOrderWeight = itemsWithWeight.reduce((sum, item) => sum + (item.weight || 0), 0);
        
        const orderData = { 
            ...data,
            customerId,
            items: itemsWithWeight,
            totalWeight: totalOrderWeight
        };

        if (isEditMode && order) {
            const updatedData: Partial<Order> = {
                ...orderData,
                status,
            };
            await updateOrderFirebase(order.id, updatedData);
            
            if (status !== 'draft') {
                const message = generateWhatsAppMessage({ ...order, ...updatedData } as Order, "Updated", order);
                sendWhatsAppMessage(null, message);
            }

            toast({
                title: "Order Updated!",
                description: `Order ${order.id.substring(0,6)}... has been successfully updated.`,
            });
        } else {
            const newOrderData = {
                ...orderData,
                status,
                createdAt: new Date(),
                updatedAt: new Date(),
                contactNumber: orderData.contactNumber || '',
            } as Omit<Order, 'id'>;
            const newOrder = await addOrderFirebase(newOrderData);

            if (status !== 'draft') {
                const message = generateWhatsAppMessage(newOrder, "Created");
                sendWhatsAppMessage(null, message);
            }
            
            toast({
                title: status === 'draft' ? "Draft Saved!" : "Order Created!",
                description: `Order for ${orderData.customerName} has been successfully ${status === 'draft' ? 'saved as a draft' : 'created'}.`,
            });
        }
        form.reset(); // To reset isDirty state
        router.push("/orders");
        router.refresh(); 
    } catch(e) {
        console.error("Failed to save order", e);
        toast({
            title: "Error",
            description: "There was a problem saving the order.",
            variant: "destructive"
        })
    } finally {
        setFormDataToSubmit(null);
        setIsConfirmingUpdate(false);
    }
  };

  const onSubmit = (status: OrderStatus) => async (data: OrderFormValues) => {
    const existingCustomer = customers.find(c => c.id === data.customerId);
    if (existingCustomer && data.contactNumber !== existingCustomer.contactNumber) {
        setFormDataToSubmit(data);
        setStatusToSubmit(status);
        setIsConfirmingUpdate(true);
    } else {
        await proceedWithSubmit(data, status);
    }
  }
  
  const handleAddNewItem = (itemData: z.infer<typeof orderItemSchema>) => {
    append({ ...itemData, id: `new-${Date.now()}` });
    setShowNewItemForm(false);
  };
  
  const handleUpdateItem = (itemData: z.infer<typeof orderItemSchema>) => {
    if (editingItemIndex !== null) {
        update(editingItemIndex, itemData);
        setEditingItemIndex(null);
    }
  };

  const handleEditItem = (index: number) => {
    setEditingItemIndex(index);
    setShowNewItemForm(true);
  }

  const handleDeleteItem = (index: number) => {
    remove(index);
  }
  
  const addDummyItems = () => {
    if (!productConfig) {
        toast({ title: "Please wait", description: "Product options are still loading."});
        return;
    }

    const randomCustomerNames = ["ABC Plywood", "Krishna Decor", "Shri Balaji Traders", "Veneer World", "Laminate Palace"];
    
    const getRandom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    
    remove();

    form.setValue('customerName', getRandom(randomCustomerNames));
    form.setValue('contactNumber', `98${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`);
    const date = new Date();
    date.setDate(date.getDate() + Math.floor(Math.random() * 10) + 1);
    form.setValue('expectedDispatchDate', date);
    form.setValue('specialNotes', 'This is a test order for demonstration purposes. Please handle with care.');

    const itemCount = Math.floor(Math.random() * 3) + 2; // 2 to 4 items
    for (let i = 0; i < itemCount; i++) {
        const boardType = getRandom(productConfig.boardTypes);
        const thickness = getRandom(boardType.thicknesses);
        const size = getRandom(thickness.sizes);
        const lamination = getRandom(productConfig.laminationOptions);
        const side1 = getRandom(productConfig.designOptions);
        const side2 = lamination.value === 'BSL' && Math.random() > 0.5 ? side1 : getRandom(productConfig.designOptions);

        const item: z.infer<typeof orderItemSchema> = {
            id: `new-${Date.now()}-${i}`,
            boardType: boardType.value,
            thickness: thickness.value,
            size: size.value,
            quantity: Math.floor(Math.random() * 41) + 10, // 10 to 50
            lamination: lamination.value,
            laminateFinish: lamination.value !== 'Plain' ? getRandom(productConfig.finishOptions).value : "",
            pvc: lamination.value !== 'Plain' ? getRandom(productConfig.pvcOptions).value : "No PVC",
            side1Design: lamination.value !== 'Plain' ? side1.value : "",
            side2Design: lamination.value !== 'Plain' ? side2.value : "",
        };
        append(item);
    }
    
    setShowNewItemForm(false);
  };

  const ActivateButton = () => (
    <Button type="button" onClick={form.handleSubmit(onSubmit('active'))}>
      <Play />
      <span>Activate & Send</span>
    </Button>
  );

  const SaveAndSendButton = () => {
    const text = isEditMode ? "Update & Send" : "Save & Send";
    return <Button type="button" onClick={form.handleSubmit(onSubmit(isEditMode ? order.status : 'active'))}>{text}</Button>
  }

  return (
    <>
      {UnsavedChangesConfirmationDialog}
      <AlertDialog open={isConfirmingUpdate} onOpenChange={setIsConfirmingUpdate}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Customer details changed</AlertDialogTitle>
                <AlertDialogDescription>
                    The contact number for this customer has been changed. Do you want to proceed and update the customer record?
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setIsConfirmingUpdate(false)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => {
                    if (formDataToSubmit) {
                        proceedWithSubmit(formDataToSubmit, statusToSubmit);
                    }
                }}>
                    Proceed & Update
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Form {...form}>
        <form className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Customer Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
               <div className="grid md:grid-cols-2 gap-4">
                  <FormField
                      control={form.control}
                      name="customerName"
                      render={({ field }) => (
                      <FormItem>
                          <FormLabel className="text-xs">Customer Name</FormLabel>
                          <Popover open={isCustomerPopoverOpen} onOpenChange={setIsCustomerPopoverOpen}>
                              <PopoverTrigger asChild>
                                  <FormControl>
                                      <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                          {field.value || "Select or type a customer name"}
                                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                      </Button>
                                  </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                  <Command>
                                      <CommandInput 
                                          placeholder="Search customer..." 
                                          onValueChange={(search) => field.onChange(search)}
                                          value={field.value}
                                      />
                                      <CommandList>
                                          <CommandEmpty>No customer found. Add new.</CommandEmpty>
                                          <CommandGroup>
                                              {customers
                                                  .filter(c => c.name.toLowerCase().includes(field.value?.toLowerCase() || ''))
                                                  .map((customer) => (
                                                  <CommandItem
                                                      value={customer.name}
                                                      key={customer.id}
                                                      onSelect={() => {
                                                          form.setValue("customerName", customer.name);
                                                          form.setValue("contactNumber", customer.contactNumber);
                                                          form.setValue("customerId", customer.id);
                                                          setIsCustomerPopoverOpen(false);
                                                      }}
                                                  >
                                                      <Check className={cn("mr-2 h-4 w-4", customer.name === field.value ? "opacity-100" : "opacity-0")} />
                                                      {customer.name}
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
                  <FormField
                      control={form.control}
                      name="contactNumber"
                      render={({ field }) => (
                      <FormItem>
                          <FormLabel className="text-xs">Contact Number (Optional)</FormLabel>
                          <FormControl>
                          <Input placeholder="e.g. 919876543210" {...field} />
                          </FormControl>
                          <FormMessage />
                      </FormItem>
                      )}
                  />
                   <FormField
                      control={form.control}
                      name="expectedDispatchDate"
                      render={({ field }) => (
                      <FormItem className="flex flex-col">
                            <FormLabel className="text-xs">Expected Dispatch Date</FormLabel>
                          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                          <PopoverTrigger asChild>
                              <FormControl>
                              <Button
                                  variant={"outline"}
                                  className={cn(
                                  "w-full pl-3 text-left font-normal",
                                  !field.value && "text-muted-foreground"
                                  )}
                              >
                                  {field.value ? (
                                  format(field.value, "PPP")
                                  ) : (
                                  <span>Pick a date</span>
                                  )}
                                  <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                              </Button>
                              </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={(date) => {
                                  field.onChange(date)
                                  setIsDatePickerOpen(false)
                              }}
                              disabled={(date) => date < new Date(new Date().setHours(0,0,0,0))}
                              initialFocus
                              />
                          </PopoverContent>
                          </Popover>
                          <FormMessage />
                      </FormItem>
                      )}
                  />
                  <div className="flex items-center space-x-2 pt-5">
                     <Label className="text-xs">Total Weight:</Label>
                     {totalOrderWeight && totalOrderWeight > 0 ? (
                        <Badge variant="secondary">~ {totalOrderWeight.toFixed(2)} kgs</Badge>
                     ) : (
                        <Badge variant="outline">N/A</Badge>
                     )}
                  </div>
                </div>
            </CardContent>
          </Card>
          
          {fields.length > 0 && (
             <Card>
                <CardHeader>
                  <CardTitle>Order Items</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                   {watchedItems.map((item, index) => (
                      <OrderItemCard 
                          key={fields[index].id}
                          item={item}
                          index={index}
                          onEdit={handleEditItem}
                          onDelete={handleDeleteItem}
                      />
                   ))}
                </CardContent>
             </Card>
          )}

          {(showNewItemForm || editingItemIndex !== null) && (
              <OrderItemForm 
                  key={editingItemIndex ?? 'new'}
                  onSave={editingItemIndex !== null ? handleUpdateItem : handleAddNewItem}
                  onCancel={() => {
                      setShowNewItemForm(false);
                      setEditingItemIndex(null);
                  }}
                  initialData={editingItemIndex !== null ? watchedItems[editingItemIndex] : undefined}
              />
          )}
          
          {!showNewItemForm && editingItemIndex === null && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setShowNewItemForm(true)}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Board Item
            </Button>
          )}

          <Card>
              <CardHeader>
                  <CardTitle>Special Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                   <FormField
                      control={form.control}
                      name="specialNotes"
                      render={({ field }) => (
                          <FormItem>
                          <FormControl>
                              <Textarea
                              placeholder="Any special instructions for this order..."
                              className="resize-y"
                              {...field}
                              />
                          </FormControl>
                          <FormMessage />
                          </FormItem>
                      )}
                  />
                  <div className="space-y-2">
                      {stickerOptions.map(option => (
                          <div key={option.id} className="flex items-center space-x-2">
                              <Checkbox
                                  id={option.id}
                                  checked={stickerState[option.id]}
                                  onCheckedChange={(checked) => {
                                      setStickerState(prev => ({...prev, [option.id]: !!checked}))
                                  }}
                              />
                              <Label htmlFor={option.id} className="text-xs font-normal cursor-pointer">{option.label}</Label>
                          </div>
                      ))}
                  </div>
              </CardContent>
          </Card>
          
          <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={handleCancel}>Cancel</Button>
              <Button type="button" variant="secondary" onClick={addDummyItems}>Test</Button>
              
              {isEditMode && order?.status === 'draft' && <ActivateButton />}
              
              {!isEditMode && (
                <Button type="button" variant="outline" onClick={form.handleSubmit(onSubmit('draft'))} disabled={showNewItemForm || editingItemIndex !== null || fields.length === 0}>
                  Save as Draft
                </Button>
              )}
              
              {(!isEditMode || order?.status !== 'draft') && <SaveAndSendButton />}
          </div>
        </form>
      </Form>
    </>
  );
}
