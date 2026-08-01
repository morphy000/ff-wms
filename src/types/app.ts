export type AppRole = "owner" | "manager" | "worker" | "client";
export type MarketplaceCode = "wb" | "ozon" | "yandex_market";
export type FulfillmentScheme = "fbo" | "fbs";
export type DocumentStatus = "draft" | "confirmed" | "cancelled";

export interface ProfileDTO {
  id: string;
  name: string;
  role: AppRole;
  clientId: string | null;
  active: boolean;
}

export interface ClientDTO {
  id: string;
  name: string;
  active: boolean;
}

export interface ProductDTO {
  id: string;
  name: string;
  active: boolean;
}

export interface ClientProductDTO {
  id: string;
  clientId: string;
  productId: string;
  clientName: string;
  productName: string;
  displayName: string;
  active: boolean;
}

export interface ListingDTO {
  id: string;
  clientProductId: string;
  marketplace: MarketplaceCode;
  article: string;
  label: string | null;
  active: boolean;
}

export interface InventoryDTO {
  batchId: string;
  clientProductId: string;
  clientId: string;
  productId: string;
  clientName: string;
  productName: string;
  batchCode: string;
  receivedOn: string;
  status: "open" | "reconciling" | "closed";
  expectedQuantity: number | null;
  confirmedQuantity: number | null;
  variance: number | null;
  unpacked: number;
  packed: number;
  defect: number;
  shipped: number;
  physical: number;
}

export interface ShiftDTO {
  id: string;
  workerId: string;
  openedAt: string;
  closedAt: string | null;
  forcedClosedBy: string | null;
}

export interface ActivityTypeDTO {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

export interface TariffDTO {
  id: string;
  activityTypeId: string;
  activityName: string;
  productId: string | null;
  productName: string;
  price: number;
  effectiveFrom: string;
}

export interface WorkLogDTO {
  id: string;
  sourceType: "packing" | "defect" | "work";
  workerId: string;
  workerName: string;
  action: string;
  productName: string;
  quantity: number;
  rate: number;
  amount: number;
  marketplace: MarketplaceCode | null;
  scheme: FulfillmentScheme | null;
  createdAt: string;
}

export interface TaskDTO {
  id: string;
  workerId: string;
  workerName: string;
  clientProductId: string | null;
  productName: string;
  batchId: string | null;
  listingId: string | null;
  scheme: FulfillmentScheme | null;
  plannedQuantity: number | null;
  completedQuantity: number;
  dueOn: string;
  priority: number;
  status: "planned" | "in_progress" | "done" | "cancelled";
  comment: string | null;
}

export interface ReceiptDTO {
  id: string;
  clientId: string;
  clientName: string;
  status: DocumentStatus;
  receivedOn: string;
  quantity: number;
  lineCount: number;
  note: string | null;
  attachments: Array<{ name: string; url: string }>;
  createdAt: string;
}

export interface ShipmentDTO {
  id: string;
  clientId: string;
  clientName: string;
  marketplace: MarketplaceCode;
  status: DocumentStatus;
  address: string;
  plannedOn: string;
  shippedAt: string | null;
  quantity: number;
  lineCount: number;
  createdAt: string;
}

export interface ServiceAdjustmentDTO {
  id: string;
  batchId: string;
  bucket: "unpacked" | "packed" | "defect";
  delta: number;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface AuditDTO {
  id: number;
  tableName: string;
  recordId: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  actorId: string | null;
  actorName: string;
  createdAt: string;
}

export interface DashboardData {
  mode: "demo" | "live";
  profile: ProfileDTO;
  clients: ClientDTO[];
  products: ProductDTO[];
  clientProducts: ClientProductDTO[];
  listings: ListingDTO[];
  inventory: InventoryDTO[];
  profiles: ProfileDTO[];
  shifts: ShiftDTO[];
  activities: ActivityTypeDTO[];
  tariffs: TariffDTO[];
  workLogs: WorkLogDTO[];
  tasks: TaskDTO[];
  receipts: ReceiptDTO[];
  shipments: ShipmentDTO[];
  serviceAdjustments: ServiceAdjustmentDTO[];
  audit: AuditDTO[];
}

export interface ActionResult {
  ok: boolean;
  message: string;
}
