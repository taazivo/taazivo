"use client";

import { ArrowUpRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

const devices = {
  Desktop: { width: 1440, height: 900 },
  Tablet: { width: 768, height: 900 },
  Mobile: { width: 390, height: 844 },
} as const;

export const storefrontPreviewDevices = ["Desktop", "Tablet", "Mobile"] as const;
export type StorefrontPreviewDevice = keyof typeof devices;

export function StorefrontPreview({ src, title, device }: {
  src: string;
  title: string;
  device: StorefrontPreviewDevice;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  const { width, height } = devices[device];
  const scale = available ? Math.min(1, available / width) : 1;

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    setAvailable(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div className="cms-preview-pane">
    <div className="cms-preview-heading">
      <h3>{title}</h3>
      <a className="admin-text-link" href={src} target="_blank" rel="noopener"
        aria-label={`Open ${title} in a new tab`}>Open in new tab <ArrowUpRight size={14} aria-hidden="true" /></a>
    </div>
    <div className="cms-viewport">
      <div className="cms-frame-width" ref={viewport}>
        <div className="cms-scaled-frame" style={{ width: width * scale, height: height * scale }}>
          <iframe key={src} title={title} src={src} width={width} height={height} loading="lazy"
            style={{ transform: `scale(${scale})` }} />
        </div>
      </div>
    </div>
  </div>;
}
