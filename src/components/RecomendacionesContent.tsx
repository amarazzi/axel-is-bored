"use client";

import Link from "next/link";
import Image from "next/image";
import { Fragment, useEffect, useRef, useState } from "react";
import { BookItem } from "@/types/stuff";
import { FeedItem, FilmFeedItem } from "@/types/feed";
import { useLanguage } from "@/components/Language/LanguageProvider";
import type { Locale } from "@/lib/i18n";
import type { CurrentlyReading } from "@/lib/goodreads";

function formatDate(date: string, locale: Locale): string {
  const parsed = date.includes("T") ? new Date(date) : new Date(`${date}T00:00:00`);
  return parsed.toLocaleDateString(locale === "en" ? "en-US" : "es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} de 5 estrellas`} style={{ letterSpacing: "0.1em", fontSize: "var(--text-xs)" }}>
      {Array.from({ length: 5 }, (_, i) => {
        const full = i + 1 <= Math.floor(rating);
        const half = !full && i < rating;
        if (half) {
          return (
            <span key={i} style={{ position: "relative", display: "inline-block" }}>
              <span style={{ color: "var(--theme-border)" }}>★</span>
              <span style={{ position: "absolute", left: 0, top: 0, width: "50%", overflow: "hidden", color: "var(--theme-accent)" }}>★</span>
            </span>
          );
        }
        return <span key={i} style={{ color: full ? "var(--theme-accent)" : "var(--theme-border)" }}>★</span>;
      })}
    </span>
  );
}

function BookCard({ item, locale }: { item: BookItem; locale: Locale }) {
  const review = locale === "en" ? (item.review_en ?? item.review) : item.review;
  const isLocal = item.coverImageUrl.startsWith("/");
  const meta = [item.author, item.yearPublished || null, item.pages ? `${item.pages}p` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="flex gap-5">
      <div className="shrink-0">
        {isLocal ? (
          <Image
            src={item.coverImageUrl}
            alt={`${item.title} cover`}
            width={90}
            height={135}
            className="object-cover"
            style={{ borderRadius: "var(--radius-md)", opacity: 0.92 }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- portada subida desde la extensión (data URL o URL externa), no se puede pasar por next/image
          <img
            src={item.coverImageUrl}
            alt={`${item.title} cover`}
            style={{ width: 90, height: 135, objectFit: "cover", borderRadius: "var(--radius-md)", opacity: 0.92, display: "block" }}
          />
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2 py-1">
        <div>
          <h2 className="t-accent" style={{ fontSize: "var(--text-base)", fontWeight: 400, lineHeight: 1.4 }}>
            {item.title}
          </h2>
          <p className="t-muted" style={{ fontSize: "var(--text-xs)", letterSpacing: "0.04em", marginTop: "2px" }}>
            {meta}
          </p>
        </div>
        <Stars rating={item.rating} />
        {review && (
          <p className="t-accent2" style={{ fontSize: "0.78rem", fontWeight: 300, lineHeight: 1.7 }}>
            {review}
          </p>
        )}
      </div>
    </article>
  );
}

function FilmCard({ item }: { item: FilmFeedItem }) {
  const { film } = item;
  const meta = [film.director, film.yearReleased || null, film.runtime ? `${film.runtime} min` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="flex gap-5">
      <div className="shrink-0">
        {film.posterUrl ? (
          <Image
            src={film.posterUrl}
            alt={`${film.title} poster`}
            width={90}
            height={135}
            className="object-cover"
            style={{ borderRadius: "var(--radius-md)", opacity: 0.92 }}
          />
        ) : (
          <div
            style={{
              width: 90,
              height: 135,
              borderRadius: "var(--radius-md)",
              border: "1px dashed var(--theme-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span className="t-muted" style={{ fontSize: "0.6rem", letterSpacing: "0.08em" }}>
              {film.yearReleased}
            </span>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2 py-1">
        <div>
          <h2 className="t-accent" style={{ fontSize: "var(--text-base)", fontWeight: 400, lineHeight: 1.4 }}>
            {film.title}
          </h2>
          <p className="t-muted" style={{ fontSize: "var(--text-xs)", letterSpacing: "0.04em", marginTop: "2px" }}>
            {meta}
          </p>
        </div>
        <Stars rating={film.rating} />
        {film.review && (
          <p className="t-accent2" style={{ fontSize: "0.78rem", fontWeight: 300, lineHeight: 1.7 }}>
            {film.review}
          </p>
        )}
      </div>
    </article>
  );
}

type Filter = "all" | "book" | "film";

const FADE_OUT_MS = 200;
const FADE_OVERLAP_MS = 30;

function matchesFilter(item: FeedItem, filter: Filter): boolean {
  return filter === "all" || item.type === filter;
}

function FilterChips({
  active,
  onChange,
  labels,
}: {
  active: Filter;
  onChange: (filter: Filter) => void;
  labels: Record<Filter, string>;
}) {
  const filters: Filter[] = ["all", "book", "film"];

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-3 mb-14" role="tablist">
      {filters.map((filter) => {
        const isActive = active === filter;
        return (
          <button
            key={filter}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(filter)}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              fontSize: "0.78rem",
              letterSpacing: "0.08em",
              fontFamily: "inherit",
              color: isActive ? "var(--theme-accent)" : "var(--theme-muted)",
              borderBottom: isActive ? "1px solid var(--theme-accent)" : "1px solid transparent",
              paddingBottom: "2px",
              transition: "color 0.15s ease, border-color 0.15s ease",
            }}
          >
            {labels[filter]}
          </button>
        );
      })}
    </div>
  );
}

function FeedRow({ item, locale }: { item: FeedItem; locale: Locale }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="ff-section-label" style={{ fontSize: "0.6rem" }}>
        {formatDate(item.date, locale)}
      </p>
      {item.type === "book" && <BookCard item={item} locale={locale} />}
      {item.type === "film" && <FilmCard item={item} />}
    </div>
  );
}

export function RecomendacionesContent({
  items: itemsProp,
  currentlyReading,
}: {
  items: FeedItem[];
  currentlyReading: CurrentlyReading | null;
}) {
  const { locale, t } = useLanguage();
  const [filter, setFilter] = useState<Filter>("all");
  const [displayFilter, setDisplayFilter] = useState<Filter>("all");
  const [fadePhase, setFadePhase] = useState<"in" | "out">("in");
  const fadeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
    };
  }, []);

  function changeFilter(next: Filter) {
    if (next === filter) return;
    setFilter(next);

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setDisplayFilter(next);
      return;
    }

    if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
    setFadePhase("out");
    fadeTimeoutRef.current = setTimeout(() => {
      setDisplayFilter(next);
      setFadePhase("in");
    }, FADE_OUT_MS - FADE_OVERLAP_MS);
  }

  const filtered = itemsProp.filter((item) => matchesFilter(item, displayFilter));
  const showCurrentlyReading = currentlyReading && displayFilter === "book";
  const fadeClass = fadePhase === "out" ? "ff-filter-fade-out" : "ff-filter-fade-in";

  const filterLabels: Record<Filter, string> = {
    all: t["recs.filter.all"],
    book: t["recs.filter.books"],
    film: t["recs.filter.films"],
  };

  return (
    <>
      <main id="main-content" className="ff-page max-w-4xl mx-auto px-8 py-16 sm:py-24">
        <h1 className="text-2xl mb-2 t-accent" style={{ fontWeight: 300, letterSpacing: "-0.01em" }}>
          {t["recs.title"]}
        </h1>
        <p className="mb-8 t-muted" style={{ fontSize: "var(--text-xs)", letterSpacing: "0.1em" }}>
          {t["recs.subtitle"]}
        </p>

        <FilterChips active={filter} onChange={changeFilter} labels={filterLabels} />

        {showCurrentlyReading && (
          <div key={`cr-${displayFilter}`} className={`${fadeClass} mb-12`} style={{ borderLeft: "2px solid var(--theme-muted)", paddingLeft: "1rem" }}>
            <div className="flex items-center gap-2 mb-2">
              <p className="ff-section-label">{t["recs.currentlyReading"]}</p>
              <Image
                src="/exlibris.png"
                alt=""
                aria-hidden="true"
                width={22}
                height={17}
                style={{ width: 22, height: "auto", filter: "var(--exlibris-filter)" }}
              />
            </div>
            <a href={currentlyReading.bookUrl} target="_blank" rel="noopener noreferrer" className="ff-touch ff-cr-link">
              {currentlyReading.title}
              <span className="t-muted" style={{ fontWeight: 300 }}>
                {" "}
                · {currentlyReading.author}
              </span>
            </a>
          </div>
        )}

        {filtered.length === 0 ? (
          <p key={`list-${displayFilter}`} className={`${fadeClass} t-muted`} style={{ fontSize: "0.78rem" }}>
            {t["recs.empty"]}
          </p>
        ) : (
          <div key={`list-${displayFilter}`} className={`${fadeClass} flex flex-col gap-8`}>
            {filtered.map((item, index) => (
              <Fragment key={item.id}>
                {index > 0 && (
                  <div aria-hidden="true" className="ff-dot-divider">
                    <span>·</span>
                    <span>·</span>
                    <span>·</span>
                  </div>
                )}
                <FeedRow item={item} locale={locale} />
              </Fragment>
            ))}
          </div>
        )}
      </main>

      <footer className="max-w-4xl mx-auto px-8 py-8" style={{ borderTop: "1px solid var(--theme-border)" }}>
        <Link href="/" className="ff-back">
          {t["recs.back"]}
        </Link>
      </footer>
    </>
  );
}
