import type { DesignRequest } from "./design.js";

export function interpretMode(
  brief: string,
  existing: boolean,
): NonNullable<DesignRequest["mode"]> {
  if (
    /^(?:please )?(?:audit|critique|evaluate|assess|review (?:my|our|this|the|a|an|existing)\b)|\breview only\b/i.test(
      brief.trim(),
    ) &&
    !/^(?:review (?:a|an) (?:split shipment|transaction|order|payment|request))\b/i.test(
      brief.trim(),
    )
  )
    return "review";
  if (/\b(redesign|rework|overhaul|rethink|replace the layout)\b/i.test(brief)) return "redesign";
  if (
    existing ||
    /\b(extend|refine|existing|(preserve|keep) (our|the|current) (design system|style|navigation|layout|components|tokens)|add .+ to (my|our|the))\b/i.test(
      brief,
    )
  )
    return "extend";
  return "create";
}
export function interpretContext(brief: string, c: DesignRequest["context"], conflicts: string[]) {
  const constraints = [brief, ...(c?.constraints ?? []), c?.layout ?? ""].join(" ");
  const phone =
    /\b(phone only|phone-only|mobile only|mobile-only|narrow viewport|on mobile|no side.by.side|one column|single (pane|column))\b/i.test(
      constraints,
    );
  const wide =
    /\b(three panes|three columns|two panes|desktop only|wide desktop|side.by.side required)\b/i.test(
      constraints,
    );
  const compact = c?.device === "phone" || phone;
  if ((compact && wide) || (phone && c?.device === "desktop"))
    conflicts.push(
      "Single-pane and wide layout requirements conflict. Confirm the target width before implementation.",
    );
  const reduced =
    c?.motion === "reduced" ||
    /\b(no animation|without animation|reduced motion|disable motion|no motion)\b/i.test(
      constraints,
    );
  const novice = c?.experience
    ? c.experience === "novice"
    : /first.time|novice|beginner|occasional/i.test(c?.audience ?? "");
  const expert = c?.experience
    ? c.experience === "expert"
    : /expert|operator|specialist|professional/i.test(c?.audience ?? "");
  const density = c?.density ?? (novice ? "comfortable" : expert ? "compact" : "standard");
  const inputs = c?.input ?? [];
  const adjustments = [
    c?.navigation ? `Keep navigation via ${c.navigation}.` : "",
    c?.layout && !compact ? `Retain ${c.layout}.` : "",
    c?.direction === "rtl"
      ? "Use logical start and end. Mirror navigation, preserve numeric order."
      : "",
    c?.locale ? `Format dates, numbers and plurals for ${c.locale}.` : "",
    inputs.includes("keyboard") ? "Expose shortcut hints and preserve focus after updates." : "",
    inputs.includes("touch")
      ? "Separate touch targets. Provide a visible alternative to swipes."
      : "",
    inputs.includes("pointer") ? "Keep hover actions available on focus." : "",
    inputs.includes("assistive") ? "Group labels by task. Announce status changes once." : "",
    ...(c?.accessibility ?? []),
  ]
    .filter(Boolean)
    .join(" ");
  return { compact, wide, reduced, novice, expert, density, adjustments };
}
