
import type { Order } from '@/lib/types';

const initialMockOrders: Order[] = [
  {
    id: 'ORD001',
    customerName: 'Global Builders',
    contactNumber: '919876543210',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() + 3)),
    items: [
      { id: '1a', boardType: 'PB', thickness: 17, size: '8x4', lamination: 'BSL', side1Design: 'Woodgrain Oak', side2Design: 'Classic Walnut', quantity: 50 },
      { id: '1b', boardType: 'MDF', thickness: 18, size: '8x4', lamination: 'Plain', quantity: 100 },
    ],
    status: 'active',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 2)),
    updatedAt: new Date(),
    specialNotes: 'Urgent delivery required.'
  },
  {
    id: 'ORD002',
    customerName: 'Modern Kitchens',
    contactNumber: '918765432109',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() + 5)),
    items: [
      { id: '2a', boardType: 'PB', thickness: 8, size: '7x4', lamination: 'OSL', side1Design: 'Glossy White', quantity: 200 },
      { id: '2b', boardType: 'PB', thickness: 17, size: '9x4', lamination: 'BSL', side1Design: 'Teak Finish', side2Design: 'Solid Ivory', quantity: 75 },
    ],
    status: 'active',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 1)),
    updatedAt: new Date(),
  },
  {
    id: 'ORD003',
    customerName: 'Office Furnishers Inc.',
    contactNumber: '917654321098',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() + 10)),
    items: [
      { id: '3a', boardType: 'MDF', thickness: 25, size: '8x4', lamination: 'Plain', quantity: 150 },
    ],
    status: 'on-hold',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 5)),
    updatedAt: new Date(new Date().setDate(new Date().getDate() - 1)),
    specialNotes: 'Customer requested to hold until further notice.'
  },
  {
    id: 'ORD004',
    customerName: 'Dream Homes Ltd.',
    contactNumber: '916543210987',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() - 10)),
    items: [
      { id: '4a', boardType: 'PB', thickness: 17, size: '8x4', lamination: 'BSL', side1Design: 'Mahogany Red', side2Design: 'Matte Black', quantity: 120 },
    ],
    status: 'completed',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 15)),
    updatedAt: new Date(new Date().setDate(new Date().getDate() - 10)),
  },
    {
    id: 'ORD005',
    customerName: 'Budget Interiors',
    contactNumber: '915432109876',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() - 20)),
    items: [
      { id: '5a', boardType: 'MDF', thickness: 12, size: '6x4', lamination: 'OSL', side1Design: 'Frosty White', quantity: 300 },
    ],
    status: 'completed',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 25)),
    updatedAt: new Date(new Date().setDate(new Date().getDate() - 20)),
    specialNotes: 'Completed last month.'
  },
  {
    id: 'ORD006',
    customerName: 'Cancelled Co.',
    contactNumber: '914321098765',
    expectedDispatchDate: new Date(new Date().setDate(new Date().getDate() - 30)),
    items: [
      { id: '6a', boardType: 'PB', thickness: 25, size: '9x4', lamination: 'Plain', quantity: 50 },
    ],
    status: 'cancelled',
    createdAt: new Date(new Date().setDate(new Date().getDate() - 32)),
    updatedAt: new Date(new Date().setDate(new Date().getDate() - 30)),
    specialNotes: 'Payment issue.'
  },
];


const STORAGE_KEY = 'ju-polymers-orders';

// This function runs on the client and is not SSR-compatible.
export function getOrders(): Order[] {
  if (typeof window === 'undefined') {
    return initialMockOrders;
  }
  try {
    const storedData = localStorage.getItem(STORAGE_KEY);
    if (storedData) {
      const parsed = JSON.parse(storedData) as Order[];
      // Dates need to be converted back to Date objects
      return parsed.map(order => ({
        ...order,
        expectedDispatchDate: new Date(order.expectedDispatchDate),
        createdAt: new Date(order.createdAt),
        updatedAt: new Date(order.updatedAt),
      }));
    } else {
      // If no data in local storage, initialize with mock data
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialMockOrders));
      return initialMockOrders;
    }
  } catch (error) {
    console.error("Failed to read orders from localStorage", error);
    return initialMockOrders;
  }
}

// This function runs on the client and is not SSR-compatible.
export function saveOrders(orders: Order[]) {
    if (typeof window === 'undefined') {
        return;
    }
    try {
        const dataToStore = JSON.stringify(orders);
        localStorage.setItem(STORAGE_KEY, dataToStore);
    } catch (error) {
        console.error("Failed to save orders to localStorage", error);
    }
}

// We still export this for components that might be using it, but it should be replaced with getOrders()
export let mockOrders = typeof window !== 'undefined' ? getOrders() : initialMockOrders;

// Function to update the mockOrders in-memory cache if needed, e.g., after a save.
export function refreshOrdersCache() {
    if (typeof window !== 'undefined') {
        mockOrders = getOrders();
    }
}
