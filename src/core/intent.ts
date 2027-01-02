import type { DesignRequest } from "./design.js";

export function interpretMode(
  brief: string,
  existing: boolean,
): NonNullable<DesignRequest["mode"]> {
  const request = brief.trim().replace(/^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?/i, "");
  // "Review" can be an operator action inside the product or an instruction
  // to inspect its design. Prefer explicit UI and evaluation cues.
  const critique =
    /^(?:audit(?!\s+(?:log|trail|history|events?)\b)|critique|evaluate|assess)\b/i.test(request);
  const review =
    /^review\b/i.test(request) &&
    (/^(?:review (?:my|our|this|the|existing)\b)/i.test(request) ||
      (/^review (?:a|an)\b/i.test(request) &&
        (/\b(screen|view|interface|usability|accessibility|design|layout|readability|flow|page|panel|form|dashboard|UI|UX)\b/i.test(
          request,
        ) ||
          !/^review (?:a|an) (?:split shipment|transaction|order|payment|request)\b/i.test(
            request,
          ))));
  if (critique || review || /\breview only\b/i.test(brief)) return "review";
  if (/\b(redesign|rework|overhaul|rethink|replace the layout)\b/i.test(brief)) return "redesign";
  if (
    existing ||
    /^(?:improve|update|modify|adjust)\b.*\b(?:my|our|this|current|existing)\b/i.test(request) ||
    /\b(?:keep|retain|preserve) (?:our|my|existing|current) (?:\w+ ){0,3}(?:tabs|navigation|components|tokens|layout|styles?)\b/i.test(
      brief,
    ) ||
    /\b(extend|refine|existing|(preserve|keep) (our|the|current) (design system|style|navigation|layout|components|tokens)|add .+ to (my|our|the))\b/i.test(
      brief,
    )
  )
    return "extend";
  return "create";
}
export function interpretContext(brief: string, c: DesignRequest["context"], conflicts: string[]) {
  const constraints = [brief, ...(c?.constraints ?? []), c?.layout ?? ""].join(" ");
  const responsive =
    /\b(mobile|phones?)\b/i.test(constraints) && /\b(desktop|wide screens?)\b/i.test(constraints);
  const phone =
    (!responsive && /\bon mobile\b/i.test(constraints)) ||
    /\b(phone only|phone-only|mobile only|mobile-only|narrow viewport|no side.by.side|one column|single (pane|column))\b/i.test(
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
  return { compact, responsive, wide, reduced, novice, expert, density, adjustments };
}
