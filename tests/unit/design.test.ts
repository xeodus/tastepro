import { expect, it } from "vitest";
import { estimateTokens } from "../../src/core/budget.js";
import { createTasteProContext } from "../../src/server/context.js";
import { cases } from "../fixtures/application-briefs.js";

const ctx = createTasteProContext();
for (const [brief, , , ids] of cases) {
  it(`retrieves relevant evidence for ${brief}`, async () => {
    const results = await ctx.search.search({ query: brief });
    expect(
      results.results.slice(0, 3).some((card) => ids.some((id) => card.id === `app-pattern/${id}`)),
    ).toBe(true);
  });
  it(`delivers actionable platform-specific guidance for ${brief}`, async () => {
    for (const platform of ["web", "ios", "android"] as const) {
      const result = await ctx.design.recommend({ brief, platform });
      expect(result.platform).toBe(platform);
      expect(result.surface).toBe("application");
      expect(result.adaptation).toContain(
        { web: "keyboard", ios: "SwiftUI", android: "Compose" }[platform],
      );
      expect(result.evidence.some((e) => ids.some((id) => e.id === `app-pattern/${id}`))).toBe(
        true,
      );
      for (const e of result.evidence)
        expect((await ctx.loader.pack(e.id))?.provenance.commit).toBe(e.commit);
      expect(result.checks.length).toBeGreaterThan(1);
      expect(result.states.length).toBeGreaterThan(1);
      expect(result.alternatives).toBeUndefined();
      expect(estimateTokens(result)).toBeLessThanOrEqual(1800);
    }
  });
}
it("honors existing components and tokens and avoids marketing treatment", async () => {
  const brief = "Refine the support inbox";
  const r = await ctx.design.recommend({
    brief,
    mode: "extend",
    context: { tokens: { accent: "var(--brand)" }, components: ["ThreadRow"] },
  });
  expect(r.tokens.accent).toBe("var(--brand)");
  expect(r.reuse).toContain("ThreadRow");
  expect(JSON.stringify(r)).not.toMatch(/hero section|marketing CTA/i);
  const next = await ctx.design.recommend({
    brief,
    previous: { snapshot: r.snapshot, ids: r.evidence.map((e) => e.id) },
    maxTokens: 512,
  });
  expect(estimateTokens(next)).toBeLessThanOrEqual(512);
  expect(next.evidence[0]?.id).toBe(r.evidence[0]?.id);
});
it("separates components, sites and uncertain tasks", async () => {
  const dialog = await ctx.design.recommend({
    brief: "Make an accessible confirmation dialog",
    surface: "component",
  });
  expect(dialog.layout).toMatch(/focus/i);
  const site = await ctx.design.recommend({
    brief: "Editorial magazine website",
    alternatives: true,
  });
  expect(site.surface).toBe("website");
  expect(site.alternatives?.length).toBeGreaterThan(0);
  const unknown = await ctx.design.recommend({
    brief: "make it nice",
    previous: { snapshot: "old", ids: ["domain/product-surfaces"] },
  });
  expect(unknown.clarification).toBeTruthy();
  expect(unknown.conflicts.join(" ")).toMatch(/snapshot/i);
});
it("normalizes stopwords without expanding to an entire domain", async () => {
  const lookup = async (query: string) =>
    (await ctx.search.search({ query, kinds: ["app-pattern"] })).results.map((c) => c.id);
  expect(await lookup("data table with filters")).toEqual(await lookup("data table filters"));
});
it("keeps native tasks free of website units and marketing suggestions", async () => {
  const r = await ctx.design.recommend({ brief: "support inbox", platform: "ios" });
  expect(JSON.stringify(r)).not.toMatch(/20rem|customer story|feature cards/);
});

it.each([
  ["Help operators respond to incoming customer conversations", "Support triage"],
  ["Review unmatched disbursements and bank deposits", "Payment reconciliation"],
  ["Let administrators change a paid plan and view seats used", "Account and billing"],
  ["Help SREs investigate a failed rollout", "Deployment health"],
  ["Compare weekly sales and signups on a dashboard", "Analytics comparison"],
  ["Select multiple SKUs and filter the stock list", "Inventory operations"],
  ["Review recipient fees before sending funds", "Wallet and transfer"],
  ["Collect delivery address then take payment for a basket", "Checkout"],
  ["Review answers in a clinic registration form", "Patient intake"],
  ["Walk a new hire through their first session", "Onboarding"],
  ["Drag and connect nodes in a flowchart", "Workflow editing"],
  ["Inspect a customer's purchase and shipping timeline", "Order fulfillment"],
])("routes alternate language: %s", async (brief, task) => {
  expect((await ctx.design.recommend({ brief })).task).toBe(task);
});
it("respects excluded styles and does not conflate event tickets with a support queue", async () => {
  expect(
    (await ctx.design.recommend({ brief: "Sell concert tickets on a landing page" })).task,
  ).not.toBe("Support triage");
  expect(
    (await ctx.search.search({ query: "concert tickets for a music festival" })).results[0]?.id,
  ).not.toBe("app-pattern/inbox-triage");
  const design = await ctx.design.recommend({
    brief: "Monitor deployment health without dark mode",
  });
  expect(design.direction).not.toBe("Data terminal");
});

it("uses domain-specific evidence and preserves an existing compact style across screens", async () => {
  const r = await ctx.design.recommend({
    brief: "Warehouse inventory",
    context: { domain: "retail" },
  });
  expect(JSON.stringify(r.domainAdvice)).toMatch(/store|stock|quantity/i);
  expect(r.domainAdvice?.trust[0]).not.toMatch(/customer story/i);
  const next = await ctx.design.recommend({
    brief: "billing settings",
    previous: { snapshot: r.snapshot, ids: r.evidence.map((e) => e.id) },
  });
  expect(next.direction).toBe(r.direction);
});

it("uses the stated visual intent for a portfolio and refuses ambiguous platform advice", async () => {
  const dark = await ctx.design.recommend({ brief: "A dark photography portfolio website" });
  const light = await ctx.design.recommend({ brief: "A light photography portfolio website" });
  expect(dark.tokens.background).not.toBe(light.tokens.background);
  expect(dark.direction).not.toBe(light.direction);
  const cross = await ctx.design.recommend({ brief: "Build an inbox for iOS and Android" });
  expect(cross.clarification).toMatch(/platform/i);
});

it("keeps all three platform responses valid at minimum budget", async () => {
  for (const [brief] of cases)
    for (const platform of ["web", "ios", "android"] as const) {
      const r = await ctx.design.recommend({ brief, platform, maxTokens: 512 });
      expect(estimateTokens(r)).toBeLessThanOrEqual(512);
      expect(r.evidence.length).toBeGreaterThan(0);
      expect(Object.values(JSON.parse(JSON.stringify(r)))).not.toContain("");
    }
});

it.each(["editorial", "hospitality", "shop", "portfolio", "service", "marketing"])(
  "resolves website evidence for %s",
  async (task) => {
    const result = await ctx.design.recommend({ brief: `${task} website`, surface: "website" });
    expect(result.task).toBe(task);
    expect(result.conflicts).toEqual([]);
    expect(result.evidence.slice(0, 2).map((e) => e.id.split("/")[0])).toEqual([
      "direction",
      "domain",
    ]);
    expect(result.evidence.length).toBeGreaterThan(3);
  },
);
it.each([
  "dialog",
  "form",
  "search",
  "navigation",
  "table",
  "feedback",
  "button",
  "chart",
  "media",
])("resolves component evidence for %s", async (task) => {
  const result = await ctx.design.recommend({ brief: `${task} component`, surface: "component" });
  expect(result.task).toBe(task);
  expect(result.conflicts).toEqual([]);
  expect(result.evidence[0]?.id).toMatch(
    task === "media" ? /^guideline\/accessibility-meaningful-media/ : /^app-pattern\//,
  );
});

it.each([
  ["Compose a homepage for a record store", "web", "website"],
  ["Compose a new email and attach files in a web app", "web", "application"],
  ["An iPad recipe collection", "ios", "application"],
  ["Create a new iOS project portfolio app", "ios", "application"],
  ["Build a shop in Jetpack Compose", "android", "application"],
])("separates platform hints from ordinary language in %s", async (brief, platform, surface) => {
  expect(await ctx.design.recommend({ brief })).toMatchObject({ platform, surface });
});
it.each([
  ["A procurement desk to reconcile purchase orders", "Payment reconciliation"],
  ["A settings screen for notification preferences", "Account and billing"],
  ["Help a designer reconcile revisions of an icon set", "Payment reconciliation"],
  ["Emergency room triage", "Support triage"],
  ["Health monitoring for a running club", "Deployment health"],
])("avoids an unsupported workflow for %s", async (brief, task) => {
  const result = await ctx.design.recommend({ brief });
  expect(result.task).not.toBe(task);
  expect(result.clarification).toBeTruthy();
});
it("flags supplied low-contrast roles without replacing the project palette", async () => {
  const tokens = { background: "#fff", text: "#aaa", accent: "#ffc" };
  const result = await ctx.design.recommend({ brief: "support inbox", context: { tokens } });
  expect(result.tokens).toMatchObject(tokens);
  expect(result.conflicts.join(" ")).toMatch(/text.*contrast/i);
  expect(result.conflicts.join(" ")).toMatch(/accent.*contrast/i);
  const variable = await ctx.design.recommend({
    brief: "support inbox",
    context: { tokens: { text: "var(--fg)" } },
  });
  expect(variable.conflicts.join(" ")).toMatch(/resolve.*text/i);
});

it("interprets preserving a system as a constraint, and separates critique from design", async () => {
  const brief =
    "Extend an existing Compose app with a plan change review. Keep the design system. Test quota conflicts and interrupted edits.";
  const r = await ctx.design.recommend({ brief });
  expect(r).toMatchObject({
    task: "Account and billing",
    mode: "extend",
    platform: "android",
    surface: "application",
  });
  const a = await ctx.design.recommend({ brief: "Review my support inbox" });
  expect(a.mode).toBe("review");
  expect(a.checks[0]).toMatch(/observed|reproduce/i);
  const b = await ctx.design.recommend({ brief: "Redesign my support inbox" });
  expect(b.mode).toBe("redesign");
  expect(b.checks[0]).toMatch(/baseline/i);
});
it("resolves compact and wide constraints with different task paths", async () => {
  const brief = "Support inbox";
  const phone = await ctx.design.recommend({
    brief,
    context: {
      device: "phone",
      experience: "novice",
      input: ["touch"],
      motion: "reduced",
      navigation: "Tickets tab",
      preserve: ["TicketRow"],
      direction: "rtl",
    },
  });
  expect(phone.layout).toMatch(/thread|conversation/i);
  expect(phone.layout).not.toMatch(/beside|wide screens/i);
  expect(phone.motion).toMatch(/disable|instant/i);
  expect(phone.adaptation).toMatch(/Tickets tab/);
  const desk = await ctx.design.recommend({
    brief,
    context: { device: "desktop", experience: "expert", input: ["keyboard"], density: "compact" },
  });
  expect(desk.layout).toMatch(/queue/i);
  expect(desk.layout).not.toBe(phone.layout);
  expect(desk.typography).not.toBe(phone.typography);
  const conflict = await ctx.design.recommend({
    brief,
    context: { device: "phone", constraints: ["Always show three panes"] },
  });
  expect(conflict.conflicts.join(" ")).toMatch(/pane/);
  expect(conflict.clarification).toBeTruthy();
});
it("grounds art direction in actual supporting packs", async () => {
  const r = await ctx.design.recommend({
    brief:
      "Create an exhibition programme for a community print workshop. Let visitors choose an accessible session and recover from a full session.",
  });
  expect(r.surface).toBe("website");
  expect(r.layout).toMatch(/session/i);
  expect(r.evidence.map((e) => e.id.split("/")[0])).toEqual(
    expect.arrayContaining(["domain", "direction", "type", "palette", "section", "motion"]),
  );
  expect(r.evidence.some((e) => e.id === "domain/culture-arts")).toBe(true);
  const m = await ctx.design.recommend({ brief: "video component" });
  expect(m.evidence[0]?.id).toContain("meaningful-media");
});
it("maintains context across compatible screens and rejects stale decisions", async () => {
  const a = await ctx.design.recommend({
    brief: "Support inbox",
    context: { density: "compact", tokens: { accent: "#111111" }, navigation: "Main queue" },
  });
  const b = await ctx.design.recommend({ brief: "account settings", previous: a.continuity });
  expect(b.tokens.accent).toBe("#111111");
  expect(b.adaptation).toContain("Main queue");
  const stale = await ctx.design.recommend({
    brief: "billing settings",
    previous: { ...a.continuity!, engine: "old" },
  });
  expect(stale.conflicts.join(" ")).toMatch(/engine/i);
});
it("grounds session schedules in an agenda, excludes unrelated theme studies and limits motion", async () => {
  const event = await ctx.design.recommend({
    brief: "Plan an exhibition programme for accessible sessions",
  });
  expect(event.evidence.map((e) => e.id)).toContain("section/list-day-tabs-banded-agenda");
  expect(JSON.stringify(event)).not.toMatch(/apollo 11/i);
  const site = await ctx.design.recommend({
    brief: "A portfolio website without animation",
    context: { motion: "reduced" },
  });
  expect(site.evidence.some((e) => e.id === "motion/stillness")).toBe(true);
  expect(site.composition?.opening).toBeUndefined();
});
it("discloses lost context across continuity changes and retains task-specific compact advice", async () => {
  const a = await ctx.design.recommend({
    brief: "support inbox",
    context: {
      navigation: "Inbox tab",
      layout: "Two panes",
      device: "phone",
      preserve: ["ThreadList"],
    },
  });
  expect(a.conflicts.join(" ")).toMatch(/pane/);
  expect(a.layout).toContain("ThreadList");
  const r = await ctx.design.recommend({
    brief: "Support inbox",
    platform: "android",
    context: { device: "phone", motion: "reduced" },
    maxTokens: 512,
  });
  expect(r.adaptation).not.toMatch(/ListDetailPaneScaffold/);
  expect(JSON.stringify(r)).toMatch(/disable|instant|reduced/i);
  expect(estimateTokens(r)).toBeLessThanOrEqual(512);
});

it.each([
  ["Can you review my inventory table?", "review"],
  ["Review an order details screen for readability", "review"],
  ["Could you please critique this dashboard?", "review"],
  ["Review a payment and approve it", "create"],
  ["Review a split shipment and delayed parcel", "create"],
  ["Build a review screen for pending payments", "create"],
  ["Improve the accessibility of my billing page", "extend"],
  ["Keep our native bottom tabs when adding order tracking", "extend"],
  ["Audit log viewer for a support app", "create"],
  ["Review only. Do not redesign the site.", "review"],
])("keeps review requests separate from actions inside a product for %s", async (brief, mode) => {
  expect((await ctx.design.recommend({ brief })).mode).toBe(mode);
});

it("prioritizes event discovery and recovery over the studio label at both widths", async () => {
  const brief =
    "Build a public-facing website for an independent printmaking studio. Visitors should discover upcoming exhibitions, explore workshops, check availability and reserve a session. Handle unavailable dates gracefully. Make the experience work well on mobile and desktop.";
  for (const prompt of [
    brief,
    brief.replace("mobile and desktop", "desktop and mobile"),
    brief.replace("studio", "workshop"),
    "A creative agency website for exhibitions and workshop bookings with sold-out sessions.",
  ]) {
    const r = await ctx.design.recommend({ brief: prompt, platform: "web" });
    expect(r.task).toBe("exhibition");
    expect(r.states.join(" ")).toMatch(/next available/i);
    expect(r.layout).not.toMatch(/^Single column/);
  }
  const phone = await ctx.design.recommend({
    brief: brief.replace("mobile and desktop", "mobile only"),
  });
  expect(phone.layout).toMatch(/^Single column/);
  const portfolio = await ctx.design.recommend({
    brief: "A photography studio portfolio website with a gallery of commissions",
  });
  expect(portfolio.task).toBe("portfolio");
});
