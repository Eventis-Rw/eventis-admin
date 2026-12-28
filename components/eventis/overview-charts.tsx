"use client";

import { useMemo, useState } from "react";

import { fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SeriesPoint {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export interface CategoryBar {
  label: string;
  value: number;
  color?: string;
}

/**
 * Interactive smooth Area + Line chart with hover crosshair and floating tooltip.
 */
export function AreaTrendChart({
  series,
  accentColor = "var(--primary)",
  unitLabel = "items",
  ariaLabel,
}: {
  series: SeriesPoint[];
  accentColor?: string;
  unitLabel?: string;
  ariaLabel: string;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const width = 680;
  const height = 220;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = useMemo(() => {
    const raw = Math.max(1, ...series.map((p) => p.value));
    if (raw <= 4) return 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    return Math.ceil(raw / magnitude) * magnitude;
  }, [series]);

  const coords = useMemo(() => {
    const count = Math.max(1, series.length);
    return series.map((point, index) => {
      const x =
        count === 1 ? padLeft + plotW / 2 : padLeft + (index / (count - 1)) * plotW;
      const y = padTop + plotH - (point.value / maxVal) * plotH;
      return { ...point, x, y };
    });
  }, [series, maxVal, plotW, plotH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return "";
    if (coords.length === 1) return `M ${coords[0]!.x} ${coords[0]!.y}`;
    let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i += 1) {
      const curr = coords[i]!;
      const next = coords[i + 1]!;
      const cpX = ((curr.x + next.x) / 2).toFixed(1);
      d += ` C ${cpX} ${curr.y.toFixed(1)}, ${cpX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    const baseY = (padTop + plotH).toFixed(1);
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    return `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  }, [coords, linePath, plotH]);

  const activePoint =
    hoveredIndex !== null && coords[hoveredIndex] ? coords[hoveredIndex] : null;
  const labelStride = series.length > 16 ? 5 : series.length > 8 ? 2 : 1;
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const gradientId = useMemo(
    () => `area-grad-${ariaLabel.replace(/[^a-z0-9]/gi, "").slice(0, 16)}`,
    [ariaLabel],
  );

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        className="h-auto w-full select-none overflow-visible"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((fraction) => {
          const y = padTop + plotH - fraction * plotH;
          const tickVal = Math.round(maxVal * fraction);
          return (
            <g key={fraction}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={fraction === 0 ? 0.9 : 0.55}
                strokeDasharray={fraction === 0 ? undefined : "3 4"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={11.5}
                fill="var(--muted-foreground)"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke={accentColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {activePoint ? (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padTop}
            y2={padTop + plotH}
            stroke={accentColor}
            strokeOpacity={0.45}
            strokeDasharray="3 3"
          />
        ) : null}

        {coords.map((point, index) => {
          const isHovered = hoveredIndex === index;
          const showTick =
            index === 0 || index === coords.length - 1 || index % labelStride === 0;
          const slotW = coords.length > 1 ? plotW / (coords.length - 1) : plotW;

          return (
            <g key={point.key}>
              {showTick ? (
                <text
                  x={point.x}
                  y={height - 7}
                  textAnchor="middle"
                  fontSize={11.5}
                  fill={isHovered ? "var(--foreground)" : "var(--muted-foreground)"}
                  fontWeight={isHovered ? 600 : 500}
                >
                  {point.label}
                </text>
              ) : null}

              {isHovered || (coords.length <= 14 && point.value > 0) ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isHovered ? 5.5 : 3}
                  fill={isHovered ? accentColor : "var(--card)"}
                  stroke={accentColor}
                  strokeWidth={isHovered ? 2.5 : 2}
                />
              ) : null}

              <rect
                x={Math.max(padLeft, point.x - slotW / 2)}
                y={padTop}
                width={slotW}
                height={plotH + padBottom}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(index)}
              />
            </g>
          );
        })}
      </svg>

      {activePoint ? (
        <div
          style={{
            left: `${Math.min(Math.max((activePoint.x / width) * 100, 12), 88)}%`,
            top: `${Math.max((activePoint.y / height) * 100 - 4, 4)}%`,
          }}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-border bg-card/95 px-3 py-1.5 shadow-xl backdrop-blur-md"
        >
          <p className="whitespace-nowrap text-xs font-medium text-muted-foreground">
            {activePoint.fullLabel}
          </p>
          <p className="whitespace-nowrap text-sm font-bold tabular-nums text-foreground">
            {fmtNumber(activePoint.value)}{" "}
            <span className="font-normal text-muted-foreground">{unitLabel}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Interactive Donut / Pie Chart with hover emphasis and dynamic center readout.
 */
export function InteractiveDonutChart({
  slices,
  centerLabel,
  ariaLabel,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  ariaLabel: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const radius = 54;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const activeSlice = hovered ? slices.find((s) => s.label === hovered) ?? null : null;
  const centerValue = activeSlice ? activeSlice.value : total;
  const centerSub = activeSlice
    ? `${total > 0 ? Math.round((activeSlice.value / total) * 100) : 0}% ${activeSlice.label}`
    : centerLabel;

  const arcs = useMemo(() => {
    if (total <= 0) return [];
    let offset = 0;
    return slices.map((slice) => {
      const length = (slice.value / total) * circumference;
      const entry = {
        ...slice,
        length,
        offset,
        pct: Math.round((slice.value / total) * 100),
      };
      offset += length;
      return entry;
    });
  }, [slices, total, circumference]);

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 152 152"
          role="img"
          aria-label={ariaLabel}
          className="h-40 w-40 -rotate-90 select-none"
          onMouseLeave={() => setHovered(null)}
        >
          <circle
            cx={76}
            cy={76}
            r={radius}
            fill="none"
            stroke="var(--muted)"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => {
            if (arc.value <= 0) return null;
            const isHovered = hovered === arc.label;
            const dimmed = hovered !== null && !isHovered;
            return (
              <circle
                key={arc.label}
                cx={76}
                cy={76}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${Math.max(arc.length - 2, 0)} ${circumference}`}
                strokeDashoffset={-arc.offset}
                strokeLinecap="butt"
                opacity={dimmed ? 0.35 : 1}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHovered(arc.label)}
              >
                <title>{`${arc.label}: ${arc.value} (${arc.pct}%)`}</title>
              </circle>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(centerValue)}
          </span>
          <span className="mt-0.5 max-w-[96px] truncate text-xs font-medium text-muted-foreground">
            {centerSub}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const isHovered = hovered === slice.label;
          return (
            <li
              key={slice.label}
              onMouseEnter={() => setHovered(slice.label)}
              onMouseLeave={() => setHovered(null)}
              className={cn(
                "flex cursor-default items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm transition-colors",
                isHovered && "bg-muted/60",
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: slice.color }}
                  aria-hidden
                />
                <span className="truncate font-medium text-foreground/90">{slice.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <span className="font-semibold text-foreground">{fmtNumber(slice.value)}</span>
                <span className="w-9 text-right text-xs text-muted-foreground">{pct}%</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Donezo-inspired rounded capsule 7-day bar chart with peak highlight and hover callout.
 */
export function WeeklyCapsuleBarChart({
  data,
  unitLabel = "signups",
  ariaLabel,
}: {
  data: SeriesPoint[];
  unitLabel?: string;
  ariaLabel: string;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((point) => point.value));
  const peakIndex = useMemo(() => {
    let bestIdx = -1;
    let bestVal = 0;
    data.forEach((point, index) => {
      if (point.value > bestVal) {
        bestVal = point.value;
        bestIdx = index;
      }
    });
    return bestIdx;
  }, [data]);

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex h-[206px] items-end justify-between gap-2.5 pt-8 sm:gap-3"
    >
      {data.map((point, index) => {
        const pct = point.value > 0 ? Math.max(14, Math.round((point.value / maxVal) * 100)) : 12;
        const isPeak = index === peakIndex && point.value > 0;
        const isHovered = hoveredIndex === index;
        const highlighted = isHovered || (hoveredIndex === null && isPeak);

        return (
          <div
            key={point.key}
            onMouseEnter={() => setHoveredIndex(index)}
            onMouseLeave={() => setHoveredIndex(null)}
            className="group relative flex h-full flex-1 flex-col items-center justify-end gap-2.5"
          >
            <div className="relative flex h-full w-full items-end justify-center">
              {highlighted ? (
                <div
                  style={{ bottom: `calc(${pct}% + 8px)` }}
                  className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground shadow-md"
                >
                  {fmtNumber(point.value)}
                </div>
              ) : null}

              <div
                title={`${point.fullLabel}: ${point.value} ${unitLabel}`}
                style={{ height: `${pct}%` }}
                className={cn(
                  "w-full max-w-[38px] rounded-full transition-all duration-300",
                  point.value === 0
                    ? "border border-dashed border-border bg-surface/70"
                    : highlighted
                      ? "bg-primary shadow-sm"
                      : "bg-primary/30 group-hover:bg-primary/60",
                )}
              />
            </div>

            <span
              className={cn(
                "text-xs font-semibold transition-colors",
                highlighted ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {point.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Clean horizontal bar chart for category / distribution breakdowns.
 */
export function HorizontalBarChart({
  items,
  emptyLabel = "No categorized records yet.",
}: {
  items: CategoryBar[];
  emptyLabel?: string;
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...items.map((item) => item.value));

  if (items.length === 0 || total === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">{emptyLabel}</p>
    );
  }

  return (
    <div className="space-y-3.5">
      {items.map((item, index) => {
        const widthPct = Math.max(6, Math.round((item.value / max) * 100));
        const sharePct = Math.round((item.value / total) * 100);
        const color = item.color ?? (index === 0 ? "var(--primary)" : "var(--accent)");
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium text-foreground">{item.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                <strong className="font-semibold text-foreground">{fmtNumber(item.value)}</strong>{" "}
                <span className="text-xs">({sharePct}%)</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                style={{ width: `${widthPct}%`, backgroundColor: color }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Donezo-inspired 180-degree semi-circle radial progress gauge.
 */
export function SemiCircleGauge({
  percentage,
  label,
  sublabel,
  metrics,
}: {
  percentage: number;
  label: string;
  sublabel: string;
  metrics: { label: string; value: number; color: string }[];
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = 68;
  const arcLength = Math.PI * radius;
  const filled = (clamped / 100) * arcLength;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center">
        <svg viewBox="0 0 180 108" role="img" aria-label={`${label}: ${clamped}%`} className="h-32 w-52">
          <path
            d="M 22 92 A 68 68 0 0 1 158 92"
            fill="none"
            stroke="var(--muted)"
            strokeWidth={16}
            strokeLinecap="round"
          />
          <path
            d="M 22 92 A 68 68 0 0 1 158 92"
            fill="none"
            stroke="var(--primary)"
            strokeWidth={16}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${arcLength}`}
            className="transition-all duration-500"
          />
        </svg>

        <div className="pointer-events-none absolute bottom-2 flex flex-col items-center text-center">
          <span className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {clamped}%
          </span>
          <span className="text-xs font-medium text-muted-foreground">{sublabel}</span>
        </div>
      </div>

      <div className="mt-4 w-full space-y-3 border-t border-border/70 pt-4">
        {metrics.map((metric) => {
          const val = Math.max(0, Math.min(100, Math.round(metric.value)));
          return (
            <div key={metric.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{metric.label}</span>
                <span className="font-semibold tabular-nums text-foreground">{val}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  style={{ width: `${val}%`, backgroundColor: metric.color }}
                  className="h-full rounded-full transition-all duration-500"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
