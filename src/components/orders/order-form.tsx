

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, FieldErrors } from "react-hook-form";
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
import { PlusCircle, ChevronsUpDown, Check, Weight, Share2, Loader2 } from "lucide-react";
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
import type { Order, Customer, OrderStatus, ProductConfig, RawBoardStockItem, OrderItem, ReadyBoardStockItem } from "@/lib/types";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { OrderItemForm } from "./order-item-form";
import { addOrderFirebase, updateOrderFirebase, addCustomerFirebase, updateCustomerFirebase } from "@/data/firebase-data";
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
import { getRawBoardStock, updateRawBoardStock, updateReadyBoardStock, revertRawBoardStock } from "@/data/inventory-data";
import { ReadyStockSuggestionModal, SuggestedMatch } from "./ready-stock-suggestion-modal";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { useOrderFormData } from "@/hooks/use-order-form-data";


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
  remainingqty: z.number().optional(),
  isFulfilledFromStock: z.boolean().optional(),
  fulfilledFromStockId: z.string().optional(),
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

const createEmptyItem = (): OrderItem => ({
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
    weight: 0,
    remainingqty: 0,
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

type FailingItemInfo = {
    itemId: string;
    boardType: string;
    thickness: number;
    size: string;
    orderQuantity: number;
    netQuantity: number;
}

export type StockAllocation = {
  orderItemId: string;
  stockItemId: string;
  quantity: number;
};


export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { customers, productConfig, readyStock: initialReadyStock, loading: dataLoading } = useOrderFormData();
    
    const [editingItemIndex, setEditingItemIndex] = React.useState<number | null>(null);
    const [showNewItemForm, setShowNewItemForm] = React.useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
    const [isCustomerPopoverOpen, setIsCustomerPopoverOpen] = React.useState(false);
    const [isConfirmingUpdate, setIsConfirmingUpdate] = React.useState(false);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<OrderFormValues | null>(null);
    const [statusToSubmit, setStatusToSubmit] = React.useState<OrderStatus>('active');
    const [isStockAlertOpen, setIsStockAlertOpen] = React.useState(false);
    const [failingItems, setFailingItems] = React.useState<FailingItemInfo[]>([]);
    const [readyStock, setReadyStock] = React.useState<ReadyBoardStockItem[]>([]);
    const [suggestedMatches, setSuggestedMatches] = React.useState<SuggestedMatch[]>([]);
    const [isSuggestionModalOpen, setIsSuggestionModalOpen] = React.useState(false);
    const [itemToDuplicate, setItemToDuplicate] = React.useState<OrderItem | null>(null);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [stockAllocations, setStockAllocations] = React.useState<StockAllocation[]>([]);

    React.useEffect(() => {
        setReadyStock(initialReadyStock);
    }, [initialReadyStock]);

    // Refs for autofocus
    const contactNumberRef = React.useRef<HTMLInputElement>(null);
    const dispatchDateRef = React.useRef<HTMLButtonElement>(null);
    const specialNotesRef = React.useRef<HTMLTextAreaElement>(null);


    const isEditMode = !!order?.id;
    
    const getDefaultValues = (orderForForm?: Order | null): OrderFormValues => {
        if (!orderForForm) {
            return {
                customerName: "",
                contactNumber: "",
                specialNotes: "",
                expectedDispatchDate: undefined as any,
                items: [],
                totalWeight: 0,
            };
        }
        return {
            ...orderForForm,
            expectedDispatchDate: orderForForm.expectedDispatchDate ? new Date(orderForForm.expectedDispatchDate) : new Date(),
            items: orderForForm.items.map(item => ({
                ...item,
                id: item.id || `item-${Math.random()}`,
                laminateFinish: item.laminateFinish || "",
                pvc: item.pvc || "",
                side1Design: item.side1Design || "",
                side2Design: item.side2Design || "",
                orderItemStatus: item.orderItemStatus || "",
                weight: item.weight || 0,
                remainingqty: item.remainingqty ?? item.quantity,
                isFulfilledFromStock: item.orderItemStatus === 'Fulfilled from Ready Stock',
                fulfilledFromStockId: item.fulfilledFromStockId || '',
            })) || [],
            contactNumber: orderForForm.contactNumber || "",
            totalWeight: orderForForm.totalWeight || 0,
        };
    };

    const form = useForm<OrderFormValues>({
        resolver: zodResolver(orderFormSchema),
        defaultValues: getDefaultValues(order),
    });
    
    const { formState: { isDirty, errors }, watch, getValues, setValue, reset, trigger } = form;
    const { showDialog, UnsavedChangesConfirmationDialog } = useUnsavedChanges(isDirty);
    
    React.useEffect(() => {
        if (order) {
            reset(getDefaultValues(order));
        }
    }, [order, reset]);

    const watchedItems = watch('items');

    const totalOrderWeight = React.useMemo(() => {
        return watchedItems.reduce((acc, item) => acc + (item.weight || 0), 0);
    }, [watchedItems]);
    
    useBeforeUnload(isDirty);

    const handleCancel = async () => {
        if (isDirty) {
            showDialog(isEditMode ? `/orders` : '/orders/dashboard');
        } else {
            router.push(isEditMode ? `/orders` : '/orders/dashboard');
        }
    }

    const { fields, append, remove, update } = useFieldArray({
        control: form.control,
        name: "items",
    });

    React.useEffect(() => {
        if (!isEditMode && (!order || order.items.length === 0)) {
            setShowNewItemForm(true);
        }
    }, [isEditMode, order]);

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

  const onFormError = (errors: FieldErrors<OrderFormValues>) => {
    // Find the first field with an error
    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
        let firstErrorKey: string | null = null;
        if (errorKeys.includes('customerName') || errorKeys.includes('expectedDispatchDate')) {
            firstErrorKey = errorKeys.find(k => k === 'customerName' || k === 'expectedDispatchDate')!;
        } else if (errors.items?.message) {
            // Handle array-level error (e.g. "must contain at least 1 item")
            const element = document.getElementById("order-items-section");
            if(element) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
             // Find first error inside items array
            const itemsErrors = errors.items as FieldErrors<OrderItem>[];
            const firstItemErrorIndex = itemsErrors?.findIndex(item => item && Object.keys(item).length > 0);
            
            if (firstItemErrorIndex !== -1 && firstItemErrorIndex !== undefined) {
                const itemCard = document.getElementById(`item-card-${firstItemErrorIndex}`);
                if (itemCard) {
                    itemCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    toast({
                        title: "Item Incomplete",
                        description: "Please fix the errors in the highlighted item.",
                        variant: "destructive"
                    });
                    return;
                }
            }
        }

        if (firstErrorKey) {
            const element = document.getElementsByName(firstErrorKey)[0];
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
        
         toast({
            title: "Invalid Order",
            description: "Please fill out all required fields.",
            variant: "destructive"
        });
    }
  };


  const proceedWithSubmit = async (data: OrderFormValues, status: OrderStatus, itemsToPutOnHold: string[] = []) => {
    setIsSubmitting(true);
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

        const itemsWithId = data.items.map((item, index) => {
             const itemId = item.id && !item.id.startsWith('new-') ? item.id : `item-${Date.now()}-${index}`;
             const isOnHold = itemsToPutOnHold.includes(item.id!);
             return {
                ...item,
                id: itemId,
                orderItemStatus: isOnHold ? "On Hold" : (item.orderItemStatus || ""),
            }
        });
        
        const finalTotalWeight = itemsWithId.reduce((acc, item) => acc + (item.weight || 0), 0);
        
        const orderData = { 
            ...data,
            customerId,
            items: itemsWithId,
            totalWeight: finalTotalWeight,
        };

        let savedOrder: Order;

        // Atomically update stock based on allocations
        if (stockAllocations.length > 0) {
            const stockUpdates: Record<string, number> = {};
            stockAllocations.forEach(alloc => {
                stockUpdates[alloc.stockItemId] = (stockUpdates[alloc.stockItemId] || 0) + alloc.quantity;
            });
            await updateReadyBoardStock(stockUpdates);
        }

        // Now save the order
        if (isEditMode && order) {
            const updatedData: Partial<Order> = {
                ...orderData,
                status,
            };
            // Revert stock for any items that were fulfilled but are now not
            for (const oldItem of order.items) {
                const newItem = itemsWithId.find(i => i.id === oldItem.id);
                if (oldItem.isFulfilledFromStock && (!newItem || !newItem.isFulfilledFromStock)) {
                    await revertRawBoardStock(oldItem); // Revert raw stock logic needs to be robust
                }
            }

            await updateOrderFirebase(order.id, updatedData, order);
            savedOrder = { ...order, ...updatedData } as Order;

            toast({
                title: "Order Updated!",
                description: `Order ${order.id.substring(0,6)}... has been successfully updated.`,
                action: status !== 'draft' ? (
                    <Button variant="outline" size="sm" onClick={() => {
                       const message = generateWhatsAppMessage(savedOrder, "Updated", order);
                       sendWhatsAppMessage(null, message)
                    }}>
                        <Share2 className="mr-2 h-4 w-4" />
                        Share
                    </Button>
                ) : undefined,
            });

        } else {
            const newOrderData = {
                ...orderData,
                status,
                createdAt: new Date(),
                updatedAt: new Date(),
                contactNumber: orderData.contactNumber || '',
            } as Omit<Order, 'id'>;
            savedOrder = await addOrderFirebase(newOrderData);
            
            toast({
                title: "Order Saved!",
                description: `New order for ${savedOrder.customerName} has been created.`,
                action: status !== 'draft' ? (
                    <Button variant="outline" size="sm" onClick={() => {
                       const message = generateWhatsAppMessage(savedOrder, "Created");
                       sendWhatsAppMessage(null, message);
                    }}>
                        <Share2 className="mr-2 h-4 w-4" />
                        Share
                    </Button>
                ) : undefined,
            });
        }
        
        form.reset({}, { keepValues: false });
        router.push('/orders');
    } catch (error) {
        console.error("Failed to save order", error);
        toast({
            title: "Error Saving Order",
            description: "There was a problem saving the order.",
            variant: "destructive"
        });
    } finally {
        setIsSubmitting(false);
    }
  };

  const continueSubmissionAfterSuggestions = async (data: OrderFormValues, status: OrderStatus) => {
    setIsSubmitting(true); // Set submitting state here
    // Stock validation for raw boards
    const rawBoardStock = await getRawBoardStock();
    const itemsFailingStockCheck: FailingItemInfo[] = [];
    
    for (const item of data.items) {
        if(item.isFulfilledFromStock) continue; // Skip stock check for fulfilled items

        const thicknessString = String(item.thickness).replace(/\./g, '_');
        const key = `${item.boardType}-${thicknessString}-${item.size}`;
        const stockItem = rawBoardStock[key];

        const totalProcured = stockItem?.totalProcured || 0;
        const totalOrder = stockItem?.totalOrder || 0;
        const totalReady = stockItem?.totalReady || 0;
        const totalBGrade = stockItem?.totalBGrade || 0;
        const totalDispatched = stockItem?.totalDispatched || 0;
        const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade - totalDispatched;
        
        if (item.quantity > netQuantity) {
            itemsFailingStockCheck.push({
                itemId: item.id!,
                boardType: item.boardType,
                thickness: item.thickness,
                size: item.size,
                orderQuantity: item.quantity,
                netQuantity: netQuantity,
            });
        }
    }

    setFailingItems(itemsFailingStockCheck);
    setFormDataToSubmit(data);
    setStatusToSubmit(status);

    if (itemsFailingStockCheck.length > 0) {
        setIsSubmitting(false); // Stop spinner if alert is shown
        setIsStockAlertOpen(true);
        return;
    }
    
    // Customer contact update confirmation
    const existingCustomer = customers.find(c => c.id === data.customerId);
    if (existingCustomer && data.contactNumber !== existingCustomer.contactNumber) {
        setIsSubmitting(false); // Stop spinner if alert is shown
        setIsConfirmingUpdate(true);
    } else {
        await proceedWithSubmit(data, status);
    }
  };

  const handleSubmitFromModal = async () => {
    const data = getValues();
    // Manually trigger validation as we are outside the form's own submit handler
    const isValid = await form.trigger();
    if (isValid) {
      setIsSuggestionModalOpen(false); // Close modal before continuing
      await continueSubmissionAfterSuggestions(data, statusToSubmit);
    } else {
        toast({
            title: "Invalid Order",
            description: "Please ensure all required fields on the order are filled out before submitting.",
            variant: "destructive",
        })
    }
  };


  const onSubmit = (status: OrderStatus) => async (data: OrderFormValues) => {
    setIsSubmitting(true);
    // Don't show suggestion modal for drafts
    if (status === 'draft') {
        await proceedWithSubmit(data, status);
        return;
    }

    const allMatches: SuggestedMatch[] = [];
    const currentOrderData = { ...data, id: order?.id || 'new-order' };

    currentOrderData.items.forEach((item, index) => {
        if (item.isFulfilledFromStock || (item.remainingqty !== undefined && item.remainingqty <= 0)) return;

        const isExactMatch = (stockItem: ReadyBoardStockItem, orderItem: OrderItem) =>
            stockItem.boardType === orderItem.boardType &&
            stockItem.thickness === orderItem.thickness &&
            stockItem.size === orderItem.size &&
            stockItem.lamination === orderItem.lamination &&
            stockItem.laminateFinish === orderItem.laminateFinish &&
            stockItem.pvc === orderItem.pvc &&
            stockItem.side1Design === orderItem.side1Design &&
            stockItem.side2Design === orderItem.side2Design;
        
        const genericStock = readyStock.filter(si => si.orderId && si.orderId.toLowerCase() === 'stock' && si.readyQuantity > 0);
        
        const exactMatches = genericStock.filter(stockItem => isExactMatch(stockItem, item));

        if (exactMatches.length > 0) {
            allMatches.push({
                order: currentOrderData as Order,
                orderItem: item,
                readyStockItems: exactMatches,
                orderItemIndex: index,
                type: 'exact'
            });
        }
        
        const similarMatches = genericStock.filter(stockItem =>
            stockItem.boardType === item.boardType &&
            stockItem.thickness === item.thickness &&
            stockItem.size === item.size &&
            !isExactMatch(stockItem, item)
        );
        if (similarMatches.length > 0) {
            allMatches.push({
                order: currentOrderData as Order,
                orderItem: item,
                readyStockItems: similarMatches,
                orderItemIndex: index,
                type: 'similar'
            });
        }
    });
    
    setIsSubmitting(false); // Stop main form spinner before opening modal
    setSuggestedMatches(allMatches);
    setIsSuggestionModalOpen(true);
    setFormDataToSubmit(data); // Save form data to continue later
    setStatusToSubmit(status);
  };
  
  const handleSuggestionModalClose = () => {
    setIsSuggestionModalOpen(false);
  };

  const handleUpdateFromSuggestion = async (orderItemIndex: number, fulfilledQuantity: number, stockItem: ReadyBoardStockItem, isSplit: boolean) => {
    const originalItem = getValues(`items.${orderItemIndex}`);

    setStockAllocations(prev => [...prev, {
      orderItemId: originalItem.id!,
      stockItemId: stockItem.id,
      quantity: fulfilledQuantity,
    }]);
    
    const newStockItems = readyStock.map(rs => 
      rs.id === stockItem.id ? { ...rs, readyQuantity: rs.readyQuantity - fulfilledQuantity } : rs
    );
    setReadyStock(newStockItems);

    const updatedSpecs = {
        lamination: stockItem.lamination,
        laminateFinish: stockItem.laminateFinish,
        side1Design: stockItem.side1Design,
        side2Design: stockItem.side2Design,
        // Conditional PVC logic
        pvc: (originalItem.pvc && originalItem.pvc !== 'No PVC' && stockItem.pvc === 'No PVC') 
            ? originalItem.pvc 
            : stockItem.pvc,
    };

    if (isSplit) {
        const remainingQuantity = (originalItem.remainingqty ?? originalItem.quantity) - fulfilledQuantity;
        const newItemFromStock: OrderItem = {
            ...originalItem,
            ...updatedSpecs,
            id: `fulfilled-${originalItem.id || Date.now()}`,
            quantity: fulfilledQuantity,
            remainingqty: 0,
            orderItemStatus: "Fulfilled from Ready Stock",
            isFulfilledFromStock: true,
            fulfilledFromStockId: stockItem.id,
        };
        append(newItemFromStock, { shouldFocus: false });

        const updatedOriginalItem: OrderItem = {
            ...originalItem,
            quantity: remainingQuantity,
            remainingqty: remainingQuantity,
            orderItemStatus: productConfig?.orderItemStatusOptions[0]?.value || "Draft",
        };
        update(orderItemIndex, updatedOriginalItem);
    } else {
        const updatedItem = {
            ...originalItem,
            ...updatedSpecs,
            orderItemStatus: "Fulfilled from Ready Stock",
            isFulfilledFromStock: true,
            fulfilledFromStockId: stockItem.id,
            remainingqty: 0,
        };
        update(orderItemIndex, updatedItem);
    }
    trigger('items');
  };

  const handleAddNewItem = (itemData: z.infer<typeof orderItemSchema>) => {
    const currentItems = getValues('items');
    
    const existingItemIndex = currentItems.findIndex(item =>
        !item.isFulfilledFromStock &&
        item.boardType === itemData.boardType &&
        item.thickness === itemData.thickness &&
        item.size === itemData.size &&
        item.lamination === itemData.lamination &&
        item.laminateFinish === itemData.laminateFinish &&
        item.pvc === itemData.pvc &&
        item.side1Design === itemData.side1Design &&
        item.side2Design === itemData.side2Design &&
        item.orderItemStatus === itemData.orderItemStatus
    );

    if (existingItemIndex !== -1 && !itemData.isFulfilledFromStock) {
        const existingItem = currentItems[existingItemIndex];
        const newQuantity = existingItem.quantity + itemData.quantity;
        const newRemaining = (existingItem.remainingqty ?? existingItem.quantity) + itemData.quantity;
        const newWeight = (existingItem.weight ?? 0) + (itemData.weight ?? 0);
        update(existingItemIndex, { ...existingItem, quantity: newQuantity, remainingqty: newRemaining, weight: newWeight });
        toast({ title: "Item Merged", description: "An identical item already existed. The quantities have been combined." });
    } else {
        const newItem = { 
            ...itemData, 
            id: `new-${Date.now()}`,
            remainingqty: itemData.quantity,
        };
        append(newItem);
    }
    setShowNewItemForm(false);
    setEditingItemIndex(null);
  };
  
  const handleUpdateItem = (itemData: z.infer<typeof orderItemSchema>) => {
    if (editingItemIndex === null) return;
    
    const originalItem = fields[editingItemIndex];
    if (originalItem.isFulfilledFromStock) {
       // Find the allocation and revert the client-side stock quantity
        const allocation = stockAllocations.find(a => a.orderItemId === originalItem.id);
        if (allocation) {
            setReadyStock(prevStock => prevStock.map(rs => 
                rs.id === allocation.stockItemId ? { ...rs, readyQuantity: rs.readyQuantity + allocation.quantity } : rs
            ));
            // Remove the allocation from state
            setStockAllocations(prev => prev.filter(a => a.orderItemId !== originalItem.id));
        }
    }

    const updatedItem = {
        ...itemData,
        remainingqty: itemData.quantity,
        isFulfilledFromStock: false,
        fulfilledFromStockId: '',
        orderItemStatus: productConfig?.orderItemStatusOptions[0]?.value || "Draft",
    };

    update(editingItemIndex, updatedItem);

    setEditingItemIndex(null);
    setShowNewItemForm(false);
  };

  const handleEditItem = (index: number) => {
    setEditingItemIndex(index);
    setItemToDuplicate(null);
    setShowNewItemForm(true);
  }

  const handleDeleteItem = (index: number) => {
    const item = fields[index];
    if (item.isFulfilledFromStock) {
       const allocation = stockAllocations.find(a => a.orderItemId === item.id);
        if (allocation) {
            setReadyStock(prevStock => prevStock.map(rs => 
                rs.id === allocation.stockItemId ? { ...rs, readyQuantity: rs.readyQuantity + allocation.quantity } : rs
            ));
            setStockAllocations(prev => prev.filter(a => a.orderItemId !== item.id));
        }
    }
    remove(index);
};


  const handleDuplicateItem = (index: number) => {
    const item = watchedItems[index];
    setEditingItemIndex(null); // Ensure we are not in edit mode
    setItemToDuplicate({ ...item, id: `new-${Date.now()}` });
    setShowNewItemForm(true);
  };
  
  const addDummyItems = () => {
    if (!productConfig || !productConfig.boardTypes.length) {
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
        if (!boardType?.thicknesses || boardType.thicknesses.length === 0) continue;

        const thickness = getRandom(boardType.thicknesses);
        if (!thickness?.sizes || thickness.sizes.length === 0) continue;

        const size = getRandom(thickness.sizes);
        if (!productConfig.laminationOptions || productConfig.laminationOptions.length === 0) continue;
        if (!productConfig.designOptions || productConfig.designOptions.length === 0) continue;
        if (!productConfig.finishOptions || productConfig.finishOptions.length === 0) continue;
        if (!productConfig.pvcOptions || productConfig.pvcOptions.length === 0) continue;
        
        const lamination = getRandom(productConfig.laminationOptions);
        const side1 = getRandom(productConfig.designOptions);
        const side2 = lamination.value === 'BSL' && Math.random() > 0.5 ? side1 : getRandom(productConfig.designOptions);
        const quantity = Math.floor(Math.random() * 41) + 10; // 10 to 50

        const item: z.infer<typeof orderItemSchema> = {
            id: `new-${Date.now()}-${i}`,
            boardType: boardType.value,
            thickness: thickness.value,
            size: size.value,
            quantity: quantity,
            lamination: lamination.value,
            laminateFinish: lamination.value !== 'Plain' ? getRandom(productConfig.finishOptions).value : "",
            pvc: lamination.value !== 'Plain' ? getRandom(productConfig.pvcOptions).value : "No PVC",
            side1Design: lamination.value !== 'Plain' ? side1.value : "",
            side2Design: lamination.value !== 'Plain' ? side2.value : "",
            weight: 0,
            remainingqty: quantity,
        };
        handleAddNewItem(item);
    }
    
    setShowNewItemForm(false);
  };

  const handleProceedWithStockWarning = () => {
    if (formDataToSubmit) {
        const itemsToHold = failingItems.map(f => f.itemId);
        proceedWithSubmit(formDataToSubmit, statusToSubmit, itemsToHold);
    }
    setIsStockAlertOpen(false);
  };

  const SubmitButton = () => {
    const text = isEditMode ? "Submit" : "Submit";
    const status = isEditMode && order?.status === 'draft' ? 'active' : (isEditMode && order ? order.status : 'active');
    return (
        <Button type="button" onClick={form.handleSubmit(onSubmit(status), onFormError)} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {text}
        </Button>
    )
  }

  if (dataLoading) {
      return (
          <div className="flex h-64 w-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
      )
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

      <AlertDialog open={isStockAlertOpen} onOpenChange={setIsStockAlertOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Insufficient Stock</AlertDialogTitle>
                <AlertDialogDescription>
                    The order quantity for the following item(s) is more than the available raw board stock.
                    If you proceed, the order will be created, but the item(s) listed below will be marked with an <Badge variant="outline" className="text-yellow-500 border-yellow-500">On Hold</Badge> status and will not be added to the production queue.
                </AlertDialogDescription>
            </AlertDialogHeader>
             <div className="max-h-60 overflow-y-auto border rounded-md">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Board</TableHead>
                            <TableHead className="text-right">Order Qty</TableHead>
                            <TableHead className="text-right">Net Qty</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {failingItems.map((item, index) => (
                            <TableRow key={index}>
                                <TableCell>
                                    <div className="font-medium">{item.boardType}</div>
                                    <div className="text-muted-foreground text-xs">{item.thickness}mm, {item.size}ft</div>
                                </TableCell>
                                <TableCell className="text-right font-semibold text-destructive">{item.orderQuantity}</TableCell>
                                <TableCell className="text-right font-semibold text-green-600">{item.netQuantity}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleProceedWithStockWarning}>
                    Ignore and Proceed
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ReadyStockSuggestionModal
        isOpen={isSuggestionModalOpen}
        onClose={handleSuggestionModalClose}
        matches={suggestedMatches}
        onUpdateItem={handleUpdateFromSuggestion}
        onSubmit={handleSubmitFromModal}
        isSubmitting={isSubmitting}
      />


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
                                                          contactNumberRef.current?.focus();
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
                          <Input ref={contactNumberRef} placeholder="e.g. 919876543210" {...field} onBlur={() => dispatchDateRef.current?.focus()} />
                          </FormControl>
                          <FormMessage />
                      </FormItem>
                      )}
                  />
                   <FormField
                      control={form.control}
                      name="expectedDispatchDate"
                      render={({ field }) => (
                      <FormItem className="flex flex-col"><FormLabel className="text-xs">Expected Dispatch Date</FormLabel>
                          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                          <PopoverTrigger asChild>
                              <FormControl>
                              <Button
                                  ref={dispatchDateRef}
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
                                  specialNotesRef.current?.focus()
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
                  {typeof totalOrderWeight === 'number' && (
                     <div className="flex items-center">
                        <Badge variant="secondary">
                            <Weight className="mr-2 h-4 w-4" />
                            ~{totalOrderWeight.toFixed(2)} kgs
                        </Badge>
                     </div>
                  )}
                </div>
            </CardContent>
          </Card>
          
          <div id="order-items-section">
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
                          onDuplicate={handleDuplicateItem}
                      />
                   ))}
                </CardContent>
             </Card>
            )}
          </div>

          {(showNewItemForm) && productConfig && (
              <OrderItemForm 
                  key={editingItemIndex !== null ? fields[editingItemIndex]?.id : (itemToDuplicate?.id ?? 'new')}
                  onSave={editingItemIndex !== null ? handleUpdateItem : handleAddNewItem}
                  onCancel={() => {
                      setShowNewItemForm(false);
                      setEditingItemIndex(null);
                      setItemToDuplicate(null);
                  }}
                  initialData={itemToDuplicate ? itemToDuplicate : (editingItemIndex !== null ? watchedItems[editingItemIndex] : undefined)}
                  order={order}
                  productConfig={productConfig}
                  isEditing={editingItemIndex !== null}
              />
          )}
          
          {!showNewItemForm && editingItemIndex === null && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setItemToDuplicate(null); // Ensure duplicate data is cleared
                setEditingItemIndex(null); // Ensure we are not in edit mode
                setShowNewItemForm(true);
              }}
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
                              ref={specialNotesRef}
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
              
              {isEditMode && order?.status === 'draft' && (
                <>
                    <Button type="button" variant="outline" onClick={form.handleSubmit(onSubmit('draft'), onFormError)} disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Save as Draft
                    </Button>
                    <SubmitButton />
                </>
              )}
              
              {!isEditMode && (
                <Button type="button" variant="outline" onClick={form.handleSubmit(onSubmit('draft'), onFormError)} disabled={showNewItemForm || editingItemIndex !== null || fields.length === 0 || isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save as Draft
                </Button>
              )}
              
              {(!isEditMode || (isEditMode && order?.status !== 'draft')) && <SubmitButton />}
          </div>
        </form>
      </Form>
    </>
  );
}
