import type { Employee, InventoryRow, TaskItem, WorkEntry } from "@/types/domain";

export const inventoryRows: InventoryRow[] = [
  {
    id: "batch-a-vakuka",
    client: "Юля",
    product: "Вакука 1",
    batch: "Партия А",
    receivedAt: "2026-07-20",
    unpacked: 420,
    packed: 280,
    defect: 8,
    shipped: 292,
    status: "Открыта",
  },
  {
    id: "batch-b-vakuka",
    client: "Юля",
    product: "Вакука 1",
    batch: "Партия Б",
    receivedAt: "2026-07-25",
    unpacked: 782,
    packed: 150,
    defect: 18,
    shipped: 0,
    status: "Уточняется",
  },
  {
    id: "batch-a-cup",
    client: "Артём",
    product: "Термокружка",
    batch: "Партия А",
    receivedAt: "2026-07-27",
    unpacked: 315,
    packed: 80,
    defect: 5,
    shipped: 100,
    status: "Открыта",
  },
  {
    id: "batch-c-shirt",
    client: "JUZZA",
    product: "Футболка Basic",
    batch: "Партия C",
    receivedAt: "2026-07-30",
    unpacked: 560,
    packed: 240,
    defect: 0,
    shipped: 0,
    status: "Открыта",
  },
];

export const recentEntries: WorkEntry[] = [
  { id: "1", employee: "Иван", action: "Упаковка", product: "Вакука 1", marketplace: "WB", scheme: "FBO", quantity: 150, rate: 12, time: "15:42" },
  { id: "2", employee: "Мария", action: "Маркировка", product: "Футболка Basic", marketplace: "Ozon", scheme: "FBS", quantity: 240, rate: 4, time: "14:58" },
  { id: "3", employee: "Денис", action: "Приёмка", product: "Термокружка", quantity: 500, rate: 3, time: "13:20" },
  { id: "4", employee: "Иван", action: "Брак", product: "Вакука 1", quantity: 18, rate: 1, time: "12:47" },
];

export const tasks: TaskItem[] = [
  { id: "1", title: "Упаковать Вакука 1 · WB · FBO", employee: "Иван", client: "Юля", quantity: 500, completed: 320, date: "Сегодня", priority: "Высокий" },
  { id: "2", title: "Маркировка футболок · Ozon · FBS", employee: "Мария", client: "JUZZA", quantity: 400, completed: 240, date: "Сегодня", priority: "Обычный" },
  { id: "3", title: "Пересчитать партию Б", employee: "Денис", client: "Юля", quantity: 950, completed: 950, date: "Сегодня", priority: "Обычный" },
];

export const employees: Employee[] = [
  { id: "1", name: "Иван Петров", role: "Работник", shift: "Открыта", packedToday: 470, salaryToday: 5640 },
  { id: "2", name: "Мария Соколова", role: "Работник", shift: "Открыта", packedToday: 240, salaryToday: 960 },
  { id: "3", name: "Денис Орлов", role: "Руководитель", shift: "Открыта", packedToday: 500, salaryToday: 1500 },
  { id: "4", name: "Анна Лебедева", role: "Работник", shift: "Закрыта", packedToday: 0, salaryToday: 0 },
];

export const tariffs = [
  { action: "Упаковка", product: "Вакука 1", price: 12 },
  { action: "Упаковка", product: "Термокружка", price: 15 },
  { action: "Упаковка", product: "Футболка Basic", price: 10 },
  { action: "Маркировка", product: "Футболка Basic", price: 4 },
  { action: "Приёмка", product: "Любой товар", price: 3 },
  { action: "Фиксация брака", product: "Любой товар", price: 1 },
];
