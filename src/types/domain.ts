export type Marketplace = "WB" | "Ozon" | "Яндекс Маркет";
export type FulfillmentScheme = "FBO" | "FBS";
export type BatchStatus = "Открыта" | "Уточняется" | "Закрыта";

export interface InventoryRow {
  id: string;
  client: string;
  product: string;
  batch: string;
  receivedAt: string;
  unpacked: number;
  packed: number;
  defect: number;
  shipped: number;
  status: BatchStatus;
}

export interface WorkEntry {
  id: string;
  employee: string;
  action: string;
  product: string;
  marketplace?: Marketplace;
  scheme?: FulfillmentScheme;
  quantity: number;
  rate: number;
  time: string;
}

export interface TaskItem {
  id: string;
  title: string;
  employee: string;
  client: string;
  quantity: number;
  completed: number;
  date: string;
  priority: "Обычный" | "Высокий";
}

export interface Employee {
  id: string;
  name: string;
  role: "Работник" | "Руководитель" | "Владелец";
  shift: "Открыта" | "Закрыта";
  packedToday: number;
  salaryToday: number;
}
