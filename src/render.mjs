import { initialBuildPresentation, buildBaseFactRows, formatBuildYuan, formatBuildWeight } from '../assets/builder-presentation.js';
import { structuredGeometry, candidateGeometry, isGeometryTableFact } from './lib/model-geometry.mjs';
import { translate } from '../assets/i18n.js';
import { localizedCredit, localizeHtml, clarifyMainlandInDisplayHtml } from './lib/i18n.mjs';
import { relatedArticleLinks } from './lib/posts.mjs';
import { renderEditorialCredits } from './lib/editorial-images.mjs';
import { reviewBasisNotice } from './lib/editorial-review.mjs';
import { candidateIndexable } from './lib/indexing.mjs';
import { productLinkContext } from './lib/analytics-context.mjs';
import { clockLabel, renderVideoEntries, timestampUrl } from './lib/videos.mjs';
import { opinionAggregate } from './lib/opinions.mjs';
import { shoppingLinksHtml } from './lib/shopping-links.mjs';
import { DESTINATION_GROUPS, PRICE_CURRENCIES, convertPrice, countryName, regionalPrice } from '../assets/regional-prices.js';
import { priceDisplay, pricePopoverLines } from '../assets/price-display.js';
import { clearanceParts, weightParts, normalizeSpeeds, catalogClearance, unsupportedTireLayouts } from '../assets/catalog-format.js';
import { priceEvidence, evidencePriceBounds } from './lib/price-evidence.mjs';
import { chinaPriceBasis, latestExchangeRates } from './lib/regional-prices.mjs';
import { candidateShiftingClass, variantShiftingClass } from './lib/shifting.mjs';
import { OWNER_ASPECTS, OWNER_CODES, OWNER_RATING_MIN, WET_WIDTHS, budgetShortlist, comparableRollingTest, headlineTest, measuredWetGrip, ownerCheckStatus, ownerRatings, referenceSize, sizeInRange, sizeLabel, tireGroups, tireShortlists } from './lib/tires.mjs';
import {
  categoryLabel,
  categoryFamily,
  categoryFamilies as membershipFamilies,
  categoryMemberships,
  categoryMetric,
  buildSlotIds,
  supportedCategories,
  clearanceLabel,
  clearanceLongLabel,
  evidenceLabel,
  formatAllInPrice,
  formatCny,
  formatPrice,
  formatRange,
  hasCatalogPhoto,
  joinCatalogCandidates,
  maxClearance,
  wheelsetFreehubLabels,
} from './lib/data.mjs';
import {
  escapeAttr,
  escapeHtml,
  layout,
  safeJson,
  url
} from './lib/html.mjs';
import {
  collectionStructuredData,
  datasetStructuredData,
  latestDate,
  modelPageStructuredData,
  websiteStructuredData,
  webApplicationStructuredData
} from './lib/seo.mjs';

const description = 'A concise comparison of bicycles and frame builds available to riders in China.';
// Project-made homepage link-preview clip; assets/social-video/home-switchback-signature.provenance.json records it.
const homeSocialVideo = { path: '/assets/social-video/home-switchback-signature-aded1fdcc8.mp4', type: 'video/mp4', width: 960, height: 540 };
const footerDescription = 'Chinese Bikes compares Chinese road, gravel, and carbon-bike options using dated China-market prices, documented specifications, and transparent frameset-build estimates.';

export function page(ctx, { title = '', current = '', path = '/', description: desc = description, body, noindex = false, image = '', imageAlt = '', imageWidth = '', imageHeight = '', imageType = '', video = null, ogType = 'website', structuredData = [], headerTools = '', modules = [] }) {
  return layout({
    base: ctx.base,
    locale: ctx.locale ?? 'en',
    googleSiteVerification: ctx.googleSiteVerification ?? '',
    repositoryUrl: ctx.repositoryUrl,
    siteUrl: ctx.siteUrl,
    title,
    current,
    path,
    description: desc,
    body,
    noindex,
    image,
    imageAlt,
    imageWidth,
    imageHeight,
    imageType,
    video,
    ogType,
    structuredData,
    datasetUpdated: ctx.siteLastmod ?? ctx.data.meta.snapshot_date,
    catalogReviewed: ctx.data.meta.snapshot_date,
    footerDescription,
    headerTools,
    modules
  });
}

function breadcrumbs(ctx, name, trail = [], { catalogBack = false } = {}) {
  const items = [
    { name: 'Home', path: '/' },
    ...trail
  ];
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${items.map((item, index) => `<li><a href="${url(ctx.base, item.path)}"${catalogBack && index === 0 ? ' data-catalog-back' : ''}>${escapeHtml(item.name)}</a></li>`).join('')}<li aria-current="page">${escapeHtml(name)}</li></ol></nav>`;
}

function productEvidenceDate(ctx, product) {
  return ctx.productEvidenceDates?.get(product.variant.id) ?? latestDate([
    product.brand.last_reviewed,
    product.platform.last_reviewed,
    product.prices.map((item) => item.observed_at),
    product.sources.map((item) => item.accessed_at)
  ], ctx.data.meta.snapshot_date);
}

function candidateEvidenceDate(ctx, entry) {
  return ctx.candidateEvidenceDates?.get(entry.candidate.id) ?? latestDate([
    entry.candidate.last_reviewed,
    entry.price?.observed_at,
    entry.sources.map((item) => item.accessed_at)
  ], ctx.data.meta.snapshot_date);
}

function evidenceContext(ctx, date, { sourceTarget = '' } = {}) {
  return `<p class="evidence-context"><span>Evidence reviewed through <time datetime="${escapeAttr(date)}">${escapeHtml(date)}</time>. Price records retain their own observation dates and conditions.</span><span>${sourceTarget ? `<a href="#${escapeAttr(sourceTarget)}">View sources</a><span aria-hidden="true"> · </span>` : ''}<a href="${url(ctx.base, '/methodology/')}">Methodology and dataset</a></span></p>`;
}

function imageUrl(ctx, image) {
  return hasCatalogPhoto(image) ? url(ctx.base, image.hosting.local_path) : '';
}

function responsiveImage(ctx, image, { hero = false, comparison = false } = {}) {
  const variants = image?.hosting?.variants;
  if (!Array.isArray(variants) || variants.length === 0) return null;
  const sorted = [...variants].sort((a, b) => a.width - b.width);
  const largest = sorted.at(-1);
  return {
    width: largest.width,
    height: largest.height,
    srcset: sorted.map((variant) => `${image.hosting.mode === 'local' ? url(ctx.base, variant.url) : variant.url} ${variant.width}w`).join(', '),
    sizes: comparison
      ? '120px'
      : hero
        ? '(max-width: 720px) calc(100vw - 24px), 680px'
        : '(max-width: 720px) 132px, 156px'
  };
}

function responsiveAttributes(ctx, image, options) {
  const responsive = responsiveImage(ctx, image, options);
  if (!responsive) return { width: 1200, height: 800, attributes: '' };
  return {
    ...responsive,
    attributes: ` srcset="${escapeAttr(responsive.srcset)}" sizes="${escapeAttr(responsive.sizes)}"`
  };
}

function renderedImageAttributes(ctx, image, { hero = false } = {}) {
  const card = !hero && image?.hosting.mode === 'local'
    ? image.hosting.variants?.find((variant) => variant.purpose === 'card')
    : null;
  if (card) return { source: url(ctx.base, card.url), width: card.width, height: card.height, attributes: '' };
  return { source: imageUrl(ctx, image), ...responsiveAttributes(ctx, image, { hero }) };
}

function comparisonImageFields(ctx, image) {
  const responsive = responsiveImage(ctx, image, { comparison: true });
  return responsive ? {
    imageSrcset: responsive.srcset,
    imageSizes: responsive.sizes,
    imageWidth: responsive.width,
    imageHeight: responsive.height
  } : {};
}

// An exact-configuration claim stands only for the builds an image names; without one it shows the frame platform.
function creditAccuracy(image) {
  return image.subject_accuracy === 'exact-variant' && image.platform_id && !image.variant_ids?.length ? 'exact-platform' : image.subject_accuracy;
}

function accuracyLabel(accuracy) {
  return {
    'exact-variant': 'Exact configuration shown',
    'exact-platform': 'Exact frame platform',
    'same-platform': 'Same frame platform; components may differ',
    'same-model-different-color': 'Exact model; color may differ',
    'same-model-different-market-build': 'Same model name; regional build differs',
    'exact-model': 'Exact model shown',
    'exact-family': 'Same product family; parts may differ',
    illustrative: 'Illustrative image; not a product photo'
  }[accuracy] ?? 'Image status unclassified';
}

function imageElement(ctx, product, { hero = false, image = product.image, className = '', decorative = false, galleryHero = false } = {}) {
  const responsive = renderedImageAttributes(ctx, image, { hero });
  const source = responsive.source;
  if (!source) return '';
  const alt = decorative ? '' : image?.alt ?? `${product.brand.name} ${product.variant.name}`;
  const remote = image?.hosting.mode === 'remote';
  return `<img${className ? ` class="${escapeAttr(className)}"` : ''} src="${escapeAttr(source)}"${responsive.attributes} alt="${escapeAttr(alt)}" width="${responsive.width}" height="${responsive.height}" ${hero ? 'loading="eager" fetchpriority="high" decoding="async" data-product-image' : 'loading="lazy"'}${remote ? ' referrerpolicy="no-referrer"' : ''}${decorative ? ' aria-hidden="true"' : ''}${galleryHero ? ' data-gallery-hero' : ''}>`;
}

function candidateImageElement(ctx, entry, { hero = false, image = entry.image, className = '', decorative = false, galleryHero = false } = {}) {
  const responsive = renderedImageAttributes(ctx, image, { hero });
  const source = responsive.source;
  if (!source) return '';
  const alt = decorative
    ? ''
    : image?.alt ?? `${entry.candidate.name} candidate image`;
  const remote = image?.hosting.mode === 'remote';
  return `<img${className ? ` class="${escapeAttr(className)}"` : ''} src="${escapeAttr(source)}"${responsive.attributes} alt="${escapeAttr(alt)}" width="${responsive.width}" height="${responsive.height}" ${hero ? 'loading="eager" fetchpriority="high" decoding="async" data-product-image' : 'loading="lazy"'}${remote ? ' referrerpolicy="no-referrer"' : ''}${decorative ? ' aria-hidden="true"' : ''}${galleryHero ? ' data-gallery-hero' : ''}>`;
}

function candidateImage(ctx, entry) {
  if (!imageUrl(ctx, entry.image)) return '';
  const accuracy = entry.image.subject_accuracy ?? 'illustrative';
  const needsNote = !['exact-variant', 'exact-platform'].includes(accuracy);
  const detailUrl = url(ctx.base, `/models/${entry.candidate.id}/`);
  const visual = `<a class="product-image-link" href="${detailUrl}" data-model-link>${candidateImageElement(ctx, entry)}</a>`;
  return `<span class="product-image">${visual}${needsNote ? infoTip('About this image', [accuracyLabel(accuracy), entry.image.display_note ?? 'The image identifies the model but may not show the exact listed components.'], {}, 'image-info') : ''}</span>`;
}

function imageCredit(image) {
  const suffix = image.display_note ? ` — ${image.display_note}` : '';
  return suffix && image.credit?.endsWith(suffix) ? image.credit.slice(0, -suffix.length) : image.credit ?? 'Product image';
}
function imageScope(image, gallery = false) {
  return `<p class="image-scope"${gallery ? ' data-gallery-note-text' : ''}${image?.display_note ? '' : ' hidden'}>${escapeHtml(image?.display_note ?? '')}</p>`;
}

function modelGalleryFigure(ctx, entry, renderImage, fallbackAlt) {
  const images = [entry.image, ...(entry.galleryImages ?? [])].filter((image) => imageUrl(ctx, image));
  if (!images.length) return '';
  const sourceUrl = (image, index) => image.source_media_page_url ?? (index === 0 ? entry.imageSource : image.source)?.url;
  const caption = (image, index) => {
    const credit = localizedCredit(imageCredit(image), ctx.locale);
    const count = `${image.label ?? `View ${index + 1}`} (${index + 1} of ${images.length})`;
    const original = [credit, accuracyLabel(image.display_accuracy ?? image.subject_accuracy ?? 'illustrative'), images.length > 1 ? count : ''].filter(Boolean).join(' · ');
    // Translate each caption once. Qualifications remain a separate visible
    // note so changing the selected view preserves the audited media scope.
    return [translate(original, ctx.locale), images.length === 1 ? translate(count, ctx.locale) : ''].filter(Boolean).join(' · ');
  };
  const sourceLink = (image, index) => sourceUrl(image, index)
    ? `<a href="${escapeAttr(sourceUrl(image, index))}" rel="noreferrer">source</a>`
    : '';
  // One slideshow: every view is a slide with its own caption, source and scope note,
  // reachable by swiping, by the thumbnail links (fragment navigation works without
  // JavaScript) or by the keyboard, so no second "all images" list repeats it.
  const slides = images.map((image, index) => `<figure class="model-figure gallery-slide" id="gallery-view-${index + 1}" data-gallery-slide${images.length > 1 ? ` aria-label="${escapeAttr(translate(`Image ${index + 1} of ${images.length}`, ctx.locale))}"` : ''}><span class="product-image hero-image">${renderImage(image, { hero: index === 0, className: 'gallery-hero-image', galleryHero: true })}</span><figcaption><span data-localized-caption data-image-caption-status>${escapeHtml(caption(image, index))}</span> ${sourceLink(image, index)}${imageScope(image)}</figcaption></figure>`).join('');
  const thumbs = images.map((image, index) => `<a class="gallery-thumb" href="#gallery-view-${index + 1}" aria-label="${escapeAttr(`Show ${image.label ?? `product image ${index + 1}`} — ${accuracyLabel(image.display_accuracy ?? image.subject_accuracy ?? 'illustrative')}`)}"${index === 0 ? ' aria-current="true"' : ''} data-gallery-thumb${image.display_note ? ` title="${escapeAttr(image.display_note)}"` : ''}>${renderImage(image, { className: 'gallery-thumb-image', decorative: true })}</a>`).join('');
  return `<div class="model-gallery" data-image-gallery><div class="gallery-track" data-gallery-track${images.length > 1 ? ` role="region" aria-roledescription="${escapeAttr(translate('slideshow', ctx.locale))}" aria-label="${escapeAttr(translate('Product images', ctx.locale))}" tabindex="0"` : ''}>${slides}</div>${images.length > 1 ? `<p class="sr-only" id="gallery-rail-hint">${escapeHtml(translate('Swipe or scroll the photos, or use the arrow keys, Home and End on the thumbnails.', ctx.locale))}</p><div class="model-gallery-strip" role="group" aria-label="${escapeAttr(translate('Product image views', ctx.locale))}" aria-describedby="gallery-rail-hint">${thumbs}</div>` : ''}</div>`;
}

function candidateGalleryFigure(ctx, entry) {
  return modelGalleryFigure(ctx, entry, (image, options) => candidateImageElement(ctx, entry, { image, ...options }), entry.candidate.name);
}

function productGalleryFigure(ctx, product) {
  return modelGalleryFigure(ctx, product, (image, options) => imageElement(ctx, product, { image, ...options }), `${product.brand.name} ${product.variant.name}`);
}

function brandDisplayLabel(brand) {
  return [brand.name, brand.name_zh].filter((value, index, all) => value && all.findIndex((other) => String(other).toLocaleLowerCase() === String(value).toLocaleLowerCase()) === index).join(' · ');
}

function infoTip(label, lines, attributes = {}, wrapperClass = '', buttonText = 'i') {
  const content = JSON.stringify(lines.filter(Boolean).map(String));
  const extra = Object.entries(attributes)
    .map(([name, value]) => ` ${escapeAttr(name)}="${escapeAttr(value)}"`)
    .join('');
  return `<span class="tooltip${wrapperClass ? ` ${escapeAttr(wrapperClass)}` : ''}"><button class="${buttonText === 'i' ? 'info-button' : 'fact-button'}" type="button" aria-label="${escapeAttr(label)}" aria-expanded="false" aria-controls="shared-tooltip" data-tooltip-lines="${escapeAttr(content)}"${extra}>${escapeHtml(buttonText)}</button></span>`;
}

function buildAssumption(ctx) {
  return ctx.data.meta.frameset_build_assumption;
}

function buildPresetOptions(ctx) {
  return buildAssumption(ctx).presets.map((preset) => {
    const label = preset.custom
      ? preset.label
      : preset.manual_allowance
        ? `${preset.label} · enter allowance`
        : `${preset.label} · +${formatCny(preset.amount_cny)}`;
    return `<option value="${escapeAttr(preset.id)}"${preset.default ? ' selected' : ''}${Number.isFinite(preset.amount_cny) ? ` data-build-amount="${preset.amount_cny}"` : ''}${preset.manual_allowance ? ' data-build-manual="true"' : ''}${preset.groupset_id ? ` data-groupset-id="${escapeAttr(preset.groupset_id)}"` : ''}>${escapeHtml(label)}</option>`;
  }).join('');
}

function buildPresetNotes(ctx) {
  const assumption = buildAssumption(ctx);
  return [
    assumption.summary,
    ...assumption.presets.filter((preset) => Number.isFinite(preset.amount_cny)).map((preset) => `${preset.label}: ${formatCny(preset.amount_cny)} total build allowance. ${preset.basis}.`),
    ...assumption.presets.filter((preset) => preset.manual_allowance).map((preset) => `${preset.label}: enter the total remaining-build allowance. ${preset.basis}.`),
    'Choose Custom allowance to enter a current Taobao quote or your own parts budget.'
  ];
}

function sentenceLabel(value, labels = {}) {
  if (!value) return 'Unverified';
  const text = labels[value] ?? String(value).replaceAll('-', ' ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function electronicGroupsetReference(ctx, value) {
  return /\b(?:Di2|AXS|eTap|XPLR|L-TWOO|LTWOO|eRX|eR9|eGR|WheelTop|Wheeltop|EDS TX|GeX|Magene|QED|PES)\b/i.test(String(value ?? ''))
    ? ` <a class="reference-link" href="${url(ctx.base, '/electronic-shifting/')}">system reference</a>`
    : '';
}

function confidenceLabel(value) {
  return sentenceLabel(value, {
    'low-medium': 'low–medium',
    'medium-low': 'medium–low',
    'medium-high': 'medium–high'
  });
}

function relationshipLabel(value) {
  return sentenceLabel(value, {
    'brand-identity-only': 'brand identity; factory not verified',
    'design-brand-unknown-factory': 'design brand; factory not verified',
    'brand-with-contract-or-integrated-production': 'brand with contract or integrated production'
  });
}

// Missing storage evidence stays unknown rather than reading as No.
function storageLabel(value) {
  return value === true ? 'Yes' : value === false ? 'No' : null;
}

// A superseded status names the record's own recorded successor, never another model's.
function availabilityLabel(value, record) {
  return sentenceLabel(value, {
    'direct-brand': 'brand direct',
    'direct-factory': 'factory direct',
    'mainland-and-direct': 'retail and direct sales in mainland China',
    'mainland-domestic': 'domestic sales in mainland China',
    'mainland-marketplace-observed': 'observed on mainland China marketplaces',
    'discontinued-superseded': `discontinued; superseded by the ${successorLabel(record)}`,
    'preorder-direct': 'direct preorder'
  });
}

function warrantyLabel(value) {
  return sentenceLabel(value, { 'verify-exact-seller-and-sku': 'verify for the exact seller and SKU' });
}

function priceStatusLabel(status) {
  return sentenceLabel(status, {
    'approximate-current': 'approximate current price',
    'configuration-dependent': 'configuration-dependent price',
    'configuration-or-promotion-range': 'configuration or promotion range',
    historical: 'historical price',
    'historical-promo': 'historical promotion',
    'historical-superseded': 'historical price for a superseded model',
    'observed-current': 'observed current price',
    'official-current': 'official current price',
    'promotion-conditional': 'promotion-conditional price'
  });
}

function compactPriceStatus(status) {
  return {
    'approximate-current': 'Approx.',
    'configuration-dependent': 'Variable',
    'configuration-or-promotion-range': 'Variable',
    historical: 'Historical',
    'historical-promo': 'Historical promo',
    'historical-superseded': 'Historical · superseded',
    'observed-current': 'Observed',
    'official-current': 'Official',
    'promotion-conditional': 'Promo'
  }[status] ?? sentenceLabel(status);
}

function priceState(product) {
  const status = compactPriceStatus(product.latestPrice?.status);
  const date = product.latestPrice?.observed_at;
  return [status, date].filter(Boolean).join(' · ');
}

function priceStateClass(product) {
  const status = product.latestPrice?.status ?? '';
  if (status.startsWith('historical')) return 'is-historical';
  if (status.includes('promotion') || status.includes('configuration')) return 'is-conditional';
  return '';
}

function platformIsSuperseded(product) {
  return product.platform.status === 'superseded';
}

function successorLabel(record, fallback = 'newer generation') {
  return record?.successor?.label ?? fallback;
}

function publishedPriceLabel(product) {
  return platformIsSuperseded(product) ? 'Not sold new' : formatAllInPrice(product);
}

function publishedPriceState(product) {
  return platformIsSuperseded(product)
    ? `Superseded by ${successorLabel(product.platform)}`
    : priceState(product);
}

// Price records keep the recorded amount; only headlines round to whole yuan.
function exactPriceLabel(price) {
  const low = price?.amount_cny ?? price?.low_cny;
  const high = price?.amount_cny ?? price?.high_cny ?? low;
  if (!Number.isFinite(low)) return formatPrice(price);
  const format = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
  return Number.isFinite(high) && high !== low ? `¥${format(low)}–${format(high)}` : `¥${format(low)}`;
}

function priceTooltipLines(ctx, product) {
  const { variant, latestPrice, allInPrice } = product;
  const lines = [];
  if (platformIsSuperseded(product)) lines.push(`This version is no longer sold new and was superseded by the ${successorLabel(product.platform)}.`);
  if (variant.kind === 'frameset') {
    lines.push(`Frameset price: ${formatPrice(latestPrice)}.`);
    lines.push(`Estimated complete adds ${formatCny(allInPrice.buildAmount)} for the selected ${buildAssumption(ctx).label}.`);
  }
  if (latestPrice?.observed_at) {
    lines.push(latestPrice.status?.startsWith('historical')
      ? `Historical price observed ${latestPrice.observed_at}.`
      : `Price observed ${latestPrice.observed_at}.`);
  }
  if (latestPrice?.status && latestPrice.status !== 'available') lines.push(`Record status: ${priceStatusLabel(latestPrice.status)}.`);
  if (latestPrice?.conditions) lines.push(latestPrice.conditions);
  return lines;
}

// Reviewer and owner fit checks from transcript-verified videos stay beside,
// never inside, the recorded maximum.
function clearanceFieldReports(product) {
  const videos = new Map((product.videos ?? []).map((video) => [video.id, video]));
  return (product.platform.tire_clearance?.field_reports ?? [])
    .map((report) => ({ ...report, video: videos.get(report.video_id) }))
    .filter((report) => report.video);
}

function fieldReportLine(report) {
  return `Field check (${report.video.channel_name} video, ${clockLabel(report.at_seconds)}): ${report.summary} Build: ${report.configuration}.`;
}

function clearanceSetupHint(platform) {
  return platform.tire_clearance?.drivetrain_limits_mm
    ? 'Front-derailleur, rim and tire choice affect fit.' : '';
}

function clearanceTooltipLines(product) {
  const clearance = product.platform.tire_clearance;
  if (!clearance) return ['Tire clearance is not a common comparison field for this category.'];
  return [
    `${clearanceLongLabel(product.platform)}.`,
    `Evidence: ${evidenceLabel(clearance.evidence)}.`,
    clearance.note,
    clearanceSetupHint(product.platform),
    ...clearanceFieldReports(product).map(fieldReportLine),
    clearance.eligibility !== 'pass' ? `Eligibility: ${clearance.eligibility}. Verify the exact SKU before buying.` : ''
  ];
}

function clearancePopoverLines(product) {
  const clearance = product.platform.tire_clearance;
  if (!clearance) return [];
  return [
    `Evidence: ${evidenceLabel(clearance.evidence)}.`,
    clearanceSetupHint(product.platform),
    ...clearanceFieldReports(product).slice(0, 2).map((report) => report.short)
  ].filter(Boolean);
}

// Fit and frame evidence points stay visible as one compact list grouped by topic; the
// decision panel's info buttons link to each group.
function modelEvidencePoints(product) {
  const groups = [
    ['tire-clearance-evidence', 'Tire clearance', clearanceTooltipLines(product).filter(Boolean), clearanceFieldReportNote(product)],
    ['frame-evidence', 'Frame', frameTooltipLines(product).filter(Boolean), '']
  ].filter(([, , lines]) => lines.length);
  if (!groups.length) return '';
  return `<section class="model-evidence" aria-labelledby="model-evidence-title"><h2 id="model-evidence-title">Fit and frame evidence</h2><dl class="evidence-points">${groups.map(([id, label, lines, extra]) => `<div id="${id}"><dt>${escapeHtml(label)}</dt><dd><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>${extra}</dd></div>`).join('')}</dl></section>`;
}

// Price records read as one dated table: newest first, amount, type and status, conditions.
// The status shows on its own line; a hidden separator keeps text, Markdown and screen readers from running them together.
function priceHistoryTable(rows) {
  if (!rows.length) return '';
  return `<table class="price-history"><thead><tr><th scope="col">Observed</th><th scope="col">Price</th><th scope="col">Type</th><th scope="col">Conditions</th></tr></thead><tbody>${rows.map((row) => `<tr><td class="price-history-date" data-label="Observed">${row.date ? `<time datetime="${escapeAttr(row.date)}">${escapeHtml(row.date)}</time>` : escapeHtml('Date not recorded')}</td><td class="price-history-amount" data-label="Price">${escapeHtml(row.amount)}</td><td class="price-history-type" data-label="Type">${row.type.map((part, index) => index ? `<span class="sr-only"> · </span><span>${escapeHtml(part)}</span>` : escapeHtml(part)).join('')}</td><td class="price-history-conditions" data-label="Conditions">${escapeHtml(row.conditions || '—')}</td></tr>`).join('')}</tbody></table>`;
}

function clearanceFieldReportNote(product) {
  return clearanceFieldReports(product).map((report) => `<small class="fact-field-report"><span>${escapeHtml(report.short)}</span> · <a href="${escapeAttr(timestampUrl(report.video, report.at_seconds))}" rel="noreferrer">${escapeHtml(report.video.channel_name)} ${escapeHtml(clockLabel(report.at_seconds))}</a></small>`).join('');
}

function publishedTireClearance(product) {
  const recorded = Boolean(product.platform.tire_clearance);
  return {
    value: recorded ? clearanceLabel(product.platform, product.variant.drivetrain?.layout) : '—',
    sortValue: maxClearance(product.platform, product.variant.drivetrain?.layout) ?? 0,
    details: recorded ? clearanceTooltipLines(product) : [],
    fieldReport: clearanceFieldReports(product).map((report) => report.short).join(' · ')
  };
}

function candidateTireClearance(entry) {
  const facts = entry.candidate.facts ?? {};
  const value = facts.tire_clearance_mm;
  const basis = facts.tire_clearance_basis ?? '';
  const fitted = /^documented fitted|^fitted/i.test(basis);
  return {
    value: facts.tire_clearance_drivetrain_limits_mm
      ? clearanceLabel({ tire_clearance: { drivetrain_limits_mm: facts.tire_clearance_drivetrain_limits_mm } })
      : Number.isFinite(value) ? `${value} mm${fitted ? ' fitted' : ''}` : '—',
    sortValue: Number.isFinite(value) && !fitted ? value : 0,
    fitted,
    details: Number.isFinite(value) ? (basis || 'Recorded maximum tire clearance.') : ''
  };
}

function drivetrainLabel(ctx, product) {
  if (product.variant.kind === 'frameset') return '';
  const drivetrain = product.variant.drivetrain;
  if (!drivetrain) return 'Not recorded';
  return `${drivetrain.brand} ${drivetrain.model}`;
}

function drivetrainSubline(ctx, product) {
  if (product.variant.kind === 'frameset') return '';
  const drivetrain = product.variant.drivetrain;
  if (!drivetrain) return '';
  // Omit the speed count when the model name already states it.
  const speeds = normalizeSpeeds(drivetrain.speeds);
  // "Wireless" is reserved for fully wireless systems; wired-derailleur systems read electronic.
  const shifting = { mechanical: 'mechanical', electronic: 'electronic', 'electronic-wireless': 'electronic, fully wireless' }[drivetrain.shifting] ?? '';
  return [normalizeSpeeds(drivetrainLabel(ctx, product)).includes(speeds) ? '' : speeds, shifting].filter(Boolean).join(' · ');
}

function gramRangeLabel(low, high) {
  if (!Number.isFinite(low)) return '';
  const format = (value) => new Intl.NumberFormat('en-US').format(value);
  return low === high || !Number.isFinite(high) ? `${format(low)} g` : `${format(low)}–${format(high)} g`;
}

function frameWeightValueLabel(frame) {
  if (Number.isFinite(frame?.claimed_frame_weight_g)) return gramRangeLabel(frame.claimed_frame_weight_g, frame.claimed_frame_weight_g);
  const values = Object.values(frame?.claimed_frame_weight_g_by_size ?? {}).filter(Number.isFinite);
  return values.length ? gramRangeLabel(Math.min(...values), Math.max(...values)) : '';
}

function componentWeightValueLabel(frame, key) {
  const value = frame?.[`claimed_${key}_weight_g`];
  if (Number.isFinite(value)) return gramRangeLabel(value, value);
  const range = frame?.[`claimed_${key}_weight_g_range`];
  return gramRangeLabel(range?.low, range?.high);
}

function weightLabel(product) {
  if (product.variant.kind === 'complete-bike') {
    if (product.variant.claimed_complete_weight_g) return `${(product.variant.claimed_complete_weight_g / 1000).toFixed(1)} kg`;
    if (product.variant.claimed_frame_weight_g) return `${new Intl.NumberFormat('en-US').format(product.variant.claimed_frame_weight_g)} g frame`;
    const platformFrameWeight = frameWeightValueLabel(product.platform.frame);
    return platformFrameWeight ? `${platformFrameWeight} frame` : '—';
  }
  const frameWeight = Number.isFinite(product.variant.claimed_frame_weight_g)
    ? gramRangeLabel(product.variant.claimed_frame_weight_g, product.variant.claimed_frame_weight_g)
    : frameWeightValueLabel(product.platform.frame);
  return frameWeight ? `${frameWeight} frame` : '—';
}

function frameMaterialLabel(product) {
  return product.variant.frame_material_grade
    ?? product.variant.frame_material
    ?? product.platform.frame?.material_grade
    ?? product.platform.frame?.claimed_fiber
    ?? product.platform.frame?.material
    ?? 'Not recorded';
}

function publishedWeightFilter(product) {
  if (product.variant.kind === 'complete-bike') {
    return Number.isFinite(product.variant.claimed_complete_weight_g)
      ? { kind: 'complete', grams: product.variant.claimed_complete_weight_g }
      : { kind: 'complete', grams: null };
  }
  const values = [
    product.variant.claimed_frame_weight_g,
    product.platform.frame?.claimed_frame_weight_g,
    ...Object.values(product.platform.frame?.claimed_frame_weight_g_by_size ?? {})
  ].filter(Number.isFinite);
  return { kind: 'frame', grams: values.length ? Math.max(...values) : null };
}

function builderFrameWeightBasis(product, grams) {
  if (!Number.isFinite(grams)) return 'Frameset package weight unknown';
  const frame = product.platform.frame ?? {};
  const bySize = Object.entries(frame.claimed_frame_weight_g_by_size ?? {}).filter(([, value]) => Number.isFinite(value));
  const selected = bySize.filter(([, value]) => value === grams).map(([size]) => size);
  const notes = [];
  if (selected.length) {
    notes.push(`Conservative maximum across recorded sizes/finishes: ${selected.join(', ')} — ${grams} g.`);
    notes.push(frame.claimed_frame_weight_by_size_basis ?? frame.claimed_frame_weight_g_by_size.basis ?? 'Size/finish measurement basis not recorded.');
    if (frame.claimed_frame_weight_g !== grams && frame.claimed_frame_weight_basis) notes.push(`Separate ${frame.claimed_frame_weight_g} g frame claim: ${frame.claimed_frame_weight_basis}`);
    else if (frame.claimed_frame_weight_basis) notes.push(frame.claimed_frame_weight_basis);
  } else {
    notes.push(product.variant.claimed_frame_weight_basis ?? frame.claimed_frame_weight_basis ?? 'Size/finish measurement basis not recorded.');
  }
  notes.push('Frame only; fork and package hardware may be additional unknown weight.');
  return notes.filter(Boolean).join(' ');
}

function bottomBracket(product) {
  return product.variant.bottom_bracket ?? product.platform.frame?.bottom_bracket ?? 'unknown';
}

function frameStandard(product) {
  const frame = product.platform.frame;
  const parts = [];
  const bracket = bottomBracket(product);
  if (bracket && bracket !== 'unknown') parts.push(bracket);
  if (frame.derailleur_hanger === 'UDH') parts.push('UDH');
  return parts.join(' · ') || '—';
}

function componentDescription(component) {
  if (!component) return '';
  if (typeof component === 'string') return component;
  if (component.description) return component.description;
  const values = [
    component.rim_material ? `${sentenceLabel(component.rim_material)} rims` : '',
    Number.isFinite(component.depth_mm) ? `${component.depth_mm} mm depth` : '',
    component.dimensions ?? '',
    component.material ? `${sentenceLabel(component.material)}${component.integrated ? ' integrated' : ''}` : '',
    component.flare ? 'flared' : ''
  ].filter(Boolean);
  return values.join(' · ');
}

function drivetrainBuildDescription(drivetrain) {
  if (!drivetrain) return '';
  const parts = [
    drivetrain.shifters ? `Shifters: ${drivetrain.shifters}` : drivetrain.shifter ? `Shifter: ${drivetrain.shifter}` : '',
    drivetrain.front_derailleur ? `FD: ${drivetrain.front_derailleur}` : '',
    drivetrain.rear_derailleur ? `RD: ${drivetrain.rear_derailleur}` : '',
    drivetrain.crankset ? `Crank: ${drivetrain.crankset}` : '',
    drivetrain.cassette ? `Cassette: ${drivetrain.cassette}` : '',
    drivetrain.chain ? `Chain: ${drivetrain.chain}` : ''
  ].filter(Boolean);
  return parts.join(' · ');
}

function brakeDescription(brakes) {
  if (!brakes) return '';
  return [
    sentenceLabel([brakes.actuation, brakes.type].filter(Boolean).join(' ')),
    brakes.calipers ? `Calipers: ${brakes.calipers}` : '',
    brakes.rotors ? `Rotors: ${brakes.rotors}` : ''
  ].filter(Boolean).join(' · ');
}

function weightBasisDescription(product) {
  if (product.variant.kind === 'complete-bike') return product.variant.claimed_complete_weight_basis ?? '';
  return product.variant.claimed_frame_weight_basis
    ?? product.platform.frame?.claimed_frame_weight_basis
    ?? product.platform.frame?.claimed_frame_weight_g_by_size?.basis
    ?? '';
}

function geometrySummary(platform) {
  const sizes = platform.frame?.geometry?.sizes;
  if (!Array.isArray(sizes) || sizes.length === 0) return '';
  const first = sizes[0];
  const last = sizes.at(-1);
  const reach = sizes.map((size) => size.reach_mm).filter(Number.isFinite);
  const stack = sizes.map((size) => size.stack_mm).filter(Number.isFinite);
  const parts = [`${sizes.length} sizes (${first.size}–${last.size})`];
  if (stack.length === sizes.length) parts.push(`stack ${Math.min(...stack)}–${Math.max(...stack)} mm`);
  if (reach.length === sizes.length) parts.push(`reach ${Math.min(...reach)}–${Math.max(...reach)} mm`);
  return parts.join(' · ');
}

const measuredPartLabels = { frame: 'frame', fork: 'fork', 'frame-and-fork': 'frame and fork' };
function measuredWeightDescription(product) {
  const videos = new Map((product.videos ?? []).map((video) => [video.id, video]));
  return (product.platform.frame.measured_weights ?? [])
    .filter((item) => videos.has(item.video_id))
    .map((item) => `${item.grams.toLocaleString('en-US')} g ${measuredPartLabels[item.part]}, size ${item.size}, ${item.basis} (${videos.get(item.video_id).channel_name} video, ${clockLabel(item.at_seconds)})`)
    .join('; ');
}

function publishedSpecificationRows(product) {
  const frameWeight = Number.isFinite(product.variant.claimed_frame_weight_g)
    ? gramRangeLabel(product.variant.claimed_frame_weight_g, product.variant.claimed_frame_weight_g)
    : frameWeightValueLabel(product.platform.frame);
  const forkWeight = componentWeightValueLabel(product.platform.frame, 'fork');
  const seatpostWeight = componentWeightValueLabel(product.platform.frame, 'seatpost');
  const rows = [
    ['Product type', product.variant.kind === 'frameset' ? 'Frameset' : 'Complete bike'],
    ['Handlebar', `${product.platform.handlebar}-bar`],
    ['Bottom bracket', bottomBracket(product) === 'unknown' ? '' : bottomBracket(product)],
    ['Drivetrain compatibility', product.platform.frame.drivetrain_compatibility?.note],
    ['Geometry qualification', product.platform.frame.geometry?.correction_note],
    ['Frame weight', frameWeight],
    ['Fork weight', forkWeight],
    ['Seatpost weight', seatpostWeight],
    ['Weight basis', weightBasisDescription(product)],
    ['Reviewer-measured weights', measuredWeightDescription(product)],
    ['Drivetrain build', product.variant.kind === 'complete-bike' ? drivetrainBuildDescription(product.variant.drivetrain) : ''],
    ['Brakes', product.variant.kind === 'complete-bike' ? brakeDescription(product.variant.brakes) : ''],
    ['Included package', product.variant.kind === 'frameset' ? product.variant.included?.join(', ') : ''],
    ['Wheels', componentDescription(product.variant.wheels)],
    ['Tires', product.variant.tires],
    ['Cockpit', product.variant.cockpit?.material && product.variant.cockpit_status ? product.variant.cockpit_status : componentDescription(product.variant.cockpit)],
    ['Fit range', geometrySummary(product.platform)],
    ['Purchase route', product.variant.purchase_route]
  ];
  return rows.filter(([, value]) => value);
}

function frameTooltipLines(product) {
  const { frame } = product.platform;
  const lines = [
    frame.derailleur_hanger && frame.derailleur_hanger !== 'UDH' ? `Derailleur hanger: ${frame.derailleur_hanger}.` : '',
    frame.claimed_fiber ? `Carbon claim: ${frame.claimed_fiber}.` : '',
    frame.cable_routing ? `Cable routing: ${frame.cable_routing.replaceAll('-', ' ')}.` : '',
    product.platform.internal_storage ? 'Internal frame storage.' : '',
    product.platform.mounts?.length ? `Mounts: ${product.platform.mounts.join(', ')}.` : ''
  ];
  return lines;
}

function recommendationFor(ctx, product) {
  return ctx.data.recommendations.find((item) => item.variant_id === product.variant.id) ?? null;
}

function recommendationNotes(recommendation) {
  if (!recommendation) return '';
  const lines = [recommendation.price_label, recommendation.reason, recommendation.caveat].filter(Boolean);
  return lines.length ? `<div class="value-assessment"><h3>Value assessment</h3>${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}</div>` : '';
}

function bestForLabel(product) {
  const values = product.variant.editorial.best_for ?? [];
  if (values.length === 1 && values[0].toLowerCase() === categoryLabel(product.platform.category).toLowerCase()) return '';
  return values.join(' · ');
}

function productImage(ctx, product, { hero = false, href = '' } = {}) {
  if (!imageUrl(ctx, product.image)) return '';
  const accuracy = product.image?.display_accuracy ?? product.image?.subject_accuracy ?? 'illustrative';
  const needsNote = !['exact-variant', 'exact-platform'].includes(accuracy);
  const image = imageElement(ctx, product, { hero });
  const visual = href
    ? `<a class="product-image-link" href="${escapeAttr(href)}" data-model-link>${image}</a>`
    : image;
  return `<span class="product-image ${hero ? 'hero-image' : ''}">${visual}${needsNote ? infoTip('About this image', [accuracyLabel(accuracy), product.image?.display_note ?? 'The image identifies the product family but may not show the exact listed components.'], {}, 'image-info') : ''}</span>`;
}

// A catalog cell keeps a value with its basis; unknown values remain a quiet
// dash. Plain values render as text so the 260-row page stays within budget.
function compactFrameLabel(product) {
  return frameStandard(product).replace(/^Asymmetric (T47A?), [\d.]+ mm shell/, (_, shell) => shell === 'T47A' ? shell : `${shell} (asymmetric)`);
}

function catalogCell(name, label, { main, sub = '' }, { clamp = false, muted = false, extra = '', disclosure = null } = {}) {
  const unknown = !main || main === '—';
  const classes = ['catalog-cell', `${name}-cell`, unknown ? 'is-unknown' : '', muted ? 'is-muted' : '', clamp && !unknown ? 'is-clamped' : ''].filter(Boolean).join(' ');
  const value = disclosure ? infoTip(`${main || '—'} — ${disclosure.label}`, disclosure.lines, disclosure.attributes, '', main || '—') : unknown ? '—' : escapeHtml(main);
  const content = sub ? `<span class="metric-main">${value}${extra}</span><span class="metric-sub">${escapeHtml(sub)}</span>` : `${value}${extra}`;
  return `<div class="${classes}" role="cell">${content}</div>`;
}

// The server renders the China/CNY default with the browser's price vocabulary.
function catalogPriceProjection(ctx, summary) {
  const allowance = buildAssumption(ctx).amount_cny;
  const projection = regionalPrice(summary, { country: 'CN', currency: 'CNY' }, { rates: null, offers: [], asOf: '' }, allowance);
  const unavailable = summary.priceUnavailable || !Number.isFinite(projection.display.low);
  const shown = priceDisplay(projection, {
    allowance,
    referenceLabel: summary.referenceLabel,
    referenceDate: summary.priceDate,
    fallback: unavailable ? { headline: summary.price, basis: summary.priceState } : null
  });
  return { projection, shown, unavailable };
}

function catalogPriceCell(ctx, summary) {
  const { projection, shown } = catalogPriceProjection(ctx, summary);
  const tone = shown.tone ? ` is-${shown.tone}` : '';
  return {
    // Price sorting follows the amount the buyer sees, including reference estimates.
    sort: Number.isFinite(projection.display.low) && !summary.priceUnavailable ? projection.display.low : '',
    filter: Number.isFinite(projection.high) ? projection.high : '',
    // Unknown prices stay a quiet dash, like every other unrecorded cell.
    html: `<div class="catalog-cell price-cell" role="cell">${summary.priceDetails || summary.priceDate ? `<button type="button" class="metric-main price-button" data-calculated-price data-price-details="${escapeAttr(summary.priceDate ?? '')}" data-evidence-href="${escapeAttr(`${summary.url}#price-records`)}" data-evidence-label="Full price record and conditions" aria-expanded="false">${escapeHtml(shown.headline)}</button>` : `<span class="metric-main" data-calculated-price>${escapeHtml(shown.headline)}</span>`}${!shown.basis || (shown.tone === 'unknown' && !summary.priceState) ? '' : `<span class="metric-sub price-state${tone}">${escapeHtml(shown.basis)}</span>`}</div>`
  };
}

function catalogPriceOrder(ctx, summary) {
  const { projection, unavailable } = catalogPriceProjection(ctx, summary);
  return unavailable ? Number.POSITIVE_INFINITY : projection.display.low;
}

// Every category membership of a published product; the first stays its primary category.
function productCategories(product) {
  return product.categories ?? categoryMemberships(product.platform);
}

// Verified alternate names: shown beside the catalog name and searchable, never a new entry.
function aliasNames(...records) {
  return [...new Set(records.flatMap((record) => record?.aliases ?? []))];
}

function aliasLine(names, tag, className, note = '') {
  if (!names.length) return '';
  const line = `<${tag} class="${className}"><span>Also known as</span> ${names.map((name) => `<b>${escapeHtml(name)}</b>`).join(' · ')}</${tag}>`;
  return note ? `${line}<${tag} class="model-subline alias-note">${escapeHtml(note)}</${tag}>` : line;
}

// Search text travels in the cacheable catalog payload, not in every row's markup:
// catalog search already needs that payload, and the homepage HTML stays within budget.
function publishedSearchText(ctx, product) {
  const { variant, platform, brand } = product;
  const metric = categoryMetric(platform);
  const tireClearance = publishedTireClearance(product);
  const aliases = aliasNames(platform, variant);
  return [
    brand.name,
    brand.name_zh,
    ...(brand.aliases ?? []),
    variant.name,
    ...ctx.data.variants.filter((build) => build.catalog_reference_id === variant.id).map((build) => build.name),
    platform.name,
    platform.name_zh,
    ...aliases,
    ...productCategories(product).map(categoryLabel),
    platform.handlebar,
    drivetrainLabel(ctx, product),
    bottomBracket(product),
    platform.frame.derailleur_hanger,
    metric.value,
    tireClearance.value,
    ...(variant.editorial.best_for ?? [])
  ].filter(Boolean).map((value) => String(value).toLowerCase()).filter((value, index, all) => all.indexOf(value) === index).join(' ');
}

function productRow(ctx, product, summary = comparisonSummary(ctx, product)) {
  const { variant, platform, brand, allInPrice } = product;
  const metric = categoryMetric(platform);
  const tireClearance = publishedTireClearance(product);
  const aliases = aliasNames(platform, variant);
  const brandLabel = brandDisplayLabel(brand);
  const framesetData = variant.kind === 'frameset'
    ? ` data-frame-price-low="${allInPrice.frameLow}" data-frame-price-high="${allInPrice.frameHigh}"`
    : '';
  const price = catalogPriceCell(ctx, summary);
  const tireClearanceData = tireClearance.sortValue ? ` data-tire-clearance-sort="${tireClearance.sortValue}"` : '';
  const drivetrain = variant.kind === 'frameset'
    ? catalogCell('drivetrain', 'Drivetrain', { main: 'frame only' }, { muted: true })
    : catalogCell('drivetrain', 'Drivetrain', { main: drivetrainLabel(ctx, product), sub: drivetrainSubline(ctx, product) });
  return `<div class="catalog-row" role="row" data-product-row data-stage="published"${variant.catalog_reference_id ? ' data-grouped-trim hidden' : ''} data-id="${escapeAttr(variant.id)}" data-brand="${escapeAttr(brand.id)}" data-type="${escapeAttr(variant.kind)}" data-family="${escapeAttr(membershipFamilies(productCategories(product)).join('|'))}" data-category="${escapeAttr(productCategories(product).join('|'))}" data-handlebar="${escapeAttr(platform.handlebar)}" data-price-sort="${price.sort}" data-price-filter="${price.filter}" data-capability-sort="${metric.sortValue}" data-capability-kind="${escapeAttr(metric.kind)}"${tireClearanceData} data-name="${escapeAttr(`${brand.name} ${variant.name}`.toLowerCase())}"${framesetData}>
    <div class="compare-toggle" role="cell"><label><input type="checkbox" data-compare-id="${escapeAttr(variant.id)}"><span class="sr-only">Select ${escapeHtml(brand.name)} ${escapeHtml(variant.name)} for comparison</span></label></div>
    <div class="catalog-product" role="rowheader">
      ${productImage(ctx, product, { href: url(ctx.base, `/models/${variant.id}/`) })}
      <span class="product-copy">
        <span class="product-meta"><button class="catalog-brand-filter" type="button" data-brand-filter="${escapeAttr(brand.id)}" aria-pressed="false" aria-label="${escapeAttr(brandLabel)} — filter catalog to this brand">${escapeHtml(brandLabel)}</button>${variant.kind === 'frameset' && !/frameset/i.test(variant.name) ? '<span class="type-pill">Frameset</span>' : ''}</span>
        <strong class="product-name"><a href="${url(ctx.base, `/models/${variant.id}/`)}" data-model-link>${escapeHtml(variant.name)}</a></strong>
        <span class="product-fit">${escapeHtml(productCategories(product).map(categoryLabel).join(' · '))}</span>${aliasLine(aliases, 'span', 'product-fit product-aliases')}
      </span>
    </div>
    ${price.html}
    ${catalogCell('capability', metric.label, { main: metric.value }, { extra: metric.details.length ? infoTip(`${metric.label} details`, metric.details) : '' })}
    ${catalogCell('tire-clearance', 'Tire clearance', clearanceParts(catalogClearance(summary).label), { disclosure: tireClearance.fieldReport || platform.tire_clearance?.eligibility !== 'pass' || platform.tire_clearance?.drivetrain_limits_mm ? { label: 'Tire clearance details', lines: clearancePopoverLines(product), attributes: { 'data-evidence-href': url(ctx.base, `/models/${variant.id}/#tire-clearance-evidence`) } } : null })}
    ${drivetrain}
    ${catalogCell('weight', 'Weight', weightParts(weightLabel(product), variant.kind, summary.weightBasis), { disclosure: summary.weightBasis ? { label: 'Weight basis', lines: [summary.weightBasis], attributes: { 'data-evidence-href': url(ctx.base, `/models/${variant.id}/#specification-snapshot-title`) } } : null })}
    ${catalogCell('frame', 'Frame', { main: compactFrameLabel(product) }, { disclosure: { label: 'Frame details', lines: [frameStandard(product), frameMaterialLabel(product)], attributes: { 'data-evidence-href': url(ctx.base, `/models/${variant.id}/#frame-evidence`) } } })}
  </div>`;
}

function candidateMetric(entry) {
  const category = entry.category;
  const kind = categoryFamily(category) === 'mtb'
      ? 'suspension'
      : category === 'e-road'
        ? 'motor'
        : category === 'folding'
          ? 'folding'
          : category === 'triathlon'
            ? 'triathlon'
            : 'discipline';
  const label = kind === 'tire'
    ? 'Tire'
    : kind === 'suspension'
      ? 'Suspension'
      : kind === 'motor'
        ? 'Motor'
        : kind === 'folding'
          ? 'Fold'
          : kind === 'triathlon'
            ? 'Format'
            : 'Use';
  return {
    label,
    value: category ? categoryLabel(category) : '—',
    sortValue: 0,
    kind,
    details: ''
  };
}

function candidateFrameEstimateAllowed(entry) {
  return entry.kind === 'frameset' && ['road', 'gravel', 'triathlon'].includes(categoryFamily(entry.category));
}

function candidatePriceBounds(entry) {
  if (entry.candidate.comparison_eligibility?.price === false) return {};
  if (!entry.price) return {};
  const low = entry.price.amount_cny ?? entry.price.low_cny;
  const high = entry.price.amount_cny ?? entry.price.high_cny ?? low;
  return { low, high };
}

function candidateFramePriceTerm(entry) {
  return /package|cockpit|accessor/i.test(entry.price?.price_basis ?? '') ? 'Frame package' : 'Frame';
}

function isReferenceConversionPrice(price) {
  return /conversion/.test(price?.price_type ?? '') || Boolean(price?.original_currency && price.original_currency !== 'CNY');
}

function candidatePriceLabel(ctx, entry) {
  if (entry.candidate.comparison_eligibility?.price === false) return 'Exact build price unknown';
  if (!entry.price) return entry.candidate.status === 'superseded' ? 'Not sold new' : '—';
  if (entry.kind === 'frameset' && !candidateFrameEstimateAllowed(entry)) return 'Complete build price unknown';
  if (entry.kind !== 'frameset') {
    const price = formatPrice(entry.price);
    return isReferenceConversionPrice(entry.price) ? `Est. ${price}` : price;
  }
  const { low, high } = candidatePriceBounds(entry);
  if (!Number.isFinite(low)) return '—';
  const allowance = buildAssumption(ctx).amount_cny;
  return formatRange(low + allowance, high + allowance, { estimated: true });
}

function candidatePriceState(entry) {
  if (entry.candidate.comparison_eligibility?.price === false) return 'Unmatched price retained as reference';
  if (!entry.price) {
    return entry.candidate.status === 'superseded'
      ? `Superseded by ${successorLabel(entry.candidate)}`
      : '';
  }
  const framePrice = entry.kind === 'frameset' ? `${candidateFramePriceTerm(entry)} ${formatPrice(entry.price)}` : '';
  const evidence = priceEvidence(entry.price);
  return [framePrice, candidatePriceBasisLabel(entry), evidence.conditional ? 'conditional' : '', evidence.starting ? 'package unknown' : '', evidence.historical ? 'historical' : '', evidence.partial ? 'total incomplete' : '', entry.price.observed_at].filter(Boolean).join(' · ');
}

// The recorded basis of a candidate price, in the shared catalog vocabulary.
function candidatePriceBasisLabel(entry) {
  const priceType = entry.price?.price_type ?? '';
  if (priceType === 'seller-listing-reference-conversion') return 'Foreign seller FX estimate';
  if (isReferenceConversionPrice(entry.price)) return (priceType === 'reference-conversion' || /official-/.test(priceType)) ? 'Official FX estimate' : 'Foreign reference estimate';
  if (priceType === 'official-conflict') return 'Official price conflict';
  return entry.priceKind === 'official' || priceType.startsWith('official-') ? 'Official price' : 'China price';
}

function candidatePriceRecordLabel(entry) {
  if (entry.candidate.comparison_eligibility?.price === false) return 'Reference only; exact build price unknown';
  const priceType = entry.price?.price_type ?? '';
  if (priceType === 'seller-listing-reference-conversion') return 'Foreign seller FX estimate';
  if (isReferenceConversionPrice(entry.price)) return (priceType === 'reference-conversion' || /official-/.test(priceType)) ? 'Official FX estimate' : 'Foreign reference estimate';
  if (priceType === 'official-conflict') return 'Official price conflict';
  if (entry.priceKind === 'official' || priceType.startsWith('official-')) return 'Official reference';
  return 'Observed market record';
}

function candidatePackageOverlapNote(entry) {
  if (entry.kind !== 'frameset') return '';
  const included = entry.price?.package_components?.included ?? [];
  return included.length ? `The recorded package explicitly includes ${included.join(', ')}; adjust the allowance to avoid double-counting included parts.` : '';
}

function candidatePackageFacts(entry, locale) {
  if (entry.kind !== 'frameset') return '';
  const components = entry.price?.package_components;
  if (!components) return translate('Package contents are unconfirmed; do not subtract component costs from the allowance without an exact package quote.', locale);
  const datedOwner = /owner-reported/.test(entry.price?.price_type ?? '')
    ? `${translate('Dated owner-reported package', locale)} · ${components.evidence_date}. ${translate('Current package quote unverified', locale)}. ` : '';
  return datedOwner + [['included', 'Included package'], ['excluded', 'Package exclusions'], ['optional', 'Optional package parts'], ['unknown', 'Package contents unconfirmed']]
    .filter(([key]) => components[key]?.length)
    .map(([key, label]) => `${translate(label, locale)}: ${components[key].map(value => translate(value, locale)).join(', ')}.`).join(' ');
}

// Source measurements remain in facts even when they cannot identify the
// selected build. Only eligible exact-build measurements feed decisions.
function candidateCompleteWeight(entry) {
  return entry.candidate.comparison_eligibility?.complete_weight === false
    ? null : entry.candidate.facts?.complete_weight_g ?? null;
}

function candidateFrameWeight(entry) {
  return entry.candidate.comparison_eligibility?.frame_weight === false
    ? null : entry.candidate.facts?.frame_weight_g ?? null;
}

function brandManufacturingLabel(brand) {
  const manufacturing = brand?.manufacturing;
  return manufacturing?.relationship ? `${relationshipLabel(manufacturing.relationship)} · ${confidenceLabel(manufacturing.confidence)} confidence` : '';
}

function candidateSearchText(entry) {
  const { candidate, brand } = entry;
  const facts = candidate.facts ?? {};
  return [
    candidate.name,
    ...aliasNames(candidate),
    brand?.name,
    brand?.name_zh,
    ...(brand?.aliases ?? []),
    facts.drivetrain,
    facts.frame,
    facts.bottom_bracket,
    ...entry.categories.map(categoryLabel)
  ].filter(Boolean).join(' ').toLowerCase();
}

function candidateRow(ctx, entry, summary = candidateComparisonSummary(ctx, entry)) {
  const { candidate, brand } = entry;
  const metric = candidateMetric(entry);
  const tireClearance = candidateTireClearance(entry);
  const facts = candidate.facts ?? {};
  const aliases = aliasNames(candidate);
  const detailUrl = url(ctx.base, `/models/${candidate.id}/`);
  const sourceName = `<a href="${detailUrl}" data-model-link>${escapeHtml(candidate.name)}</a>`;
  const { low: frameLow, high: frameHigh } = candidatePriceBounds(entry);
  const isPricedFrameset = candidateFrameEstimateAllowed(entry) && Number.isFinite(frameLow);
  const framePriceData = isPricedFrameset
    ? ` data-frame-price-low="${frameLow}" data-frame-price-high="${frameHigh}"`
    : '';
  const type = entry.kind === 'frameset' ? `<span class="type-pill">${candidateFrameEstimateAllowed(entry) ? 'Frame build' : 'Frameset'}</span>` : '';
  const brandLabel = brand ? brandDisplayLabel(brand) : '';
  const brandButton = brand
    ? `<button class="catalog-brand-filter" type="button" data-brand-filter="${escapeAttr(brand.id)}" aria-pressed="false" aria-label="${escapeAttr(brandLabel)} — filter catalog to this brand">${escapeHtml(brandLabel)}</button>`
    : '';
  const completeWeight = candidateCompleteWeight(entry);
  const weight = Number.isFinite(completeWeight)
    ? `${(completeWeight / 1000).toFixed(1)} kg`
    : entry.kind === 'frameset' && Number.isFinite(candidateFrameWeight(entry))
      ? `${new Intl.NumberFormat('en-US').format(candidateFrameWeight(entry))} g frame`
      : '—';
  const frame = facts.frame ?? candidate.manufacturing ?? '—';
  const tireClearanceData = tireClearance.sortValue ? ` data-tire-clearance-sort="${tireClearance.sortValue}"` : '';
  const price = catalogPriceCell(ctx, summary);
  const drivetrain = entry.kind === 'frameset'
    ? catalogCell('drivetrain', 'Drivetrain', { main: 'frame only' }, { muted: true })
    : catalogCell('drivetrain', 'Drivetrain', { main: facts.drivetrain ?? '—' }, { clamp: true });
  return `<div class="catalog-row is-candidate" role="row" data-product-row data-stage="candidate" data-default-visible="${entry.defaultVisible}" data-id="${escapeAttr(entry.id)}" data-brand="${escapeAttr(brand?.id ?? '')}" data-type="${escapeAttr(entry.kind)}" data-family="${escapeAttr(membershipFamilies(entry.categories).join('|'))}" data-category="${escapeAttr(entry.categories.join('|'))}" data-handlebar="" data-price-sort="${price.sort}" data-price-filter="${price.filter}"${framePriceData} data-capability-sort="${metric.sortValue}" data-capability-kind="${escapeAttr(metric.kind)}"${tireClearanceData} data-name="${escapeAttr(candidate.name.toLowerCase())}"${entry.defaultVisible ? '' : ' hidden'}>
    <div class="compare-toggle" role="cell"><label><input type="checkbox" data-compare-id="${escapeAttr(entry.id)}" aria-label="Select ${escapeAttr(candidate.name)} for comparison"></label></div>
    <div class="catalog-product" role="rowheader">
      ${candidateImage(ctx, entry)}
      <span class="product-copy">
        <span class="product-meta">${brandButton}${entry.kind === 'frameset' && !/frameset/i.test(candidate.name) ? type : ''}</span>
        <strong class="product-name">${sourceName}</strong>
        ${entry.category ? `<span class="product-fit">${escapeHtml(entry.categories.map(categoryLabel).join(' · '))}</span>` : ''}${aliasLine(aliases, 'span', 'product-fit product-aliases')}
      </span>
    </div>
    ${price.html}
    ${catalogCell('capability', metric.label, { main: metric.value })}
    ${catalogCell('tire-clearance', 'Tire clearance', clearanceParts(catalogClearance(summary).label), { extra: tireClearance.fieldReport ? infoTip('Tire clearance field check', tireClearance.details, { 'data-evidence-href': `${detailUrl}#candidate-specifications-title` }) : '' })}
    ${drivetrain}
    ${catalogCell('weight', 'Weight', weightParts(weight, entry.kind, summary.weightBasis))}
    ${catalogCell('frame', 'Frame', { main: frame }, { clamp: true })}
  </div>`;
}

function comparisonSummary(ctx, product) {
  const metric = categoryMetric(product.platform);
  const tireClearance = publishedTireClearance(product);
  const weightFilter = publishedWeightFilter(product);
  const image = imageUrl(ctx, product.image);
  return {
    id: product.variant.id,
    stage: 'published',
    brand: product.brand.name,
    name: product.variant.name,
    url: url(ctx.base, `/models/${product.variant.id}/`),
    ...(image ? {
      image,
      imageRemote: product.image?.hosting.mode === 'remote',
      ...comparisonImageFields(ctx, product.image)
    } : {}),
    type: product.variant.kind === 'frameset' ? 'Frame build' : 'Complete bike',
    kind: product.variant.kind,
    family: categoryFamily(product.platform.category),
    families: membershipFamilies(productCategories(product)),
    subcategory: productCategories(product).map(categoryLabel).join(' · '),
    ...(product.platform.frame.geometry?.sizes?.length ? { geometryId: product.platform.id } : {}),
    buildBaseKind: product.variant.kind,
    builderEligible: true,
    price: publishedPriceLabel(product),
    priceLowCny: product.allInPrice.low ?? null,
    priceHighCny: product.allInPrice.high ?? null,
    priceUnavailable: platformIsSuperseded(product),
    chinaPrice: chinaPriceBasis(product.prices),
    ...(product.allInPrice.estimated ? {
      estimated: true,
      frameLow: product.allInPrice.frameLow,
      frameHigh: product.allInPrice.frameHigh,
      greatBuyFrameThreshold: platformIsSuperseded(product) ? null : product.variant.editorial.price_thresholds_cny?.great_buy_below ?? null
    } : {}),
    priceState: publishedPriceState(product),
    referenceLabel: priceEvidence(product.latestPrice).historical ? 'Historical price' : product.variant.kind === 'frameset' ? 'Build reference' : 'Reference estimate',
    ...(product.latestPrice?.observed_at ? { priceDate: product.latestPrice.observed_at } : {}),
    priceDetails: priceTooltipLines(ctx, product).join(' '),
    categoryMetric: metric.value,
    categoryMetricLabel: metric.label,
    categoryMetricKind: metric.kind,
    categoryMetricDetails: metric.details.join(' '),
    ...(tireClearance.value !== '—' ? { tireClearance: tireClearance.value } : {}),
    tireClearanceMaxMm: tireClearance.sortValue || null,
    ...(!product.variant.drivetrain?.layout && product.platform.tire_clearance?.drivetrain_limits_mm ? { tireClearanceByDrivetrain: product.platform.tire_clearance.drivetrain_limits_mm } : {}),
    ...(product.platform.tire_clearance?.published_front_max_mm && product.platform.tire_clearance?.published_rear_max_mm ? { tireClearanceByWheel: { front: product.platform.tire_clearance.published_front_max_mm, rear: product.platform.tire_clearance.published_rear_max_mm } } : {}),
    tireLayoutUnsupported: unsupportedTireLayouts(product.platform.frame.drivetrain_compatibility),
    weightBasis: weightBasisDescription(product),
    ...(tireClearance.fieldReport ? { tireClearanceFieldReport: tireClearance.fieldReport } : {}),
    ...(Number.isFinite(weightFilter.grams) ? { weightGrams: weightFilter.grams, weightKind: weightFilter.kind } : {}),
    ...(product.variant.kind === 'complete-bike' ? { drivetrain: drivetrainLabel(ctx, product), drivetrainSubline: drivetrainSubline(ctx, product) } : {}),
    shifting: variantShiftingClass(product.variant),
    weight: weightLabel(product),
    frame: frameStandard(product),
    frameSearch: [product.platform.frame.material, frameMaterialLabel(product), frameStandard(product)].filter(Boolean).join(' '),
    category: `${productCategories(product).map(categoryLabel).join(' · ')} · ${product.platform.handlebar}-bar`,
    ...(storageLabel(product.platform.internal_storage) ? { internalFrameStorage: storageLabel(product.platform.internal_storage) } : {}),
    mounts: product.platform.mounts?.join(', ') || 'None recorded',
    manufacturing: brandManufacturingLabel(product.brand),
    availability: availabilityLabel(product.platform.china_availability, product.platform),
    bestFor: (ctx.locale === 'de' ? product.variant.editorial.best_for?.map((item) => translate(item, 'de')).join(', ') : bestForLabel(product).replaceAll(' · ', ', ')) || 'Not specified beyond category',
    verdict: product.variant.editorial.verdict,
    caveats: product.variant.editorial.caveats?.map((item) => ctx.locale === 'de' ? translate(item.trim().replace(/[.;]+$/, ''), 'de') : item).join('; ') || 'None recorded'
  };
}

function candidateComparisonSummary(ctx, entry) {
  const metric = candidateMetric(entry);
  const tireClearance = candidateTireClearance(entry);
  const { low: frameLow, high: frameHigh } = candidatePriceBounds(entry);
  const estimated = candidateFrameEstimateAllowed(entry) && Number.isFinite(frameLow);
  const assumption = buildAssumption(ctx);
  const image = imageUrl(ctx, entry.image);
  const facts = entry.candidate.facts ?? {};
  const completeWeight = candidateCompleteWeight(entry);
  const weight = Number.isFinite(completeWeight)
    ? `${(completeWeight / 1000).toFixed(1)} kg`
    : entry.kind === 'frameset' && Number.isFinite(candidateFrameWeight(entry))
      ? `${new Intl.NumberFormat('en-US').format(candidateFrameWeight(entry))} g frame`
      : '—';
  const weightGrams = entry.kind === 'complete-bike' ? completeWeight : entry.kind === 'frameset' ? candidateFrameWeight(entry) : null;
  const priceDetails = entry.candidate.status === 'superseded'
    ? candidatePublicText(entry.candidate.availability_note)
    : [
        estimated ? `Frameset price: ${formatPrice(entry.price)}. Estimated complete adds ${formatCny(assumption.amount_cny)} for the selected ${assumption.label}.` : '',
        entry.price?.price_basis ? `Recorded basis: ${entry.price.price_basis}.` : '',
        entry.price?.conditions ?? ''
      ].filter(Boolean).join(' ');
  const frame = facts.frame ?? entry.candidate.manufacturing;
  return {
    id: entry.id,
    stage: 'candidate',
    url: url(ctx.base, `/models/${entry.candidate.id}/`),
    name: entry.candidate.name,
    ...(image ? {
      image,
      imageRemote: entry.image?.hosting.mode === 'remote',
      ...comparisonImageFields(ctx, entry.image)
    } : {}),
    type: entry.kind === 'frameset' ? estimated ? 'Frame build' : 'Frameset' : entry.kind === 'complete-bike' ? 'Complete bike' : 'Bike',
    kind: entry.kind,
    family: categoryFamily(entry.category),
    families: membershipFamilies(entry.categories),
    subcategory: entry.categories.map(categoryLabel).join(' · '),
    ...(entry.kind && entry.builderEligible && (entry.kind !== 'frameset' || candidateFrameEstimateAllowed(entry)) ? { buildBaseKind: entry.kind, builderEligible: true } : {}),
    price: candidatePriceLabel(ctx, entry),
    priceLowCny: (entry.kind !== 'frameset' || estimated) && Number.isFinite(frameLow) ? frameLow + (estimated ? assumption.amount_cny : 0) : null,
    priceHighCny: (entry.kind !== 'frameset' || estimated) && Number.isFinite(frameHigh) ? frameHigh + (estimated ? assumption.amount_cny : 0) : null,
    priceUnavailable: (entry.kind === 'frameset' && !candidateFrameEstimateAllowed(entry)) || entry.candidate.status === 'superseded' || !entry.identifiableModel || entry.candidate.comparison_eligibility?.price === false,
    chinaPrice: entry.identifiableModel && entry.candidate.comparison_eligibility?.price !== false && entry.price ? chinaPriceBasis([{ ...entry.price, observed_at: entry.price.observed_at ?? entry.candidate.observed_at }]) : null,
    ...(estimated ? { estimated: true, frameLow, frameHigh } : {}),
    priceState: candidatePriceState(entry),
    ...(entry.price ? { referenceLabel: priceEvidence(entry.price).historical ? 'Historical price' : candidatePriceBasisLabel(entry), ...(entry.price.observed_at ? { priceDate: entry.price.observed_at } : {}) } : {}),
    ...(entry.candidate.geometry_evidence ? { geometryFitEligible: false, geometryWarning: entry.candidate.geometry_evidence.note } : {}),
    ...(priceDetails ? { priceDetails } : {}),
    categoryMetric: metric.value,
    categoryMetricLabel: metric.label,
    categoryMetricKind: metric.kind,
    ...(tireClearance.value !== '—' ? { tireClearance: tireClearance.value } : {}),
    tireClearanceMaxMm: tireClearance.sortValue || null,
    ...(facts.tire_clearance_drivetrain_limits_mm ? { tireClearanceByDrivetrain: facts.tire_clearance_drivetrain_limits_mm } : {}),
    tireLayoutUnsupported: unsupportedTireLayouts(entry.candidate.drivetrain_compatibility),
    weightBasis: facts[entry.kind === 'frameset' ? 'frame_weight_basis' : 'complete_weight_basis'] ?? '',
    ...(tireClearance.fieldReport ? { tireClearanceFieldReport: tireClearance.fieldReport } : {}),
    ...(Number.isFinite(weightGrams) ? { weightGrams, weightKind: entry.kind === 'complete-bike' ? 'complete' : 'frame' } : {}),
    ...(entry.kind === 'complete-bike' && facts.drivetrain ? { drivetrain: facts.drivetrain } : {}),
    shifting: candidateShiftingClass(entry),
    ...(weight !== '—' ? { weight } : {}),
    ...(frame ? { frame } : {}),
    frameSearch: [facts.frame, facts.frame_material, facts.bottom_bracket].filter(Boolean).join(' '),
    category: entry.categories.map(categoryLabel).join(' · ') || '—',
    // The comparison row is the brand relationship for every row; a profile's own frame note stays in Frame.
    ...(brandManufacturingLabel(entry.brand) ? { manufacturing: brandManufacturingLabel(entry.brand) } : {})
  };
}

// Whole words only, keeping the original capitalization: "reseller" and a mid-sentence
// "does not verify" stay as written; only an instruction that starts a clause is reworded.
function candidatePublicText(value) {
  const keepCase = (replacement) => (match) => /^[A-Z]/.test(match)
    ? `${replacement[0].toUpperCase()}${replacement.slice(1)}`
    : `${replacement[0].toLowerCase()}${replacement.slice(1)}`;
  return String(value ?? '')
    .replace(/\bseller\/authenticity and final checkout price\b/gi, keepCase('authenticity, final checkout price, and purchase terms'))
    .replace(/\bwritten by seller\b/gi, keepCase('stated by the purchase source'))
    .replace(/\bseller photo\b/gi, keepCase('listing photo'))
    .replace(/\bsellers\b/gi, keepCase('purchase sources'))
    .replace(/\bseller\b/gi, keepCase('purchase source'))
    .replace(/(^|[.;!?]\s*)verify\b/gi, (match, lead) => `${lead}${/[.!?]|^$/.test(lead.trim()) ? 'Confirm' : 'confirm'}`)
    .trim();
}

function candidateFactRows(entry) {
  const labels = {
    drivetrain: 'Drivetrain',
    brakes: 'Brakes',
    frame: 'Frame',
    frame_material: 'Frame material',
    frame_construction: 'Frame construction',
    stiffness_evidence: 'Stiffness evidence',
    tire_clearance_conflict: 'Tire clearance conflict',
    marketplace_material_reference: 'Marketplace material reference',
    marketplace_drivetrain_reference: 'Marketplace drivetrain reference',
    marketplace_reference_basis: 'Marketplace reference basis',
    bottom_bracket: 'Bottom bracket',
    wheels: 'Wheels',
    tires: 'Tires',
    cockpit: 'Cockpit',
    sizes: 'Sizes',
    storage: 'Storage',
    mounts: 'Mounts',
    derailleur_hanger: 'Derailleur hanger',
    frame_weight_basis: 'Frame weight basis',
    complete_weight_basis: 'Complete weight basis',
    complete_weight_alternative_basis: 'Alternative complete weight basis',
    complete_weight_status: 'Complete weight status',
    tire_clearance_basis: 'Tire clearance basis',
    seatpost: 'Seatpost',
    complete_weight_g: 'Complete weight',
    complete_weight_alternative_g: 'Alternative complete-weight reference',
    regional_build_scope: 'Regional build scope',
    frame_weight_g: 'Frame weight',
    tire_clearance_mm: 'Tire clearance'
  };
  return Object.entries(entry.candidate.facts ?? {}).filter(([key]) => key !== 'tire_clearance_drivetrain_limits_mm' && (entry.kind !== 'frameset' || key !== 'drivetrain')).map(([key, value]) => {
    const formatted = ['complete_weight_g', 'complete_weight_alternative_g'].includes(key)
      ? `${(value / 1000).toFixed(1)} kg`
      : key === 'frame_weight_g'
        ? `${new Intl.NumberFormat('en-US').format(value)} g`
        : key === 'tire_clearance_mm'
          ? candidateTireClearance(entry).value
          : key === 'bottom_bracket_standard' ? value.note : value;
    const label = key === 'complete_weight_g' && entry.candidate.comparison_eligibility?.complete_weight === false
      ? 'Reference complete weight; exact build unresolved'
      : key === 'frame_weight_g' && entry.candidate.comparison_eligibility?.frame_weight === false
        ? 'Reference frame weight; exact build unresolved' : labels[key] ?? sentenceLabel(key);
    return [label, String(formatted)];
  }).concat(entry.candidate.drivetrain_compatibility ? [['Drivetrain compatibility', entry.candidate.drivetrain_compatibility.note]] : []);
}

function candidateAlternativeBuilds(entry) {
  const builds = entry.candidate.alternative_builds ?? [];
  if (!builds.length) return '';
  return `<section class="detail-section documented-builds" aria-labelledby="documented-builds-title"><h2 id="documented-builds-title">Other documented builds</h2><p>These are separate configurations. Their weight, drivetrain, and price are not mixed into the catalog reference row.</p><div class="source-list">${builds.map((build) => {
    const details = [
      build.drivetrain ? `Drivetrain: ${build.drivetrain}` : '',
      Number.isFinite(build.complete_weight_g) ? `Weight: ${(build.complete_weight_g / 1000).toFixed(2).replace(/0$/, '')} kg${build.weight_basis ? ` — ${build.weight_basis}` : ''}` : '',
      build.price ? `Price: ${formatPrice(build.price)}${build.price.observed_at ? ` on ${build.price.observed_at}` : ''}${build.price.price_basis ? ` — ${build.price.price_basis}` : ''}` : '',
      build.wheels ? `Wheels: ${build.wheels}` : '',
      build.tires ? `Tires: ${build.tires}` : ''
    ].filter(Boolean);
    return `<div class="source-item"><strong>${escapeHtml(build.label)}</strong>${details.map((detail) => `<span>${escapeHtml(detail)}</span>`).join('')}${build.notes ? `<p>${escapeHtml(candidatePublicText(build.notes))}</p>` : ''}</div>`;
  }).join('')}</div></section>`;
}

function buyerFacingSourceUrl(ctx, source) {
  if (!source.url) return '';
  return ctx.data.videos.some((video) => video.provider === 'xhs' && video.url === source.url) ? '' : source.url;
}

function sourceAuthorityNote(source) {
  return source.authority_note ? `<p class="source-authority">${escapeHtml(source.authority_note)}</p>` : '';
}

function candidateSourceList(ctx, entry) {
  const sources = new Map((entry.sources ?? []).map((source) => [source.id, source]));
  if (entry.image?.media_type !== 'project-placeholder' && entry.imageSource) sources.set(entry.imageSource.id, entry.imageSource);
  const directUrl = entry.candidate.source_url;
  const directLink = directUrl && buyerFacingSourceUrl(ctx, { url: directUrl }) && ![...sources.values()].some((source) => source.url === directUrl)
    ? `<p class="source-direct-link">Direct candidate link: <a href="${escapeAttr(directUrl)}" rel="noreferrer">open recorded source</a></p>`
    : '';
  if (!sources.size && !directLink) return '<p class="source-intro">No public source link is recorded yet.</p>';
  return `<p class="source-intro">These sources support this model page; individual claims retain the confidence of their cited source.</p>${directLink}<ol class="source-list" data-source-list>${[...sources.values()].map((source) => {
    const confidence = ['identity', 'specification', 'price']
      .filter((key) => source.reliability?.[key])
      .map((key) => `${sentenceLabel(key)}: ${confidenceLabel(source.reliability[key])}`)
      .join(' · ');
    return sourceListItem(ctx, source, confidence ? `${confidence} · accessed ${source.accessed_at}` : `Accessed ${source.accessed_at}`, source.notes ? candidatePublicText(source.notes) : '');
  }).join('')}</ol>`;
}

// One compact reference per source: linked title, one metadata line (publisher and type,
// then each supported role with its confidence and the access date), then its annotation.
function sourceListItem(ctx, source, confidence, notes) {
  const sourceUrl = buyerFacingSourceUrl(ctx, source);
  const unavailable = source.url ? '' : source.type === 'project-asset'
    ? '<span class="source-local">Project-owned local asset</span>'
    : '<span class="source-unavailable">Archived evidence; no public link</span>';
  return `<li class="source-item" id="source-${escapeAttr(source.id)}"><p class="source-title">${sourceUrl ? `<a href="${escapeAttr(sourceUrl)}" rel="noreferrer"${productOutboundAttribute(source)}>${escapeHtml(source.title)}</a>` : `<strong>${escapeHtml(source.title)}</strong>`}</p><p class="source-meta"><span>${escapeHtml([source.publisher, sentenceLabel(source.type)].filter(Boolean).join(' · '))}</span><span>${escapeHtml(confidence)}</span>${unavailable}</p>${sourceAuthorityNote(source)}${notes ? `<p class="source-note" data-source-note>${source.classification_history ? '<strong>Historical source annotation:</strong> ' : ''}${escapeHtml(notes)}</p>` : ''}</li>`;
}

function sourceUsages(ctx, product) {
  const sources = new Map(ctx.data.sources.map((source) => [source.id, source]));
  const usages = new Map();
  const add = (ids, role, reliabilityKey) => {
    for (const id of ids ?? []) {
      const source = sources.get(id);
      if (!source) continue;
      const usage = usages.get(id) ?? { source, roles: [] };
      if (!usage.roles.some((item) => item.role === role)) usage.roles.push({ role, reliabilityKey });
      usages.set(id, usage);
    }
  };
  add([...(product.variant.source_ids ?? []), ...(product.platform.source_ids ?? [])], 'Product facts', 'specification');
  add(product.prices.flatMap((price) => price.source_ids ?? []), 'Price', 'price');
  if (imageUrl(ctx, product.image)) add([product.image.source_id], 'Image', 'identity');
  return [...usages.values()];
}

function hasProductOutboundTarget(source) {
  return Boolean(productLinkContext(source));
}

function productOutboundAttribute(source) {
  return hasProductOutboundTarget(source) ? ` data-analytics-action="product_outbound_click" data-analytics-source="${escapeAttr(source.id)}"` : '';
}

function sourceList(ctx, product) {
  const usages = sourceUsages(ctx, product);
  // Each role carries its own confidence, so the role list is not repeated separately.
  return `<p class="source-intro">Each source is labelled by what it supports. Confidence applies only to that role.</p><ol class="source-list" data-source-list>${usages.map(({ source, roles }) => sourceListItem(ctx, source, `${roles.map(({ role, reliabilityKey }) => `${role}: ${confidenceLabel(source.reliability?.[reliabilityKey])}`).join(' · ')} · accessed ${source.accessed_at}`, source.notes ?? '')).join('')}</ol>`;
}

// The first two players embed lazily; further videos load only when requested.
const EMBEDDED_MODEL_VIDEOS = 2;
function videoContext(videos) {
  const youtubeVideos = videos?.filter((video) => video.provider === 'youtube') ?? [];
  if (!youtubeVideos.length) return '';
  const featured = youtubeVideos.slice(0, EMBEDDED_MODEL_VIDEOS);
  const more = youtubeVideos.slice(EMBEDDED_MODEL_VIDEOS);
  return `<section class="video-context" id="model-videos" aria-labelledby="video-context-title">
    <h2 id="video-context-title">Videos</h2>
    <div class="video-list">${renderVideoEntries(featured)}</div>
    ${more.length ? `<h3 class="video-more-title">More videos</h3><div class="video-list video-list-more">${renderVideoEntries(more, { article: true })}</div>` : ''}
  </section>`;
}

const opinionStanceLabels = { positive: 'Positive', mixed: 'Mixed', negative: 'Negative' };
const opinionRoleLabels = { owner: 'Owner', reviewer: 'Reviewer', 'test-rider': 'Test ride', 'shop-mechanic': 'Shop mechanic' };
const opinionRelationshipLabels = { independent: 'Independent', 'product-supplied': 'Product supplied', 'affiliate-linked': 'Affiliate links', unknown: 'Relationship not stated', 'brand-published': 'Brand published · not counted', seller: 'Seller · not counted' };
const VISIBLE_OPINIONS = 6;

function opinionEntry(opinion) {
  const counted = !opinion.duplicate_of && !['brand-published', 'seller'].includes(opinion.relationship);
  return `<li class="opinion-entry" id="opinion-${escapeAttr(opinion.id)}" data-stance="${escapeAttr(opinion.stance)}">
    <div class="opinion-meta"><span class="opinion-stance" data-stance="${escapeAttr(opinion.stance)}"><span aria-hidden="true"></span>${escapeHtml(opinionStanceLabels[opinion.stance])}</span><span>${escapeHtml(opinionRoleLabels[opinion.author_role])}</span><span>${escapeHtml(opinionRelationshipLabels[opinion.relationship])}</span>${counted ? '' : opinion.duplicate_of ? '<span>Same author · counted once</span>' : ''}</div>
    <p class="opinion-summary" data-original-language lang="en">${escapeHtml(opinion.summary)}</p>
    <p class="opinion-config"><span>Configuration</span> <span data-original-language lang="en">${escapeHtml(opinion.configuration)}</span></p>
    ${opinion.caveat ? `<p class="opinion-caveat"><span>Caveat</span> <span data-original-language lang="en">${escapeHtml(opinion.caveat)}</span></p>` : ''}
    <p class="opinion-source"><a href="${escapeAttr(opinion.url)}" rel="noreferrer"><span data-original-language lang="${escapeAttr(opinion.language)}">${escapeHtml(opinion.title)}</span></a> <span>${escapeHtml(opinion.publisher)}${opinion.published_at ? ` · ${escapeHtml(opinion.published_at)}` : ''}</span>${opinion.video_id ? ' · <a href="#model-videos">Video on this page</a>' : ''}</p>
  </li>`;
}

function opinionSummary(ctx, collection) {
  const aggregate = opinionAggregate(collection.opinions);
  const methodology = url(ctx.base, '/methodology/#opinion-summaries');
  const share = (count) => aggregate.n ? (count / aggregate.n) * 100 : 0;
  if (!aggregate.eligible) {
    return `<p class="opinion-status"><strong>${aggregate.n}</strong> <span>${aggregate.n === 1 ? 'independent opinion' : 'independent opinions'} recorded. A sentiment summary appears at ${aggregate.threshold}; until then each opinion stands on its own.</span> <a href="${methodology}">How opinions are counted</a></p>`;
  }
  const [low, high] = aggregate.interval;
  return `<div class="opinion-score" role="group" aria-labelledby="opinion-score-label">
    <div class="opinion-score-value"><strong>${aggregate.score}</strong><span>/100</span></div>
    <div class="opinion-score-copy"><p id="opinion-score-label"><strong>Opinion sentiment</strong> from ${aggregate.n} independent owners and reviewers</p>
      <div class="opinion-distribution" aria-hidden="true">${['positive', 'mixed', 'negative'].map((stance) => `<span data-stance="${stance}" style="flex-grow:${share(aggregate.counts[stance]).toFixed(2)}"></span>`).join('')}</div>
      <p class="opinion-counts">${['positive', 'mixed', 'negative'].map((stance) => `<span data-stance="${stance}"><span aria-hidden="true"></span>${escapeHtml(opinionStanceLabels[stance])} ${aggregate.counts[stance]}</span>`).join('')}</p>
      <p class="opinion-method">95% interval ${low}–${high}. Share of positive opinions, with mixed counted as half. It summarizes sentiment for this exact model only; it is not a quality rating or comparable across models. <a href="${methodology}">Method</a></p>
    </div>
  </div>`;
}

function opinionSection(ctx, collection) {
  if (!collection?.opinions?.length) return '';
  const ordered = [...collection.opinions].sort((a, b) => Number(Boolean(a.duplicate_of)) - Number(Boolean(b.duplicate_of))
    || (b.published_at ?? '').localeCompare(a.published_at ?? '') || a.id.localeCompare(b.id));
  const visible = ordered.slice(0, VISIBLE_OPINIONS);
  const rest = ordered.slice(VISIBLE_OPINIONS);
  return `<section class="opinion-section" id="opinions" aria-labelledby="opinions-title">
    <h2 id="opinions-title">Owner and reviewer opinions</h2>
    <p class="opinion-intro">Brief paraphrases of substantive exact-model opinions on ride, fit, build, weight, compatibility and support. Open each source for the full context. Reviewed ${escapeHtml(collection.reviewed_at)}.</p>
    ${collection.coverage_note ? `<p class="opinion-coverage"><strong>Coverage</strong> <span data-original-language lang="en">${escapeHtml(collection.coverage_note)}</span></p>` : ''}
    ${opinionSummary(ctx, collection)}
    <ol class="opinion-list">${visible.map(opinionEntry).join('')}</ol>
    ${rest.length ? `<details class="opinion-more"><summary>Show ${rest.length} more ${rest.length === 1 ? 'opinion' : 'opinions'}</summary><ol class="opinion-list" start="${visible.length + 1}">${rest.map(opinionEntry).join('')}</ol></details>` : ''}
  </section>`;
}

const canonicalCategory = (category) => category === 'gravel-adventure' ? 'adventure-gravel' : category;
const categoryFamilies = [
  ['road', 'Road', 'Road bikes'],
  ['gravel', 'Gravel & all-road', 'Gravel and all-road'],
  ['triathlon', 'Triathlon / TT', 'Triathlon / time trial'],
  ['mtb', 'Mountain bikes', 'Mountain bikes'],
  ['e-road', 'E-road', 'E-road'],
  ['folding', 'Folding', 'Folding'],
  ['track', 'Track', 'Track bikes']
];
const minorCategoryFamilies = new Set(['mtb', 'e-road', 'folding', 'track']);

function liveCategoryFamilies(ctx, candidates) {
  const available = new Set([
    ...ctx.products.flatMap(productCategories),
    ...candidates.flatMap((entry) => entry.categories)
  ].map(canonicalCategory));
  const categoryOrder = supportedCategories.map(canonicalCategory).filter((category, index, all) => all.indexOf(category) === index);
  return categoryFamilies.map(([family, label, groupLabel]) => {
    const categories = categoryOrder.filter((category) => categoryFamily(category) === family && available.has(category));
    return categories.length ? { family, label, groupLabel, categories, value: categories.length > 1 ? `family:${family}` : `category:${categories[0]}` } : null;
  }).filter(Boolean);
}

// A hidden field keeps the canonical, URL-addressable category state.
function categoryValues(ctx, candidates) {
  return liveCategoryFamilies(ctx, candidates).flatMap(({ family, categories }) => [
    ...(categories.length > 1 ? [`family:${family}`] : []),
    ...categories.map((category) => `category:${category}`)
  ]);
}

// Category is the primary catalog navigation. Counts describe the focused
// default view and are updated in the browser for every other filter state.
function categoryTree(ctx, candidates) {
  // Each bike counts once per family and once per category it belongs to.
  const entries = [
    ...ctx.products.map((product) => ({ visible: true, categories: productCategories(product) })),
    ...candidates.map((entry) => ({ visible: entry.defaultVisible, categories: entry.categories }))
  ].filter((entry) => entry.visible).map((entry) => ({ ...entry, families: membershipFamilies(entry.categories) }));
  const count = (predicate) => entries.filter(predicate).length;
  const option = (value, label, total, extra = '') => `<button type="button" class="category-option${extra}" data-category-value="${escapeAttr(value)}" aria-pressed="${value === '' ? 'true' : 'false'}"${total ? '' : ' disabled'} data-count="${total}">${escapeHtml(label)}</button>`;
  // Under the Road parent, the plain road category is labelled so it does not read Road / Road.
  const subLabel = (category, family) => category === family && category === 'road' ? 'General road' : categoryLabel(category);
  const families = liveCategoryFamilies(ctx, candidates).map(({ family, label, categories, value }) => {
    const subs = categories.length > 1
      ? `<ul class="category-sub" data-category-sub="${escapeAttr(family)}" hidden>${categories.map((category) => `<li>${option(`category:${category}`, subLabel(category, family), count((entry) => entry.categories.map(canonicalCategory).includes(category)))}</li>`).join('')}</ul>`
      : '';
    return { family, html: `<li class="category-family${minorCategoryFamilies.has(family) ? ' is-minor' : ''}" data-category-family="${escapeAttr(family)}">${option(value, label, count((entry) => entry.families.includes(family)))}${subs}</li>` };
  });
  const major = families.filter((entry) => !minorCategoryFamilies.has(entry.family)).map((entry) => entry.html).join('');
  const minor = families.filter((entry) => minorCategoryFamilies.has(entry.family)).map((entry) => entry.html).join('');
  return `<ul class="category-tree"><li>${option('', 'All bikes', entries.length)}</li>${major}${minor ? `<li class="category-group-label" aria-hidden="true">More</li>${minor}` : ''}</ul>`;
}

function familyChips(ctx, candidates) {
  const chips = liveCategoryFamilies(ctx, candidates).filter(({ family }) => !minorCategoryFamilies.has(family));
  return `<div class="family-chips" role="group" aria-label="Category">${['', ...chips.map((chip) => chip.value)].map((value, index) => `<button type="button" class="pill" data-category-value="${escapeAttr(value)}" aria-pressed="${value === '' ? 'true' : 'false'}">${escapeHtml(index ? chips[index - 1].label : 'All bikes')}</button>`).join('')}<button type="button" class="pill" aria-controls="catalog-filters" aria-expanded="false" data-filter-sheet-toggle>More</button></div>`;
}

function catalogFilterShortcut(key, label) {
  return `<button class="catalog-filter-button" type="button" data-filter-heading="${escapeAttr(key)}" aria-label="Filter ${escapeAttr(label)}" title="Filter ${escapeAttr(label)}">+</button>`;
}

const curatedComparisonGroups = [
  {
    id: 'affordable-carbon-aero',
    title: 'Affordable carbon aero',
    summary: 'Dated complete price · named build · carbon aero platform',
    criteria: 'Dated complete-bike prices, named builds, and documented carbon aero platforms across three Chinese brands; research-stage status stays visible.',
    ids: ['candidate-cycletrack-phantom-rx24', 'twitter-cyclone-gen3-et', 'candidate-camp-ace-qed']
  },
  {
    id: 'electronic-gravel',
    title: 'Electronic gravel',
    summary: 'Electronic build · dated price · recorded weight · ≥ 40 mm tires',
    criteria: 'Distinct electronic complete or frameset-build routes with dated pricing, recorded weight, and at least 40 mm documented tire capacity.',
    ids: ['twitter-v3-wheeltop-eds', 'pardus-super-sport-gen2-egr', 'incolor-voyager-frameset']
  },
  {
    id: 'wide-tire-aero',
    title: 'Wide-tire aero',
    summary: 'Aero-shaped frame · 38–40 mm documented clearance, 1× only on two · dated price',
    criteria: 'Aero-shaped road and all-road frames with documented 38–40 mm maximum tire clearance and a dated frame or complete-build price. Two reach 38 mm only with a 1× drivetrain (32–34 mm with 2×); frame-build estimates use the selected build plan. Aero shaping is not a measured drag result.',
    ids: ['incolor-speedster-sr-frameset', 'candidate-lightcarbon-lcr018-d', 'candidate-tavelo-arden', 'pardus-super-sport-gen2-egr']
  }
];

// Criteria-led starting points open their ordered comparison of the listed bikes.
function startingPoints(ctx, summaries) {
  const byId = new Map(summaries.map((item) => [item.id, item]));
  const items = curatedComparisonGroups.map((group) => {
    if (!group.ids.every((id) => byId.has(id))) throw new Error(`Curated comparison group ${group.id} has an unresolved catalog id`);
    const params = new URLSearchParams({ compare: group.ids.join(','), start: group.id });
    return `<li><a class="starting-point" href="${url(ctx.base, '/')}?${escapeAttr(params.toString())}#compare" data-curated-group="${escapeAttr(group.id)}" data-criteria="${escapeAttr(group.criteria)}" aria-label="Compare the ${escapeAttr(group.title.toLowerCase())} choices"><strong>${escapeHtml(group.title)}</strong><small>${escapeHtml(group.summary)}</small></a></li>`;
  }).join('');
  return `<section class="rail-section rail-starting-points" aria-labelledby="starting-points-title"><h2 class="rail-label" id="starting-points-title">Starting points</h2><ul>${items}</ul><p class="rail-note">Each opens a comparison of its listed bikes with its criteria. Not a ranking.</p></section>`;
}

function priceSettings(ctx) {
  const assumption = buildAssumption(ctx);
  return `<div class="price-settings" data-price-settings>
    <button class="settings-chip" type="button" aria-expanded="false" aria-controls="price-settings-panel" data-settings-toggle><span class="settings-summary"><span class="settings-term">Ship to</span> <b data-settings-country>China</b><i aria-hidden="true"></i><b data-settings-currency>CNY</b><i aria-hidden="true"></i><span class="settings-term">Frame builds</span> <b data-settings-build>+${escapeHtml(formatCny(assumption.amount_cny))}</b></span></button>
    <div class="settings-panel" id="price-settings-panel" role="dialog" aria-labelledby="price-settings-title" hidden data-settings-panel>
      <div class="settings-head"><h2 id="price-settings-title">Prices &amp; builds</h2><button class="icon-button" type="button" aria-label="Close price settings" data-settings-close>×</button></div>
      <p class="settings-sub">Applies to the catalog and comparison. Your choices stay on this device.</p>
      <div class="price-preferences" hidden data-price-preferences>
        <div class="price-destination-control"><label class="settings-field"><span>Ship to <small data-destination-suggestion hidden>suggested</small></span><select data-ship-country aria-label="Shipping destination"><option value="">Choose destination</option>${Object.entries(DESTINATION_GROUPS).map(([group, countries]) => `<optgroup label="${group}">${countries.map((code) => [code, countryName(code, ctx.locale ?? 'en')]).sort((a, b) => a[1].localeCompare(b[1], ctx.locale ?? 'en')).map(([code, name]) => `<option value="${code}">${escapeHtml(name)}</option>`).join('')}</optgroup>`).join('')}</select></label>${infoTip('Delivered price and China comparison', ['Rows sort by the price they show. Budgets use complete delivered totals, or converted China prices when you choose them.', 'Where a seller documents a complete delivered total for your destination, the row shows it first. ≈ marks an estimate; a listing alone is not a delivery total.', 'China prices use domestic observations, never converted overseas listings.', 'Country, timezone and language only suggest a destination. Choose where you want delivery; language and currency stay independent.'])}</div>
        <label class="settings-field currency-control"><span>Display currency</span><select data-display-currency aria-label="Display currency">${PRICE_CURRENCIES.map((currency) => `<option value="${currency}">${currency}</option>`).join('')}</select></label>
        <label class="settings-field delivery-area-control" hidden data-delivery-area-control><span>US delivery area</span><select data-delivery-area aria-label="US delivery area"><option value="">Choose area</option><option value="contiguous">Contiguous US</option><option value="remote">Alaska / Hawaii / territories</option></select></label>
      </div>
      <div class="build-creator" role="group" aria-label="Frameset build plan"><label class="settings-field build-preset-control" for="frameset-build-preset"><span>Frame-build plan</span><select id="frameset-build-preset" data-frameset-build-preset>${buildPresetOptions(ctx)}</select></label><label class="build-custom-control" for="frameset-build-allowance" data-build-custom hidden><span>Total allowance</span><span class="build-custom-input"><span>+ ¥</span><input id="frameset-build-allowance" type="number" min="0" max="100000" step="500" inputmode="numeric" value="${assumption.amount_cny}" data-frameset-build-allowance data-default-value="${assumption.amount_cny}" aria-label="Custom frameset build allowance in yuan"></span></label>${infoTip('Frameset build assumption', buildPresetNotes(ctx))}<p class="settings-help">A planning allowance for drivetrain, wheels, tires, cockpit and assembly. Not a package quote.</p></div>
      <p class="regional-price-note" data-price-region-note hidden aria-live="polite"></p>
      <label class="switch" data-listing-filter-control hidden><input type="checkbox" role="switch" data-filter-listing><span data-listing-filter-label>Only bikes with a seller listing for this destination</span></label>
    </div>
  </div>`;
}

// Gallery cards reuse the localized column names as fact labels, also without JavaScript.
function galleryLabelStyle(ctx) {
  const labels = { tires: 'Tires', drivetrain: 'Drivetrain', weight: 'Weight', frame: 'Frame' };
  return Object.entries(labels).map(([key, label]) => `--gallery-label-${key}:${JSON.stringify(translate(label, ctx.locale ?? 'en'))}`).join(';');
}

export function renderHome(ctx) {
  const defaultProducts = ctx.products.filter(({ variant }) => !variant.catalog_reference_id);
  const defaultContext = { ...ctx, products: defaultProducts };
  const candidates = ctx.catalogCandidates ?? joinCatalogCandidates(ctx.data);
  const defaultCandidateCount = candidates.filter((entry) => entry.defaultVisible).length;
  const hiddenCandidateCount = candidates.length - defaultCandidateCount;
  const summaries = catalogSummaries(ctx);
  const summaryById = new Map(summaries.map((item) => [item.id, item]));
  // The static order matches the default sort: complete profiles first, then shown price.
  const rows = [
    ...defaultProducts.map((product) => {
      const summary = summaryById.get(product.variant.id);
      return { stage: 0, order: catalogPriceOrder(ctx, summary), name: `${product.brand.name} ${product.variant.name}`.toLowerCase(), html: productRow(ctx, product, summary) };
    }),
    ...candidates.map((entry) => {
      const summary = summaryById.get(entry.id);
      return { stage: 1, order: catalogPriceOrder(ctx, summary), name: entry.candidate.name.toLowerCase(), html: candidateRow(ctx, entry, summary) };
    })
  ].sort((a, b) => a.stage - b.stage || a.order - b.order || a.name.localeCompare(b.name));
  const resultTotal = defaultProducts.length + defaultCandidateCount;
  const body = `<section class="catalog-section" id="catalog"><div class="catalog-shell" data-catalog-root data-price-country="" data-hidden-leads="${hiddenCandidateCount}">
    <aside class="catalog-rail" id="catalog-filters" aria-labelledby="catalog-filters-title" data-filter-sheet>
      <div class="rail-sheet-head"><h2 id="catalog-filters-title">Filters</h2><button class="text-button" type="button" data-reset-all>Reset</button><button class="icon-button" type="button" aria-label="Close filters" data-filter-sheet-close>×</button></div>
      <nav class="rail-section" aria-labelledby="category-title"><h2 class="rail-label" id="category-title">Category</h2>${categoryTree(defaultContext, candidates)}<input type="hidden" name="category" value="" data-filter-category data-category-values="${escapeAttr(categoryValues(ctx, candidates).join(' '))}"></nav>
      ${startingPoints(ctx, summaries)}
      <section class="rail-section rail-refine" aria-labelledby="refine-title"><h2 class="rail-label" id="refine-title">Refine</h2>
        <div class="segmented" role="group" aria-label="Product type" data-type-control><button type="button" data-type-value="" aria-pressed="true">All</button><button type="button" data-type-value="complete-bike" aria-pressed="false">Complete</button><button type="button" data-type-value="frameset" aria-pressed="false">Frame build</button></div>
        <label class="field"><span data-price-budget-label>Max full-bike price</span><span class="number-with-unit prefix"><span data-price-currency>CNY</span><input name="max-price" type="number" min="0" max="1000000" step="any" inputmode="decimal" placeholder="Any" data-filter-price></span><small class="field-help" data-price-budget-help>China price. Frame builds include your plan.</small></label>
        <label class="filter-check" data-reference-budget-control hidden><input type="checkbox" data-filter-reference-budget><span>Use China prices for this budget</span></label>
        <label class="field"><span>Min tire clearance</span><span class="number-with-unit"><input id="catalog-tire-min" name="min-tire-clearance" type="number" min="0" max="100" step="1" inputmode="decimal" placeholder="Any" data-filter-tire aria-label="Minimum tire clearance"><span>mm</span></span></label>
        <label class="field"><span>Tire fit for</span><select data-filter-tire-layout aria-label="Tire clearance drivetrain"><option value="">Any drivetrain</option><option value="single">1× drivetrain</option><option value="double">2× drivetrain</option></select></label>
        <label class="filter-check"><input type="checkbox" data-filter-tire-unknown disabled><span>Also show unknown clearance</span></label>
        <div class="field"><span id="shifting-quick-label">Shifting</span><div class="pills" role="group" aria-labelledby="shifting-quick-label"><button type="button" class="pill" data-shifting-chip="electronic" aria-pressed="false">Electronic</button><button type="button" class="pill" data-shifting-chip="mechanical" aria-pressed="false">Mechanical</button></div><input type="hidden" name="shifting" value="" data-filter-shifting></div>
        <details class="rail-more" id="table-filters" data-filter-panel><summary data-filter-panel-toggle>More filters</summary>
          <div class="filter-panel-grid">
            <label class="field"><span>Max complete-bike weight</span><span class="number-with-unit"><input name="max-complete-weight" type="number" min="0" max="100" step="0.1" inputmode="decimal" placeholder="Any" data-filter-complete-weight><span>kg</span></span></label>
            <label class="field"><span>Max frame weight</span><span class="number-with-unit"><input name="max-frame-weight" type="number" min="0" max="10000" step="10" inputmode="numeric" placeholder="Any" data-filter-frame-weight><span>g</span></span></label>
            <label class="field"><span>Drivetrain contains</span><input name="drivetrain" type="search" autocomplete="off" placeholder="Shimano, electronic…" data-filter-drivetrain></label>
            <label class="field"><span>Frame contains</span><input name="frame-fact" type="search" autocomplete="off" placeholder="T47, UDH, carbon…" data-filter-frame></label>
            <label class="field"><span data-category-min-label>Category minimum</span><span class="number-with-unit"><input name="category-min" type="number" min="0" max="2000" step="1" inputmode="decimal" placeholder="Choose a comparable category" data-filter-category-min disabled><span data-category-min-unit></span></span></label>
            <p class="field-help">Only rows with recorded values match numeric limits.</p>
          </div>
        </details>
        <label class="switch"><input type="checkbox" role="switch" data-filter-published aria-describedby="published-filter-help"><span>Complete profiles only</span></label><p class="field-help" id="published-filter-help">Hides partial profiles: research leads with missing facts.</p>
      </section>
      <div class="rail-sheet-foot"><button class="primary-button" type="button" data-filter-sheet-close><span data-sheet-result-count>Show ${resultTotal} results</span></button></div>
    </aside>
    <div class="catalog-main">
      <header class="catalog-header"><h1>Compare Chinese bikes and frame builds</h1><p class="catalog-scope">Prices exclude shipping and import unless marked Delivered. <a href="${url(ctx.base, '/methodology/')}">How we source</a></p></header>
      ${familyChips(defaultContext, candidates)}
      <div class="result-bar">
        <div class="filter-chips" data-filter-chips role="group" aria-label="Active filters" hidden></div>
        <p class="result-summary" data-result-summary aria-live="polite"><strong data-result-count>${resultTotal}</strong> <span data-result-noun>${resultTotal === 1 ? 'model' : 'models'}</span><span data-result-context></span>${infoTip('Profile coverage', [`${defaultProducts.length} complete profiles; ${defaultCandidateCount} partial profiles. Missing facts remain unknown.`], { 'data-result-coverage': '' })}<span data-filter-notice></span><span class="sort-status" data-sort-status></span></p>
        <div class="result-actions"><div class="view-toggle" role="group" aria-label="Catalog view" data-view-control hidden><button type="button" data-view-value="gallery" aria-pressed="true"><span class="view-icon view-icon-gallery" aria-hidden="true"></span>Gallery</button><button type="button" data-view-value="table" aria-pressed="false"><span class="view-icon view-icon-table" aria-hidden="true"></span>Table</button></div><div class="gallery-size" role="group" aria-label="Photo size" data-gallery-size-control hidden><button type="button" class="gallery-size-step" data-gallery-size-step="-1" aria-label="Smaller photos, more per row"><span aria-hidden="true">−</span></button><input type="range" min="1" max="4" step="1" value="2" data-gallery-size aria-label="Photo size"><button type="button" class="gallery-size-step" data-gallery-size-step="1" aria-label="Larger photos, fewer per row"><span aria-hidden="true">+</span></button></div><label class="sort-control"><span>Sort</span><select name="sort" data-sort><option value="published-asc">Complete profiles first</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name-asc">Bike: A to Z</option><option value="name-desc">Bike: Z to A</option><option value="tire-desc">Tire clearance: high to low</option><option value="tire-asc">Tire clearance: low to high</option><option value="capability-desc" disabled>Category fact: high to low</option><option value="capability-asc" disabled>Category fact: low to high</option></select></label><button class="text-button reset-button" type="button" data-reset hidden>Clear all</button></div>
      </div>
      <section class="inline-compare" id="compare" data-inline-compare tabindex="-1" aria-labelledby="compare-title" hidden>
        <div class="compare-heading"><h2 id="compare-title">Compare</h2><span class="compare-count" data-compare-heading-count></span><label class="switch compare-differences"><input type="checkbox" role="switch" data-compare-differences><span>Differences only</span></label><div class="compare-heading-actions"><button class="text-button" type="button" data-copy-comparison>Copy link</button><button class="text-button" type="button" data-close-compare>Close</button></div></div>
        <div data-compare-content></div>
      </section>
      <div class="catalog-table" id="catalog-rows" data-product-list data-catalog-view="gallery" role="table" aria-label="Bike comparison" aria-describedby="compare-hint" style="${escapeAttr(galleryLabelStyle(ctx))}">
        <div class="catalog-head" role="row"><span role="columnheader" class="select-head"><span class="sr-only" id="compare-hint">Select two to ten bikes to compare</span></span><span role="columnheader" aria-sort="none"><span class="catalog-heading-tools"><button class="catalog-sort-button" type="button" data-sort-heading="name"><span>Bike</span></button>${catalogFilterShortcut('search', 'bike')}</span></span><span role="columnheader" aria-sort="none"><span class="catalog-heading-tools"><button class="catalog-sort-button" type="button" data-sort-heading="price"><span>Price</span></button>${catalogFilterShortcut('price', 'full-bike price')}</span></span><span role="columnheader" class="capability-head" aria-sort="none"><span class="catalog-heading-tools"><button class="catalog-sort-button" type="button" data-sort-heading="capability" disabled><span data-capability-heading-label>Category fact</span></button>${catalogFilterShortcut('category', 'category fact')}</span></span><span role="columnheader" aria-sort="none"><span class="catalog-heading-tools"><button class="catalog-sort-button" type="button" data-sort-heading="tire"><span>Tires</span></button>${catalogFilterShortcut('tire', 'tire clearance')}</span></span><span role="columnheader"><span class="catalog-heading-tools"><span>Drivetrain</span>${catalogFilterShortcut('drivetrain', 'drivetrain')}</span></span><span role="columnheader"><span class="catalog-heading-tools"><span>Weight</span>${catalogFilterShortcut('weight', 'weight')}</span></span><span role="columnheader"><span class="catalog-heading-tools"><span>Frame</span>${catalogFilterShortcut('frame', 'frame')}</span></span></div>
        ${rows.map((row) => row.html).join('')}
        <div class="empty-state" data-empty hidden>No bikes match these filters.</div>
      </div>
      ${hiddenCandidateCount ? `<p class="catalog-more"><button class="text-button catalog-scope-button" type="button" data-show-all-models aria-pressed="false" aria-controls="catalog-rows">Show ${hiddenCandidateCount} more models</button></p>` : ''}
      <script type="application/json" id="catalog-data" data-src="${url(ctx.base, `/data/home-catalog-${ctx.locale ?? 'en'}.json`)}?v=${ctx.catalogDataVersions?.[ctx.locale ?? 'en'] ?? 'regional-v1'}">[]</script>
      <script type="application/json" id="regional-price-data" data-src="${url(ctx.base, '/data/regional-prices.json')}?v=${ctx.regionalPriceDataVersion ?? 'regional-v1'}">[]</script>
    </div>
  </div></section>`;
  return page(ctx, {
    title: 'Chinese bikes, framesets and China-market prices',
    description: 'Compare Chinese road and gravel bikes, framesets, dated China-market prices, tire clearance and exact builds. Read the sources before buying.',
    current: 'catalog',
    path: '/',
    body,
    headerTools: priceSettings(ctx),
    image: url(ctx.base, '/assets/social-preview.png'),
    imageAlt: 'AI-generated wind-tunnel editorial scene with one iridescent aero bike on a test rig and six unbranded bikes behind glass; not exact-model photography',
    imageWidth: 1200,
    imageHeight: 630,
    imageType: 'image/png',
    video: { ...homeSocialVideo, url: url(ctx.base, homeSocialVideo.path) },
    structuredData: websiteStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      description
    })
  });
}

export function catalogSummaries(ctx, { groupedRows = false } = {}) {
  return [
    ...ctx.products.map((product) => {
      const summary = { ...comparisonSummary(ctx, product), search: publishedSearchText(ctx, product) };
      if (groupedRows && product.variant.catalog_reference_id) {
        summary.groupedRow = localizeHtml(clarifyMainlandInDisplayHtml(productRow(ctx, product, summary)), ctx);
      }
      return summary;
    }),
    ...(ctx.catalogCandidates ?? joinCatalogCandidates(ctx.data)).map((entry) => ({ ...candidateComparisonSummary(ctx, entry), search: candidateSearchText(entry) }))
  ];
}

function otherPlatformBuilds(ctx, platformId, currentId) {
  if (!platformId) return '';
  const published = (ctx.products ?? []).filter(({ platform }) => platform.id === platformId);
  const profiles = (ctx.catalogCandidates ?? []).filter(({ candidate }) => candidate.list_related_builds && candidate.model_id === platformId);
  if (!profiles.length && !published.some(({ variant }) => variant.catalog_reference_id)) return '';
  const builds = [
    ...published.map(({ variant, latestPrice }) => ({ id: variant.id, name: variant.name, price: latestPrice, grams: variant.claimed_complete_weight_g })),
    ...profiles.map(({ candidate, price }) => ({ id: candidate.id, name: candidate.name, price, grams: candidate.facts?.complete_weight_g }))
  ];
  const alternatives = builds.filter(({ id }) => id !== currentId);
  if (!alternatives.length) return '';
  const links = alternatives.map(({ id, name, price, grams }) => {
    const amount = price?.original_currency && Number.isFinite(price.original_amount)
      ? new Intl.NumberFormat(ctx.locale ?? 'en', { style: 'currency', currency: price.original_currency, currencyDisplay: 'code', maximumFractionDigits: 2 }).format(price.original_amount)
      : price ? exactPriceLabel(price) : '';
    return `<li><a href="${url(ctx.base, `/models/${id}/`)}">${escapeHtml(name)}</a>${amount ? ` · ${escapeHtml(amount)}` : ''}${grams ? ` · ${grams / 1000} kg` : ''}</li>`;
  });
  return `<section class="detail-section" aria-labelledby="other-platform-builds-title"><h2 id="other-platform-builds-title">Other documented builds</h2><ul>${links.join('')}</ul></section>`;
}

export function renderModel(ctx, product) {
  const { variant, platform, brand, latestPrice, prices, videos } = product;
  const assumption = buildAssumption(ctx);
  const metric = categoryMetric(platform);
  const superseded = platformIsSuperseded(product);
  // The decision panel uses the same price vocabulary as the catalog row.
  const summary = comparisonSummary(ctx, product);
  const { shown: priceShown } = catalogPriceProjection(ctx, summary);
  const priceSubline = superseded ? publishedPriceState(product) : priceShown.basis;
  const priceTone = superseded ? 'is-unknown' : priceShown.tone ? `is-${priceShown.tone}` : '';
  const goodBuyThreshold = superseded ? null : variant.editorial.price_thresholds_cny?.great_buy_below;
  const brandLabel = brandDisplayLabel(brand);
  const bestFor = variant.editorial.best_for?.map((item) => translate(item, ctx.locale)).join(ctx.locale === 'zh-Hans' ? '、' : ', ');
  const tireClearance = publishedTireClearance(product);
  const modelPriceAttributes = variant.kind === 'frameset'
    ? ` data-model-frame-price-low="${product.allInPrice.frameLow}" data-model-frame-price-high="${product.allInPrice.frameHigh}" data-model-default-allowance="${assumption.amount_cny}"${priceEvidence(product.latestPrice).starting ? ' data-model-price-starting' : ''}`
    : '';
  const modelName = `${brand.name} ${variant.name}`;
  const modelTrail = [{
    name: variant.kind === 'frameset' ? 'Framesets' : 'Complete bikes',
    path: variant.kind === 'frameset' ? '/framesets/' : '/complete-bikes/'
  }];
  const reviewedThrough = productEvidenceDate(ctx, product);
  const detailFacts = [
    ...(['tire', 'discipline'].includes(metric.kind) ? [] : [[metric.label, metric.value, infoTip(`${metric.label} details`, metric.details)]]),
    ['Tire clearance', Object.values(clearanceParts(catalogClearance(summary).label)).filter(Boolean).join(' · '), `${tireClearance.details.length ? infoTip('Tire clearance details', clearancePopoverLines(product), { 'data-evidence-href': '#tire-clearance-evidence' }) : ''}${clearanceFieldReportNote(product)}`],
    ...(variant.kind === 'complete-bike' ? [['Drivetrain', [drivetrainLabel(ctx, product), drivetrainSubline(ctx, product)].filter(Boolean).join(' · '), '']] : []),
    ['Weight', Object.values(weightParts(weightLabel(product), variant.kind, weightBasisDescription(product))).filter(Boolean).join(' · '), weightBasisDescription(product) ? infoTip('Weight basis', [weightBasisDescription(product)], { 'data-evidence-href': '#specification-snapshot-title' }) : ''],
    ['Frame standard', frameStandard(product), ''],
    ...(geometrySummary(platform) ? [['Fit range', geometrySummary(platform), '']] : []),
    ['Where to buy', variant.purchase_route ? '' : availabilityLabel(platform.china_availability, platform), `${shoppingLinksHtml(ctx.data, 'variant', variant.id)}${variant.purchase_route ? '<a href="#model-purchase-route">Purchase route and checks</a>' : ''}`]
  ];
  const verifyItems = (variant.editorial.caveats ?? []).map((item) => translate(String(item).trim().replace(/[.;]+$/, ''), ctx.locale)).filter(Boolean);
  const specificationRows = publishedSpecificationRows(product);
  // Purchase-route wording sits with the price history; fit and frame evidence follow it.
  const purchaseRoute = specificationRows.find(([label]) => label === 'Purchase route')?.[1] ?? '';
  const evidencePoints = modelEvidencePoints(product);
  const storyTitle = 'Overview';
  const reviewByline = variant.editorial.review
    ? `<p class="evidence-context" data-review-basis="source-research"><a href="${url(ctx.base, '/methodology/')}">Chinese Bikes</a><span>${reviewBasisNotice}</span></p>`
    : '';
  const heroImage = imageUrl(ctx, product.image);
  const imageFigure = heroImage ? productGalleryFigure(ctx, product) : '';
  const body = `<section class="model-page"><div class="page">${breadcrumbs(ctx, modelName, modelTrail, { catalogBack: true })}${evidenceContext(ctx, reviewedThrough, { sourceTarget: 'source-records' })}<header class="model-identity"><div class="model-brand"><a class="model-brand-filter" href="${url(ctx.base, '/')}?brand=${encodeURIComponent(brand.id)}#catalog" aria-label="${escapeAttr(brandLabel)} — show this brand in the catalog">${escapeHtml(brandLabel)}</a></div><h1>${escapeHtml(variant.name)}</h1><p class="model-subline">${escapeHtml([...productCategories(product).map(categoryLabel), !/frameset/i.test(variant.name) && variant.kind === 'frameset' ? 'frameset' : ''].filter(Boolean).join(' · '))}</p>${aliasLine(aliasNames(platform, variant), 'p', 'model-subline model-aliases', variant.alias_note ?? platform.alias_note ?? '')}</header><div class="model-grid${heroImage ? '' : ' has-no-image'}">
    ${imageFigure}
    <div class="model-summary"><div class="model-price"${modelPriceAttributes}><strong${variant.kind === 'frameset' ? ' data-model-calculated-price' : ''}>${escapeHtml(publishedPriceLabel(product))}</strong>${infoTip('Price details', pricePopoverLines(summary), { 'data-evidence-href': '#price-records', 'data-evidence-label': 'Full price record and conditions' })}<span class="price-state ${priceTone}">${escapeHtml(priceSubline)}</span><span class="model-price-links"><a href="#price-records">All price records</a>${goodBuyThreshold ? `<span>${variant.kind === 'frameset' ? 'Frameset' : 'Complete-bike'} good-buy reference: below ${escapeHtml(formatCny(goodBuyThreshold))}</span>` : ''}</span></div><div class="model-actions"><button class="primary-button model-compare-button" type="button" data-add-to-comparison data-product-id="${escapeAttr(variant.id)}" data-product-name="${escapeAttr(`${brand.name} ${variant.name}`)}">Add to comparison</button><a class="secondary-button" href="${url(ctx.base, '/build/')}?base=${encodeURIComponent(variant.id)}">${variant.kind === 'frameset' ? 'Build this frame' : 'Modify this bike'}</a><a class="text-button" href="${url(ctx.base, '/')}#catalog" data-model-compare-link>Choose another bike</a></div><dl class="model-facts">${detailFacts.map(([label, value, tip]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}${label === 'Drivetrain' ? electronicGroupsetReference(ctx, value) : ''}${tip}</dd></div>`).join('')}</dl></div>
  </div>
  <nav class="model-sections" aria-label="On this page"><a href="#model-story-title">Brief</a>${verifyItems.length ? '<a href="#buying-checks-title">Buying checks</a>' : ''}<a href="#specification-snapshot-title">Specifications</a><a href="#price-records-title">Prices</a>${evidencePoints ? '<a href="#model-evidence-title">Fit &amp; frame evidence</a>' : ''}${platform.frame.geometry?.sizes?.length ? '<a href="#model-geometry-title">Geometry</a>' : ''}<a href="#buying-context-title">Ride and buying context</a>${product.opinions?.opinions?.length ? '<a href="#opinions">Opinions</a>' : ''}${videos?.some((video) => video.provider === 'youtube') ? '<a href="#model-videos">Videos</a>' : ''}<a href="#source-records-title">Sources</a></nav>
  <div class="model-content">
    ${ctx.locale === 'zh-Hans' ? '<p class="locale-evidence-note">本页提供中文导航、概要与规格标签；型号、来源标题及尚未逐条翻译的详细研究和报价备注保留原文。请结合原始来源核对具体配置与条件。</p>' : ctx.locale === 'de' ? '<p class="locale-evidence-note">Navigation, Zusammenfassungen und Spezifikationslabels sind auf Deutsch. Offizielle Modellnamen, Quellentitel und detaillierte Originalbelege bleiben in ihrer Ausgangssprache. Prüfen Sie Ausstattung und Bedingungen anhand der verlinkten Quellen.</p>' : ''}
    <section class="model-story"${variant.editorial.review ? ' id="editorial-review"' : ''} aria-labelledby="model-story-title"><h2 id="model-story-title">${escapeHtml(storyTitle)}</h2>${reviewByline}<p class="model-story-lede">${escapeHtml(variant.editorial.verdict)}</p>${bestFor ? `<p><strong>${escapeHtml(translate('Best for', ctx.locale))}:</strong> ${escapeHtml(bestFor)}</p>` : ''}${recommendationNotes(recommendationFor(ctx, product))}</section>
    ${verifyItems.length ? `<section class="buying-checks" id="buying-checks" aria-labelledby="buying-checks-title"><h2 id="buying-checks-title">Buying checks</h2><ul>${verifyItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>` : ''}
    <section class="detail-section specification-snapshot" aria-labelledby="specification-snapshot-title"><h2 id="specification-snapshot-title">Specifications</h2><dl class="detail-list">${specificationRows.filter(([label]) => label !== 'Purchase route').map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}<div><dt>Frame material</dt><dd>${escapeHtml(frameMaterialLabel(product))}</dd></div>${platform.frame.construction ? `<div><dt>Frame construction</dt><dd>${escapeHtml(platform.frame.construction)}</dd></div>` : ''}<div><dt>Stiffness evidence</dt><dd>${escapeHtml(platform.frame.stiffness_evidence ?? 'Not recorded')}</dd></div><div><dt>Cable routing</dt><dd>${escapeHtml(sentenceLabel(platform.frame.cable_routing ?? 'Not recorded'))}</dd></div>${metric.kind === 'discipline' ? '' : `<div><dt>${escapeHtml(metric.label)}</dt><dd>${escapeHtml(metric.value)}</dd></div>`}${metric.details.length ? `<div><dt>Category evidence</dt><dd>${escapeHtml(metric.details.join(' '))}</dd></div>` : ''}<div><dt>Internal frame storage</dt><dd>${storageLabel(platform.internal_storage) ?? 'Not recorded'}</dd></div><div><dt>Mounts</dt><dd>${escapeHtml(platform.mounts?.join(', ') || 'None recorded')}</dd></div></dl></section>
    <section class="model-prices" id="price-records" aria-labelledby="price-records-title"><h2 id="price-records-title">Price history</h2>${priceHistoryTable(prices.map((price) => ({ date: price.observed_at, amount: exactPriceLabel(price), type: [sentenceLabel(price.price_type), priceStatusLabel(price.status)].filter(Boolean), conditions: price.conditions })))}${purchaseRoute ? `<p class="purchase-route" id="model-purchase-route"><strong>Purchase route</strong> ${escapeHtml(purchaseRoute)}</p>` : ''}</section>
    ${otherPlatformBuilds(ctx, platform.id, variant.id)}${evidencePoints}
    ${structuredGeometry(platform.frame.geometry, product.sources)}${platform.frame.geometry?.sizes?.length ? `<p class="model-geometry-link"><a href="${url(ctx.base,'/geometry/')}?a=${escapeAttr(platform.id)}">Compare this geometry ↗</a></p>` : ''}<section class="model-reading" aria-labelledby="buying-context-title"><h2 id="buying-context-title">Ride and buying context</h2><p>${escapeHtml(sentenceList(variant.editorial.strengths, ctx.locale))}</p></section>
    ${relatedArticleLinks(ctx, variant.id)}
    ${brandStory(brand)}
    ${opinionSection(ctx, product.opinions)}
    ${videoContext(videos)}
    <section class="model-sources" id="source-records" aria-labelledby="source-records-title"><h2 id="source-records-title">Sources</h2>${sourceList(ctx, product)}</section>
  </div></div></section>`;
  return page(ctx, {
    title: ctx.locale === 'zh-Hans' ? `${modelName}：价格与规格` : `${modelName} — price & specifications`,
    current: 'catalog',
    path: `/models/${variant.id}/`,
    description: variant.editorial.verdict,
    image: heroImage,
    imageAlt: product.image?.alt ?? `${brand.name} ${variant.name}`,
    ogType: 'product',
    structuredData: modelPageStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: `/models/${variant.id}/`,
      name: `${brand.name} ${variant.name}`,
      description: variant.editorial.verdict,
      image: heroImage,
      editorial: variant.editorial,
      reviewName: storyTitle,
      brand: brand.name,
      trail: modelTrail
    }),
    body
  });
}

function candidateMaturityLabel(status) {
  if (String(status).startsWith('official-mainland')) return 'Official mainland China model';
  if (String(status).startsWith('official-global')) return 'Official global model';
  if (['exact-trim-unproven', 'exact-build-unproven', 'split-variant-before-publish'].includes(status)) return 'Exact configuration not confirmed';
  if (status === 'missing-china-price') return 'China price not verified';
  if (status === 'old-stock-only') return 'Old-stock lead';
  if (status === 'superseded') return 'Superseded model';
  if (['needs-exact-model', 'needs-provenance', 'needs-provenance-and-price'].includes(status)) return 'Identity not confirmed';
  return 'Research profile';
}

function sentenceList(items = [], locale = 'en') {
  return items
    .map((item) => String(item ?? '').trim().replace(/[.;]+$/, ''))
    .filter(Boolean)
    .map((item) => `${translate(item, locale)}${locale === 'zh-Hans' ? '。' : '.'}`)
    .join(' ');
}

function candidateGermanSummary(entry) {
  const facts = entry.candidate.facts ?? {};
  const details = [
    Number.isFinite(candidateCompleteWeight(entry)) ? `dokumentiertes Komplettgewicht ${candidateCompleteWeight(entry)} g` : '',
    Number.isFinite(candidateFrameWeight(entry)) ? `dokumentiertes Rahmengewicht ${candidateFrameWeight(entry)} g` : '',
    Number.isFinite(facts.tire_clearance_mm) ? `dokumentierte ${candidateTireClearance(entry).fitted ? 'Bereifung' : 'Reifenfreiheit'} ${candidateTireClearance(entry).value}` : ''
  ].filter(Boolean);
  return `${entry.candidate.name}: Rechercheprofil.${details.length ? ` ${details.join('; ')}.` : ''} ${entry.price ? `Preisbeobachtung vom ${entry.price.observed_at ?? 'nicht dokumentierten Datum'}, kein aktueller Endpreis.` : 'Kein verifizierter aktueller Preis.'} Ausstattung, Messgrundlagen und offene Fragen stehen unten. Fehlende Belege beweisen keine schlechte Produktqualität.`;
}
function candidateGermanBuyingContext(entry) {
  const status = entry.candidate.status ?? '';
  if (status === 'split-variant-before-publish') return 'Gleichnamige Angebote betreffen unterschiedliche Ausstattungen. Modelljahr, Antrieb, Laufräder und zugehörigen Preis vor Bestellung bestätigen; die Belege ergeben keine einheitliche Ausstattung.';
  if (/price|checkout|seller|package|sku|trim|build|option/.test(status)) return 'Modell, ausgewählte Ausstattung, Paketinhalt, Versand und Endpreis vor Bestellung bestätigen. Datierte Beobachtungen ersetzen kein aktuelles Angebot.';
  if (/weight|clearance|material|specification/.test(status)) return 'Größe, Gewichtsgrundlage, Reifen- und Antriebskombination sowie offene Spezifikationen beim Hersteller oder Verkäufer prüfen. Werte anderer Versionen nicht übertragen.';
  if (/global|missing-china/.test(status)) return 'Die Belege helfen bei den Rahmenspezifikationen. Kaufweg in Festlandchina, Ausstattung, Abgaben und Endpreis bleiben vor Bestellung zu bestätigen.';
  return 'Größe, genaue Ausstattung, Paketinhalt und Endpreis vor Bestellung prüfen. Die Originalunterlagen unten nennen offene Fragen.';
}

function candidateChineseBuyingContext(entry) {
  const status = entry.candidate.status ?? '';
  if (status === 'split-variant-before-publish') return '同名商品卡片涉及不同配置。下单前须请卖家确认具体年份、变速套件、轮组和对应报价；现有资料不能把它们合并为一个确定配置。';
  if (/price|checkout|seller|package|sku|trim|build|option/.test(status)) return '下单前请核对准确型号与所选配置、套餐包含的零件、运费及最终结算价。现有价格是有日期的记录，不能代替当前报价。';
  if (/weight|clearance|material|specification/.test(status)) return '请向厂家或卖家核对目标尺码、重量的测量口径、轮胎与变速配置，以及尚未确认的规格；不要把其他版本的数字套用到本车。';
  if (/global|missing-china/.test(status)) return '现有资料可以帮助核对车架规格，但下单前仍需确认中国大陆的购买渠道、可选配置、税费与实际结算价。';
  return '下单前请核对目标尺码、准确配置、套餐内容与最终报价；下方原始研究记录列出了尚未解决的问题。';
}

function brandStory(brand) {
  if (!brand) return '';
  const profile = brand.profile ?? {};
  const paragraph = profile.summary ?? brand.manufacturing?.summary ?? '';
  // A brand without a summary or website gets no empty "About" heading.
  if (!paragraph && !brand.website) return '';
  return `<section class="brand-story" aria-labelledby="about-${escapeAttr(brand.id)}-title"><h2 id="about-${escapeAttr(brand.id)}-title">About ${escapeHtml(brand.name)}</h2>${paragraph ? `<p>${escapeHtml(paragraph)}</p>` : ''}${brand.website ? `<a href="${escapeAttr(brand.website)}" rel="noreferrer">${escapeHtml(brand.website_label ?? `Visit the official ${brand.name} website`)}</a>` : ''}</section>`;
}

/** A retained twin record for the same trim stays reachable from this page; its own evidence is not merged here. */
function candidateIdentityNote(ctx, candidate) {
  const same = candidate.same_identity_as;
  if (!same) return '';
  const twin = ctx.data.candidates.find((item) => item.id === same.record_id);
  const product = twin ? null : ctx.products?.find((item) => item.variant.id === same.record_id);
  const name = twin?.name ?? (product ? `${product.brand.name} ${product.variant.name}` : same.record_id);
  const link = `<a href="${url(ctx.base, `/models/${same.record_id}/`)}">${escapeHtml(name)}</a>`;
  const lead = ctx.locale === 'zh-Hans' ? `与${link}为同一配置。两条记录均保留各自的来源与带日期的观察。`
    : ctx.locale === 'de' ? `Dieselbe Ausstattung wie ${link}. Beide Einträge bleiben mit eigenen Quellen und datierten Beobachtungen erhalten.`
      : `Same trim as ${link}. Both records are kept with their own sources and dated observations.`;
  const note = ctx.locale === 'en' || !ctx.locale ? ` ${escapeHtml(same.note)}` : ` <span lang="en" data-original-language>${escapeHtml(same.note)}</span>`;
  return `<p class="identity-note" role="note" data-same-identity="${escapeAttr(same.record_id)}">${lead}${note}</p>`;
}

export function renderCandidateModel(ctx, entry) {
  const { candidate, brand } = entry;
  const pageCopy = candidate.page_copy?.[ctx.locale || 'en'];
  const facts = candidateFactRows(entry);
  const originalReason = candidatePublicText(candidate.why_interesting) || 'This bike is tracked while its exact configuration and market evidence are completed.';
  const chineseFacts = [
    Number.isFinite(candidateCompleteWeight(entry)) ? `整车重量记录 ${candidateCompleteWeight(entry)} g` : '',
    Number.isFinite(candidateFrameWeight(entry)) ? `车架重量记录 ${candidateFrameWeight(entry)} g` : '',
    Number.isFinite(candidate.facts?.tire_clearance_mm) ? `轮胎空间记录 ${candidateTireClearance(entry).value}` : ''
  ].filter(Boolean);
  const reason = ctx.locale === 'zh-Hans'
    ? `${candidate.name} 的研究资料。${chineseFacts.length ? `${chineseFacts.join('；')}。` : ''}${entry.price ? `价格观察日期为 ${entry.price.observed_at ?? '未记录'}；不是实时结算报价。` : '尚无已核实的当前价格。'}具体配置、测量口径与待确认问题见下方；未知信息不代表产品质量差。`
    : ctx.locale === 'de' ? candidateGermanSummary(entry)
    : originalReason.startsWith(candidate.name) ? originalReason : `${candidate.name}. ${originalReason}`;
  const missing = (candidate.missing ?? []).map(candidatePublicText).filter(Boolean);
  const maturity = candidateMaturityLabel(candidate.status);
  const brandLabel = brand ? brandDisplayLabel(brand) : 'Brand not confirmed';
  const category = entry.categories.map(categoryLabel).join(' · ') || 'Category not confirmed';
  const isSuperseded = candidate.status === 'superseded';
  const price = entry.price || isSuperseded ? candidatePriceLabel(ctx, entry) : 'Price not verified';
  const priceState = candidatePriceState(entry);
  const sellerListingFxReference = entry.price?.price_type === 'seller-listing-reference-conversion';
  const assumption = buildAssumption(ctx);
  const priceBrief = entry.kind === 'frameset' && !candidateFrameEstimateAllowed(entry)
    ? translate('The recorded frame price does not establish an MTB complete-build cost. A compatible bill of materials and exact quote are required.', ctx.locale)
    : /supplier|owner-reported/.test(entry.price?.price_type ?? '')
      ? translate('Foreign-source reference; enter the exact purchase quote before using planner totals.', ctx.locale)
      : candidate.comparison_eligibility?.price === false
    ? translate('The retained price is not matched to this exact build; its purchase price remains unknown.', ctx.locale)
    : ctx.locale === 'zh-Hans'
    ? !entry.price
      ? isSuperseded ? `此版本已被 ${successorLabel(candidate)} 取代；目前没有可用于新车购买的已核实价格。` : '尚无已核实的当前价格；请向销售渠道核对目标配置的实际报价。'
      : entry.kind === 'frameset'
        ? `页面上的整车估算价把 ${formatCny(assumption.amount_cny)} 可调整的装车预算加到 ${formatPrice(entry.price)} 的车架组价格记录上。${sellerListingFxReference ? '原价来自境外卖家的有日期报价及汇率换算，尚非中国大陆的结算价。' : ''}套餐内容可能已包含部分零件；请核对后调整预算，避免重复计算。`
        : isReferenceConversionPrice(entry.price)
          ? `所示价格是有日期的境外官方报价换算，不是已确认的中国大陆结算价。`
          : `已记录整车报价 ${candidatePriceLabel(ctx, entry)}；报价日期和适用条件列在下方，购买前仍需核对。`
    : ctx.locale === 'de'
      ? !entry.price
        ? isSuperseded ? `Diese Version wurde durch ${successorLabel(candidate)} abgelöst; kein verifizierter Preis für den Neukauf.` : 'Kein aktueller Preis dokumentiert. Angebot für die genaue Ausstattung beim Verkäufer prüfen.'
        : entry.kind === 'frameset'
          ? `Die angezeigte Schätzung ${translate(candidatePriceLabel(ctx, entry), 'de')} addiert den anpassbaren Aufbauzuschlag ${formatCny(assumption.amount_cny)} zum dokumentierten Rahmensetpreis ${formatPrice(entry.price)}.${sellerListingFxReference ? ' Die Grundlage ist eine datierte Umrechnung eines ausländischen Verkäuferangebots, kein bestätigter Endpreis in Festlandchina.' : ''}${candidatePackageOverlapNote(entry) ? ' Das dokumentierte Paket enthält Angaben zu mitgelieferten Teilen. Den Zuschlag anpassen, um diese nicht doppelt zu zählen.' : ''}`
          : isReferenceConversionPrice(entry.price)
            ? `${translate(candidatePriceLabel(ctx, entry), 'de')} ist die datierte Umrechnung eines offiziellen Preises außerhalb Festlandchinas, kein bestätigter Endpreis in China.`
            : `Dokumentierter Komplettradpreis: ${candidatePriceLabel(ctx, entry)}. Datum und Bedingungen stehen unten; vor dem Kauf erneut prüfen.`
    : !entry.price
    ? isSuperseded
      ? candidatePublicText(candidate.availability_note) || `This version is no longer sold new and was superseded by the ${successorLabel(candidate)}.`
      : 'A current price is not recorded.'
    : entry.kind === 'frameset'
      ? `The displayed ${candidatePriceLabel(ctx, entry)} estimate adds the adjustable ${formatCny(assumption.amount_cny)} build allowance to the recorded ${formatPrice(entry.price)} ${candidateFramePriceTerm(entry).toLowerCase()} price.${sellerListingFxReference ? ' The base is a dated currency conversion of a foreign seller listing, not a confirmed mainland checkout price.' : ''}${candidatePackageOverlapNote(entry) ? ` ${candidatePackageOverlapNote(entry)}` : ''}`
      : isReferenceConversionPrice(entry.price)
        ? `${candidatePriceLabel(ctx, entry)} is a dated currency conversion of an official non-mainland price, not a confirmed China checkout price.`
        : `The recorded complete-bike price is ${candidatePriceLabel(ctx, entry)}; its date and basis remain visible below.`;
  const sourceNote = candidate.source_note ? candidatePublicText(candidate.source_note) : '';
  const type = entry.kind === 'frameset' ? candidateFrameEstimateAllowed(entry) ? 'Frame estimate' : 'Frameset' : entry.kind === 'complete-bike' ? 'Complete bike' : 'Bike';
  const candidateSeoProduct = entry.identifiableModel && !['Identity not confirmed', 'Exact configuration not confirmed'].includes(maturity);
  const { low: frameLow, high: frameHigh } = candidatePriceBounds(entry);
  const modelPriceAttributes = candidateFrameEstimateAllowed(entry) && Number.isFinite(frameLow)
    ? ` data-model-frame-price-low="${frameLow}" data-model-frame-price-high="${frameHigh}" data-model-default-allowance="${assumption.amount_cny}"`
    : '';
  const pageTitle = brand?.name && candidate.name.toLowerCase().startsWith(brand.name.toLowerCase())
    ? candidate.name
    : `${brand?.name ? `${brand.name} ` : ''}${candidate.name}`;
  const reviewedThrough = candidateEvidenceDate(ctx, entry);
  const candidateHeroImage = imageUrl(ctx, entry.image);
  const imageFigure = candidateGalleryFigure(ctx, entry);
  const storeLinks = shoppingLinksHtml(ctx.data, 'candidate', candidate.id);
  const storyTitle = 'Overview';
  const body = `<section class="model-page candidate-model-page"><div class="page">${breadcrumbs(ctx, pageTitle, [], { catalogBack: true })}${evidenceContext(ctx, reviewedThrough, { sourceTarget: 'source-records' })}<header class="model-identity"><div class="model-brand">${brand ? `<a class="model-brand-filter" href="${url(ctx.base, '/')}?brand=${encodeURIComponent(brand.id)}#catalog" aria-label="${escapeAttr(brandLabel)} — show this brand in the catalog">${escapeHtml(brandLabel)}</a>` : `<span>${escapeHtml(brandLabel)}</span>`}<span class="type-pill">${escapeHtml(type)}</span><span class="status-pill">${escapeHtml(maturity)}</span></div><h1>${escapeHtml(candidate.name)}</h1>${aliasLine(aliasNames(candidate), 'p', 'model-subline model-aliases', candidate.alias_note ?? '')}</header><div class="model-grid${imageFigure ? '' : ' has-no-image'}">
    ${imageFigure}
    <div class="model-summary"><div class="model-price"${modelPriceAttributes}><strong${modelPriceAttributes ? ' data-model-calculated-price' : ''}>${escapeHtml(price)}</strong>${priceState ? `<span>${escapeHtml(priceState)}</span>` : ''}</div><div class="model-actions"><button class="secondary-button model-compare-button" type="button" data-add-to-comparison data-product-id="${escapeAttr(entry.id)}" data-product-name="${escapeAttr(candidate.name)}">Add to comparison</button><a class="text-button" href="${url(ctx.base, '/')}#catalog" data-model-compare-link>Choose another bike</a></div><dl class="model-facts"><div><dt>Category</dt><dd>${escapeHtml(category)}</dd></div>${facts.filter(([label]) => ['Frame weight', 'Complete weight', 'Tire clearance', 'Bottom bracket', 'Sizes'].includes(label)).slice(0, 4).map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}${label === 'Drivetrain' ? electronicGroupsetReference(ctx, value) : ''}</dd></div>`).join('')}${storeLinks ? `<div><dt>Where to buy</dt><dd>${storeLinks}</dd></div>` : ''}</dl></div>
  </div>
  <div class="model-content">
    ${ctx.locale === 'zh-Hans' ? '<p class="locale-evidence-note">本页提供中文导航、概要与规格标签；型号、来源标题及尚未逐条翻译的详细研究和报价备注保留原文。请结合原始来源核对具体配置与条件。</p>' : ctx.locale === 'de' ? '<p class="locale-evidence-note">Navigation, Zusammenfassungen und Spezifikationslabels sind auf Deutsch. Offizielle Modellnamen, Quellentitel und detaillierte Originalbelege bleiben in ihrer Ausgangssprache. Prüfen Sie Ausstattung und Bedingungen anhand der verlinkten Quellen.</p>' : ''}
    <section class="model-story" aria-labelledby="candidate-story-title"><h2 id="candidate-story-title">${escapeHtml(storyTitle)}</h2><p class="model-story-lede">${escapeHtml(pageCopy?.opening ?? reason)}</p>${ctx.locale !== 'en' && ctx.locale ? `<details class="original-research"><summary>${ctx.locale === 'de' ? 'Originale Recherchehinweise (Englisch)' : '原始研究说明（英文）'}</summary><p lang="en" data-original-language>${escapeHtml(originalReason)}</p></details>` : ''}<p${modelPriceAttributes ? ' data-model-price-brief' : ''}>${escapeHtml(priceBrief)}</p>${entry.kind === 'frameset' ? `<p class="package-evidence">${escapeHtml(candidatePackageFacts(entry, ctx.locale))}</p>` : ''}</section>
    ${candidate.geometry_evidence ? `<p class="geometry-evidence-warning" role="note">${escapeHtml(translate(candidate.geometry_evidence.note, ctx.locale))}</p>` : ''}
    ${candidateIdentityNote(ctx, candidate)}
    <section class="model-reading" aria-labelledby="candidate-buying-context-title"><h2 id="candidate-buying-context-title">Buying context</h2>${ctx.locale === 'de' ? `<p>${escapeHtml(candidateGermanBuyingContext(entry))}</p>${missing.length ? `<details class="original-research"><summary>Offene Fragen im Original (Englisch)</summary><p lang="en" data-original-language>${escapeHtml(missing.join('; '))}</p></details>` : ''}` : ctx.locale === 'zh-Hans' ? `<p>${escapeHtml(candidateChineseBuyingContext(entry))}</p>${missing.length ? `<details class="original-research"><summary>待核实事项原文（英文）</summary><p lang="en" data-original-language>${escapeHtml(missing.map((item) => String(item).trim().replace(/[.;]+$/, '')).join('; '))}</p></details>` : ''}` : `<p>${missing.length ? escapeHtml(`Before buying, verify ${missing.map((item) => String(item).trim().replace(/[.;]+$/, '')).join('; ')}.`) : 'No additional evidence gaps are documented.'}</p>`}</section>
    ${pageCopy ? `<section class="model-reading model-buyer-checks" aria-labelledby="model-buyer-checks-title"><h2 id="model-buyer-checks-title">${ctx.locale === 'zh-Hans' ? '购买前核对' : ctx.locale === 'de' ? 'Vor dem Kauf' : 'Buyer checks'}</h2><p>${escapeHtml(pageCopy.buyer_checks)}</p><p><a href="${url(ctx.base, pageCopy.guide_path)}">${escapeHtml(pageCopy.guide_text)}</a></p></section>` : ''}
    <section class="detail-section" aria-labelledby="candidate-specifications-title"><h2 id="candidate-specifications-title">Specifications and evidence</h2><dl class="detail-list"><div><dt>Product type</dt><dd>${escapeHtml(type)}</dd></div><div><dt>Category</dt><dd>${escapeHtml(category)}</dd></div><div><dt>Evidence maturity</dt><dd>${escapeHtml(maturity)}</dd></div><div><dt>Price basis</dt><dd>${escapeHtml(priceState || 'Not recorded')}</dd></div>${facts.filter(fact => !isGeometryTableFact(fact)).map(([label, value]) => `<div><dt>${escapeHtml(label.replaceAll('_', ' '))}</dt><dd>${escapeHtml(value)}${label === 'Drivetrain' ? electronicGroupsetReference(ctx, value) : ''}</dd></div>`).join('')}${candidate.manufacturing ? `<div><dt>Manufacturing note</dt><dd>${escapeHtml(candidatePublicText(candidate.manufacturing))}</dd></div>` : ''}</dl>${sourceNote ? `<p>${escapeHtml(sourceNote)}</p>` : ''}</section>
    ${candidateAlternativeBuilds(entry)}${otherPlatformBuilds(ctx, entry.candidate.model_id, entry.candidate.id)}
    <section class="model-prices" id="price-records" aria-labelledby="price-records-title"><h2 id="price-records-title">Price history</h2>${entry.price || candidate.prior_price_observations?.length ? priceHistoryTable([
      ...(entry.price ? [{ date: entry.price.observed_at, amount: formatPrice(entry.price), type: [candidatePriceRecordLabel(entry)], conditions: [entry.price.original_currency ? `${entry.price.original_amount} ${entry.price.original_currency} · ${entry.price.conversion_rate_cny_per_original_unit} CNY/${entry.price.original_currency} · ${entry.price.conversion_rate_date}` : '', entry.price.price_basis, entry.price.conditions].filter(Boolean).join(' · ') }] : []),
      ...[...(entry.previousPrices ?? []), ...(candidate.prior_price_observations ?? [])].map((prior) => ({ date: prior.observed_at, amount: formatPrice(prior), type: ['Historical reference', prior.price_type === 'official-conflict' ? 'Official price conflict' : '', prior.conditional ? 'Conditional' : ''].filter(Boolean), conditions: prior.price_basis ?? prior.conditions ?? '' }))
    ]) : '<p class="source-intro">A current price is not recorded.</p>'}</section>
    ${candidateGeometry(facts)}
    ${relatedArticleLinks(ctx, candidate.id)}
    ${brandStory(brand)}
    ${opinionSection(ctx, entry.opinions)}
    ${videoContext(entry.videos)}
    <section class="model-sources" id="source-records" aria-labelledby="source-records-title"><h2 id="source-records-title">Sources</h2>${candidateSourceList(ctx, entry)}</section>
  </div></div></section>`;
  return page(ctx, {
    title: pageCopy?.title ?? (ctx.locale === 'zh-Hans' ? `${pageTitle}：${entry.kind === 'frameset' ? '车架组' : '整车配置'}研究与来源` : `${pageTitle} — ${entry.kind === 'frameset' ? 'frameset' : 'bike build'} research`),
    current: 'catalog',
    path: `/models/${candidate.id}/`,
    noindex: !candidateIndexable(entry),
    description: pageCopy?.description ?? reason,
    image: candidateHeroImage,
    imageAlt: entry.image?.alt ?? candidate.name,
    ogType: candidateSeoProduct ? 'product' : 'website',
    structuredData: modelPageStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: `/models/${candidate.id}/`,
      name: pageTitle,
      description: pageCopy?.description ?? reason,
      image: candidateHeroImage,
      includeSubject: candidateSeoProduct
    }),
    body
  });
}

function prosePage(ctx, { title, desc, path, html, current = '', className = '', structuredData = [], trail = [], modules = [] }) {
  return page(ctx, {
    title,
    current,
    path,
    description: desc,
    structuredData,
    modules,
    body: `<section class="simple-page"><article class="page prose${className ? ` ${escapeAttr(className)}` : ''}">${breadcrumbs(ctx, title, trail)}<h1>${escapeHtml(title)}</h1><p class="page-lede">${escapeHtml(desc)}</p>${html}</article></section>`
  });
}

function landingProductCard(ctx, product) {
  const tire = publishedTireClearance(product);
  const weight = weightLabel(product);
  const facts = [
    productCategories(product).map(categoryLabel).join(' · '),
    product.variant.kind === 'complete-bike' ? drivetrainLabel(ctx, product) : 'Frameset',
    tire.value !== '—' ? `${tire.value} tire clearance` : '',
    weight !== '—' ? `${weight} weight` : ''
  ].filter(Boolean);
  const modelPath = `/models/${product.variant.id}/`;
  return `<article class="landing-product" data-landing-product="${escapeAttr(product.variant.id)}"><div><p class="landing-product-brand">${escapeHtml(product.brand.name)}${product.brand.name_zh ? ` · ${escapeHtml(product.brand.name_zh)}` : ''}</p><h2><a href="${url(ctx.base, modelPath)}">${escapeHtml(product.variant.name)}</a></h2><p>${escapeHtml(facts.join(' · '))}</p></div><div class="landing-product-price"><strong>${escapeHtml(publishedPriceLabel(product))}</strong><span>${escapeHtml(priceState(product))}</span><small>Evidence reviewed ${escapeHtml(productEvidenceDate(ctx, product))}</small></div></article>`;
}

function landingHubCards(ctx, landing) {
  const entries = landing.kind === 'brand-hub' ? landing.brands : landing.pricePages;
  return `<div class="landing-hub-grid">${entries.map((entry) => `<article><h2><a href="${url(ctx.base, entry.route)}">${escapeHtml(entry.kind === 'price' ? entry.linkLabel : entry.brand.name)}</a></h2><p>${escapeHtml(entry.kind === 'price' ? entry.description : entry.brand.manufacturing.summary)}</p><a class="landing-card-link" href="${url(ctx.base, entry.route)}">Open ${escapeHtml(entry.kind === 'price' ? 'price range' : `${entry.brand.name} models`)} →</a></article>`).join('')}</div>`;
}

function landingContext(ctx, landing) {
  if (landing.kind === 'brand') {
    const brand = landing.brand;
    return `<section class="landing-facts" aria-labelledby="brand-context-title"><h2 id="brand-context-title">Brand context</h2><p>${escapeHtml(brand.manufacturing.summary)}</p><dl><div><dt>Manufacturing relationship</dt><dd>${escapeHtml(sentenceLabel(brand.manufacturing.relationship))}</dd></div><div><dt>Evidence confidence</dt><dd>${escapeHtml(confidenceLabel(brand.manufacturing.confidence))}</dd></div><div><dt>China purchase</dt><dd>${escapeHtml(sentenceLabel(brand.china_support.domestic_purchase))}</dd></div><div><dt>Warranty</dt><dd>${escapeHtml(warrantyLabel(brand.china_support.warranty))}</dd></div></dl>${brand.website ? `<a href="${escapeAttr(brand.website)}" rel="noreferrer">${escapeHtml(brand.website_label ?? 'Official brand website')}</a>` : ''}</section>`;
  }
  if (landing.kind === 'price') {
    return '<p class="landing-rule">A product appears only when its full recorded range fits this band. Candidate profiles, historical-only prices, and ranges crossing a boundary are excluded. Frameset figures include the reviewed build allowance and remain estimates.</p>';
  }
  if (landing.id === 'framesets') {
    return `<p class="landing-rule">Every figure combines the dated frame-package price with the reviewed ${escapeHtml(formatCny(buildAssumption(ctx).amount_cny))} default build allowance. It is a planning estimate, not a package quote.</p>`;
  }
  if (landing.id === 'complete-bikes') {
    return '<p class="landing-rule">Only publication-ready exact configurations are listed here. Research-stage profiles remain in the main catalog and do not enter this landing page.</p>';
  }
  if (landing.kind === 'brand-hub') {
    return `<p class="landing-rule">A brand page is generated only when at least two exact publication-ready configurations are available. Single-record and candidate-only brands remain discoverable in the main catalog.</p>`;
  }
  return '<p class="landing-rule">Price bands use the full published range. Products whose ranges cross a boundary remain in the main catalog instead of being forced into a band.</p>';
}

export function renderLandingPage(ctx, landing) {
  const reviewedThrough = landing.lastmod ?? ctx.siteLastmod ?? ctx.data.meta.snapshot_date;
  const hub = landing.kind === 'brand-hub' || landing.kind === 'price-hub';
  const items = hub
    ? (landing.kind === 'brand-hub' ? landing.brands : landing.pricePages).map((entry) => ({
        name: entry.kind === 'price' ? entry.title : `${entry.brand.name} bikes in China`,
        path: entry.route
      }))
    : landing.products.map((product) => ({
        name: `${product.brand.name} ${product.variant.name}`,
        path: `/models/${product.variant.id}/`
      }));
  const body = `<section class="landing-page"><div class="page">${breadcrumbs(ctx, landing.title, landing.trail ?? [])}<header class="landing-header"><p class="landing-kicker">Evidence-led catalog</p><h1>${escapeHtml(landing.title)}</h1><p>${escapeHtml(landing.description)}</p>${evidenceContext(ctx, reviewedThrough)}</header>${landingContext(ctx, landing)}${hub ? landingHubCards(ctx, landing) : `<div class="landing-product-list">${landing.products.map((product) => landingProductCard(ctx, product)).join('')}</div>`}<p class="landing-catalog-link"><a href="${url(ctx.base, '/')}">Open the full catalog and filters →</a></p></div></section>`;
  return page(ctx, {
    title: landing.title,
    current: landing.id === 'framesets' ? 'framesets' : 'catalog',
    path: landing.route,
    description: landing.description,
    structuredData: collectionStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: landing.route,
      name: landing.title,
      description: landing.description,
      items,
      trail: landing.trail ?? []
    }),
    body
  });
}

const buildSlotCopy = {
  drivetrain: ['Drivetrain package', 'Shifting, brakes and every explicitly included transmission part.'],
  brakes: ['Brake system', 'Levers, calipers and hoses when they are not covered by the drivetrain package.'],
  crankset: ['Crankset', 'Crank and chainrings when omitted from the selected drivetrain package.'],
  cassette: ['Cassette', 'Must match the drivetrain speed count and wheel freehub.'],
  chain: ['Chain', 'Must match the selected drivetrain speed count.'],
  'bottom-bracket': ['Bottom bracket', 'Must match both the frameset shell and crank spindle.'],
  rotors: ['Brake rotors', 'A front and rear pair unless the selected package explicitly includes them.'],
  wheelset: ['Wheelset', 'Front and rear wheels; confirm axle, rotor mount and freehub.'],
  tires: ['Tires', 'A pair whose installed width stays within the frame and rim limits.'],
  'tubes-sealant': ['Tubes / tubeless kit', 'Two tubes or valves, sealant and tape for a tubeless setup.'],
  cockpit: ['Cockpit', 'Handlebar and stem or an integrated cockpit.'],
  saddle: ['Saddle', 'Seatpost is assumed to be in the recorded frameset package only when listed there.'],
  pedals: ['Pedals', 'A pair; leave custom price and weight at zero only if intentionally excluded.'],
  'bar-tape': ['Bar tape', 'One complete drop-bar wrapping kit.'],
  assembly: ['Assembly', 'Labor and small consumables; weight may legitimately be zero.']
};

// Hotspot positions on the project-drawn schematic (viewBox 600×340). The
// drawing is a generic drop-bar layout that locates slots; it shows no product.
const buildMapPoints = {
  frame: [345, 168], saddle: [244, 84], cockpit: [446, 92], 'bar-tape': [492, 136], brakes: [436, 206],
  rotors: [474, 254], wheelset: [450, 172], tires: [550, 240], 'tubes-sealant': [72, 240], cassette: [150, 240],
  drivetrain: [176, 292], chain: [222, 263], crankset: [318, 272], 'bottom-bracket': [284, 236], pedals: [338, 306], assembly: [566, 34]
};
const buildStateLabels = { known: 'priced', partial: 'needs one input', open: 'needs price and weight', included: 'included' };

function buildMapSvg() {
  return `<svg class="build-map-drawing" viewBox="0 0 600 340" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="150" cy="240" r="90" stroke-width="7" class="map-tire"/><circle cx="450" cy="240" r="90" stroke-width="7" class="map-tire"/>
    <circle cx="150" cy="240" r="78" stroke-width="2"/><circle cx="450" cy="240" r="78" stroke-width="2"/>
    <path d="M150 240 L284 250 L258 118 Z M258 118 L418 110 L432 152 L284 250 M432 152 L450 240" stroke-width="5" class="map-frame"/>
    <path d="M258 118 L250 90 M224 86 L272 84 M418 110 L452 100 Q474 98 480 112 L486 140 Q486 152 472 152" stroke-width="4"/>
    <circle cx="284" cy="250" r="26" stroke-width="3"/><circle cx="150" cy="240" r="15" stroke-width="3"/>
    <path d="M284 224 L150 225 M284 276 L178 282 L150 255 M284 250 L318 276 M308 300 L336 300" stroke-width="2.5"/>
    <circle cx="450" cy="240" r="18" stroke-width="2.5"/><circle cx="150" cy="240" r="21" stroke-width="1.5" stroke-dasharray="3 3"/>
  </g></svg>`;
}

function buildMap(initial) {
  const hotspot = (id, label, state) => {
    const [x, y] = buildMapPoints[id];
    return `<button class="build-hotspot" type="button" data-build-hotspot="${escapeAttr(id)}" data-state="${escapeAttr(state)}" style="--x:${(x / 6).toFixed(2)}%;--y:${(y / 3.4).toFixed(2)}%" aria-label="${escapeAttr(`${label}: ${buildStateLabels[state] ?? state}`)}"><span class="build-hotspot-mark" aria-hidden="true"></span><span class="build-hotspot-label" aria-hidden="true">${escapeHtml(label)}</span></button>`;
  };
  const states = buildSlotIds.map((slot) => initial?.rows.get(slot)?.state ?? 'open');
  const count = (state) => states.filter((value) => value === state).length;
  return `<section class="build-map" aria-labelledby="build-map-title"><div class="build-map-head"><h2 id="build-map-title">Build map</h2><p>Select a part to jump to its row.</p></div>
    <div class="build-map-canvas">${buildMapSvg()}${hotspot('frame', initial?.isComplete ? 'Base bike' : 'Frameset', 'base')}${buildSlotIds.map((slot) => hotspot(slot, buildSlotCopy[slot][0], initial?.rows.get(slot)?.state ?? 'open')).join('')}</div>
    <ul class="build-map-legend" data-build-map-legend>${['known', 'included', 'partial', 'open'].map((state) => `<li data-state="${state}"><span class="build-hotspot-mark" aria-hidden="true"></span><span>${escapeHtml(sentenceLabel(buildStateLabels[state]))}</span> <strong data-build-state-count="${state}">${count(state)}</strong></li>`).join('')}</ul>
  </section>`;
}

function buildCompositionBlock(kind, summary, format) {
  if (!summary) return '';
  const title = kind === 'price' ? 'Known price by part group' : 'Known weight by part group';
  const segments = summary.segments.map((segment, index) => {
    const share = summary.known > 0 ? segment.value / summary.known : 0;
    return { ...segment, index: index + 1, share };
  });
  return `<figure class="build-composition" data-build-composition="${kind}"><figcaption>${escapeHtml(title)}</figcaption>
    <div class="composition-bar" aria-hidden="true">${segments.map((segment) => `<span class="composition-segment" data-group="${escapeAttr(segment.id)}" data-series="${segment.index}" style="flex-grow:${segment.value}"${segment.value > 0 ? '' : ' hidden'}></span>`).join('')}</div>
    <ul class="composition-legend">${segments.map((segment) => `<li data-group="${escapeAttr(segment.id)}" data-series="${segment.index}"><span class="composition-swatch" aria-hidden="true"></span><span data-composition-label>${escapeHtml(segment.label)}</span><strong data-composition-value>${segment.value > 0 ? escapeHtml(segment.high > segment.value ? `${format(segment.value)}–${format(segment.high)}` : format(segment.value)) : '—'}</strong><small data-composition-unknown${segment.unknown ? '' : ' hidden'}>${segment.unknown} unknown</small></li>`).join('')}</ul>
  </figure>`;
}

function builderBottomBracketKey(value) {
  const text = String(value || '').toLowerCase();
  const shells = [/(?:bb86|pf86)/.test(text) ? 'bb86' : null, /bb92/.test(text) ? 'bb92' : null, /t47/.test(text) ? 't47' : null, /(?:bsa|english)/.test(text) ? 'bsa-68' : null].filter(Boolean);
  if (shells.length > 1) return null;
  if (text.includes('t47')) return 't47';
  if (text.includes('bb86') || text.includes('pf86')) return 'bb86';
  if (text.includes('bsa') || text.includes('english')) return 'bsa-68';
  return text.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function builderPriceBounds(price) {
  if (!price) return { low: null, high: null };
  const low = price.amount_cny ?? price.low_cny ?? null;
  const high = price.amount_cny ?? price.high_cny ?? low;
  return { low, high };
}

function builderConditionalPriceNote(price) {
  const condition = price.price_basis === 'first_order' ? 'First-order offer'
    : price.price_basis === 'subsidy' ? 'Subsidy offer'
      : 'Coupon or selected-offer eligibility';
  return `Conditional price; enter your eligible checkout quote. ${condition} · ${formatPrice(price)} · ${price.observed_at}`;
}

/** Reference, converted, historical and conflicting prices stay visible for planning; they are not purchase inputs. */
function builderReferencePriceNote(price) {
  const evidence = priceEvidence(price);
  const label = evidence.historical ? 'Historical listing' : evidence.conflict ? 'Conflicting official prices'
    : isReferenceConversionPrice(price) ? 'Converted reference' : /range/.test(price.price_type ?? '') ? 'Reference range' : 'Reference price';
  // A symbol keeps "US$1,099" unambiguous after interface languages reformat the number.
  const symbol = { USD: 'US$', EUR: '€', GBP: '£' }[price.original_currency] ?? `${price.original_currency} `;
  const original = price.original_amount && price.original_currency && price.original_currency !== 'CNY'
    ? ` (${symbol}${Number(price.original_amount).toLocaleString('en-US')})` : '';
  return `Reference kept for planning, not a purchase quote; enter the exact purchase price. ${label} · ${formatPrice(price)}${original} · ${price.observed_at}`;
}

function builderCandidatePrice(price) {
  if (priceEvidence(price).conditional) return {low:null, high:null, note:builderConditionalPriceNote(price)};
  const evidence = priceEvidence(price);
  if (evidence.historical || evidence.starting || evidence.partial || (evidence.reference && !isReferenceConversionPrice(price))) return {
    low: null, high: null, note: 'Reference or incomplete purchase price excluded; enter the exact purchase quote.'
  };
  if (isReferenceConversionPrice(price)) {
    return {
      low: null,
      high: null,
      note: 'Converted reference price excluded; enter the exact purchase price.'
    };
  }
  if (price?.price_type === 'official-conflict') {
    return {
      low: null,
      high: null,
      note: 'Conflicting official prices excluded; enter the exact purchase price.'
    };
  }
  const bounds = builderPriceBounds(price);
  return {
    ...bounds,
    note: bounds.low === null ? 'Exact purchase price needed.' : ''
  };
}

function builderBases(ctx) {
  const published = ctx.products.map((product) => {
    const isComplete = product.variant.kind === 'complete-bike';
    const weight = publishedWeightFilter(product);
    const price = priceEvidence(product.latestPrice);
    const needsQuote = Boolean(product.latestPrice) && !price.purchaseEligible;
    return {
      id: product.variant.id,
      name: `${product.brand.name} ${product.variant.name}`,
      url: url(ctx.base, `/models/${product.variant.id}/`),
      kind: product.variant.kind,
      stage: 'published',
      category: categoryFamily(product.platform.category),
      priceLow: needsQuote ? null : isComplete ? product.allInPrice.low : product.allInPrice.frameLow,
      priceHigh: needsQuote ? null : isComplete ? product.allInPrice.high : product.allInPrice.frameHigh ?? product.allInPrice.frameLow,
      priceNote: price.conditional ? builderConditionalPriceNote(product.latestPrice) : price.starting ? 'Starting price; enter the exact selected-package purchase quote.' : price.partial ? translate(product.latestPrice.planner_quote_note ?? 'Reference or incomplete purchase price excluded; enter the exact purchase quote.', ctx.locale) : needsQuote ? translate(builderReferencePriceNote(product.latestPrice), ctx.locale) : '',
      baseWeightG: weight.grams,
      weightBasis: isComplete
        ? product.variant.claimed_complete_weight_basis ?? 'complete-bike weight basis not recorded'
        : builderFrameWeightBasis(product, weight.grams),
      bottomBracket: bottomBracket(product),
      bottomBracketKey: builderBottomBracketKey(bottomBracket(product)),
      tireClearanceMm: maxClearance(product.platform, product.variant.drivetrain?.layout) ?? null,
      tireClearanceLabel: clearanceLabel(product.platform, product.variant.drivetrain?.layout),
      tireClearanceByDrivetrain: product.platform.tire_clearance?.drivetrain_limits_mm ?? null,
      tireClearanceNote: [product.platform.tire_clearance?.note ?? '', clearanceSetupHint(product.platform), ...clearanceFieldReports(product).map(fieldReportLine)].filter(Boolean).map((line) => translate(line, ctx.locale)).join(' '),
      tireClearanceStatus: product.platform.tire_clearance?.limits_status ?? '',
      drivetrainCompatibility: product.platform.frame.drivetrain_compatibility ?? null,
      drivetrainLayout: isComplete ? product.variant.drivetrain?.layout ?? null : null,
      included: isComplete ? ['complete bike package'] : product.variant.included ?? [],
      drivetrain: isComplete ? drivetrainLabel(ctx, product) : '',
    };
  });
  const candidates = joinCatalogCandidates(ctx.data)
    .filter((entry) => entry.kind && entry.builderEligible && (entry.kind !== 'frameset' || candidateFrameEstimateAllowed(entry)))
    .map((entry) => {
      const facts = entry.candidate.facts ?? {};
      const { low, high, note } = builderCandidatePrice(entry.candidate.comparison_eligibility?.price === false ? null : entry.price);
      const isComplete = entry.kind === 'complete-bike';
      return {
        id: entry.id,
        name: `${entry.candidate.name} · research stage`,
        url: url(ctx.base, `/models/${entry.candidate.id}/`),
        kind: entry.kind,
        stage: 'candidate',
        category: categoryFamily(entry.category),
        priceLow: low,
        priceHigh: high,
        priceNote: note,
        baseWeightG: isComplete ? candidateCompleteWeight(entry) : candidateFrameWeight(entry),
        weightBasis: isComplete ? facts.complete_weight_basis ?? 'complete-bike weight basis not recorded' : facts.frame_weight_basis ?? 'frameset package weight unknown',
        bottomBracket: facts.bottom_bracket ?? '',
        bottomBracketKey: facts.bottom_bracket_standard?.status === 'conflicting' ? null : facts.bottom_bracket_standard?.key ?? builderBottomBracketKey(facts.bottom_bracket),
        bottomBracketStatus: facts.bottom_bracket_standard?.status ?? '',
        tireClearanceMm: candidateTireClearance(entry).fitted ? null : facts.tire_clearance_mm ?? null,
        tireClearanceNote: facts.tire_clearance_basis ?? '',
        tireClearanceLabel: candidateTireClearance(entry).value === '—' ? null : candidateTireClearance(entry).value,
        tireClearanceByDrivetrain: facts.tire_clearance_drivetrain_limits_mm ?? null,
        included: isComplete ? ['complete bike package'] : [],
        forkCaliperNote: entry.candidate.fork_caliper_evidence?.note ?? '',
        drivetrainCompatibility: entry.candidate.drivetrain_compatibility ?? null,
        drivetrain: isComplete ? facts.drivetrain ?? '' : '',
      };
    });
  return [...published, ...candidates].sort((left, right) => {
    if (left.stage !== right.stage) return left.stage === 'published' ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
}

function builderParts(ctx) {
  const sources = new Map(ctx.data.sources.map((source) => [source.id, source]));
  const fileParts = ctx.data.buildParts.map((part) => {
    const primarySource = sources.get(part.price_observation?.source_id)
      ?? sources.get(part.weight?.source_id)
      ?? sources.get(part.source_ids?.[0]);
    return {
      id: part.id,
      maker: part.maker,
      name: part.name,
      slot: part.slot,
      covers: part.covers ?? [],
      default: part.default === true,
      priceCny: part.price_observation?.amount_cny ?? null,
      priceDate: part.price_observation?.observed_at ?? null,
      priceBasis: part.price_observation?.package_basis ?? '',
      weightG: part.weight?.status === 'known' ? part.weight.grams : null,
      weightBasis: part.weight?.basis ?? 'Weight unknown',
      compatibility: part.compatibility ?? {},
      includedComponents: part.included_components ?? [],
      note: part.note ?? '',
      source: primarySource ? { title: primarySource.title, url: primarySource.url ?? '' } : null,
    };
  });
  // Carbon-wheel reference records are planner wheel options. Their official
  // direct prices are foreign-currency listings, so the China price stays open.
  const wheelsetParts = (ctx.data.wheelsets ?? []).map((wheelset) => {
    const source = sources.get(wheelset.source_ids[0]);
    const headline = wheelset.price_observations[0];
    return {
      id: wheelset.id,
      maker: wheelset.maker,
      name: `${wheelset.name} wheelset`,
      slot: 'wheelset',
      covers: [],
      default: false,
      priceCny: null,
      priceDate: null,
      priceBasis: '',
      weightG: wheelset.weight.grams,
      weightBasis: `${sentenceLabel(wheelset.weight.claim_type)} weight claim. ${wheelset.weight.basis}`,
      compatibility: {
        axles: wheelset.compatibility.axles,
        rotor_mount: wheelset.compatibility.rotor_mount,
        freehubs: wheelset.compatibility.freehubs,
        tubeless_ready: wheelset.rim.tubeless_ready,
        internal_rim_width_mm: wheelset.rim.internal_width_mm
      },
      includedComponents: ['front wheel', 'rear wheel'],
      note: [
        `Official direct price ${wheelsetAmount(headline)} on ${headline.observed_at} is not a mainland China price; enter your purchase quote.`,
        wheelset.compatibility.rotor_mount ? '' : 'Rotor mount is not stated; confirm it before choosing rotors.'
      ].filter(Boolean).join(' '),
      source: source ? { title: source.title, url: source.url ?? '' } : null,
    };
  });
  return [...fileParts, ...wheelsetParts];
}

function builderPartOptions(parts, slot, included = false) {
  const matching = parts.filter((part) => part.slot === slot);
  return [
    `<option value="included"${included ? ' selected' : ' hidden disabled'}>Keep included bike part</option>`,
    '<option value="custom">Custom / enter values</option>',
    ...matching.map((part) => `<option value="${escapeAttr(part.id)}"${part.default && !included ? ' selected' : ''}>${escapeHtml(`${part.maker} ${part.name}`)}</option>`)
  ].join('');
}

function builderSlotRow(ctx, parts, slot, view) {
  const [label, help] = buildSlotCopy[slot];
  return `<section class="builder-part-row${view.covered ? ' is-covered' : view.included ? ' is-included' : ''}" id="build-slot-${escapeAttr(slot)}" tabindex="-1" data-build-slot="${escapeAttr(slot)}">
    <div class="builder-part-label"><h2>${escapeHtml(label)}</h2><p>${escapeHtml(help)}</p></div>
    <div class="builder-part-control"><label><span class="sr-only">${escapeHtml(label)}</span><select data-build-part-select${view.covered ? ' disabled' : ''}>${builderPartOptions(parts, slot, view.included)}</select></label><div class="builder-custom-values" data-build-custom-values${view.customHidden ? ' hidden' : ''}><label data-build-custom-price-field${view.priceHidden ? ' hidden' : ''}><span><span data-build-price-label>Price</span> <span class="builder-currency-code" data-build-price-currency>CNY</span></span><input type="number" min="0" max="200000" step="any" inputmode="decimal" data-build-custom-price></label><label data-build-custom-weight-field${view.weightHidden ? ' hidden' : ''}>New weight g<input type="number" min="0" max="20000" step="1" inputmode="numeric" data-build-custom-weight></label><label data-build-removed-weight-field hidden>Removed weight g<input type="number" min="0" max="20000" step="1" inputmode="numeric" data-build-removed-weight></label></div></div>
    <div class="builder-part-facts"><strong data-build-part-price>${escapeHtml(view.price)}</strong><span data-build-part-weight>${escapeHtml(view.weight)}</span><small data-build-part-basis>${escapeHtml(view.basis)}</small><a href="${escapeAttr(view.source?.url || url(ctx.base, '/methodology/'))}" data-build-part-source${view.source?.url ? ` title="${escapeAttr(view.source.title || 'Source')}"` : ' hidden'} rel="noreferrer">Source</a></div>
    <p class="builder-covered-note" data-build-covered-note${view.covered ? '' : ' hidden'}>${escapeHtml(view.coveredNote)}</p>
  </section>`;
}

export function renderBikeBuilder(ctx) {
  const bases = builderBases(ctx);
  const parts = builderParts(ctx);
  const builderDescription = 'Configure a China-market frameset or complete bike with sourced components and transparent price, weight, package and compatibility totals.';
  const initial = initialBuildPresentation({ slots: buildSlotIds, bases, parts });
  const initialBase = initial?.base;
  const publishedBases = bases.filter((base) => base.stage === 'published');
  const baseOptions = `<option value="" disabled>Choose an exact starting point</option><optgroup label="Published catalog">${publishedBases.map((base) => `<option value="${escapeAttr(base.id)}"${base.id === initialBase?.id ? ' selected' : ''}>${escapeHtml(base.name)}</option>`).join('')}</optgroup>`;
  // Recorded prices stay yuan; the dated ECB snapshot converts them only for planning in another currency.
  const rateSnapshot = latestExchangeRates(ctx.data);
  const rateSource = ctx.data.sources.find((source) => source.id === rateSnapshot?.source_id);
  const rates = rateSnapshot ? { id: rateSnapshot.id, date: rateSnapshot.rate_date, perEur: rateSnapshot.per_eur } : null;
  const payload = { schemaVersion: 2, slots: buildSlotIds, bases, parts, rates };
  const currencyNote = rates ? `<p class="builder-currency-note" data-build-currency-note hidden><span>Amounts keep the currency they were recorded or entered in; ≈ marks a planning conversion. Converted China prices exclude shipping, import duty and tax and are not delivered prices.</span> <span>${rateSource?.url ? `<a href="${escapeAttr(rateSource.url)}" rel="noreferrer">ECB reference rate</a>` : 'ECB reference rate'} <time datetime="${escapeAttr(rates.date)}">${escapeHtml(rates.date)}</time></span></p>` : '';
  const originalNotes = ctx.locale === 'de' ? '<p class="locale-evidence-note">Originale Quellentitel sowie detaillierte Paket-, Preis- und Messnotizen bleiben in ihrer Ausgangssprache.</p>' : '';
  const body = `<section class="builder-intro"><div class="page">${breadcrumbs(ctx, 'Build planner')}<h1>Configure a bike</h1><p>Start from an exact frameset or complete bike. Totals count packages once and keep every unresolved price or weight visible.</p>${originalNotes}<p class="builder-preview-note" id="builder-preview-note"><span class="builder-preview-status" data-build-preview-status><strong data-build-static-label>Static default preview</strong><strong data-build-ready-label aria-hidden="true">Editing ready</strong></span><span>Editing, shared links and saved drafts require JavaScript to finish loading.</span></p></div></section>
  <fieldset class="builder-page page" data-bike-builder disabled aria-describedby="builder-preview-note"><legend class="sr-only">Bike configurator</legend>
    <div class="builder-workbench">
      <section class="builder-frame-row"><div class="builder-base-control"><label for="builder-base"><span>Starting point</span><select id="builder-base" data-build-base>${baseOptions}</select></label><p class="builder-starting-point-warning" data-build-starting-point-warning role="status" aria-live="polite" hidden></p><dl class="builder-base-facts" data-build-base-facts>${initialBase ? buildBaseFactRows(initialBase).map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('') : '<div><dd>No catalog base is currently available.</dd></div>'}</dl><div class="builder-base-custom" data-build-base-custom${initial?.isComplete && initialBase?.priceLow != null && initialBase?.baseWeightG != null ? ' hidden' : ''}><label data-build-base-price-field${initialBase?.priceLow != null ? ' hidden' : ''}><span>Base price <span class="builder-currency-code" data-build-base-price-currency>CNY</span></span><input type="number" min="0" max="1000000" step="any" inputmode="decimal" data-build-base-price aria-describedby="builder-base-price-help"><small id="builder-base-price-help">No purchase-ready price is recorded for this exact base. Enter the price you were quoted; the price basis above is for planning only.</small></label><label data-build-base-weight-field${initialBase?.baseWeightG != null ? ' hidden' : ''}>${initial?.isComplete ? 'Base bike weight g' : 'Frame-only weight g'}<input type="number" min="0" max="30000" step="1" inputmode="numeric" data-build-base-weight></label><label class="builder-package-weight" data-build-package-weight-field${initial?.isComplete ? ' hidden' : ''}><span>Fork + remaining frame-package weight (g)</span><input type="number" min="0" step="any" placeholder="Unknown" data-build-package-weight aria-label="Fork and remaining frame-package weight in grams"><small>Enter the fork, seatpost and frame hardware not included in the recorded frame weight. Do not count parts already weighed below.</small></label></div></div><a data-build-base-link href="${initialBase ? initialBase.url : url(ctx.base, '/')}">Base details</a></section>
      ${buildMap(initial)}
      <div class="builder-parts" role="group" aria-label="Required build parts">${buildSlotIds.map((slot) => builderSlotRow(ctx, parts, slot, initial?.rows.get(slot) ?? { customHidden: true, priceHidden: true, weightHidden: true, price: '—', weight: '—', basis: '', coveredNote: '' })).join('')}</div>
    </div>
    <aside class="builder-summary" aria-labelledby="builder-summary-title"><span class="builder-kicker" data-build-summary-kicker>${initial?.isComplete ? 'Purchase + upgrades' : 'Current build'}</span><h2 id="builder-summary-title" data-build-name>${escapeHtml(initialBase?.name.replace(/ · research stage$/, '') ?? 'Build total')}</h2><label class="builder-currency"><span>Currency</span><select data-build-currency aria-describedby="builder-currency-help">${PRICE_CURRENCIES.map((code) => `<option value="${code}"${code === 'CNY' ? ' selected' : ''}>${code}</option>`).join('')}</select></label><small class="builder-currency-help" id="builder-currency-help">New amounts use this currency; entered amounts keep their own.</small><dl><div><dt data-build-total-label>${initial?.isComplete ? 'Purchase + upgrades' : 'Full build price'}</dt><dd data-build-total-price>${escapeHtml(initial?.price ?? '—')}</dd></div><div><dt data-build-weight-label>${initial?.isComplete ? 'Projected weight' : 'Known weight'}</dt><dd data-build-total-weight>${escapeHtml(initial?.weight ?? '—')}</dd></div></dl>${currencyNote}<div class="build-compositions" data-build-compositions>${buildCompositionBlock('price', initial?.composition.price, formatBuildYuan)}${buildCompositionBlock('weight', initial?.composition.weight, formatBuildWeight)}</div><p data-build-completeness aria-live="polite">${escapeHtml(initial?.completeness ?? '')}</p><div class="build-todo" data-build-todo hidden><p data-build-todo-price><strong>Prices to enter</strong></p><p data-build-todo-weight><strong>Weights to enter</strong></p></div><div data-build-compatibility aria-live="polite"${initial?.conflicts.length ? ' class="has-conflicts"' : ''}>${initial?.conflicts.length ? `<strong>Check compatibility</strong><ul>${initial.conflicts.map(message => `<li>${escapeHtml(message)}</li>`).join('')}</ul>` : '<p>No conflict in the recorded checks.</p>'}</div><button class="secondary-button" type="button" data-build-copy>Copy build link</button><button class="text-button" type="button" data-build-reset>Reset parts</button><small>Compatibility checks cover only recorded standards. Confirm every part, hose, axle, mount and included fastener with the seller or mechanic.</small></aside>
    <script type="application/json" id="build-configurator-data">${safeJson(payload)}</script>
  </fieldset>`;
  return page(ctx, {
    title: 'Bike build cost and weight calculator',
    description: builderDescription,
    path: '/build/',
    current: 'builder',
    structuredData: webApplicationStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: '/build/',
      name: 'China bike configurator',
      description: builderDescription
    }),
    body,
  });
}

function groupsetHeadlinePrices(groupset) {
  return (groupset.price_observations ?? []).filter((observation) => observation.headline !== false);
}

// Exact package prices: one package keeps its amount; several packages show
// "from" the lowest with that package named, never a range across packages.
function groupsetPriceLabel(groupset) {
  const observations = groupsetHeadlinePrices(groupset).filter((observation) => observation.currency === 'CNY');
  if (!observations.length) return '';
  const format = (amount) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(amount);
  const packages = new Set(observations.map((observation) => observation.package_label ?? observation.option_label_zh ?? ''));
  const amounts = observations.map((observation) => observation.amount);
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  if (packages.size > 1) return `from ¥${format(low)}`;
  return low === high ? `¥${format(low)}` : `¥${format(low)}–${format(high)}`;
}

function groupsetSetupLabel(groupset) {
  if (/semi-wireless/i.test(groupset.architecture)) return 'Semi-wireless';
  if (/fully wireless/i.test(groupset.architecture)) return 'Fully wireless';
  if (/wired/i.test(groupset.architecture)) return 'Wired';
  return 'Electronic';
}

function groupsetPriceSummary(groupset) {
  const observations = groupsetHeadlinePrices(groupset).filter((observation) => observation.currency === 'CNY');
  if (!observations.length) return '';
  const lowest = [...observations].sort((a, b) => a.amount - b.amount)[0];
  const taobao = observations.every((observation) => /Taobao/i.test(observation.market));
  const label = taobao
    ? `Taobao option${observations.length === 1 ? '' : 's'}`
    : `Dealer observation${observations.length === 1 ? '' : 's'}`;
  const dates = [...new Set(observations.map((observation) => observation.observed_at))].sort();
  return [lowest.package_label ?? '', label, dates.at(-1)].filter(Boolean).join(' · ');
}

// The latest official direct-store price, in its own currency, beside the China price.
function groupsetOfficialPrice(groupset) {
  const official = (groupset.price_observations ?? []).filter((observation) => observation.official_store && observation.currency !== 'CNY')
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at) || a.amount - b.amount);
  if (!official.length) return '';
  const date = official[0].observed_at;
  const sameDay = official.filter((observation) => observation.observed_at === date);
  const lowest = [...sameDay].sort((x, y) => x.amount - y.amount)[0];
  const symbol = { EUR: '€', USD: 'US$', GBP: '£' }[official[0].currency] ?? `${official[0].currency} `;
  // A "from" price names the package it belongs to, because the store's kits differ.
  return [`${sameDay.length > 1 ? 'from ' : ''}${symbol}${new Intl.NumberFormat('en-US').format(lowest.amount)} official store`, sameDay.length > 1 ? lowest.package_label : '', date].filter(Boolean).join(' · ');
}

function observationAmount(observation) {
  const digits = Number.isInteger(observation.amount) ? 0 : 2;
  const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(observation.amount);
  return observation.currency === 'CNY' ? `¥${amount}` : `${observation.currency} ${amount}`;
}

function groupsetDiscipline(groupset) {
  const text = `${groupset.name} ${groupset.use_case}`.toLowerCase();
  if (text.includes('gravel')) return text.includes('all-road') ? 'Gravel / all-road' : 'Gravel';
  if (text.includes('all-road')) return 'Road / all-road';
  return 'Road';
}

function groupsetImageHtml(ctx, groupset, sourcesById) {
  const image = groupset.image;
  if (!image) return '';
  const source = sourcesById.get(image.source_id);
  const local = Boolean(image.local_path);
  const imageSource = local ? url(ctx.base, image.local_path) : image.remote_url;
  const srcset = local && image.variants?.length
    ? ` srcset="${escapeAttr(image.variants.map((variant) => `${url(ctx.base, variant.url)} ${variant.width}w`).join(', '))}" sizes="(max-width: 720px) 120px, 156px"`
    : '';
  const visual = `<img src="${escapeAttr(imageSource)}"${srcset} alt="${escapeAttr(image.alt)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-product-image>`;
  const linked = source?.url
    ? `<a href="${escapeAttr(source.url)}" rel="noreferrer" aria-label="View the official ${escapeAttr(image.credit)} product page">${visual}</a>`
    : visual;
  return `<span class="product-image groupset-image">${linked}</span>`;
}

function groupsetSourceLinks(sourceIds, sourcesById) {
  return sourceIds.map((id) => sourcesById.get(id)).filter(Boolean).map((source) => source.url
    ? `<a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.title)}</a>`
    : `<span>${escapeHtml(source.title)}</span>`).join('');
}

function groupsetDetailPanel(groupset, sourcesById, storeLinks = '') {
  const priceRecords = (groupset.price_observations ?? []).length
    ? `<section><h3>Captured packages</h3><div class="price-records">${groupset.price_observations.map((observation) => `<div><strong>${escapeHtml(observation.option_label_zh ?? sentenceLabel(observation.price_type))} · ${escapeHtml(observationAmount(observation))}</strong><span>${escapeHtml(`${observation.market} · ${observation.observed_at} · ${sentenceLabel(observation.price_type)}`)}</span><p>${escapeHtml(observation.conditions)}</p></div>`).join('')}</div></section>`
    : '';
  const imageNote = groupset.image
    ? `<span class="groupset-image-credit">Image: ${escapeHtml(groupset.image.credit)} · ${escapeHtml(groupset.image.subject_accuracy === 'featured-variant' ? `${groupset.image.featured_variant} shown` : 'exact family')}</span>`
    : '';
  return `<details class="groupset-row-details"><summary>Details</summary><div class="groupset-row-details-body"><p class="groupset-use-case">${escapeHtml(groupset.use_case)}</p><div class="groupset-detail-grid"><section><h3>Fit</h3><dl><div><dt>Freehub</dt><dd>${escapeHtml(groupset.compatibility.freehub)}</dd></div><div><dt>Hanger</dt><dd>${escapeHtml(groupset.compatibility.hanger)}</dd></div><div><dt>Frame</dt><dd>${escapeHtml(groupset.compatibility.frame)}</dd></div><div><dt>Brake fluid</dt><dd>${escapeHtml(groupset.compatibility.brake_fluid)}</dd></div></dl></section><section><h3>Power & controls</h3><dl><div><dt>Architecture</dt><dd>${escapeHtml(groupset.architecture)}</dd></div><div><dt>Battery</dt><dd>${escapeHtml(groupset.battery)}</dd></div><div><dt>Controls</dt><dd>${escapeHtml(groupset.controls_and_app)}</dd></div></dl></section><section><h3>Package & weight</h3><dl><div><dt>Package</dt><dd>${escapeHtml(groupset.package_summary)}</dd></div><div><dt>Weight</dt><dd>${escapeHtml(groupset.weight.note)}</dd></div></dl></section></div><div class="groupset-detail-lower">${priceRecords}${storeLinks ? `<section><h3>Where to buy</h3>${storeLinks}</section>` : ''}<section><h3>Confirm before buying</h3><ul>${groupset.caveats.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section></div><div class="groupset-source-line"><strong>Sources</strong><span>${groupsetSourceLinks(groupset.source_ids, sourcesById)}</span>${imageNote}</div></div></details>`;
}

function groupsetRows(ctx, groupset, sourcesById) {
  const maxRear = Number.isFinite(groupset.shifting.max_rear_sprocket_teeth)
    ? `Up to ${groupset.shifting.max_rear_sprocket_teeth}T rear`
    : '';
  const price = groupsetPriceLabel(groupset);
  const image = groupsetImageHtml(ctx, groupset, sourcesById);
  return `<tbody class="groupset-entry" id="${escapeAttr(groupset.id)}" data-groupset-entry><tr class="groupset-summary-row">
    <th scope="row"><div class="groupset-identity${image ? ' has-image' : ''}">${image}<span class="groupset-name"><strong>${escapeHtml(groupset.name)}</strong><span>${escapeHtml(groupset.maker)}</span></span></div></th>
    <td data-label="Use" data-column="best"><strong>${escapeHtml(groupsetDiscipline(groupset))}</strong><span>${escapeHtml(groupset.positioning)}</span></td>
    <td data-label="Gearing" data-column="gearing"><strong>${escapeHtml(`${groupset.shifting.chainrings} · ${groupset.shifting.cassette_speeds}`)}</strong>${maxRear ? `<span>${escapeHtml(maxRear)}</span>` : ''}</td>
    <td data-label="Setup" data-column="setup"><strong>${escapeHtml(groupsetSetupLabel(groupset))}</strong><span>${escapeHtml(groupset.brake_options.join(' · '))}</span></td>
    <td data-label="Price" data-column="price">${price ? `<strong>${escapeHtml(price)}</strong><span>${escapeHtml(groupsetPriceSummary(groupset))}</span>` : ''}${groupsetOfficialPrice(groupset) ? `<span class="groupset-official-price">${escapeHtml(groupsetOfficialPrice(groupset))}</span>` : ''}${!price && !groupsetOfficialPrice(groupset) ? '<span class="groupset-no-price">No dated price</span>' : ''}</td>
  </tr><tr class="groupset-detail-row"><td colspan="5">${groupsetDetailPanel(groupset, sourcesById, shoppingLinksHtml(ctx.data, 'groupset', groupset.id))}</td></tr></tbody>`;
}

function adjacentPriceLabel(source) {
  const observations = (source.observations ?? []).filter((observation) => observation.normalized_package !== 'component');
  if (!observations.length) return '';
  const amounts = observations.map((observation) => observation.amount_cny);
  const format = (amount) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(amount);
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  // Different seller options are different packages: name the lowest, never span them.
  if (new Set(observations.map((observation) => observation.option_label_zh)).size > 1) return `from ¥${format(low)}`;
  return low === high ? `¥${format(low)}` : `¥${format(low)}–${format(high)}`;
}

function adjacentRows(source) {
  const system = source.adjacent_system;
  const price = adjacentPriceLabel(source);
  const records = (source.observations ?? []).map((observation) => `<div><strong>${escapeHtml(observation.option_label_zh)} · ${escapeHtml(formatCny(observation.amount_cny))}</strong><span>${escapeHtml(`${sentenceLabel(observation.normalized_package)} · ${source.observed_at}`)}</span><p>${escapeHtml(observation.configuration)}</p></div>`).join('');
  const sourceLink = source.url
    ? `<a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.title)}</a>`
    : `<span>${escapeHtml(source.title)}</span>`;
  return `<tbody class="groupset-entry groupset-entry-adjacent" id="adjacent-${escapeAttr(source.id)}" data-groupset-entry><tr class="groupset-summary-row">
    <th scope="row"><div class="groupset-identity"><span class="groupset-name"><strong>${escapeHtml(system.name)}</strong><span>${escapeHtml(system.discipline)}</span></span></div></th>
    <td data-label="Use" data-column="best"><strong>${escapeHtml(system.discipline)}</strong><span>${escapeHtml(system.why_separate)}</span></td>
    <td data-label="Gearing" data-column="gearing"></td>
    <td data-label="Setup" data-column="setup"></td>
    <td data-label="Price" data-column="price">${price ? `<strong>${escapeHtml(price)}</strong><span>Taobao options · ${escapeHtml(source.observed_at)}</span>` : ''}</td>
  </tr><tr class="groupset-detail-row"><td colspan="5"><details class="groupset-row-details"><summary>Details</summary><div class="groupset-row-details-body"><div class="groupset-detail-lower"><section><h3>Captured packages</h3><div class="price-records">${records}</div></section><section><h3>Package boundary</h3><p>${escapeHtml(system.why_separate)}</p><p>${escapeHtml(source.notes)}</p></section></div><div class="groupset-source-line"><strong>Source</strong><span>${sourceLink}</span></div></div></details></td></tr></tbody>`;
}

export function renderElectronicGroupsets(ctx) {
  const groupsetDescription = 'Road, gravel, MTB and TT electronic shifting compared in one place.';
  const groupsets = ctx.data.groupsets ?? [];
  const adjacentSources = ctx.data.sources.filter((source) => source.adjacent_system);
  const sourcesById = new Map(ctx.data.sources.map((source) => [source.id, source]));
  const preferredOrder = [
    'shimano-105-r7170',
    'shimano-grx-rx825',
    'shimano-grx-rx717-rx827',
    'sram-rival-axs-e1',
    'sram-xplr-apex-d1-rival-e1',
    'wheeltop-eds-tx',
    'wheeltop-eds-gex',
    'ltwoo-erx-er9',
    'ltwoo-egr',
    'magene-qed-pes',
    'shimano-road-di2-r8170-r9270'
  ];
  const orderOf = (groupset) => {
    const index = preferredOrder.indexOf(groupset.id);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const ordered = [...groupsets].sort((a, b) => orderOf(a) - orderOf(b) || a.name.localeCompare(b.name));
  const rows = [
    ...ordered.map((groupset) => groupsetRows(ctx, groupset, sourcesById)),
    ...adjacentSources.map(adjacentRows)
  ].join('');
  const originalNotes = ctx.locale === 'de' ? '<p class="locale-evidence-note">Originale Quellentitel sowie detaillierte Paket-, Preis- und Messnotizen bleiben in ihrer Ausgangssprache.</p>' : '';
  const html = `${originalNotes}<p class="groupset-table-note"><span>${ordered.length + adjacentSources.length} systems · reviewed ${escapeHtml(latestDate([...ordered.map((groupset) => groupset.reviewed_at), ...ordered.map((groupset) => groupset.image?.reviewed_at)], '2026-08-25'))} · latest price ${escapeHtml(latestDate(ordered.flatMap((groupset) => (groupset.price_observations ?? []).map((observation) => observation.observed_at)), '2026-08-24'))}</span> Open a row for fit, batteries, package scope, weight evidence and sources.</p><div class="reference-table-wrap groupset-table-wrap"><table class="reference-table groupset-comparison"><caption class="sr-only">Electronic groupsets available in China</caption><thead><tr><th>System</th><th>Use</th><th>Gearing</th><th>Setup</th><th>Price</th></tr></thead>${rows}</table></div>
  <details class="reference-guide"><summary>How package labels and prices are normalized</summary><div><dl class="detail-list package-basis"><div><dt>Shift-only</dt><dd>Levers, derailleurs, battery, wires and charger.</dd></div><div><dt>Shift-brake</dt><dd>Shift-only plus calipers and hoses.</dd></div><div><dt>Partial groupset</dt><dd>Shift-brake plus only some of crank, cassette, chain or rotors.</dd></div><div><dt>Full groupset</dt><dd>An exact, itemized list of every included component.</dd></div><div><dt>OEM take-off</dt><dd>Removed or split from a complete bike; retail packaging and warranty may be absent.</dd></div></dl><p>Seller labels such as 小套, 中套 and 大套 are retained as option text, never treated as standard packages. Taobao observations are option-level screenshots rather than verified checkout totals.</p></div></details>`;
  return prosePage(ctx, {
    title: 'Electronic groupsets in China',
    desc: groupsetDescription,
    path: '/electronic-shifting/',
    current: 'groupsets',
    className: 'groupsets-prose',
    structuredData: collectionStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: '/electronic-shifting/',
      name: 'Electronic groupsets in China',
      description: groupsetDescription,
      items: [
        ...ordered.map((groupset) => ({ name: groupset.name })),
        ...adjacentSources.map((source) => ({ name: source.adjacent_system.name }))
      ]
    }),
    html
  });
}

const wheelsetUseLabels = { road: 'Road', gravel: 'Gravel' };
const wheelsetBeadLabels = { hooked: 'Hooked', hookless: 'Hookless', unknown: 'Bead not stated' };

function wheelsetAmount(observation) {
  const symbol = { USD: 'US$', CNY: '¥', EUR: '€' }[observation.currency] ?? `${observation.currency} `;
  return `${symbol}${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(observation.amount)}`;
}

function wheelsetDepth(rim) {
  const { front, rear } = rim.depth_mm;
  return front === rear ? `${front} mm` : `${front}/${rear} mm`;
}

function wheelsetGrams(weight) {
  const tolerance = Number.isFinite(weight.tolerance_g) ? ` ±${weight.tolerance_g} g` : Number.isFinite(weight.tolerance_pct) ? ` ±${weight.tolerance_pct}%` : '';
  return `${new Intl.NumberFormat('en-US').format(weight.grams)} g${tolerance}`;
}

function wheelsetLimit(limit) {
  if (!Number.isFinite(limit.kg)) return 'Limit not stated';
  return `${limit.kg} kg ${{ system: 'system limit', rider: 'rider limit', unspecified: 'limit, scope not stated' }[limit.scope]}`;
}

function wheelsetFreehubs(compatibility) {
  return compatibility.freehubs.map((id) => wheelsetFreehubLabels[id]).join(' · ');
}

function wheelsetRotorAxle(compatibility) {
  const rotor = { 'center-lock': 'Center Lock', '6-bolt': '6-bolt' }[compatibility.rotor_mount] ?? 'Rotor mount not stated';
  return `${rotor} · ${compatibility.axles.join(' / ')} mm`;
}

// A reviewed exact-model photo; unavailable photos are omitted without a placeholder.
// A remote maker photo loads from the maker's site without sending this page's address.
const wheelsetImageSrc = (ctx, image) => image?.local_path ? url(ctx.base, image.local_path) : image?.remote_url ?? '';
function wheelsetImageHtml(ctx, wheelset, sourcesById) {
  const image = wheelset.image;
  if (!wheelsetImageSrc(ctx, image)) return '';
  const source = sourcesById.get(image.source_id);
  const srcset = image.local_path && image.variants?.length ? ` srcset="${escapeAttr(image.variants.map((variant) => `${url(ctx.base, variant.url)} ${variant.width}w`).join(', '))}" sizes="(max-width: 720px) 120px, 156px"` : '';
  const remote = image.local_path ? '' : ' referrerpolicy="no-referrer"';
  const visual = `<img src="${escapeAttr(wheelsetImageSrc(ctx, image))}"${srcset} alt="${escapeAttr(image.alt)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async"${remote} data-product-image>`;
  const linked = source?.url ? `<a href="${escapeAttr(source.url)}" rel="noreferrer" aria-label="View the official ${escapeAttr(`${wheelset.maker} ${wheelset.name}`)} product page">${visual}</a>` : visual;
  return `<span class="product-image groupset-image wheelset-image">${linked}</span>`;
}

function wheelsetRows(ctx, wheelset, sourcesById, videos = [], rates = null) {
  const { rim, compatibility } = wheelset;
  const headline = wheelset.price_observations[0];
  const pressure = Number.isFinite(wheelset.max_pressure.psi) ? `${wheelset.max_pressure.psi} psi maximum. ${wheelset.max_pressure.note}` : wheelset.max_pressure.note;
  const credit = wheelsetImageSrc(ctx, wheelset.image) ? `<span class="groupset-image-credit">Image: ${escapeHtml(wheelset.image.credit)}</span>` : '';
  // A recheck with the same amount, terms and store merges into one entry listing every observation date.
  const observationGroups = new Map();
  for (const observation of wheelset.price_observations) {
    const key = [observation.amount, observation.currency, observation.market, observation.price_type, observation.conditions].join('|');
    if (!observationGroups.has(key)) observationGroups.set(key, { ...observation, dates: [] });
    observationGroups.get(key).dates.push(observation.observed_at);
  }
  const observations = [...observationGroups.values()].map((observation) => `<div><strong>${escapeHtml(wheelsetAmount(observation))}</strong><span>${escapeHtml(`${observation.market} · ${observation.dates.join(', ')}${/-sale$/.test(observation.price_type) ? ' · Sale price' : ''}`)}</span><p>${escapeHtml(observation.conditions)}</p></div>`).join('');
  // Rechecks of one page keep separate dated records but list the page once.
  const sourceIds = [...new Map(wheelset.source_ids.map((id) => [sourcesById.get(id)?.url ?? id, id])).values()];
  // Independent review notes summarise third-party tests; each links its listed source.
  const reviews = wheelset.independent_evidence?.length ? `<section><h3>Independent reviews</h3><ul>${wheelset.independent_evidence.map((note) => {
    const source = sourcesById.get(note.source_id);
    return `<li>${escapeHtml(note.summary)}${source?.url ? ` <a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.publisher)}</a>` : ''}</li>`;
  }).join('')}</ul></section>` : '';
  const storeLinks = shoppingLinksHtml(ctx.data, 'wheelset', wheelset.id);
  const details = `<details class="groupset-row-details"><summary>Details</summary><div class="groupset-row-details-body"><div class="groupset-detail-grid"><section><h3>Rim and tires</h3><dl><div><dt>Bead</dt><dd>${escapeHtml(rim.bead_note)}</dd></div><div><dt>Outer width</dt><dd>${escapeHtml(rim.external_width_mm.front === rim.external_width_mm.rear ? `${rim.external_width_mm.front} mm` : `${rim.external_width_mm.front} mm front / ${rim.external_width_mm.rear} mm rear`)}</dd></div><div><dt>Tires</dt><dd>${escapeHtml(rim.tire_range)}</dd></div><div><dt>Pressure</dt><dd>${escapeHtml(pressure)}</dd></div></dl></section><section><h3>Weight and limits</h3><dl><div><dt>Weight</dt><dd>${escapeHtml(`${wheelsetGrams(wheelset.weight)}. ${wheelset.weight.basis}`)}</dd></div><div><dt>Load limit</dt><dd>${escapeHtml(`${wheelsetLimit(wheelset.load_limit)}. ${wheelset.load_limit.note}`)}</dd></div><div><dt>Warranty</dt><dd>${escapeHtml(wheelset.warranty ?? 'Not stated')}</dd></div></dl></section><section><h3>Hub and spokes</h3><dl><div><dt>Hub</dt><dd>${escapeHtml(wheelset.hub)}</dd></div><div><dt>Spokes</dt><dd>${escapeHtml(`${sentenceLabel(wheelset.spokes.material)} · ${wheelset.spokes.summary}`)}</dd></div><div><dt>Freehubs</dt><dd>${escapeHtml(wheelsetFreehubs(compatibility))}</dd></div></dl></section></div><div class="groupset-detail-lower"><section><h3>Price observations</h3><div class="price-records">${observations}</div></section><section><h3>Confirm before buying</h3><ul>${wheelset.caveats.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>${reviews}${storeLinks ? `<section><h3>Where to buy</h3>${storeLinks}</section>` : ''}</div>${videos.length ? `<section class="wheelset-videos"><h3>Videos</h3><div class="video-list">${renderVideoEntries(videos, { article: true })}</div></section>` : ''}<p class="wheelset-planner-link"><a href="${url(ctx.base, `/build/?part-wheelset=${encodeURIComponent(wheelset.id)}`)}">Check fit in the Build planner</a></p><div class="groupset-source-line"><strong>Sources</strong><span>${groupsetSourceLinks(sourceIds, sourcesById)}</span>${credit}</div></div></details>`;
  // Sort keys: price converted with the dated ECB snapshot only to order rows; cells keep the original currency.
  const usd = rates ? convertPrice(headline.amount, headline.currency, 'USD', rates) : null;
  const sortData = ` data-use="${escapeAttr(wheelset.use)}" data-weight="${wheelset.weight.grams}" data-depth="${Math.max(rim.depth_mm.front, rim.depth_mm.rear)}" data-inner="${rim.internal_width_mm}"${Number.isFinite(usd) ? ` data-price-usd="${Math.round(usd)}"` : ''}`;
  return `<tbody class="groupset-entry" id="${escapeAttr(wheelset.id)}" data-wheelset-entry${sortData}><tr class="groupset-summary-row">
    <th scope="row"><div class="groupset-identity${wheelsetImageSrc(ctx, wheelset.image) ? ' has-image' : ''}">${wheelsetImageHtml(ctx, wheelset, sourcesById)}<span class="groupset-name"><strong>${escapeHtml(wheelset.name)}</strong><span>${escapeHtml(wheelset.maker)}</span></span></div></th>
    <td data-label="Use" data-column="best"><strong>${escapeHtml(wheelsetUseLabels[wheelset.use])}</strong><span>${escapeHtml(wheelset.positioning)}</span></td>
    <td data-label="Rim" data-column="rim"><strong>${escapeHtml(`${wheelsetDepth(rim)} · ${rim.internal_width_mm} mm inner`)}</strong><span>${escapeHtml(`${wheelsetBeadLabels[rim.bead]}${rim.tubeless_ready ? ' · tubeless ready' : ''}`)}</span></td>
    <td data-label="Weight" data-column="weight"><strong>${escapeHtml(`${new Intl.NumberFormat('en-US').format(wheelset.weight.grams)} g`)}</strong><span>${escapeHtml(wheelsetLimit(wheelset.load_limit))}</span></td>
    <td data-label="Fit" data-column="fit"><strong>${escapeHtml(wheelsetRotorAxle(compatibility))}</strong><span>${escapeHtml(wheelsetFreehubs(compatibility))}</span></td>
    <td data-label="Price" data-column="price"><strong>${escapeHtml(wheelsetAmount(headline))}</strong><span>${escapeHtml(`${headline.market} · ${headline.observed_at}`)}</span></td>
  </tr><tr class="groupset-detail-row"><td colspan="6">${details}</td></tr></tbody>`;
}

export function renderCarbonWheels(ctx) {
  const title = 'Chinese carbon wheelsets';
  const desc = 'Road and gravel disc wheelsets from Chinese brands, compared by rim, weight, limits, fit and dated price.';
  // Order by use, then by headline price only where currencies are comparable.
  const byPrice = (a, b) => {
    const [left, right] = [a.price_observations[0], b.price_observations[0]];
    return left.currency === right.currency ? left.amount - right.amount : 0;
  };
  const wheelsets = [...(ctx.data.wheelsets ?? [])].sort((a, b) => b.use.localeCompare(a.use) || byPrice(a, b) || `${a.maker} ${a.name}`.localeCompare(`${b.maker} ${b.name}`));
  const sourcesById = new Map(ctx.data.sources.map((source) => [source.id, source]));
  const videosFor = (wheelset) => ctx.data.videos
    .filter((video) => video.target?.wheelset_id === wheelset.id)
    .sort((a, b) => (a.published_at ?? '').localeCompare(b.published_at ?? ''));
  const reviewed = latestDate(wheelsets.map((wheelset) => wheelset.reviewed_at), '');
  const originalNotes = ctx.locale === 'zh-Hans'
    ? '<p class="locale-evidence-note">本页提供中文导航与规格标签；型号、来源标题及详细的规格、价格和限重备注保留原文。</p>'
    : ctx.locale === 'de' ? '<p class="locale-evidence-note">Originale Quellentitel sowie detaillierte Preis-, Gewichts- und Grenzwertnotizen bleiben in ihrer Ausgangssprache.</p>' : '';
  const rates = [...(ctx.data.exchangeRates ?? [])].sort((a, b) => b.rate_date.localeCompare(a.rate_date))[0] ?? null;
  // Filters, sort, view and photo size re-arrange the same rows; the table is the default.
  const toolbar = `<div class="wheels-toolbar" data-wheels-toolbar hidden><div class="segmented wheels-use" role="group" aria-label="Use"><button type="button" data-wheels-use="" aria-pressed="true">All</button><button type="button" data-wheels-use="road" aria-pressed="false">Road</button><button type="button" data-wheels-use="gravel" aria-pressed="false">Gravel</button></div><label class="sort-control wheels-sort"><span>Sort</span><select data-wheels-sort><option value="">Use, then price</option><option value="price">Price: low to high (US$ equivalent)</option><option value="weight">Lightest first</option><option value="depth">Deepest rim first</option><option value="inner">Widest inner rim first</option></select></label><div class="view-toggle" role="group" aria-label="Wheelset view"><button type="button" data-wheels-view="table" aria-pressed="true"><span class="view-icon view-icon-table" aria-hidden="true"></span>Table</button><button type="button" data-wheels-view="gallery" aria-pressed="false"><span class="view-icon view-icon-gallery" aria-hidden="true"></span>Gallery</button></div><div class="gallery-size" role="group" aria-label="Photo size" data-wheels-size-control hidden><button type="button" class="gallery-size-step" data-wheels-size-step="-1" aria-label="Smaller photos, more per row"><span aria-hidden="true">−</span></button><button type="button" class="gallery-size-step" data-wheels-size-step="1" aria-label="Larger photos, fewer per row"><span aria-hidden="true">+</span></button></div><p class="wheels-status" data-wheels-status role="status" aria-live="polite"></p></div>`;
  const html = `${originalNotes}<p class="groupset-table-note"><span>${wheelsets.length} wheelsets · reviewed ${escapeHtml(reviewed)}</span> Open a row for tire limits, pressure, hub, warranty, independent reviews, videos and sources.</p>${toolbar}<div class="reference-table-wrap groupset-table-wrap" data-wheels-view-root data-view="table"><table class="reference-table groupset-comparison wheelset-comparison"><caption class="sr-only">Chinese carbon wheelsets compared</caption><thead><tr><th>Wheelset</th><th>Use</th><th>Rim</th><th>Weight</th><th>Fit</th><th>Price</th></tr></thead>${wheelsets.map((wheelset) => wheelsetRows(ctx, wheelset, sourcesById, videosFor(wheelset), rates)).join('')}</table></div>
  <details class="reference-guide"><summary>How rim, limit and price fields are recorded</summary><div><dl class="detail-list package-basis"><div><dt>Weight</dt><dd>The maker's pair claim with its stated basis and tolerance.</dd></div><div><dt>Load limit</dt><dd>A system limit includes rider, bike and luggage when the maker says so; otherwise the scope is shown as published.</dd></div><div><dt>Not stated</dt><dd>The maker's page does not publish the value. It is not a negative finding.</dd></div><div><dt>Price</dt><dd>A dated official direct-store observation in its original currency. It is not a mainland China price; shipping, duties and tax follow the store's stated conditions. Price sorting converts other currencies to US dollars with the dated ECB rate only to order the rows.</dd></div></dl><p>Freehub and rotor fit for these wheelsets is checked in the Build planner. <a href="${url(ctx.base, '/build/')}">Open the Build planner</a></p></div></details>`;
  return prosePage(ctx, {
    title,
    desc,
    path: '/carbon-wheels/',
    current: 'wheels',
    className: 'groupsets-prose',
    structuredData: collectionStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: '/carbon-wheels/',
      name: title,
      description: desc,
      items: wheelsets.map((wheelset) => ({ name: `${wheelset.maker} ${wheelset.name}` }))
    }),
    html,
    modules: ['/assets/wheels.js']
  });
}

// Road tire reference (2026-11-01): one table of exact outer-tire lines with criteria-led
// starting points, row details and a dated coverage ledger. Tires never enter the bike catalog.
const tireUseLabels = { race: 'Race', 'all-round': 'All-round', endurance: 'Endurance', 'all-season': 'All-season', training: 'Training' };
const tireOriginLabels = { 'mainland-china': 'Mainland China', taiwan: 'Taiwan', international: 'International' };
const tireConstructionLabels = { 'tubeless-ready': 'Tubeless-ready', 'tube-type': 'Tube-type clincher', tubular: 'Tubular' };
const tireHooklessLabels = { approved: 'Hookless: check size and rim', 'not-approved': 'Not for hookless rims', 'not-stated': 'Hookless not stated' };
const tireAvailabilityLabels = { 'official-store': 'Official store', 'authorized-retail': 'Authorized retail', retail: 'Retail listings', 'not-found': 'Not found', unverified: 'Not verified' };
const tireRegionLabels = { cn: 'Mainland China', eu: 'Europe', na: 'North America', global: 'Global' };
const tirePackageLabels = { single: 'Per tire', pair: 'Per pair', unstated: 'Single or pair not stated' };
const tireDispositionLabels = { included: 'In comparison', excluded: 'Excluded', unresolved: 'Unresolved' };
const tireWeightBasisLabels = { official: 'Maker claim', 'seller claim': 'Seller claim', measured: 'Lab measured', 'community report': 'Owner-measured' };
const tireStanceLabels = { positive: 'Positive', mixed: 'Mixed', negative: 'Negative' };
const tireOwnerAspectLabels = { overall: 'Overall verdict', wet: 'Wet grip', grip: 'Grip, dry or not stated', speed: 'Speed feel', punctures: 'Puncture resistance', wear: 'Tread life', casing: 'Casing durability' };
const tireOwnerBandLabels = { favourable: 'Favourable', 'mostly-favourable': 'Mostly favourable', mixed: 'Mixed', 'mostly-unfavourable': 'Mostly unfavourable', unfavourable: 'Unfavourable' };
const tireOwnerDepthLabels = { limited: 'limited evidence', moderate: 'moderate evidence', larger: 'larger sample' };
const tireOwnerSetupLabels = { tubeless: 'tubeless', 'inner-tube': 'inner tube' };
const tireOwnersLabel = (n) => `${n} ${n === 1 ? 'owner' : 'owners'}`;
const tireOwnerRouteLabels = { xiaohongshu: 'Xiaohongshu posts', 'sigma-sports': 'Sigma Sports reviews', 'bike-components': 'bike-components reviews', 'brr-comments': 'BRR reader comments' };
const tireOwnerOutcomeLabels = { none: 'no eligible review', 'not-listed': 'not listed', blocked: 'access blocked', pending: 'pending' };
const tireOwnerStatusLines = { none: 'No eligible owner report found', blocked: 'Review sources blocked', pending: 'Xiaohongshu research pending' };
const tireWetKindLabels = { measured: 'Measured', official: 'Maker claim', 'seller claim': 'Seller claim', 'community report': 'Owner report' };
const tireImageKindLabels = { official: 'Maker photo', retailer: 'Retailer photo', 'public-post': 'Photo from an XHS post' };
const tireImageHostLabels = { official: 'Loaded from the maker’s website', retailer: 'Loaded from the retailer’s website', 'public-post': 'Loaded from the original XHS post' };

// An exact-model photo stays on its owner's server and loads lazily without sending this
// page's address; a failed load hides it (site.js), and a missing photo has no placeholder.
function tireImageTag(image, src, extra = '') {
  return `<img src="${escapeAttr(src)}" alt="${escapeAttr(image.alt)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-product-image${extra}>`;
}

// The row thumbnail is not a link, so a long table adds no extra tab stops; the detail
// photo carries the source link and credit.
function tireThumbHtml(tire) {
  const image = tire.image;
  if (!image) return '';
  return `<span class="product-image groupset-image tire-image">${tireImageTag(image, image.thumb_url ?? image.remote_url)}</span>`;
}

function tirePhotoHtml(tire, sourcesById) {
  const image = tire.image;
  if (!image) return '';
  const source = sourcesById.get(image.source_id);
  return `<figure class="tire-photo">${tireImageTag(image, image.remote_url)}<figcaption><strong>${escapeHtml(tireImageKindLabels[image.kind])}</strong> <span>${escapeHtml(image.credit)}</span> <span>${escapeHtml(tireImageHostLabels[image.kind])}</span><span class="tire-photo-shown">${escapeHtml(image.shown)}</span>${source?.url ? `<a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml('Original source')}</a>` : ''}</figcaption></figure>`;
}

function tireAmount(observation, { exact = false } = {}) {
  const symbol = { USD: 'US$', CNY: '¥', EUR: '€', GBP: '£', CAD: 'CA$', JPY: 'JP¥' }[observation.currency] ?? `${observation.currency} `;
  return `${symbol}${new Intl.NumberFormat('en-US', { minimumFractionDigits: exact && !Number.isInteger(observation.amount) ? 2 : 0, maximumFractionDigits: exact ? 2 : 0 }).format(observation.amount)}`;
}

function tireTestLine(test) {
  const parts = [];
  if (Number.isFinite(test.rr_w)) parts.push(`${test.rr_w} W at ${test.rr_psi} psi`);
  if (Number.isFinite(test.wet_grip)) parts.push(`wet grip ${test.wet_grip}`);
  if (Number.isFinite(test.puncture_tread)) parts.push(`tread puncture ${test.puncture_tread}`);
  return parts.join('; ');
}

function tirePressure(size) {
  if (!Number.isFinite(size.max_psi)) return 'Not stated';
  return `${size.max_psi} psi${Number.isFinite(size.max_bar) ? ` / ${size.max_bar} bar` : ''}`;
}

// Owner ratings (2026-11-03). The cell leads with the first rated aspect (overall verdict
// first) and its owner count; a tire that was never coded shows the quiet unknown dash.
function tireOwnerCell(summary, status) {
  if (!summary.coded) return '<td data-label="Owners" data-column="owners" data-unknown><strong>—</strong></td>';
  const lead = summary.rated[0];
  if (!lead) return `<td data-label="Owners" data-column="owners"><strong>${escapeHtml('Not rated yet')}</strong><span>${escapeHtml(summary.owners ? `${tireOwnersLabel(summary.owners)} · fewer than ${OWNER_RATING_MIN} per aspect` : tireOwnerStatusLines[status])}</span></td>`;
  const more = summary.rated.length - 1;
  return `<td data-label="Owners" data-column="owners"><strong>${escapeHtml(tireOwnerBandLabels[summary.aspects[lead].rating.band])}</strong><span>${escapeHtml([tireOwnerAspectLabels[lead], tireOwnersLabel(summary.aspects[lead].n), more ? `${more} more rated` : ''].filter(Boolean).join(' · '))}</span></td>`;
}

// Every aspect keeps its own row: a rating only from at least five owners, otherwise its
// count, and no report at all stays unknown rather than zero.
function tireOwnerSection(tire, summary, sourcesById) {
  if (!summary.coded) return '';
  const tally = (pairs, label) => pairs.map(([value, count]) => `${value === null ? 'not stated' : label(value)} ×${count}`).join(' · ');
  const rows = OWNER_ASPECTS.map((aspect) => {
    const { counts, n, rating } = summary.aspects[aspect];
    const split = OWNER_CODES.filter((code) => counts[code]).map((code) => `${counts[code]} ${code}`).join(' · ');
    return `<tr><th scope="row">${escapeHtml(tireOwnerAspectLabels[aspect])}</th><td>${rating ? `<strong>${escapeHtml(tireOwnerBandLabels[rating.band])}</strong> <span>${escapeHtml(tireOwnerDepthLabels[rating.depth])}</span>` : `<span>${escapeHtml(n ? 'Not rated' : 'No owner report')}</span>`}</td><td>${n ? `${escapeHtml(tireOwnersLabel(n))} <span>${escapeHtml(split)}</span>` : '—'}</td></tr>`;
  }).join('');
  const reports = tire.owner_evidence.reports.map((report) => {
    const links = report.source_ids.map((id) => sourcesById.get(id)).filter((source) => source?.url).map((source) => `<a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.publisher)}</a>`).join(' ');
    const codes = Object.entries(report.codes).map(([aspect, code]) => `<span class="tire-owner-code tire-owner-${escapeAttr(code)}"><span>${escapeHtml(tireOwnerAspectLabels[aspect])}</span> <em>${escapeHtml(code)}</em></span>`).join(' ');
    const basis = [Number.isFinite(report.width_mm) ? `${report.width_mm} mm` : '', report.setup ? tireOwnerSetupLabels[report.setup] : '', report.published_at ?? '', report.exposure ?? ''].filter(Boolean).join(' · ');
    return `<li><p class="tire-owner-codes">${codes}${basis ? ` <span class="tire-owner-basis">${escapeHtml(basis)}</span>` : ''}</p><p>${escapeHtml(report.summary)} ${links}</p></li>`;
  }).join('');
  const checks = (tire.owner_evidence.checks ?? []).map((check) => `<span class="tire-owner-code"><span>${escapeHtml(tireOwnerRouteLabels[check.route])}</span> <em>${escapeHtml(check.outcome === 'counted' ? `${check.owners} counted` : tireOwnerOutcomeLabels[check.outcome])}</em>${check.note ? ` <span class="tire-owner-basis">${escapeHtml(check.note)}</span>` : ''}</span>`).join(' ');
  const table = summary.owners ? `<div class="tire-size-table tire-owner-table" role="region" aria-label="${escapeAttr(`Owner ratings: ${tire.maker} ${tire.name}`)}" tabindex="0"><table><thead><tr><th scope="col">Aspect</th><th scope="col">Rating</th><th scope="col">Owners</th></tr></thead><tbody>${rows}</tbody></table></div>` : '';
  return `<section class="tire-owner-ratings"><h3>Owner ratings</h3>${table}<dl class="tire-owner-coverage"><div><dt>Checked</dt><dd class="tire-owner-codes"><span>${escapeHtml(tire.owner_evidence.coded_at)}</span>${checks ? ` ${checks}` : ''}</dd></div>${summary.owners ? `<div><dt>Widths</dt><dd>${escapeHtml(tally(summary.widths, (width) => `${width} mm`))}</dd></div><div><dt>Tube or tubeless</dt><dd>${escapeHtml(tally(summary.setups, (setup) => tireOwnerSetupLabels[setup]))}</dd></div>` : ''}</dl><p>${escapeHtml(tire.owner_evidence.screening_note)}</p><p class="tire-owner-method">${escapeHtml(`Editorial coding of first-hand public reports, not star ratings given by owners. An aspect is rated only when at least ${OWNER_RATING_MIN} owners describe it; ${OWNER_RATING_MIN} is an entry threshold, not proof. Public reports are self-selected, sources differ between tires, and width, pressure, setup and roads vary between owners.`)}</p>${reports ? `<details class="tire-owner-list"><summary>${escapeHtml(`Coded owner reports (${summary.owners})`)}</summary><ul>${reports}</ul></details>` : ''}</section>`;
}

function tireEvidence(tire, sourcesById) {
  const wetGrip = measuredWetGrip(tire);
  const sizeRows = (tire.sizes ?? []).map((size) => `<tr><th scope="row">${escapeHtml(`${sizeLabel(size)} mm`)}</th><td>${escapeHtml(size.etrto ?? '—')}</td><td>${escapeHtml(Number.isFinite(size.weight_g) ? `${size.weight_g} g` : '—')}</td><td>${escapeHtml(tirePressure(size))}</td><td>${escapeHtml(size.note ?? '')}</td></tr>`).join('');
  const sizes = `<section class="tire-sizes"><h3>Sizes</h3><div class="tire-size-table" role="region" aria-label="${escapeAttr(`Sizes: ${tire.maker} ${tire.name}`)}" tabindex="0"><table><thead><tr><th scope="col">Width</th><th scope="col">ETRTO</th><th scope="col">Weight</th><th scope="col">Max pressure</th><th scope="col">Note</th></tr></thead><tbody>${sizeRows}</tbody></table></div><p>${escapeHtml(`${tireWeightBasisLabels[tire.weight_claim_type]}. ${tire.weight_basis}`)}${tire.pressure_note ? ` ${escapeHtml(tire.pressure_note)}` : ''}</p></section>`;
  const construction = `<section><h3>Construction</h3><dl>${[
    ['Type', tireConstructionLabels[tire.construction]],
    ['Hookless rims', tire.hookless_note ? `${tireHooklessLabels[tire.hookless]}. ${tire.hookless_note}` : tireHooklessLabels[tire.hookless]],
    ['Casing', tire.casing],
    ['Compound', tire.compound],
    ['Protection', tire.protection],
    ['Brand origin', `${tire.origin.country}. ${tire.origin.basis}`],
    ['Made in', tire.manufacturing.country ? `${tire.manufacturing.country}. ${tire.manufacturing.basis}` : tire.manufacturing.basis]
  ].filter(([, value]) => value).map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl></section>`;
  const tests = (tire.tests ?? []).length ? `<section><h3>Independent lab tests</h3><ul>${tire.tests.map((item) => {
    const source = sourcesById.get(item.source_id);
    return `<li>${escapeHtml(`Bicycle Rolling Resistance, ${item.tested_year}: ${item.width_mm} mm (${item.measured_width_mm} mm measured), ${item.setup === 'tubeless' ? 'tubeless with sealant' : 'with a butyl tube'}, ${item.measured_weight_g} g measured. ${tireTestLine(item)}.`)}${source?.url ? ` <a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.publisher)}</a>` : ''}</li>`;
  }).join('')}</ul></section>` : '';
  const wetNotes = (tire.wet_notes ?? []).map((note) => {
    const source = sourcesById.get(note.source_id);
    return `<li><strong>${escapeHtml(tireWetKindLabels[note.kind])}:</strong> ${note.stance ? `<em>${escapeHtml(tireStanceLabels[note.stance])}</em> · ` : ''}${escapeHtml(note.summary)}${source?.url ? ` <a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.publisher)}</a>` : ''}</li>`;
  });
  const wet = wetNotes.length || wetGrip !== null ? `<section><h3>Wet-weather evidence</h3><ul>${wetGrip !== null ? `<li><strong>${escapeHtml(tireWetKindLabels.measured)}:</strong> ${escapeHtml(`static wet grip ${wetGrip} (friction coefficient × 100) on Bicycle Rolling Resistance's wet drum. It is not a braking-distance or cornering result.`)}</li>` : ''}${wetNotes.join('')}</ul></section>` : '';
  // Whole-post notes predate owner-by-owner coding; they stay visible but never count.
  const ownerSummary = ownerRatings(tire);
  const owners = `${tireOwnerSection(tire, ownerSummary, sourcesById)}${(tire.community ?? []).length ? `<section><h3>Post notes</h3><p class="tire-owner-method">${escapeHtml('Whole-post summaries, not checked owner by owner and not counted in owner ratings.')}</p><ul>${tire.community.map((report) => {
    const source = sourcesById.get(report.source_id);
    return `<li><strong>${escapeHtml(tireStanceLabels[report.stance])}</strong> · ${escapeHtml(report.published_at)}: ${escapeHtml(report.summary)}${source?.url ? ` <a href="${escapeAttr(source.url)}" rel="noreferrer">${escapeHtml(source.publisher)}</a>` : ''}</li>`;
  }).join('')}</ul></section>` : ''}`;
  const routes = `<dl>${['cn', 'eu', 'na'].map((region) => `<div><dt>${escapeHtml(tireRegionLabels[region])}</dt><dd>${escapeHtml(tireAvailabilityLabels[tire.availability[region]])}</dd></div>`).join('')}</dl>${tire.availability.note ? `<p>${escapeHtml(tire.availability.note)}</p>` : ''}`;
  const prices = (tire.price_observations ?? []).map((observation) => `<div><strong>${escapeHtml(tireAmount(observation, { exact: true }))}</strong><span>${escapeHtml([observation.market, observation.width_mm ? `${observation.width_mm} mm` : '', tirePackageLabels[observation.package], observation.observed_at].filter(Boolean).join(' · '))}</span><p>${escapeHtml(observation.conditions)}</p></div>`).join('');
  const sourceIds = [...new Map((tire.source_ids ?? []).map((id) => [sourcesById.get(id)?.url ?? id, id])).values()];
  return `<div class="groupset-row-details-body" data-tire-evidence>${tirePhotoHtml(tire, sourcesById)}${sizes}<div class="groupset-detail-grid">${construction}${tests}${wet}</div><div class="groupset-detail-lower">${owners}<section><h3>Where to buy</h3>${routes}${prices ? `<div class="price-records">${prices}</div>` : ''}</section><section><h3>Confirm before buying</h3><ul>${tire.caveats.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section></div><div class="groupset-source-line"><strong>Sources</strong><span>${groupsetSourceLinks(sourceIds, sourcesById)}</span>${tire.image ? `<span class="groupset-image-credit"><span>Photo</span> ${escapeHtml(tire.image.credit)}</span>` : ''}</div></div>`;
}

export function tireDetailPath(tire) {
  return `/tires/details/${tire.id}/`;
}

export function renderTireDetail(ctx, tire, sourcesById) {
  const name = `${tire.maker} ${tire.name}`;
  return page(ctx, {
    title: `${name} · ${translate('Road tires', ctx.locale ?? 'en')}`,
    description: `${name} · ${translate('Sizes', ctx.locale ?? 'en')} · ${translate('Sources', ctx.locale ?? 'en')}`,
    path: tireDetailPath(tire),
    current: 'tires',
    noindex: true,
    body: `<section class="page groupsets-prose tires-prose"><p><a href="${url(ctx.base, '/tires/')}#${escapeAttr(tire.id)}">Road tires</a></p><h1>${escapeHtml(name)}</h1>${tireEvidence(tire, sourcesById)}</section>`
  });
}

function tireRows(ctx, tire, rates) {
  const groups = tireGroups(tire);
  const reference = referenceSize(tire);
  const test = headlineTest(tire);
  const comparable = comparableRollingTest(tire);
  const wetGrip = measuredWetGrip(tire);
  const scoped = (tire.sizes ?? []).filter((size) => sizeInRange(size, WET_WIDTHS)).map(sizeLabel);
  const others = (tire.sizes ?? []).filter((size) => !sizeInRange(size, WET_WIDTHS)).map(sizeLabel);
  const headline = tire.price_observations?.[0] ?? null;
  const groupHint = [groups.road ? 'Road 25–35 mm' : '', groups.wet ? 'Wet evidence' : ''].filter(Boolean).join(' · ');
  const ownerSummary = ownerRatings(tire);
  const details = `<details class="groupset-row-details" data-tire-details><summary>Details</summary><a data-tire-detail-link href="${url(ctx.base, tireDetailPath(tire))}">${escapeHtml(tire.name)} · <span>Details</span></a></details>`;
  const usd = headline && rates ? convertPrice(headline.amount, headline.currency, 'USD', rates) : null;
  const sortData = ` data-groups="${escapeAttr(Object.entries(groups).filter(([, value]) => value).map(([key]) => key).join(' '))}" data-origin="${escapeAttr(tire.origin.group)}" data-construction="${escapeAttr(tire.construction)}"${Number.isFinite(reference?.weight_g) ? ` data-weight="${reference.weight_g}"` : ''}${comparable ? ` data-rr="${comparable.rr_w}"` : ''}${wetGrip !== null ? ` data-wet="${wetGrip}"` : ''}${Number.isFinite(usd) ? ` data-price-usd="${Math.round(usd)}"` : ''}${ownerSummary.owners ? ` data-owners="${ownerSummary.owners}"` : ''}`;
  const aliases = tire.aliases?.length ? `<span class="tire-aliases"><span>Also known as</span> ${escapeHtml(tire.aliases.join(', '))}</span>` : '';
  return `<tbody class="groupset-entry tire-entry" id="${escapeAttr(tire.id)}" data-tire-entry${sortData}><tr class="groupset-summary-row">
    <th scope="row"><div class="groupset-identity${tire.image ? ' has-image' : ''}">${tireThumbHtml(tire)}<span class="groupset-name"><strong>${escapeHtml(tire.name)}</strong><span>${escapeHtml(`${tire.maker} · ${tireOriginLabels[tire.origin.group] === 'International' ? tire.origin.country : tireOriginLabels[tire.origin.group]}`)}</span>${aliases}</span></div></th>
    <td data-label="Use" data-column="best"><strong>${escapeHtml(tireUseLabels[tire.use])}</strong><span>${escapeHtml(`${tireConstructionLabels[tire.construction]} · ${tireHooklessLabels[tire.hookless]}`)}</span></td>
    <td data-label="Widths" data-column="widths"><strong>${escapeHtml(scoped.length ? `${scoped.join(' · ')} mm` : '—')}</strong><span>${escapeHtml([groupHint, others.length ? `also ${others.join(', ')} mm` : ''].filter(Boolean).join(' · '))}</span></td>
    <td data-label="Weight" data-column="weight"${Number.isFinite(reference?.weight_g) ? '' : ' data-unknown'}><strong>${escapeHtml(Number.isFinite(reference?.weight_g) ? `${reference.weight_g} g` : '—')}</strong><span>${escapeHtml(Number.isFinite(reference?.weight_g) ? `${sizeLabel(reference)} mm · ${tireWeightBasisLabels[tire.weight_claim_type]}` : '')}</span></td>
    <td data-label="Lab test" data-column="tests"${test ? '' : ' data-unknown'}><strong>${escapeHtml(test ? [Number.isFinite(test.rr_w) ? `${test.rr_w} W` : '', Number.isFinite(test.wet_grip) ? `wet ${test.wet_grip}` : ''].filter(Boolean).join(' · ') : '—')}</strong><span>${escapeHtml(test ? `BRR ${test.width_mm} mm${Number.isFinite(test.rr_psi) ? ` · ${test.rr_psi} psi` : ''}${Number.isFinite(test.puncture_tread) ? ` · tread ${test.puncture_tread}` : ''}` : '')}</span></td>
    <td data-label="Price" data-column="price"${headline ? '' : ' data-unknown'}><strong>${escapeHtml(headline ? tireAmount(headline) : '—')}</strong><span>${escapeHtml(headline ? `${headline.market} · ${headline.observed_at}` : '')}</span></td>
    ${tireOwnerCell(ownerSummary, ownerCheckStatus(tire))}
  </tr><tr class="groupset-detail-row"><td colspan="7">${details}</td></tr></tbody>`;
}

// Long starting-point lists show five entries; the rest open in place and work without JavaScript.
function tireCollapsedList(entries, visible = 5) {
  if (entries.length <= visible + 1) return `<ol>${entries.join('')}</ol>`;
  return `<ol>${entries.slice(0, visible).join('')}</ol><details class="tire-shortlist-more"><summary><span class="when-closed">${escapeHtml(`Show ${entries.length - visible} more tires`)}</span><span class="when-open">${escapeHtml('Show fewer')}</span></summary><ol start="${visible + 1}">${entries.slice(visible).join('')}</ol></details>`;
}

function tireShortlistItems(items, line) {
  return tireCollapsedList(items.map((item) => `<li><a href="#${escapeAttr(item.tire.id)}">${escapeHtml(`${item.tire.maker} ${item.tire.name}`)}</a> <span>${escapeHtml(line(item))}</span></li>`));
}

function tireShortlistBlock(title, criteria, items, line) {
  if (!items.length) return '';
  return `<div class="tire-shortlist"><h4>${escapeHtml(title)}</h4><p class="tire-criteria">${escapeHtml(criteria)}</p>${tireShortlistItems(items, line)}</div>`;
}

const tireBudgetWetLabels = {
  consistent: 'Favourable owner wet reports agree',
  single: 'One favourable owner wet report',
  conflicting: 'Owner wet reports conflict',
  unfavourable: 'Owner wet reports are unfavourable',
  none: 'No owner wet report found'
};
const tireIssueLabels = { casing: 'bulging or casing failure', cracking: 'cracking', wear: 'fast wear', punctures: 'frequent punctures', fit: 'bead or rim-fit problems' };

// Budget all-season starting point: every qualifying tire with its per-tire price, wet-road
// evidence and durability reports, an explicit verdict when none meets the bar, and the
// tires listed within the budget whose one-tire or pair basis is unstated, kept apart.
function tireBudgetHtml({ qualifying, unverified }) {
  if (!qualifying.length && !unverified.length) return '';
  const entry = (item, { verified }) => {
    const issues = Object.entries(item.issues).filter(([, count]) => count > 0)
      .map(([issue, count]) => `<span>${escapeHtml(`${count} ${count === 1 ? 'report' : 'reports'} of ${tireIssueLabels[issue]}`)}</span>`);
    const facts = [
      item.allSeason ? '<strong>Supported all-season choice</strong>' : '',
      `<span>${escapeHtml(verified ? `${tireAmount(item.price, { exact: true })} per tire` : `${tireAmount(item.price, { exact: true })} listing, one tire or pair not stated`)}</span>`,
      `<span>${escapeHtml(`${item.price.market} · ${item.price.observed_at}`)}</span>`,
      verified ? '' : `<span>${escapeHtml(tireOriginLabels[item.tire.origin.group])}</span>`,
      `<span>${escapeHtml(item.wet === 'measured' ? `wet grip ${item.grip}` : tireBudgetWetLabels[item.wet])}</span>`,
      ...(issues.length ? issues : [`<span>${escapeHtml('No durability or fit problem report found')}</span>`])
    ].filter(Boolean).join(' ');
    return `<li><a href="#${escapeAttr(item.tire.id)}">${escapeHtml(`${item.tire.maker} ${item.tire.name}`)}</a> ${facts}</li>`;
  };
  const groups = ['mainland-china', 'taiwan'].map((group) => {
    const rows = qualifying.filter((item) => item.tire.origin.group === group);
    return `<div class="tire-shortlist"><h4>${escapeHtml(tireOriginLabels[group])}</h4>${rows.length ? tireCollapsedList(rows.map((item) => entry(item, { verified: true }))) : `<p class="tire-criteria">${escapeHtml('No verified one-tire price within the budget yet.')}</p>`}</div>`;
  }).join('');
  const verdict = qualifying.some((item) => item.allSeason)
    ? 'Tires marked as a supported all-season choice meet both evidence thresholds. Others may still be good; the evidence found is thinner or conflicting.'
    : 'None of these tires has enough wet-road evidence to be called a proven all-season choice yet. The lists show what owners report, so you can weigh price against the known risks.';
  const pending = unverified.length ? `<div class="tire-shortlist tire-budget-unverified"><h4>${escapeHtml('Listed at CNY 250 or less, but one tire or pair is not stated')}</h4><p class="tire-criteria">${escapeHtml('These listings do not establish a one-tire price, so they are not budget choices until a listing states one tire.')}</p>${tireCollapsedList(unverified.map((item) => entry(item, { verified: false })))}</div>` : '';
  return `<div class="tire-budget" id="budget"><h3>Budget all-season: up to CNY 250 per tire</h3><p class="tire-budget-verdict"><strong>${escapeHtml(verdict)}</strong></p><p class="tire-criteria">${escapeHtml('Mainland China and Taiwan brands in 25–35 mm with a dated price of CNY 250 or less for one tire, before shipping. A supported all-season choice needs measured wet grip of at least 80, or at least two favourable first-hand wet reports with none against, and fewer than two reports of bulging or casing failure. Tread pattern, four-season marketing and seller copy are not wet evidence. Confidence: a lab test is strongest, agreeing owner reports are moderate, and one report or conflicting reports are weak. Ordered by wet evidence, then fewer casing reports, then price.')}</p><div class="tire-budget-grid">${groups}</div>${pending}</div>`;
}

// Photo coverage: counts by photo kind and every tire without one, with the reason.
function tireImageCoverageHtml(imageLedger, tiresById) {
  if (!imageLedger) return '';
  const entries = imageLedger.entries ?? [];
  const count = (status) => entries.filter((entry) => entry.status === status).length;
  const missing = entries.filter((entry) => entry.status === 'missing' && tiresById.has(entry.tire_id));
  const list = missing.length ? `<ul>${missing.map((entry) => {
    const tire = tiresById.get(entry.tire_id);
    return `<li><a href="#${escapeAttr(tire.id)}">${escapeHtml(`${tire.maker} ${tire.name}`)}</a> ${escapeHtml(entry.reason)}</li>`;
  }).join('')}</ul>` : '';
  return `<h3>Photos</h3><p><strong>${escapeHtml(`${count('official')} maker · ${count('retailer')} retailer · ${count('public-post')} XHS post · ${count('missing')} without a photo`)}</strong></p><p>${escapeHtml("Photos load from the maker's or retailer's own product page or from the original public post; this site stores no copy.")} <span>${escapeHtml(`reviewed ${imageLedger.as_of}`)}</span></p>${list}`;
}

// Owner-rating coverage: how many tires were coded owner by owner and how many reached a
// rating. Uncoded tires are research still to do, not tires without owners.
function tireOwnerCoverageHtml(tires) {
  const summaries = tires.map((tire) => ({ tire, summary: ownerRatings(tire), status: ownerCheckStatus(tire) }));
  const count = (status) => summaries.filter((item) => item.status === status).length;
  const withOwners = summaries.filter((item) => item.summary.owners);
  const list = withOwners.length ? `<ul>${withOwners.map(({ tire, summary }) => `<li><a href="#${escapeAttr(tire.id)}">${escapeHtml(`${tire.maker} ${tire.name}`)}</a> ${escapeHtml([tireOwnersLabel(summary.owners), ...(summary.rated.length ? summary.rated.map((aspect) => tireOwnerAspectLabels[aspect]) : ['no aspect rated yet'])].join(' · '))}</li>`).join('')}</ul>` : '';
  return `<h3>Owner ratings</h3><p><strong>${escapeHtml(`${count('rated')} with a rated aspect · ${count('below')} below the threshold · ${count('none')} with no eligible owner found · ${count('blocked')} access blocked · ${count('pending')} awaiting Xiaohongshu research · ${count('unchecked')} not yet checked`)}</strong></p><p>${escapeHtml('A tire that has not been checked may still have many owners; its reports have not been checked owner by owner yet. Each checked tire lists the sources checked in its row details.')}</p>${list}`;
}

function tireCoverageHtml(ledger, tiresById, imageLedger = null) {
  if (!ledger) return '';
  const candidates = ledger.candidates ?? [];
  const count = (disposition) => candidates.filter((candidate) => candidate.disposition === disposition).length;
  const brands = ledger.brands ?? [];
  const byGroup = ['mainland-china', 'taiwan', 'international'].map((group) => {
    const groupBrands = brands.filter((brand) => brand.origin_group === group);
    if (!groupBrands.length) return '';
    return `<h4>${escapeHtml(tireOriginLabels[group])}</h4><div class="tire-coverage-brands">${groupBrands.map((brand) => {
      const rows = candidates.filter((candidate) => candidate.brand_id === brand.id);
      return `<section><h5>${escapeHtml(brand.name)}${brand.name_zh ? ` <span lang="zh-Hans">${escapeHtml(brand.name_zh)}</span>` : ''}</h5><p>${escapeHtml(brand.origin_basis)}</p>${rows.length ? `<ul>${rows.map((candidate) => {
        const record = candidate.record_id ? tiresById.get(candidate.record_id) : null;
        const name = record ? `<a href="#${escapeAttr(record.id)}">${escapeHtml(candidate.name)}</a>` : escapeHtml(candidate.name);
        return `<li><strong>${name}</strong> <span class="tire-disposition tire-disposition-${escapeAttr(candidate.disposition)}">${escapeHtml(tireDispositionLabels[candidate.disposition])}</span> ${escapeHtml(candidate.reason)}</li>`;
      }).join('')}</ul>` : ''}</section>`;
    }).join('')}</div>`;
  }).join('');
  const routes = (ledger.routes ?? []).map((route) => `<li><strong>${escapeHtml(route.name)}</strong> · ${escapeHtml(route.checked_at)}: ${escapeHtml(route.summary)}</li>`).join('');
  return `<details class="reference-guide tire-coverage" id="coverage"><summary>${escapeHtml(`Coverage: ${candidates.length} candidates from ${brands.length} brands, as of ${ledger.as_of}`)}</summary><div><p><strong>${escapeHtml(`${count('included')} included · ${count('excluded')} excluded · ${count('unresolved')} unresolved`)}</strong></p><p>${escapeHtml(ledger.scope_note)}</p><h3>Discovery routes</h3><ul>${routes}</ul><h3>Candidates by brand origin</h3>${byGroup}${tireImageCoverageHtml(imageLedger, tiresById)}${tireOwnerCoverageHtml([...tiresById.values()])}</div></details>`;
}

export function renderTires(ctx) {
  const title = 'Road tires';
  const desc = 'Chinese and leading international road tires compared by width, weight, lab tests, wet-weather evidence and dated price.';
  const tires = [...(ctx.data.tires ?? [])];
  const originOrder = { 'mainland-china': 0, taiwan: 1, international: 2 };
  tires.sort((a, b) => originOrder[a.origin.group] - originOrder[b.origin.group] || a.maker.localeCompare(b.maker) || a.name.localeCompare(b.name));
  const tiresById = new Map(tires.map((tire) => [tire.id, tire]));
  const ledger = [...(ctx.data.tireCoverage ?? [])].sort((a, b) => b.as_of.localeCompare(a.as_of))[0] ?? null;
  const imageLedger = [...(ctx.data.tireImages ?? [])].sort((a, b) => b.as_of.localeCompare(a.as_of))[0] ?? null;
  const rates = [...(ctx.data.exchangeRates ?? [])].sort((a, b) => b.rate_date.localeCompare(a.rate_date))[0] ?? null;
  const reviewed = latestDate(tires.map((tire) => tire.reviewed_at), ledger?.as_of ?? '');
  const brandCount = new Set(tires.map((tire) => tire.maker)).size;
  const lists = tireShortlists(tires);
  const testLine = ({ test }) => `${test.rr_w} W · tread ${test.puncture_tread}${Number.isFinite(test.wet_grip) ? ` · wet ${test.wet_grip}` : ''}`;
  const shortlists = `<section class="tire-shortlists" aria-labelledby="tire-starting-points"><h2 id="tire-starting-points">Starting points</h2><div class="tire-shortlist-grid"><div><h3>Road 25–35 mm</h3>${[
    tireShortlistBlock('Lowest measured rolling resistance', 'Bicycle Rolling Resistance drum tests at 28–30 mm measured width, 72 psi, 29 km/h and 42.5 kg. Fast race tires usually trade away puncture protection.', lists.fastest, testLine),
    tireShortlistBlock('Fast with more protection', 'Same tests: at most 12 W and at least 45 tread puncture points.', lists.balanced, testLine),
    tireShortlistBlock('Most measured tread protection', 'Same tests, highest tread puncture score first. Slower casings and thicker treads are normal here.', lists.protective, testLine),
    tireShortlistBlock('Chinese and Taiwanese options with the most evidence', 'Mainland China or Taiwan brands in 25–35 mm with a lab test or at least two owner reports. Owner reports are not lab tests.', lists.chinese, ({ tested, reports }) => tested ? 'lab-tested' : `${reports} owner reports, no lab test found`)
  ].join('')}</div><div><h3>Wet weather 20–40 mm</h3>${[
    tireShortlistBlock('Highest measured wet grip', 'Static wet grip of at least 80 on Bicycle Rolling Resistance\'s wet drum, tested width shown in the row.', lists.wetGrip, ({ grip }) => `wet grip ${grip}`),
    tireShortlistBlock('All-season constructions with a wet-grip test', 'Maker all-season or four-season lines with a measured wet-grip score, highest first.', lists.allSeason, ({ grip }) => `wet grip ${grip}`)
  ].join('')}<p class="tire-wet-note">Wet grip here is tire traction on a wet test drum. It is not a braking-distance or cornering certification, and rim-brake pads, rims and rotors are separate. Lower pressure, clean rims and earlier braking matter as much as the tire.</p></div></div>${tireBudgetHtml(budgetShortlist(tires))}<p class="tire-shortlist-note">Each list follows only its stated criteria. A tire missing from a list may simply lack a lab test; missing evidence is not a negative result. No list promises that a tire fits your frame or rim.</p></section>`;
  const toolbar = `<div class="wheels-toolbar tires-toolbar" data-tires-toolbar hidden><div class="segmented" role="group" aria-label="Width group"><button type="button" data-tires-group="" aria-pressed="true">All</button><button type="button" data-tires-group="road" aria-pressed="false">Road 25–35 mm</button><button type="button" data-tires-group="wet" aria-pressed="false">Wet 20–40 mm</button></div><label class="sort-control"><span>Origin</span><select data-tires-origin><option value="">All origins</option><option value="mainland-china">Mainland China</option><option value="taiwan">Taiwan</option><option value="international">International</option></select></label><label class="sort-control"><span>Type</span><select data-tires-construction><option value="">All types</option><option value="tubeless-ready">Tubeless-ready</option><option value="tube-type">Tube-type clincher</option></select></label><label class="sort-control"><span>Sort</span><select data-tires-sort><option value="">Origin, then maker</option><option value="rr">Lowest rolling resistance (BRR 28–30 mm)</option><option value="wet">Highest wet grip (BRR)</option><option value="weight">Lightest at the reference size</option><option value="price">Price: low to high (US$ equivalent)</option><option value="owners">Most owners coded</option></select></label><p class="wheels-status" data-tires-status role="status" aria-live="polite"></p></div>`;
  const originalNotes = ctx.locale === 'zh-Hans'
    ? '<p class="locale-evidence-note">本页提供中文导航与规格标签；型号、来源标题以及详细的测试、车主反馈和价格备注保留原文。</p>'
    : ctx.locale === 'de' ? '<p class="locale-evidence-note">Originale Quellentitel sowie detaillierte Test-, Besitzer- und Preisnotizen bleiben in ihrer Ausgangssprache.</p>' : '';
  const html = `${originalNotes}<p class="groupset-table-note"><span>${tires.length} tires · ${brandCount} brands · reviewed ${escapeHtml(reviewed)}</span> Widths are in millimetres (25C = 25 mm). Open a row for sizes, pressure limits, lab tests, owner reports, prices and sources.</p>${shortlists}${toolbar}<div class="reference-table-wrap groupset-table-wrap tire-table-wrap" data-tires-root><table class="reference-table groupset-comparison tire-comparison"><caption class="sr-only">Road tires compared</caption><thead><tr><th>Tire</th><th>Use</th><th>Widths</th><th>Weight</th><th>Lab test</th><th>Price</th><th>Owners</th></tr></thead>${tires.map((tire) => tireRows(ctx, tire, rates)).join('')}</table></div>
  <details class="reference-guide"><summary>How tire fields are recorded</summary><div><dl class="detail-list package-basis"><div><dt>Widths and groups</dt><dd>Nominal 700C widths in millimetres. Road lists tires sold in at least one 25–35 mm width; Wet lists tires with a 20–40 mm width and recorded wet-traction evidence.</dd></div><div><dt>Weight</dt><dd>The maker's or seller's claim at 28 mm, or the nearest recorded width. Lab-measured weights stay in the test notes.</dd></div><div><dt>Lab test</dt><dd>Bicycle Rolling Resistance's public figures: rolling resistance for one tire at 29 km/h and 42.5 kg (80 psi for 25–27 mm, 72 psi for 28–30 mm measured width), static wet grip and tread puncture points. Only tests in the same width band are comparable; tubeless tests use sealant and tube-type tests a butyl tube.</dd></div><div><dt>Wet weather</dt><dd>Measured wet grip, maker claims and owner reports are kept apart. Puncture protection is not evidence of wet grip, and tire grip does not describe rim, pad or rotor braking.</dd></div><div><dt>Hookless</dt><dd>Approved only when the maker says so; otherwise the status is shown as published. Check the rim maker's tire list and pressure limit as well.</dd></div><div><dt>Origin</dt><dd>Brand origin is where the brand is based. Made in is shown only when a source states it.</dd></div><div><dt>Price</dt><dd>A dated observation in its original currency with its store and package basis. It is not a delivered price; price sorting converts to US dollars with the dated ECB rate only to order rows.</dd></div><div><dt>Owner ratings</dt><dd>${escapeHtml(`Each coded row is one owner of the exact tire and construction who describes their own riding. Seller and brand copy, questions, hearsay, repeats and reports that do not name the construction are left out, and an owner counts once however often they post. Each aspect is coded favourable, mixed or unfavourable; wet grip needs wet riding, and grip covers dry or unstated conditions. An aspect is rated only with at least ${OWNER_RATING_MIN} owners: the share favourable, with mixed counted as half, reads as Favourable from 85%, Mostly favourable from 65%, Mixed above 35%, Mostly unfavourable above 15%, otherwise Unfavourable. Evidence depth is limited for 5–9 owners, moderate for 10–19 and a larger sample from 20; it describes how much was found, not statistical confidence. Ratings describe the widths owners reported and never another width.`)}</dd></div><div><dt>Post notes</dt><dd>Short paraphrases of whole public posts recorded before owner-by-owner coding. They describe one rider's tire, are not tests and do not count in owner ratings.</dd></div><div><dt>Not stated</dt><dd>The source does not publish the value. It is not a negative finding.</dd></div></dl><p>No tire on this page is approved for a particular frame or rim. Check your frame's tire clearance on its model page and your rim's tire and pressure limits before buying.</p></div></details>
  ${tireCoverageHtml(ledger, tiresById, imageLedger)}`;
  return prosePage(ctx, {
    title,
    desc,
    path: '/tires/',
    current: 'tires',
    className: 'groupsets-prose tires-prose',
    structuredData: collectionStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: '/tires/',
      name: title,
      description: desc,
      items: tires.map((tire) => ({ name: `${tire.maker} ${tire.name}` }))
    }),
    html,
    modules: ['/assets/tires.js']
  });
}

export function renderMethodology(ctx) {
  const assumption = buildAssumption(ctx);
  const methodologyDescription = 'How prices, frameset estimates, specifications, and evidence are handled.';
  const datasetDate = ctx.siteLastmod ?? ctx.data.meta.snapshot_date;
  const license = 'https://creativecommons.org/licenses/by/4.0/';
  const distributions = [
    { name: 'Catalog JSON', encodingFormat: 'application/json', path: '/data/catalog.json' },
    { name: 'Catalog CSV', encodingFormat: 'text/csv', path: '/data/catalog.csv' },
    { name: 'Source records JSON', encodingFormat: 'application/json', path: '/data/sources.json' }
  ];
  const html = `<h2>Dataset and freshness</h2><p>The generated catalog dataset was last updated <time datetime="${escapeAttr(datasetDate)}">${escapeHtml(datasetDate)}</time>; the catalog-wide review date is <time datetime="${escapeAttr(ctx.data.meta.snapshot_date)}">${escapeHtml(ctx.data.meta.snapshot_date)}</time>. Neither date claims that every price is current: each price keeps its own observation date, market, status, and conditions.</p><ul class="dataset-downloads"><li><a href="${url(ctx.base, '/data/catalog.json')}">Catalog JSON</a></li><li><a href="${url(ctx.base, '/data/catalog.csv')}">Catalog CSV</a></li><li><a href="${url(ctx.base, '/data/sources.json')}">Source records JSON</a></li></ul><p>The structured dataset is available under <a href="${license}" rel="license noreferrer">CC BY 4.0</a>. Product images and linked third-party material retain their separate rights and provenance.</p><h2>What is compared</h2><p>The main list combines complete bikes and frameset-based builds where total cost can be compared honestly. Products are identified by exact category, model, generation, and configuration.</p><h2>Frameset price estimate</h2><p>Each published frameset receives the selected total build allowance, with <strong>${formatCny(assumption.amount_cny)}</strong> retained as the reviewed default. The compact homepage selector is a quick planning estimate, not a shopping cart or guaranteed package price.</p><h2>Exact build configurator</h2><p>The separate <a href="${url(ctx.base, '/build/')}">Build page</a> selects a frameset and every required component slot. A package is counted once, and any explicitly included brake or drivetrain parts suppress duplicate rows. Price and weight remain known subtotals while one or more exact inputs are missing. Compatibility warnings cover only recorded standards and never replace seller or mechanic confirmation.</p><h2>Price details</h2><p>Choose a shipping destination and an independent display currency. The main price prioritizes a documented delivered total or seller-supported delivery estimate. Otherwise it shows a domestic China price converted into the selected currency, with yuan underneath. Without domestic evidence, the catalog amount is labelled Reference estimate; frameset planning totals are labelled China build estimate or Build reference. These references exclude shipping and import charges. Every row sorts by the amount it shows. Outside China, a budget uses delivered totals, or converted China prices and China build estimates when you choose them; a Reference estimate or Build reference never enters a budget. The percentage compares the same complete build against its delivered total. Dates, conditions and native quotes remain in the price details.</p><h2 id="store-links">Store links</h2><p>Some model pages and component rows link to an online store that pays us a commission on purchases made through those links. Each link is marked where it appears. A link is added only where the store's own page offers that exact model and build, or the exact model for a research profile that covers several builds. It shows the store's price in its own currency with the date we checked it; that is not a China price or a delivered total.</p><p>Store links do not change which bikes are listed, their order, catalog prices, verdicts or buying checks. Source citations stay separate from store links.</p><h2>Category-specific facts</h2><p>Gravel products expose tire clearance when the evidence supports it. MTB products use suspension travel, e-road products use motor and battery facts, folding products use fold or wheel data, and triathlon products use time-trial fit and storage facts. Unverified fields stay visibly unknown.</p><h2>Video context</h2><p>Selected model videos help buyers see a platform and hear build or ride context. They are secondary editorial material, not authority for a current price, exact BOM, specification, or recommendation. Commercial and product-supply relationships are labelled.</p><h2 id="opinion-summaries">Owner and reviewer opinions</h2><p>Model pages may list brief paraphrases of substantive exact-model opinions from owners, reviewers and test riders on ride, fit, build, weight, compatibility, faults and support. Each links its public source and keeps the configuration, date and any supplied-product or affiliate relationship. Brand and seller material can appear but is never counted. One person or publication counts once per model; repeat comments and syndicated copies are marked and counted once. Each opinion's overall stance is classified as positive, mixed or negative from what its author wrote; no star ratings are invented.</p><p>With at least 21 independent opinions on one exact model, the page shows an opinion sentiment summary: the share of positive opinions with mixed ones counted as half, on a 0–100 scale, with its 95% Wilson interval and the number of opinions behind it. It describes sentiment about that model only. It is not a quality score, recommendation or cross-model ranking, and it never feeds sorting, filters or structured data. Below 21 opinions the collection is shown without a summary.</p><h2>Materials and manufacturing</h2><p>For carbon products, fiber labels such as T700, T800, or T1000 are not quality scores. Lay-up, compaction, curing, alignment, testing, traceability, and support matter more. Missing evidence increases uncertainty; it does not automatically mean a product is poor.</p><h2>Corrections</h2><p>Each change should identify the exact model or generation and include a source. <a href="${ctx.repositoryUrl}/issues">Submit a correction or price sighting on GitHub</a>.</p>`;
  return prosePage(ctx, {
    title: 'Methodology',
    desc: methodologyDescription,
    path: '/methodology/',
    current: 'methodology',
    structuredData: datasetStructuredData({
      siteUrl: ctx.siteUrl,
      base: ctx.base,
      path: '/methodology/',
      name: 'Chinese Bikes dataset',
      description: `${ctx.data.meta.scope} ${methodologyDescription}`,
      dateModified: datasetDate,
      license,
      distributions
    }),
    html
  });
}

// Plomsen LLC operates the site; the Terms and Privacy pages name it with one effective date.
const OPERATOR_STATEMENT = 'Chinese Bikes is operated by Plomsen LLC, a Missouri limited liability company.';
const LEGAL_EFFECTIVE = 'Effective 17 November 2026.';

export function renderPrivacy(ctx) {
  const html = `<h2 id="operator">Operator</h2><p>${OPERATOR_STATEMENT} Plomsen LLC is responsible for the personal data this site processes, as described on this page. ${LEGAL_EFFECTIVE}</p>
    <p>For privacy questions or requests, open an issue on <a href="${ctx.repositoryUrl}/issues">GitHub</a>. Issues are public, so leave out personal details.</p>
    <h2>Site behavior</h2><p>No accounts, ads, newsletter, or payments. Your comparison and build choices stay in your browser; a shared build link may include them in its URL.</p>
    <p>Your manual shipping destination, currency and delivery-area choices stay in browser storage and shared catalog links. Country, timezone and language may suggest a destination but are not saved as location data. No address, GPS permission or third-party location/rate request is needed. Shopping choices do not change analytics consent.</p>
    <h2 id="analytics">Optional analytics</h2>
    <p>Where prior consent is required, optional analytics stays off until you choose Allow analytics. Elsewhere it runs by default. You can allow or withdraw it here at any time; no account is needed. Your choice is remembered in a necessary preference cookie for up to six months when allowing, or one year when declining.</p>
    <div class="privacy-choice"><form method="post" action="${url(ctx.base, '/analytics/opt-in')}" data-analytics-choice><button class="text-button" type="submit">Allow analytics</button></form><form method="post" action="${url(ctx.base, '/analytics/opt-out')}" data-analytics-choice><button class="text-button" type="submit">Opt out of optional analytics</button></form><p role="status" data-analytics-choice-status hidden></p></div>
    <p>We count eligible public HTML page requests, compare_open when the comparison opens, product_outbound_click when a marked product link on a model page or in the catalog is activated, page_visible once when a page has been visible for a total of 10 seconds, and page_engaged once when a page stays visible for at least 10 seconds and a trusted click, key press, or scroll occurs. page_visible needs no interaction; page_engaged records foreground interaction. Neither signal identifies a verified human. These counts describe approximate activity, not people or purchases.</p>
    <p>Umami page counts keep the public path, referring site, country, and estimated sessions. Its collector briefly uses IP and User-Agent, then discards them. Comparison events exclude selected bike lists. Product-link actions include only public catalog context, without visitor details. Umami live data remains for 13 months; encrypted backups expire within 30 days of live removal.</p>
    <p>When enabled, Google Analytics 4 runs only after the consented browser requests its same-origin configuration. The browser tag can then send one page_view through this site's first-party gateway. The page request itself does not create a Google identifier or send a site_open event. The configuration request creates a first-party client ID; the tag's reported session ID is stored only after its same-origin session handshake. Server comparison and product-link events reach Google only when both stored identifiers exist. If a blocker prevents the tag or handshake, first-party Umami measurement can still work while no server event is sent to Google. Server requests do not send Google your IP, User-Agent, search terms, URL query, or selected bike lists; Google can receive your network address when its browser tag loads. Google tag cookies and our client ID cookie can last up to 30 days; a session cookie lasts 30 minutes after a verified tag handshake. We disable advertising signals and personalization. Google controls its own analytics processing and retention.</p>
    <p>Product-link events include the public model and brand, source type, destination hostname, page path and interface language. Comparison events include the public page, interface language and comparison size. Queries, search text and selected bike lists stay excluded.</p>
    <p>To check delivery, the analytics script reports once per page that it started, and our server counts whether each server event for Google was skipped because no session was stored, received, refused, or left uncertain. These technical counts carry no visitor or page details. Each delivery to our collector has a random one-time event ID, held briefly in memory, so a retry is not counted twice.</p>
    <p>Do Not Track, Global Privacy Control, and the opt-out below suppress both analytics streams. Opting out clears our GA ID cookies and the Google tag cookies we set on this host.</p>
    <p>Google processes analytics data outside your region. Its recipient and privacy information, contact options, and rights tools are described in <a href="https://policies.google.com/privacy">Google's Privacy Policy</a>. Allowing optional analytics includes this transfer. Advertising consent remains denied.</p>
    <h2>External media</h2><p>Displayed product photos load from this site's Cloudflare-hosted assets, except maker photos that the carbon-wheel reference, some blog guides and the image credits show from the maker's website, and road-tire photos, which load from the maker's or retailer's website or from Xiaohongshu. Your browser then contacts that website. It does not send this page's address, but the website receives your IP address and browser details, and any cookies your browser allows for it. Model pages and the carbon-wheel reference embed a <code>youtube-nocookie.com</code> player that may contact YouTube when the page loads or the video comes into view. Articles contact YouTube only when you load a video or follow its watch link. Videos do not autoplay.</p>
    <h2 id="store-links">Store links</h2><p>Store links marked with a commission notice carry the store's referral code. If you follow one, the store and its referral service can record the visit and any purchase to credit the commission; their own privacy terms apply on their site. This site adds no script for these links and does not count clicks on them.</p>
    <h2>Contributions</h2><p>GitHub issues and pull requests are public. Remove personal details from images and links before posting; use an issue to request a correction or removal.</p>`;
  return prosePage(ctx, { title: 'Privacy', desc: 'Page and action counts, privacy choices, and external media.', path: '/privacy/', html });
}

export function renderTerms(ctx) {
  const html = `<h2>Operator</h2><p>${OPERATOR_STATEMENT} These terms apply when you use this site. ${LEGAL_EFFECTIVE}</p>
    <h2>Research, not offers or advice</h2><p>The catalog, prices and guides are independent research for comparing bikes, not offers or professional advice. Prices are dated observations or labelled estimates, not live offers, and exclude shipping and import unless marked Delivered. Specifications and availability can change, and missing facts stay unknown. Confirm price, fit, compatibility and seller terms with the seller before you buy. The site is provided as is, without warranty, to the extent the law allows.</p>
    <h2>Purchases and store links</h2><p>This site sells nothing and takes no payments. A purchase is between you and the seller, under the seller's terms. Some store links earn a commission; each is marked where it appears and does not affect our comparisons.</p>
    <h2>Content and rights</h2><p>The structured dataset is available under <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noreferrer">CC BY 4.0</a>. Product images and linked third-party material retain their separate rights and provenance.</p><p>Brand names and trademarks belong to their owners.</p>
    <h2>Corrections and removal</h2><p>To report an error or request a correction, credit change or removal, open an issue on <a href="${ctx.repositoryUrl}/issues">GitHub</a>. Issues are public, so leave out personal details.</p>
    <p>If these terms change, this page shows the new effective date.</p>`;
  return prosePage(ctx, { title: 'Terms', desc: 'Who operates Chinese Bikes and the terms for using its research.', path: '/terms/', html });
}

export function renderImagePolicy(ctx) {
  const html = `<h2>Product images</h2><p>Displayed product photos are optimized copies served by this site. Where a maker's terms do not permit a copy, a component reference shows the maker's own photo from the maker's website instead, and no copy is stored here. Road-tire photos load from the maker's or retailer's own product page or, when neither shows the exact tire, from the original public post on Xiaohongshu, always linked to that page. When a source image is unavailable or its model cannot be verified, we leave the photo out. Original sources and owners stay credited.</p><h2>Accuracy and privacy</h2><p>A photo may show a different color, region, or component build; the catalog labels material differences. Hosted copies have embedded metadata removed and are checked for visible personal identifiers.</p><h2>Corrections</h2><p>Use <a href="${ctx.repositoryUrl}/issues">GitHub issues</a> for a broken image, credit correction, removal request, or better exact-model photo. Please keep private contact details out of public issues.</p><p><a href="${url(ctx.base, '/image-sources/')}">Browse image sources and credits.</a></p>`;
  return prosePage(ctx, { title: 'Product images', desc: 'How product photos are sourced, labelled and replaced when unavailable.', path: '/image-policy/', html });
}

// Groupset and wheelset photos are credited beside the catalog photos and link to their reference rows.
function componentCredits(ctx, sources) {
  const entries = [
    ...(ctx.data.groupsets ?? []).filter((item) => item.image?.local_path).map((item) => ({ item, path: '/electronic-shifting/' })),
    ...(ctx.data.wheelsets ?? []).filter((item) => wheelsetImageSrc(ctx, item.image)).map((item) => ({ item, path: '/carbon-wheels/' }))
  ];
  if (!entries.length) return '';
  return `<h2 class="credit-section-title">Component photos</h2>${creditList(entries.map(({ item, path }) => {
    const remote = !item.image.local_path;
    const card = item.image.variants?.find((variant) => variant.purpose === 'card') ?? { url: item.image.local_path, width: item.image.width, height: item.image.height };
    return {
      label: `${item.maker} ${item.name}`,
      href: `${url(ctx.base, path)}#${item.id}`,
      line: [item.image.credit, accuracyLabel(item.image.subject_accuracy), ...(remote ? ['Loaded from the maker’s website'] : [])],
      sourceUrl: sources.get(item.image.source_id)?.url ?? '',
      visual: `<img src="${escapeAttr(remote ? item.image.remote_url : url(ctx.base, card.url))}" alt="${escapeAttr(item.image.alt)}" width="${card.width}" height="${card.height}" loading="lazy" decoding="async"${remote ? ' referrerpolicy="no-referrer"' : ''}>`
    };
  }))}`;
}

// One entry per model: photos that share a credit, exactness label and original source form one line under their thumbnails.
function creditList(entries) {
  const models = new Map();
  for (const entry of entries) {
    if (!models.has(entry.href)) models.set(entry.href, { label: entry.label, href: entry.href, groups: new Map() });
    const groups = models.get(entry.href).groups;
    const key = [...entry.line, entry.sourceUrl].join('\n');
    if (!groups.has(key)) groups.set(key, { line: entry.line, sourceUrl: entry.sourceUrl, visuals: [] });
    groups.get(key).visuals.push(entry.visual);
  }
  return `<div class="credit-list">${[...models.values()].map(({ label, href, groups }) => `<article><h3><a href="${escapeAttr(href)}">${escapeHtml(label)}</a></h3><ul>${[...groups.values()].map(({ line, sourceUrl, visuals }) => `<li><div class="credit-thumbs">${visuals.join('')}</div><p>${escapeHtml([...line, ...(visuals.length > 1 ? [`${visuals.length} photos`] : [])].join(' · '))}${sourceUrl ? ` · <a href="${escapeAttr(sourceUrl)}" rel="noreferrer">Original source</a>` : ''}</p></li>`).join('')}</ul></article>`).join('')}</div>`;
}

export function renderImageSources(ctx) {
  const platforms = new Map(ctx.data.platforms.map((item) => [item.id, item]));
  const brands = new Map(ctx.data.brands.map((item) => [item.id, item]));
  const sources = new Map(ctx.data.sources.map((item) => [item.id, item]));
  const firstProductByPlatform = new Map();
  for (const product of ctx.products) if (!firstProductByPlatform.has(product.platform.id)) firstProductByPlatform.set(product.platform.id, product);
  const candidatesById = new Map(joinCatalogCandidates(ctx.data).map((entry) => [entry.candidate.id, entry]));
  // Photos of profiles merged into another record are not shown anywhere, so they get no credit entry.
  const entries = ctx.data.images.filter((image) => image.buyer_visibility !== 'omit' && imageUrl(ctx, image) && (!image.candidate_id || candidatesById.has(image.candidate_id))).map((image) => {
    const source = sources.get(image.source_id);
    if (image.candidate_id) {
      const candidate = candidatesById.get(image.candidate_id);
      return {
        image,
        source,
        label: candidate.candidate.name,
        href: url(ctx.base, `/models/${candidate.candidate.id}/`),
        visual: candidateImageElement(ctx, { ...candidate, image })
      };
    }
    const platform = platforms.get(image.platform_id);
    const brand = brands.get(platform.brand_id);
    const product = firstProductByPlatform.get(image.platform_id);
    return {
      image,
      source,
      label: `${brand.name} ${platform.name}`,
      href: url(ctx.base, `/models/${product.variant.id}/`),
      visual: imageElement(ctx, { ...product, image })
    };
  }).sort((a, b) => a.label.localeCompare(b.label));
  const html = `<p><a href="${url(ctx.base, '/image-policy/')}">How product images are checked and corrected</a></p>${renderEditorialCredits(ctx)}<h2 class="credit-section-title">Product photos</h2>${creditList(entries.map(({ image, source, label, href, visual }) => ({ label, href, line: [localizedCredit(image.credit, ctx.locale), accuracyLabel(creditAccuracy(image))], sourceUrl: image.source_media_page_url ?? source?.url ?? '', visual })))}${componentCredits(ctx, sources)}`;
  return prosePage(ctx, { title: 'Image credits', desc: 'Source and exactness for every product visual used by the catalog.', path: '/image-sources/', html });
}

export function render404(ctx) {
  return page(ctx, { title: 'Page not found', path: '/404.html', noindex: true, body: `<section class="simple-page"><div class="page prose"><h1>Page not found</h1><p class="page-lede">The bike or route may have moved.</p><p><a class="primary-button" href="${url(ctx.base, '/')}">Return to all bikes</a></p></div></section>` });
}
