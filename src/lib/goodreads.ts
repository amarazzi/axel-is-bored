import { decodeHtmlEntities } from "@/lib/letterboxd";

export interface CurrentlyReading {
  title: string;
  author: string;
  coverUrl: string;
  bookUrl: string;
}

export interface GoodreadsBook {
  // Id de la review en Goodreads: único por libro/usuario y estable aunque
  // el libro cambie de estante.
  reviewId: string;
  title: string;
  author: string;
  coverUrl: string;
  bookUrl: string;
  // 0 = sin puntuar.
  rating: number;
  review: string | null;
}

const USER_ID = "3807146";

// Goodreads retiró los feeds RSS (octubre 2026) y las páginas de estantes
// piden login. Lo único público que queda es el widget para blogs: un JS con
// el HTML adentro de un string. Limitaciones: máximo 100 libros, y corta las
// reviews a unos 270 caracteres (terminan en "...").
function widgetUrl(shelf: string, count: number, cacheKey: number): string {
  const params = new URLSearchParams({
    shelf,
    num_books: String(count),
    sort: "date_updated",
    order: "d",
    cover_size: "medium",
    show_author: "1",
    show_cover: "1",
    show_rating: "1",
    show_review: "1",
    show_title: "1",
    // Goodreads cachea la respuesta por widget_id ignorando el resto de los
    // parámetros (¡incluido el estante!), así que tiene que ser único.
    widget_id: `${cacheKey}${shelf.length}`,
  });
  return `https://www.goodreads.com/review/custom_widget/${USER_ID}?${params}`;
}

function toText(html: string): string {
  const withoutTags = html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  return decodeHtmlEntities(withoutTags).trim();
}

export function parseWidget(js: string): GoodreadsBook[] {
  const html = js.replace(/\\(.)/g, (_, char: string) => (char === "n" ? "\n" : char));

  return html
    .split(/<div class="gr_custom_each_container_[^"]*">/)
    .slice(1)
    .flatMap((block): GoodreadsBook[] => {
      const field = (name: string) =>
        block.match(new RegExp(`<div class="gr_custom_${name}_[^"]*">([\\s\\S]*?)</div>`))?.[1] ?? "";

      const reviewId = block.match(/\/review\/show\/(\d+)/)?.[1];
      // Saca el sufijo de serie: "Insurgent (Divergent, #2)" → "Insurgent"
      const title = toText(field("title")).replace(/\s*\([^()]*#[^()]*\)$/, "");
      const author = toText(field("author")).replace(/^by\s+/, "");
      const thumbnail = field("book_container").match(/src="([^"]+)"/)?.[1];
      if (!reviewId || !title || !author || !thumbnail) return [];

      const bookId = thumbnail.match(/\/books\/\d+l?\/(\d+)\./)?.[1];
      return [
        {
          reviewId,
          title,
          author,
          // Sin el sufijo de tamaño ("._SX98_SY160_") devuelve la portada original.
          coverUrl: thumbnail.replace(/\._(?:S[XY]\d+_)+(?=\.\w+$)/, ""),
          bookUrl: bookId
            ? `https://www.goodreads.com/book/show/${bookId}`
            : `https://www.goodreads.com/review/show/${reviewId}`,
          rating: block.match(/red_star_active/g)?.length ?? 0,
          review: toText(field("review")) || null,
        },
      ];
    });
}

export async function fetchCurrentlyReading(): Promise<CurrentlyReading | null> {
  try {
    const hour = Math.floor(Date.now() / 3_600_000);
    const res = await fetch(widgetUrl("currently-reading", 5, hour), { next: { revalidate: 3600 } });
    if (!res.ok) return null;

    const book = parseWidget(await res.text())[0];
    if (!book) return null;
    return { title: book.title, author: book.author, coverUrl: book.coverUrl, bookUrl: book.bookUrl };
  } catch {
    return null;
  }
}

export async function fetchReadBooks(): Promise<GoodreadsBook[]> {
  const res = await fetch(widgetUrl("read", 100, Date.now()), { cache: "no-store" });
  if (!res.ok) throw new Error(`Goodreads respondió ${res.status}`);
  return parseWidget(await res.text());
}
