import { NextResponse } from "next/server";
import { addBooking, getAvailability, hasDuplicateBooking } from "@/lib/booking-store";
import {
  getTodayIsoIST,
  isValidIsoDate,
  MAX_STYLIST_NOTE_LENGTH,
  normalizeWhatsAppDigits,
  sanitizeDigits,
  TIME_SLOTS,
} from "@/lib/constants";
import { listStoredServices, persistNewBooking } from "@/lib/github-store";

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const clientName = typeof body.clientName === "string" ? body.clientName.trim() : "";
  const rawPhone = typeof body.phone === "string" ? body.phone : "";
  const phoneDigits = sanitizeDigits(rawPhone);
  const serviceId = typeof body.serviceId === "string" ? body.serviceId : "";
  const { services } = await listStoredServices();
  const service = services.find((item) => item.id === serviceId && item.active);
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const timeSlot = typeof body.timeSlot === "string" ? body.timeSlot.trim() : "";
  const stylistNote =
    typeof body.stylistNote === "string"
      ? body.stylistNote.trim().slice(0, MAX_STYLIST_NOTE_LENGTH) || undefined
      : undefined;

  if (clientName.length < 2 || clientName.length > 100) {
    return NextResponse.json({ error: "Please enter a valid name." }, { status: 400 });
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
  }
  if (!service) return NextResponse.json({ error: "No active service selected." }, { status: 400 });
  if (!isValidIsoDate(date) || date < getTodayIsoIST()) {
    return NextResponse.json({ error: "Invalid date." }, { status: 400 });
  }
  if (!(TIME_SLOTS as readonly string[]).includes(timeSlot)) {
    return NextResponse.json({ error: "Invalid time slot." }, { status: 400 });
  }

  const normalizedPhone = normalizeWhatsAppDigits(rawPhone);
  if (hasDuplicateBooking(normalizedPhone, date, timeSlot)) {
    return NextResponse.json(
      { error: "You already have a booking for this time slot." },
      { status: 409 }
    );
  }

  const availability = getAvailability(date);
  if (availability.pastSlots.includes(timeSlot) || (availability.counts[timeSlot] ?? 0) >= availability.maxPerSlot) {
    return NextResponse.json({ error: "This slot is no longer available." }, { status: 409 });
  }

  const booking = addBooking({
    clientName,
    phone: normalizedPhone,
    serviceId: service.id,
    date,
    timeSlot,
    stylistNote,
  });

  await persistNewBooking(booking);

  return NextResponse.json({
    booking: {
      ...booking,
      service: { nameEn: service.nameEn, namePa: service.namePa },
      priceInr: service.priceInr,
    },
  }, { status: 201 });
}
