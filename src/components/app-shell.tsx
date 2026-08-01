"use client";

import {
  AlertTriangle, ArrowDownToLine, Banknote, Boxes, Check, CircleGauge,
  ClipboardCheck, Clock3, LogOut, Menu, PackageCheck, PackageOpen, Search,
  Settings, ShieldCheck, Truck, UsersRound, Wrench, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient as createBrowserSupabase } from "@/lib/supabase/client";
import {
  cancelReceipt, cancelShipment, closeShift, confirmReceipt, confirmShipment,
  createClientRecord, createDefect, createListing, createPacking, createProductRecord,
  createReceipt, createServiceAdjustment, createShipment, createTask, createUserProfile,
  createWorkEntry, forceCloseShift, linkClientProduct, openShift, replaceTariff, signOut,
  updateOwnWorkLog, requestBatchReconciliation, confirmBatchClose,
} from "@/app/actions";
import { ActionButton, Card, EmptyState, SelectInput, StatusPill, TextArea, TextInput } from "@/components/dashboard-ui";
import type {
  ActionResult, AppRole, DashboardData, DocumentStatus, FulfillmentScheme,
  InventoryDTO, MarketplaceCode,
} from "@/types/app";

type Section = "overview" | "inventory" | "receipts" | "packing" | "defects" | "shipments" | "tasks" | "team" | "tariffs" | "service" | "settings";
type Execute = (promise: Promise<ActionResult>, after?: () => void) => void;

const number = new Intl.NumberFormat("ru-RU");
const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 });
const today = new Date().toISOString().slice(0, 10);

const sectionTitles: Record<Section, [string, string]> = {
  overview: ["Обзор склада", "Текущая картина по остаткам и работе"],
  inventory: ["Остатки", "Физический товар, партии и состояния"],
  receipts: ["Приёмка", "Черновики и подтверждённые поступления"],
  packing: ["Работа", "Упаковка и другие оплачиваемые действия"],
  defects: ["Брак", "Брак клиента с обязательной привязкой к партии"],
  shipments: ["Отгрузки", "Черновики и фактическое списание со склада"],
  tasks: ["Задания", "Приоритетные, но не блокирующие задачи"],
  team: ["Команда", "Смены, производительность и начисления"],
  tariffs: ["Тарифы", "Цена за действие и физический товар"],
  service: ["Сервисный режим", "Корректировки без приёмки и зарплаты"],
  settings: ["Настройки", "Клиенты, товары, карточки, аккаунты и аудит"],
};

const navItems: Array<[Section, string, React.ElementType, AppRole[]]> = [
  ["overview", "Обзор", CircleGauge, ["owner", "manager", "worker", "client"]],
  ["inventory", "Остатки", Boxes, ["owner", "manager", "worker", "client"]],
  ["receipts", "Приёмка", ArrowDownToLine, ["owner", "manager"]],
  ["packing", "Работа", PackageCheck, ["owner", "manager", "worker"]],
  ["defects", "Брак", AlertTriangle, ["owner", "manager", "worker"]],
  ["shipments", "Отгрузки", Truck, ["owner", "manager"]],
  ["tasks", "Задания", ClipboardCheck, ["owner", "manager", "worker"]],
  ["team", "Команда", UsersRound, ["owner", "manager", "worker"]],
  ["tariffs", "Тарифы", Banknote, ["owner", "manager"]],
  ["service", "Сервисный режим", Wrench, ["owner", "manager"]],
  ["settings", "Настройки", Settings, ["owner", "manager"]],
];

export default function AppShell({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [section, setSection] = useState<Section>(data.profile.role === "client" ? "inventory" : "overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [title, subtitle] = sectionTitles[section];
  const activeShift = data.shifts.find((shift) => shift.workerId === data.profile.id && !shift.closedAt);
  const allowedNav = navItems.filter(([, , , roles]) => roles.includes(data.profile.role));

  function execute(promise: Promise<ActionResult>, after?: () => void) {
    startTransition(async () => {
      try {
        const result = await promise;
        setToast(result);
        if (result.ok) {
          after?.();
          router.refresh();
        }
      } catch (error) {
        setToast({ ok: false, message: error instanceof Error ? error.message : "Не удалось выполнить действие" });
      }
      window.setTimeout(() => setToast(null), 4500);
    });
  }

  function navigate(next: Section) {
    setSection(next);
    setMobileNav(false);
  }

  return <div className="min-h-screen bg-[#f5f6f8] text-slate-950">
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col bg-[#111827] text-white transition-transform lg:translate-x-0 ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-5">
        <div className="grid size-10 place-items-center rounded-xl bg-orange-500 text-lg font-black">FF</div>
        <div><p className="text-[17px] font-bold">Fulfillment</p><p className="text-xs text-slate-400">Warehouse system</p></div>
        <button aria-label="Закрыть меню" className="ml-auto text-slate-400 lg:hidden" onClick={() => setMobileNav(false)}><X size={20} /></button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500">Разделы</p>
        <div className="space-y-1">{allowedNav.map(([id, label, Icon]) => <button key={id} onClick={() => navigate(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${section === id ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>
          <Icon size={18} className={section === id ? "text-orange-400" : ""} />{label}
        </button>)}</div>
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3"><div className="grid size-9 place-items-center rounded-full bg-orange-500 text-sm font-bold">{initials(data.profile.name)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{data.profile.name}</p><p className="text-xs text-slate-500">{roleLabel(data.profile.role)}</p></div></div>
        <button onClick={() => execute(signOut(), () => router.replace("/login"))} className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white"><LogOut size={15} />Выйти</button>
      </div>
    </aside>
    {mobileNav && <button aria-label="Закрыть меню" className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden" onClick={() => setMobileNav(false)} />}
    <main className="min-h-screen lg:pl-[252px]">
      <header className="sticky top-0 z-20 flex min-h-[76px] items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-7">
        <button aria-label="Открыть меню" className="grid size-10 place-items-center rounded-xl border border-slate-200 lg:hidden" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
        <div className="min-w-0 flex-1"><h1 className="truncate text-xl font-bold tracking-tight">{title}</h1><p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p></div>
        {data.mode === "demo" && <StatusPill tone="orange">Демо-режим</StatusPill>}
        {data.profile.role !== "client" && <>
          <div className={`hidden items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold sm:flex ${activeShift ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}><span className={`size-2 rounded-full ${activeShift ? "bg-emerald-500" : "bg-slate-400"}`} />{activeShift ? `Смена с ${formatTime(activeShift.openedAt)}` : "Смена закрыта"}</div>
          <ActionButton loading={pending} icon={false} variant={activeShift ? "light" : "orange"} onClick={() => execute(activeShift ? closeShift() : openShift())}><Clock3 size={16} />{activeShift ? "Закрыть смену" : "Открыть смену"}</ActionButton>
        </>}
      </header>
      <div className="mx-auto max-w-[1500px] p-4 sm:p-7">
        {section === "overview" && <Overview data={data} navigate={navigate} />}
        {section === "inventory" && <InventorySection data={data} pending={pending} execute={execute} />}
        {section === "receipts" && <ReceiptsSection data={data} pending={pending} execute={execute} />}
        {section === "packing" && <WorkSection data={data} pending={pending} execute={execute} />}
        {section === "defects" && <DefectsSection data={data} pending={pending} execute={execute} />}
        {section === "shipments" && <ShipmentsSection data={data} pending={pending} execute={execute} />}
        {section === "tasks" && <TasksSection data={data} pending={pending} execute={execute} />}
        {section === "team" && <TeamSection data={data} pending={pending} execute={execute} />}
        {section === "tariffs" && <TariffsSection data={data} pending={pending} execute={execute} />}
        {section === "service" && <ServiceSection data={data} pending={pending} execute={execute} />}
        {section === "settings" && <SettingsSection data={data} pending={pending} execute={execute} />}
      </div>
    </main>
    {toast && <div role="status" className={`fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-2xl ${toast.ok ? "bg-slate-950" : "bg-red-700"}`}><span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${toast.ok ? "bg-emerald-500" : "bg-red-500"}`}>{toast.ok ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}</span>{toast.message}</div>}
  </div>;
}

function Overview({ data, navigate }: { data: DashboardData; navigate: (section: Section) => void }) {
  const summary = summarize(data.inventory);
  const visibleLogs = data.profile.role === "worker" ? data.workLogs.filter((item) => item.workerId === data.profile.id) : data.workLogs;
  const salary = visibleLogs.reduce((sum, item) => sum + item.amount, 0);
  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Физически на складе" value={`${number.format(summary.physical)} шт.`} detail="Не упаковано + упаковано + брак" icon={Boxes} tone="bg-blue-50 text-blue-600" />
      <Metric label="Доступно к упаковке" value={`${number.format(summary.unpacked)} шт.`} detail="По всем открытым партиям" icon={PackageOpen} tone="bg-orange-50 text-orange-600" />
      <Metric label="Упаковано на складе" value={`${number.format(summary.packed)} шт.`} detail="Ещё физически находится на складе" icon={PackageCheck} tone="bg-emerald-50 text-emerald-600" />
      <Metric label={data.profile.role === "worker" ? "Моё начисление" : "Начислено по записям"} value={money.format(salary)} detail="Тариф сохранён в каждой операции" icon={Banknote} tone="bg-violet-50 text-violet-600" />
    </div>
    {data.profile.role !== "client" && <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
      <Card title="Последние операции" aside={<button onClick={() => navigate("packing")} className="text-xs font-bold text-orange-600">Открыть →</button>}><WorkTable logs={visibleLogs.slice(0, 7)} /></Card>
      <Card title="Актуальные задания" aside={<button onClick={() => navigate("tasks")} className="text-xs font-bold text-orange-600">Все задания →</button>}><TaskList tasks={data.tasks.slice(0, 5)} /></Card>
    </div>}
  </div>;
}

function Metric({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: React.ElementType; tone: string }) {
  return <div className="rounded-2xl border border-slate-200/80 bg-white p-5"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold tracking-[-.04em]">{value}</p></div><div className={`grid size-10 place-items-center rounded-xl ${tone}`}><Icon size={19} /></div></div><p className="mt-4 text-xs text-slate-500">{detail}</p></div>;
}

function InventorySection({ data, pending, execute }: SectionProps) {
  const [query, setQuery] = useState("");
  const filtered = data.inventory.filter((item) => `${item.clientName} ${item.productName} ${item.batchCode}`.toLowerCase().includes(query.toLowerCase()));
  return <Card title={data.profile.role === "client" ? "Мои остатки" : "Все остатки"} aside={<div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Клиент, товар, партия" className="h-9 w-56 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-orange-400" /></div>}>
    <InventoryTable rows={filtered} clientView={data.profile.role === "client"} role={data.profile.role} pending={pending} execute={execute} />
  </Card>;
}

function InventoryTable({ rows, clientView = false, role, pending = false, execute }: {
  rows: InventoryDTO[]; clientView?: boolean; role?: AppRole; pending?: boolean; execute?: Execute;
}) {
  if (!rows.length) return <EmptyState>Остатков пока нет.</EmptyState>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[940px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Клиент / товар</th>{!clientView && <th className="px-3 py-3">Партия</th>}<th className="px-3 py-3 text-right">Не упак.</th><th className="px-3 py-3 text-right">Упак.</th><th className="px-3 py-3 text-right">Брак</th>{!clientView && <th className="px-3 py-3 text-right">Отгружено</th>}<th className="px-5 py-3 text-right">Физически</th>{!clientView && <th className="px-5 py-3">Сверка</th>}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.batchId} className="hover:bg-slate-50"><td className="px-5 py-3.5"><p className="font-semibold">{row.productName}</p><p className="text-xs text-slate-500">{clientView ? "Общий остаток" : row.clientName}</p></td>{!clientView && <td className="px-3 py-3.5"><p className="font-medium">{row.batchCode}</p><p className="text-xs text-slate-400">{formatDate(row.receivedOn)}</p></td>}<td className="px-3 py-3.5 text-right font-medium">{number.format(row.unpacked)}</td><td className="px-3 py-3.5 text-right font-medium text-emerald-700">{number.format(row.packed)}</td><td className="px-3 py-3.5 text-right font-medium text-red-600">{number.format(row.defect)}</td>{!clientView && <td className="px-3 py-3.5 text-right text-slate-500">{number.format(row.shipped)}</td>}<td className="px-5 py-3.5 text-right font-bold">{number.format(row.physical)}</td>{!clientView && <td className="px-5 py-3.5">{role && execute && <BatchControl row={row} role={role} pending={pending} execute={execute} />}</td>}</tr>)}</tbody></table></div>;
}

function BatchControl({ row, role, pending, execute }: { row: InventoryDTO; role: AppRole; pending: boolean; execute: Execute }) {
  const [confirmed, setConfirmed] = useState(String(row.confirmedQuantity ?? row.packed + row.defect + row.shipped));
  if (row.status === "closed") return <StatusPill tone="neutral">Закрыта · Δ {row.variance ?? 0}</StatusPill>;
  if (row.status === "reconciling") {
    if (role === "worker") return <div><StatusPill tone="orange">На сверке</StatusPill><p className="mt-1 text-xs text-slate-400">Δ {row.variance ?? 0}</p></div>;
    return <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); execute(confirmBatchClose(row.batchId, Number(confirmed))); }}><input aria-label="Подтверждённое количество партии" type="number" min="0" value={confirmed} onChange={(event) => setConfirmed(event.target.value)} className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-right" /><ActionButton type="submit" loading={pending} icon={false} variant="orange">Закрыть</ActionButton></form>;
  }
  return <ActionButton loading={pending} disabled={row.unpacked !== 0} icon={false} variant="light" onClick={() => execute(requestBatchReconciliation(row.batchId))}>{row.unpacked === 0 ? "Партия закончилась" : `Осталось ${row.unpacked}`}</ActionButton>;
}

function WorkSection({ data, pending, execute }: SectionProps) {
  const available = data.inventory.filter((item) => item.unpacked > 0 && item.status !== "closed");
  const [batchId, setBatchId] = useState(available[0]?.batchId ?? "");
  const batch = data.inventory.find((item) => item.batchId === batchId);
  const listingOptions = data.listings.filter((item) => item.clientProductId === batch?.clientProductId && item.active);
  const [listingId, setListingId] = useState(listingOptions[0]?.id ?? "");
  const [scheme, setScheme] = useState<FulfillmentScheme>("fbo");
  const [quantity, setQuantity] = useState("1");
  const [taskId, setTaskId] = useState("");
  const genericActivities = data.activities.filter((item) => item.active && !["packing", "defect", "receipt"].includes(item.code));
  const [activityId, setActivityId] = useState(genericActivities[0]?.id ?? "");
  const [genericProduct, setGenericProduct] = useState(data.clientProducts[0]?.id ?? "");
  const [genericQuantity, setGenericQuantity] = useState("1");

  function changeBatch(next: string) {
    setBatchId(next);
    const selected = data.inventory.find((item) => item.batchId === next);
    setListingId(data.listings.find((item) => item.clientProductId === selected?.clientProductId)?.id ?? "");
  }

  return <div className="space-y-5">
    <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <Card title="Операции упаковки"><WorkTable logs={data.workLogs.filter((item) => item.action === "Упаковка")} editable={Boolean(data.shifts.find((item) => item.workerId === data.profile.id && !item.closedAt))} currentUserId={data.profile.id} pending={pending} execute={execute} /></Card>
      <Card title="Записать упаковку"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createPacking({ batchId, listingId, scheme, quantity, taskId: taskId || null })); }}>
        <SelectInput label="Партия" required value={batchId} onChange={(event) => changeBatch(event.target.value)}><option value="">Выберите партию</option>{available.map((item) => <option key={item.batchId} value={item.batchId}>{item.clientName} · {item.productName} · {item.batchCode} · {item.unpacked} шт.</option>)}</SelectInput>
        <SelectInput label="Карточка маркетплейса" required value={listingId} onChange={(event) => setListingId(event.target.value)}><option value="">Выберите карточку</option>{listingOptions.map((item) => <option key={item.id} value={item.id}>{marketLabel(item.marketplace)} · {item.article}</option>)}</SelectInput>
        <div className="grid grid-cols-2 gap-3"><SelectInput label="Способ" value={scheme} onChange={(event) => setScheme(event.target.value as FulfillmentScheme)}><option value="fbo">FBO</option><option value="fbs">FBS</option></SelectInput><TextInput label="Количество" type="number" min="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></div>
        <SelectInput label="Задание (необязательно)" value={taskId} onChange={(event) => setTaskId(event.target.value)}><option value="">Без задания</option>{data.tasks.filter((item) => !item.batchId || item.batchId === batchId).map((item) => <option key={item.id} value={item.id}>{item.productName} · {item.plannedQuantity ?? "без лимита"}</option>)}</SelectInput>
        <p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">Самая старая доступная партия стоит первой. Можно вручную выбрать другую.</p>
        <ActionButton type="submit" loading={pending} variant="orange" className="w-full">Сохранить упаковку</ActionButton>
      </form></Card>
    </div>
    {genericActivities.length > 0 && <Card title="Другое оплачиваемое действие"><form className="grid gap-4 p-5 md:grid-cols-4" onSubmit={(event) => { event.preventDefault(); const cp = data.clientProducts.find((item) => item.id === genericProduct); const relatedBatch = data.inventory.find((item) => item.clientProductId === cp?.id); execute(createWorkEntry({ activityTypeId: activityId, clientProductId: genericProduct || null, batchId: relatedBatch?.batchId ?? null, quantity: genericQuantity })); }}>
      <SelectInput label="Действие" required value={activityId} onChange={(event) => setActivityId(event.target.value)}>{genericActivities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>
      <SelectInput label="Товар клиента" required value={genericProduct} onChange={(event) => setGenericProduct(event.target.value)}>{data.clientProducts.map((item) => <option key={item.id} value={item.id}>{item.clientName} · {item.displayName}</option>)}</SelectInput>
      <TextInput label="Количество" type="number" min="1" required value={genericQuantity} onChange={(event) => setGenericQuantity(event.target.value)} />
      <div className="flex items-end"><ActionButton type="submit" loading={pending} className="w-full">Записать работу</ActionButton></div>
    </form></Card>}
    <Card title="Остальные действия"><WorkTable logs={data.workLogs.filter((item) => item.action !== "Упаковка" && item.action !== "Брак")} editable={Boolean(data.shifts.find((item) => item.workerId === data.profile.id && !item.closedAt))} currentUserId={data.profile.id} pending={pending} execute={execute} /></Card>
  </div>;
}

function WorkTable({ logs, editable = false, currentUserId, pending = false, execute }: {
  logs: DashboardData["workLogs"];
  editable?: boolean;
  currentUserId?: string;
  pending?: boolean;
  execute?: Execute;
}) {
  if (!logs.length) return <EmptyState>Рабочих операций пока нет.</EmptyState>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Дата</th><th className="px-3 py-3">Сотрудник</th><th className="px-3 py-3">Действие</th><th className="px-3 py-3">Товар</th><th className="px-3 py-3 text-right">Кол-во</th><th className="px-5 py-3 text-right">Начислено</th>{editable && <th className="px-5 py-3">Исправить</th>}</tr></thead><tbody className="divide-y divide-slate-100">{logs.map((item) => <tr key={`${item.action}-${item.id}`}><td className="px-5 py-3.5 text-slate-500">{formatDateTime(item.createdAt)}</td><td className="px-3 py-3.5 font-medium">{item.workerName}</td><td className="px-3 py-3.5"><StatusPill tone={item.action === "Брак" ? "red" : item.action === "Упаковка" ? "green" : "blue"}>{item.action}</StatusPill></td><td className="px-3 py-3.5"><p className="font-medium">{item.productName}</p>{item.marketplace && <p className="text-xs text-slate-400">{marketLabel(item.marketplace)} · {item.scheme?.toUpperCase()}</p>}</td><td className="px-3 py-3.5 text-right font-semibold">{number.format(item.quantity)}</td><td className="px-5 py-3.5 text-right font-bold">{money.format(item.amount)}</td>{editable && <td className="px-5 py-3.5">{item.workerId === currentUserId && execute ? <EditableQuantity item={item} pending={pending} execute={execute} /> : <span className="text-xs text-slate-400">Только своя запись</span>}</td>}</tr>)}</tbody></table></div>;
}

function EditableQuantity({ item, pending, execute }: {
  item: DashboardData["workLogs"][number]; pending: boolean; execute: Execute;
}) {
  const [value, setValue] = useState(String(item.quantity));
  return <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); execute(updateOwnWorkLog({ id: item.id, sourceType: item.sourceType, quantity: value })); }}><input aria-label="Новое количество" className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-right text-sm" type="number" min="1" value={value} onChange={(event) => setValue(event.target.value)} /><ActionButton type="submit" loading={pending} icon={false} variant="light">OK</ActionButton></form>;
}

function DefectsSection({ data, pending, execute }: SectionProps) {
  const eligible = data.inventory.filter((item) => item.unpacked + item.packed > 0);
  const [batchId, setBatchId] = useState(eligible[0]?.batchId ?? "");
  const [bucket, setBucket] = useState<"unpacked" | "packed">("unpacked");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const defectLogs = data.workLogs.filter((item) => item.action === "Брак");
  return <div className="grid gap-5 xl:grid-cols-[1fr_360px]"><Card title="Зафиксированный брак"><WorkTable logs={defectLogs} editable={Boolean(data.shifts.find((item) => item.workerId === data.profile.id && !item.closedAt))} currentUserId={data.profile.id} pending={pending} execute={execute} /></Card><Card title="Новая запись"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createDefect({ batchId, sourceBucket: bucket, quantity, reason }), () => setReason("")); }}>
    <SelectInput label="Партия" required value={batchId} onChange={(event) => setBatchId(event.target.value)}><option value="">Выберите партию</option>{eligible.map((item) => <option key={item.batchId} value={item.batchId}>{item.clientName} · {item.productName} · {item.batchCode}</option>)}</SelectInput>
    <SelectInput label="Откуда списать" value={bucket} onChange={(event) => setBucket(event.target.value as "unpacked" | "packed")}><option value="unpacked">Не упаковано</option><option value="packed">Упаковано на складе</option></SelectInput>
    <TextInput label="Количество" type="number" min="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} />
    <TextArea label="Причина" required placeholder="Например: приехало с пятном" value={reason} onChange={(event) => setReason(event.target.value)} />
    <ActionButton type="submit" loading={pending} variant="danger" className="w-full">Зафиксировать брак</ActionButton>
    <p className="text-xs leading-5 text-slate-500">Запись можно исправить только до закрытия своей смены. Все изменения остаются в аудите.</p>
  </form></Card></div>;
}

function ReceiptsSection({ data, pending, execute }: SectionProps) {
  const [clientId, setClientId] = useState(data.clients[0]?.id ?? "");
  const availableProducts = data.clientProducts.filter((item) => item.clientId === clientId);
  const [clientProductId, setClientProductId] = useState(availableProducts[0]?.id ?? "");
  const [batchCode, setBatchCode] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [receivedOn, setReceivedOn] = useState(today);
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Array<{ clientProductId: string; batchCode: string; quantity: number }>>([]);
  const [attachment, setAttachment] = useState<File | null>(null);
  function changeClient(next: string) { setClientId(next); setLines([]); setClientProductId(data.clientProducts.find((item) => item.clientId === next)?.id ?? ""); }
  function addLine() {
    const parsedQuantity = Number(quantity);
    if (!clientProductId || !batchCode.trim() || parsedQuantity <= 0) return;
    setLines((current) => [...current, { clientProductId, batchCode: batchCode.trim(), quantity: parsedQuantity }]);
    setBatchCode(""); setQuantity("1");
  }
  async function submitReceipt(): Promise<ActionResult> {
    let uploadedPath: string | null = null;
    const attachments: Array<{ path: string; name: string; type: string; size: number }> = [];
    if (attachment) {
      if (attachment.size > 10_485_760) return { ok: false, message: "Размер вложения не должен превышать 10 МБ" };
      if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(attachment.type)) return { ok: false, message: "Разрешены JPG, PNG, WebP и PDF" };
      const safeName = attachment.name.replace(/[^a-zA-Z0-9._-]+/g, "-");
      uploadedPath = `${data.profile.id}/${crypto.randomUUID()}-${safeName}`;
      const supabase = createBrowserSupabase();
      const uploaded = await supabase.storage.from("receipt-attachments").upload(uploadedPath, attachment, { contentType: attachment.type, upsert: false });
      if (uploaded.error) return { ok: false, message: uploaded.error.message };
      attachments.push({ path: uploadedPath, name: attachment.name, type: attachment.type, size: attachment.size });
    }
    const result = await createReceipt({ clientId, receivedOn, note, lines, attachments });
    if (!result.ok && uploadedPath) {
      await createBrowserSupabase().storage.from("receipt-attachments").remove([uploadedPath]);
    }
    return result;
  }
  return <div className="grid gap-5 xl:grid-cols-[1fr_400px]"><Card title="Приёмки"><DocumentList documents={data.receipts} type="receipt" pending={pending} execute={execute} /></Card><Card title="Новая приёмка"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(submitReceipt(), () => { setLines([]); setNote(""); setAttachment(null); }); }}>
    <SelectInput label="Клиент" required value={clientId} onChange={(event) => changeClient(event.target.value)}><option value="">Выберите клиента</option>{data.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>
    <SelectInput label="Физический товар" required value={clientProductId} onChange={(event) => setClientProductId(event.target.value)}><option value="">Выберите товар</option>{availableProducts.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</SelectInput>
    <div className="grid grid-cols-2 gap-3"><TextInput label="Код партии" value={batchCode} onChange={(event) => setBatchCode(event.target.value)} /><TextInput label="Количество" type="number" min="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></div>
    <ActionButton type="button" icon={false} variant="light" className="w-full" onClick={addLine}>Добавить позицию в приёмку</ActionButton>
    {lines.length > 0 && <div className="space-y-2 rounded-xl bg-slate-50 p-3">{lines.map((line, index) => { const product = data.clientProducts.find((item) => item.id === line.clientProductId); return <div key={`${line.clientProductId}-${line.batchCode}-${index}`} className="flex items-center gap-2 text-xs"><span className="min-w-0 flex-1 truncate"><strong>{product?.displayName}</strong> · {line.batchCode} · {line.quantity} шт.</span><button type="button" className="text-red-600" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Удалить</button></div>; })}</div>}
    <TextInput label="Дата приёмки" type="date" required value={receivedOn} onChange={(event) => setReceivedOn(event.target.value)} />
    <TextArea label="Комментарий" value={note} onChange={(event) => setNote(event.target.value)} />
    <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Фото или PDF (необязательно, до 10 МБ)</span><input key={attachment?.name ?? "empty"} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} className="block w-full rounded-xl border border-slate-200 bg-white p-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold" /></label>
    <ActionButton type="submit" disabled={lines.length === 0} loading={pending} className="w-full">Создать черновик ({lines.length})</ActionButton>
    <p className="text-xs text-slate-500">Товар появится в остатках только после подтверждения черновика.</p>
  </form></Card></div>;
}

function ShipmentsSection({ data, pending, execute }: SectionProps) {
  const [clientId, setClientId] = useState(data.clients[0]?.id ?? "");
  const [marketplace, setMarketplace] = useState<MarketplaceCode>("wb");
  const eligibleBatches = data.inventory.filter((item) => item.clientId === clientId && item.packed > 0);
  const [batchId, setBatchId] = useState(eligibleBatches[0]?.batchId ?? "");
  const batch = data.inventory.find((item) => item.batchId === batchId);
  const eligibleListings = data.listings.filter((item) => item.clientProductId === batch?.clientProductId && item.marketplace === marketplace);
  const [listingId, setListingId] = useState(eligibleListings[0]?.id ?? "");
  const [scheme, setScheme] = useState<FulfillmentScheme>("fbo");
  const [quantity, setQuantity] = useState("1");
  const [address, setAddress] = useState("");
  const [plannedOn, setPlannedOn] = useState(today);
  const [lines, setLines] = useState<Array<{ batchId: string; listingId: string; scheme: FulfillmentScheme; quantity: number }>>([]);
  function resetLine(nextClient: string, nextMarket: MarketplaceCode) {
    const nextBatch = data.inventory.find((item) => item.clientId === nextClient && item.packed > 0);
    setBatchId(nextBatch?.batchId ?? "");
    setListingId(data.listings.find((item) => item.clientProductId === nextBatch?.clientProductId && item.marketplace === nextMarket)?.id ?? "");
  }
  function changeBatch(next: string) {
    setBatchId(next);
    const selected = data.inventory.find((item) => item.batchId === next);
    setListingId(data.listings.find((item) => item.clientProductId === selected?.clientProductId && item.marketplace === marketplace)?.id ?? "");
  }
  function addLine() {
    const parsedQuantity = Number(quantity);
    if (!batchId || !listingId || parsedQuantity <= 0) return;
    setLines((current) => [...current, { batchId, listingId, scheme, quantity: parsedQuantity }]);
    setQuantity("1");
  }
  function changeShipmentScope(nextClient: string, nextMarket: MarketplaceCode) {
    setLines([]);
    resetLine(nextClient, nextMarket);
  }
  return <div className="grid gap-5 xl:grid-cols-[1fr_410px]"><Card title="Отгрузки"><DocumentList documents={data.shipments} type="shipment" pending={pending} execute={execute} /></Card><Card title="Новая отгрузка"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createShipment({ clientId, marketplace, address, plannedOn, lines }), () => { setAddress(""); setLines([]); }); }}>
    <div className="grid grid-cols-2 gap-3"><SelectInput label="Клиент" value={clientId} onChange={(event) => { setClientId(event.target.value); changeShipmentScope(event.target.value, marketplace); }}>{data.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput><SelectInput label="Маркетплейс" value={marketplace} onChange={(event) => { const next = event.target.value as MarketplaceCode; setMarketplace(next); changeShipmentScope(clientId, next); }}><option value="wb">WB</option><option value="ozon">Ozon</option><option value="yandex_market">Яндекс Маркет</option></SelectInput></div>
    <SelectInput label="Партия с упакованным товаром" required value={batchId} onChange={(event) => changeBatch(event.target.value)}><option value="">Выберите партию</option>{eligibleBatches.map((item) => <option key={item.batchId} value={item.batchId}>{item.productName} · {item.batchCode} · {item.packed} шт.</option>)}</SelectInput>
    <SelectInput label="Артикул" required value={listingId} onChange={(event) => setListingId(event.target.value)}><option value="">Выберите карточку</option>{eligibleListings.map((item) => <option key={item.id} value={item.id}>{item.article}</option>)}</SelectInput>
    <div className="grid grid-cols-2 gap-3"><SelectInput label="Способ" value={scheme} onChange={(event) => setScheme(event.target.value as FulfillmentScheme)}><option value="fbo">FBO</option><option value="fbs">FBS</option></SelectInput><TextInput label="Количество" type="number" min="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></div>
    <ActionButton type="button" icon={false} variant="light" className="w-full" onClick={addLine}>Добавить позицию в отгрузку</ActionButton>
    {lines.length > 0 && <div className="space-y-2 rounded-xl bg-slate-50 p-3">{lines.map((line, index) => { const lineBatch = data.inventory.find((item) => item.batchId === line.batchId); const lineListing = data.listings.find((item) => item.id === line.listingId); return <div key={`${line.batchId}-${line.listingId}-${index}`} className="flex items-center gap-2 text-xs"><span className="min-w-0 flex-1 truncate"><strong>{lineBatch?.productName}</strong> · {lineBatch?.batchCode} · {lineListing?.article} · {line.quantity} шт.</span><button type="button" className="text-red-600" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Удалить</button></div>; })}</div>}
    <TextInput label="Адрес склада" required value={address} onChange={(event) => setAddress(event.target.value)} />
    <TextInput label="Плановая дата" type="date" required value={plannedOn} onChange={(event) => setPlannedOn(event.target.value)} />
    <ActionButton type="submit" disabled={lines.length === 0} loading={pending} className="w-full">Создать черновик ({lines.length})</ActionButton>
    <p className="text-xs text-slate-500">Физический остаток уменьшится только после подтверждения.</p>
  </form></Card></div>;
}

function DocumentList({ documents, type, pending, execute }: {
  documents: DashboardData["receipts"] | DashboardData["shipments"];
  type: "receipt" | "shipment"; pending: boolean; execute: Execute;
}) {
  if (!documents.length) return <EmptyState>Документов пока нет.</EmptyState>;
  return <div className="divide-y divide-slate-100">{documents.map((document) => {
    const shipment = "marketplace" in document ? document : null;
    const receipt = "attachments" in document ? document : null;
    return <div key={document.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs font-bold text-slate-400">{document.id.slice(0, 8).toUpperCase()}</p><h3 className="mt-1 font-bold">{document.clientName}{shipment ? ` → ${marketLabel(shipment.marketplace)}` : ""}</h3><p className="mt-1 text-xs text-slate-500">{number.format(document.quantity)} шт. · {document.lineCount} поз. · {type === "receipt" ? formatDate((document as DashboardData["receipts"][number]).receivedOn) : formatDate((document as DashboardData["shipments"][number]).plannedOn)}</p>{shipment && <p className="mt-1 text-xs text-slate-500">{shipment.address}</p>}{receipt && receipt.attachments.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{receipt.attachments.map((file) => <a key={file.url} href={file.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-600 hover:underline">{file.name}</a>)}</div>}</div><StatusPill tone={statusTone(document.status)}>{statusLabel(document.status)}</StatusPill></div><div className="mt-4 flex flex-wrap gap-2">{document.status === "draft" && <ActionButton loading={pending} icon={false} variant="orange" onClick={() => execute(type === "receipt" ? confirmReceipt(document.id) : confirmShipment(document.id))}>Подтвердить</ActionButton>}{document.status === "confirmed" && <ActionButton loading={pending} icon={false} variant="danger" onClick={() => execute(type === "receipt" ? cancelReceipt(document.id) : cancelShipment(document.id))}>Отменить</ActionButton>}</div></div>;
  })}</div>;
}

function TasksSection({ data, pending, execute }: SectionProps) {
  const workers = data.profiles.filter((item) => item.role === "worker" && item.active);
  const isManagement = data.profile.role === "owner" || data.profile.role === "manager";
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? "");
  const [clientProductId, setClientProductId] = useState(data.clientProducts[0]?.id ?? "");
  const [plannedQuantity, setPlannedQuantity] = useState("1");
  const [dueOn, setDueOn] = useState(today);
  const [priority, setPriority] = useState("2");
  const [comment, setComment] = useState("");
  return <div className="space-y-5">{isManagement && <Card title="Назначить задание"><form className="grid gap-4 p-5 md:grid-cols-3 xl:grid-cols-6" onSubmit={(event) => { event.preventDefault(); const relatedBatch = data.inventory.find((item) => item.clientProductId === clientProductId); const relatedListing = data.listings.find((item) => item.clientProductId === clientProductId); execute(createTask({ workerId, clientProductId: clientProductId || null, batchId: relatedBatch?.batchId ?? null, listingId: relatedListing?.id ?? null, scheme: relatedListing ? "fbo" : null, plannedQuantity, dueOn, priority, comment }), () => setComment("")); }}>
    <SelectInput label="Работник" value={workerId} onChange={(event) => setWorkerId(event.target.value)}>{workers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>
    <SelectInput label="Товар" value={clientProductId} onChange={(event) => setClientProductId(event.target.value)}>{data.clientProducts.map((item) => <option key={item.id} value={item.id}>{item.clientName} · {item.displayName}</option>)}</SelectInput>
    <TextInput label="План, шт." type="number" min="1" value={plannedQuantity} onChange={(event) => setPlannedQuantity(event.target.value)} />
    <TextInput label="Дата" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
    <SelectInput label="Приоритет" value={priority} onChange={(event) => setPriority(event.target.value)}><option value="1">Обычный</option><option value="2">Важный</option><option value="3">Срочный</option></SelectInput>
    <div className="flex items-end"><ActionButton type="submit" loading={pending} className="w-full">Назначить</ActionButton></div>
    <div className="md:col-span-3 xl:col-span-6"><TextArea label="Комментарий" value={comment} onChange={(event) => setComment(event.target.value)} /></div>
  </form></Card>}
  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><TaskList tasks={data.tasks} cards /></div></div>;
}

function TaskList({ tasks, cards = false }: { tasks: DashboardData["tasks"]; cards?: boolean }) {
  if (!tasks.length) return <EmptyState>Заданий пока нет.</EmptyState>;
  return <>{tasks.map((task) => { const progress = task.plannedQuantity ? Math.min(100, Math.round(task.completedQuantity / task.plannedQuantity * 100)) : 0; return <div key={task.id} className={cards ? "rounded-2xl border border-slate-200 bg-white p-5" : "border-b border-slate-100 p-5 last:border-0"}><div className="flex items-center justify-between gap-3"><StatusPill tone={task.priority === 3 ? "orange" : "neutral"}>{task.priority === 3 ? "Срочно" : task.priority === 2 ? "Важно" : "Обычно"}</StatusPill><span className="text-xs text-slate-400">{formatDate(task.dueOn)}</span></div><h3 className="mt-4 font-bold">{task.productName}</h3><p className="mt-1 text-sm text-slate-500">{task.workerName}</p>{task.comment && <p className="mt-3 text-sm text-slate-600">{task.comment}</p>}<div className="mt-5 flex justify-between text-xs"><span>Выполнено</span><strong>{task.completedQuantity} / {task.plannedQuantity ?? "—"}</strong></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${progress}%` }} /></div></div>; })}</>;
}

function TeamSection({ data, pending, execute }: SectionProps) {
  const visibleProfiles = data.profile.role === "worker" ? data.profiles.filter((item) => item.id === data.profile.id) : data.profiles.filter((item) => item.role !== "client");
  return <Card title="Сотрудники"><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Сотрудник</th><th className="px-3 py-3">Роль</th><th className="px-3 py-3">Смена</th><th className="px-3 py-3 text-right">Операций</th><th className="px-3 py-3 text-right">Начислено</th><th className="px-5 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{visibleProfiles.map((person) => { const shift = data.shifts.find((item) => item.workerId === person.id && !item.closedAt); const logs = data.workLogs.filter((item) => item.workerId === person.id); return <tr key={person.id}><td className="px-5 py-4"><p className="font-semibold">{person.name}</p></td><td className="px-3 py-4">{roleLabel(person.role)}</td><td className="px-3 py-4"><StatusPill tone={shift ? "green" : "neutral"}>{shift ? `Открыта · ${formatTime(shift.openedAt)}` : "Закрыта"}</StatusPill></td><td className="px-3 py-4 text-right font-semibold">{number.format(logs.reduce((sum, item) => sum + item.quantity, 0))} шт.</td><td className="px-3 py-4 text-right font-bold">{money.format(logs.reduce((sum, item) => sum + item.amount, 0))}</td><td className="px-5 py-4 text-right">{shift && person.id !== data.profile.id && data.profile.role !== "worker" && <ActionButton loading={pending} icon={false} variant="danger" onClick={() => execute(forceCloseShift(shift.id))}>Закрыть</ActionButton>}</td></tr>; })}</tbody></table></div></Card>;
}

function TariffsSection({ data, pending, execute }: SectionProps) {
  const [activityTypeId, setActivityTypeId] = useState(data.activities[0]?.id ?? "");
  const [productId, setProductId] = useState("");
  const [price, setPrice] = useState("0");
  return <div className="grid gap-5 xl:grid-cols-[1fr_360px]"><Card title="Действующие тарифы">{data.tariffs.length ? <div className="divide-y divide-slate-100">{data.tariffs.map((item) => <div key={item.id} className="grid items-center gap-3 p-5 sm:grid-cols-[1fr_1fr_120px]"><div><p className="font-semibold">{item.activityName}</p><p className="text-xs text-slate-400">С {formatDateTime(item.effectiveFrom)}</p></div><p className="text-sm text-slate-600">{item.productName}</p><p className="text-right text-lg font-bold">{money.format(item.price)} / шт.</p></div>)}</div> : <EmptyState>Тарифы пока не настроены.</EmptyState>}</Card><Card title="Новая цена"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(replaceTariff({ activityTypeId, productId: productId || null, price })); }}>
    <SelectInput label="Действие" required value={activityTypeId} onChange={(event) => setActivityTypeId(event.target.value)}>{data.activities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>
    <SelectInput label="Физический товар" value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Любой товар</option>{data.products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>
    <TextInput label="Цена за штуку, ₽" type="number" min="0" step="0.01" required value={price} onChange={(event) => setPrice(event.target.value)} />
    <ActionButton type="submit" loading={pending} className="w-full">Сохранить новую цену</ActionButton>
    <p className="text-xs leading-5 text-slate-500">Старый тариф закроется. Уже записанная работа останется по прежней цене.</p>
  </form></Card></div>;
}

function ServiceSection({ data, pending, execute }: SectionProps) {
  const [batchId, setBatchId] = useState(data.inventory[0]?.batchId ?? "");
  const [bucket, setBucket] = useState<"unpacked" | "packed" | "defect">("unpacked");
  const [delta, setDelta] = useState("1");
  const [reason, setReason] = useState("");
  return <div className="grid gap-5 xl:grid-cols-[1fr_380px]"><div className="space-y-5"><div className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><div className="flex gap-3"><ShieldCheck className="shrink-0 text-amber-700" /><div><h2 className="font-bold text-amber-950">Техническая корректировка</h2><p className="mt-1 text-sm leading-6 text-amber-800">Не считается приёмкой, не начисляет зарплату и не входит в производительность. Каждая операция неизменяема и остаётся в журнале.</p></div></div></div><Card title="Последние корректировки">{data.serviceAdjustments.length ? <div className="divide-y divide-slate-100">{data.serviceAdjustments.map((item) => { const batch = data.inventory.find((row) => row.batchId === item.batchId); return <div key={item.id} className="flex items-center gap-4 p-5"><StatusPill tone={item.delta > 0 ? "green" : "red"}>{item.delta > 0 ? "+" : ""}{item.delta}</StatusPill><div><p className="font-semibold">{batch?.clientName} · {batch?.productName} · {batch?.batchCode}</p><p className="mt-1 text-xs text-slate-500">{item.reason} · {formatDateTime(item.createdAt)}</p></div></div>; })}</div> : <EmptyState>Корректировок пока нет.</EmptyState>}</Card></div><Card title="Изменить остаток"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createServiceAdjustment({ batchId, bucket, quantityDelta: delta, reason }), () => setReason("")); }}>
    <SelectInput label="Партия" required value={batchId} onChange={(event) => setBatchId(event.target.value)}>{data.inventory.map((item) => <option key={item.batchId} value={item.batchId}>{item.clientName} · {item.productName} · {item.batchCode}</option>)}</SelectInput>
    <SelectInput label="Состояние" value={bucket} onChange={(event) => setBucket(event.target.value as typeof bucket)}><option value="unpacked">Не упаковано</option><option value="packed">Упаковано на складе</option><option value="defect">Брак</option></SelectInput>
    <TextInput label="Изменение (+ добавить, − уменьшить)" type="number" required value={delta} onChange={(event) => setDelta(event.target.value)} />
    <TextArea label="Причина" required value={reason} onChange={(event) => setReason(event.target.value)} />
    <ActionButton type="submit" loading={pending} variant="orange" className="w-full">Применить корректировку</ActionButton>
  </form></Card></div>;
}

function SettingsSection({ data, pending, execute }: SectionProps) {
  const [clientName, setClientName] = useState("");
  const [productName, setProductName] = useState("");
  const [linkClientId, setLinkClientId] = useState(data.clients[0]?.id ?? "");
  const [linkProductId, setLinkProductId] = useState(data.products[0]?.id ?? "");
  const [displayName, setDisplayName] = useState("");
  const [listingCp, setListingCp] = useState(data.clientProducts[0]?.id ?? "");
  const [listingMarket, setListingMarket] = useState<MarketplaceCode>("wb");
  const [article, setArticle] = useState("");
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userRole, setUserRole] = useState<AppRole>("worker");
  const [userClientId, setUserClientId] = useState(data.clients[0]?.id ?? "");
  return <div className="space-y-5"><div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-4">
    <Card title="Новый клиент"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createClientRecord({ name: clientName }), () => setClientName("")); }}><TextInput label="Название" required value={clientName} onChange={(event) => setClientName(event.target.value)} /><ActionButton type="submit" loading={pending} className="w-full">Добавить</ActionButton></form></Card>
    <Card title="Физический товар"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createProductRecord({ name: productName }), () => setProductName("")); }}><TextInput label="Общее название" required value={productName} onChange={(event) => setProductName(event.target.value)} /><ActionButton type="submit" loading={pending} className="w-full">Добавить</ActionButton></form></Card>
    <Card title="Товар клиента"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(linkClientProduct({ clientId: linkClientId, productId: linkProductId, displayName }), () => setDisplayName("")); }}><SelectInput label="Клиент" value={linkClientId} onChange={(event) => setLinkClientId(event.target.value)}>{data.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput><SelectInput label="Физический товар" value={linkProductId} onChange={(event) => setLinkProductId(event.target.value)}>{data.products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput><TextInput label="Название у клиента" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /><ActionButton type="submit" loading={pending} className="w-full">Привязать</ActionButton></form></Card>
    <Card title="Карточка маркетплейса"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createListing({ clientProductId: listingCp, marketplace: listingMarket, article }), () => setArticle("")); }}><SelectInput label="Товар клиента" value={listingCp} onChange={(event) => setListingCp(event.target.value)}>{data.clientProducts.map((item) => <option key={item.id} value={item.id}>{item.clientName} · {item.displayName}</option>)}</SelectInput><SelectInput label="Маркетплейс" value={listingMarket} onChange={(event) => setListingMarket(event.target.value as MarketplaceCode)}><option value="wb">WB</option><option value="ozon">Ozon</option><option value="yandex_market">Яндекс Маркет</option></SelectInput><TextInput label="Артикул" required value={article} onChange={(event) => setArticle(event.target.value)} /><ActionButton type="submit" loading={pending} className="w-full">Добавить</ActionButton></form></Card>
  </div>
  <div className="grid gap-5 xl:grid-cols-[420px_1fr]"><Card title="Новый аккаунт"><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); execute(createUserProfile({ email: userEmail, password: userPassword, fullName: userName, role: userRole, clientId: userRole === "client" ? userClientId : null }), () => { setUserName(""); setUserEmail(""); setUserPassword(""); }); }}><TextInput label="ФИО" required value={userName} onChange={(event) => setUserName(event.target.value)} /><TextInput label="Email" type="email" required value={userEmail} onChange={(event) => setUserEmail(event.target.value)} /><TextInput label="Временный пароль" type="password" minLength={8} required value={userPassword} onChange={(event) => setUserPassword(event.target.value)} /><SelectInput label="Роль" value={userRole} onChange={(event) => setUserRole(event.target.value as AppRole)}>{data.profile.role === "owner" && <><option value="owner">Владелец</option><option value="manager">Руководитель</option></>}<option value="worker">Работник</option><option value="client">Клиент</option></SelectInput>{userRole === "client" && <SelectInput label="Компания клиента" value={userClientId} onChange={(event) => setUserClientId(event.target.value)}>{data.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput>}<ActionButton type="submit" loading={pending} className="w-full">Создать аккаунт</ActionButton><p className="text-xs text-slate-500">Для этой операции на Vercel нужен серверный ключ SUPABASE_SERVICE_ROLE_KEY.</p></form></Card>
  <Card title="Журнал изменений" aside={<StatusPill tone="blue">Последние 100</StatusPill>}>{data.audit.length ? <div className="max-h-[620px] divide-y divide-slate-100 overflow-y-auto">{data.audit.map((item) => <div key={item.id} className="grid gap-2 p-4 sm:grid-cols-[150px_1fr_170px]"><StatusPill tone={item.action === "DELETE" ? "red" : item.action === "UPDATE" ? "orange" : "green"}>{item.action}</StatusPill><div><p className="font-mono text-xs font-bold">{item.tableName}</p><p className="mt-1 truncate text-xs text-slate-400">{item.recordId}</p></div><div className="text-xs text-slate-500"><p>{item.actorName}</p><p>{formatDateTime(item.createdAt)}</p></div></div>)}</div> : <EmptyState>Журнал появится после первых изменений.</EmptyState>}</Card></div></div>;
}

interface SectionProps { data: DashboardData; pending: boolean; execute: Execute }

function summarize(rows: InventoryDTO[]) {
  return rows.reduce((sum, row) => ({
    unpacked: sum.unpacked + row.unpacked,
    packed: sum.packed + row.packed,
    defect: sum.defect + row.defect,
    physical: sum.physical + row.physical,
  }), { unpacked: 0, packed: 0, defect: 0, physical: 0 });
}

function roleLabel(role: AppRole) {
  return { owner: "Владелец", manager: "Руководитель", worker: "Работник", client: "Клиент" }[role];
}

function marketLabel(value: MarketplaceCode) {
  return { wb: "WB", ozon: "Ozon", yandex_market: "Яндекс Маркет" }[value];
}

function statusLabel(status: DocumentStatus) {
  return { draft: "Черновик", confirmed: "Подтверждён", cancelled: "Отменён" }[status];
}

function statusTone(status: DocumentStatus): "orange" | "green" | "red" {
  return status === "draft" ? "orange" : status === "confirmed" ? "green" : "red";
}

function formatDate(value: string) {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("ru-RU");
}

function formatDateTime(value: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
