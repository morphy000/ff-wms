import AppShell from "@/components/app-shell";
import { loadDashboardData } from "@/lib/data/dashboard";
import { getDemoDashboard } from "@/lib/demo-dashboard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const data = configured ? await loadDashboardData() : getDemoDashboard();
  return <AppShell data={data} />;
}
