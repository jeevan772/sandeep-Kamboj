import { SalonExperience } from "@/components/SalonExperience";
import { loadLiveSalonContent } from "@/lib/github-store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const content = await loadLiveSalonContent();
  return <SalonExperience content={content} />;
}
