import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeContentHash } from "../../scripts/lib/content-hash.js";
import { validateContent } from "../../scripts/lib/validate-content.js";
import { ContentLoader, resolveContentDir } from "../../src/core/content/loader.js";
import {
  type BrandPack,
  CONTENT_KINDS,
  type DomainPack,
  type GuidelinePack,
  KIND_FILE_NAMES,
  type ReferencePack,
} from "../../src/core/schema.js";

const contentDir = resolveContentDir();
const loader = new ContentLoader({ contentDir });

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

describe("committed content", () => {
  it("matches the catalog snapshot", async () => {
    const [catalog, stats] = await Promise.all([loader.catalog(), loader.stats()]);
    expect(catalog).toHaveLength(1007);
    expect(stats.catalogEntries).toBe(1007);
    expect(stats.counts).toEqual({
      "app-pattern": 159,
      "app-shell": 5,
      "app-style": 7,
      brand: 84,
      direction: 20,
      domain: 40,
      guideline: 104,
      hero: 58,
      motion: 18,
      palette: 56,
      reference: 25,
      section: 185,
      site: 202,
      type: 44,
    });
    expect(stats.quality).toEqual({
      verified: 709,
      reference: 288,
      incomplete: 10,
    });
    expect(stats.contentHash).toHaveLength(64);
    expect(stats.warnings).toHaveLength(29);
    expect(stats.warnings.every((warning) => warning.includes("contrast"))).toBe(true);
  });

  it("recomputes the content hash from every served artifact", async () => {
    const [stats, lockRaw] = await Promise.all([
      loader.stats(),
      readFile(join(contentDir, "sources.lock.json"), "utf8"),
    ]);
    const lock = JSON.parse(lockRaw) as {
      sources: Array<{ id: string; commit: string }>;
    };
    const hash = await computeContentHash(contentDir, lock.sources);
    expect(hash).toBe(stats.contentHash);
  });

  it("passes the release validator", async () => {
    const report = await validateContent(contentDir);
    expect(report.errors).toEqual([]);
    expect(report.contrastWarnings).toEqual((await loader.stats()).warnings);
  });

  it("has unique ids and a matching pack for every catalog entry", async () => {
    const catalog = await loader.catalog();
    expect(new Set(catalog.map((entry) => entry.id)).size).toBe(catalog.length);
    for (const entry of catalog) {
      const pack = await loader.pack(entry.id);
      expect(pack, entry.id).not.toBeNull();
      expect(pack?.kind).toBe(entry.kind);
      expect(pack?.name).toBe(entry.name);
      expect(pack?.summary).toBe(entry.summary);
    }
  });

  it("ships every generated kind file and license", async () => {
    for (const kind of CONTENT_KINDS) {
      const path = join(contentDir, "generated", "kinds", KIND_FILE_NAMES[kind]);
      expect(await fileExists(path), path).toBe(true);
      expect((await stat(path)).size).toBeGreaterThan(0);
    }
    const sources = await loader.sources();
    expect(sources).toHaveLength(16);
    for (const source of sources) {
      const path = join(contentDir, source.licenseFile);
      expect(await fileExists(path), path).toBe(true);
      const license = await readFile(path, "utf8");
      expect(license.length).toBeGreaterThan(100);
      expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(source.license.length).toBeGreaterThan(0);
    }
  });

  it("ships all reference bodies inside the content directory", async () => {
    const references = (await loader.packs("reference")) as ReferencePack[];
    expect(references).toHaveLength(25);
    for (const reference of references) {
      const path = join(contentDir, reference.bodyPath);
      expect(await fileExists(path), reference.bodyPath).toBe(true);
      const body = await readFile(path, "utf8");
      expect(body.length, reference.id).toBeGreaterThan(200);
      expect(reference.headings.length, reference.id).toBeGreaterThan(0);
    }
  });

  it("maps palettes and type pairings to domains through their studied sites", async () => {
    const sites = new Map(
      (await loader.packs("site")).map((site) => [site.id, new Set(site.domains)]),
    );
    for (const kind of ["palette", "type"] as const) {
      const packs = await loader.packs(kind);
      for (const pack of packs) {
        if (pack.kind !== "palette" && pack.kind !== "type") continue;
        const expected = new Set<string>();
        for (const id of pack.seenIn) {
          for (const domain of sites.get(id) ?? sites.get(`site/${id}`) ?? []) {
            expected.add(domain);
          }
        }
        expect(new Set(pack.domains), pack.id).toEqual(expected);
      }
    }
  });

  it("has 40 domains, 15 launch-tier seed playbooks, and valid recommendations", async () => {
    const domains = (await loader.domains()) as DomainPack[];
    expect(domains).toHaveLength(40);
    expect(domains.filter((domain) => domain.launchTier)).toHaveLength(15);
    expect(domains.filter((domain) => domain.playbook)).toHaveLength(40);

    const directions = new Set((await loader.packs("direction")).map((pack) => pack.id));
    const palettes = new Set((await loader.packs("palette")).map((pack) => pack.id));
    const roles = new Set((await loader.packs("section")).map((pack) => pack.role));

    for (const domain of domains) {
      if (!domain.playbook) {
        expect(domain.status, domain.id).toBe("planned");
        expect(domain.depth, domain.id).toBe("taxonomy");
        continue;
      }
      expect(domain.status, domain.id).toBe("available");
      expect(domain.depth, domain.id).toBe("seed");
      expect(domain.playbook.informationArchitecture, domain.id).not.toEqual(domain.playbook.jobs);
      expect(domain.playbook.contentChecklist, domain.id).not.toEqual(domain.playbook.trust);
      expect(domain.playbook.liveThing, domain.id).not.toBe(domain.playbook.conversion);
      expect(domain.playbook.audience.length, domain.id).toBeGreaterThan(2);
      expect(domain.playbook.questions.length, domain.id).toBeGreaterThan(2);
      for (const direction of domain.playbook.recommendedDirections) {
        expect(directions.has(`direction/${direction}`), `${domain.id} ${direction}`).toBe(true);
      }
      for (const palette of domain.playbook.recommendedPalettes) {
        expect(palettes.has(`palette/${palette}`), `${domain.id} ${palette}`).toBe(true);
      }
      for (const section of domain.playbook.recommendedSections) {
        expect(roles.has(section), `${domain.id} ${section}`).toBe(true);
      }
    }
  });

  it("keeps the brand completeness promise", async () => {
    const brands = (await loader.packs("brand")) as BrandPack[];
    expect(brands).toHaveLength(84);
    const incomplete = brands.filter((brand) => brand.quality === "incomplete");
    expect(incomplete).toHaveLength(10);
    for (const brand of incomplete) {
      expect(brand.incompleteReasons.length, brand.id).toBeGreaterThan(0);
    }
    for (const brand of brands.filter((candidate) => candidate.quality !== "incomplete")) {
      expect(Object.keys(brand.colors).length, brand.id).toBeGreaterThanOrEqual(3);
      expect(Object.keys(brand.typography).length, brand.id).toBeGreaterThanOrEqual(2);
      expect(Object.keys(brand.rounded).length, brand.id).toBeGreaterThan(0);
      expect(Object.keys(brand.spacing).length, brand.id).toBeGreaterThan(0);
      expect(Object.keys(brand.components).length, brand.id).toBeGreaterThan(0);
      expect(brand.unresolvedTokens, brand.id).toEqual([]);
    }
  });

  it("keeps the guideline rubric complete and cited", async () => {
    const guidelines = (await loader.packs("guideline")) as GuidelinePack[];
    expect(guidelines).toHaveLength(104);
    expect(guidelines.filter((rule) => rule.severity === "error")).toHaveLength(22);
    expect(guidelines.filter((rule) => rule.severity === "warn")).toHaveLength(82);
    expect(new Set(guidelines.map((rule) => rule.category)).size).toBe(17);
    for (const rule of guidelines) {
      expect(rule.text.length, rule.id).toBeGreaterThan(0);
      expect(rule.category.length, rule.id).toBeGreaterThan(0);
      expect(rule.sourcePath.length, rule.id).toBeGreaterThan(0);
      expect(rule.line, rule.id).toBeGreaterThan(0);
      expect(rule.provenance.commit, rule.id).toHaveLength(40);
    }
  });

  it("does not ship third-party screenshots, logos, or binary assets", async () => {
    const offenders: string[] = [];
    async function walk(dir: string): Promise<void> {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(path);
        } else if (/\.(png|jpe?g|gif|webp|avif|ico|svg|pdf|woff2?|ttf|otf)$/i.test(entry.name)) {
          offenders.push(path);
        }
      }
    }
    await walk(join(contentDir, "generated"));
    await walk(join(contentDir, "references"));
    expect(offenders).toEqual([]);
  });

  it("has a readable sources lock and attribution inputs", async () => {
    const lock = JSON.parse(await readFile(join(contentDir, "sources.lock.json"), "utf8")) as {
      sources: Array<{ id: string; commit: string; license: string }>;
    };
    expect(lock.sources.map((source) => source.id)).toEqual([
      "taste-skill",
      "awesome-design-md",
      "web-interface-guidelines",
      "playwright-cli",
      "govuk-design-system",
      "uswds",
      "cms-design-system",
      "nhs-uk",
      "carbon",
      "spectrum",
      "ethereum-org",
      "pie",
      "sap",
      "patternfly",
      "ant-design",
      "primer",
    ]);
    for (const source of lock.sources) {
      expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(source.license.length).toBeGreaterThan(0);
    }
  });

  it("ships the GOV.UK form patterns with provenance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      domains: string[];
      provenance: { source: string; license: string; commit: string };
    }>;
    const govuk = packs.filter((pack) => pack.id.startsWith("app-pattern/govuk-"));
    expect(govuk).toHaveLength(8);

    const bank = packs.find((pack) => pack.id === "app-pattern/govuk-bank-details");
    expect(bank).toBeDefined();
    expect(bank?.provenance.source).toBe("govuk-design-system");
    expect(bank?.provenance.license).toBe("OGL-3.0");
    expect(bank?.provenance.commit).toHaveLength(40);
    expect(bank?.blueprint).toContain("sort code");
    expect(bank?.blueprint).not.toContain("{{");
    expect(bank?.domains).toContain("fintech-payments");
  });

  it("ships the USWDS identity patterns with provenance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const uswds = packs.filter((pack) => pack.id.startsWith("app-pattern/uswds-"));
    expect(uswds).toHaveLength(8);

    const name = packs.find((pack) => pack.id === "app-pattern/uswds-name");
    expect(name).toBeDefined();
    expect(name?.provenance.source).toBe("uswds");
    expect(name?.provenance.license).toBe("CC0-1.0");
    expect(name?.provenance.commit).toHaveLength(40);
    expect(name?.blueprint).toContain("names");
    expect(name?.blueprint).not.toContain("{%");
  });

  it("ships the CMS form and feedback patterns with provenance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const cms = packs.filter((pack) => pack.id.startsWith("app-pattern/cms-"));
    expect(cms).toHaveLength(8);

    const alert = packs.find((pack) => pack.id === "app-pattern/cms-alert");
    expect(alert).toBeDefined();
    expect(alert?.provenance.source).toBe("cms-design-system");
    expect(alert?.provenance.license).toBe("CC0-1.0");
    expect(alert?.provenance.commit).toHaveLength(40);
    expect(alert?.blueprint).toContain("alert");
    expect(alert?.blueprint).not.toContain("<");
  });

  it("ships the NHS.UK healthcare patterns with provenance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const nhs = packs.filter((pack) => pack.id.startsWith("app-pattern/nhs-"));
    expect(nhs).toHaveLength(8);

    const nhsNumber = packs.find((pack) => pack.id === "app-pattern/nhs-ask-for-nhs-numbers");
    expect(nhsNumber).toBeDefined();
    expect(nhsNumber?.provenance.source).toBe("nhs-uk");
    expect(nhsNumber?.provenance.license).toBe("OGL-3.0");
    expect(nhsNumber?.provenance.commit).toHaveLength(40);
    expect(nhsNumber?.blueprint).toContain("NHS number");
    expect(nhsNumber?.blueprint).not.toContain("{%");
  });

  it("ships the IBM Carbon enterprise and data-viz patterns", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const carbon = packs.filter((pack) => pack.id.startsWith("app-pattern/carbon-"));
    expect(carbon).toHaveLength(23);

    const tabs = packs.find((pack) => pack.id === "app-pattern/carbon-tabs");
    expect(tabs).toBeDefined();
    expect(tabs?.provenance.source).toBe("carbon");
    expect(tabs?.provenance.license).toBe("Apache-2.0");
    expect(tabs?.provenance.commit).toHaveLength(40);
    expect(tabs?.blueprint).toContain("tabs");
    expect(tabs?.blueprint).not.toContain("StorybookDemo");
    expect(packs.some((pack) => pack.id === "app-pattern/carbon-chart-anatomy")).toBe(true);
  });

  it("ships Adobe Spectrum component and foundation guidance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const spectrum = packs.filter((pack) => pack.id.startsWith("app-pattern/spectrum-"));
    expect(spectrum).toHaveLength(14);

    const button = packs.find((pack) => pack.id === "app-pattern/spectrum-button");
    expect(button).toBeDefined();
    expect(button?.provenance.source).toBe("spectrum");
    expect(button?.provenance.license).toBe("Apache-2.0");
    expect(button?.provenance.commit).toHaveLength(40);
    expect(button?.blueprint).toContain("Button");
    expect(packs.some((pack) => pack.id === "app-pattern/spectrum-attention-hierarchy")).toBe(true);
  });

  it("ships the ethereum.org web3 guidance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const ethereum = packs.filter((pack) => pack.id.startsWith("app-pattern/ethereum-"));
    expect(ethereum).toHaveLength(5);

    const heuristics = packs.find((pack) => pack.id === "app-pattern/ethereum-heuristics-for-web3");
    expect(heuristics).toBeDefined();
    expect(heuristics?.provenance.source).toBe("ethereum-org");
    expect(heuristics?.provenance.license).toBe("CC-BY-4.0");
    expect(heuristics?.provenance.commit).toHaveLength(40);
    expect(heuristics?.blueprint).toContain("usability");
    expect(heuristics?.blueprint).not.toContain("![");
  });

  it("ships the PIE food-delivery and marketplace patterns", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const pie = packs.filter((pack) => pack.id.startsWith("app-pattern/pie-"));
    expect(pie).toHaveLength(8);

    const onboarding = packs.find(
      (pack) => pack.id === "app-pattern/pie-onboarding-and-guided-tour",
    );
    expect(onboarding).toBeDefined();
    expect(onboarding?.provenance.source).toBe("pie");
    expect(onboarding?.provenance.license).toBe("Apache-2.0");
    expect(onboarding?.provenance.commit).toHaveLength(40);
    expect(onboarding?.blueprint.length).toBeGreaterThan(350);
  });

  it("ships the SAP Fiori component guidance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const sap = packs.filter((pack) => pack.id.startsWith("app-pattern/sap-"));
    expect(sap).toHaveLength(20);

    const button = packs.find((pack) => pack.id === "app-pattern/sap-button");
    expect(button).toBeDefined();
    expect(button?.provenance.source).toBe("sap");
    expect(button?.provenance.license).toBe("Apache-2.0");
    expect(button?.provenance.commit).toHaveLength(40);
    expect(button?.blueprint).toContain("When to use");
    expect(button?.blueprint).toContain("Best practices");
  });

  it("ships PatternFly dashboard and content-design guidance", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const patternfly = packs.filter((pack) => pack.id.startsWith("app-pattern/patternfly-"));
    expect(patternfly).toHaveLength(10);

    const dashboard = packs.find((pack) => pack.id === "app-pattern/patternfly-dashboard");
    expect(dashboard).toBeDefined();
    expect(dashboard?.provenance.source).toBe("patternfly");
    expect(dashboard?.provenance.license).toBe("MIT");
    expect(dashboard?.provenance.commit).toHaveLength(40);
    expect(dashboard?.blueprint).toContain("dashboard");
    expect(packs.some((pack) => pack.id === "app-pattern/patternfly-error-messages")).toBe(true);
  });

  it("ships the Ant Design B2B specifications", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const ant = packs.filter((pack) => pack.id.startsWith("app-pattern/ant-"));
    expect(ant).toHaveLength(12);

    const display = packs.find((pack) => pack.id === "app-pattern/ant-data-display");
    expect(display).toBeDefined();
    expect(display?.provenance.source).toBe("ant-design");
    expect(display?.provenance.license).toBe("MIT");
    expect(display?.provenance.commit).toHaveLength(40);
    expect(display?.blueprint).toContain("Table");
    expect(display?.blueprint).not.toContain("ImagePreview");
  });

  it("ships the GitHub Primer UI patterns", async () => {
    const packs = JSON.parse(
      await readFile(join(contentDir, "generated", "kinds", "app-patterns.json"), "utf8"),
    ) as Array<{
      id: string;
      blueprint: string;
      provenance: { source: string; license: string; commit: string };
    }>;
    const primer = packs.filter((pack) => pack.id.startsWith("app-pattern/primer-"));
    expect(primer).toHaveLength(10);

    const empty = packs.find((pack) => pack.id === "app-pattern/primer-empty-states");
    expect(empty).toBeDefined();
    expect(empty?.provenance.source).toBe("primer");
    expect(empty?.provenance.license).toBe("MIT");
    expect(empty?.provenance.commit).toHaveLength(40);
    expect(empty?.blueprint).toContain("Blankslate");
  });
});
