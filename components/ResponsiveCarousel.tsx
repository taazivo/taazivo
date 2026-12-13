"use client";

import { Children, useRef, useState, type ReactNode } from "react";
import "./responsive-carousel.css";

export function ResponsiveCarousel({ children, label, trackClassName, perView = 2 }: {
  children: ReactNode; label: string; trackClassName: string; perView?: 1 | 2;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const pageCount = Math.ceil(Children.count(children) / perView);

  function offsets(element: HTMLDivElement) {
    const first = element.children[0];
    if (!first) return [];
    const start = first.getBoundingClientRect().left;
    const limit = element.scrollWidth - element.clientWidth;
    return Array.from({ length: pageCount }, (_, page) => {
      const card = element.children[page * perView];
      return card ? Math.min(limit, card.getBoundingClientRect().left - start) : limit;
    });
  }

  function sync() {
    const element = track.current;
    if (!element) return;
    const positions = offsets(element);
    const nearest = positions.reduce((best, position, index) =>
      Math.abs(position - element.scrollLeft) < Math.abs(positions[best] - element.scrollLeft) ? index : best, 0);
    setActive(nearest);
  }

  return <div className={perView === 1 ? "responsive-carousel carousel-single" : "responsive-carousel"}>
    <div className={`carousel-track ${trackClassName}`} ref={track} onScroll={sync} tabIndex={0} aria-label={label}>
      {children}
    </div>
    {pageCount > 1 && <div className="carousel-dots" aria-label={`${label} pages`}>
      {Array.from({ length: pageCount }, (_, page) => <button key={page} aria-label={`Show ${label.toLowerCase()} page ${page + 1}`}
        aria-current={active === page ? "true" : undefined} type="button" onClick={() => {
          const element = track.current;
          if (!element) return;
          const left = offsets(element)[page];
          if (left != null) element.scrollTo({
            left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          });
        }} />)}
    </div>}
  </div>;
}
