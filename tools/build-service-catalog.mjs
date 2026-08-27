import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = resolve(
  projectRoot,
  "..",
  "deployment",
  "homepage-label-image-fix-20260729",
  "public_trade_inventory_raw.json",
);
const overridesPath = resolve(projectRoot, "public", "data", "service-overrides.json");
const expandedOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-expanded.json");
const secondOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-second.json");
const hardeningOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-hardening.json");
const roundTwoHardeningOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-round2-hardening.json");
const roundThreeHardeningOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-round3-hardening.json");
const roundFourHardeningOverridesPath = resolve(projectRoot, "public", "data", "service-overrides-round4-hardening.json");
const outputPath = resolve(projectRoot, "public", "data", "services.json");

const [sourceText, ...overrideTexts] = await Promise.all([
  readFile(sourcePath, "utf8"),
  readFile(overridesPath, "utf8"),
  readFile(expandedOverridesPath, "utf8"),
  readFile(secondOverridesPath, "utf8"),
  readFile(hardeningOverridesPath, "utf8"),
  readFile(roundTwoHardeningOverridesPath, "utf8"),
  readFile(roundThreeHardeningOverridesPath, "utf8"),
  readFile(roundFourHardeningOverridesPath, "utf8"),
]);

const source = JSON.parse(sourceText);
const overrideLayers = overrideTexts.map((text) => JSON.parse(text));
const overrides = Object.fromEntries(
  [...new Set(overrideLayers.flatMap((layer) => Object.keys(layer)))].map((id) => {
    const entries = overrideLayers.map((layer) => layer[id] || {});
    return [id, entries.reduce((merged, entry) => ({
      ...merged,
      ...entry,
      aliases: [...new Set([...(merged.aliases || []), ...(entry.aliases || [])])],
      signals: [...new Set([...(merged.signals || []), ...(entry.signals || [])])],
      questions: entry.questions || merged.questions || [],
    }), {})];
  }),
);

function cleanHtml(value = "") {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function cleanLabel(row) {
  const label = row.title_label || row.title || row.job_slug;
  return label.replace(/\s+Quotes?$/i, "").trim();
}

const services = source
  .map((row) => {
    const override = overrides[row.job_slug] || {};
    const label = override.label || cleanLabel(row);
    return {
      id: row.job_slug,
      taxonomy: row.taxonomy_slug,
      label,
      title: row.title,
      url: row.url,
      summary: cleanHtml(row.excerpt),
      aliases: override.aliases || [],
      signals: override.signals || [],
      questions: override.questions || [],
    };
  })
  .sort((a, b) => a.label.localeCompare(b.label, "en-GB"));

if (services.length !== 222) {
  throw new Error(`Expected 222 public services, found ${services.length}.`);
}
if (new Set(services.map(({ id }) => id)).size !== services.length) {
  throw new Error("The service catalogue contains duplicate job slugs.");
}
for (const service of services) {
  const url = new URL(service.url);
  if (url.protocol !== "https:" || url.hostname !== "here4homes.uk") {
    throw new Error(`Unexpected service URL for ${service.id}.`);
  }
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify({ version: 1, count: services.length, services }, null, 2)}\n`);
console.log(`Wrote ${services.length} services to ${outputPath}`);
