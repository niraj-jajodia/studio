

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
import { PlusCircle } from "lucide-react";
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
import type { Order } from "@/lib/types";
import { mockOrders } from "@/data/mock-data";
import React from "react";
import {
  Accordion,
} from "@/components/ui/accordion";
import { OrderItemCard } from "./order-item-card";

export const orderItemSchema = z.object({
  id: z.string().optional(),
  boardType: z.string().min(1, "Required"),
  thickness: z.coerce.number().min(0.1, "Must be > 0"), 
  size: z.string().min(1, "Required"),
  quantity: z.coerce.number().min(1, "Must be > 0"),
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
  expectedDispatchDate: z.date(),
  specialNotes: z.string().optional(),
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
});

export type OrderFormValues = z.infer<typeof orderFormSchema>;

export const createEmptyItem = () => ({
    id: `new-${Date.now()}`,
    boardType: "",
    thickness: undefined,
    size: "",
    quantity: undefined,
    lamination: "",
    laminateFinish: "",
    pvc: "",
    side1Design: "",
    side2Design: "",
});

interface OrderFormProps {
    order?: Order;
}

export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [openAccordionValue, setOpenAccordionValue] = React.useState<string | undefined>(undefined);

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
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });
  
  const watchedItems = form.watch("items");

  React.useEffect(() => {
    if (!isEditMode && fields.length === 0) {
      append(createEmptyItem() as any);
      setOpenAccordionValue('item-0');
    }
  }, [isEditMode, fields.length, append]);


  function onSubmit(data: OrderFormValues) {
    const originalOrder = isEditMode ? mockOrders.find(o => o.id === order.id) : undefined;

    if (isEditMode && originalOrder) {
        const orderIndex = mockOrders.findIndex(o => o.id === order.id);
        if (orderIndex !== -1) {
            const updatedOrder: Order = {
                ...originalOrder,
                ...data,
                updatedAt: new Date(),
                items: data.items.map((item, index) => ({
                    ...item, 
                    id: item.id || `new-${index}` // Assign a temp ID if new
                }))
            };
            mockOrders[orderIndex] = updatedOrder;
            const message = generateWhatsAppMessage(updatedOrder, "Updated", originalOrder);
            sendWhatsAppMessage(null, message);
        }
        toast({
            title: "Order Updated!",
            description: `Order ${order.id} has been successfully updated.`,
        });
    } else {
        const newOrder: Order = {
            id: `ORD${String(mockOrders.length + 1).padStart(3, '0')}`,
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
            contactNumber: data.contactNumber || '',
            items: data.items.map((item, index) => ({...item, id: String(index + 1)}))
        };
        mockOrders.unshift(newOrder); 
        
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
  
  const handleAddItem = () => {
    const lastItem = watchedItems[watchedItems.length - 1];
    if (fields.length === 0 || lastItem?.boardType) {
        const newItem = createEmptyItem();
        append(newItem as any);
        setOpenAccordionValue(`item-${fields.length}`);
    } else {
        toast({
            title: "Incomplete Item",
            description: "Please fill out the current item before adding a new one.",
            variant: "destructive"
        });
    }
  };
  
  const handleDoneEditing = (index: number) => {
    form.trigger(`items.${index}`).then(isValid => {
        if(isValid) {
            setOpenAccordionValue(undefined);
        } else {
             toast({
                title: "Incomplete Item",
                description: "Please fill all required fields for the item.",
                variant: "destructive",
            });
        }
    });
  };

  const handleAccordionValueChange = (value: string | undefined) => {
    const currentlyOpenIndex = openAccordionValue ? parseInt(openAccordionValue.split('-')[1], 10) : -1;

    if (currentlyOpenIndex !== -1 && value !== openAccordionValue) {
        // an item is open, and user is trying to open another or close the current one
        form.trigger(`items.${currentlyOpenIndex}`).then(isValid => {
            if (isValid) {
                setOpenAccordionValue(value);
            } else {
                toast({
                    title: "Incomplete Item",
                    description: "Please complete the current item before switching.",
                    variant: "destructive",
                });
                // Keep the current accordion open by not changing the state
            }
        });
    } else {
        // No item is open, or user is re-clicking the trigger to close it.
        setOpenAccordionValue(value);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <div className="grid md:grid-cols-2 gap-8">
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

        <Separator />

        <div>
          <h3 className="text-lg font-medium mb-4">Order Items</h3>
          <div className="space-y-4">
          <Accordion 
            type="single" 
            collapsible 
            className="w-full" 
            value={openAccordionValue}
            onValueChange={handleAccordionValueChange}
          >
            {fields.map((field, index) => (
                <OrderItemCard
                    key={field.id}
                    form={form}
                    index={index}
                    openAccordionValue={openAccordionValue}
                    handleAccordionValueChange={handleAccordionValueChange}
                    handleDoneEditing={handleDoneEditing}
                    remove={remove}
                />
            ))}
          </Accordion>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={handleAddItem}
            disabled={openAccordionValue !== undefined}
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Add Item
          </Button>
        </div>

        <Separator />

        <FormField
          control={form.control}
          name="specialNotes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Special Notes</FormLabel>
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
        
        <div className="flex justify-end">
            <Button type="submit" disabled={openAccordionValue !== undefined}>{isEditMode ? "Update Order" : "Create Order"}</Button>
        </div>
      </form>
    </Form>
  );
}
