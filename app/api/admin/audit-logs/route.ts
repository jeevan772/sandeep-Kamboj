import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listAuditLogs } from "@/lib/github-store";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logs = await listAuditLogs();
  return NextResponse.json({ logs }, { headers: { "Cache-Control": "no-store" } });
}
