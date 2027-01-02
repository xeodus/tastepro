import { describe, expect, it, vi } from "vitest";
import { createAuditService } from "../../src/core/audit.js";
import { estimateTokens, fitJson } from "../../src/core/budget.js";
import { createTasteProContext } from "../../src/server/context.js";
import { createHttpApp } from "../../src/server/http.js";
import { createOAuthVerifier } from "../../src/server/oauth.js";

const ctx = createTasteProContext();
describe("release regressions", () => {
  it("never invents array entries while searching a budget boundary", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ id: `direction/${i}${"x".repeat(42)}` }));
    for (let budget = 128; budget < 200; budget++) {
      const { value } = fitJson({ items }, budget, { requiredKeys: ["items"] });
      expect(value.items).toStrictEqual(items.slice(0, value.items.length));
      expect(estimateTokens(value)).toBeLessThanOrEqual(budget);
    }
  });
  it("counts errors even after 50 warnings and retains valid findings", async () => {
    const guidelines = await ctx.loader.guidelines();
    const service = createAuditService({ guidelines });
    for (const n of [24, 25, 26]) {
      const html =
        '<meta name="viewport" content="user-scalable=no">' +
        Array.from({ length: n }, (_, i) => `<img src="/${i}">`).join("");
      for (const maxTokens of [8000, 256, 400]) {
        const result = await service.audit({ html, maxTokens });
        expect(result.summary).toEqual({ errors: 1, warnings: 2 * n, infos: 0 });
        expect(result.findings[0]?.severity).toBe("error");
        expect(estimateTokens(result)).toBeLessThanOrEqual(maxTokens);
        for (const id of [...result.checked, ...result.findings.map((f) => f.guidelineId)])
          expect(guidelines.some((g) => g.id === id)).toBe(true);
        expect(result.notVerified.length).toBeGreaterThan(0);
      }
    }
  });
  it("distinguishes missing label references, hidden inputs and invisible focus", async () => {
    const service = createAuditService({ guidelines: await ctx.loader.guidelines() });
    const check = async (html: string) =>
      (await service.audit({ html })).findings.map((f) => f.guidelineId);
    expect(await check('<INPUT type="hidden">')).toEqual([]);
    expect(await check('<input name="q" aria-labelledby="missing">')).toContainEqual(
      expect.stringContaining("form-controls"),
    );
    expect(await check('<span id="x">Query</span><input name="q" aria-labelledby="x">')).toEqual(
      [],
    );
    expect(await check("<style>button:focus{outline:none}</style>")).toContainEqual(
      expect.stringContaining("outline"),
    );
    expect(
      await check(
        "<style>button{outline:none}button:focus-visible{outline:2px solid blue}</style>",
      ),
    ).toEqual([]);
  });
  it("retains usable token examples and every warning for complete brands", async () => {
    for (const b of await ctx.loader.packs("brand")) {
      if (b.kind !== "brand" || b.quality === "incomplete") continue;
      const r = await ctx.get.get({ ids: b.id });
      const p = r.packs[0] as typeof b;
      expect(p.quality, b.id).toBe(b.quality);
      expect(p.contrastIssues).toEqual(b.contrastIssues);
      expect(Object.keys(p.colors).length).toBeGreaterThan(0);
      expect(Object.keys(p.typography).length).toBeGreaterThan(0);
      expect(estimateTokens(r)).toBeLessThanOrEqual(2400);
    }
  });
  it("preserves pattern decisions and reference truncation flags", async () => {
    for (const p of await ctx.loader.packs("app-pattern")) {
      if (p.kind !== "app-pattern") continue;
      const r = await ctx.get.get({ ids: p.id });
      const result = r.packs[0] as typeof p;
      expect(result.blueprint?.length, p.id).toBeGreaterThanOrEqual(
        Math.min(300, p.blueprint.length),
      );
    }
    const r = await ctx.get.get({
      ids: "reference/taste-skill-skill",
      includeBody: true,
      maxTokens: 1000,
    });
    expect(r.packs[0]).toMatchObject({ bodyTruncated: true });
  });
  it("only returns valid categories and rules within tiny budgets", async () => {
    for (const maxTokens of [128, 180, 256, 380, 500]) {
      const r = await ctx.guidelines.get({ maxTokens });
      expect(estimateTokens(r)).toBeLessThanOrEqual(maxTokens);
      for (const c of r.categories) expect(c.count).toBeGreaterThan(0);
      for (const g of r.rules) expect(g.line).toBeGreaterThan(0);
    }
  });
  it("rejects missing overrides", () => {
    expect(() => createTasteProContext({ contentDir: "./not-a-snapshot" })).toThrow(/content/i);
  });
  it("checks the catalog before declaring readiness", async () => {
    const context = createTasteProContext();
    vi.spyOn(context.loader, "catalog").mockRejectedValue(new Error("broken catalog"));
    const { app } = createHttpApp({ context });
    expect((await app.request("/readyz")).status).toBe(503);
    expect((await app.request("/healthz")).status).toBe(200);
  });
  it("coalesces discovery and retries after a temporary outage", async () => {
    let attempts = 0;
    const fetchImpl = async () => {
      attempts++;
      return new Response("", { status: 503 });
    };
    const verifier = createOAuthVerifier({
      issuer: "https://id.example",
      audience: "api",
      resource: "https://api.example",
      fetchImpl: fetchImpl as typeof fetch,
    });
    const check = () => expect(verifier.verify("a.b.c")).rejects.toThrow();
    const now = vi.spyOn(Date, "now");
    try {
      await Promise.all([check(), check()]);
      await check();
      expect(attempts).toBe(1);
      now.mockReturnValue(Date.now() + 31_000);
      await check();
      expect(attempts).toBe(2);
    } finally {
      now.mockRestore();
    }
  });
});
