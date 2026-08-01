"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <main className="grid min-h-screen place-items-center bg-slate-100 p-6"><section className="w-full max-w-lg rounded-3xl border border-red-200 bg-white p-8 shadow-xl"><div className="grid size-12 place-items-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle /></div><h1 className="mt-6 text-2xl font-bold">WMS не смогла загрузить данные</h1><p className="mt-3 text-sm leading-6 text-slate-600">{error.message || "Проверьте подключение Supabase и применённые миграции."}</p>{error.digest && <p className="mt-3 font-mono text-xs text-slate-400">Код: {error.digest}</p>}<button onClick={reset} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white"><RotateCcw size={17} />Повторить</button></section></main>;
}
