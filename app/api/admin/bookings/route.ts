import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listStoredBookings, listStoredServices } from "@/lib/github-store";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ bookings }, { services }] = await Promise.all([
    listStoredBookings(),
    listStoredServices(),
  ]);

  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const enriched = bookings.map((b) => {
    const svc = serviceMap.get(b.serviceId);
    return {
      ...b,
      priceInr: svc?.priceInr ?? 0,
      service: svc ? { nameEn: svc.nameEn, namePa: svc.namePa } : undefined,
    };
  });

  return NextResponse.json({ bookings: enriched }, { headers: { "Cache-Control": "no-store" } });
}
