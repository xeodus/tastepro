import { z } from "zod";
import { estimateTokens } from "./budget.js";
import type { ContentLoader } from "./content/loader.js";
import { computeContrast } from "./contrast.js";
import type { SearchService } from "./search.js";
import { summarize, tokenize } from "./text.js";
import { components, matchWorkflow, websites } from "./workflows.js";

const notes = z.array(z.string().trim().min(1).max(180)).max(12);
export const DesignRequestSchema = z
  .object({
    brief: z.string().trim().min(1).max(2400),
    platform: z.enum(["auto", "web", "ios", "android"]).optional(),
    surface: z.enum(["website", "application", "screen", "component", "design-system"]).optional(),
    mode: z.enum(["create", "extend", "review", "redesign"]).optional(),
    context: z
      .object({
        audience: z.string().max(160).optional(),
        stack: z.string().max(160).optional(),
        domain: z.string().max(80).optional(),
        components: notes.optional(),
        constraints: notes.optional(),
        tokens: z
          .record(z.string().regex(/^[a-zA-Z][\w.-]{0,48}$/), z.string().max(100))
          .refine((v) => Object.keys(v).length <= 32, "At most 32 token roles")
          .optional(),
      })
      .strict()
      .optional(),
    previous: z
      .object({ snapshot: z.string().max(128), ids: notes })
      .strict()
      .optional(),
    alternatives: z.boolean().optional(),
    maxTokens: z.number().int().min(512).max(24000).optional(),
  })
  .strict();

export type DesignRequest = z.infer<typeof DesignRequestSchema>;
type Platform = "ios" | "android" | "web";
const guidance = {
  web: [
    "Use semantic HTML, visible keyboard focus and logical tab order. Stack secondary panes before compressing labels. Restore scroll on Back.",
    "Exercise keyboard-only navigation, 200% zoom and a narrow viewport with long translated labels.",
  ],
  ios: [
    "SwiftUI · Respect safe areas, text styles and Dynamic Type. Adapt to available width and provide alternatives to gestures.",
    "Test VoiceOver reading order, largest text, dark appearance and split view on iPad.",
  ],
  android: [
    "Jetpack Compose · Use Material semantic roles, scalable type and window size classes. Preserve state across configuration changes.",
    "Test TalkBack order, large fonts, system Back, IME visibility and resizing during the task.",
  ],
} as const;
const stackFor = (text: string): Platform | undefined =>
  /\b(ios|iphone|ipad|swiftui|uikit)\b/i.test(text)
    ? "ios"
    : /\b(android|jetpack|compose ui|compose screen|compose app)\b/i.test(text)
      ? "android"
      : /\b(web|website|react dom|html|browser)\b/i.test(text)
        ? "web"
        : undefined;
const score = (keys: string, terms: Set<string>) =>
  keys.split(" ").filter((k) => terms.has(k)).length;
function best<T extends readonly string[]>(items: readonly T[], terms: Set<string>) {
  return items
    .map((item) => ({ item, n: score(item[1]!, terms) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)[0]?.item;
}
const applicationAdvice: Record<string, { trust: string[]; avoid: string[] }> = {
  "b2b-saas": {
    trust: ["Workspace, role and active owner", "Last saved time and actor"],
    avoid: ["Applying an action across tenants without showing scope"],
  },
  "developer-tools": {
    trust: ["Target environment and revision", "Time of the last successful check"],
    avoid: ["Mixing staging and production in the same action"],
  },
  "fintech-payments": {
    trust: ["Currency, effective timestamp and settlement state", "Visible fees and total debit"],
    avoid: ["Treating a pending balance as spendable"],
  },
  "healthcare-wellness": {
    trust: ["Who can see the answers", "Save and submission status"],
    avoid: ["Exposing patient details in generic notifications"],
  },
  "ecommerce-dtc": {
    trust: ["Variant, quantity and actual total", "Delivery date and refund state"],
    avoid: ["Substituting an unavailable item silently"],
  },
};
const siteTokens: Record<string, [string, string, string, string]> = {
  editorial: [
    "#FAF7EF",
    "#221C18",
    "#903626",
    "Serif headlines, restrained sans labels, generous leading.",
  ],
  hospitality: [
    "#F8F3E6",
    "#202D22",
    "#674427",
    "Humanist serif, tabular times and a quiet sans for prices.",
  ],
  shop: ["#FAFAF9", "#171717", "#224C67", "Neutral sans, medium product names and aligned prices."],
  portfolio: [
    "#F5F4EF",
    "#121212",
    "#87331E",
    "Condensed display titles and compact monospaced credits.",
  ],
  service: [
    "#FFFFFF",
    "#142132",
    "#154C91",
    "Plain sans, strong headings and short readable lines.",
  ],
  marketing: ["#F3F6FF", "#101B37", "#293BBB", "Bold geometric display with open sans body text."],
};

export class DesignService {
  constructor(
    private loader: ContentLoader,
    private search: SearchService,
  ) {}
  async recommend(input: DesignRequest) {
    const req = DesignRequestSchema.parse(input);
    const { brief, context, previous, maxTokens = 1800 } = req;
    const words = new Set(tokenize(brief));
    const snapshot = (await this.loader.stats()).contentHash;
    const conflicts: string[] = [];
    const continuity = previous?.snapshot === snapshot ? previous.ids : [];
    if (previous && previous.snapshot !== snapshot)
      conflicts.push("Previous snapshot changed. Recheck prior choices.");
    const explicit = req.platform === "auto" ? undefined : req.platform;
    const inferred =
      stackFor(brief) ??
      stackFor(context?.stack ?? "") ??
      (/^compose$/i.test(context?.stack?.trim() ?? "") ? "android" : undefined);
    const platform = explicit ?? inferred ?? "web";
    const multiple =
      !explicit && /\b(ios|swiftui|iphone)\b/i.test(brief) && /\b(android|jetpack)\b/i.test(brief);
    if (multiple) conflicts.push("Guidance below is for iOS only. Request Android separately.");
    if (explicit && inferred && explicit !== inferred)
      conflicts.push("Explicit platform overrides conflicting platform cues.");
    const candidate = matchWorkflow(brief);
    const site = best(websites, words);
    const component = best(components, words);
    const hasWebsite =
      platform === "web" &&
      /\b(website|homepage|landing page|marketing site|portfolio|blog)\b/i.test(brief);
    const surface =
      req.surface ??
      (/\bdesign system\b/i.test(brief)
        ? "design-system"
        : hasWebsite
          ? "website"
          : component &&
              (words.has("component") ||
                (!candidate &&
                  !words.has("screen") &&
                  !words.has("app") &&
                  !words.has("application")))
            ? "component"
            : candidate || words.has("app")
              ? "application"
              : site && platform === "web"
                ? "website"
                : "application");
    if (surface === "website" && platform !== "web")
      throw new Error(
        "A website requires web. Choose application or screen for a native platform.",
      );
    const mode =
      req.mode ??
      (context?.components?.length || context?.tokens || previous ? "extend" : "create");
    const flow = surface === "application" || surface === "screen" ? candidate : undefined;
    const page = surface === "website" ? site : undefined;
    const widget = surface === "component" ? component : undefined;
    const isSystem = surface === "design-system";
    const known = Boolean(page || widget || flow || isSystem);
    const task = flow?.task ?? page?.[0] ?? widget?.[0] ?? surface;
    const domainHint = context?.domain?.replace(/^domain\//, "");
    const inferredDomain = (await this.search.domainsForQuery(brief))[0];
    const requestedDomain =
      domainHint ?? flow?.domain ?? page?.[2] ?? inferredDomain ?? "product-surfaces";
    const domain = await this.loader.pack(`domain/${requestedDomain}`);
    if (domainHint && domain?.kind !== "domain")
      conflicts.push("Domain unavailable. Use taste_search to select a domain ID.");
    const siteMode = surface === "website";
    const previousStyle = continuity.find((id) =>
      id.startsWith(siteMode ? "direction/" : "app-style/"),
    );
    const light = /\b(no|avoid|without) dark\b|\blight (mode|theme)\b/i.test(brief);
    const dark = words.has("dark") && !light;
    const styleId = siteMode
      ? `direction/${dark ? "dark-room" : (page?.[3] ?? "one-motif")}`
      : "app-style/" +
        (dark
          ? "data-terminal"
          : light
            ? "achromatic-ledger"
            : (flow?.style ?? "achromatic-ledger"));
    const prior =
      previousStyle && mode !== "redesign" && !dark && !light
        ? await this.loader.pack(previousStyle)
        : null;
    const style = prior ?? (await this.loader.pack(styleId));
    const appStyle = style?.kind === "app-style" ? style : undefined;
    const pattern = flow?.pattern ?? widget?.[2];
    const ids = [
      pattern ? `app-pattern/${pattern}` : undefined,
      style?.id,
      domain?.id,
      appStyle && flow && platform === "web" ? `app-shell/${appStyle.shell}` : undefined,
    ].filter((s): s is string => !!s);
    const evidence = [];
    for (const id of ids) {
      const pack = await this.loader.pack(id);
      if (!pack) {
        conflicts.push(`Missing evidence ${id}`);
        continue;
      }
      const { source, license, commit } = pack.provenance;
      evidence.push({ id, source, license, commit });
    }
    const color = siteTokens[page?.[0] ?? "marketing"]!;
    const night = siteMode && style?.id === "direction/dark-room";
    const role = (key: string, fallback: string) => {
      const value = appStyle?.tokens[key];
      return typeof value === "string" ? value : fallback;
    };
    const tokens: Record<string, string> = {
      background: role("ground", night ? "#121212" : color[0]),
      text: role("text", night ? "#FAF7EF" : color[1]),
      accent: role("accent", night ? "#FFD685" : color[2]),
      spacing: "4 / 8 / 12 / 16 / 24 / 32",
      ...context?.tokens,
    };
    // Only compare opaque, resolved colors. Preserve any supplied project roles.
    const opaque = /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i;
    for (const roleName of ["text", "accent"]) {
      const foreground = tokens[roleName]!;
      const background = tokens.background!;
      if (!opaque.test(foreground) || !opaque.test(background)) {
        conflicts.push(
          `Resolve ${roleName} and background in each theme before checking contrast.`,
        );
      } else {
        const check = computeContrast(foreground, background);
        if (!check.aaNormal)
          conflicts.push(
            roleName +
              " contrast on background is " +
              check.ratio +
              ":1. Use a different role for normal text (minimum 4.5:1).",
          );
      }
    }
    const adaptation = `${guidance[platform][0]} ${platform === "web" ? "" : (flow?.[platform] ?? "")}`;
    const systemLayout =
      "Map semantic roles to component states. Resolve aliases across themes, then exercise controls in a compact and a spacious composition.";
    const layout =
      flow?.layout ??
      page?.[4] ??
      widget?.[3] ??
      (isSystem
        ? systemLayout
        : "Identify the primary task. Put its current state, next action and recovery path together before introducing secondary controls.");
    const playbook =
      domain?.kind === "domain" && (siteMode || !domain.launchTier)
        ? domain.playbook
        : (await this.loader.domains()).find((d) => d.id === "domain/product-surfaces")?.playbook;
    const states = [
      flow?.recovery ??
        (siteMode
          ? "Preserve readable text and a direct next step even when media fails."
          : "Show pending, disabled, invalid and completed states without layout shifts."),
      "Distinguish first use, no matches, permission loss and service failure. Give each a specific next step.",
    ];
    const checks = [
      flow?.verify ?? "Complete the primary task, interrupt it and return without losing place.",
      guidance[platform][1],
      "Verify contrast in each theme, RTL reading order and reduced motion. Render and inspect again after corrections.",
    ];
    const output = {
      schemaVersion: 1,
      snapshot,
      task,
      platform,
      surface,
      mode,
      coverage: known ? "authored, pending independent review" : "general guidance only",
      assumptions:
        explicit || inferred ? [] : ["Assumed web. Specify ios or android for native guidance."],
      clarification: multiple
        ? "Which platform should lead? Request a separate pass per platform."
        : known
          ? undefined
          : "Who uses this interface, what task must succeed and which platform is targeted?",
      conflicts,
      layout,
      states,
      checks,
      tokens,
      adaptation: adaptation.trim(),
      evidence,
      direction:
        style?.kind === "direction" || style?.kind === "app-style"
          ? style.name
          : "Use the existing visual language",
      rationale:
        style?.kind === "direction" || style?.kind === "app-style"
          ? summarize(style.idea, 320)
          : undefined,
      typography: siteMode
        ? color[3]
        : "Use platform text styles, tabular numeric columns, one emphasized title and readable secondary labels.",
      motion:
        "Use motion for spatial changes only. Keep task completion visible with animation disabled.",
      policy:
        mode === "review"
          ? "Compare the rendered baseline with these criteria. Report observed issues separately from suggestions."
          : mode === "create"
            ? "Use one direction. Verify semantic token pairs before applying them."
            : "Reuse existing components and tokens first. Explain any proposed deviation and preserve established interactions.",
      reuse: context?.components ?? [],
      constraints: context?.constraints ?? [],
      audience: context?.audience,
      stack: context?.stack,
      domainAdvice:
        !siteMode && applicationAdvice[requestedDomain]
          ? applicationAdvice[requestedDomain]
          : playbook
            ? { trust: playbook.trust.slice(0, 2), avoid: playbook.antiPatterns.slice(0, 2) }
            : undefined,
      alternatives: req.alternatives
        ? [
            siteMode
              ? "Try a type-led composition when product imagery is unavailable."
              : "Use progressive disclosure for occasional users instead of persistent secondary panels.",
          ]
        : undefined,
      truncated: false,
    };
    if (estimateTokens(output) <= maxTokens) return output;
    output.truncated = true;
    output.domainAdvice = undefined;
    output.rationale = undefined;
    output.alternatives = undefined;
    if (estimateTokens(output) <= maxTokens) return output;
    output.checks = checks.slice(0, 2);
    output.states = states.slice(0, 1);
    const { motion: _motion, typography: _typography, ...compact } = output;
    while (estimateTokens(compact) > maxTokens && evidence.length > 1) evidence.pop();
    if (estimateTokens(compact) > maxTokens)
      throw new Error(
        "Insufficient budget for required decisions and supplied context. Increase maxTokens or shorten context.",
      );
    return compact;
  }
}
export type DesignResult = Awaited<ReturnType<DesignService["recommend"]>>;
