
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Order, OrderItem } from "./types";
import { format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function generateWhatsAppMessage(order: Order, actionText: string) {
  const title = actionText.toUpperCase();
  
  const groupedItems: Record<string, OrderItem[]> = order.items.reduce((acc, item) => {
    const key = `${item.boardType}-${item.thickness}mm-${item.size}ft`;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {} as Record<string, OrderItem[]>);

  const summaryLines = Object.entries(groupedItems).map(([groupKey, items]) => {
    const [boardType, thickness, size] = groupKey.split('-');
    const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
    const groupHeader = `*${boardType}, ${thickness}, ${size} (Total Qty: ${totalQty})*`;
    
    const itemLines = items.map(item => {
      let details = [];
      if (item.lamination !== 'Plain') {
        details.push(item.lamination);
        if (item.laminateFinish) details.push(item.laminateFinish);
        if (item.side1Design) details.push(item.side1Design);
        if (item.side2Design) details.push(item.side2Design);
      } else {
        details.push('Plain');
      }

      return `  - ${details.join(' ')} - ${item.quantity} pcs ${item.pvc || 'No PVC'}`;
    }).join('\n');

    return `${groupHeader}\n${itemLines}`;
  }).join('\n\n');

  const message = `
*${title}*

*Date:* ${format(new Date(), 'P')}

*CUSTOMER DETAILS*
------------------
*Name:* ${order.customerName}
*Expected Dispatch:* ${format(order.expectedDispatchDate, 'P')}
${order.contactNumber ? `*Contact:* ${order.contactNumber}`: ''}

*ORDER SUMMARY*
------------------
${summaryLines}

${order.specialNotes ? `\n*SPECIAL NOTES*\n------------------\n${order.specialNotes}` : ''}
  `.trim();

  return message;
}

export function sendWhatsAppMessage(phoneNumber: string | null, message: string) {
    let whatsappUrl: string;

    // The user wants to choose the recipient, so we always use the URL without a phone number.
    whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

    // The logic below is kept in case the requirement changes back.
    // if (phoneNumber) {
    //     // Remove any non-digit characters and ensure it's a valid length.
    //     let cleanedNumber = phoneNumber.replace(/\D/g, '');

    //     // Basic validation for Indian numbers (with or without country code)
    //     if (cleanedNumber.length === 10) {
    //         cleanedNumber = `91${cleanedNumber}`;
    //     }
        
    //     if (cleanedNumber.length !== 12) {
    //         console.error(`WhatsApp Error: Invalid phone number format: ${phoneNumber}`);
    //         // Fallback to sending without a number
    //         whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    //     } else {
    //          whatsappUrl = `https://wa.me/${cleanedNumber}?text=${encodeURIComponent(message)}`;
    //     }
    // } else {
    //     whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    // }

  window.open(whatsappUrl, '_blank');
}
