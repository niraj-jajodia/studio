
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
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { PlusCircle, ChevronsUpDown, Check, Weight, Share2, Loader2, Pencil, AlertTriangle } from "lucide-react";
import { Textarea } from "../ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "../ui/calendar";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import type { Order, Customer, OrderStatus, ProductConfig, RawBoardStockItem, OrderItem, ReadyBoardStockItem } from "@/lib/types";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { OrderItemForm } from "./order-item-form";
import { addOrderFirebase, updateOrderFirebase, addCustomerFirebase, updateCustomerFirebase, getCustomersFirebase } from "@/data/firebase-data";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { Badge } from "../ui/badge";
import { getRawBoardStock, revertReadyBoardStockQuantity, updateReadyBoardStockForFulfillment, deleteReadyBoardStockByOrderItem, finalizeFulfilledItemAndMoveToStock, getStockKeyForRawBoardItem } from "@/data/inventory-data";
import { ReadyStockSuggestionModal, SuggestedMatch, findFulfilledFromStock } from "./ready-stock-suggestion-modal";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell, TableFooter } from "../ui/table";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { useAuth } from "@/context/auth-context";


export const orderItemSchema = z.object({
  id: z.string().optional(),
  orderId: z.string().optional(),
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
  remainingPackingQuantity: z.number().optional(),
  isFulfilledFromStock: z.boolean().optional(),
  fulfilledFromStockId: z.string().optional(),
  side1Pvc: z.string().optional(),
  side2Pvc: z.string().optional(),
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

type FailingItemInfo = {
    itemId?: string;
    itemIndex: number;
    boardType: string;
    thickness: number;
    size: string;
    orderQuantity: number;
    netQuantity: number;
}


const createEmptyItem = (): OrderItem => ({
    id: `new-${Date.now()}`,
    orderId: '', // Will be set on save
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

function ErrorDetailModal({ error, data, onClose }: { error: string | null; data?: any; onClose: () => void }) {
    if (!error) return null;

    let keys = {};
    let errorMessage = error;

    try {
        // Check if the error is a JSON string with keys
        const parsed = JSON.parse(error);
        if (parsed.message && parsed.keys) {
            errorMessage = parsed.message;
            keys = parsed.keys;
        }
    } catch (e) {
        // Not a JSON string, just show the original error
    }


    return (
        <AlertDialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <AlertDialogContent className="max-w-2xl">
                <AlertDialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                       <AlertTriangle className="text-destructive"/> An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                       There was a problem saving the order. Please review the details below.
                    </DialogDescription>
                </AlertDialogHeader>
                <div className="p-4 bg-muted text-destructive rounded-md text-sm space-y-4 font-mono max-h-60 overflow-y-auto">
                    <p className="font-bold text-foreground">Error Message:</p>
                    <p>{errorMessage}</p>
                    {Object.keys(keys).length > 0 && (
                        <>
                            <p className="font-bold pt-2">Debug Keys:</p>
                            <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(keys, null, 2)}</pre>
                        </>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { customers, setCustomers, productConfig, readyStock: initialReadyStock, loading: dataLoading } = useOrderFormData();
    const { setIsNavigating, setOrderToDuplicate } = useAuth();
    
    const [editingItemIndex, setEditingItemIndex] = React.useState<number | null>(null);
    const [showNewItemForm, setShowNewItemForm] = React.useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
    const [isCustomerPopoverOpen, setIsCustomerPopoverOpen] = React.useState(false);
    const [customerSearch, setCustomerSearch] = React.useState("");
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [oldOrder, setOldOrder] = React.useState<Order | null>(null);
    const [submissionError, setSubmissionError] = React.useState<string | null>(null);
    const [revertConfirmState, setRevertConfirmState] = React.useState<{ isOpen: boolean, onConfirm: () => void }>({ isOpen: false, onConfirm: () => {} });
    const [itemToDuplicate, setItemToDuplicate] = React.useState<OrderItem | null>(null);
    
    // State for modals
    const [failingItems, setFailingItems] = React.useState<FailingItemInfo[]>([]);
    const [isStockAlertOpen, setIsStockAlertOpen] = React.useState(false);
    const [isSuggestionModalOpen, setIsSuggestionModalOpen] = React.useState(false);
    const [suggestedMatches, setSuggestedMatches] = React.useState<SuggestedMatch[]>([]);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<(OrderFormValues & { status: OrderStatus }) | null>(null);


    // Refs for autofocus
    const contactNumberRef = React.useRef<HTMLInputElement>(null);
    const dispatchDateRef = React.useRef<HTMLButtonElement>(null);
    const specialNotesRef = React.useRef<HTMLTextAreaElement>(null);


    const isEditMode = !!order?.id;
    
    const getDefaultValues = React.useCallback((orderForForm?: Order | null): OrderFormValues => {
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
                orderId: orderForForm.id, // Ensure orderId is set on each item
                laminateFinish: item.laminateFinish || "",
                pvc: item.pvc || "",
                side1Design: item.side1Design || "",
                side2Design: item.side2Design || "",
                orderItemStatus: item.orderItemStatus || "",
                weight: item.weight || 0,
                remainingqty: item.remainingqty ?? item.quantity,
                remainingPackingQuantity: item.remainingPackingQuantity ?? undefined,
                isFulfilledFromStock: item.isFulfilledFromStock || false,
                fulfilledFromStockId: item.fulfilledFromStockId || '',
                side1Pvc: item.side1Pvc || '',
                side2Pvc: item.side2Pvc || '',
            })) || [],
            contactNumber: orderForForm.contactNumber || "",
            totalWeight: orderForForm.totalWeight || 0,
        };
    }, []);

    const form = useForm<OrderFormValues>({
        resolver: zodResolver(orderFormSchema),
        defaultValues: getDefaultValues(order),
    });
    
    const { formState: { isDirty, errors }, watch, getValues, setValue, reset, trigger, setError } = form;
    const { showDialog, UnsavedChangesConfirmationDialog } = useUnsavedChanges(isDirty);
    
    React.useEffect(() => {
        if (order) {
            const defaultVals = getDefaultValues(order);
            reset(defaultVals);
            setOldOrder(JSON.parse(JSON.stringify(order))); // Deep copy
        }
    }, [order, reset, getDefaultValues]);

    const watchedItems = watch('items');

    const calculateWeight = React.useCallback((item: OrderItem, config: ProductConfig | null): number => {
        if (!config) return 0;
        const { boardType, thickness, size, quantity } = item;
        const weightConfig = config.rawBoardWeightConfig;

        if (!weightConfig || !boardType || !thickness || !size || !quantity) {
            return 0;
        }

        const thicknessString = String(thickness).replace('.', '_');
        const weightKey = `${boardType}-${thicknessString}-${size}`;
        const weightPerBoard = weightConfig[weightKey] || 0;

        return weightPerBoard * quantity;
    }, []);
    
    const totalOrderWeight = React.useMemo(() => {
        return watchedItems.reduce((acc, item) => acc + (calculateWeight(item, productConfig) || 0), 0);
    }, [watchedItems, productConfig, calculateWeight]);
    
    useBeforeUnload(isDirty);

    const handleCancel = async () => {
        const path = isEditMode 
            ? (order?.status === 'draft' ? '/orders/draft' : '/orders')
            : '/orders/dashboard';
        
        if (isDirty) {
            showDialog(path);
        } else {
            setIsNavigating(true);
            router.push(path);
        }
    }

    const { fields, append, remove, update } = useFieldArray({
        control: form.control,
        name: "items",
    });

    React.useEffect(() => {
        if (!isEditMode && (!order || !order.items || order.items.length === 0)) {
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
                        variant: "destructive",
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
  
 const executeDatabaseOperations = async (data: OrderFormValues, status: OrderStatus, itemsToPutOnHold: number[] = []) => {
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
        const customersList = await getCustomersFirebase(); // Fetch fresh customer list
        setCustomers(customersList);
        let existingCustomer = customersList.find(c => c && c.name && c.name.toLowerCase() === data.customerName.toLowerCase().trim());
        
        let customerId = data.customerId;
        
        if (isEditMode && order) {
            customerId = order.customerId;
        } else if (existingCustomer) {
            customerId = existingCustomer.id;
            if (data.contactNumber && data.contactNumber !== existingCustomer?.contactNumber) {
                await updateCustomerFirebase(existingCustomer.id, { contactNumber: data.contactNumber });
            }
        } else if (data.customerName) {
             const newCustomer = await addCustomerFirebase({ name: data.customerName.trim(), contactNumber: data.contactNumber || '' });
             customerId = newCustomer.id;
             setCustomers(prev => [...prev, newCustomer]);
        }
        
      const itemsWithId = data.items.map((item, index) => {
        const itemId = item.id && !item.id.startsWith('new-') ? item.id : `item-${Date.now()}-${index}`;
        const isOnHold = itemsToPutOnHold.includes(index);
        
        return {
          ...item,
          id: itemId,
          orderItemStatus: isOnHold ? "On Hold" : (item.orderItemStatus || 'Draft'),
          remainingPackingQuantity: (item.pvc && item.pvc !== 'No PVC') ? item.quantity : item.remainingPackingQuantity,
        };
      });

      const finalTotalWeight = itemsWithId.reduce((acc, item) => acc + (calculateWeight(item, productConfig) || 0), 0);

      const orderData = {
        ...data,
        customerId,
        items: itemsWithId,
        totalWeight: finalTotalWeight,
      };

      let savedOrder: Order;
      
      if (isEditMode && order) {
        const updatedData: Partial<Order> = { ...orderData, status };
        await updateOrderFirebase(order.id, updatedData, oldOrder || undefined);
        savedOrder = { ...order, ...updatedData } as Order;
        toast({ title: "Order Updated!" });
      } else {
        const newOrderData = { ...orderData, status, createdAt: new Date(), updatedAt: new Date() } as Omit<Order, 'id'>;
        savedOrder = await addOrderFirebase(newOrderData);
        toast({ title: "Order Saved!" });
      }
      
      form.reset({}, { keepValues: false });
      setIsNavigating(true);
      router.push(status === 'draft' ? '/orders/draft' : '/orders');

    } catch (error: any) {
        console.error("Final submission failed", error);
        setSubmissionError(error.message || "An unknown error occurred during the final save operation.");
    } finally {
        setIsSubmitting(false);
    }
  }
  
  const continueSubmissionAfterSuggestions = async (data: OrderFormValues, status: OrderStatus) => {
        const rawBoardStock = await getRawBoardStock();
        const failingItems: FailingItemInfo[] = [];

        data.items.forEach((item, index) => {
            if (item.isFulfilledFromStock) return;

            const key = getStockKeyForRawBoardItem(item);
            const stockItem = rawBoardStock[key];
            
            let quantityAlreadyInOrder = 0;
            if (order?.items) {
                quantityAlreadyInOrder = order.items
                    .filter(i => i.id !== item.id && getStockKeyForRawBoardItem(i) === key && !i.isFulfilledFromStock)
                    .reduce((sum, i) => sum + i.quantity, 0);
            }
            
            const netQuantity = (stockItem?.totalProcured || 0) - (stockItem?.totalOrder || 0) - (stockItem?.totalReady || 0) - (stockItem?.totalBGrade || 0) - (stockItem?.totalDispatched || 0) - (stockItem?.inventoryAdjustment || 0) + quantityAlreadyInOrder;

            if (item.quantity > netQuantity) {
                failingItems.push({
                    itemIndex: index,
                    boardType: item.boardType,
                    thickness: item.thickness,
                    size: item.size,
                    orderQuantity: item.quantity,
                    netQuantity,
                });
            }
        });

        if (failingItems.length > 0) {
            setFailingItems(failingItems);
            setIsStockAlertOpen(true);
        } else {
            await executeDatabaseOperations(data, status);
        }
  }

  const onSubmit = (status: OrderStatus) => async (data: OrderFormValues) => {
        setFormDataToSubmit({ ...data, status });
        
        const matches = findFulfilledFromStock(data.items, initialReadyStock, productConfig, isEditMode ? oldOrder : null);
        if (matches.length > 0 && status === 'active' && !isEditMode) {
            setSuggestedMatches(matches);
            setIsSuggestionModalOpen(true);
        } else {
            await continueSubmissionAfterSuggestions(data, status);
        }
  };
  
    const handleProceedWithStockWarning = () => {
        if (formDataToSubmit) {
            const itemIndexesToHold = failingItems.map(f => f.itemIndex);
            executeDatabaseOperations(formDataToSubmit, 'active', itemIndexesToHold);
        }
        setIsStockAlertOpen(false);
    };

    const handleSuggestionModalUpdate = async (orderItemIndex: number, fulfilledQuantity: number, stockItem: ReadyBoardStockItem, isSplit: boolean) => {
        const currentItems = getValues('items');
        const originalItem = currentItems[orderItemIndex];

        // 1. Mark the original (or split portion) as fulfilled
        const fulfilledItem: OrderItem = {
            ...originalItem,
            id: `new-${Date.now()}-fulfilled`,
            quantity: fulfilledQuantity,
            remainingqty: 0,
            isFulfilledFromStock: true,
            fulfilledFromStockId: stockItem.id,
            orderItemStatus: 'Fulfilled from Ready Stock'
        };

        if (isSplit) {
            // 2a. Update the original item's quantity to the remainder
            const remainingItem: OrderItem = {
                ...originalItem,
                quantity: originalItem.quantity - fulfilledQuantity,
                remainingqty: originalItem.quantity - fulfilledQuantity,
            };
            update(orderItemIndex, remainingItem);
            append(fulfilledItem);
        } else {
            // 2b. Just update the original item
            update(orderItemIndex, fulfilledItem);
        }
    };
  
  const handleAddNewItem = async (data: z.infer<typeof orderItemSchema>, status?: OrderItem['orderItemStatus']) => {
    const rawBoardStock = await getRawBoardStock();
    const key = getStockKeyForRawBoardItem(data);
    const stockItem = rawBoardStock[key];
    const netQuantity = (stockItem?.totalProcured || 0) - (stockItem?.totalOrder || 0) - (stockItem?.totalReady || 0) - (stockItem?.totalBGrade || 0) - (stockItem?.totalDispatched || 0) - (stockItem?.inventoryAdjustment || 0);

    const onHold = data.quantity > netQuantity;

    if (onHold) {
        setFailingItems([{
            itemIndex: -1, // Not relevant for this modal
            boardType: data.boardType,
            thickness: data.thickness,
            size: data.size,
            orderQuantity: data.quantity,
            netQuantity,
        }]);
        setFormDataToSubmit({ ...data, status: 'On Hold' } as any);
        setIsStockAlertOpen(true);
        return; // Don't add to form yet
    }
    
    // If stock is sufficient, proceed to add
    proceedWithAddItem(data, status);
  };
  
  const handleProceedWithAddItem = () => {
    if (formDataToSubmit) {
        proceedWithAddItem(formDataToSubmit as unknown as OrderItem, 'On Hold');
    }
    setIsStockAlertOpen(false);
    setFormDataToSubmit(null);
  };

  const proceedWithAddItem = (data: z.infer<typeof orderItemSchema>, status?: OrderItem['orderItemStatus']) => {
    const existingItems = getValues('items');
    const matchIndex = existingItems.findIndex(item => 
        item.id !== data.id &&
        item.orderItemStatus !== 'Fulfilled from Ready Stock' &&
        item.boardType === data.boardType &&
        item.thickness === data.thickness &&
        item.size === data.size &&
        item.lamination === data.lamination &&
        item.laminateFinish === data.laminateFinish &&
        item.pvc === data.pvc &&
        item.side1Design === data.side1Design &&
        item.side2Design === data.side2Design
    );

    if (matchIndex !== -1 && !isEditing) {
        const matchedItem = existingItems[matchIndex];
        const newQuantity = matchedItem.quantity + data.quantity;
        const newItem = {
            ...matchedItem,
            quantity: newQuantity,
            remainingqty: newQuantity,
            weight: calculateWeight({ ...matchedItem, quantity: newQuantity }, productConfig),
            orderItemStatus: status || matchedItem.orderItemStatus,
        };
        update(matchIndex, newItem);
        toast({ title: "Item Merged", description: "An identical item was found and the quantities have been merged." });
    } else {
        const itemWithStatus = { ...data, orderItemStatus: status || productConfig?.orderItemStatusOptions[0]?.value || "Draft" };
        append(itemWithStatus);
    }

    setShowNewItemForm(false);
    setItemToDuplicate(null);
  }
  
    const handleUpdateItem = async (data: z.infer<typeof orderItemSchema>, status?: OrderItem['orderItemStatus']) => {
        if (editingItemIndex === null) return;
        
        try {
            const rawBoardStock = await getRawBoardStock();
            const key = getStockKeyForRawBoardItem(data);
            const stockItem = rawBoardStock[key];
            
            let quantityAlreadyInOrder = 0;
            if(order?.items) {
                quantityAlreadyInOrder = order.items
                    .filter(i => i.id !== data.id && getStockKeyForRawBoardItem(i) === key)
                    .reduce((sum, i) => sum + i.quantity, 0);
            }

            const netQuantity = (stockItem?.totalProcured || 0) - (stockItem?.totalOrder || 0) - (stockItem?.totalReady || 0) - (stockItem?.totalBGrade || 0) - (stockItem?.totalDispatched || 0) - (stockItem?.inventoryAdjustment || 0) + quantityAlreadyInOrder;
            
            const onHold = data.quantity > netQuantity;

            if (onHold) {
                setFailingItems([{
                    itemIndex: editingItemIndex,
                    boardType: data.boardType,
                    thickness: data.thickness,
                    size: data.size,
                    orderQuantity: data.quantity,
                    netQuantity,
                }]);
                setFormDataToSubmit({ ...data, status: 'On Hold' } as any);
                setIsStockAlertOpen(true);
                return;
            }

            const originalItem = oldOrder?.items.find(i => i.id === data.id);
            if (originalItem?.isFulfilledFromStock && !data.isFulfilledFromStock) {
                 await revertReadyBoardStockQuantity(order!.id, originalItem.id!);
            }
            
            const updatedData = { 
                ...data, 
                isFulfilledFromStock: false,
                fulfilledFromStockId: '',
                orderItemStatus: status || productConfig?.orderItemStatusOptions[0]?.value || 'Draft',
                remainingqty: data.quantity, 
                remainingPackingQuantity: (data.pvc && data.pvc !== 'No PVC') ? data.quantity : 0 
            };
            
            update(editingItemIndex, updatedData);

        } catch (error: any) {
            setSubmissionError(JSON.stringify({ message: error.message, keys: error.keys }));
        }

        setEditingItemIndex(null);
        setShowNewItemForm(false);
    };

    const handleEditItem = (index: number) => {
        const itemToEdit = watchedItems[index];
        const originalItem = oldOrder?.items.find(i => i.id === itemToEdit.id);
        
        const isNowInProduction = itemToEdit.orderItemStatus && 
            itemToEdit.orderItemStatus !== 'Draft' && 
            itemToEdit.orderItemStatus !== 'On Hold';
        
        const wasFulfilled = originalItem?.isFulfilledFromStock;

        const proceedWithEdit = () => {
            if (wasFulfilled) {
                const updatedItem = {
                    ...itemToEdit,
                    isFulfilledFromStock: false,
                    fulfilledFromStockId: '',
                    orderItemStatus: productConfig?.orderItemStatusOptions[0]?.value || "Draft",
                };
                update(index, updatedItem);
            }
            setEditingItemIndex(index);
            setShowNewItemForm(true);
            setRevertConfirmState({ isOpen: false, onConfirm: () => {} });
        };

        if (isNowInProduction || wasFulfilled) {
            setRevertConfirmState({ isOpen: true, onConfirm: proceedWithEdit });
        } else {
            proceedWithEdit();
        }
    };

  const handleDeleteItem = async (index: number) => {
    const itemToDelete = { ...fields[index] }; // Create a copy
    // Ensure the item has an orderId if we're in edit mode.
    if (isEditMode && order && !itemToDelete.orderId) {
        itemToDelete.orderId = order.id;
    }

    if (itemToDelete.isFulfilledFromStock && itemToDelete.fulfilledFromStockId) {
        await revertReadyBoardStockQuantity(order!.id, itemToDelete.id!);
    }
    
    remove(index);
};


  const handleDuplicateItem = (index: number) => {
    const item = { ...watchedItems[index] };
    setEditingItemIndex(null); // Ensure we are not in edit mode
    
    if (item.orderItemStatus === 'Fulfilled from Ready Stock') {
        item.orderItemStatus = productConfig?.orderItemStatusOptions[0]?.value || "Draft";
        item.isFulfilledFromStock = false;
        item.fulfilledFromStockId = '';
        item.remainingqty = item.quantity;
    }
    
    setItemToDuplicate({ ...item, id: `new-${Date.now()}` });
    setShowNewItemForm(true);
  };

  const handleCreateNewCustomer = (name: string) => {
    if (!name) return;
    setValue('customerName', name.trim());
    setValue('customerId', undefined);
    setValue('contactNumber', '');
    setIsCustomerPopoverOpen(false);
    setCustomerSearch('');
    contactNumberRef.current?.focus();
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

  const filteredCustomers = customers.filter(c => c && c.name && c.name.toLowerCase().includes(customerSearch.toLowerCase()));


  return (
    <>
      {UnsavedChangesConfirmationDialog}
      <ErrorDetailModal error={submissionError} onClose={() => setSubmissionError(null)} />
      <ReadyStockSuggestionModal
        isOpen={isSuggestionModalOpen}
        onClose={() => {
            setIsSuggestionModalOpen(false);
            if (formDataToSubmit) {
                continueSubmissionAfterSuggestions(formDataToSubmit, formDataToSubmit.status);
            }
        }}
        matches={suggestedMatches}
        onUpdateItem={handleSuggestionModalUpdate}
        onSubmit={() => {
            setIsSuggestionModalOpen(false);
            if (formDataToSubmit) {
                continueSubmissionAfterSuggestions(formDataToSubmit, formDataToSubmit.status);
            }
        }}
        isSubmitting={isSubmitting}
      />
      
       <AlertDialog open={isStockAlertOpen} onOpenChange={setIsStockAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Insufficient Raw Board Stock</AlertDialogTitle>
                    <AlertDialogDescription>
                        The requested quantity exceeds the available net stock. If you proceed, this item will be marked as "On Hold".
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <Table>
                    <TableBody>
                        {failingItems.map((item, index) => (
                            <React.Fragment key={index}>
                                <TableRow><TableCell>Board</TableCell><TableCell>{item.boardType} {item.thickness}mm {item.size}ft</TableCell></TableRow>
                                <TableRow><TableCell>Order Quantity</TableCell><TableCell>{item.orderQuantity.toLocaleString('en-IN')}</TableCell></TableRow>
                                <TableRow><TableCell>Available Net Quantity</TableCell><TableCell>{item.netQuantity.toLocaleString('en-IN')}</TableCell></TableRow>
                                <TableRow className="font-bold text-destructive"><TableCell>Shortfall</TableCell><TableCell>{(item.orderQuantity - item.netQuantity).toLocaleString('en-IN')}</TableCell></TableRow>
                            </React.Fragment>
                        ))}
                    </TableBody>
                </Table>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setFormDataToSubmit(null)}>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={editingItemIndex !== null ? () => proceedWithAddItem(formDataToSubmit as any, 'On Hold') : handleProceedWithStockWarning}>
                        Ignore and Proceed
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

       <AlertDialog open={revertConfirmState.isOpen} onOpenChange={(open) => !open && setRevertConfirmState(prev => ({...prev, isOpen: false}))}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Confirm Item Update</AlertDialogTitle>
                    <AlertDialogDescription>
                        This item may already be in production or fulfilled from stock. Updating it will revert any inventory changes and reset its status to Draft. Are you sure you want to continue?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={revertConfirmState.onConfirm}>
                        Yes, Update & Revert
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
                             <Button
                                variant="outline"
                                role="combobox"
                                disabled={isEditMode}
                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                            >
                                {field.value || "Select or create customer..."}
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                           {!isEditMode && (
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                               <CommandInput 
                                    placeholder="Search or type new customer..." 
                                    value={customerSearch}
                                    onValueChange={setCustomerSearch}
                                />
                              <CommandList>
                                 <CommandEmpty>
                                    {customerSearch.trim() && customerSearch.toLowerCase() !== 'stock' ? (
                                        <CommandItem
                                            onSelect={() => handleCreateNewCustomer(customerSearch)}
                                            className="p-2 text-sm cursor-pointer hover:bg-accent"
                                        >
                                            <PlusCircle className="mr-2 h-4 w-4" /> Create "{customerSearch}"
                                        </CommandItem>
                                    ) : (
                                        <div className="p-2 text-sm text-muted-foreground">No customer found.</div>
                                    )}
                                 </CommandEmpty>
                                <CommandGroup>
                                    {filteredCustomers.map((customer) => (
                                        <CommandItem
                                            value={customer.name}
                                            key={customer.id}
                                            onSelect={() => {
                                                field.onChange(customer.name);
                                                form.setValue("contactNumber", customer.contactNumber);
                                                form.setValue("customerId", customer.id);
                                                setIsCustomerPopoverOpen(false);
                                                setCustomerSearch('');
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
                          )}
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
                          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><FormControl>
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
                              </FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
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
                          </PopoverContent></Popover>
                          <FormMessage />
                      </FormItem>
                      )}
                  />
                  {typeof totalOrderWeight === 'number' && (
                     <div className="flex items-center">
                        <Badge variant="secondary">
                            <Weight className="mr-2 h-4 w-4" />
                            ~{totalOrderWeight.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kgs
                        </Badge>
                     </div>
                  )}
                </div>
            </CardContent>
          </Card>
          
          <div id="order-items-section">
            {fields && fields.length > 0 && (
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
                  order={getValues() as Order}
                  productConfig={productConfig}
                  isEditing={editingItemIndex !== null}
                  onProceedWithSave={handleProceedWithAddItem}
                  isStockAlertOpen={isStockAlertOpen}
                  setIsStockAlertOpen={setIsStockAlertOpen}
                  failingItemInfo={failingItems.length > 0 ? failingItems[0] : null}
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
                <Button type="button" variant="outline" onClick={form.handleSubmit(onSubmit('draft'), onFormError)} disabled={showNewItemForm || editingItemIndex !== null || (fields && fields.length === 0) || isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save as Draft
                </Button>
              )}
              
              {(!isEditMode || (isEditMode && order?.status !== 'draft')) &&
                <SubmitButton />
              }
          </div>
        </form>
      </Form>
    </>
  );
}
