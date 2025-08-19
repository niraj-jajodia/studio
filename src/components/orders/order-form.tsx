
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
import { Separator } from "@/components/ui/separator";
import { PlusCircle, Trash2, Edit } from "lucide-react";
import { Textarea } from "../ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import type { Order, OrderItem } from "@/lib/types";
import { getOrders, saveOrders } from "@/data/mock-data";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { OrderItemForm } from "./order-item-form";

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
});

export const orderFormSchema = z.object({
  customerName: z.string().min(2, "Name is too short"),
  contactNumber: z.string().optional().or(z.literal("")).refine(
    (val) => val === "" || val === undefined || /^(?:\d{10}|\d{12})$/.test(val), {
    message: "Invalid phone number. Use 10 digits or 12 (with country code).",
  }),
  expectedDispatchDate: z.date({
      required_error: "A dispatch date is required.",
  }),
  specialNotes: z.string().optional(),
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
});

export type OrderFormValues = z.infer<typeof orderFormSchema>;

export const createEmptyItem = () => ({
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
});

type GroupedItems = {
  [key: string]: {
    totalQuantity: number;
    items: (z.infer<typeof orderItemSchema> & { originalIndex: number })[];
  };
};

interface OrderFormProps {
    order?: Order;
}

export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [editingItemIndex, setEditingItemIndex] = React.useState<number | null>(null);
    const [showNewItemForm, setShowNewItemForm] = React.useState(false);

    const isEditMode = !!order;

  const form = useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: isEditMode ? {
        ...order,
    } : {
      customerName: "",
      contactNumber: "",
      specialNotes: "",
      expectedDispatchDate: undefined,
      items: [],
    },
    mode: 'onBlur'
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });
  
   const watchedItems = form.watch("items");

  React.useEffect(() => {
    if (fields.length === 0 && !isEditMode) {
      setShowNewItemForm(true);
    } else {
      setShowNewItemForm(false);
    }
  }, [fields.length, isEditMode]);

  function onSubmit(data: OrderFormValues) {
    const allOrders = getOrders();
    const originalOrder = isEditMode ? allOrders.find(o => o.id === order.id) : undefined;

    if (isEditMode && originalOrder) {
        const orderIndex = allOrders.findIndex(o => o.id === order.id);
        if (orderIndex !== -1) {
            const updatedOrder: Order = {
                ...originalOrder,
                ...data,
                updatedAt: new Date(),
                items: data.items.map((item, index) => ({
                    ...item, 
                    id: item.id || `new-${Date.now()}-${index}` // Assign a temp ID if new
                }))
            };
            allOrders[orderIndex] = updatedOrder;
            saveOrders(allOrders);
            const message = generateWhatsAppMessage(updatedOrder, "Updated", originalOrder);
            sendWhatsAppMessage(null, message);
        }
        toast({
            title: "Order Updated!",
            description: `Order ${order.id} has been successfully updated.`,
        });
    } else {
        const newOrder: Order = {
            id: `ORD${String(allOrders.length + 1).padStart(3, '0')}`,
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
            contactNumber: data.contactNumber || '',
            items: data.items.map((item, index) => ({...item, id: `item-${Date.now()}-${index}`}))
        };
        const updatedOrders = [newOrder, ...allOrders];
        saveOrders(updatedOrders);
        
        const message = generateWhatsAppMessage(newOrder, "Created");
        sendWhatsAppMessage(null, message);

        toast({
            title: "Order Created!",
            description: `Order for ${data.customerName} has been successfully created.`,
        });
    }
    router.push("/orders");
    router.refresh(); 
  }
  
  const handleAddNewItem = (itemData: z.infer<typeof orderItemSchema>) => {
    append(itemData);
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
    const dummyItems: Omit<OrderItem, 'id'>[] = [
      {
        boardType: 'PB',
        thickness: 17,
        size: '8x4',
        quantity: 10,
        lamination: 'BSL',
        laminateFinish: 'Glossy',
        pvc: 'One Side PVC',
        side1Design: 'Classic Walnut',
        side2Design: 'Woodgrain Oak',
      },
      {
        boardType: 'MDF',
        thickness: 18,
        size: '8x4',
        quantity: 20,
        lamination: 'OSL',
        laminateFinish: 'Matte',
        pvc: 'No PVC',
        side1Design: 'Frosty White',
        side2Design: 'S. White',
      },
      {
        boardType: 'PB',
        thickness: 17,
        size: '8x4',
        quantity: 15,
        lamination: 'BSL',
        laminateFinish: 'Glossy',
        pvc: 'One Side PVC',
        side1Design: 'Classic Walnut',
        side2Design: 'F. Wenge Dark',
      },
    ];
    dummyItems.forEach(item => append(item));
    setShowNewItemForm(false);
  };

  const groupedItems = watchedItems.reduce<GroupedItems>((acc, item, index) => {
    const key = `${item.boardType} - ${item.thickness}mm - ${item.size}ft`;
    if (!acc[key]) {
      acc[key] = { totalQuantity: 0, items: [] };
    }
    acc[key].totalQuantity += item.quantity || 0;
    acc[key].items.push({ ...item, originalIndex: index });
    return acc;
  }, {});

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Customer Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
             <div className="grid md:grid-cols-2 gap-6">
                <FormField
                    control={form.control}
                    name="customerName"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Customer Name</FormLabel>
                        <FormControl>
                        <Input placeholder="e.g. John Doe" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="contactNumber"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Contact Number (Optional)</FormLabel>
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
                        <FormLabel>Expected Dispatch Date</FormLabel>
                        <Popover>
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
                            onSelect={field.onChange}
                            disabled={(date) => date < new Date(new Date().setHours(0,0,0,0))}
                            initialFocus
                            />
                        </PopoverContent>
                        </Popover>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                </div>
          </CardContent>
        </Card>
        
        {(showNewItemForm || editingItemIndex !== null) && (
            <OrderItemForm 
                key={editingItemIndex ?? 'new'}
                onSave={editingItemIndex !== null ? handleUpdateItem : handleAddNewItem}
                onCancel={() => {
                    setShowNewItemForm(false);
                    setEditingItemIndex(null);
                }}
                initialData={editingItemIndex !== null ? fields[editingItemIndex] : undefined}
            />
        )}


        {fields.length > 0 && (
           <Card>
              <CardHeader>
                <CardTitle>Order Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                 {Object.entries(groupedItems).map(([groupKey, group]) => (
                    <div key={groupKey} className="rounded-lg border p-4 space-y-2">
                      <h4 className="font-semibold">{groupKey} (Qty: {group.totalQuantity})</h4>
                      <Separator />
                       {group.items.map((item) => (
                         <div key={item.originalIndex} className="flex justify-between items-center text-sm p-2 rounded-md hover:bg-muted/50">
                            <div>
                                <span className="font-medium">{item.side1Design || 'Plain'}</span>
                                {item.lamination !== 'Plain' && ` / ${item.side2Design || '-'}`}
                                <p className="text-muted-foreground">
                                    {item.lamination}
                                    {item.laminateFinish && `, ${item.laminateFinish}`} |{' '}
                                    {item.quantity} pc(s) | {item.pvc || 'No PVC'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button type="button" variant="ghost" size="icon" onClick={() => handleEditItem(item.originalIndex)}>
                                    <Edit className="h-4 w-4" />
                                </Button>
                                <Button type="button" variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleDeleteItem(item.originalIndex)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                       ))}
                    </div>
                ))}
              </CardContent>
           </Card>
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
            <CardContent>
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
            </CardContent>
        </Card>
        
        <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={addDummyItems}>Test</Button>
            <Button type="submit" disabled={showNewItemForm || editingItemIndex !== null || fields.length === 0}>{isEditMode ? "Update & Send" : "Save & Send"}</Button>
        </div>
      </form>
    </Form>
  );
}
