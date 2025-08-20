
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
    let message = `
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

${order.specialNotes ? `*SPECIAL NOTES*\n------------------\n${order.specialNotes}` : ''}
    `.trim();

    if (order.totalWeight && order.totalWeight > 0) {
        message += `\n\n*Total Weight:* ~${order.totalWeight.toFixed(2)} kgs`;
    }

    return message;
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

  if (newOrder.totalWeight && newOrder.totalWeight > 0) {
    message += `\n\n*Total Weight:* ~${newOrder.totalWeight.toFixed(2)} kgs`;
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

    let message = `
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
    
    if (order.totalWeight && order.totalWeight > 0) {
        message += `\n\n*Total Weight:* ~${order.totalWeight.toFixed(2)} kgs`;
    }

  return message;
}

export async function sendWhatsAppMessage(phoneNumber: string | null, message: string) {
    // Use the Web Share API if available (better for mobile)
    if (navigator.share) {
        try {
            await navigator.share({
                title: 'Order Details',
                text: message,
            });
        } catch (error) {
            // Don't log an error if the user cancels the share dialog
            if ((error as DOMException).name !== 'AbortError') {
                 console.error('Error sharing:', error);
                 // Fallback to old method if navigator.share fails for some reason
                 const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
                 window.open(whatsappUrl, '_blank');
            }
        }
    } else {
        // Fallback for desktop browsers or browsers that don't support Web Share API
        const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, '_blank');
    }
}

