import { cn } from "@/lib/utils";

export function Table({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table
        className={cn(
          "w-full min-w-[720px] border-collapse text-left text-sm tabular-nums [&_tbody_tr:nth-child(even)]:bg-surface/35 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-muted/55",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function Th({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-r border-border/90 bg-surface/90 px-4 py-3 text-[11px] font-bold uppercase tracking-[0.07em] text-foreground/75 last:border-r-0",
        className,
      )}
      {...props}
    />
  );
}

export function Td({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        "border-b border-r border-border/75 px-4 py-3.5 align-middle last:border-r-0",
        className,
      )}
      {...props}
    />
  );
}
