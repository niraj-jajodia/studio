

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormDescription,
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
import { PlusCircle, Trash2, Edit, CheckCircle } from "lucide-react";
import { Textarea } from "../ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarIcon, Check, ChevronsUpDown } from "lucide-react";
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
import type { Order, OrderItem } from "@/lib/types";
import { mockOrders } from "@/data/mock-data";
import React from "react";
import { designOptions } from "@/data/design-options";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const thicknessOptionsByBoardType: Record<string, number[]> = {
    Bagasse: [11, 17],
    PB: [8, 11, 17, 25],
    MDF: [1.9, 3, 4, 5.5, 7, 9.75, 11, 16, 16.5, 17, 18, 25],
    HDF: [2.5, 3, 4, 5.5, 7, 9.75, 11, 16, 16.5, 17, 18, 25],
    HDMR: [3, 5.5, 7.5, 11, 16.75],
};

const sizeOptionsByBoardAndThickness: Record<string, Record<number, string[]>> = {
  PB: {
    8: ['8x4', '8x3', '6x4', '6x3'],
    11: ['8x4', '8x3', '6x4', '6x3'],
    17: ['8x4', '6x4'],
  },
  Bagasse: {
    11: ['8x4', '8x3', '6x4', '6x3'],
  },
  MDF: {
    16: ['8x4', '7x4', '7x3', '6x4', '6x3', '5x3'],
  },
};

const defaultSize = ['8x4'];
const allFinishOptions = ['Matte', 'Glossy', 'Matt-Glossy', '3D', 'Textured - Naagin', 'Textured - Bricks'];

const orderItemSchema = z.object({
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

const orderFormSchema = z.object({
  customerName: z.string().min(2, "Name is too short"),
  contactNumber: z.string().optional().or(z.literal("")).refine(
    (val) => val === "" || val === undefined || /^(?:\d{10}|\d{12})$/.test(val), {
    message: "Invalid phone number. Use 10 digits or 12 (with country code).",
  }),
  expectedDispatchDate: z.date(),
  specialNotes: z.string().optional(),
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
});

type OrderFormValues = z.infer<typeof orderFormSchema>;

const createEmptyItem = () => ({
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
    const [editingIndex, setEditingIndex] = React.useState<number | null>(null);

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

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });
  
  const watchedItems = form.watch("items");

  React.useEffect(() => {
    if (!isEditMode && fields.length === 0) {
      append(createEmptyItem() as any);
      setEditingIndex(0);
    } else if (isEditMode) {
      setEditingIndex(null);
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
    // Only add a new item if the last one is not blank, or if there are no items
    const lastItem = watchedItems[watchedItems.length - 1];
    if (fields.length === 0 || lastItem?.boardType) {
        const newItem = createEmptyItem();
        append(newItem as any);
        setEditingIndex(fields.length);
    } else {
        // If the last item is blank, just focus it
        setEditingIndex(fields.length-1);
    }
  };
  
  const handleDoneEditing = (index: number) => {
    form.trigger(`items.${index}`).then(isValid => {
        if(isValid) {
            setEditingIndex(null);
        } else {
             toast({
                title: "Incomplete Item",
                description: "Please fill all required fields for the item.",
                variant: "destructive",
            });
        }
    });
  };

  const handleAccordionToggle = (index: number) => {
    if (editingIndex === index) { // trying to close the current item
        form.trigger(`items.${index}`).then(isValid => {
            if (isValid) {
                setEditingIndex(null);
            } else {
                toast({
                    title: "Incomplete Item",
                    description: "Please fill all required fields before closing.",
                    variant: "destructive",
                });
            }
        });
    } else { // trying to open a new item
        if (editingIndex !== null) { // if another item is open
            form.trigger(`items.${editingIndex}`).then(isValid => {
                if (isValid) {
                    setEditingIndex(index);
                } else {
                    toast({
                        title: "Incomplete Item",
                        description: "Please complete the current item before opening another.",
                        variant: "destructive",
                    });
                }
            });
        } else { // no item is open
             setEditingIndex(index);
        }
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
            value={editingIndex !== null ? `item-${editingIndex}` : undefined}
             onValueChange={(value) => {
                const newIndex = value ? parseInt(value.split('-')[1], 10) : null;
                if (newIndex === null) { // User is trying to close the item
                    if (editingIndex !== null) {
                        handleAccordionToggle(editingIndex);
                    }
                } else { // User is trying to open an item
                    handleAccordionToggle(newIndex);
                }
            }}
          >
            {fields.map((field, index) => {
                const item = watchedItems[index];
                const isEditing = editingIndex === index;

                if (!item) return null;

                const currentBoardType = item.boardType;
                const currentThickness = item.thickness;
                const currentSize = item.size;
                const currentLamination = item.lamination;
                
                const availableThicknesses = thicknessOptionsByBoardType[currentBoardType] || [];
                const availableSizes = (sizeOptionsByBoardAndThickness[currentBoardType] && sizeOptionsByBoardAndThickness[currentBoardType][currentThickness]) || defaultSize;
                const availableFinishes = currentLamination === 'OSR' 
                    ? allFinishOptions.filter(f => f !== 'Matt-Glossy') 
                    : allFinishOptions;
                
                const side2DesignOptions = currentLamination === 'OSL'
                    ? ['S. White', 'Stock White', 'F. White']
                    : designOptions;
                
                React.useEffect(() => {
                    if (availableSizes.length === 1 && form.getValues(`items.${index}.size`) !== availableSizes[0]) {
                        form.setValue(`items.${index}.size`, availableSizes[0]);
                    }
                }, [availableSizes, index, form]);

                return (
                 <AccordionItem value={`item-${index}`} key={field.id} className="border bg-card rounded-lg px-4">
                    <AccordionTrigger 
                        className="hover:no-underline" 
                        onClick={(e) => e.preventDefault()} // Let onValueChange handle it
                    >
                        <div className="flex justify-between items-center w-full">
                            <div className="text-left">
                                <p className="font-medium">
                                    {item.boardType ? `${item.boardType}, ${item.thickness || '_'}mm, ${item.size || '_'}ft` : `Item #${index + 1}`}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {item.lamination ? `${item.quantity || 0} pcs - ${item.lamination} ${item.laminateFinish || ''}` : "New Item"}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 pr-2">
                               {isEditing ? (
                                     <Button type="button" size="icon" variant="ghost" className="text-green-600 hover:text-green-700" onClick={(e) => { e.stopPropagation(); handleDoneEditing(index); }}>
                                        <CheckCircle />
                                    </Button>
                                ) : (
                                    <Button type="button" size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); handleAccordionToggle(index); }} >
                                        <Edit />
                                    </Button>
                                )}
                                <Button type="button" variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); remove(index); if (editingIndex === index) setEditingIndex(null); }}>
                                    <Trash2 />
                                </Button>
                            </div>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                         <div className="flex flex-col gap-4 pt-4">
                          {/* Line 1 */}
                          <FormField
                            control={form.control}
                            name={`items.${index}.boardType`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Board Type</FormLabel>
                                <Select onValueChange={(value) => {
                                    field.onChange(value);
                                    form.setValue(`items.${index}.thickness`, undefined as any);
                                    form.setValue(`items.${index}.size`, '');
                                }} value={field.value}>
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

                          {/* Line 2 */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name={`items.${index}.thickness`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Thickness (mm)</FormLabel>
                                  <Select onValueChange={(value) => {
                                      field.onChange(value);
                                      form.setValue(`items.${index}.size`, '');
                                  }} value={String(field.value ?? '')} disabled={!currentBoardType}>
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select thickness" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {availableThicknesses.map(t => (
                                          <SelectItem key={t} value={String(t)}>{t}mm</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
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
                                  <Select onValueChange={field.onChange} value={field.value} disabled={!currentBoardType || !currentThickness}>
                                      <FormControl>
                                          <SelectTrigger>
                                          <SelectValue placeholder="Select size" />
                                          </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                          {availableSizes.map(s => (
                                              <SelectItem key={s} value={s}>{s}</SelectItem>
                                          ))}
                                      </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

                          {/* Line 3 */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name={`items.${index}.lamination`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Lamination</FormLabel>
                                  <Select onValueChange={(value) => {
                                      field.onChange(value);
                                      if (value === 'OSR' && form.getValues(`items.${index}.laminateFinish`) === 'Matt-Glossy') {
                                          form.setValue(`items.${index}.laminateFinish`, '');
                                      }
                                      if (value !== 'OSL') {
                                          form.setValue(`items.${index}.side2Design`, form.getValues(`items.${index}.side2Design`));
                                      }
                                  }} value={field.value} disabled={!currentSize}>
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select lamination" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="BSL">BSL</SelectItem>
                                      <SelectItem value="OSL">OSL</SelectItem>
                                      <SelectItem value="OSR">OSR</SelectItem>
                                      <SelectItem value="Plain">Plain</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            {currentLamination !== 'Plain' && (
                              <FormField
                                  control={form.control}
                                  name={`items.${index}.laminateFinish`}
                                  render={({ field }) => (
                                  <FormItem>
                                      <FormLabel>Finish</FormLabel>
                                      <Select onValueChange={field.onChange} value={field.value} disabled={!currentLamination}>
                                      <FormControl>
                                          <SelectTrigger>
                                          <SelectValue placeholder="Select finish" />
                                          </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                          {availableFinishes.map(finish => (
                                              <SelectItem key={finish} value={finish}>{finish}</SelectItem>
                                          ))}
                                      </SelectContent>
                                      </Select>
                                      <FormMessage />
                                  </FormItem>
                                  )}
                              />
                            )}
                          </div>

                          {/* Line 4 */}
                          {currentLamination !== 'Plain' && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                control={form.control}
                                name={`items.${index}.side1Design`}
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Design 1</FormLabel>
                                    <Popover>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            disabled={!currentLamination}
                                            className={cn(
                                            "w-full justify-between",
                                            !field.value && "text-muted-foreground"
                                            )}
                                        >
                                            {field.value
                                            ? designOptions.find(
                                                (design) => design === field.value
                                                )
                                            : "Select design"}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[300px] p-0">
                                        <Command>
                                        <CommandInput placeholder="Search design..." />
                                        <CommandList>
                                            <CommandEmpty>No design found.</CommandEmpty>
                                            <CommandGroup>
                                            {designOptions.map((design) => (
                                                <CommandItem
                                                value={design}
                                                key={design}
                                                onSelect={() => {
                                                    form.setValue(`items.${index}.side1Design`, design)
                                                }}
                                                >
                                                <Check
                                                    className={cn(
                                                    "mr-2 h-4 w-4",
                                                    design === field.value
                                                        ? "opacity-100"
                                                        : "opacity-0"
                                                    )}
                                                />
                                                {design}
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
                            {currentLamination !== 'OSR' && (
                                <FormField
                                    control={form.control}
                                    name={`items.${index}.side2Design`}
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Design 2</FormLabel>
                                        <Popover>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                disabled={!currentLamination}
                                                className={cn(
                                                "w-full justify-between",
                                                !field.value && "text-muted-foreground"
                                                )}
                                            >
                                                {field.value
                                                ? side2DesignOptions.find(
                                                    (design) => design === field.value
                                                    )
                                                : "Select design"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[300px] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search design..." />
                                            <CommandList>
                                                <CommandEmpty>No design found.</CommandEmpty>
                                                <CommandGroup>
                                                {side2DesignOptions.map((design) => (
                                                    <CommandItem
                                                    value={design}
                                                    key={design}
                                                    onSelect={() => {
                                                        form.setValue(`items.${index}.side2Design`, design)
                                                    }}
                                                    >
                                                    <Check
                                                        className={cn(
                                                        "mr-2 h-4 w-4",
                                                        design === field.value
                                                            ? "opacity-100"
                                                            : "opacity-0"
                                                        )}
                                                    />
                                                    {design}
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
                            )}
                            </div>
                          )}

                          {/* Line 5 */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {currentLamination !== 'Plain' && (
                              <FormField
                                control={form.control}
                                name={`items.${index}.pvc`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>PVC</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={!currentLamination}>
                                      <FormControl>
                                        <SelectTrigger>
                                          <SelectValue placeholder="Select PVC option" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="Both Side PVC">Both Side PVC</SelectItem>
                                        <SelectItem value="One Side PVC">One Side PVC</SelectItem>
                                        <SelectItem value="No PVC">No PVC</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}
                            <FormField
                              control={form.control}
                              name={`items.${index}.quantity`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Quantity</FormLabel>
                                  <FormControl>
                                    <Input type="number" placeholder="0" {...field} disabled={!currentSize} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                        </div>
                    </AccordionContent>
                 </AccordionItem>
                )
            })}
          </Accordion>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={handleAddItem}
            disabled={editingIndex !== null}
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
            <Button type="submit" disabled={editingIndex !== null}>{isEditMode ? "Update Order" : "Create Order"}</Button>
        </div>
      </form>
    </Form>
  );
}
