import { renderGeometryTool } from '../src/lib/geometry-tool.mjs';
import { loadPosts, validatePostReferences, renderBlogIndex, renderPost, postLastmod } from '../src/lib/posts.mjs';
import { loadSchedule, publishedPosts } from '../src/lib/post-publication.mjs';
import { ALL_LOCALES, localePath, localesForRoute, localizedCatalogPayload } from '../src/lib/i18n.mjs';
import { candidateIndexable } from '../src/lib/indexing.mjs';
import { publicActionManifest } from '../src/lib/analytics-context.mjs';
import { regionalPricePayload } from '../src/lib/regional-prices.mjs';
import { buildCostReferenceCsv } from '../src/lib/build-cost-reference.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { csvCell, booleanCell } from '../src/lib/csv.mjs';
import { createBuildOutput } from '../src/lib/build-output.mjs';
import { checkLinks } from './check-links.mjs';
import {
  loadDataset,
  joinProducts,
  joinCatalogCandidates,
  validateDataset,
  categoryMetric,
  formatAllInPrice,
  formatPrice,
  maxClearance,
  clearanceLongLabel
} from '../src/lib/data.mjs';
import {
  renderHome,
  catalogSummaries,
  renderModel,
  renderCandidateModel,
  renderBikeBuilder,
  renderElectronicGroupsets,
  renderCarbonWheels,
  renderTires,
  renderTireDetail,
  tireDetailPath,
  renderLandingPage,
  renderMethodology,
  renderPrivacy,
  renderTerms,
  renderImagePolicy,
  renderImageSources,
  render404
} from '../src/render.mjs';
import { buildLandingPages } from '../src/lib/landings.mjs';
import { COVERAGE_PATH, auditSocialVideoPages, loadSocialVideoManifest, validateSocialVideoAssets } from '../src/lib/social-video.mjs';
import { latestDate, sitemapXml } from '../src/lib/seo.mjs';
import { indexNow, createIndexNowManifest } from '../src/lib/indexnow.mjs';
import { HOME_TABLE_LABELS, homeMarkdown, llmsTxt, markdownPath, pageMarkdown, robotsTxt } from '../src/lib/agent-markdown.mjs';
import { CATALOG_ROUTES, SKILLS_ROUTE, agentCatalog, agentDiscoveryHeaders, loadAgentSkills, skillLinkErrors, skillsIndex } from '../src/lib/agent-skills.mjs';

const root = path.resolve(import.meta.dirname, '..');
const output = createBuildOutput(root);
const dist = output.directory;
process.once('exit', () => output.discard());
const githubRepository = process.env.GITHUB_REPOSITORY ?? '';
const [owner = '', repository = ''] = githubRepository.split('/');
const projectBase = repository && !repository.endsWith('.github.io') ? `/${repository}` : '';
const rawBase = process.env.PUBLIC_BASE_PATH ?? (process.env.GITHUB_ACTIONS === 'true' ? projectBase : '');
const base = rawBase ? `/${rawBase.replace(/^\/+|\/+$/g, '')}` : '';
const siteUrl = (process.env.PUBLIC_SITE_URL ?? (owner ? `https://${owner}.github.io` : 'https://example.invalid')).replace(/\/$/, '');
const repositoryUrl = (process.env.PUBLIC_REPOSITORY_URL ?? (githubRepository ? `https://github.com/${githubRepository}` : 'https://github.com/p0s/china-bike-research')).replace(/\/$/, '');

function ensureDir(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); }
function write(relative, content) {
  const file = path.join(dist, relative);
  ensureDir(file);
  fs.writeFileSync(file, content);
}
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, target);
    else fs.copyFileSync(source, target);
  }
}
function routeFile(route) {
  if (route === '/') return 'index.html';
  if (route.endsWith('.html')) return route.slice(1);
  return `${route.replace(/^\//, '').replace(/\/$/, '')}/index.html`;
}
const data = loadDataset();
const errors = validateDataset(data);
if (errors.length) {
  console.error(`Data validation failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
const products = joinProducts(data);
const candidates = joinCatalogCandidates(data);
const allPosts = loadPosts(root);
validatePostReferences(allPosts, data, products);
const posts = publishedPosts(allPosts, loadSchedule(root, allPosts));
const siteLastmod = latestDate([
  data.meta.snapshot_date,
  data.brands.map((item) => item.last_reviewed),
  data.platforms.map((item) => item.last_reviewed),
  data.candidates.map((item) => item.last_reviewed),
  data.prices.map((item) => item.observed_at),
  data.sources.map((item) => item.accessed_at),
  data.videos.flatMap((item) => [item.published_at, item.accessed_at])
], data.meta.snapshot_date);
const productLastmod = (product) => latestDate([
  product.brand.last_reviewed,
  product.platform.last_reviewed,
  product.prices.map((item) => item.observed_at),
  product.sources.map((item) => item.accessed_at),
  product.videos.flatMap((item) => [item.published_at, item.accessed_at])
], data.meta.snapshot_date);
const candidateLastmod = (entry) => latestDate([
  entry.candidate.last_reviewed,
  entry.price?.observed_at,
  entry.sources.map((item) => item.accessed_at),
  entry.videos.flatMap((item) => [item.published_at, item.accessed_at])
], data.meta.snapshot_date);
const productEvidenceDates = new Map(products.map((product) => [product.variant.id, productLastmod(product)]));
const candidateEvidenceDates = new Map(candidates.map((entry) => [entry.candidate.id, candidateLastmod(entry)]));
const landings = buildLandingPages({ products });
const ctx = {
  data,
  products,
  catalogCandidates: candidates,
  posts,
  googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION ?? '',
  base,
  siteUrl,
  repositoryUrl,
  now: new Date(),
  siteLastmod,
  productEvidenceDates,
  candidateEvidenceDates,
  brandLandingIds: new Set(landings.brandPages.map((entry) => entry.id))
};
const landingLastmod = (landing) => latestDate([
  landing.brand?.last_reviewed,
  landing.products.map((product) => productEvidenceDates.get(product.variant.id))
], siteLastmod);

copyDir(path.join(root, 'assets'), path.join(dist, 'assets'));
write('.nojekyll', '');
write('data/china-build-cost-reference.csv', buildCostReferenceCsv(data));

const pages = new Map();
function add(route, html, includeInSitemap = true, metadata = {}) {
  const file = routeFile(route);
  write(file, html);
  pages.set(route, { file, includeInSitemap, ...metadata });
}

// English routes stay unchanged. Chinese is rendered at build time, not translated
// after load; navigation and assets remain valid under a GitHub project base path.
function addLocalized(route, render, includeInSitemap = true, metadata = {}) {
  // Spanish and Russian publish only the interactive core routes.
  for (const locale of localesForRoute(route)) {
    const localized = { ...ctx, locale };
    let html = render(localized);
    if (route === '/') html = html.replace(/\n[ \t]+(?=<)/g, '\n');
    add(localePath(route, locale), html, includeInSitemap, { ...metadata, ...(locale === 'zh-Hans' && includeInSitemap ? { lastmod: latestDate([metadata.lastmod, '2026-09-22'], '2026-09-22') } : {}), locale, translationOf: route });
  }
}
const payloadVersion = (payload) => createHash('sha256').update(payload).digest('hex').slice(0, 12);
const catalogPayloads = Object.fromEntries(ALL_LOCALES.map((locale) => [locale,
  `${JSON.stringify(localizedCatalogPayload(catalogSummaries({ ...ctx, locale }, { groupedRows: true }), { base, locale, siteUrl })).replaceAll('<', '\\u003c')}\n`
]));
const regionalData = regionalPricePayload(data);
const regionalPayload = `${JSON.stringify(regionalData)}\n`;
// Keep cacheable data fast without combining a new UI with a prior deployment's
// cached schema, prices or FX snapshot in a returning visitor's browser.
ctx.catalogDataVersions = Object.fromEntries(Object.entries(catalogPayloads).map(([locale, payload]) => [locale, payloadVersion(payload)]));
ctx.regionalPriceDataVersion = payloadVersion(regionalPayload);
addLocalized('/', renderHome, true, { lastmod: latestDate([siteLastmod, '2026-09-22'], siteLastmod) });
write('data/regional-prices.json', regionalPayload);
write('data/analytics-context.json', `${JSON.stringify(publicActionManifest(products, candidates,
  { offers: regionalData.offers, sources: data.sources }))}\n`);
for (const [locale, payload] of Object.entries(catalogPayloads)) write(`data/home-catalog-${locale}.json`, payload);
for (const landing of landings.pages) {
  const lastmod = landingLastmod(landing);
  addLocalized(landing.route, (localized) => renderLandingPage(localized, { ...landing, lastmod }), true, { lastmod });
}
for (const product of products) addLocalized(`/models/${product.variant.id}/`, (localized) => renderModel(localized, product), true, { lastmod: productLastmod(product) });
for (const candidate of candidates) addLocalized(`/models/${candidate.candidate.id}/`, (localized) => renderCandidateModel(localized, candidate), candidateIndexable(candidate), { lastmod: candidateLastmod(candidate) });
for (const [route, render] of [
  ['/geometry/', renderGeometryTool], ['/methodology/', renderMethodology], ['/build/', renderBikeBuilder], ['/electronic-shifting/', renderElectronicGroupsets], ['/carbon-wheels/', renderCarbonWheels], ['/tires/', renderTires],
  ['/privacy/', renderPrivacy], ['/terms/', renderTerms], ['/image-policy/', renderImagePolicy], ['/image-sources/', renderImageSources]
]) addLocalized(route, render, true, { lastmod: siteLastmod });
const tireSources = new Map(data.sources.map((source) => [source.id, source]));
for (const tire of data.tires ?? []) {
  addLocalized(tireDetailPath(tire), (localized) => renderTireDetail(localized, tire, tireSources), false, { lastmod: tire.reviewed_at });
}
addLocalized('/blog/', (localized) => renderBlogIndex(localized, posts), true, { lastmod: latestDate(posts.map((post) => postLastmod(ctx, post)), siteLastmod) });
for (const post of posts) addLocalized(`/blog/${post.slug}/`, (localized) => renderPost(localized, post, posts), true, { lastmod: postLastmod(ctx, post) });
addLocalized('/404.html', render404, false);

const catalog = {
  generated_at: new Date().toISOString(),
  snapshot_date: data.meta.snapshot_date,
  scope: data.meta.scope,
  frameset_build_assumption: data.meta.frameset_build_assumption,
  license: 'CC BY 4.0',
  products: products.map(({ brand, platform, variant, prices, latestPrice, allInPrice, sources, image, imageSource, videos }) => ({
    id: variant.id,
    brand: { id: brand.id, name: brand.name, name_zh: brand.name_zh ?? null },
    platform,
    variant,
    prices,
    latest_price: latestPrice,
    display_price: {
      label: formatAllInPrice({ allInPrice }),
      ...allInPrice
    },
    image,
    image_source: imageSource ? { id: imageSource.id, type: imageSource.type, title: imageSource.title, publisher: imageSource.publisher, url: imageSource.url ?? null, ...(imageSource.authority_note ? { authority_note: imageSource.authority_note, authority_source_ids: imageSource.authority_source_ids } : {}) } : null,
    videos,
    sources: sources.map(({ id, type, title, publisher, language, accessed_at, url, reliability, notes, authority_note, authority_source_ids, classification_history }) => ({ id, type, title, publisher, language, accessed_at, url, reliability, notes, ...(authority_note ? { authority_note, authority_source_ids, classification_history } : {}) }))
  }))
};
write('data/catalog.json', `${JSON.stringify(catalog, null, 2)}\n`);
write('data/sources.json', `${JSON.stringify({ generated_at: catalog.generated_at, sources: data.sources }, null, 2)}\n`);
write('data/images.json', `${JSON.stringify({ generated_at: catalog.generated_at, images: data.images.filter((image) => image.buyer_visibility !== 'omit') }, null, 2)}\n`);
write('data/videos.json', `${JSON.stringify({ generated_at: catalog.generated_at, videos: data.videos }, null, 2)}\n`);
write('data/groupsets.json', `${JSON.stringify({ generated_at: catalog.generated_at, groupsets: data.groupsets }, null, 2)}\n`);
write('data/wheelsets.json', `${JSON.stringify({ generated_at: catalog.generated_at, wheelsets: data.wheelsets }, null, 2)}\n`);
write('data/tires.json', `${JSON.stringify({ generated_at: catalog.generated_at, tires: data.tires ?? [], coverage: data.tireCoverage ?? [], images: data.tireImages ?? [] }, null, 2)}\n`);
write('data/build-parts.json', `${JSON.stringify({ generated_at: catalog.generated_at, build_parts: data.buildParts }, null, 2)}\n`);

const headers = [
  'id','brand','brand_zh','model','type','category','handlebar',
  'complete_price_low_cny','complete_price_high_cny','complete_price_label','is_estimate','frameset_price_label','price_date','price_status',
  'clearance_mm','clearance_label','clearance_note','clearance_evidence','eligibility',
  'category_metric_label','category_metric','category_metric_details','bottom_bracket','hanger','storage','frame_weight_g','complete_weight_g','drivetrain',
  'manufacturing_relationship','manufacturing_confidence','china_availability','verdict','image_url','image_source','model_url','frame_weight_basis'
];
const rows = products.map(({ brand, platform, variant, latestPrice, allInPrice, image, imageSource }) => {
  const metric = categoryMetric(platform);
  const clearance = platform.tire_clearance ?? {};
  return [
  variant.id, brand.name, brand.name_zh ?? '', variant.name, variant.kind, platform.category, platform.handlebar,
  allInPrice.low ?? '', allInPrice.high ?? '', formatAllInPrice({ allInPrice }), allInPrice.estimated ? 'yes' : 'no', variant.kind === 'frameset' ? formatPrice(latestPrice) : '', latestPrice?.observed_at ?? '', latestPrice?.status ?? '',
  maxClearance(platform, variant.drivetrain?.layout) ?? '', clearanceLongLabel(platform), clearance.note ?? '', clearance.evidence ?? '', clearance.eligibility ?? '',
  metric.label, metric.value, metric.details.join(' '),
  variant.bottom_bracket ?? platform.frame.bottom_bracket, platform.frame.derailleur_hanger, booleanCell(platform.internal_storage),
  variant.claimed_frame_weight_g ?? platform.frame.claimed_frame_weight_g ?? '', variant.claimed_complete_weight_g ?? '',
  variant.drivetrain ? `${variant.drivetrain.brand} ${variant.drivetrain.model} ${variant.drivetrain.speeds}` : '',
  brand.manufacturing.relationship, brand.manufacturing.confidence, platform.china_availability, variant.editorial.verdict,
  image?.hosting.mode === 'remote' ? image.hosting.remote_url : image ? `${siteUrl}${base}${image.hosting.local_path}` : '',
  imageSource?.url ?? '', `${siteUrl}${base}/models/${variant.id}/`,
  variant.claimed_frame_weight_g != null ? variant.claimed_frame_weight_basis ?? '' : platform.frame.claimed_frame_weight_basis ?? platform.frame.claimed_frame_weight_g_by_size?.basis ?? ''
  ];
});
write('data/catalog.csv', `${headers.map(csvCell).join(',')}\n${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`);

// Agent-readable alternates: each public page's Markdown sits beside its HTML as index.md.
// Generating alternates does not modify HTML; normal build-time data freshness
// can still change the HTML hashes independently.
for (const [route, page] of pages) {
  if (route.endsWith('404.html')) continue;
  const html = fs.readFileSync(path.join(dist, page.file), 'utf8');
  const options = { canonical: `${siteUrl}${base}${route}`, lastmod: page.lastmod };
  if (page.translationOf !== '/') {
    write(markdownPath(page.file), pageMarkdown(html, options));
    continue;
  }
  const translated = localizedCatalogPayload(HOME_TABLE_LABELS.map((label) => ({ label })), { base, locale: page.locale, siteUrl });
  const labels = Object.fromEntries(HOME_TABLE_LABELS.map((label, index) => [label, translated[index].label]));
  write(markdownPath(page.file), homeMarkdown(html, JSON.parse(catalogPayloads[page.locale]), { ...options, labels }));
}
// Agent Skills: the reviewed SKILL.md bytes, their discovery index and one AI Catalog / ARD
// manifest, all static. Pages stay byte-identical.
const { skills: agentSkills, errors: skillErrors } = loadAgentSkills(root);
if (skillErrors.length) {
  console.error(`Agent skill validation failed with ${skillErrors.length} error(s):`);
  for (const error of skillErrors) console.error(`- ${error}`);
  process.exit(1);
}
if (agentSkills.length) {
  for (const skill of agentSkills) write(`${SKILLS_ROUTE.slice(1)}${skill.name}/SKILL.md`, skill.bytes);
  write(`${SKILLS_ROUTE.slice(1)}index.json`, `${JSON.stringify(skillsIndex(agentSkills, { base }), null, 2)}\n`);
  const agentCatalogJson = `${JSON.stringify(agentCatalog(agentSkills, { siteUrl, base }), null, 2)}\n`;
  for (const route of CATALOG_ROUTES) write(route.slice(1), agentCatalogJson);
  write('_headers', agentDiscoveryHeaders(agentSkills, { base }));
}
write('sitemap.xml', sitemapXml({ siteUrl, base, pages, fallbackLastmod: data.meta.snapshot_date }));
write('robots.txt', robotsTxt(`${siteUrl}${base}/sitemap.xml`));
write('llms.txt', llmsTxt({ siteUrl, base, repositoryUrl, has: (target) => pages.has(target) || fs.existsSync(path.join(dist, target)) }));
const indexNowManifest = createIndexNowManifest({ siteUrl, base, pages, readPage: file => fs.readFileSync(path.join(dist, file)) });
if (indexNowManifest) {
  write(`${indexNow.key}.txt`, `${indexNow.key}\n`);
  write(indexNow.manifestPath.slice(1), `${JSON.stringify(indexNowManifest)}\n`);
}
const homeHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
// Keep the comparison data in its own cacheable resource and one model link in
// every server-rendered row. The project-path build repeats its base in links.
const performanceBudget = { home_html_bytes: 890_000 + (base ? 35_000 : 0), home_elements: 8_650 };
const performance = {
  home_html_bytes: Buffer.byteLength(homeHtml),
  home_elements: (homeHtml.match(/<[a-z][^>]*>/gi) ?? []).length
};
for (const [metric, limit] of Object.entries(performanceBudget)) {
  if (performance[metric] > limit) {
    console.error(`Performance budget exceeded: ${metric} is ${performance[metric]}, limit ${limit}.`);
    process.exit(1);
  }
}
write('build-manifest.json', `${JSON.stringify({
  generated_at: catalog.generated_at,
  base,
  site_url: siteUrl,
  repository_url: repositoryUrl,
  counts: {
    brands: data.brands.length,
    platforms: data.platforms.length,
    variants: data.variants.length,
    prices: data.prices.length,
    sources: data.sources.length,
    images: data.images.length,
    videos: data.videos.length,
    groupsets: data.groupsets.length,
    build_parts: data.buildParts.length,
    wheelsets: data.wheelsets.length,
    pages: pages.size,
    locales: ALL_LOCALES.length,
    articles: posts.length,
    indexable_pages: [...pages.values()].filter((page) => page.includeInSitemap).length,
    noindex_pages: [...pages.values()].filter((page) => !page.includeInSitemap).length
  },
  performance,
  performance_budget: performanceBudget
}, null, 2)}\n`);

// Link-preview clips: committed files match their manifest, and every page names the clip for its
// preview still (or the shared fallback) without loading it. The first authoring run starts without one.
const socialVideos = loadSocialVideoManifest(root);
let socialVideoSummary = 'no clips authored yet (npm run social-video:author)';
if (socialVideos.fallback) {
  const coverage = JSON.parse(fs.readFileSync(path.join(root, COVERAGE_PATH), 'utf8'));
  const builtPages = function* () {
    for (const [route, page] of pages) yield { route, canonical: page.translationOf ?? route, html: fs.readFileSync(path.join(dist, page.file), 'utf8') };
  };
  const audit = auditSocialVideoPages(builtPages(), { siteUrl, base, root, data: socialVideos, coverage });
  const socialErrors = [...validateSocialVideoAssets(root, socialVideos), ...audit.errors];
  if (socialErrors.length) {
    console.error(`Social-video validation failed with ${socialErrors.length} error(s):`);
    for (const error of socialErrors.slice(0, 50)) console.error(`- ${error}`);
    process.exit(1);
  }
  const { pages: count, clips, pendingRoutes } = audit.summary;
  socialVideoSummary = `${count} pages use ${clips} clips${pendingRoutes.length ? `; ${pendingRoutes.length} route(s) share the fallback until \`npm run social-video:author\` (${pendingRoutes.slice(0, 3).join(', ')})` : ''}`;
}

// Validate the staged output before replacing the last good build.
const skillLinks = skillLinkErrors(agentSkills, (pathname) => fs.existsSync(path.join(dist, pathname.endsWith('/') ? `${pathname}index.html` : pathname)));
if (skillLinks.length) {
  console.error(`Agent skill link validation failed with ${skillLinks.length} error(s):`);
  for (const error of skillLinks) console.error(`- ${error}`);
  process.exit(1);
}
const { errors: linkErrors, checked: checkedLinks } = checkLinks(dist);
if (linkErrors.length) {
  console.error(`Internal link validation failed with ${linkErrors.length} error(s):`);
  for (const error of linkErrors) console.error(`- ${error}`);
  process.exit(1);
}

output.publish();
console.log(`Built ${pages.size} pages for ${products.length} products.`);
console.log(`Generated link check passed: ${checkedLinks} local links; no orphaned sitemap pages.`);
console.log(`Social previews: ${socialVideoSummary}.`);
console.log(`Base path: ${base || '/'}`);
console.log(`Output: ${output.destination}`);
