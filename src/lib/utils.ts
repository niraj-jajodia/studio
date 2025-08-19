
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Order } from "./types";
import { format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function generateWhatsAppMessage(order: Order, actionText: string) {
  const itemsSummary = order.items.map(item => 
    `- ${item.quantity} x ${item.boardType} ${item.thickness}mm (${item.size}ft) - ${item.lamination}`
  ).join('\n');

  const totalQuantity = order.items.reduce((acc, item) => acc + item.quantity, 0);

  const message = `
Dear ${order.customerName},

Your order *${order.id}* has been *${actionText}*.

*Order Details:*
- *Dispatch Due:* ${format(order.expectedDispatchDate, "PPP")}
- *Status:* ${order.status.replace('-', ' ')}

*Items:*
${itemsSummary}

*Total Quantity:* ${totalQuantity}

${order.specialNotes ? `*Notes:* ${order.specialNotes}` : ''}

Thank you,
JU Polymers
  `.trim();

  return message;
}

export function sendWhatsAppMessage(phoneNumber: string | null, message: string) {
    let whatsappUrl: string;

    if (phoneNumber) {
        // Remove any non-digit characters and ensure it's a valid length.
        let cleanedNumber = phoneNumber.replace(/\D/g, '');

        // Basic validation for Indian numbers (with or without country code)
        if (cleanedNumber.length === 10) {
            cleanedNumber = `91${cleanedNumber}`;
        }
        
        if (cleanedNumber.length !== 12) {
            console.error(`WhatsApp Error: Invalid phone number format: ${phoneNumber}`);
            // Fallback to sending without a number
            whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
        } else {
             whatsappUrl = `https://wa.me/${cleanedNumber}?text=${encodeURIComponent(message)}`;
        }
    } else {
        whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    }

  window.open(whatsappUrl, '_blank');
}
