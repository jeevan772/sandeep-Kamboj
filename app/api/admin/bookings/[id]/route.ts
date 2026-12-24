import { NextResponse } from "next/server";
import { getClientIp, isAdminAuthenticated } from "@/lib/admin-auth";
import type { BookingRecord } from "@/lib/booking-store";
import { appendAuditLog, listStoredBookings, saveStoredBookings } from "@/lib/github-store";

const ALLOWED_STATUSES: BookingRecord["status"][] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
];

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const statusRaw =
    body && typeof body === "object" && !Array.isArray(body) && typeof (body as { status?: unknown }).status === "string"
      ? (body as { status: string }).status
      : "";

  if (!ALLOWED_STATUSES.includes(statusRaw as BookingRecord["status"])) {
    return NextResponse.json({ error: "Invalid booking status." }, { status: 400 });
  }
  const nextStatus = statusRaw as BookingRecord["status"];

  const { bookings, sha } = await listStoredBookings();
  const idx = bookings.findIndex((b) => b.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const updatedBooking: BookingRecord = { ...bookings[idx], status: nextStatus };
  const nextBookings = bookings.map((b, i) => (i === idx ? updatedBooking : b));

  try {
    const persisted = await saveStoredBookings(
      nextBookings,
      sha,
      `booking status: ${updatedBooking.refCode} -> ${nextStatus}`
    );
    await appendAuditLog({
      action: `BOOKING_STATUS_${nextStatus}`,
      entity: "Booking",
      entityId: id,
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ booking: updatedBooking, persistedToGithub: persisted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save booking update." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { bookings, sha } = await listStoredBookings();
  const existing = bookings.find((b) => b.id === id);
  if (!existing) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const nextBookings = bookings.filter((b) => b.id !== id);
  try {
    const persisted = await saveStoredBookings(
      nextBookings,
      sha,
      `booking delete: ${existing.refCode}`
    );
    await appendAuditLog({
      action: "BOOKING_DELETE",
      entity: "Booking",
      entityId: id,
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ ok: true, persistedToGithub: persisted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete booking." },
      { status: 500 }
    );
  }
}
