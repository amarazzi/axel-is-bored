import { Redis } from "@upstash/redis";
import { stuff as fallbackStuff } from "@/data/stuff";
import { goodreadsBaseline } from "@/data/goodreadsBaseline";
import { fetchReadBooks } from "@/lib/goodreads";
import { BookItem, StuffItem } from "@/types/stuff";

const REDIS_KEY = "cositas:items";
const GOODREADS_SEEN_KEY = "cositas:goodreads:seen";
const GOODREADS_THROTTLE_KEY = "cositas:goodreads:throttle";
const GOODREADS_THROTTLE_SECONDS = 15 * 60;

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

function parseItem(entry: unknown): StuffItem | null {
  if (typeof entry === "string") {
    try {
      return JSON.parse(entry) as StuffItem;
    } catch {
      return null;
    }
  }
  if (entry && typeof entry === "object") return entry as StuffItem;
  return null;
}

// Lee los items compartidos desde la extensión. Si Redis no está
// configurado (o falla), cae al data file estático — mismo patrón que
// rss.ts/goodreads.ts con sus fallbacks.
export async function fetchStuffItems(): Promise<StuffItem[]> {
  const redis = getRedis();
  if (!redis) return fallbackStuff;

  try {
    const raw = await redis.lrange<unknown>(REDIS_KEY, 0, -1);
    const items = raw.map(parseItem).filter((item): item is StuffItem => item !== null);
    return items.length > 0 ? items : fallbackStuff;
  } catch {
    return fallbackStuff;
  }
}

export async function pushStuffItem(item: StuffItem): Promise<void> {
  const redis = getRedis();
  if (!redis) {
    throw new Error("Redis no está configurado (faltan UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)");
  }
  await redis.lpush(REDIS_KEY, JSON.stringify(item));
}

export async function removeStuffItem(id: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) {
    throw new Error("Redis no está configurado (faltan UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)");
  }
  const raw = await redis.lrange<unknown>(REDIS_KEY, 0, -1);
  for (const entry of raw) {
    const parsed = parseItem(entry);
    if (parsed?.id === id) {
      const removed = await redis.lrem(REDIS_KEY, 1, entry as string);
      return removed > 0;
    }
  }
  return false;
}

function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Sube a cositas los libros marcados como leídos en Goodreads que ya tengan
// rating y review. Corre después de responder una visita a /recomendaciones, como
// mucho una vez cada 15 minutos. Cada libro se importa una sola vez: si
// después se borra de cositas no vuelve, y si se edita la review en Goodreads
// no se actualiza.
export async function syncGoodreadsBooks(): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  try {
    const acquired = await redis.set(GOODREADS_THROTTLE_KEY, 1, { nx: true, ex: GOODREADS_THROTTLE_SECONDS });
    if (!acquired) return;

    const candidates = (await fetchReadBooks()).filter(
      (book) => book.rating > 0 && book.review && !goodreadsBaseline.has(book.reviewId)
    );
    if (candidates.length === 0) return;

    // Lectura directa (sin el fallback de fetchStuffItems): si Redis falla
    // hay que cortar acá, no seguir sin saber qué libros ya están cargados.
    const raw = await redis.lrange<unknown>(REDIS_KEY, 0, -1);
    const existingTitles = new Set(
      raw
        .map(parseItem)
        .filter((item): item is BookItem => item?.type === "book")
        .map((item) => normalizeTitle(item.title))
    );

    for (const book of candidates) {
      // SADD es atómico: solo quien lo agrega primero sube el libro.
      const claimed = await redis.sadd(GOODREADS_SEEN_KEY, book.reviewId);
      if (!claimed || existingTitles.has(normalizeTitle(book.title))) continue;

      try {
        await pushStuffItem({
          id: `goodreads-${book.reviewId}`,
          type: "book",
          date: new Date().toISOString(),
          title: book.title,
          author: book.author,
          coverImageUrl: book.coverUrl,
          rating: book.rating as BookItem["rating"],
          review: book.review ?? undefined,
        });
      } catch (error) {
        await redis.srem(GOODREADS_SEEN_KEY, book.reviewId);
        throw error;
      }
    }
  } catch (error) {
    console.error("Falló la sincronización con Goodreads:", error);
  }
}
