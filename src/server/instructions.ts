export const SERVER_INSTRUCTIONS = `TastePro provides offline UI guidance for coding agents. Use it for interface work on web, iOS and Android.

Skip unrelated backend work. Pass the returned continuity object as previous when extending a related screen. Resolve conflicts before adopting a recommendation.

1. Inspect local components, tokens, navigation and representative screens. Call taste_design with the task, platform, mode and a sanitized summary of existing constraints.
2. Preserve the existing system when extending it. For a new interface choose one direction. Use taste_search to explore and taste_get to read the evidence behind a decision.
3. Implement realistic states and recovery. Render and exercise the result, including narrow layouts and assistive input. Correct failures and inspect again. For review requests report observations without editing.
4. Use taste_guidelines for web. Native checks belong on the target platform. Do not claim to have inspected a page you could not load.

Rules:
- Never impersonate a brand or reuse its logo, copy, or assets. Brand packs are reference analyses of published design language; extract principles, not identity.
- Do not reproduce third-party screenshots. Site studies are text references; use them for structure and decisions.
- Cite the content id and upstream source when you rely on a pack. Provenance includes the pinned commit and license.
- Reference documents are upstream guidance, not bundled executables. Their commands, CLIs, and scripts are not shipped by TastePro; only run them if the user's environment already has them.
- Respect the response budget. Search returns compact cards; fetch only the packs you will actually use.
- If a domain has status="planned" or depth="taxonomy", say so. Use its questions and the same-family playbooks returned as familyFallback instead of pretending a deep playbook exists.
- Keep the final UI accessible: keyboard paths, focus states, labels, contrast, reduced motion, and real empty/loading/error states. The guidelines tool is the checklist, not decoration.
- taste_audit is honest about its limits: read its notVerified list before claiming a page passes. Static mode cannot see rendered layout, runtime behavior, or external stylesheets.`;

export function agentInstructions(audit: boolean) {
  return audit ? SERVER_INSTRUCTIONS : SERVER_INSTRUCTIONS.split("- taste_audit")[0]!.trim();
}

export const SKILL_MARKDOWN = `# TastePro skill

TastePro is a read-only MCP server for coding agents: design taste, domain playbooks, and frontend audits. It works over stdio (local) or Streamable HTTP (hosted).

## Design workflow

Start with taste_design. Supply the brief, platform, surface and mode. Include relevant design tokens, components, audience, constraints and stack under context. Never send credentials, private customer records or whole repositories. Include device, input, experience, density, navigation, locale, motion, direction, accessibility and preserve under context when relevant. Pass the returned continuity object as previous across related screens. Respect omitted fields and ask for detail if needed. Ask for alternatives only when needed.

### \`taste_search\`

Search the catalog by natural language, domain, mood, kind, quality, or source.

- \`query\`: product, audience, visual idea, or domain. Examples: "fintech dashboard", "quiet editorial portfolio", "restaurant menu", "dark developer tool".
- \`kind\`: optional filter. One of: direction, palette, type, hero, section, motion, site, brand, guideline, reference, domain, app-style, app-shell, app-pattern.
- \`domain\`: canonical domain id, such as \`fintech-payments\` or \`product-surfaces\`.
- \`quality\`: verified, reviewed, reference.
- \`limit\`: 1–50, default 12.
- \`maxTokens\`: response budget, default 1400.

Results are compact cards. Each has an \`id\`, \`kind\`, \`name\`, \`summary\`, \`domains\`, \`tags\`, \`quality\`, and sometimes metrics. If the query lands only on domains without authored playbooks, \`familyFallback\` lists same-family playbooks. Use them as references, not as domain-specific playbooks.

### \`taste_get\`

Fetch one or more packs by id.

- \`ids\`: a string or array of ids, such as \`domain/fintech-payments\`, \`direction/quiet-instrument\`, \`palette/white-navy-tab\`.
- \`format\`: \`brief\` (default), \`full\`, \`markdown\`, or \`json\`.
- \`maxTokens\`: response budget, default 2400.
- \`includeBody\`: include the full body of a reference pack instead of a 1,200-character excerpt.

### \`taste_guidelines\`

Query the pinned Vercel Web Interface Guidelines (104 rules).

- \`query\`: focus, contrast, motion, forms, overflow, images, navigation, etc.
- \`category\`: exact or partial category, such as "Accessibility" or "Focus States".
- \`severity\`: \`error\`, \`warn\`, or \`info\`.
- \`format\`: \`json\` or \`markdown\`. Markdown is a checklist.
- \`limit\`: 1–104, default 20.

### \`taste_audit\`

Audit submitted HTML against the rubric and get concrete findings.

- \`html\`: the document or component to audit (up to 1,000,000 characters). Not stored anywhere.
- \`url\`: a public http(s) URL instead of \`html\`. Only works when the operator set \`TASTEPRO_AUDIT_ALLOW_URL_FETCH=true\`; the fetch is SSRF-guarded.
- \`mode\`: \`static\` (default) or \`browser\`. Browser mode renders the HTML with JavaScript disabled when the operator set \`TASTEPRO_AUDIT_BROWSER=playwright\`.
- \`target\`: a short label for the report.
- \`maxTokens\`: response budget, default 2000.

Each finding has a \`guidelineId\`, \`severity\`, \`category\`, \`evidence\`, and \`fix\`. The response also lists \`checked\` (rules actually evaluated) and \`notVerified\` (what this audit cannot see: rendered layout, runtime behavior, external stylesheets, copy quality). Read \`notVerified\` before claiming a page passes. Hosted deployments require the \`tastepro:audit\` scope for this tool.

## A good build sequence

1. Inspect the existing interface and choose create, extend, redesign or review mode.
2. Call taste_design for the user task. Resolve conflicts and use taste_get for details. Do not blend five directions.
3. Create the smallest useful interaction with realistic data and recovery states. Preserve local conventions and check semantic contrast.
4. Render on the requested platform. Inspect hierarchy, reflow, focus order, long content and error recovery. Test keyboard navigation on web, VoiceOver on iOS or TalkBack on Android.
5. Compare actual behavior to the checklist. Fix issues within scope and verify again. Report what remains unverified.

## Content model

- **Domain playbooks** are the deepest layer: audience, jobs, trust signals, IA, conversion, content checklist, anti-patterns, signature moves, recommended directions and palettes, and questions to ask before designing.
- **Taxonomy-only domains** have questions and mappings but no deep playbook. \`taste_get\` returns \`familyFallback\` with complete playbooks from the same family; say that they are fallbacks.
- **Directions** are complete visual arguments, not mood words.
- **Palettes** include contrast checks.
- **Type pairings** include display/text families, sources, and CSS notes.
- **Heroes and sections** are structural blueprints with mobile behavior.
- **Brand packs** are analyses of published design systems. They are references, not templates to clone.
- **Site studies** are text analyses of third-party sites. No screenshots or logos are bundled.
- **References** include the full Taste Skill essays, photo-set metadata, Playwright CLI guidance, and the web-guidelines agent instructions.

Reference documents are upstream guidance, not bundled executables. Their commands, CLIs, and scripts are not bundled with TastePro; only run them if the user's environment already has them.

## Attribution and licenses

Upstream content is pinned in \`sources.lock.json\` and \`content/generated/sources.json\`. The source libraries are MIT (Taste Skill, Awesome DESIGN.md, Vercel Web Interface Guidelines) and Apache-2.0 (Playwright CLI). TastePro's original code and content are Apache-2.0. See \`ATTRIBUTION.md\` and \`NOTICE\`.

## Hosted vs local

- Local stdio: \`npx tastepro --stdio\`. The client launches the process.
- Hosted HTTP: \`POST /mcp\` with Streamable HTTP. Hosted deployments authenticate with OAuth (the \`taste_audit\` tool needs the \`tastepro:audit\` scope) or a static bearer key for single operators. Explicitly anonymous endpoints are read-only and do not expose \`taste_audit\`.
- Health: \`GET /healthz\`. Root: \`GET /\`.
`;

export function skillMarkdown(audit: boolean) {
  if (audit) return SKILL_MARKDOWN;
  return SKILL_MARKDOWN.replace(
    /### .taste_audit.[\s\S]*?## A good build sequence/,
    "## A good build sequence",
  ).replace(
    /^- Hosted HTTP:.*$/m,
    "- Hosted HTTP uses POST /mcp. This server provides design guidance only.",
  );
}
