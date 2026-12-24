import { AdminDashboard } from "@/components/AdminDashboard";
import { getAdminConfigStatus, isAdminAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();
  const config = getAdminConfigStatus();

  return <AdminDashboard initialAuthenticated={authenticated} initialConfig={config} />;
}
