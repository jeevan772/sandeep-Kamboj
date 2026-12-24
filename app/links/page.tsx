import type { Metadata } from "next";
import { LinksHub } from "@/components/LinksHub";
import { loadLiveSalonContent } from "@/lib/github-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Links — THE LOOKS Salon by Sandeep Kamboj",
  description:
    "Quick links for THE LOOKS Salon by Sandeep Kamboj: Online booking, WhatsApp chat, phone, Google Maps directions, Before & After transformations, and services menu.",
};

export default async function LinksPage() {
  const content = await loadLiveSalonContent();
  return <LinksHub content={content} />;
}
