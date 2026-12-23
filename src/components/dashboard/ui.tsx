import type { ReactNode } from "react";
import { ChevronDown, Check } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/q2c/metrics";

export function Panel({
  id,
  eyebrow,
  title,
  subtitle,
  actions,
  takeaway,
  className,
  children,
  busy,
}: {
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  takeaway?: ReactNode;
  className?: string;
  children: ReactNode;
  busy?: boolean;
}) {
  return (
    <section id={id} className={cn("glass scroll-mt-6 p-5 md:p-6", className)}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          {eyebrow && (
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {eyebrow}
            </p>
          )}
          <h3 className="text-base font-semibold leading-snug text-foreground md:text-lg">
            {title}
          </h3>
          {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("transition-opacity duration-200", busy && "opacity-50")}>{children}</div>
      {takeaway && (
        <p className="mt-4 border-t border-glass-border pt-3 text-xs leading-relaxed text-muted-foreground">
          {takeaway}
        </p>
      )}
    </section>
  );
}

export interface PillOption {
  value: string;
  label: string;
  hint?: string | undefined;
}

export function PillSelect({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: PillOption[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className="glass-strong inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-foreground outline-none transition-colors hover:bg-neutral-soft focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <span className="text-muted-foreground">{label}</span>
        <span className="max-w-[12rem] truncate">{current?.label ?? value}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-80 min-w-[12rem] overflow-y-auto rounded-xl"
      >
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onSelect={() => onChange(o.value)}
            className="flex items-center justify-between gap-4 rounded-lg text-xs"
          >
            <span>
              {o.label}
              {o.hint && <span className="ml-2 text-muted-foreground">{o.hint}</span>}
            </span>
            {o.value === value && <Check className="h-3.5 w-3.5 text-foreground" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const deltaPill = cva(
  "tnum inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        good: "bg-favourable-soft text-favourable",
        bad: "bg-adverse-soft text-adverse",
        flat: "bg-neutral-soft text-muted-foreground",
      },
    },
    defaultVariants: { tone: "flat" },
  },
);

export function DeltaPill({
  tone,
  children,
  className,
}: { tone: Tone; children: ReactNode; className?: string } & VariantProps<typeof deltaPill>) {
  return <span className={cn(deltaPill({ tone }), className)}>{children}</span>;
}

export function StatusPill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "glass-strong inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PanelSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("glass animate-pulse p-6", className)}>
      <div className="h-4 w-1/3 rounded-full bg-neutral-soft" />
      <div className="mt-6 h-48 rounded-xl bg-neutral-soft/70" />
    </div>
  );
}

export function ChartTooltipBox({ children }: { children: ReactNode }) {
  return (
    <div className="glass-strong tnum rounded-xl px-3 py-2 text-xs text-foreground">{children}</div>
  );
}
