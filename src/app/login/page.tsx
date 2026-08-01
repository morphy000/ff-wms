"use client";

import { ArrowRight, Boxes, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true); setError(null);
    try {
      const supabase = createClient();
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      router.replace("/"); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось войти");
    } finally { setLoading(false); }
  }

  return <main className="grid min-h-screen bg-[#f5f6f8] lg:grid-cols-[1.05fr_.95fr]">
    <section className="relative hidden overflow-hidden bg-[#111827] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-40 -top-40 size-[520px] rounded-full bg-orange-500/15 blur-3xl" />
      <div className="relative flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-orange-500 text-lg font-black">FF</div><div><p className="text-lg font-bold">Fulfillment</p><p className="text-xs text-slate-400">Warehouse system</p></div></div>
      <div className="relative max-w-xl"><StatusIcon /><h1 className="mt-7 text-5xl font-bold leading-[1.08] tracking-[-.05em]">Весь склад.<br /><span className="text-orange-400">Без путаницы.</span></h1><p className="mt-6 max-w-lg text-lg leading-8 text-slate-400">Партии, упаковка, брак, отгрузки, смены и зарплата — в одной системе.</p></div>
      <div className="relative flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={15} />Данные защищены политиками доступа Supabase</div>
    </section>
    <section className="flex items-center justify-center p-6 sm:p-12"><div className="w-full max-w-md"><div className="mb-9 lg:hidden"><div className="grid size-11 place-items-center rounded-xl bg-orange-500 text-lg font-black text-white">FF</div></div><p className="text-sm font-bold text-orange-600">FF WMS</p><h2 className="mt-2 text-3xl font-bold tracking-[-.04em] text-slate-950">Войти в систему</h2><p className="mt-3 text-sm leading-6 text-slate-500">Используйте аккаунт, созданный владельцем или руководителем склада.</p><form className="mt-8 space-y-5" onSubmit={submit}><label className="block"><span className="mb-2 block text-sm font-semibold">Email</span><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.ru" className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100" /></label><label className="block"><span className="mb-2 block text-sm font-semibold">Пароль</span><div className="relative"><input required type={visible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100" /><button type="button" onClick={() => setVisible((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400">{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button></div></label>{error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}<button disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60">{loading ? "Входим…" : "Войти"}<ArrowRight size={18} /></button></form></div></section>
  </main>;
}

function StatusIcon() {
  return <div className="grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/5 text-orange-400"><Boxes size={26} /></div>;
}
