
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Order, OrderItem } from "./types";
import { format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function formatItems(items: OrderItem[], mark?: string) {
  if (!items || items.length === 0) return "";

  const groupedItems: Record<string, OrderItem[]> = items.reduce((acc, item) => {
    const key = `${item.boardType}-${item.thickness}mm-${item.size}ft`;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {} as Record<string, OrderItem[]>);

  return Object.entries(groupedItems).map(([groupKey, groupItems]) => {
    const [boardType, thickness, size] = groupKey.split('-');
    const totalQty = groupItems.reduce((sum, item) => sum + item.quantity, 0);
    const groupHeader = `${mark || ''}*${boardType}, ${thickness}, ${size} (Total Qty: ${totalQty})*${mark || ''}`;
    
    const itemLines = groupItems.map(item => {
      let details = [];
      if (item.lamination !== 'Plain') {
        details.push(item.lamination);
        if (item.laminateFinish) details.push(item.laminateFinish);
        if (item.side1Design) details.push(item.side1Design);
        if (item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design)) {
          details.push(item.side2Design);
        }
      } else {
        details.push('Plain');
      }

      return `${mark || ''}  - ${details.join(' ')} - ${item.quantity} pcs ${item.pvc || 'No PVC'}${mark || ''}`;
    }).join('\n');

    return `${groupHeader}\n${itemLines}`;
  }).join('\n\n');
}

function generateNewOrderMessage(order: Order): string {
    const summaryLines = formatItems(order.items);
    return `
*NEW ORDER*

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
}

function generateUpdateMessage(oldOrder: Order, newOrder: Order): string {
  let message = "*ORDER UPDATED*\n\n";
  message += `*Date:* ${format(new Date(), 'P')}\n\n`;
  message += "*CUSTOMER DETAILS*\n------------------\n";

  if (oldOrder.customerName !== newOrder.customerName) {
    message += `*Name:* *${newOrder.customerName}* (was ${oldOrder.customerName})\n`;
  } else {
    message += `*Name:* ${newOrder.customerName}\n`;
  }
  
  if (format(oldOrder.expectedDispatchDate, 'P') !== format(newOrder.expectedDispatchDate, 'P')) {
     message += `*Expected Dispatch:* *${format(newOrder.expectedDispatchDate, 'P')}* (was ${format(oldOrder.expectedDispatchDate, 'P')})\n`;
  } else {
     message += `*Expected Dispatch:* ${format(newOrder.expectedDispatchDate, 'P')}\n`;
  }

  if (oldOrder.contactNumber !== newOrder.contactNumber) {
    message += `*Contact:* *${newOrder.contactNumber || 'none'}* (was ${oldOrder.contactNumber || 'none'})\n`
  } else if (newOrder.contactNumber) {
    message += `*Contact:* ${newOrder.contactNumber}\n`;
  }
  
  message += "\n*ORDER SUMMARY*\n------------------\n";

  const oldItemsMap = new Map(oldOrder.items.map(i => [i.id, i]));
  const newItemsMap = new Map(newOrder.items.map(i => [i.id, i]));
  
  const allIds = new Set([...oldItemsMap.keys(), ...newItemsMap.keys()]);
  
  let hasChanges = false;

  allIds.forEach(id => {
      const oldItem = oldItemsMap.get(id);
      const newItem = newItemsMap.get(id);

      if (oldItem && !newItem) { // Deleted
          message += `${formatItems([oldItem], '~')}\n\n`;
          hasChanges = true;
      } else if (!oldItem && newItem) { // Added
          message += `*ADDED:*\n${formatItems([newItem])}\n\n`;
          hasChanges = true;
      } else if (oldItem && newItem) { // Potentially updated
          const itemChanges: string[] = [];
          for (const key in newItem) {
              if (key !== 'id' && oldItem[key as keyof OrderItem] !== newItem[key as keyof OrderItem]) {
                  itemChanges.push(`*${key}: ${newItem[key as keyof OrderItem]}* (was ${oldItem[key as keyof OrderItem]})`);
              }
          }
          if (itemChanges.length > 0) {
              message += `*UPDATED ITEM:*\n${formatItems([newItem])}\n  - Changes: ${itemChanges.join(', ')}\n\n`;
              hasChanges = true;
          } else {
               message += `${formatItems([newItem])}\n\n`;
          }
      }
  });

  if (!hasChanges) {
      message += `${formatItems(newOrder.items)}\n\n`;
  }

  if (oldOrder.specialNotes !== newOrder.specialNotes) {
      message += `\n*SPECIAL NOTES*\n------------------\n*${newOrder.specialNotes}*\n(was ${oldOrder.specialNotes})\n`;
  } else if (newOrder.specialNotes) {
      message += `\n*SPECIAL NOTES*\n------------------\n${newOrder.specialNotes}\n`;
  }

  return message.trim();
}

export function generateWhatsAppMessage(order: Order, action: "Created" | "Updated" | string, oldOrder?: Order): string {
    if (action === "Updated" && oldOrder) {
        return generateUpdateMessage(oldOrder, order);
    }
    
    if (action === "Created") {
      return generateNewOrderMessage(order);
    }
    
    // Fallback for other statuses like "Resumed", "On Hold", etc.
    const title = action.toUpperCase();
    const summaryLines = formatItems(order.items);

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
