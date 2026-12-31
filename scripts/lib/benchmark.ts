// Development fixtures only. No engine imports for tasks or relevance labels.
import { estimateTokens } from "../../src/core/budget.js";
import type { DesignRequest } from "../../src/core/design.js";
import type { TasteProContext } from "../../src/server/context.js";

type Case = {
  group: string;
  request: DesignRequest;
  expected: string;
  mode: string;
  evidence: string;
  surface: string;
};
export const benchmark: Case[] = [];
const applications = [
  [
    "Support triage",
    "inbox-triage",
    "Assign urgent support tickets and save partial replies",
    "Restore a conversation draft in a support inbox",
    "Triage a ticket queue by owner",
  ],
  [
    "Payment reconciliation",
    "finance-home-pinned-rail",
    "Reconcile payments with missing bank deposits",
    "Compare two partial payouts against one settlement",
    "Resolve unmatched transactions in a ledger",
  ],
  [
    "Account and billing",
    "settings-with-usage",
    "Change a subscription while over quota",
    "Review unused seats and billing in team settings",
    "Preview a downgrade of a paid plan",
  ],
  [
    "Deployment health",
    "deploy-health-lead",
    "Trace a failed rollout back to its release",
    "Compare deployments by service health",
    "Pin a deployment log while new events arrive",
  ],
  [
    "Analytics comparison",
    "kpi-tabs-chart",
    "Compare quarterly revenue with last year",
    "Track conversion trends across segments",
    "Explain an analytics dashboard spike",
  ],
  [
    "Inventory operations",
    "patternfly-bulk-selection",
    "Filter inventory and select damaged items",
    "Split a warehouse picking list by shortage",
    "Change stock levels for selected SKUs",
  ],
  [
    "Wallet and transfer",
    "wallet-balance-actions-assets",
    "Send money with an explicit total",
    "Review wallet balances before a transfer",
    "Confirm fees before sending funds to a recipient",
  ],
  [
    "Checkout",
    "govuk-payment-card-details",
    "Validate a checkout without losing a cart",
    "Collect card details with a retry path",
    "Change the delivery address in a shopping cart",
  ],
  [
    "Patient intake",
    "nhs-check-answers",
    "Collect medical history before a visit",
    "Restore a clinic registration form",
    "Let a patient edit an intake answer",
  ],
  [
    "Onboarding",
    "primer-feature-onboarding",
    "Guide a new teammate through initial setup",
    "Resume interrupted onboarding",
    "Skip a welcome flow and reopen it later",
  ],
  [
    "Workflow editing",
    "builder-canvas",
    "Connect nodes in a visual workflow",
    "Offer undo in a workflow builder",
  ],
  [
    "Order fulfillment",
    "object-detail-header-grid",
    "Review a split shipment and delayed parcel",
    "Locate the latest order status after shipping",
  ],
  ["Account recovery", "govuk-error-summary", "Recover account access after an expired reset link"],
  [
    "Access management",
    "patternfly-bulk-selection",
    "Change workspace permissions and revoke a role",
  ],
  ["Collaboration", "primer-saving", "Resolve concurrent edits in a shared document"],
  [
    "AI conversation",
    "pie-messaging-and-chatbots",
    "Stop a streaming AI assistant and inspect citations",
  ],
  ["Discovery", "carbon-search-pattern", "Save a search and compare ranked results"],
  ["Reservations", "uswds-keep-a-record", "Reserve a time slot and handle a booking conflict"],
] as const;
function add(
  group: string,
  brief: string,
  expected: string,
  evidence: string,
  surface: string,
  mode = "create",
  platform: DesignRequest["platform"] = "web",
) {
  benchmark.push({
    group,
    request: { brief, platform },
    expected,
    evidence: evidence.includes("/") ? evidence : `app-pattern/${evidence}`,
    surface,
    mode,
  });
}
let i = 0;
for (const [name, pattern, ...prompts] of applications)
  for (const brief of prompts) {
    add("apps", `${brief} in a web application.`, name, pattern, "application");
    if (i < 30) {
      const ios = [
        "Keep the selection on iPad rotation",
        "Expose actions in VoiceOver",
        "Allow the largest Dynamic Type size",
        "Keep fields visible above the keyboard",
        "Return from a detail sheet without losing position",
      ][i % 5];
      const android = [
        "Restore state after rotation",
        "Support TalkBack navigation",
        "Keep the focused field above the IME",
        "Retain position on system Back",
        "Adapt when the window narrows",
      ][i % 5];
      add("ios", `${brief} in an iOS app. ${ios}.`, name, pattern, "application", "create", "ios");
      add(
        "android",
        `${brief} in a Compose app. ${android}.`,
        name,
        pattern,
        "application",
        "create",
        "android",
      );
    }
    i++;
  }
const sites = [
  [
    "editorial",
    "media-editorial",
    "A magazine with annotated essays",
    "News from a local radio station",
    "A journal for field scientists",
    "A multilingual blog with footnotes",
    "An editorial archive for type designers",
  ],
  [
    "hospitality",
    "restaurants-food",
    "A restaurant with two kitchens",
    "A hotel with seasonal closures",
    "A cafe with a rotating menu",
    "A hospitality group with six locations",
    "A restaurant booking flow for large parties",
  ],
  [
    "shop",
    "ecommerce-dtc",
    "A ceramics shop with limited stock",
    "A store with size variations",
    "A print catalog with sold out pieces",
    "A collection of handmade lamps",
    "A local commerce cooperative",
  ],
  [
    "portfolio",
    "portfolios",
    "An architect portfolio with floor plans",
    "A photographer showing portrait series",
    "An independent film studio",
    "A creative agency with case studies",
    "A lettering portfolio with credits",
  ],
  [
    "service",
    "government-public",
    "A public service to renew an ID",
    "A government benefits guide",
    "A municipal waste calendar",
    "A permit application guide",
    "An eligibility checker for residents",
  ],
  [
    "marketing",
    "b2b-saas",
    "A SaaS landing page with transparent pricing",
    "A product launch for developer tools",
    "A marketing page for a remote team",
    "A homepage explaining an automation tool",
    "A landing page for a scheduling platform",
  ],
] as const;
for (const [name, domain, ...prompts] of sites)
  for (const prompt of prompts)
    add("sites", `${prompt} website.`, name, `domain/${domain}`, "website");
const widgets = [
  [
    "dialog",
    "carbon-dialog-pattern",
    "Delete a workspace in a confirmation dialog",
    "Dismiss a modal by keyboard",
    "Show a destructive dialog with a safe default",
  ],
  [
    "form",
    "carbon-forms-pattern",
    "Display field validation inline",
    "Preserve a form after failure",
    "Label a password input",
  ],
  [
    "search",
    "carbon-search-pattern",
    "Navigate autocomplete options",
    "Cancel stale search requests",
    "Announce typeahead results",
  ],
  [
    "navigation",
    "primer-navigation",
    "Move between tabs",
    "Indicate current navigation",
    "Restore selection in the sidebar",
  ],
  [
    "table",
    "carbon-data-table",
    "Sort a table by amount",
    "Reorder grid columns",
    "Select every row across filters",
  ],
  [
    "feedback",
    "carbon-notification",
    "Announce a background toast",
    "Persist an actionable alert",
    "Retry a failed notification",
  ],
  [
    "button",
    "carbon-button",
    "Label an icon button",
    "Prevent repeat button activation",
    "Mark a submit button as busy",
  ],
  ["chart", "kpi-tabs-chart", "Summarize a stacked chart", "Expose values in a graph"],
  [
    "media",
    "guideline/accessibility-meaningful-media-needs-captions-transcripts-or-descriptions-as-applicable",
    "Caption a video",
    "Pause a gallery carousel",
  ],
] as const;
for (const [name, pattern, ...prompts] of widgets)
  for (const prompt of prompts)
    add("components", `${prompt} component.`, name, pattern, "component");
const changes = [
  ["Support triage", "inbox-triage", "a support inbox for shift handoff"],
  [
    "Inventory operations",
    "patternfly-bulk-selection",
    "a warehouse inventory list with partial reassignment",
  ],
  ["Account and billing", "settings-with-usage", "a billing view. Keep the design system"],
  ["Checkout", "govuk-payment-card-details", "a checkout that supports gift orders"],
  [
    "Payment reconciliation",
    "finance-home-pinned-rail",
    "a split settlement view in an existing app",
  ],
] as const;
for (const [name, pattern, brief] of changes)
  for (const [verb, mode] of [
    ["Extend", "extend"],
    ["Review", "review"],
    ["Redesign", "redesign"],
    ["Audit", "review"],
  ] as const)
    add("changes", `${verb} ${brief}.`, name, pattern, "application", mode);
for (const brief of [
  "Make it nice",
  "Help with a project",
  "An interface for everyone",
  "A better experience",
  "Something modern",
])
  add("changes", brief, "?", "?", "?");
export async function measure(ctx: TasteProContext) {
  const results = [];
  const start = performance.now();
  for (const c of benchmark) {
    const { group, request, expected, mode, evidence, surface } = c;
    const t = performance.now();
    const r = await ctx.design.recommend(request);
    const rank = r.evidence.findIndex((e) => e.id === evidence) + 1;
    const valid = (
      await Promise.all(
        r.evidence.map(async (e) => {
          const p = await ctx.loader.pack(e.id);
          return (
            !!p &&
            p.provenance.commit === e.commit &&
            p.provenance.license === e.license &&
            p.provenance.source === e.source
          );
        }),
      )
    ).every(Boolean);
    const ambiguous = expected === "?";
    const changed = await ctx.design.recommend({
      ...request,
      context: {
        constraints: ["Phone only. No side-by-side panes."],
        audience: "First-time users",
      },
    });
    const wide = await ctx.design.recommend({
      ...request,
      context: { constraints: ["Wide desktop with three panes."], audience: "Expert operators" },
    });
    const constrained =
      /single (pane|column)|one (pane|column|screen)|stack vertically/i.test(changed.layout) &&
      !/(beside|side.by.side|three panes)/i.test(changed.layout);
    results.push({
      group,
      request,
      expected,
      mode,
      surface,
      evidence,
      answer: r,
      ms: performance.now() - t,
      ambiguous,
      routed:
        !ambiguous &&
        r.task === expected &&
        r.mode === mode &&
        r.surface === surface &&
        r.platform === request.platform,
      clarified: ambiguous && !!r.clarification,
      rank,
      valid: valid && r.evidence.length > 0,
      constrained,
      adapted: changed.layout !== wide.layout && constrained,
      withinBudget: estimateTokens(r) <= 1800,
    });
  }
  const summary = {
    total: results.length,
    unambiguous: results.filter((r) => !r.ambiguous).length,
    routed: results.filter((r) => r.routed).length,
    clarified: results.filter((r) => r.clarified).length,
    valid: results.filter((r) => r.valid).length,
    adapted: results.filter((r) => r.adapted).length,
    constrained: results.filter((r) => r.constrained).length,
    withinBudget: results.filter((r) => r.withinBudget).length,
    top3: results.filter((r) => r.rank > 0 && r.rank <= 3).length,
    layouts: new Set(results.map((r) => r.answer.layout)).size,
    elapsedMs: performance.now() - start,
    rss: process.memoryUsage.rss(),
  };
  return { summary, results };
}
