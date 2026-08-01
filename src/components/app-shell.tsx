"use client";

import {
  AlertTriangle, ArrowDownToLine, Banknote, Boxes, Check, ChevronDown,
  CircleGauge, ClipboardCheck, Clock3, Menu, PackageCheck, PackageOpen,
  Plus, Search, Settings, ShieldCheck, Tags, Truck, UserRound, UsersRound,
  Wrench, X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { employees, inventoryRows, recentEntries, tariffs, tasks } from "@/lib/demo-data";
import { oldestAvailableBatch, packFromBatch, rowPhysicalStock, summarizeInventory } from "@/lib/inventory";
import type { InventoryRow, Marketplace, WorkEntry } from "@/types/domain";

type Section = "overview" | "inventory" | "receipts" | "packing" | "defects" | "shipments" | "tasks" | "team" | "tariffs" | "service" | "settings";

const sectionTitles: Record<Section, [string, string]> = {
  overview: ["Обзор склада", "Оперативная картина на 1 августа"],
  inventory: ["Остатки", "Физический товар, партии и состояния"],
  receipts: ["Приёмка", "Черновики и подтверждённые поступления"],
  packing: ["Упаковка", "Операции по партиям и карточкам маркетплейсов"],
  defects: ["Брак", "Брак клиента с привязкой к партии"],
  shipments: ["Отгрузки", "Черновики и подтверждённые поставки"],
  tasks: ["Задания", "Приоритетные задачи работников"],
  team: ["Команда", "Смены, производительность и начисления"],
  tariffs: ["Тарифы", "Оплата за действие и физический товар"],
  service: ["Сервисный режим", "Корректировка остатков без приёмки и зарплаты"],
  settings: ["Настройки", "Роли, справочники и параметры склада"],
};

const navGroups = [
  { label: "Работа", items: [
    ["overview", "Обзор", CircleGauge], ["inventory", "Остатки", Boxes],
    ["receipts", "Приёмка", ArrowDownToLine], ["packing", "Упаковка", PackageCheck],
    ["defects", "Брак", AlertTriangle], ["shipments", "Отгрузки", Truck],
    ["tasks", "Задания", ClipboardCheck],
  ] },
  { label: "Управление", items: [
    ["team", "Команда", UsersRound], ["tariffs", "Тарифы", Banknote],
    ["service", "Сервисный режим", Wrench], ["settings", "Настройки", Settings],
  ] },
] as const;

const number = new Intl.NumberFormat("ru-RU");
const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 });

function StatusPill({ tone = "neutral", children }: { tone?: "green" | "orange" | "red" | "blue" | "neutral"; children: React.ReactNode }) {
  const tones = { green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", orange: "bg-orange-50 text-orange-700 ring-orange-600/15", red: "bg-red-50 text-red-700 ring-red-600/15", blue: "bg-blue-50 text-blue-700 ring-blue-600/15", neutral: "bg-slate-100 text-slate-600 ring-slate-500/10" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

function Card({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.03)] ${className}`}><div className="flex min-h-16 items-center justify-between border-b border-slate-100 px-5"><h2 className="font-semibold tracking-tight text-slate-900">{title}</h2>{aside}</div>{children}</section>;
}

function MetricCard({ label, value, detail, icon: Icon, accent }: { label: string; value: string; detail: string; icon: React.ElementType; accent: string }) {
  return <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.03)]"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-slate-950">{value}</p></div><div className={`grid size-10 place-items-center rounded-xl ${accent}`}><Icon size={19} /></div></div><p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-500"><span className="size-1.5 rounded-full bg-emerald-500" />{detail}</p></div>;
}

export default function AppShell() {
  const [section, setSection] = useState<Section>("overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [packModal, setPackModal] = useState(false);
  const [rows, setRows] = useState<InventoryRow[]>(inventoryRows);
  const [entries, setEntries] = useState<WorkEntry[]>(recentEntries);
  const [toast, setToast] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const summary = useMemo(() => summarizeInventory(rows), [rows]);
  const [title, subtitle] = sectionTitles[section];

  function navigate(next: Section) { setSection(next); setMobileNav(false); }
  function notify(message: string) { setToast(message); window.setTimeout(() => setToast(null), 2600); }
  function addPacking(data: { batchId: string; quantity: number; marketplace: Marketplace; scheme: "FBO" | "FBS"; sku: string }) {
    const row = rows.find((item) => item.id === data.batchId);
    if (!row) return;
    try {
      setRows((current) => packFromBatch(current, data.batchId, data.quantity));
      setEntries((current) => [{ id: crypto.randomUUID(), employee: "Дмитрий", action: "Упаковка", product: row.product, marketplace: data.marketplace, scheme: data.scheme, quantity: data.quantity, rate: row.product === "Вакука 1" ? 12 : 10, time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) }, ...current]);
      setPackModal(false); notify(`Упаковка ${data.quantity} шт. записана`);
    } catch (error) { notify(error instanceof Error ? error.message : "Не удалось сохранить операцию"); }
  }

  return <div className="min-h-screen bg-[#f5f6f8] text-slate-950">
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col bg-[#111827] text-white transition-transform lg:translate-x-0 ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-[76px] items-center gap-3 border-b border-white/8 px-5"><div className="grid size-10 place-items-center rounded-xl bg-orange-500 text-lg font-black shadow-lg shadow-orange-950/25">FF</div><div><p className="text-[17px] font-bold tracking-tight">Fulfillment</p><p className="text-xs text-slate-400">Warehouse system</p></div><button className="ml-auto text-slate-400 lg:hidden" onClick={() => setMobileNav(false)}><X size={20} /></button></div>
      <nav className="flex-1 overflow-y-auto px-3 py-5">{navGroups.map((group) => <div className="mb-6" key={group.label}><p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500">{group.label}</p><div className="space-y-1">{group.items.map(([id, label, Icon]) => { const selected = id === section; return <button key={id} onClick={() => navigate(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${selected ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><Icon size={18} className={selected ? "text-orange-400" : ""} /><span>{label}</span>{id === "tasks" && <span className="ml-auto rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold">3</span>}</button>; })}</div></div>)}</nav>
      <div className="border-t border-white/8 p-4"><div className="flex items-center gap-3"><div className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-sm font-bold">ДБ</div><div><p className="text-sm font-semibold">Дмитрий Бордос</p><p className="text-xs text-slate-500">Владелец</p></div></div></div>
    </aside>
    {mobileNav && <button className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden" onClick={() => setMobileNav(false)} />}
    <main className="min-h-screen lg:pl-[252px]">
      <header className="sticky top-0 z-20 flex h-[76px] items-center gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-7"><button className="grid size-10 place-items-center rounded-xl border border-slate-200 lg:hidden" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="min-w-0 flex-1"><h1 className="truncate text-xl font-bold tracking-tight">{title}</h1><p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p></div><div className="hidden items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 sm:flex"><span className="size-2 rounded-full bg-emerald-500" />Смена открыта · 06:14</div><button className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 sm:flex"><Clock3 size={16} />Закрыть смену</button><button onClick={() => setPackModal(true)} className="flex h-10 items-center gap-2 rounded-xl bg-orange-500 px-3.5 text-sm font-bold text-white shadow-sm shadow-orange-200 hover:bg-orange-600"><Plus size={17} /><span className="hidden sm:inline">Записать работу</span></button></header>
      <div className="mx-auto max-w-[1500px] p-4 sm:p-7">
        {section === "overview" && <Overview summary={summary} rows={rows} entries={entries} onNavigate={navigate} />}
        {section === "inventory" && <Inventory rows={rows} query={query} setQuery={setQuery} />}
        {section === "receipts" && <Receipts notify={notify} />}
        {section === "packing" && <Packing entries={entries} onAdd={() => setPackModal(true)} />}
        {section === "defects" && <Defects rows={rows} notify={notify} />}
        {section === "shipments" && <Shipments notify={notify} />}
        {section === "tasks" && <Tasks notify={notify} />}
        {section === "team" && <Team />}
        {section === "tariffs" && <Tariffs notify={notify} />}
        {section === "service" && <ServiceMode rows={rows} notify={notify} />}
        {section === "settings" && <SettingsView />}
      </div>
    </main>
    {packModal && <PackingModal rows={rows} onClose={() => setPackModal(false)} onSave={addPacking} />}
    {toast && <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white shadow-2xl"><span className="grid size-5 place-items-center rounded-full bg-emerald-500"><Check size={13} strokeWidth={3} /></span>{toast}</div>}
  </div>;
}

function Overview({ summary, rows, entries, onNavigate }: { summary: ReturnType<typeof summarizeInventory>; rows: InventoryRow[]; entries: WorkEntry[]; onNavigate: (section: Section) => void }) {
  return <div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Физически на складе" value={`${number.format(summary.physical)} шт.`} detail="Во всех состояниях" icon={Boxes} accent="bg-blue-50 text-blue-600" /><MetricCard label="Доступно к упаковке" value={`${number.format(summary.unpacked)} шт.`} detail="По 4 активным партиям" icon={PackageOpen} accent="bg-orange-50 text-orange-600" /><MetricCard label="Упаковано на складе" value={`${number.format(summary.packed)} шт.`} detail="Ожидает отгрузки" icon={PackageCheck} accent="bg-emerald-50 text-emerald-600" /><MetricCard label="Начислено за сегодня" value={money.format(entries.reduce((sum, item) => sum + item.quantity * item.rate, 0))} detail="3 сотрудника в смене" icon={Banknote} accent="bg-violet-50 text-violet-600" /></div>
    <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]"><Card title="Остатки по товарам" aside={<button onClick={() => onNavigate("inventory")} className="text-xs font-bold text-orange-600">Все остатки →</button>}><StockTable rows={rows} compact /></Card><Card title="Задания на сегодня" aside={<button onClick={() => onNavigate("tasks")} className="text-xs font-bold text-orange-600">Открыть →</button>}><div className="divide-y divide-slate-100">{tasks.map((task) => { const progress = Math.min(100, Math.round(task.completed / task.quantity * 100)); return <div key={task.id} className="p-5"><div className="flex gap-3"><span className={`mt-1 size-2 shrink-0 rounded-full ${task.priority === "Высокий" ? "bg-orange-500" : "bg-slate-300"}`} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{task.title}</p><p className="mt-1 text-xs text-slate-500">{task.employee} · {task.client}</p><div className="mt-3 flex items-center gap-3"><div className="h-1.5 flex-1 rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${progress}%` }} /></div><span className="text-xs font-bold text-slate-600">{task.completed}/{task.quantity}</span></div></div></div></div>; })}</div></Card></div>
    <Card title="Последние операции" aside={<span className="text-xs text-slate-400">Обновлено сейчас</span>}><ActivityTable entries={entries.slice(0, 6)} /></Card>
  </div>;
}

function StockTable({ rows, compact = false }: { rows: InventoryRow[]; compact?: boolean }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Клиент / товар</th><th className="px-3 py-3">Партия</th><th className="px-3 py-3 text-right">Не упак.</th><th className="px-3 py-3 text-right">Упак.</th><th className="px-3 py-3 text-right">Брак</th>{!compact && <th className="px-3 py-3 text-right">Отгружено</th>}<th className="px-5 py-3 text-right">На складе</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.id} className="hover:bg-slate-50/70"><td className="px-5 py-3.5"><p className="font-semibold">{row.product}</p><p className="text-xs text-slate-500">{row.client}</p></td><td className="px-3 py-3.5"><p className="font-medium">{row.batch}</p><p className="text-xs text-slate-400">{new Date(row.receivedAt).toLocaleDateString("ru-RU")}</p></td><td className="px-3 py-3.5 text-right font-medium">{number.format(row.unpacked)}</td><td className="px-3 py-3.5 text-right font-medium text-emerald-700">{number.format(row.packed)}</td><td className="px-3 py-3.5 text-right font-medium text-red-600">{number.format(row.defect)}</td>{!compact && <td className="px-3 py-3.5 text-right text-slate-500">{number.format(row.shipped)}</td>}<td className="px-5 py-3.5 text-right font-bold">{number.format(rowPhysicalStock(row))}</td></tr>)}</tbody></table></div>;
}

function ActivityTable({ entries }: { entries: WorkEntry[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Время</th><th className="px-3 py-3">Сотрудник</th><th className="px-3 py-3">Действие</th><th className="px-3 py-3">Товар</th><th className="px-3 py-3">Канал</th><th className="px-3 py-3 text-right">Кол-во</th><th className="px-5 py-3 text-right">Начислено</th></tr></thead><tbody className="divide-y divide-slate-100">{entries.map((entry) => <tr key={entry.id} className="hover:bg-slate-50/70"><td className="px-5 py-3.5 text-slate-500">{entry.time}</td><td className="px-3 py-3.5 font-medium">{entry.employee}</td><td className="px-3 py-3.5"><StatusPill tone={entry.action === "Брак" ? "red" : entry.action === "Упаковка" ? "green" : "blue"}>{entry.action}</StatusPill></td><td className="px-3 py-3.5 font-medium">{entry.product}</td><td className="px-3 py-3.5 text-slate-500">{entry.marketplace ? `${entry.marketplace} · ${entry.scheme}` : "—"}</td><td className="px-3 py-3.5 text-right font-semibold">{number.format(entry.quantity)}</td><td className="px-5 py-3.5 text-right font-bold">{money.format(entry.quantity * entry.rate)}</td></tr>)}</tbody></table></div>;
}

function Inventory({ rows, query, setQuery }: { rows: InventoryRow[]; query: string; setQuery: (value: string) => void }) {
  const filtered = rows.filter((row) => `${row.client} ${row.product} ${row.batch}`.toLowerCase().includes(query.toLowerCase()));
  return <Card title="Все остатки" aside={<div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Товар, клиент, партия" className="h-9 w-56 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-orange-400 focus:bg-white" /></div>}><StockTable rows={filtered} /></Card>;
}

function Receipts({ notify }: { notify: (message: string) => void }) {
  const receipts = [
    { id: "PR-018", client: "JUZZA", date: "30.07.2026", items: "Футболка Basic · Партия C", qty: 800, status: "Подтверждена" },
    { id: "PR-019", client: "Юля", date: "01.08.2026", items: "Вакука 2 · Партия А", qty: 1200, status: "Черновик" },
  ];
  return <div className="space-y-5"><div className="flex justify-end"><PrimaryButton onClick={() => notify("Создан новый черновик приёмки")}>Новая приёмка</PrimaryButton></div><Card title="Приёмки"><div className="divide-y divide-slate-100">{receipts.map((receipt) => <div key={receipt.id} className="grid items-center gap-4 p-5 sm:grid-cols-[90px_1fr_140px_120px_120px]"><p className="font-mono text-sm font-bold text-slate-500">{receipt.id}</p><div><p className="font-semibold">{receipt.items}</p><p className="mt-1 text-xs text-slate-500">Клиент: {receipt.client}</p></div><p className="text-sm text-slate-500">{receipt.date}</p><p className="font-bold">{number.format(receipt.qty)} шт.</p><StatusPill tone={receipt.status === "Черновик" ? "orange" : "green"}>{receipt.status}</StatusPill></div>)}</div></Card></div>;
}

function Packing({ entries, onAdd }: { entries: WorkEntry[]; onAdd: () => void }) {
  return <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-orange-500 text-white"><PackageCheck size={19} /></div><div><p className="font-bold">Свободная работа включена</p><p className="text-xs text-slate-600">Можно паковать любой товар; задания руководителя остаются приоритетными.</p></div></div><PrimaryButton orange onClick={onAdd}>Записать упаковку</PrimaryButton></div><Card title="Операции упаковки"><ActivityTable entries={entries.filter((entry) => entry.action === "Упаковка")} /></Card></div>;
}

function Defects({ rows, notify }: { rows: InventoryRow[]; notify: (message: string) => void }) {
  return <div className="grid gap-5 xl:grid-cols-[1fr_320px]"><Card title="Брак по партиям"><div className="divide-y divide-slate-100">{rows.filter((row) => row.defect > 0).map((row) => <div className="flex items-center gap-4 p-5" key={row.id}><div className="grid size-10 place-items-center rounded-xl bg-red-50 text-red-600"><AlertTriangle size={19} /></div><div className="min-w-0 flex-1"><p className="font-semibold">{row.product} · {row.batch}</p><p className="mt-1 text-xs text-slate-500">{row.client} · приехал от клиента</p></div><p className="text-lg font-bold text-red-600">{row.defect} шт.</p></div>)}</div></Card><Card title="Новая запись"><div className="space-y-4 p-5"><Select label="Партия" options={rows.map((row) => `${row.client} · ${row.product} · ${row.batch}`)} /><Input label="Количество" placeholder="0" type="number" /><Input label="Причина" placeholder="Например: пятно" /><button onClick={() => notify("Брак зафиксирован без подтверждения")} className="w-full rounded-xl bg-slate-950 py-3 text-sm font-bold text-white">Зафиксировать брак</button><p className="text-xs leading-5 text-slate-500">Можно исправить до закрытия смены. История изменений сохранится.</p></div></Card></div>;
}

function Shipments({ notify }: { notify: (message: string) => void }) {
  const shipmentRows = [
    { id: "ОТГ-024", client: "Юля", market: "WB", address: "Коледино, Троицкая 20", planned: "02.08.2026", count: 430, status: "Черновик" },
    { id: "ОТГ-023", client: "JUZZA", market: "Ozon", address: "Хоругвино, 35", planned: "01.08.2026", count: 240, status: "Подтверждена" },
  ];
  return <div className="space-y-5"><div className="flex justify-end"><PrimaryButton onClick={() => notify("Создан черновик отгрузки")}>Новая отгрузка</PrimaryButton></div><div className="grid gap-4 lg:grid-cols-2">{shipmentRows.map((shipment) => <div key={shipment.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between"><div><p className="font-mono text-xs font-bold text-slate-400">{shipment.id}</p><h3 className="mt-1 text-lg font-bold">{shipment.client} → {shipment.market}</h3></div><StatusPill tone={shipment.status === "Черновик" ? "orange" : "green"}>{shipment.status}</StatusPill></div><div className="mt-5 grid grid-cols-2 gap-4 text-sm"><div><p className="text-xs text-slate-400">Адрес склада</p><p className="mt-1 font-medium">{shipment.address}</p></div><div><p className="text-xs text-slate-400">Плановая дата</p><p className="mt-1 font-medium">{shipment.planned}</p></div><div><p className="text-xs text-slate-400">Количество</p><p className="mt-1 font-bold">{shipment.count} шт.</p></div></div>{shipment.status === "Черновик" && <button onClick={() => notify("Отгрузка подтверждена, товар списан со склада")} className="mt-5 w-full rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-white">Подтвердить отгрузку</button>}</div>)}</div></div>;
}

function Tasks({ notify }: { notify: (message: string) => void }) {
  return <div className="space-y-5"><div className="flex justify-end"><PrimaryButton onClick={() => notify("Новое задание создано")}>Создать задание</PrimaryButton></div><div className="grid gap-4 xl:grid-cols-3">{tasks.map((task) => { const progress = Math.min(100, Math.round(task.completed / task.quantity * 100)); return <div key={task.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex justify-between"><StatusPill tone={task.priority === "Высокий" ? "orange" : "neutral"}>{task.priority}</StatusPill><span className="text-xs text-slate-400">{task.date}</span></div><h3 className="mt-4 font-bold leading-6">{task.title}</h3><p className="mt-2 text-sm text-slate-500">{task.client} · {task.employee}</p><div className="mt-6 flex justify-between text-xs"><span className="font-semibold text-slate-500">Выполнено</span><span className="font-bold">{progress}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${progress}%` }} /></div><p className="mt-2 text-right text-xs font-semibold text-slate-500">{task.completed} / {task.quantity} шт.</p></div>; })}</div></div>;
}

function Team() {
  return <Card title="Сотрудники"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Сотрудник</th><th className="px-3 py-3">Роль</th><th className="px-3 py-3">Смена</th><th className="px-3 py-3 text-right">Сделано</th><th className="px-5 py-3 text-right">Начислено</th></tr></thead><tbody className="divide-y divide-slate-100">{employees.map((employee) => <tr key={employee.id}><td className="px-5 py-4"><div className="flex items-center gap-3"><div className="grid size-9 place-items-center rounded-full bg-slate-100 font-bold text-slate-600">{employee.name.split(" ").map((part) => part[0]).join("")}</div><p className="font-semibold">{employee.name}</p></div></td><td className="px-3 py-4 text-slate-600">{employee.role}</td><td className="px-3 py-4"><StatusPill tone={employee.shift === "Открыта" ? "green" : "neutral"}>{employee.shift}</StatusPill></td><td className="px-3 py-4 text-right font-semibold">{number.format(employee.packedToday)} шт.</td><td className="px-5 py-4 text-right font-bold">{money.format(employee.salaryToday)}</td></tr>)}</tbody></table></div></Card>;
}

function Tariffs({ notify }: { notify: (message: string) => void }) {
  return <div className="grid gap-5 xl:grid-cols-[1fr_340px]"><Card title="Действующие тарифы"><div className="divide-y divide-slate-100">{tariffs.map((tariff, index) => <div key={`${tariff.action}-${tariff.product}`} className="grid items-center gap-3 p-5 sm:grid-cols-[1fr_1fr_120px]"><div><p className="font-semibold">{tariff.action}</p><p className="mt-1 text-xs text-slate-400">Оплата за 1 штуку</p></div><p className="text-sm text-slate-600">{tariff.product}</p><div className="flex items-center justify-end gap-2"><input defaultValue={tariff.price} aria-label={`Тариф ${index + 1}`} className="h-9 w-20 rounded-lg border border-slate-200 text-center font-bold outline-none focus:border-orange-400" /><span className="text-sm text-slate-500">₽</span></div></div>)}</div></Card><Card title="Правило расчёта"><div className="p-5"><div className="grid size-11 place-items-center rounded-xl bg-violet-50 text-violet-600"><Banknote size={20} /></div><p className="mt-4 text-sm font-semibold">Снимок тарифа сохраняется</p><p className="mt-2 text-sm leading-6 text-slate-500">После изменения цены прошлые операции и зарплата не пересчитаются.</p><button onClick={() => notify("Тарифы сохранены")} className="mt-5 w-full rounded-xl bg-slate-950 py-3 text-sm font-bold text-white">Сохранить тарифы</button></div></Card></div>;
}

function ServiceMode({ rows, notify }: { rows: InventoryRow[]; notify: (message: string) => void }) {
  return <div className="grid gap-5 xl:grid-cols-[1fr_360px]"><div className="space-y-5"><div className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><div className="flex gap-3"><ShieldCheck className="shrink-0 text-amber-700" /><div><h2 className="font-bold text-amber-950">Техническая корректировка</h2><p className="mt-1 text-sm leading-6 text-amber-800">Не считается приёмкой, не начисляет зарплату и не входит в рабочую отчётность. Изменение остаётся в журнале.</p></div></div></div><Card title="Последние корректировки"><div className="divide-y divide-slate-100">{[["+1 000", "Юля · Вакука 1 · Партия А", "Первоначальное заполнение", "green"], ["−50", "Юля · Вакука 1 · Партия Б", "Фактическая недостача", "red"]].map(([qty, title, reason, tone]) => <div className="flex items-center gap-4 p-5" key={qty}><StatusPill tone={tone as "green" | "red"}>{qty}</StatusPill><div className="flex-1"><p className="font-semibold">{title}</p><p className="mt-1 text-xs text-slate-500">{reason} · Дмитрий</p></div></div>)}</div></Card></div><Card title="Изменить остаток"><div className="space-y-4 p-5"><Select label="Партия" options={rows.map((row) => `${row.client} · ${row.product} · ${row.batch}`)} /><Select label="Состояние" options={["Не упаковано", "Упаковано на складе", "Брак"]} /><div className="grid grid-cols-2 gap-3"><Select label="Операция" options={["Добавить", "Уменьшить"]} /><Input label="Количество" type="number" placeholder="0" /></div><Input label="Причина" placeholder="Обязательный комментарий" /><button onClick={() => notify("Остаток скорректирован, запись добавлена в журнал")} className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-amber-950">Применить</button></div></Card></div>;
}

function SettingsView() {
  const items = [{ icon: UserRound, title: "Роли и доступы", text: "Владелец, руководитель, работник и клиент" }, { icon: Boxes, title: "Клиенты и товары", text: "Физические товары и карточки маркетплейсов" }, { icon: Tags, title: "Справочники", text: "Действия, причины брака и маркетплейсы" }, { icon: ShieldCheck, title: "Журнал изменений", text: "Кто, когда и что изменил в системе" }];
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map((item) => <button key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-lg"><div className="grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-700"><item.icon size={20} /></div><h3 className="mt-5 font-bold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{item.text}</p></button>)}</div>;
}

function PrimaryButton({ children, onClick, orange = false }: { children: React.ReactNode; onClick: () => void; orange?: boolean }) {
  return <button onClick={onClick} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white ${orange ? "bg-orange-500" : "bg-slate-950"}`}><Plus size={17} />{children}</button>;
}

function Input({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><input {...props} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100" /></label>;
}

function Select({ label, options, value, onChange }: { label: string; options: string[]; value?: string; onChange?: (value: string) => void }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><div className="relative"><select value={value} onChange={(event) => onChange?.(event.target.value)} className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-9 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100">{options.map((option) => <option key={option} value={option}>{option}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /></div></label>;
}

function PackingModal({ rows, onClose, onSave }: { rows: InventoryRow[]; onClose: () => void; onSave: (data: { batchId: string; quantity: number; marketplace: Marketplace; scheme: "FBO" | "FBS"; sku: string }) => void }) {
  const products = Array.from(new Set(rows.map((row) => row.product)));
  const [product, setProduct] = useState(products[0]);
  const [batchId, setBatchId] = useState(oldestAvailableBatch(rows, products[0])?.id ?? "");
  const [marketplace, setMarketplace] = useState<Marketplace>("WB");
  const [scheme, setScheme] = useState<"FBO" | "FBS">("FBO");
  const [sku, setSku] = useState("Вакука1_дубль");
  const [quantity, setQuantity] = useState("100");
  const availableBatches = rows.filter((row) => row.product === product && row.unpacked > 0);
  const selectedBatch = rows.find((row) => row.id === batchId);
  function changeProduct(next: string) { setProduct(next); setBatchId(oldestAvailableBatch(rows, next)?.id ?? ""); }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"><div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-100 px-6 py-5"><div><h2 className="text-lg font-bold">Записать упаковку</h2><p className="mt-1 text-xs text-slate-500">Операция попадёт в смену и зарплату</p></div><button onClick={onClose} className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-500"><X size={18} /></button></div><div className="space-y-4 p-6"><Select label="Физический товар" options={products} value={product} onChange={changeProduct} /><Select label="Партия" options={availableBatches.map((row) => row.id)} value={batchId} onChange={setBatchId} />{selectedBatch && <div className="flex items-center justify-between rounded-xl bg-blue-50 px-3 py-2.5 text-xs text-blue-800"><span>Старая партия предложена первой</span><strong>{selectedBatch.batch} · {selectedBatch.unpacked} шт.</strong></div>}<div className="grid grid-cols-2 gap-3"><Select label="Маркетплейс" options={["WB", "Ozon", "Яндекс Маркет"]} value={marketplace} onChange={(value) => setMarketplace(value as Marketplace)} /><Select label="Способ отгрузки" options={["FBO", "FBS"]} value={scheme} onChange={(value) => setScheme(value as "FBO" | "FBS")} /></div><Input label="Артикул карточки" value={sku} onChange={(event) => setSku(event.target.value)} /><Input label="Количество, шт." type="number" min="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /><div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><div className="flex justify-between text-slate-500"><span>Тариф</span><span>12 ₽ / шт.</span></div><div className="mt-2 flex justify-between font-bold"><span>Начисление</span><span>{money.format((Number(quantity) || 0) * 12)}</span></div></div><button onClick={() => onSave({ batchId, quantity: Number(quantity), marketplace, scheme, sku })} className="w-full rounded-xl bg-orange-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-200">Сохранить операцию</button></div></div></div>;
}
