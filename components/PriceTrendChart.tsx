"use client";

import "./price-trend.css";
import { useId } from "react";
import { dateLabel, money, type PricePoint } from "@/lib/storefrontCatalog";

type ChartSeries = { name: string; points: PricePoint[]; color?: string };

export function PriceTrendChart({ series, unit, title, compact = false }: {
  series: ChartSeries[]; unit: string; title: string; compact?: boolean;
}) {
  const gradientId = useId();
  const points = series.flatMap((entry) => entry.points);
  if (!points.length) return <div className="price-chart-empty">Price history is currently unavailable for this item.</div>;

  const dates = [...new Set(points.map((point) => point.date))].sort();
  const prices = points.map((point) => point.price);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const range = Math.max(rawMax - rawMin, Math.max(2, rawMax * .13));
  const idealStep = range / 4;
  const magnitude = 10 ** Math.floor(Math.log10(idealStep));
  const step = ([1, 2, 5, 10].find((multiple) => multiple * magnitude >= idealStep) ?? 10) * magnitude;
  const min = Math.max(0, Math.floor((rawMin - step / 2) / step) * step);
  const max = Math.max(min + step * 2, Math.ceil((rawMax + step / 2) / step) * step);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step);
  const width = compact ? 420 : 660;
  const height = compact ? 184 : 249;
  const left = compact ? 47 : 61;
  const right = width - 21;
  const top = 14;
  const bottom = height - 31;
  const xAt = (date: string) => dates.length === 1 ? (left + right) / 2 : left + 8 + dates.indexOf(date) / (dates.length - 1) * (right - left - 14);
  const yAt = (price: number) => top + (max - price) / (max - min) * (bottom - top);
  const labelStep = Math.max(1, Math.ceil(dates.length / 7));
  const labels = dates.filter((_, index) => index % labelStep === 0 && dates.length - 1 - index >= labelStep).concat(dates.slice(-1));
  const summary = series.map((entry) => `${entry.name}: ${entry.points.map((point) =>
    `${dateLabel.format(new Date(point.date))} ₹${money(point.price)}`).join(", ")}`).join(". ");

  return <svg className="price-trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}. ${summary}`}>
    <defs><linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor="#91d94e" stopOpacity=".44" />
      <stop offset="100%" stopColor="#c7efa6" stopOpacity=".12" />
    </linearGradient></defs>
    <rect x={left} y={top} width={right - left} height={bottom - top} fill="#fcfdfb" />
    {ticks.map((tick) => <g key={tick}>
      <line x1={left} x2={right} y1={yAt(tick)} y2={yAt(tick)} stroke="#e5ebe3" />
      <text x={left - 10} y={yAt(tick) + 4} textAnchor="end" className="price-chart-label">₹{money(tick)}</text>
    </g>)}
    {labels.map((date) => <g key={date}>
      <line x1={xAt(date)} x2={xAt(date)} y1={top} y2={bottom} stroke="#e5ebe3" />
      <text x={xAt(date)} y={bottom + 18} textAnchor="middle" className="price-chart-label">{dateLabel.format(new Date(date))}</text>
    </g>)}
    <path d={`M${left} ${top}V${bottom}H${right}`} fill="none" stroke="#aeb9aa" />
    {series.map((entry, index) => {
      if (!entry.points.length) return null;
      const color = entry.color ?? "#229615";
      const coords = entry.points.map((point) => [xAt(point.date), yAt(point.price)]);
      const line = coords.map(([x, y]) => `${x},${y}`).join(" ");
      const [[firstX]] = coords;
      const [lastX, lastY] = coords.at(-1)!;
      const badge = `₹${money(entry.points.at(-1)!.price)}/${unit}`;
      const badgeWidth = Math.max(58, badge.length * 7.6 + 12);
      const badgeX = Math.min(right - badgeWidth + 8, Math.max(left, lastX - badgeWidth / 2));
      const badgeY = Math.max(0, lastY - 34);
      return <g key={entry.name}>
        {index === 0 && series.length === 1 && coords.length > 1 && <polygon points={`${firstX},${bottom} ${line} ${lastX},${bottom}`} fill={`url(#${gradientId})`} />}
        <polyline points={line} stroke={color} strokeWidth={compact ? 2.4 : 3} strokeLinejoin="round" fill="none" />
        {coords.map(([x, y], position) => (coords.length < 15 || position === coords.length - 1) &&
          <circle key={position} cx={x} cy={y} r={position === coords.length - 1 ? 5.6 : 4}
            fill={position === coords.length - 1 ? color : "#fbfff7"} stroke={color} strokeWidth="2">
            <title>{`${dateLabel.format(new Date(entry.points[position].date))}: ₹${money(entry.points[position].price)}/${unit}`}</title>
          </circle>)}
        <rect x={badgeX} y={badgeY} rx="7" width={badgeWidth} height="24" fill={color} />
        <text x={badgeX + badgeWidth / 2} y={badgeY + 16} textAnchor="middle" fill="white" className="price-chart-badge">{badge}</text>
      </g>;
    })}
  </svg>;
}

export function PriceSparkline({ points }: { points: PricePoint[] }) {
  const id = useId();
  if (points.length < 2) return null;
  const values = points.map((point) => point.price);
  const min = Math.min(...values) - .5;
  const max = Math.max(...values) + .5;
  const coordinates = points.map((point, index) => `${2 + index / (points.length - 1) * 94},${24 - (point.price - min) / (max - min) * 20}`).join(" ");
  return <svg className="price-sparkline" viewBox="0 0 98 28" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="#96d747" stopOpacity=".42" /><stop offset="100%" stopColor="#d7f5bd" stopOpacity=".08" /></linearGradient></defs>
    <polygon points={`2,28 ${coordinates} 96,28`} fill={`url(#${id})`} />
    <polyline points={coordinates} stroke="#46af19" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
