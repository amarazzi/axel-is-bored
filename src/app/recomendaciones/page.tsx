import { Nav } from "@/components/Nav/Nav";
import { RecomendacionesContent } from "@/components/RecomendacionesContent";
import { fetchFeedItems } from "@/lib/feed";
import { fetchCurrentlyReading } from "@/lib/goodreads";
import { syncGoodreadsBooks } from "@/lib/cositas";
import type { Metadata } from "next";
import { after } from "next/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "axel recomienda",
  description: "Lo que estuve consumiendo últimamente.",
};

export default async function RecomendacionesPage() {
  // No demora la visita: lo que importe aparece en la próxima carga.
  after(syncGoodreadsBooks);

  const [items, currentlyReading] = await Promise.all([fetchFeedItems(), fetchCurrentlyReading()]);

  return (
    <div className="min-h-screen t-bg">
      <Nav />
      <RecomendacionesContent items={items} currentlyReading={currentlyReading} />
    </div>
  );
}
