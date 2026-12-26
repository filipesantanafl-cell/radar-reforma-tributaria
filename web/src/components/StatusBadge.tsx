"use client";

import { AlertCircle, Scale, ShieldCheck } from "lucide-react";
import { STATUS_META, type StatusCerteza } from "@/types/radar";

interface StatusBadgeProps {
  status: StatusCerteza;
  compact?: boolean;
}

const STYLES: Record<StatusCerteza, string> = {
  oficial:
    "bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  analise:
    "bg-blue-50 text-blue-800 border-blue-200/90 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
  especulacao:
    "bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
};

const ICONS = {
  oficial: ShieldCheck,
  analise: Scale,
  especulacao: AlertCircle,
};

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const Icon = ICONS[status];
  const meta = STATUS_META[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold uppercase tracking-wide ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      } ${STYLES[status]}`}
    >
      <Icon className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} aria-hidden="true" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
