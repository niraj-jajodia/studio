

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
import { getRawBoardStock, revertReadyBoardStockQuantity } from "@/data/inventory-data";
import { ReadyStockSuggestionModal, SuggestedMatch } from "./ready-stock-suggestion-modal";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "../ui/table";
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

type FailingItemInfo = {
    itemId: string;
    boardType: string;
    thickness: number;
    size: string;
    orderQuantity: number;
    netQuantity: number;
}

function ErrorDetailModal({ error, onClose }: { error: string | null; onClose: () => void }) {
    if (!error) return null;
    return (
        <AlertDialog open={!!error} onOpenChange={onClose}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        There was a problem saving the order. Please review the details below.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm overflow-y-auto max-h-60">
                    <p className="font-bold text-foreground">Error Details:</p>
                    <p>{error}</p>
                </div>
                <AlertDialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function SubmissionDetailModal({ isOpen, onClose, details, onConfirm, isSaving }: { isOpen: boolean; onClose: () => void; details: any; onConfirm: () => void; isSaving: boolean; }) {
    if (!isOpen || !details) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Confirm Order Submission</DialogTitle>
                    <DialogDescription>Review the technical details of the operation before confirming.</DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-y-auto p-1">
                    <pre className="text-xs bg-muted p-4 rounded-md">
                        {JSON.stringify(details, null, 2)}
                    </pre>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancel</Button>
                    <Button onClick={onConfirm} disabled={isSaving}>
                        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Confirm & Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


export function OrderForm({ order }: OrderFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { customers, productConfig, readyStock: initialReadyStock, loading: dataLoading } = useOrderFormData();
    const { setIsNavigating } = useAuth();
    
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
    const [oldOrder, setOldOrder] = React.useState<Order | null>(null);
    const [submissionError, setSubmissionError] = React.useState<string | null>(null);
    const [isSubmissionDetailModalOpen, setIsSubmissionDetailModalOpen] = React.useState(false);
    const [submissionDetails, setSubmissionDetails] = React.useState<object | null>(null);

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
                orderId: orderForForm.id, // Ensure orderId is set on each item
                laminateFinish: item.laminateFinish || "",
                pvc: item.pvc || "",
                side1Design: item.side1Design || "",
                side2Design: item.side2Design || "",
                orderItemStatus: item.orderItemStatus || "",
                weight: item.weight || 0,
                remainingqty: item.remainingqty ?? item.quantity,
                isFulfilledFromStock: item.isFulfilledFromStock || false,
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
    
    const { formState: { isDirty, errors }, watch, getValues, setValue, reset, trigger, setError } = form;
    const { showDialog, UnsavedChangesConfirmationDialog } = useUnsavedChanges(isDirty);
    
    React.useEffect(() => {
        if (order) {
            reset(getDefaultValues(order));
            setOldOrder(JSON.parse(JSON.stringify(order))); // Deep copy
        }
    }, [order, reset]);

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

  const handleFinalSubmit = async () => {
    if (!formDataToSubmit) return;
    setIsSubmitting(true);
    try {
      await executeDatabaseOperations();
    } catch (e) {
      // Error handling is inside proceedWithSubmit
    } finally {
      setIsSubmitting(false);
      setIsSubmissionDetailModalOpen(false);
      setSubmissionDetails(null);
    }
  }


  const proceedWithSubmit = async (data: OrderFormValues, status: OrderStatus, itemsToPutOnHold: string[] = []) => {
    try {
        let customerId = data.customerId;
        const localCustomerMap = new Map(customers.map(c => [c.name.toLowerCase(), c]));
        let existingCustomer = localCustomerMap.get(data.customerName.toLowerCase().trim());
        
        let customerOperation = "none";
        
        if (isEditMode && order) {
            if (existingCustomer && existingCustomer.id !== order.customerId) {
                setError('customerName', { type: 'manual', message: 'Another customer with this name already exists.'});
                setIsSubmitting(false);
                return;
            }
            if (data.customerName.toLowerCase() !== order.customerName.toLowerCase()) {
                setError('customerName', {type: 'manual', message: 'To change customer, please create a new order.'});
                setIsSubmitting(false);
                return;
            }
            customerId = order.customerId;
            if(data.contactNumber && data.contactNumber !== order.contactNumber) {
                 await updateCustomerFirebase(order.customerId!, { contactNumber: data.contactNumber });
                 customerOperation = `Updated contact for ${data.customerName}`;
                 // Update the local map as well
                 if (existingCustomer) localCustomerMap.set(existingCustomer.name.toLowerCase(), { ...existingCustomer, contactNumber: data.contactNumber });
            }

        } else {
            if (existingCustomer) {
                customerId = existingCustomer.id;
                customerOperation = `Found existing customer: ${customerId}`;
                if (data.contactNumber && data.contactNumber !== existingCustomer.contactNumber) {
                    await updateCustomerFirebase(existingCustomer.id, { contactNumber: data.contactNumber });
                    customerOperation += ` (contact updated)`;
                    localCustomerMap.set(existingCustomer.name.toLowerCase(), { ...existingCustomer, contactNumber: data.contactNumber });
                }
            } else {
                 try {
                    const newCustomer = await addCustomerFirebase({
                        name: data.customerName,
                        contactNumber: data.contactNumber || ''
                    });
                    customerId = newCustomer.id;
                    customerOperation = `Created new customer: ${newCustomer.name} (${customerId})`;
                    localCustomerMap.set(newCustomer.name.toLowerCase(), newCustomer); // Add to local map
                } catch (error: any) {
                    if (error.message.includes("Customer name must be unique")) {
                         setError('customerName', { type: 'manual', message: 'This customer name already exists. Please select them from the list.'});
                         setIsSubmitting(false);
                         return;
                    }
                    throw error;
                }
            }
        }
        
        let processedItems = [...data.items];

        if (status === 'draft') {
            processedItems = processedItems.map(item => ({
                ...item,
                orderItemStatus: 'Draft',
                isFulfilledFromStock: false,
                fulfilledFromStockId: '',
            }));
        }


        const itemsWithId = processedItems.map((item, index) => {
             const itemId = item.id && !item.id.startsWith('new-') ? item.id : `item-${Date.now()}-${index}`;
             const isOnHold = itemsToPutOnHold.includes(item.id!);
             return {
                ...item,
                id: itemId,
                orderItemStatus: isOnHold ? "On Hold" : (item.orderItemStatus || ""),
            }
        });
        
        const finalTotalWeight = itemsWithId.reduce((acc, item) => acc + (calculateWeight(item, productConfig) || 0), 0);
        
        const orderData = { 
            ...data,
            customerId,
            items: itemsWithId,
            totalWeight: finalTotalWeight,
        };

        const details = {
            operation: isEditMode ? 'Update Order' : 'Create Order',
            orderId: order?.id || 'new',
            statusToSet: status,
            customerOperation,
            orderPayload: orderData,
        };
        
        setSubmissionDetails(details);
        setIsSubmissionDetailModalOpen(true);

    } catch (error: any) {
        console.error("Failed to save order", error);
        setSubmissionError(error.message || "An unknown error occurred while saving.");
    }
  };

  const executeDatabaseOperations = async () => {
    if (!submissionDetails || !formDataToSubmit) return;
    setIsSubmitting(true);
    try {
      const data = formDataToSubmit;
      const status = statusToSubmit;
      const itemsToPutOnHold = failingItems.map(f => f.itemId);
      const customerId = data.customerId;

      const itemsWithId = data.items.map((item, index) => {
        const itemId = item.id && !item.id.startsWith('new-') ? item.id : `item-${Date.now()}-${index}`;
        const isOnHold = itemsToPutOnHold.includes(item.id!);
        return {
          ...item,
          id: itemId,
          orderItemStatus: isOnHold ? "On Hold" : (item.orderItemStatus || ""),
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
        setIsSubmissionDetailModalOpen(false);
    }
  }

  const continueSubmissionAfterSuggestions = async (data: OrderFormValues, status: OrderStatus) => {
    // Stock validation for raw boards
    const rawBoardStock = await getRawBoardStock();
    const itemsFailingStockCheck: FailingItemInfo[] = [];
    
    for (const item of data.items) {
        if(item.isFulfilledFromStock) continue; // Skip stock check for fulfilled items

        const thicknessString = String(item.thickness).replace('.', '_');
        const key = `${item.boardType}-${thicknessString}-${item.size}`;
        const stockItem = rawBoardStock[key];
        
        // Find how much of this raw material is already used by *other* items in this same order
        const alreadyOrderedInThisOrder = data.items.filter(i => i.id !== item.id && !i.isFulfilledFromStock && `${i.boardType}-${String(i.thickness).replace('.', '_')}-${i.size}` === key).reduce((sum, i) => sum + i.quantity, 0);

        const totalProcured = stockItem?.totalProcured || 0;
        const totalOrder = (stockItem?.totalOrder || 0) + alreadyOrderedInThisOrder;
        const totalReady = stockItem?.totalReady || 0;
        const totalBGrade = stockItem?.totalBGrade || 0;
        const totalDispatched = stockItem?.totalDispatched || 0;
        const inventoryAdjustment = stockItem?.inventoryAdjustment || 0;

        const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade - totalDispatched - inventoryAdjustment;
        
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
        setIsStockAlertOpen(true);
        return;
    }
    
    // Customer contact update confirmation
    const existingCustomer = customers.find(c => c.id === data.customerId);
    if (isEditMode && existingCustomer && data.contactNumber !== existingCustomer.contactNumber) {
        setIsConfirmingUpdate(true);
    } else {
        await proceedWithSubmit(data, status);
    }
  };

  const handleSubmitFromModal = async () => {
    setIsSuggestionModalOpen(false); // Close modal first
    const data = getValues();
    // Re-trigger validation for safety
    const isValid = await form.trigger();
    if (isValid) {
      await continueSubmissionAfterSuggestions(data, statusToSubmit);
    } else {
        toast({
            title: "Invalid Order",
            description: "Please correct the errors before submitting.",
            variant: "destructive"
        })
    }
  };
  
  
  
  const runSuggestionMatching = (currentData: OrderFormValues, currentReadyStock: ReadyBoardStockItem[]): SuggestedMatch[] => {
      const allMatches: SuggestedMatch[] = [];
      const orderForMatching = { ...currentData, id: order?.id || 'new-order' };

      orderForMatching.items.forEach((item, index) => {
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
          
          const genericStock = currentReadyStock.filter(si => si.orderId && si.orderId.toLowerCase() === 'stock' && si.readyQuantity > 0);
          
          const exactMatches = genericStock.filter(stockItem => isExactMatch(stockItem, item));

          if (exactMatches.length > 0) {
              allMatches.push({
                  order: orderForMatching as Order,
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
                  order: orderForMatching as Order,
                  orderItem: item,
                  readyStockItems: similarMatches,
                  orderItemIndex: index,
                  type: 'similar'
              });
          }
      });
      return allMatches;
  };


  const onSubmit = (status: OrderStatus) => async (data: OrderFormValues) => {
    setIsSubmitting(true);
    // Don't show suggestion modal for drafts
    if (status === 'draft') {
        setFormDataToSubmit(data);
        setStatusToSubmit(status);
        await proceedWithSubmit(data, status);
        return;
    }

    const allMatches = runSuggestionMatching(data, readyStock);
    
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

    // Update local ready stock state immediately for reactive UI
    setReadyStock(prevStock => prevStock.map(rs => 
      rs.id === stockItem.id 
        ? { ...rs, readyQuantity: (rs.readyQuantity || 0) - fulfilledQuantity } 
        : rs
    ));

    const updatedSpecs = {
        lamination: stockItem.lamination,
        laminateFinish: stockItem.laminateFinish,
        side1Design: stockItem.side1Design,
        side2Design: stockItem.side2Design,
        pvc: (originalItem.pvc && originalItem.pvc !== 'No PVC' && stockItem.pvc === 'No PVC') 
            ? originalItem.pvc 
            : stockItem.pvc,
    };
    
    const fulfilledItemSharedProperties = {
        ...updatedSpecs,
        orderItemStatus: "Fulfilled from Ready Stock",
        isFulfilledFromStock: true,
        fulfilledFromStockId: stockItem.id,
        remainingqty: 0,
    }


    if (isSplit) {
        const remainingQuantity = (originalItem.remainingqty ?? originalItem.quantity) - fulfilledQuantity;
        
        // The new item that is fulfilled from stock
        const newItemFromStock: OrderItem = {
            ...originalItem,
            ...fulfilledItemSharedProperties,
            id: `fulfilled-${originalItem.id || Date.now()}`,
            quantity: fulfilledQuantity,
            weight: 0, // Recalculate weight
        };
        newItemFromStock.weight = calculateWeight(newItemFromStock, productConfig);
        append(newItemFromStock, { shouldFocus: false });

        // Update the original item to reflect the remaining quantity
        const updatedOriginalItem: OrderItem = {
            ...originalItem,
            quantity: remainingQuantity,
            remainingqty: remainingQuantity,
            orderItemStatus: productConfig?.orderItemStatusOptions[0]?.value || "Draft",
            weight: 0, // Recalculate weight
        };
        updatedOriginalItem.weight = calculateWeight(updatedOriginalItem, productConfig);
        update(orderItemIndex, updatedOriginalItem);
    } else {
        // Fulfilling the entire item
        const updatedItem = {
            ...originalItem,
            ...fulfilledItemSharedProperties,
        };
        update(orderItemIndex, updatedItem);
    }
    
    // Recalculate matches with updated state and re-render modal
    const currentFormValues = getValues();
    const newStockItems = readyStock.map(rs => 
      rs.id === stockItem.id ? { ...rs, readyQuantity: (rs.readyQuantity || 0) - fulfilledQuantity } : rs
    );
    const newMatches = runSuggestionMatching(currentFormValues, newStockItems);
    setSuggestedMatches(newMatches);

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

    if (existingItemIndex !== -1) {
        const existingItem = currentItems[existingItemIndex];
        const newQuantity = existingItem.quantity + itemData.quantity;
        const newRemaining = (existingItem.remainingqty ?? existingItem.quantity) + itemData.quantity;
        const newWeight = (existingItem.weight ?? 0) + (calculateWeight(itemData, productConfig) ?? 0);
        update(existingItemIndex, { ...existingItem, quantity: newQuantity, remainingqty: newRemaining, weight: newWeight });
        toast({ title: "Item Merged", description: "An identical item already existed. The quantities have been combined." });
    } else {
        const newItem = { 
            ...itemData, 
            id: `new-${Date.now()}`,
            remainingqty: itemData.quantity,
            weight: calculateWeight(itemData, productConfig),
        };
        append(newItem);
    }
    setShowNewItemForm(false);
    setEditingItemIndex(null);
  };
  
  const handleUpdateItem = async (itemData: z.infer<typeof orderItemSchema>) => {
    if (editingItemIndex === null) return;
    
    const originalItem = oldOrder?.items.find((i) => i.id === itemData.id);
    const copyOfItemData = { ...itemData }; // Make a mutable copy

    // If the item *was* fulfilled, but is now being changed, it needs to be reverted.
    if (originalItem?.isFulfilledFromStock) {
        try {
            await revertReadyBoardStockQuantity(originalItem.orderId!, originalItem.id!);
            
            // This is a client-side simulation to keep the UI reactive.
            setReadyStock(prev => {
                const stockIndex = prev.findIndex(s => s.id === originalItem.fulfilledFromStockId);
                if (stockIndex > -1) {
                    const newStock = [...prev];
                    newStock[stockIndex] = {
                        ...newStock[stockIndex],
                        readyQuantity: (newStock[stockIndex].readyQuantity || 0) + originalItem.quantity,
                    };
                    return newStock;
                }
                return prev;
            });
            
            // Now, reset the item's state to be a normal, unfulfilled item.
            copyOfItemData.isFulfilledFromStock = false;
            copyOfItemData.fulfilledFromStockId = '';
            copyOfItemData.orderItemStatus = productConfig?.orderItemStatusOptions[0]?.value || "Draft";
            copyOfItemData.remainingqty = copyOfItemData.quantity; // Restore remaining quantity

            toast({
                title: "Fulfillment Reverted",
                description: "The inventory will be updated when you save the order.",
            });
        } catch (e: any) {
            setSubmissionError(e.message || "Failed to revert stock for the item.");
            return; // Stop the update process if reversion fails
        }
    }
    
    const currentItems = getValues('items');
    const existingItemIndex = currentItems.findIndex((item, index) =>
        index !== editingItemIndex &&
        !item.isFulfilledFromStock &&
        item.boardType === copyOfItemData.boardType &&
        item.thickness === copyOfItemData.thickness &&
        item.size === copyOfItemData.size &&
        item.lamination === copyOfItemData.lamination &&
        item.laminateFinish === copyOfItemData.laminateFinish &&
        item.pvc === copyOfItemData.pvc &&
        item.side1Design === copyOfItemData.side1Design &&
        item.side2Design === copyOfItemData.side2Design &&
        item.orderItemStatus === copyOfItemData.orderItemStatus
    );
    
    const updatedDataWithWeight = { ...copyOfItemData, remainingqty: copyOfItemData.quantity, weight: calculateWeight(copyOfItemData, productConfig) };
    
    if (existingItemIndex !== -1) {
        const existingItem = currentItems[existingItemIndex];
        const newQuantity = existingItem.quantity + copyOfItemData.quantity;
        const newRemaining = (existingItem.remainingqty ?? existingItem.quantity) + copyOfItemData.quantity;
        const newWeight = (existingItem.weight ?? 0) + (updatedDataWithWeight.weight ?? 0);
        update(existingItemIndex, { ...existingItem, quantity: newQuantity, remainingqty: newRemaining, weight: newWeight });
        remove(editingItemIndex);
        toast({ title: "Item Merged", description: "The updated item matched another item and their quantities were combined." });
    } else {
        update(editingItemIndex, updatedDataWithWeight);
    }
    
    setEditingItemIndex(null);
    setShowNewItemForm(false);
};

  const handleEditItem = (index: number) => {
    setShowNewItemForm(true);
    setEditingItemIndex(index);
    setItemToDuplicate(null);
  };


  const handleDeleteItem = async (index: number) => {
    const itemToDelete = { ...fields[index] }; // Create a copy
    // Ensure the item has an orderId if we're in edit mode.
    if (isEditMode && order && !itemToDelete.orderId) {
        itemToDelete.orderId = order.id;
    }

    if (itemToDelete.isFulfilledFromStock && itemToDelete.fulfilledFromStockId) {
        await revertReadyBoardStockQuantity(itemToDelete.orderId!, itemToDelete.id!);
        setReadyStock(prevStock => prevStock.map(rs => 
            rs.id === itemToDelete.fulfilledFromStockId 
                ? { ...rs, readyQuantity: (rs.readyQuantity || 0) + itemToDelete.quantity } 
                : rs
        ));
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
      <ErrorDetailModal error={submissionError} onClose={() => setSubmissionError(null)} />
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
      
      <SubmissionDetailModal
        isOpen={isSubmissionDetailModalOpen}
        onClose={() => setIsSubmissionDetailModalOpen(false)}
        details={submissionDetails}
        onConfirm={handleFinalSubmit}
        isSaving={isSubmitting}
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
              
              {(!isEditMode || (isEditMode && order?.status !== 'draft')) &&
                <SubmitButton />
              }
          </div>
        </form>
      </Form>
    </>
  );
}
