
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
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { PlusCircle, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import type { Order } from "@/lib/types";
import { mockOrders } from "@/data/mock-data";

const orderItemSchema = z.object({
  id: z.string().optional(),
  boardType: z.string().min(1, "Required"),
  thickness: z.coerce.number().min(1, "Must be > 0"),
  size: z.string().min(1, "Required"),
  quantity: z.coerce.number().min(1, "Must be > 0"),
  lamination: z.string().min(1, "Required"),
  side1Design: z.string().optional(),
  side2Design: z.string().optional(),
});

const orderFormSchema = z.object({
  customerName: z.string().min(2, "Name is too short"),
  contactNumber: z.string().regex(/^(?:\d{10}|\d{12})$/, "Invalid phone number. Use 10 digits or 12 (with country code)."),
  expectedDispatchDate: z.date(),
  specialNotes: z.string().optional(),
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
});

type OrderFormValues = z.infer<typeof orderFormSchema>;

interface OrderFormProps {
    order?: Order;
}

export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();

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
      items: [{ boardType: "PB", thickness: 17, size: "8x4", quantity: 50, lamination: "BSL" }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  function onSubmit(data: OrderFormValues) {
    if (isEditMode) {
        const orderIndex = mockOrders.findIndex(o => o.id === order.id);
        if (orderIndex !== -1) {
            const updatedOrder = {
                ...mockOrders[orderIndex],
                ...data,
                updatedAt: new Date(),
            };
            mockOrders[orderIndex] = updatedOrder;

            const message = generateWhatsAppMessage(updatedOrder, "Updated");
            sendWhatsAppMessage(updatedOrder.contactNumber, message);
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
            items: data.items.map((item, index) => ({...item, id: String(index + 1)}))
        };
        mockOrders.unshift(newOrder); 
        
        const message = generateWhatsAppMessage(newOrder, "Created");
        sendWhatsAppMessage(newOrder.contactNumber, message);

        toast({
            title: "Order Created!",
            description: `Order for ${data.customerName} has been successfully created.`,
        });
    }
    router.push("/orders");
    router.refresh(); 
  }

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
                <FormLabel>Contact Number</FormLabel>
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
                      disabled={!isEditMode ? (date) => date < new Date() : undefined}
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
            {fields.map((field, index) => (
              <Card key={field.id} className="relative">
                <CardHeader>
                  <CardTitle>Item #{index + 1}</CardTitle>
                   <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-4 right-4 text-destructive hover:text-destructive"
                    onClick={() => remove(index)}
                  >
                    <Trash2 />
                  </Button>
                </CardHeader>
                <CardContent className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name={`items.${index}.boardType`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Board Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select board" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Bagasse">Bagasse</SelectItem>
                            <SelectItem value="PB">Particle Board</SelectItem>
                            <SelectItem value="MDF">MDF</SelectItem>
                            <SelectItem value="HDF">HDF</SelectItem>
                            <SelectItem value="HDMR">HDMR</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`items.${index}.thickness`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Thickness (mm)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                   <FormField
                    control={form.control}
                    name={`items.${index}.size`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Size (ft)</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. 8x4" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`items.${index}.lamination`}
                     render={({ field }) => (
                      <FormItem>
                        <FormLabel>Lamination</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select lamination" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="BSL">BSL</SelectItem>
                            <SelectItem value="OSL">OSL</SelectItem>
                             <SelectItem value="Plain">Plain</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                   <FormField
                    control={form.control}
                    name={`items.${index}.quantity`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantity</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => append({ boardType: "PB", thickness: 17, size: "8x4", quantity: 50, lamination: "BSL" })}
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
            <Button type="submit">{isEditMode ? "Update Order" : "Create Order"}</Button>
        </div>
      </form>
    </Form>
  );
}
