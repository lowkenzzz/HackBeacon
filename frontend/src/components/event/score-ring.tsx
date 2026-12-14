import { motion } from "motion/react";

import { cn } from "@/lib/utils";

/** The backend's match score, drawn as given. The ring assumes the documented 0–100 scale. */
export function ScoreRing({
  score,
  size = 52,
  className,
}: {
  score: number;
  size?: number;
  className?: string;
}) {
  const stroke = size >= 72 ? 5 : 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = Math.max(0, Math.min(1, score / 100));
  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Match score ${score} out of 100`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-surface-3"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="stroke-brand"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - fraction) }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1], delay: 0.1 }}
        />
      </svg>
      <span
        className={cn(
          "data absolute inset-0 flex items-center justify-center font-medium text-foreground",
          size >= 72 ? "text-2xl" : "text-[15px]",
        )}
      >
        {score}
      </span>
    </div>
  );
}
