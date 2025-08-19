import { db } from "@/lib/firebase";
import { Order } from "@/lib/types";
import { get, ref, remove, set, update, push, child } from "firebase/database";
import { initialMockOrders } from "./mock-data";

const ordersRef = ref(db, 'orders');

// Function to seed the database if it's empty
export async function seedDatabase() {
  const snapshot = await get(ordersRef);
  if (!snapshot.exists()) {
    console.log("No data found, seeding database with initial mock orders...");
    const updates: Record<string, Order> = {};
    initialMockOrders.forEach(order => {
        // We don't have a unique key for the order yet, so we use push to generate one.
        const newOrderRef = push(ordersRef);
        const newId = newOrderRef.key!;
        updates[newId] = { ...order, id: newId };
    });

    // Instead of setting the whole `orders` node, we update it with the new orders
    for (const [key, value] of Object.entries(updates)) {
        await set(ref(db, `orders/${key}`), value);
    }
  }
}


export async function getOrdersFirebase(): Promise<Order[]> {
    try {
        const snapshot = await get(ordersRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const orders = Object.entries(data).map(([id, order]) => ({
                ...(order as Omit<Order, 'id'>),
                id,
                // Convert date strings back to Date objects
                expectedDispatchDate: new Date((order as Order).expectedDispatchDate),
                createdAt: new Date((order as Order).createdAt),
                updatedAt: new Date((order as Order).updatedAt),
            }));
            return orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } else {
            await seedDatabase();
            const seededSnapshot = await get(ordersRef);
            if(seededSnapshot.exists()){
                const data = seededSnapshot.val();
                return Object.entries(data).map(([id, order]) => ({
                    ...(order as Omit<Order, 'id'>),
                    id,
                    expectedDispatchDate: new Date((order as Order).expectedDispatchDate),
                    createdAt: new Date((order as Order).createdAt),
                    updatedAt: new Date((order as Order).updatedAt),
                })).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            }
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed:", error);
        return [];
    }
}

export async function addOrderFirebase(order: Omit<Order, 'id'>): Promise<Order> {
    const newOrderRef = push(ordersRef);
    const newId = newOrderRef.key;
    if (!newId) throw new Error("Failed to generate a new order ID.");

    const newOrder: Order = {
        ...order,
        id: newId,
        createdAt: new Date(),
        updatedAt: new Date(),
    };
    await set(newOrderRef, newOrder);
    return newOrder;
}

export async function updateOrderFirebase(orderId: string, updates: Partial<Order>): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    return update(orderRef, { ...updates, updatedAt: new Date().toISOString() });
}

export async function deleteOrderFirebase(orderId: string): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    return remove(orderRef);
}

export async function getOrderByIdFirebase(orderId: string): Promise<Order | null> {
    try {
        const orderRef = ref(db, `orders/${orderId}`);
        const snapshot = await get(orderRef);
        if (snapshot.exists()) {
            const orderData = snapshot.val() as Order;
            return {
                ...orderData,
                expectedDispatchDate: new Date(orderData.expectedDispatchDate),
                createdAt: new Date(orderData.createdAt),
                updatedAt: new Date(orderData.updatedAt),
            };
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single order:", error);
        return null;
    }
}
