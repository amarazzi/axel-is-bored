# axel is bored — CLAUDE.md

## Stack
- **Next.js 16** con App Router, **React 19**, **TypeScript 5**, **Tailwind CSS v4**
- Tipografía única: IBM Plex Mono (300, 400, 500)
- **isomorphic-dompurify** para sanitizar HTML del RSS de Substack
- **fast-xml-parser** para parsear el feed RSS

## Cómo hacer push
Git usa HTTPS. El keychain de macOS interfiere con credenciales, así que siempre pushear así:

```bash
TOKEN=$(gh auth token)
git push https://$TOKEN@github.com/amarazzi/axel-is-bored.git main
```

El remote está configurado en `origin` pero no funciona directamente sin el token.

## Estructura clave
```
src/app/          → rutas (page.tsx son mínimos, delegan a componentes)
src/components/   → toda la lógica de UI
src/lib/
  i18n.ts         → todas las traducciones ES/EN
  themes.ts       → definición de temas (standard/light)
  rss.ts          → fetching del feed de Substack
  goodreads.ts    → fetching del libro que se está leyendo y de los leídos (widget público, el RSS ya no existe)
  letterboxd.ts   → fetching de películas/series vistas desde el RSS de Letterboxd
  cositas.ts      → fetching/push/remove de items de cositas (Redis, incluye libros)
  feed.ts         → agrega libros + películas/series en un solo FeedItem[] (ver src/types/feed.ts)
src/data/
  projects.ts     → datos de proyectos (agregar proyectos acá)
  posts.ts        → posts de fallback si falla el RSS
  goodreadsBaseline.ts → reviews viejas de Goodreads que la sincronización ignora
  stuff.ts        → cositas de fallback si Redis no está configurado o falla
public/
  covers/         → portadas de los libros migrados desde el viejo books.ts (los nuevos usan la portada de Goodreads)
  screenshots/    → capturas de proyectos
```

## Convenciones

### i18n
- Toda string visible al usuario va en `src/lib/i18n.ts`
- Siempre agregar la key en ES **y** EN
- Agregar el tipo en la interface `Translations` antes de usarla
- Hook: `const { t, locale } = useLanguage()`

### Temas
- Los colores van en `src/lib/themes.ts` como propiedades del objeto `Theme`
- Se aplican como CSS custom properties (`--theme-bg`, `--theme-fg`, etc.)
- Usar las clases `.t-bg`, `.t-fg`, `.t-accent`, `.t-accent2`, `.t-muted` en el JSX
- Para inline styles usar `var(--theme-border)`, etc.
- **No hardcodear colores** — todo pasa por el sistema de temas

### Libros (dentro del feed de recomendaciones)
- Los libros **no viven en el repo**: son un tipo más de cosita (`type: "book"` en `src/types/stuff.ts`), guardados en Redis igual que quotes/links/etc. — entran solos desde Goodreads (o a mano por la API), nunca editando código
- **Sincronización con Goodreads** (`syncGoodreadsBooks` en `src/lib/cositas.ts`): al visitar `/recomendaciones` (máx. una vez cada 15 min) sube los libros del estante "read" que tengan rating y review. No duplica títulos ya cargados. El widget de Goodreads corta las reviews a ~270 caracteres
- Campos: `title`, `author`, `rating` (1 a 5 de a 0.5), `coverImageUrl` (portada — local `/covers/x.jpg` para los migrados, o URL de Goodreads para los nuevos), y opcionalmente `yearPublished`, `pages`, `review`
- `date` es la fecha en la que se comparte (se usa para ordenar dentro del feed)
- Se ven en `/recomendaciones`, completos (review + rating) y mezclados con las películas/series

### Proyectos
- Agregar en `src/data/projects.ts` siguiendo la estructura existente
- Campos requeridos: `id`, `name`, `tagline`, `tagline_en`, `description`, `description_en`, `techStack`, `status`, `year`, `body`, `body_en`
- `githubUrl` opcional (omitirlo si el repo es privado) y `liveUrl` opcional (link "ver en vivo")
- `screenshotPath` opcional → poner la imagen en `public/screenshots/`
- Los párrafos del `body` soportan HTML básico (`<em>`, `<strong>`) gracias a `dangerouslySetInnerHTML`

### Design System
- Antes de crear un nuevo componente o clase utilitaria, revisá `/design-system` (ruta en el sitio) o `src/components/DesignSystemContent.tsx`
- Reutilizá las clases `.ff-*` existentes para tipografía y links antes de escribir estilos ad hoc
- Usá siempre los tokens de color (`--theme-*`), radius (`--radius-*`) y los valores de spacing documentados
- Si necesitás una variante nueva (componente, clase, token), agregala primero al design system antes de usarla en producción

### Componentes
- Páginas en `app/` son thin wrappers — importan Nav + ContentComponent
- Lógica y UI van en `src/components/`
- Todos los componentes que usan hooks son `"use client"`

### Recomendaciones (ex "cositas")
- `/recomendaciones` es el feed del sitio: junta los libros (Redis) con las películas/series de Letterboxd, ordenados por fecha descendente. `/cositas` redirige ahí
- Solo se muestran libros y películas/series. Los demás tipos (quote, link, note, etc.) siguen en Redis y la API todavía los acepta, pero `fetchFeedItems` los filtra
- "cositas" sigue siendo el nombre interno: API, clave de Redis, env vars y `src/lib/cositas.ts`
- Tipos de ítem guardables en `src/types/stuff.ts`: `quote` / `link` / `note` / `image` / `video` / `song` / `album` / `book`. Tipo unificado del feed en `src/types/feed.ts` (`FeedItem` = `BookItem` | `FilmFeedItem`, agrega `film` ya que es la única fuente externa al Redis)
- `src/lib/feed.ts` (`fetchFeedItems`) hace el `Promise.all` de `fetchStuffItems` + `fetchLetterboxdFilms` y devuelve el array ya ordenado — es lo único que debe llamar `app/recomendaciones/page.tsx`
- `src/lib/cositas.ts` lee de Upstash Redis (`fetchStuffItems`) y cae a `src/data/stuff.ts` si no hay env vars o falla — mismo patrón que el RSS/Goodreads
- `POST /api/cositas` y `DELETE /api/cositas?id=<id>` (`src/app/api/cositas/route.ts`) sirven para cargar o borrar un ítem a mano, autenticados con header `Authorization: Bearer <COSITAS_API_SECRET>`. Los usaba la extensión de Chrome, que se eliminó el 31/12/2026 (está en el historial de git)
- Los chips de filtro en `RecomendacionesContent.tsx` son single-select (mismo mecanismo ARIA tablist/tab que el viejo `TabToggle` de Recomendaciones), nunca multi-select
- `/recomendaciones` es `dynamic = "force-dynamic"` para reflejar lo compartido al instante, sin redeploy
- Env vars necesarias en Vercel: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `COSITAS_API_SECRET`. Las dos primeras salen de la base en https://console.upstash.com; el secret se genera con `openssl rand -hex 32`. Redeployar para que tomen efecto

## Cosas que NO tocar sin entender por qué

### Inline script en `src/app/layout.tsx`
Previene el FOUC (flash of unstyled content) aplicando el tema y el idioma guardados en localStorage **antes del primer paint**. Si se modifica, hay que actualizar también `src/lib/themes.ts` para mantenerlos sincronizados.

### `suppressHydrationWarning` en el html
Necesario porque el inline script modifica `lang` del HTML antes de que React hidrate.

### ThemeProvider useEffect
El tema se carga en `useEffect` (no en el estado inicial) para evitar hydration mismatch entre servidor y cliente.

### ImageLightbox usa React Portal
Renderiza via `createPortal(…, document.body)` para que `position: fixed` cubra toda la pantalla en iOS. Si se mueve el lightbox dentro del árbol de componentes normales, vuelve a romperse en Safari/Chrome iOS.

### Animación `.ff-page` solo usa opacity
La animación de entrada de página usa únicamente `opacity` (sin `transform`). Agregar `transform` crea un containing block que rompe `position: fixed` en iOS, haciendo que el lightbox no cubra la nav.

## Flujo de trabajo
1. Hacer los cambios en local
2. **Esperar confirmación del usuario** antes de hacer push — el usuario revisa primero en local que todo funcione y le guste
3. Solo pushear cuando el usuario lo pida explícitamente

## Git
- **Email:** marazzi.axel@gmail.com
- **Nombre:** Axel Marazzi
- **Branch principal:** `main`
- Vercel deployea automáticamente con cada push a `main`
