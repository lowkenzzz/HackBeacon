import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleSlash,
  CircleX,
  ShieldQuestion,
} from "lucide-react";

import { Pill, type Tone } from "@/components/atoms";
import { eligibilityTone, statusView, type EligibilityTone, type StatusTone } from "@/lib/format";

const ELIGIBILITY: Record<EligibilityTone, { tone: Tone; icon: typeof CircleCheck }> = {
  eligible: { tone: "success", icon: CircleCheck },
  likely: { tone: "info", icon: CircleDashed },
  unclear: { tone: "neutral", icon: CircleHelp },
  not: { tone: "danger", icon: CircleX },
};

export function EligibilityBadge({ label }: { label: string }) {
  const view = ELIGIBILITY[eligibilityTone(label)];
  return (
    <Pill tone={view.tone} icon={view.icon}>
      {label || "Unclear"}
    </Pill>
  );
}

const STATUS: Record<StatusTone, { tone: Tone; icon: typeof CircleCheck }> = {
  open: { tone: "success", icon: CircleCheck },
  unverified: { tone: "warning", icon: ShieldQuestion },
  closed: { tone: "neutral", icon: CircleSlash },
  cancelled: { tone: "danger", icon: Ban },
  other: { tone: "neutral", icon: CircleHelp },
};

export function StatusBadge({ status }: { status: string }) {
  const view = statusView(status);
  const style = STATUS[view.tone];
  return (
    <Pill tone={style.tone} icon={style.icon} title={view.hint}>
      {view.label}
    </Pill>
  );
}
