import { ChevronDown, LoaderCircle, Plus } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Card({ title, aside, children, className = "" }: {
  title: string; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return <section className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.03)] ${className}`}>
    <div className="flex min-h-16 items-center justify-between gap-3 border-b border-slate-100 px-5">
      <h2 className="font-semibold tracking-tight text-slate-900">{title}</h2>{aside}
    </div>
    {children}
  </section>;
}

export function StatusPill({ tone = "neutral", children }: {
  tone?: "green" | "orange" | "red" | "blue" | "neutral"; children: ReactNode;
}) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
    orange: "bg-orange-50 text-orange-700 ring-orange-600/15",
    red: "bg-red-50 text-red-700 ring-red-600/15",
    blue: "bg-blue-50 text-blue-700 ring-blue-600/15",
    neutral: "bg-slate-100 text-slate-600 ring-slate-500/10",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

export function TextInput({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block">
    <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
    <input {...props} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100 disabled:bg-slate-100" />
  </label>;
}

export function SelectInput({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return <label className="block">
    <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
    <div className="relative">
      <select {...props} className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-9 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100 disabled:bg-slate-100">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
    </div>
  </label>;
}

export function TextArea({ label, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return <label className="block">
    <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
    <textarea {...props} className="min-h-24 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100" />
  </label>;
}

export function ActionButton({ children, loading = false, icon = true, variant = "dark", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean; icon?: boolean; variant?: "dark" | "orange" | "light" | "danger";
}) {
  const variants = {
    dark: "bg-slate-950 text-white hover:bg-slate-800",
    orange: "bg-orange-500 text-white hover:bg-orange-600",
    light: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
    danger: "bg-red-50 text-red-700 hover:bg-red-100",
  };
  return <button {...props} disabled={props.disabled || loading} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${props.className ?? ""}`}>
    {loading ? <LoaderCircle size={17} className="animate-spin" /> : icon ? <Plus size={17} /> : null}{children}
  </button>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="p-10 text-center text-sm text-slate-500">{children}</div>;
}
