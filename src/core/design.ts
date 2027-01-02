import { z } from "zod";
import { VERSION } from "../version.js";
import { estimateTokens } from "./budget.js";
import { composePage } from "./composition.js";
import type { ContentLoader } from "./content/loader.js";
import { computeContrast } from "./contrast.js";
import { interpretContext, interpretMode } from "./intent.js";
import type { SearchService } from "./search.js";
import { stemTerm, summarize, tokenize } from "./text.js";
import { components, matchWorkflow, websites } from "./workflows.js";

const notes = z.array(z.string().trim().min(1).max(180)).max(12);
const conventions = {
  tokens: z
    .record(z.string().regex(/^[a-zA-Z][\w.-]{0,48}$/), z.string().max(100))
    .refine((v) => Object.keys(v).length <= 32, "At most 32 token roles")
    .optional(),
  density: z.enum(["compact", "standard", "comfortable"]).optional(),
  motion: z.enum(["standard", "reduced"]).optional(),
  navigation: z.string().trim().min(1).max(160).optional(),
  typography: z.string().trim().min(1).max(180).optional(),
};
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
        ...conventions,
        device: z.enum(["phone", "tablet", "desktop", "adaptive"]).optional(),
        input: z
          .array(z.enum(["touch", "pointer", "keyboard", "assistive"]))
          .max(4)
          .optional(),
        experience: z.enum(["novice", "regular", "expert"]).optional(),
        layout: z.string().trim().min(1).max(160).optional(),
        preserve: notes.optional(),
        accessibility: notes.optional(),
        direction: z.enum(["ltr", "rtl"]).optional(),
        locale: z.string().trim().min(1).max(48).optional(),
      })
      .strict()
      .optional(),
    previous: z
      .object({
        snapshot: z.string().max(128),
        ids: notes,
        engine: z.string().max(80).optional(),
        platform: z.enum(["web", "ios", "android"]).optional(),
        ...conventions,
      })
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
    const { brief, context: project, previous, maxTokens = 1800 } = req;
    const words = new Set(tokenize(brief));
    const snapshot = (await this.loader.stats()).contentHash;
    const conflicts: string[] = [];
    if (previous?.engine && previous.engine !== VERSION)
      conflicts.push("Previous engine changed. Recheck prior decisions.");
    if (previous && previous.snapshot !== snapshot)
      conflicts.push("Previous snapshot changed. Recheck prior choices.");
    const explicit = req.platform === "auto" ? undefined : req.platform;
    const inferred =
      stackFor(brief) ??
      stackFor(project?.stack ?? "") ??
      (/^compose$/i.test(project?.stack?.trim() ?? "") ? "android" : undefined);
    const platform = explicit ?? inferred ?? "web";
    const compatible =
      previous?.snapshot === snapshot &&
      (!previous.engine || previous.engine === VERSION) &&
      (!previous.platform || previous.platform === platform);
    if (previous?.platform && previous.platform !== platform)
      conflicts.push("Platform changed. Select native conventions again.");
    const mode =
      req.mode ??
      interpretMode(
        brief,
        Boolean(
          project?.components?.length ||
            project?.tokens ||
            previous ||
            project?.navigation ||
            project?.preserve?.length,
        ),
      );
    const inherited = compatible && mode !== "redesign" ? previous : undefined;
    const context = {
      ...inherited,
      ...project,
      tokens: { ...inherited?.tokens, ...project?.tokens },
    };
    const continuity = inherited?.ids ?? [];
    const intent = interpretContext(brief, context, conflicts);
    const multiple =
      !explicit && /\b(ios|swiftui|iphone)\b/i.test(brief) && /\b(android|jetpack)\b/i.test(brief);
    if (multiple) conflicts.push("Guidance below is for iOS only. Request Android separately.");
    if (explicit && inferred && explicit !== inferred)
      conflicts.push("Explicit platform overrides conflicting platform cues.");
    const candidate = matchWorkflow(brief);
    const siteTerms = new Set([...words, ...Array.from(words, stemTerm)]);
    // A venue or business label alone says little about the visitor's task.
    const eventSite =
      ["exhibition", "festival", "programme", "workshop"].some((t) => siteTerms.has(t)) &&
      ["session", "book", "booking", "reserve", "availability", "ticket", "schedule"].some((t) =>
        siteTerms.has(t),
      );
    const site = eventSite
      ? websites.find(([name]) => name === "exhibition")
      : best(websites, siteTerms);
    const component = best(components, words);
    const hasWebsite =
      platform === "web" &&
      /\b(website|homepage|landing page|marketing site|portfolio|blog)\b/i.test(brief);
    const surface =
      req.surface ??
      (/\bdesign system\b/i.test(brief) &&
      !/\b(keep|use|using|follow|preserve|respect|match|within|reuse)\s+(?:\w+\s+){0,3}design system\b/i.test(
        brief,
      )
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
            : candidate || words.has("app") || words.has("application")
              ? "application"
              : site && platform === "web"
                ? "website"
                : "application");
    if (surface === "website" && platform !== "web")
      throw new Error(
        "A website requires web. Choose application or screen for a native platform.",
      );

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
    const pageStyle =
      siteMode && style?.kind === "direction"
        ? await composePage(
            this.loader,
            style,
            domain?.kind === "domain" ? domain : undefined,
            task,
            style.id === "direction/dark-room",
            intent.compact,
            intent.reduced,
            continuity,
          )
        : undefined;
    const quantitative =
      !!flow && /analytics|reconciliation|transfer|inventory|billing|deployment/i.test(flow.task);
    const typeId = quantitative
      ? "type/archivo-regular"
      : intent.novice
        ? "type/albert-sans-semibold"
        : "type/hanken-medium";
    const type = platform === "web" && !siteMode ? await this.loader.pack(typeId) : undefined;
    const motionId = intent.reduced
      ? "guideline/animation-honor-prefers-reduced-motion-provide-reduced-variant-or-disable"
      : "guideline/animation-animations-interruptible-respond-to-user-input-mid-animation";
    const ids = [
      pattern ? (pattern.includes("/") ? pattern : `app-pattern/${pattern}`) : undefined,
      style?.id,
      domain?.id,
      appStyle && flow && platform === "web" && !intent.compact
        ? `app-shell/${appStyle.shell}`
        : undefined,
      ...(pageStyle?.ids ?? []),
      type?.id,
      platform === "web" && !siteMode ? motionId : undefined,
    ].filter((s): s is string => !!s);
    const evidence = [];
    for (const id of new Set(ids)) {
      const pack = await this.loader.pack(id);
      if (!pack || pack.quality === "draft" || pack.quality === "incomplete") {
        conflicts.push(`Missing evidence ${id}`);
        continue;
      }
      const { source, license, commit } = pack.provenance;
      evidence.push({ id, source, license, commit });
    }
    const color = siteTokens[page?.[0] ?? "marketing"] ?? siteTokens.editorial!;
    const night = siteMode && style?.id === "direction/dark-room";
    const role = (key: string, fallback: string) => {
      const value = appStyle?.tokens[key];
      return typeof value === "string" ? value : fallback;
    };
    const tokens: Record<string, string> = {
      background: role("ground", night ? "#121212" : color[0]),
      text: role("text", night ? "#FAF7EF" : color[1]),
      accent: role("accent", night ? "#FFD685" : color[2]),
      spacing:
        intent.density === "comfortable"
          ? "8 / 16 / 24 / 32 / 48"
          : intent.density === "compact"
            ? "4 / 8 / 12 / 16 / 20"
            : "4 / 8 / 12 / 16 / 24 / 32",
      ...pageStyle?.colors,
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
    const adaptation = [
      guidance[platform][0],
      platform === "web"
        ? ""
        : intent.compact && flow?.task === "Support triage"
          ? platform === "ios"
            ? "Push the selected conversation by ticket ID and keep drafts above the keyboard."
            : "Store the selected ticket ID and draft across rotation. Back restores the queue position."
          : flow?.[platform],
      intent.reduced ? "Disable nonessential motion." : "",
      intent.adjustments,
    ]
      .filter(Boolean)
      .join(" ");
    const systemLayout =
      "Map semantic roles to component states. Resolve aliases across themes and exercise controls in compact and spacious compositions.";
    const fallback =
      "Identify the current state, next action and recovery path. Reveal secondary controls on demand.";
    const primary =
      flow?.layout ?? page?.[4] ?? widget?.[3] ?? (isSystem ? systemLayout : fallback);
    const phoneLayout =
      flow?.phone ?? page?.[4] ?? widget?.[3] ?? (isSystem ? systemLayout : fallback);
    const layout = [
      intent.compact
        ? `Single column. ${phoneLayout}`
        : intent.wide && flow
          ? `Keep navigation, work area and contextual details independently resizable. ${primary}`
          : flow
            ? `${primary} On compact widths: ${phoneLayout}`
            : primary,
      intent.responsive && page
        ? "Use a single reading order on phones. On desktop, keep the next action beside the relevant details."
        : "",
      intent.novice
        ? "Explain the first decision inline. Defer advanced options until requested."
        : intent.expert
          ? "Keep repeated actions available and preserve filters between operations."
          : "",
      context.preserve?.length ? `Preserve ${context.preserve.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const typeAdvice = intent.novice
      ? "Use familiar labels and a distinct instructional line."
      : quantitative
        ? "Align comparable quantities with tabular digits. Keep units in headers."
        : "Use short headings with a distinct secondary line.";
    const typography =
      context.typography ??
      (platform === "web"
        ? (pageStyle?.typography ??
          (type?.kind === "type" ? `${type.name} or a matching local face. ` : "") + typeAdvice)
        : (platform === "ios"
            ? "Use Dynamic Type headline, body and caption styles. "
            : "Use Material titleMedium, bodyLarge and labelMedium with scalable text. ") +
          typeAdvice);
    const motion = intent.reduced
      ? "Disable decorative transitions. Update instantly and announce the result."
      : (pageStyle?.motion ??
        (quantitative
          ? "Keep figures stationary during refresh. Briefly highlight the changed row with a text marker."
          : flow
            ? "Preserve position when opening detail. Make transitions interruptible and return focus on dismissal."
            : "Reflect activation immediately. Stop transitions on dismissal."));
    const engineState = {
      snapshot,
      engine: VERSION,
      platform,
      ids: evidence.map((e) => e.id),
      density: intent.density,
      motion: intent.reduced ? ("reduced" as const) : context.motion,
      navigation: context.navigation,
      typography: context.typography,
      tokens: Object.keys(context.tokens).length ? context.tokens : undefined,
    };
    const playbook =
      domain?.kind === "domain" && (siteMode || !domain.launchTier)
        ? domain.playbook
        : (await this.loader.domains()).find((d) => d.id === "domain/product-surfaces")?.playbook;
    const states = [
      (task === "exhibition"
        ? "If a session fills, retain the party size and accessibility preferences. Show the next available time."
        : flow?.recovery) ??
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
    if (mode === "review")
      checks.unshift(
        "Reproduce the task in the supplied interface. Separate observed barriers and evidence from unverified suggestions. Leave files unchanged.",
      );
    if (mode === "redesign")
      checks.unshift(
        "Compare completion, focus and recovery against the baseline. Identify what must survive migration.",
      );
    if (mode === "extend")
      checks.unshift(
        "Exercise adjacent screens and compare existing component states before and after the change.",
      );
    const output = {
      continuity: engineState as DesignRequest["previous"],
      composition: pageStyle?.composition,
      omitted: [] as string[],
      nativeReference:
        platform === "ios"
          ? "https://developer.apple.com/design/human-interface-guidelines/accessibility"
          : platform === "android"
            ? "https://developer.android.com/develop/ui/compose/accessibility/semantics"
            : undefined,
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
        : conflicts.some((v) => v.includes("requirements conflict"))
          ? "Which layout requirement takes priority?"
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
      typography,
      motion,
      policy:
        mode === "review"
          ? "Compare the rendered baseline with these criteria. Report observed issues separately from suggestions."
          : mode === "create"
            ? "Use one direction. Verify semantic token pairs before applying them."
            : mode === "redesign"
              ? "Identify retained conventions, proposed replacements and a reversible migration for each changed pattern."
              : "Reuse existing components and tokens first. Explain any proposed deviation and preserve established interactions.",
      reuse: [...new Set([...(context.components ?? []), ...(context.preserve ?? [])])],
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
    output.omitted = ["detail", "continuity"];
    output.continuity = undefined;
    output.composition = undefined;
    output.nativeReference = undefined;
    output.domainAdvice = undefined;
    output.rationale = undefined;
    output.alternatives = undefined;
    if (estimateTokens(output) <= maxTokens) return output;
    output.omitted.push("secondary checks", "typography", "motion");
    output.checks = checks.slice(0, 2);
    output.states = states.slice(0, 1);
    const compact = { ...output, motion: undefined, typography: undefined };
    if (estimateTokens(compact) > maxTokens && evidence.length > 1) output.omitted.push("evidence");
    while (estimateTokens(compact) > maxTokens && evidence.length > 1) evidence.pop();
    if (estimateTokens(compact) > maxTokens)
      throw new Error(
        "Insufficient budget for required decisions and supplied context. Increase maxTokens or shorten context.",
      );
    return compact;
  }
}
export type DesignResult = Awaited<ReturnType<DesignService["recommend"]>>;
