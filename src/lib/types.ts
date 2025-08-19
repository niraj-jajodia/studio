export type OrderItem = {
  id: string;
  boardType: string;
  thickness: number;
  size: string;
  lamination: string;
  side1Design?: string;
  side2Design?: string;
  laminateFinish?: string;
  pvc?: string;
  quantity: number;
};

export type OrderStatus = 'active' | 'on-hold' | 'completed' | 'cancelled';

export type Order = {
  id: string;
  customerName: string;
  contactNumber: string;
  expectedDispatchDate: Date;
  items: OrderItem[];
  specialNotes?: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
  loadingSlipUrl?: string;
  invoiceUrl?: string;
};
