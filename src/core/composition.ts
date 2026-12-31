import type { ContentLoader } from "./content/loader.js";
import { computeContrast, relativeLuminance } from "./contrast.js";
import type { DirectionPack, DomainPack, Pack } from "./schema.js";
import { summarize } from "./text.js";

// Specificity first. Source order never decides a tied recommendation.
function pick<T extends Pack>(rows: T[], score: (x: T) => number) {
  return rows
    .filter((x) => x.quality !== "incomplete" && x.quality !== "draft")
    .map((x) => ({ x, s: score(x) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.x.id.localeCompare(b.x.id))[0]?.x;
}

export async function composePage(
  loader: ContentLoader,
  style: DirectionPack,
  domain: DomainPack | undefined,
  task: string,
  dark: boolean,
  compact: boolean,
  reduced: boolean,
  previous: string[],
) {
  const [types, palettes, sections, heroes, sites] = await Promise.all(
    (["type", "palette", "section", "hero", "site"] as const).map((k) => loader.packs(k)),
  );
  const slug = style.id.slice(10);
  const preferences = domain?.playbook;
  const domainId = domain?.id.slice(7);
  const face = pick(
    types!.filter((t) => t.kind === "type"),
    (t) => {
      const rank = style.typeClasses.indexOf(t.typeClass);
      return previous.includes(t.id)
        ? 100
        : rank < 0
          ? 0
          : 10 - rank + Number(t.domains.includes(domainId ?? "")) * 4;
    },
  );
  const palette = pick(
    palettes!.filter((t) => t.kind === "palette"),
    (p) => {
      const bg = relativeLuminance(p.bg);
      if (
        bg === null ||
        dark !== bg < 0.18 ||
        !computeContrast(p.ink, p.bg).aaNormal ||
        !computeContrast(p.accent, p.bg).aaNormal ||
        !computeContrast(p.accentInk, p.accent).aaNormal
      )
        return 0;
      return (
        1 +
        Number(previous.includes(p.id)) * 100 +
        Number(preferences?.recommendedPalettes.includes(p.id.slice(8))) * 10 +
        p.tags.filter((t) => style.paletteTags.includes(t)).length * 3 +
        Number(p.domains.includes(domainId ?? ""))
      );
    },
  );
  const signature: Record<string, string> = {
    exhibition: "list-day-tabs-banded-agenda",
    portfolio: "work-small-index-large-picture",
    marketing: "showcase-live-demo-with-controls",
    hospitality: "contact-address-display-rows",
    service: "list-two-ended-rows",
    editorial: "intro-narrow-column",
  };
  const section = pick(
    sections!.filter((t) => t.kind === "section"),
    (s) => {
      if (s.id === `section/${signature[task]}`) return 100;
      const rank = preferences?.recommendedSections.indexOf(s.role) ?? -1;
      if (rank < 0 || s.role === "footer" || s.role === "cta") return 0;
      return (
        15 -
        rank +
        Number(s.directions.includes(slug)) * 5 +
        s.tags.filter((t) => style.sectionTags.includes(t)).length
      );
    },
  );
  const hero =
    reduced || task === "exhibition" || task === "service"
      ? undefined
      : pick(
          heroes!.filter((t) => t.kind === "hero"),
          (h) => (h.directions.includes(slug) ? 1 + Number(h.domains.includes(domainId ?? "")) : 0),
        );
  const study = reduced
    ? undefined
    : pick(
        sites!.filter((t) => t.kind === "site"),
        (s) => (s.domains.includes(domainId ?? "") && s.tags.includes(slug) ? 1 : 0),
      );
  const move = await loader.pack(
    "motion/" +
      (reduced
        ? "stillness"
        : task === "portfolio"
          ? "carried-picture"
          : task === "hospitality"
            ? "slow-crossfade"
            : "stillness"),
  );
  const motion = move?.kind === "motion" ? move : undefined;
  const parts = [face, palette, section, motion, hero, study];
  return {
    ids: parts.flatMap((x) => (x ? [x.id] : [])),
    typography: face
      ? face.name +
        " for headings, " +
        (face.text?.family ?? "system sans") +
        " for text. Start with " +
        face.scale["step-body"] +
        " for body and " +
        face.scale["step-head"] +
        " for display. Use available local equivalents."
      : style.typography,
    colors: palette
      ? {
          background: palette.bg,
          text: palette.ink,
          accent: palette.accent,
          onAccent: palette.accentInk,
        }
      : undefined,
    motion: motion ? summarize(motion.description, 180) : undefined,
    composition: {
      opening: hero
        ? summarize(compact && hero.mobile ? hero.mobile : hero.blueprint, 210)
        : undefined,
      section: section
        ? summarize(compact && section.mobile ? section.mobile : section.blueprint, 210)
        : undefined,
      reference: study ? summarize(study.idea, 140) : undefined,
    },
  };
}
