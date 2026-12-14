import { motion } from "motion/react";

import { SCORE_PARTS, humanizeKey } from "@/lib/format";

/** Shows the backend's score parts exactly as returned. Nothing is recalculated here. */
export function ScoreBreakdown({ breakdown }: { breakdown: Record<string, number> }) {
  const entries = Object.entries(breakdown);
  if (!entries.length) {
    return (
      <p className="text-sm text-muted-foreground">
        The backend returned no score breakdown for this event.
      </p>
    );
  }
  return (
    <ul className="space-y-3.5">
      {entries.map(([key, value], index) => {
        const part = SCORE_PARTS[key];
        const max = part?.max ?? null;
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{part?.label ?? humanizeKey(key)}</span>
              <span className="data text-foreground">
                {value}
                {max !== null ? <span className="text-subtle">/{max}</span> : null}
              </span>
            </div>
            {max !== null ? (
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3">
                <motion.div
                  className="h-full rounded-full bg-brand"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }}
                  transition={{ duration: 0.7, delay: 0.08 * index, ease: [0.2, 0.7, 0.2, 1] }}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
