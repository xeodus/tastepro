import { createTasteProContext } from "../../src/server/context.js";
// Pre-expansion snapshot behavior remains covered for mounted older catalogs.
export function legacyContext() {
  const context = createTasteProContext();
  const { loader } = context;
  const packs = loader.packs.bind(loader);
  const catalog = loader.catalog.bind(loader);
  loader.packs = async (kind) =>
    (await packs(kind)).map((p) =>
      p.kind === "domain" && !p.launchTier
        ? {
            ...p,
            status: "planned" as const,
            depth: "taxonomy" as const,
            playbook: undefined,
            quality: "reference" as const,
          }
        : p,
    );
  loader.catalog = async () => {
    const ids = new Set((await loader.domains()).filter((d) => !d.launchTier).map((d) => d.id));
    return (await catalog()).map((c) =>
      ids.has(c.id)
        ? {
            ...c,
            status: "planned" as const,
            depth: "taxonomy" as const,
            quality: "reference" as const,
          }
        : c,
    );
  };
  return context;
}
