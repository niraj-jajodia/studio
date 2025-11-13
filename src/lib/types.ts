

import type { ThemeName } from "./themes";
import { SortOption, FilterValues } from "./types-ui";

export type Customer = {
  id: string;
  name: string;
  contactNumber: string;
};

export type OrderItem = {
  id?:string;
  orderId: string;
  boardType: string;
  thickness: number;
  size: string;
  lamination: string;
  side1Design?: string;
  side2Design?: string;
  laminateFinish?: string;
  pvc?: string;
  quantity: number;
  orderItemStatus?: string;
  weight?: number;
  remainingqty?: number;
  remainingPackingQuantity?: number;
  isFulfilledFromStock?: boolean;
  fulfilledFromStockId?: string;
  plannedQuantity?: number;
  side1Pvc?: string;
  side2Pvc?: string;
};

export type OrderStatus = 'active' | 'on-hold' | 'completed' | 'dispatched' | 'cancelled' | 'draft';

export type Order = {
  id: string;
  customerName: string;
  customerId?: string;
  contactNumber: string;
  expectedDispatchDate: Date;
  items: OrderItem[];
  specialNotes?: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
  loadingSlipUrl?: string;
  invoiceUrl?: string;
  totalWeight?: number;
};

export type StockAllocation = {
  orderItemId: string;
  stockItemId: string;
  quantity: number;
};


export type UserRole = 'Admin' | 'Sales' | 'Accounts' | 'Manager' | 'Employee' | string;

export interface UserDetails {
  uid: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  contactNumber?: string;
  photoURL?: string;
  theme?: ThemeName;
  role?: UserRole;
  activeOrdersFilters?: FilterValues;
  activeOrdersSort?: SortOption;
  pastOrdersFilters?: FilterValues;
  pastOrdersSort?: SortOption;
  draftOrdersFilters?: FilterValues;
  draftOrdersSort?: SortOption;
  cancelledOrdersFilters?: FilterValues;
  cancelledOrdersSort?: SortOption;
  orderToDuplicate?: Order;
}

export type ProductVariable = {
  id: string;
  value: string;
};

export type ThicknessOption = {
  id: string;
  value: number;
  sizes: ProductVariable[];
};

export type BoardType = ProductVariable & {
  thicknesses: ThicknessOption[];
};

export type RawBoardWeightConfig = Record<string, number | undefined>;

export type ProductConfig = {
  boardTypes: BoardType[];
  laminationOptions: ProductVariable[];
  finishOptions: ProductVariable[];
  pvcOptions: ProductVariable[];
  designOptions: ProductVariable[];
  orderItemStatusOptions: ProductVariable[];
  paperSizeOptions: ProductVariable[];
  chemicalNames: ProductVariable[];
  pvcTypeOptions: ProductVariable[];
  idProofOptions: ProductVariable[];
  incomeCategories?: ProductVariable[];
  expenseCategories?: ProductVariable[];
  rawBoardWeightConfig?: RawBoardWeightConfig;
  managerAdvanceApprovalLimit?: number;
};

export type SimpleConfigKey = keyof Omit<ProductConfig, 'boardTypes' | 'rawBoardWeightConfig' | 'managerAdvanceApprovalLimit'>;

export type DryerPlanEntry = {
    id: string;
    design: string;
    width: number;
    paperSize: string;
    quantity: number;
    createdAt: string;
    date: string;
}

export type ProductionShift = 'Day' | 'Night';

export type PressPlanEntry = {
    id: string;
    orderId: string;
    customerName: string;
    item: OrderItem;
    plannedQuantity: number;
    createdAt: string;
    date: string;
    shift?: ProductionShift;
}

export type Press1PlanEntry = PressPlanEntry & { plannedLamination: string; selectedPaper?: Record<string, Record<string, number>> };
export type Press2PlanEntry = PressPlanEntry & { plannedLamination: string; selectedPaper?: Record<string, Record<string, number>> };

export type PackingPlanEntry = PressPlanEntry & {
  side1Pvc?: string;
  side2Pvc?: string;
};

export type KettleProductionType = 'UF' | 'MF';
export type KettlePlanEntry = {
    id: string;
    date: string;
    createdAt: string;
    productionType: KettleProductionType;
    batchWeight: number;
};


export type PlanAttachment = {
  id: string;
  name: string;
  url: string;
  type: string;
  uploadedAt: string;
};

export type RawBoardStockItem = {
    key: string;
    boardType: string;
    thickness: number;
    size: string;
    totalProcured?: number;
    totalOrder?: number;
    totalReady?: number;
    totalBGrade?: number;
    totalDispatched?: number;
    inventoryAdjustment?: number;
};

export type PaperRollStockItem = {
    key: string;
    designName: string;
    width: number;
    totalProcured?: number;
    usedWeight?: number;
    damagedWeight?: number;
    blockedWeight?: number;
    inventoryAdjustment?: number;
};

export type ReadyBoardStockItem = {
    id: string; // Unique ID for this entry
    orderId: string;
    orderItemId?: string; // Optional for generic stock
    customerName?: string; // Optional for generic stock
    boardType: string;
    thickness: number;
    size: string;
    lamination: string;
    side1Design?: string;
    side2Design?: string;
    laminateFinish?: string;
    pvc?: string;
    readyQuantity: number;
    orderQuantity?: number; // Only relevant for order-specific ready stock
    createdAt: string;
};


export type AcRoomPaperStockItem = {
    key: string;
    designName?: string;
    size?: string;
    quantity?: number;
    blocked?: number;
};

export type ChemicalStockItem = {
    key: string;
    chemicalName: string;
    quantity?: number;
};

export type PvcStockItem = {
    key: string;
    pvcType: string;
    width: number;
    quantity?: number;
};

export type IdProofDocument = {
  id: string;
  type: string;
  url: string;
  fileName: string;
  file?: File;
};

export type EmployeeStatus = 'Active' | 'On Leave' | 'Resigned' | 'Draft' | 'Pending Approval to Join';
export type EmployeeLocale = 'Local' | 'Non-Local';
export type EmploymentType = 'Permanent' | 'Contract';

export type SalaryAdvanceStatus = 'Pending Approval' | 'Approved' | 'Dispatched' | 'Rejected';

export type SalaryAdvanceRequest = {
  id: string;
  date: string;
  amount: number;
  status: SalaryAdvanceStatus;
  approvedDate?: string;
  dispatchedDate?: string;
};

export type MonthlySalaryAdvance = {
  previousAdvanceBalance: number;
  advanceTakenThisMonth: Record<string, SalaryAdvanceRequest>;
  advanceDeductedThisMonth?: number;
};

export type SalaryBreakdown = {
    basic: number;
    hra: number;
    travelling: number;
}

export type Contribution = {
    enrolled: boolean;
    paidBy: 'Employee' | 'Company';
}

export type EPFDetails = Contribution & { uan?: string };
export type ESICDetails = Contribution & { uhid?: string };

export type EmergencyContact = {
  fullName?: string;
  address?: string;
  contactNumber?: string;
  relationship?: string;
};

export type PreviousEmployment = {
  companyName?: string;
  address?: string;
  title?: string;
  startDate?: string;
  endDate?: string;
};

export type Employee = {
    id: string;
    uid?: string; // Firebase Auth User ID
    // Personal Details
    firstName: string;
    middleName?: string;
    lastName: string;
    locale?: EmployeeLocale;
    employmentType?: EmploymentType;
    dateOfBirth: string; // ISO string
    gender: 'Male' | 'Female' | 'Other';
    maritalStatus?: 'Single' | 'Married' | 'Other' | null;
    bloodGroup?: string | null;
    fatherName?: string | null;
    motherName?: string | null;
    residentialAddress?: string | null;
    photoURL?: string;
    contactNumber?: string | null;
    email?: string;
    // Employment Details
    employeeNumber: string;
    jobTitle: string;
    dateOfJoining: string; // ISO string
    referredBy?: string | null;
    salary?: number;
    salaryBreakdown?: Partial<SalaryBreakdown>;
    epf?: Partial<EPFDetails>;
    esic?: Partial<ESICDetails>;
    employeeStatus: EmployeeStatus;
    // Bank Details
    accountHolderName?: string | null;
    bankName?: string | null;
    ifscCode?: string | null;
    accountNumber?: string | null;
    // Salary Advance
    salaryAdvance?: Record<string, MonthlySalaryAdvance>;
    // Identification Proof
    idProofs: IdProofDocument[];
    // Emergency Contact
    emergencyContact?: EmergencyContact | null;
    // Previous Employment
    previousEmployment?: PreviousEmployment[] | null;
    // System fields
    createdAt: string;
    updatedAt: string;
};

export type AttendanceStatus = 'Present' | 'Absent' | null;

export type AttendanceRecord = {
    status: AttendanceStatus;
    overtimeHours: number;
};

export type ReportChemicalUsage = {
    id: string;
    chemicalName: string;
    weight: number;
}

export type ProductionReportEntry = {
    id: string; // This will be the same as the planId for easy mapping
    planId: string; // ID of the DryerPlanEntry, PressPlanEntry, etc.
    // For Press/Packing/Kettle
    producedQty: number; // for dryer/press/packing it's pcs, for kettle it's kgs
    // For Press/Packing
    boardType?: string;
    thickness?: number;
    size?: string;
    bGradeQty?: number;
    // For Dryer
    paperUsed?: number;
    paperWastage?: number;
    openingWeight?: number;
    closingWeight?: number;
    // For Kettle
    batchWeight?: number;
    chemicalsUsed?: ReportChemicalUsage[];
    phValue?: number;
    waterTolerance?: number;
    flowTime?: number;
    // Common
    notes?: string;
    readyBoardStockId?: string; // ID of the created ready board stock item for this specific order item
    excessQuantity?: number;
    excessStockId?: string;
    planEntry?: Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
}

export type BankDetails = {
    accountHolderName?: string;
    bankName?: string;
    ifscCode?: string;
    accountNumber?: string;
};

export type PendingPayment = {
    id: string;
    dispatchDate: string;
    amount: number;
    status: 'Pending' | 'Approved' | 'Paid';
};

export type Vehicle = {
    vehicleNumber: string; // This will be the key/ID
    vehicleType: "Truck" | "DI";
    permittedWeight?: number;
    ownerType: "Transport" | "Individual";
    ownerName: string;
    ownerContactNumber?: string;
    ownerBankDetails?: BankDetails;
    pendingPayments?: Record<string, PendingPayment>; // { dispatchId: paymentDetails }
    createdAt: string;
    updatedAt: string;
};


export type DispatchPlanItem = {
    orderId: string;
    customerName: string;
    item: OrderItem;
}

export type Attachment = {
  name: string;
  url: string;
};

export type DispatchStatus = 'Planned for Dispatch' | 'Dispatched';

export type DispatchPlan = {
    id: string;
    dispatchDate: string; // YYYY-MM-DD
    vehicleNumber: string;
    vehicleType: "Truck" | "DI";
    permittedWeight?: number;
    ownerType: "Transport" | "Individual";
    ownerName: string;
    ownerContactNumber?: string;
    ownerBankDetails?: BankDetails;
    items: DispatchPlanItem[];
    createdAt: string;
    status: DispatchStatus;
    loadingSlips?: Attachment[];
    invoices?: Attachment[];
    invoiceNumbers?: string[];
    totalFare?: number;
    advancePaid?: number;
}

export type ContractVendorType = "Firewood" | "Loading/Unloading" | "Water Can";

export type ContractVendor = {
    id: string;
    name: string;
    contactNumber: string;
    address?: string;
    gstNumber?: string;
    vendorType: ContractVendorType;
    bankDetails?: BankDetails;
    createdAt: string;
    updatedAt: string;
}

export type FirewoodPaymentStatus = 'Pending' | 'Approved' | 'Paid';

export type FirewoodSupply = {
    id: string;
    vendorId: string;
    vendorName: string;
    date: string; // YYYY-MM-DD
    totalWeight: number;
    costPerKg: number;
    totalCost: number;
    advancePaid: number;
    pendingPayment: number;
    paymentStatus: FirewoodPaymentStatus;
    createdAt: string;
    slipUrl?: string;
    slipFileName?: string;
};

export type WaterCanPaymentStatus = 'Pending' | 'Approved' | 'Paid';

export type WaterCanSupply = {
    id: string;
    vendorId: string;
    vendorName: string;
    date: string; // YYYY-MM-DD
    totalCans: number;
    costPerCan: number;
    totalCost: number;
    advancePaid: number;
    pendingPayment: number;
    paymentStatus: WaterCanPaymentStatus;
    createdAt: string;
    slipUrl?: string;
    slipFileName?: string;
};

export type LoadingUnloadingPaymentStatus = 'Pending' | 'Approved' | 'Paid';
export type JobType = "Loading" | "Unloading" | "Others";

export type LoadingUnloadingJob = {
    id: string;
    vendorId: string;
    vendorName: string;
    date: string; // YYYY-MM-DD
    jobType: JobType;
    description?: string;
    totalWeight: number;
    costPerMt: number;
    totalCost: number;
    advancePaid: number;
    pendingPayment: number;
    paymentStatus: LoadingUnloadingPaymentStatus;
    createdAt: string;
    slipUrl?: string;
    slipFileName?: string;
};


export type VendorPayment = {
    firewood: Record<string, FirewoodSupply>;
    waterCan: Record<string, WaterCanSupply>;
    loadingUnloading: Record<string, LoadingUnloadingJob>;
}

export type RawBoardItem = {
    id: string;
    boardType: string;
    thickness: number;
    size: string;
    aGradeQuantity: number;
    bGradeQuantity: number;
};

export type RawBoardSupply = {
    id: string;
    receivingDate: string;
    supplier: string;
    supplierInvoiceNumber: string;
    supplierInvoiceDate: string;
    transportName: string;
    vehicleNumber: string;
    arrivalDateTime: string;
    completedDateTime: string;
    items: RawBoardItem[];
    notes?: string;
    reportUrl?: string;
    reportFileName?: string;
    createdAt: string;
    updatedAt: string;
    isApproved?: boolean;
};

export type PaperRollItem = {
    id: string;
    designName: string;
    width: number;
    quantity: number;
}

export type PaperRollSupply = {
    id: string;
    receivingDate: string;
    supplier: string;
    supplierInvoiceNumber: string;
    supplierInvoiceDate: string;
    transportName: string;
    vehicleNumber: string;
    arrivalDateTime: string;
    completedDateTime: string;
    items: PaperRollItem[];
    notes?: string;
    reportUrl?: string;
    reportFileName?: string;
    createdAt: string;
    updatedAt: string;
    isApproved?: boolean;
};

export type ChemicalItem = {
    id: string;
    chemicalName: string;
    quantity: number;
};

export type ChemicalSupply = {
    id: string;
    receivingDate: string;
    supplier: string;
    supplierInvoiceNumber: string;
    supplierInvoiceDate: string;
    transportName: string;
    vehicleNumber: string;
    arrivalDateTime: string;
    completedDateTime: string;
    items: ChemicalItem[];
    notes?: string;
    reportUrl?: string;
    reportFileName?: string;
    createdAt: string;
    updatedAt: string;
    isApproved?: boolean;
};

export type PvcItem = {
  id: string;
  pvcType: string;
  width: number;
  quantity: number;
};

export type PvcSupply = {
  id: string;
  receivingDate: string;
  supplier: string;
  supplierInvoiceNumber: string;
  supplierInvoiceDate: string;
  transportName: string;
  vehicleNumber: string;
  arrivalDateTime: string;
  completedDateTime: string;
  items: PvcItem[];
  notes?: string;
  reportUrl?: string;
  reportFileName?: string;
  createdAt: string;
  updatedAt: string;
  isApproved?: boolean;
};

export type BoardPhoto = {
  id: string;
  designName: string;
  url: string;
  fileName: string;
  uploadedAt: string;
};

export type FulfillInventoryMapping = {
    fulfillmentId: string;
    orderId: string;
    orderItemId: string;
    timestamp: string;
    fulfilledQuantity: number;
    sourceStockItem: ReadyBoardStockItem;
    fulfilledRecordId: string;
    planEntry?: Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
    isExcess?: boolean; // True if this mapping represents an overproduction transfer
};


export type FulfillPaperInventoryMapping = {
    mappingId: string;
    orderId: string;
    orderItemId: string;
    orderItem: OrderItem;
    productionPlanId: string;
    productionPlanDate: string; // YYYY-MM-DD
    machine: 'press1' | 'press2';
    paperAllocations: Record<string, Record<string, number>>; // { designName: { stockKey: qty } }
    createdAt: string; // ISO string
};


export type NotificationType = 'new_order' | 'status_update' | 'license_expiry';

export type Notification = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  orderId?: string;
  documentId?: string; // For licenses/certificates
  createdAt: string;
  read: boolean;
  isCritical?: boolean;
};

export type Certificate = {
  id: string;
  title: string;
  url: string;
  fileName: string;
  uploadedAt: string; // ISO string
  expiresAt?: string; // ISO string, optional
  updatedAt?: string; // ISO string, optional
  slipUrl?: string;
};

export type GoodsReturn = {
  id: string;
  orderId: string;
  customerName: string;
  item: OrderItem;
  returnDate: string; // ISO String
  aGradeQuantity?: number;
  bGradeQuantity?: number;
  slipUrl?: string;
  slipFileName?: string;
};

export type CashExpenseItem = {
    id: string;
    walletId: string;
    description: string;
    amount: number;
    category: string;
};

export type Wallet = {
    id: string;
    name: string;
    balance?: number;
};

export type DailyCashExpense = {
    date: string; // YYYY-MM-DD
    creditItems?: CashExpenseItem[];
    debitItems?: CashExpenseItem[];
    slipUrl?: string;
    slipFileName?: string;
};

export type CashExpenseTotals = {
    totalCredit: number;
    totalDebit: number;
};

export type VehiclePaymentRequest = {
  id: string;
  date: string;
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: "Truck" | "DI";
  ownerType: "Transport" | "Individual";
  ownerName: string;
  ownerContactNumber?: string;
  ownerBankDetails?: BankDetails;
  totalFare: number;
  advancePaid?: number;
  notes?: string;
  createdAt: string;
};

export type CreditNote = {
    id: string;
    cnDate: string;
    cnNumber: string;
    cnDocumentNumber: string;
    cnPercentage: number;
    cnAmount: number;
};

export type GreenpanelInvoice = {
    id: string;
    invoiceDate: string; // YYYY-MM-DD
    invoiceNumber: string;
    documentNumber: string;
    invoiceAmount: number;
    netPayableAmount: number;
    reportUrl?: string;
    reportFileName?: string;
    createdAt: string;
    updatedAt: string;
    creditNotes?: Record<string, CreditNote>;
};

