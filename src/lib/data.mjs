import { isAvif } from './image-format.mjs';
import { isCalendarDate as isDate } from './calendar-date.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validateResearchAttempts } from './research-attempts.mjs';
import { validateImageHealthCheck } from './image-health.mjs';
import { editorialReviewIssues } from './editorial-review.mjs';
import { priceEvidence, latestPriceFirst } from './price-evidence.mjs';
import { validateRegionalPricing } from './regional-prices.mjs';
import { validateMountApproval } from './mount-evidence.mjs';
import { validateOpinionCollection } from './opinions.mjs';
import { normalizeCatalogSearch } from '../../assets/catalog-search.js';
import { validateTires } from './tires.mjs';
import { validateShoppingLinks } from './shopping-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');

export const supportedCategories = [
  'road', 'road-race', 'road-aero', 'aero-wide-clearance', 'road-endurance', 'road-climbing',
  'gravel', 'gravel-race', 'gravel-flatbar', 'gravel-touring', 'gravel-adventure', 'adventure-gravel', 'all-road',
  'mtb-xc', 'mtb-trail', 'mtb-enduro',
  'e-road', 'folding', 'triathlon', 'track'
];

export const buildSlotIds = [
  'drivetrain', 'brakes', 'crankset', 'cassette', 'chain', 'bottom-bracket',
  'rotors', 'wheelset', 'tires', 'tubes-sealant', 'cockpit', 'saddle',
  'pedals', 'bar-tape', 'assembly'
];

// Freehub IDs shared by the carbon-wheel reference and build-planner compatibility checks.
export const wheelsetFreehubLabels = {
  'hg-road': 'Shimano HG',
  'shimano-microspline': 'Shimano Micro Spline',
  'sram-xdr': 'SRAM XDR',
  'campagnolo-10-12': 'Campagnolo 10–12s',
  'campagnolo-n3w': 'Campagnolo N3W'
};

const categoryLabels = {
  road: 'Road',
  'road-race': 'Road race',
  'road-aero': 'Aero road',
  'aero-wide-clearance': 'Aero, wide clearance',
  'road-endurance': 'Endurance road',
  'road-climbing': 'Climbing road',
  gravel: 'Gravel',
  'gravel-race': 'Race gravel',
  'gravel-flatbar': 'Flat-bar gravel',
  'gravel-touring': 'Gravel touring',
  'gravel-adventure': 'Adventure gravel',
  'adventure-gravel': 'Adventure gravel',
  'all-road': 'All-road',
  'mtb-xc': 'Cross-country MTB',
  'mtb-trail': 'Trail MTB',
  'mtb-enduro': 'Enduro MTB',
  'e-road': 'E-road',
  folding: 'Folding',
  triathlon: 'Triathlon / time trial',
  track: 'Track'
};

export function categoryLabel(category) {
  return categoryLabels[category] ?? String(category).replaceAll('-', ' ');
}

export function categoryFamily(category) {
  if (category === 'aero-wide-clearance') return 'road';
  if (String(category).startsWith('road')) return 'road';
  if (String(category).startsWith('gravel') || ['adventure-gravel', 'all-road'].includes(category)) return 'gravel';
  if (String(category).startsWith('mtb-')) return 'mtb';
  return category;
}

// A bike can belong to several categories. The first is its primary category,
// which keeps category metrics and frame-build rules; filters, counts and labels
// use every membership, and each family counts the bike once.
export function categoryMemberships(record) {
  const primary = String(record?.category ?? '').split('|').map((item) => item.trim()).filter(Boolean);
  const additional = (record?.additional_categories ?? []).map((item) => item?.category).filter(Boolean);
  const all = [...new Set([...primary, ...additional])];
  // A plain road or gravel parent adds nothing beside a specific sub-type of the same family.
  return all.filter((category) => !(category === 'road' && all.some(isRoadSubtype)) && !(category === 'gravel' && all.some(isGravelSubtype)));
}

function isRoadSubtype(category) {
  return category === 'aero-wide-clearance' || category.startsWith('road-');
}

function isGravelSubtype(category) {
  return ['gravel-race', 'gravel-flatbar', 'gravel-touring', 'gravel-adventure', 'adventure-gravel'].includes(category);
}

export function categoryFamilies(categories) {
  return [...new Set(categories.map(categoryFamily))];
}

export function evidenceLabel(value) {
  const labels = {
    official: 'official source',
    'industry-report': 'industry report',
    'retailer-claim': 'retailer claim',
    'seller-claim': 'seller claim',
    'seller-listing': 'seller listing',
    'snapshot-classification': 'marketplace listing classification',
    unknown: 'unverified'
  };
  return labels[value] ?? String(value).replaceAll('-', ' ');
}

export function supportsStandardFramesetBuild(category) {
  return ['road', 'gravel', 'triathlon'].includes(categoryFamily(category));
}

function publicSourceUrlPrivacyError(parsed) {
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'xhslink.com' || hostname.endsWith('.xhslink.com') || hostname === 'm.tb.cn') {
    return 'short share URL may contain referral or account context';
  }
  if (hostname === 'xiaohongshu.com' || hostname.endsWith('.xiaohongshu.com')) {
    if (hostname !== 'www.xiaohongshu.com'
      || parsed.protocol !== 'https:'
      || !/^\/explore\/[a-f0-9]{24}$/.test(parsed.pathname)
      || parsed.search
      || parsed.hash) return 'XHS URL must be the identity-safe canonical post URL';
  }
  const isTaobao = hostname === 'taobao.com'
    || hostname.endsWith('.taobao.com')
    || hostname === 'tmall.com'
    || hostname.endsWith('.tmall.com');
  if (isTaobao) {
    const keys = [...parsed.searchParams.keys()];
    if (!['item.taobao.com', 'detail.tmall.com'].includes(hostname)
      || parsed.protocol !== 'https:'
      || parsed.pathname !== '/item.htm'
      || !/^\d+$/.test(parsed.searchParams.get('id') ?? '')
      || keys.length !== 1
      || keys[0] !== 'id'
      || parsed.hash) return 'Taobao URL must be the identity-safe canonical item URL with only its public item ID';
  }
  const isXianyu = hostname === 'goofish.com' || hostname.endsWith('.goofish.com');
  if (isXianyu) {
    const keys = [...parsed.searchParams.keys()];
    if (hostname !== 'www.goofish.com'
      || parsed.protocol !== 'https:'
      || parsed.pathname !== '/item'
      || !/^\d+$/.test(parsed.searchParams.get('id') ?? '')
      || keys.length !== 1
      || keys[0] !== 'id'
      || parsed.hash) return 'Xianyu URL must be the identity-safe canonical item URL with only its public item ID';
  }
  return '';
}

function categoryDetailLines(platform) {
  const details = platform.category_details ?? {};
  return [details.note, details.evidence ? `Evidence: ${evidenceLabel(details.evidence)}.` : ''].filter(Boolean);
}

export function categoryMetric(platform) {
  const category = platform.category;
  if (category.startsWith('mtb-')) {
    const suspension = platform.category_details?.suspension ?? {};
    const front = suspension.travel_front_mm;
    const rear = suspension.travel_rear_mm;
    const value = front && rear ? `${front}/${rear} mm` : front ? `${front} mm front` : 'Unverified';
    return {
      label: 'Suspension',
      value,
      sortValue: front ?? 0,
      kind: 'suspension',
      details: [
        suspension.layout ? `Layout: ${String(suspension.layout).replaceAll('-', ' ')}.` : 'Suspension layout is not recorded.',
        suspension.shock_included ? `Shock included: ${String(suspension.shock_included).replaceAll('-', ' ')}.` : '',
        ...categoryDetailLines(platform)
      ].filter(Boolean)
    };
  }
  if (category === 'e-road') {
    const motor = platform.category_details?.motor ?? {};
    return {
      label: 'Motor',
      value: motor.model ?? 'Unverified',
      sortValue: motor.power_w ?? 0,
      kind: 'motor',
      details: [
        motor.power_w ? `${motor.power_w} W listed power.` : 'Motor power is not recorded.',
        motor.battery_wh ? `${motor.battery_wh} Wh battery.` : 'Battery capacity is not recorded.',
        ...categoryDetailLines(platform)
      ].filter(Boolean)
    };
  }
  if (category === 'folding') {
    const folding = platform.category_details?.folding ?? {};
    const dimensions = folding.folded_dimensions_mm;
    return {
      label: 'Fold',
      value: dimensions ? dimensions.join(' × ') + ' mm' : (folding.wheel_size ?? 'Unverified'),
      sortValue: 0,
      kind: 'folding',
      details: [
        folding.wheel_size ? `Wheel size: ${folding.wheel_size}.` : 'Wheel size is not recorded.',
        dimensions ? 'Folded dimensions are recorded.' : 'Folded dimensions are not recorded.',
        ...categoryDetailLines(platform)
      ].filter(Boolean)
    };
  }
  if (category === 'triathlon') {
    const triathlon = platform.category_details ?? {};
    return {
      label: 'Format',
      value: triathlon.discipline ?? 'Triathlon / time trial',
      sortValue: 0,
      kind: 'triathlon',
      details: [
        triathlon.aero_bars ? `Aero bars: ${triathlon.aero_bars}.` : 'Aero-bar package is not recorded.',
        triathlon.storage && triathlon.storage !== 'unknown'
          ? `Triathlon storage / boxes: ${triathlon.storage}.`
          : 'Triathlon storage / boxes: Unknown.',
        ...categoryDetailLines(platform)
      ].filter(Boolean)
    };
  }
  const details = platform.category_details ?? {};
  return {
    label: 'Use',
    value: details.discipline ?? categoryLabel(category),
    sortValue: 0,
    kind: 'discipline',
    details: categoryDetailLines(platform).length ? categoryDetailLines(platform) : [`Category: ${categoryLabel(category)}.`]
  };
}

const filenamesByRecord = new Map();
export function recordFilename(directory, id) {
  return filenamesByRecord.get(`${directory}/${id}`) ?? `data/${directory}/${id}.json`;
}

export function hasCatalogPhoto(image) {
  return Boolean(image?.hosting?.local_path && image.hosting.mode === 'local'
    && image.media_type !== 'project-placeholder' && image.buyer_visibility !== 'omit');
}

/** @param {string} directory */
export function loadDirectory(directory) {
  const absolute = path.join(root, 'data', directory);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const file = path.join(absolute, name);
      try {
        const record = JSON.parse(fs.readFileSync(file, 'utf8'));
        filenamesByRecord.set(`${directory}/${record.id}`, path.relative(root, file));
        return record;
      } catch (error) {
        throw new Error(`${path.relative(root, file)}: ${error.message}`);
      }
    });
}

let cache;
export function loadDataset() {
  if (cache) return cache;
  cache = {
    meta: JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8')),
    brands: loadDirectory('brands'),
    platforms: loadDirectory('platforms'),
    variants: loadDirectory('variants'),
    prices: loadDirectory('prices'),
    exchangeRates: loadDirectory('exchange-rates'),
    sources: loadDirectory('sources'),
    images: loadDirectory('images'),
    videos: loadDirectory('videos'),
    opinions: loadDirectory('opinions'),
    groupsets: loadDirectory('groupsets'),
    buildParts: loadDirectory('build-parts'),
    wheelsets: loadDirectory('wheelsets'),
    tires: loadDirectory('tires'),
    tireCoverage: loadDirectory('tire-coverage'),
    tireImages: loadDirectory('tire-images'),
    shoppingLinks: loadDirectory('shopping-links'),
    recommendations: loadDirectory('recommendations'),
    candidates: loadDirectory('candidates'),
    exclusions: loadDirectory('exclusions'),
    research: loadDirectory('research'),
    researchAttempts: loadDirectory('research-attempts')
  };
  return cache;
}

export function resetDatasetCache() { cache = undefined; }

/** @param {unknown} value */
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
// Record links become `href` values on every page; script or data schemes never qualify.
function isWebUrl(value) {
  try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; }
}
const derivativeDigests = new Map();
/** Content-addressed derivatives must still contain the reviewed bytes their record describes. */
function derivativeContentMismatch(variant) {
  const file = path.join(root, String(variant?.url ?? '').replace(/^\//, ''));
  let stats;
  try { stats = fs.statSync(file); } catch { return false; } // Missing files have their own error.
  const key = `${file}:${stats.size}:${stats.mtimeMs}`;
  if (!derivativeDigests.has(key)) {
    const bytes = fs.readFileSync(file);
    derivativeDigests.set(key, { digest: crypto.createHash('sha256').update(bytes).digest('hex'), avif: isAvif(bytes) });
  }
  const { digest, avif } = derivativeDigests.get(key);
  if (!avif || variant.format !== 'image/avif') return true;
  return digest !== variant.sha256 || stats.size !== variant.bytes || !path.basename(file).startsWith(`${digest.slice(0, 16)}-`);
}
/** @param {unknown} value */
/** @param {unknown} value */
function isId(value) { return typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value); }
function categoryValues(value) {
  if (!value) return [];
  return String(value).split('|').map((item) => item.trim()).filter(Boolean);
}
function hasSupportedCategory(value, categorySet) { return categoryValues(value).every((category) => categorySet.has(category)); }

export const MAX_MODEL_VIDEOS = 8;

export function featuredVideoOrder(a, b) {
  return Number(Boolean(b.open_graph_player)) - Number(Boolean(a.open_graph_player))
    || (b.published_at ?? '').localeCompare(a.published_at ?? '') || a.title.localeCompare(b.title);
}

export function validateDataset(data = loadDataset()) {
  const errors = [];
  const requireFields = (kind, record, fields) => {
    for (const field of fields) {
      if (record[field] === undefined || record[field] === null || record[field] === '') {
        errors.push(`${kind} ${record.id ?? '(missing id)'}: missing ${field}`);
      }
    }
  };
  const unique = (kind, records) => {
    const seen = new Set();
    for (const record of records) {
      if (!isId(record.id)) errors.push(`${kind}: invalid id ${String(record.id)}`);
      if (seen.has(record.id)) errors.push(`${kind}: duplicate id ${record.id}`);
      seen.add(record.id);
    }
  };

  for (const [kind, records] of Object.entries({
    brand: data.brands,
    platform: data.platforms,
    variant: data.variants,
    price: data.prices,
    exchangeRate: data.exchangeRates ?? [],
    source: data.sources,
    image: data.images,
    video: data.videos,
    opinions: data.opinions ?? [],
    groupset: data.groupsets,
    buildPart: data.buildParts,
    wheelset: data.wheelsets ?? [],
    tire: data.tires ?? [],
    tireCoverage: data.tireCoverage ?? [],
    tireImages: data.tireImages ?? [],
    recommendation: data.recommendations,
    candidate: data.candidates,
    exclusion: data.exclusions,
    research: data.research,
    researchAttempt: data.researchAttempts
  })) unique(kind, records);

  const buildAssumption = data.meta?.frameset_build_assumption;
  if (!isObject(buildAssumption)) errors.push('meta: missing frameset_build_assumption');
  else {
    if (typeof buildAssumption.amount_cny !== 'number' || buildAssumption.amount_cny <= 0) errors.push('meta: invalid frameset_build_assumption.amount_cny');
    if (typeof buildAssumption.label !== 'string' || !buildAssumption.label.trim()) errors.push('meta: missing frameset_build_assumption.label');
    if (typeof buildAssumption.drivetrain_label !== 'string' || !buildAssumption.drivetrain_label.trim()) errors.push('meta: missing frameset_build_assumption.drivetrain_label');
    if (!Array.isArray(buildAssumption.presets) || buildAssumption.presets.length < 2) errors.push('meta: frameset_build_assumption.presets must include named and custom options');
    else {
      const presetIds = new Set();
      for (const preset of buildAssumption.presets) {
        if (!isId(preset.id) || presetIds.has(preset.id)) errors.push('meta: invalid or duplicate frameset build preset id');
        presetIds.add(preset.id);
        if (typeof preset.label !== 'string' || !preset.label.trim()) errors.push(`meta: frameset build preset ${preset.id} needs a label`);
        if (preset.custom === true && preset.manual_allowance === true) errors.push(`meta: frameset build preset ${preset.id} cannot be custom and manual`);
        if (preset.custom !== true && preset.manual_allowance !== true && (!Number.isFinite(preset.amount_cny) || preset.amount_cny < 0)) errors.push(`meta: frameset build preset ${preset.id} needs a non-negative amount_cny`);
        if (preset.manual_allowance === true) {
          if (Number.isFinite(preset.amount_cny)) errors.push(`meta: manual frameset build preset ${preset.id} must not set amount_cny`);
          if (!isId(preset.groupset_id)) errors.push(`meta: manual frameset build preset ${preset.id} needs a groupset_id`);
          if (typeof preset.basis !== 'string' || !preset.basis.trim()) errors.push(`meta: manual frameset build preset ${preset.id} needs a basis`);
          if (!isId(preset.source_id)) errors.push(`meta: manual frameset build preset ${preset.id} needs a source_id`);
        }
      }
      if (buildAssumption.presets.filter((preset) => preset.default === true).length !== 1) errors.push('meta: frameset build presets need exactly one default');
      if (buildAssumption.presets.filter((preset) => preset.custom === true).length !== 1) errors.push('meta: frameset build presets need exactly one custom option');
      const selectedDefault = buildAssumption.presets.find((preset) => preset.default === true);
      if (selectedDefault?.amount_cny !== buildAssumption.amount_cny) errors.push('meta: default frameset build preset must match amount_cny');
    }
    if (!isDate(buildAssumption.reviewed_at)) errors.push('meta: invalid frameset_build_assumption.reviewed_at');
  }

  const brandIds = new Set(data.brands.map((x) => x.id));
  const platformIds = new Set(data.platforms.map((x) => x.id));
  const platformsById = new Map(data.platforms.map((x) => [x.id, x]));
  const variantIds = new Set(data.variants.map((x) => x.id));
  const sourceIds = new Set(data.sources.map((x) => x.id));
  const groupsetIds = new Set(data.groupsets.map((x) => x.id));
  const sourcesById = new Map(data.sources.map((x) => [x.id, x]));
  const variantsById = new Map(data.variants.map((x) => [x.id, x]));
  const candidateIds = new Set(data.candidates.map((x) => x.id));

  for (const preset of buildAssumption?.presets ?? []) {
    if (preset.source_id && !sourceIds.has(preset.source_id)) errors.push(`meta: frameset build preset ${preset.id} is missing source ${preset.source_id}`);
    if (preset.groupset_id && !groupsetIds.has(preset.groupset_id)) errors.push(`meta: frameset build preset ${preset.id} is missing groupset ${preset.groupset_id}`);
    if (preset.observed_at && !isDate(preset.observed_at)) errors.push(`meta: frameset build preset ${preset.id} has an invalid observed_at`);
  }

  for (const groupset of data.groupsets) {
    requireFields('groupset', groupset, [
      'maker', 'name', 'scope', 'use_case', 'status', 'positioning', 'variants', 'shifting',
      'architecture', 'brake_options', 'weight', 'battery', 'controls_and_app',
      'package_summary', 'compatibility', 'china_price_status', 'price_observations', 'caveats',
      'source_ids', 'reviewed_at'
    ]);
    if (!['established-benchmark', 'chinese-alternative'].includes(groupset.scope)) errors.push(`groupset ${groupset.id}: invalid scope`);
    for (const field of ['freehub', 'hanger', 'frame', 'brake_fluid']) {
      if (!groupset.compatibility?.[field]) errors.push(`groupset ${groupset.id}: missing compatibility.${field}`);
    }
    if (!isDate(groupset.reviewed_at)) errors.push(`groupset ${groupset.id}: invalid reviewed_at`);
    if (!Array.isArray(groupset.variants) || !groupset.variants.length) errors.push(`groupset ${groupset.id}: variants must not be empty`);
    if (!Array.isArray(groupset.brake_options) || !groupset.brake_options.length) errors.push(`groupset ${groupset.id}: brake_options must not be empty`);
    if (!Array.isArray(groupset.caveats) || !groupset.caveats.length) errors.push(`groupset ${groupset.id}: caveats must not be empty`);
    for (const sourceId of groupset.source_ids ?? []) {
      if (!sourceIds.has(sourceId)) errors.push(`groupset ${groupset.id}: missing source ${sourceId}`);
    }
    for (const observation of groupset.price_observations ?? []) {
      if (!Number.isFinite(observation.amount) || observation.amount <= 0) errors.push(`groupset ${groupset.id}: invalid price amount`);
      if (!isDate(observation.observed_at)) errors.push(`groupset ${groupset.id}: invalid price observation date`);
      if (!sourceIds.has(observation.source_id)) errors.push(`groupset ${groupset.id}: missing price source ${observation.source_id}`);
      if (observation.option_label_zh !== undefined && (typeof observation.option_label_zh !== 'string' || !observation.option_label_zh.trim())) errors.push(`groupset ${groupset.id}: invalid price option label`);
      if (observation.package_basis !== undefined && !['shift-only', 'shift-brake', 'electronics-only', 'partial-groupset', 'full-groupset', 'component', 'oem-takeoff'].includes(observation.package_basis)) errors.push(`groupset ${groupset.id}: invalid price package basis`);
      if (observation.checkout_verified !== undefined && typeof observation.checkout_verified !== 'boolean') errors.push(`groupset ${groupset.id}: checkout_verified must be boolean`);
    }
    if (groupset.image !== undefined) {
      const image = groupset.image;
      if (!isObject(image)) errors.push(`groupset ${groupset.id}: image must be an object`);
      else {
        for (const field of ['source_id', 'subject_accuracy', 'credit', 'alt', 'reviewed_at']) {
          if (typeof image[field] !== 'string' || !image[field].trim()) errors.push(`groupset ${groupset.id}: missing image.${field}`);
        }
        if (image.local_path !== undefined) {
          const pattern = /^\/assets\/images\/sourced\/official\/[a-z0-9][a-z0-9-]*\/[a-f0-9]{16}-(card|detail)-w\d+\.avif$/;
          if (!pattern.test(image.local_path) || !fs.existsSync(path.join(root, image.local_path.replace(/^\//, '')))) errors.push(`groupset ${groupset.id}: invalid local image`);
          if (image.remote_url !== undefined) errors.push(`groupset ${groupset.id}: local image must not retain a remote render URL`);
          if (!Array.isArray(image.variants) || image.variants.length !== 2 || image.local_path !== image.variants.find((variant) => variant.purpose === 'detail')?.url) errors.push(`groupset ${groupset.id}: invalid local variants`);
          for (const variant of image.variants ?? []) {
            const byteLimit = variant.purpose === 'card' ? 100_000 : 400_000;
            const widthLimit = variant.purpose === 'card' ? 480 : 1200;
            if (!pattern.test(variant.url ?? '') || !fs.existsSync(path.join(root, String(variant.url ?? '').replace(/^\//, '')))
              || !Number.isInteger(variant.bytes) || variant.bytes < 1 || variant.bytes > byteLimit
              || !Number.isInteger(variant.width) || variant.width < 1 || variant.width > widthLimit
              || !/^[a-f0-9]{64}$/.test(variant.sha256 ?? '') || variant.format !== 'image/avif') errors.push(`groupset ${groupset.id}: invalid local ${variant.purpose ?? 'unknown'} variant`);
            else if (derivativeContentMismatch(variant)) errors.push(`groupset ${groupset.id}: ${variant.purpose} variant bytes do not match its recorded digest`);
          }
          if (image.rights?.status !== 'source-attributed-rehost' || image.privacy_review?.embedded_metadata !== 'stripped') errors.push(`groupset ${groupset.id}: incomplete local image review`);
          if (!image.source_media_url?.startsWith('https://') || !/^[a-f0-9]{64}$/.test(image.source_media_sha256 ?? '')) errors.push(`groupset ${groupset.id}: missing source media provenance`);
        } else {
          try {
            const imageUrl = new URL(image.remote_url);
            if (imageUrl.protocol !== 'https:') errors.push(`groupset ${groupset.id}: image.remote_url must use HTTPS`);
          } catch {
            errors.push(`groupset ${groupset.id}: invalid image.remote_url`);
          }
        }
        if (!sourceIds.has(image.source_id)) errors.push(`groupset ${groupset.id}: missing image source ${image.source_id}`);
        if (!groupset.source_ids.includes(image.source_id)) errors.push(`groupset ${groupset.id}: image source must be listed in source_ids`);
        if (!['exact-family', 'featured-variant'].includes(image.subject_accuracy)) errors.push(`groupset ${groupset.id}: invalid image.subject_accuracy`);
        if (image.subject_accuracy === 'featured-variant' && (typeof image.featured_variant !== 'string' || !image.featured_variant.trim())) errors.push(`groupset ${groupset.id}: featured image needs featured_variant`);
        if (!Number.isInteger(image.width) || image.width <= 0 || !Number.isInteger(image.height) || image.height <= 0) errors.push(`groupset ${groupset.id}: image needs positive integer dimensions`);
        if (typeof image.alt !== 'string' || image.alt.trim().length < 10) errors.push(`groupset ${groupset.id}: image.alt is too short`);
        if (!isDate(image.reviewed_at)) errors.push(`groupset ${groupset.id}: invalid image.reviewed_at`);
        if (!isObject(image.rights) || ![image.local_path ? 'source-attributed-rehost' : 'official-page-embed'].includes(image.rights.status)) errors.push(`groupset ${groupset.id}: image has incompatible rights status`);
        for (const field of ['copyright_holder', 'usage_note']) {
          if (typeof image.rights?.[field] !== 'string' || !image.rights[field].trim()) errors.push(`groupset ${groupset.id}: missing image.rights.${field}`);
        }
      }
    }
  }

  const buildSlotSet = new Set(buildSlotIds);
  const defaultBuildPartsBySlot = new Map();
  for (const part of data.buildParts) {
    requireFields('build part', part, [
      'maker', 'name', 'slot', 'status', 'weight', 'compatibility',
      'included_components', 'source_ids', 'reviewed_at'
    ]);
    if (!buildSlotSet.has(part.slot)) errors.push(`build part ${part.id}: invalid slot ${part.slot}`);
    if (!Array.isArray(part.included_components) || !part.included_components.length) errors.push(`build part ${part.id}: included_components must not be empty`);
    if (!isObject(part.weight) || !['known', 'unknown'].includes(part.weight?.status)) errors.push(`build part ${part.id}: invalid weight status`);
    if (part.weight?.status === 'known' && (!Number.isFinite(part.weight.grams) || part.weight.grams <= 0)) errors.push(`build part ${part.id}: known weight needs positive grams`);
    if (typeof part.weight?.basis !== 'string' || !part.weight.basis.trim()) errors.push(`build part ${part.id}: missing weight basis`);
    if (!['measured', 'official', 'seller claim', 'community report', 'inferred', 'unknown'].includes(part.weight?.claim_type)) errors.push(`build part ${part.id}: invalid weight claim_type`);
    if (part.weight?.source_id && !sourceIds.has(part.weight.source_id)) errors.push(`build part ${part.id}: missing weight source ${part.weight.source_id}`);
    if (!isObject(part.compatibility)) errors.push(`build part ${part.id}: compatibility must be an object`);
    for (const [key, allowed] of [['drivetrain_layout', ['single', 'double']], ['shifting_type', ['mechanical', 'electronic']]]) {
      const value = part.compatibility?.[key];
      if (value !== undefined && value !== null && !allowed.includes(value)) errors.push(`build part ${part.id}: invalid compatibility.${key}`);
    }
    const teeth = part.compatibility?.largest_chainring_teeth;
    if (teeth !== undefined && teeth !== null && (!Number.isInteger(teeth) || teeth <= 0 || teeth > 100)) errors.push(`build part ${part.id}: invalid compatibility.largest_chainring_teeth`);
    const wireless = part.compatibility?.wireless_shifting;
    if (wireless !== undefined && wireless !== null && typeof wireless !== 'boolean') errors.push(`build part ${part.id}: invalid compatibility.wireless_shifting`);
    const covered = part.covers ?? [];
    if (!Array.isArray(covered) || covered.some((slot) => !buildSlotSet.has(slot) || slot === part.slot) || new Set(covered).size !== covered.length) errors.push(`build part ${part.id}: invalid covers`);
    if (part.groupset_id && !data.groupsets.some((groupset) => groupset.id === part.groupset_id)) errors.push(`build part ${part.id}: missing groupset ${part.groupset_id}`);
    if (part.price_observation !== undefined) {
      const price = part.price_observation;
      if (!isObject(price)) errors.push(`build part ${part.id}: price_observation must be an object`);
      else {
        if (!Number.isFinite(price.amount_cny) || price.amount_cny <= 0) errors.push(`build part ${part.id}: invalid price amount`);
        if (!isDate(price.observed_at)) errors.push(`build part ${part.id}: invalid price date`);
        if (typeof price.price_type !== 'string' || !price.price_type.trim()) errors.push(`build part ${part.id}: missing price type`);
        if (typeof price.package_basis !== 'string' || !price.package_basis.trim()) errors.push(`build part ${part.id}: missing package basis`);
        if (!sourceIds.has(price.source_id)) errors.push(`build part ${part.id}: missing price source ${price.source_id}`);
      }
    }
    for (const sourceId of part.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`build part ${part.id}: missing source ${sourceId}`);
    if (!isDate(part.reviewed_at)) errors.push(`build part ${part.id}: invalid reviewed_at`);
    if (part.default === true) defaultBuildPartsBySlot.set(part.slot, (defaultBuildPartsBySlot.get(part.slot) ?? 0) + 1);
  }
  for (const [slot, count] of defaultBuildPartsBySlot) {
    if (count > 1) errors.push(`build parts: slot ${slot} has ${count} defaults`);
  }

  const buildPartIds = new Set(data.buildParts.map((part) => part.id));
  const inRange = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;
  for (const wheelset of data.wheelsets ?? []) {
    requireFields('wheelset', wheelset, [
      'maker', 'name', 'use', 'status', 'positioning', 'rim', 'max_pressure', 'load_limit',
      'weight', 'hub', 'spokes', 'compatibility', 'price_observations', 'caveats', 'source_ids', 'reviewed_at'
    ]);
    const label = `wheelset ${wheelset.id}`;
    // Planner options share one ID space with build-part records.
    if (buildPartIds.has(wheelset.id)) errors.push(`${label}: id collides with a build part`);
    if (!['road', 'gravel'].includes(wheelset.use)) errors.push(`${label}: use must be road or gravel`);
    const rim = wheelset.rim ?? {};
    for (const end of ['front', 'rear']) {
      if (!inRange(rim.depth_mm?.[end], 15, 100)) errors.push(`${label}: invalid rim.depth_mm.${end}`);
      if (!inRange(rim.external_width_mm?.[end], 15, 60) || rim.external_width_mm[end] <= rim.internal_width_mm) errors.push(`${label}: invalid rim.external_width_mm.${end}`);
    }
    if (!inRange(rim.internal_width_mm, 15, 40)) errors.push(`${label}: invalid rim.internal_width_mm`);
    if (!['hooked', 'hookless', 'unknown'].includes(rim.bead)) errors.push(`${label}: rim.bead must be hooked, hookless or unknown`);
    if (typeof rim.tubeless_ready !== 'boolean') errors.push(`${label}: rim.tubeless_ready must be boolean`);
    if (typeof rim.tire_range !== 'string' || !rim.tire_range.trim()) errors.push(`${label}: missing rim.tire_range`);
    const pressure = wheelset.max_pressure ?? {};
    if (pressure.psi !== null && !inRange(pressure.psi, 20, 200)) errors.push(`${label}: invalid max_pressure.psi`);
    if (typeof pressure.note !== 'string' || !pressure.note.trim()) errors.push(`${label}: missing max_pressure.note`);
    // A hookless rim is safety-critical; publish it only with the maker's pressure limit.
    if (rim.bead === 'hookless' && pressure.psi === null) errors.push(`${label}: hookless rim needs a published max_pressure.psi`);
    const limit = wheelset.load_limit ?? {};
    if (limit.kg !== null && !inRange(limit.kg, 50, 200)) errors.push(`${label}: invalid load_limit.kg`);
    if (!['system', 'rider', 'unspecified'].includes(limit.scope)) errors.push(`${label}: invalid load_limit.scope`);
    if (!inRange(wheelset.weight?.grams, 800, 2500)) errors.push(`${label}: invalid weight.grams`);
    if (typeof wheelset.weight?.basis !== 'string' || !wheelset.weight.basis.trim()) errors.push(`${label}: missing weight.basis`);
    if (!['measured', 'official', 'seller claim', 'community report'].includes(wheelset.weight?.claim_type)) errors.push(`${label}: invalid weight.claim_type`);
    if (!['steel', 'carbon'].includes(wheelset.spokes?.material)) errors.push(`${label}: spokes.material must be steel or carbon`);
    const fit = wheelset.compatibility ?? {};
    if (![null, 'center-lock', '6-bolt'].includes(fit.rotor_mount)) errors.push(`${label}: invalid compatibility.rotor_mount`);
    if (!Array.isArray(fit.axles) || !fit.axles.length) errors.push(`${label}: compatibility.axles must not be empty`);
    if (!Array.isArray(fit.freehubs) || !fit.freehubs.length || fit.freehubs.some((id) => !wheelsetFreehubLabels[id])) errors.push(`${label}: compatibility.freehubs must use known freehub ids`);
    if (!Array.isArray(wheelset.price_observations) || !wheelset.price_observations.length) errors.push(`${label}: price_observations must not be empty`);
    for (const observation of wheelset.price_observations ?? []) {
      if (!Number.isFinite(observation.amount) || observation.amount <= 0) errors.push(`${label}: invalid price amount`);
      if (!/^[A-Z]{3}$/.test(observation.currency ?? '')) errors.push(`${label}: invalid price currency`);
      if (!isDate(observation.observed_at)) errors.push(`${label}: invalid price observed_at`);
      for (const field of ['market', 'price_type', 'conditions']) {
        if (typeof observation[field] !== 'string' || !observation[field].trim()) errors.push(`${label}: missing price ${field}`);
      }
      if (!sourceIds.has(observation.source_id)) errors.push(`${label}: missing price source ${observation.source_id}`);
    }
    if (!Array.isArray(wheelset.caveats) || !wheelset.caveats.length) errors.push(`${label}: caveats must not be empty`);
    for (const sourceId of wheelset.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`${label}: missing source ${sourceId}`);
    if (!isDate(wheelset.reviewed_at)) errors.push(`${label}: invalid reviewed_at`);
    // Independent review notes cite one of the wheelset's listed sources.
    if (wheelset.independent_evidence !== undefined && (!Array.isArray(wheelset.independent_evidence) || !wheelset.independent_evidence.length)) errors.push(`${label}: independent_evidence must be a non-empty array`);
    for (const note of Array.isArray(wheelset.independent_evidence) ? wheelset.independent_evidence : []) {
      if (!sourceIds.has(note?.source_id) || !wheelset.source_ids?.includes(note.source_id)) errors.push(`${label}: independent evidence must cite a listed source`);
      if (typeof note?.summary !== 'string' || note.summary.trim().length < 20) errors.push(`${label}: independent evidence needs a summary`);
    }
    // Exact-model photos follow the reviewed local-derivative contract used for groupsets.
    // Without documented reuse rights, the maker's own photo stays on the maker's server.
    if (wheelset.image?.remote_url !== undefined) {
      const image = wheelset.image;
      for (const field of ['source_id', 'subject_accuracy', 'credit', 'alt', 'reviewed_at', 'remote_url', 'source_media_sha256']) {
        if (typeof image[field] !== 'string' || !image[field].trim()) errors.push(`${label}: missing image.${field}`);
      }
      if (image.subject_accuracy !== 'exact-model') errors.push(`${label}: wheelset images must show the exact model`);
      if (!sourceIds.has(image.source_id) || !wheelset.source_ids.includes(image.source_id)) errors.push(`${label}: image source must be a listed source`);
      for (const field of ['local_path', 'variants', 'source_media_url']) if (image[field] !== undefined) errors.push(`${label}: a remote image must not also carry ${field}`);
      let remoteHost = '';
      try {
        const remote = new URL(image.remote_url);
        if (remote.protocol !== 'https:' || remote.search || remote.hash) errors.push(`${label}: image.remote_url must be a plain HTTPS file URL`);
        remoteHost = remote.hostname;
      } catch { errors.push(`${label}: invalid image.remote_url`); }
      let pageHost = '';
      try { pageHost = new URL(data.sources.find((source) => source.id === image.source_id)?.url ?? '').hostname; } catch { /* reported as a missing source */ }
      if (!remoteHost || remoteHost !== pageHost) errors.push(`${label}: a remote image must load from its official source page's host`);
      if (!/^[a-f0-9]{64}$/.test(image.source_media_sha256 ?? '') || !Number.isInteger(image.source_media_bytes) || image.source_media_bytes < 1) errors.push(`${label}: remote image needs the reviewed file's hash and size`);
      if (!Number.isInteger(image.width) || image.width <= 0 || !Number.isInteger(image.height) || image.height <= 0) errors.push(`${label}: image needs positive integer dimensions`);
      if (typeof image.alt !== 'string' || image.alt.trim().length < 10) errors.push(`${label}: image.alt is too short`);
      if (!isDate(image.reviewed_at)) errors.push(`${label}: invalid image.reviewed_at`);
      if (image.rights?.status !== 'official-page-embed' || ['copyright_holder', 'usage_note', 'removal_route'].some((field) => typeof image.rights?.[field] !== 'string' || !image.rights[field].trim())) errors.push(`${label}: incomplete image rights record`);
      if (!sourceIds.has(image.rights?.terms_source_id)) errors.push(`${label}: a remote image needs the reviewed terms source`);
      if (image.privacy_review?.embedded_metadata !== 'none-found' || image.privacy_review?.visual !== 'no-faces-plates-accounts-locations' || !isDate(image.privacy_review?.reviewed_at)) errors.push(`${label}: incomplete image privacy review`);
    } else if (wheelset.image !== undefined) {
      const image = wheelset.image;
      const pattern = /^\/assets\/images\/sourced\/(?:official|retailer)\/[a-z0-9][a-z0-9-]*\/[a-f0-9]{16}-(card|detail)-w\d+\.avif$/;
      if (!isObject(image)) errors.push(`${label}: image must be an object`);
      else {
        for (const field of ['source_id', 'subject_accuracy', 'credit', 'alt', 'reviewed_at', 'local_path', 'source_media_url', 'source_media_sha256']) {
          if (typeof image[field] !== 'string' || !image[field].trim()) errors.push(`${label}: missing image.${field}`);
        }
        if (image.subject_accuracy !== 'exact-model') errors.push(`${label}: wheelset images must show the exact model`);
        if (!sourceIds.has(image.source_id) || !wheelset.source_ids.includes(image.source_id)) errors.push(`${label}: image source must be a listed source`);
        if (!pattern.test(image.local_path ?? '') || !fs.existsSync(path.join(root, String(image.local_path ?? '').replace(/^\//, '')))) errors.push(`${label}: invalid local image`);
        if (!Array.isArray(image.variants) || image.variants.length !== 2 || image.local_path !== image.variants.find((variant) => variant.purpose === 'detail')?.url) errors.push(`${label}: invalid local variants`);
        for (const variant of image.variants ?? []) {
          const byteLimit = variant.purpose === 'card' ? 100_000 : 400_000;
          const widthLimit = variant.purpose === 'card' ? 480 : 1200;
          if (!pattern.test(variant.url ?? '') || !fs.existsSync(path.join(root, String(variant.url ?? '').replace(/^\//, '')))
            || !Number.isInteger(variant.bytes) || variant.bytes < 1 || variant.bytes > byteLimit
            || !Number.isInteger(variant.width) || variant.width < 1 || variant.width > widthLimit
            || !/^[a-f0-9]{64}$/.test(variant.sha256 ?? '') || variant.format !== 'image/avif') errors.push(`${label}: invalid local ${variant.purpose ?? 'unknown'} variant`);
          else if (derivativeContentMismatch(variant)) errors.push(`${label}: ${variant.purpose} variant bytes do not match its recorded digest`);
        }
        if (!image.source_media_url?.startsWith('https://') || !/^[a-f0-9]{64}$/.test(image.source_media_sha256 ?? '')) errors.push(`${label}: missing source media provenance`);
        if (!Number.isInteger(image.width) || image.width <= 0 || !Number.isInteger(image.height) || image.height <= 0) errors.push(`${label}: image needs positive integer dimensions`);
        if (typeof image.alt !== 'string' || image.alt.trim().length < 10) errors.push(`${label}: image.alt is too short`);
        if (!isDate(image.reviewed_at)) errors.push(`${label}: invalid image.reviewed_at`);
        if (image.rights?.status !== 'source-attributed-rehost' || typeof image.rights?.copyright_holder !== 'string' || typeof image.rights?.usage_note !== 'string' || typeof image.rights?.removal_route !== 'string') errors.push(`${label}: incomplete image rights record`);
        if (image.privacy_review?.embedded_metadata !== 'stripped' || image.privacy_review?.visual !== 'no-faces-plates-accounts-locations') errors.push(`${label}: incomplete image privacy review`);
      }
    }
  }
  const exclusionIds = new Set(data.exclusions.map((x) => x.id));
  const videoIds = new Set(data.videos.map((x) => x.id));
  const categorySet = new Set(supportedCategories);
  const isUnresolvedExactField = (value) => typeof value !== 'string'
    || !value.trim()
    || /\b(?:unknown|varies|variable|unspecified|not recorded)\b/i.test(value);

  errors.push(...validateResearchAttempts(data.researchAttempts, data));
  errors.push(...validateTires(data, sourceIds));
  errors.push(...validateShoppingLinks(data));

  for (const brand of data.brands) {
    requireFields('brand', brand, ['name', 'manufacturing', 'china_support', 'last_reviewed']);
    if (!isObject(brand.manufacturing)) errors.push(`brand ${brand.id}: manufacturing must be an object`);
    if (!isDate(brand.last_reviewed)) errors.push(`brand ${brand.id}: invalid last_reviewed`);
    if (brand.website !== undefined && !isWebUrl(brand.website)) errors.push(`brand ${brand.id}: website must be an http(s) URL`);
  }

  for (const platform of data.platforms) {
    errors.push(...validateMountApproval(platform, data.sources));
    requireFields('platform', platform, ['brand_id', 'name', 'category', 'handlebar', 'frame', 'china_availability', 'source_ids', 'last_reviewed']);
    if (!brandIds.has(platform.brand_id)) errors.push(`platform ${platform.id}: missing brand ${platform.brand_id}`);
    if (!categorySet.has(platform.category)) errors.push(`platform ${platform.id}: unsupported category ${platform.category}`);
    if (!['drop', 'flat'].includes(platform.handlebar) && !(platform.category === 'triathlon' && platform.handlebar === 'aero')) errors.push(`platform ${platform.id}: handlebar must be drop, flat, or triathlon aero`);
    if (!isDate(platform.last_reviewed)) errors.push(`platform ${platform.id}: invalid last_reviewed`);
    // Omitted storage stays unknown; a recorded answer is a yes or no.
    if (platform.internal_storage !== undefined && typeof platform.internal_storage !== 'boolean') errors.push(`platform ${platform.id}: internal_storage must be true or false when recorded`);
    for (const key of ['material', 'fork_material', 'material_grade', 'claimed_fiber', 'construction', 'stiffness_evidence']) {
      if (platform.frame?.[key] !== undefined && (typeof platform.frame[key] !== 'string' || !platform.frame[key].trim())) errors.push(`platform ${platform.id}: invalid frame.${key}`);
    }
    const requiresClearance = platform.category.startsWith('gravel') || ['adventure-gravel', 'all-road'].includes(platform.category);
    if (requiresClearance && !isObject(platform.tire_clearance)) errors.push(`platform ${platform.id}: gravel-family platform needs tire_clearance`);
    if (platform.tire_clearance !== undefined) {
      const clearance = platform.tire_clearance;
      if (clearance?.drivetrain_limits_mm !== undefined) {
        const limits = clearance.drivetrain_limits_mm;
        if (!isObject(limits) || Object.keys(limits).some((key) => !['single', 'double'].includes(key)) ||
          !['single', 'double'].every((key) => limits[key] === null || (Number.isFinite(limits[key]) && limits[key] > 0 && limits[key] <= 100)) ||
          !['single', 'double'].some((key) => Number.isFinite(limits[key])) ||
          Math.max(limits.single, limits.double) !== clearance.published_max_mm) {
          errors.push(`platform ${platform.id}: invalid drivetrain clearance limits`);
        }
      }
      if (!isObject(clearance) || !['pass', 'conditional', 'fail', 'unverified'].includes(clearance.eligibility)) errors.push(`platform ${platform.id}: invalid clearance eligibility`);
      const anyClearance = clearance.stock_nominal_mm ?? clearance.published_max_mm ?? clearance.published_front_max_mm ?? clearance.published_rear_max_mm;
      if (clearance.eligibility === 'pass' && anyClearance === undefined) errors.push(`platform ${platform.id}: pass without a clearance number`);
      for (const key of ['stock_nominal_mm', 'published_max_mm', 'published_front_max_mm', 'published_rear_max_mm']) {
        const value = clearance[key];
        if (value !== undefined && (typeof value !== 'number' || value <= 0 || value > 100)) errors.push(`platform ${platform.id}: invalid ${key}`);
      }
      errors.push(...validateClearanceFieldReports(platform, data, isDate));
    }
    if (platform.category.startsWith('mtb-') && platform.handlebar !== 'flat') errors.push(`platform ${platform.id}: MTB platform must use a flat handlebar`);
    if (platform.category.startsWith('mtb-') && !isObject(platform.category_details?.suspension)) errors.push(`platform ${platform.id}: MTB platform needs category_details.suspension`);
    if (platform.category === 'e-road' && !isObject(platform.category_details?.motor)) errors.push(`platform ${platform.id}: e-road platform needs category_details.motor`);
    if (platform.category === 'folding' && !isObject(platform.category_details?.folding)) errors.push(`platform ${platform.id}: folding platform needs category_details.folding`);
    if (platform.category === 'triathlon' && typeof platform.category_details?.discipline !== 'string') errors.push(`platform ${platform.id}: triathlon platform needs category_details.discipline`);
    errors.push(...validateMeasuredWeights(platform, data));
    for (const sourceId of platform.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`platform ${platform.id}: missing source ${sourceId}`);
  }

  for (const variant of data.variants) {
    requireFields('variant', variant, ['platform_id', 'name', 'kind', 'editorial', 'source_ids']);
    if (!platformIds.has(variant.platform_id)) errors.push(`variant ${variant.id}: missing platform ${variant.platform_id}`);
    if (!['complete-bike', 'frameset'].includes(variant.kind)) errors.push(`variant ${variant.id}: invalid kind`);
    if (variant.catalog_reference_id !== undefined) {
      const reference = variantsById.get(variant.catalog_reference_id);
      if (!reference || reference.id === variant.id || reference.platform_id !== variant.platform_id
          || reference.kind !== 'complete-bike' || variant.kind !== 'complete-bike' || reference.catalog_reference_id !== undefined) {
        errors.push(`variant ${variant.id}: catalog_reference_id must identify a reference complete bike on the same platform`);
      }
    }
    if (variant.kind === 'complete-bike') {
      if (!isObject(variant.drivetrain)) errors.push(`variant ${variant.id}: complete bike needs an exact drivetrain`);
      else {
        requireFields('drivetrain', { id: variant.id, ...variant.drivetrain }, ['brand', 'model', 'speeds', 'shifting', 'layout']);
        for (const field of ['brand', 'model', 'speeds', 'layout']) {
          if (isUnresolvedExactField(variant.drivetrain[field])) errors.push(`variant ${variant.id}: complete bike drivetrain ${field} must identify one exact build`);
        }
        if (!/^[12]x\d{1,2}$/.test(variant.drivetrain.speeds)) errors.push(`variant ${variant.id}: complete bike drivetrain speeds must use an exact chainring-by-cog count`);
        if (!['single', 'double'].includes(variant.drivetrain.layout)) errors.push(`variant ${variant.id}: complete bike drivetrain layout must be single or double`);
        if ((variant.drivetrain.layout === 'single') !== variant.drivetrain.speeds.startsWith('1x')) errors.push(`variant ${variant.id}: complete bike drivetrain layout must match its speed count`);
        if (!['mechanical', 'electronic', 'electronic-wireless'].includes(variant.drivetrain.shifting)) errors.push(`variant ${variant.id}: complete bike drivetrain shifting must identify one exact build`);
      }
    }
    if (variant.kind === 'frameset') {
      const platform = platformsById.get(variant.platform_id);
      if (platform && !supportsStandardFramesetBuild(platform.category)) errors.push(`variant ${variant.id}: fixed frameset build allowance is not approved for ${platform.category}`);
    }
    for (const key of ['claimed_complete_weight_g', 'claimed_frame_weight_g']) {
      if (variant[key] !== undefined && (typeof variant[key] !== 'number' || variant[key] <= 0)) {
        errors.push(`variant ${variant.id}: invalid ${key}`);
      }
    }
    const thresholds = variant.editorial?.price_thresholds_cny;
    for (const issue of editorialReviewIssues(variant.editorial)) errors.push(`variant ${variant.id}: ${issue}`);
    if (variant.editorial?.review && !(variant.source_ids ?? []).some((id) => data.sources.some((source) => source.id === id && /^https:\/\//.test(source.url ?? '')))) {
      errors.push(`variant ${variant.id}: editorial review needs a public source`);
    }
    if (thresholds && !(thresholds.great_buy_below <= thresholds.fair_buy_below && thresholds.fair_buy_below <= thresholds.not_compelling_above)) errors.push(`variant ${variant.id}: invalid threshold ordering`);
    for (const sourceId of variant.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`variant ${variant.id}: missing source ${sourceId}`);
  }

  for (const price of data.prices) {
    requireFields('price', price, ['observed_at', 'price_type', 'currency', 'channel', 'status', 'conditions', 'source_ids']);
    if (price.candidate_id !== undefined) {
      if (!candidateIds.has(price.candidate_id)) errors.push(`price ${price.id}: missing candidate ${price.candidate_id}`);
      if (price.variant_id !== undefined || price.market_ids !== undefined || price.price_type !== 'official-retail') errors.push(`price ${price.id}: candidate price must be a domestic official-retail observation with one target`);
    } else if (!variantIds.has(price.variant_id)) errors.push(`price ${price.id}: missing variant ${price.variant_id}`);
    if (price.market_ids !== undefined) continue; // Native regional offers have their own numeric contract below.
    if (!isDate(price.observed_at)) errors.push(`price ${price.id}: invalid observed_at`);
    if (price.currency !== 'CNY') errors.push(`price ${price.id}: currency must be CNY`);
    if (price.amount_cny === undefined && price.low_cny === undefined) errors.push(`price ${price.id}: needs amount_cny or low_cny`);
    if (price.low_cny !== undefined && price.high_cny !== undefined && price.low_cny > price.high_cny) errors.push(`price ${price.id}: low_cny exceeds high_cny`);
    for (const key of ['amount_cny', 'low_cny', 'high_cny']) {
      if (price[key] !== undefined && (typeof price[key] !== 'number' || price[key] <= 0)) errors.push(`price ${price.id}: invalid ${key}`);
    }
    for (const sourceId of price.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`price ${price.id}: missing source ${sourceId}`);
  }

  for (const source of data.sources) {
    requireFields('source', source, ['type', 'title', 'publisher', 'accessed_at', 'reliability', 'notes']);
    if (!isDate(source.accessed_at)) errors.push(`source ${source.id}: invalid accessed_at`);
    for (const sourceId of source.authority_source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`source ${source.id}: missing authority source ${sourceId}`);
    if (source.url) {
      try {
        const parsed = new URL(source.url);
        if (!isWebUrl(source.url)) errors.push(`source ${source.id}: URL must use http or https`);
        const privacyError = publicSourceUrlPrivacyError(parsed);
        if (privacyError) errors.push(`source ${source.id}: ${privacyError}`);
      } catch { errors.push(`source ${source.id}: invalid URL`); }
    }
    if (source.type === 'marketplace-screenshot') {
      if (!isDate(source.observed_at)) errors.push(`source ${source.id}: invalid observed_at`);
      if (source.checkout_verified !== false) errors.push(`source ${source.id}: marketplace screenshot must remain checkout-unverified`);
      if (!Array.isArray(source.observations) || !source.observations.length) errors.push(`source ${source.id}: marketplace screenshot needs observations`);
      for (const observation of source.observations ?? []) {
        if (typeof observation.option_label_zh !== 'string' || !observation.option_label_zh.trim()) errors.push(`source ${source.id}: invalid option label`);
        if (!Number.isFinite(observation.amount_cny) || observation.amount_cny <= 0) errors.push(`source ${source.id}: invalid option amount`);
        if (!['shift-only', 'shift-brake', 'electronics-only', 'partial-groupset', 'full-groupset', 'component', 'oem-takeoff'].includes(observation.normalized_package)) errors.push(`source ${source.id}: invalid normalized package`);
        if (!['complete', 'truncated'].includes(observation.label_visibility)) errors.push(`source ${source.id}: invalid option-label visibility`);
      }
      if (source.adjacent_system !== undefined) {
        for (const field of ['name', 'discipline', 'headline_price', 'why_separate']) {
          if (typeof source.adjacent_system?.[field] !== 'string' || !source.adjacent_system[field].trim()) errors.push(`source ${source.id}: missing adjacent_system.${field}`);
        }
      }
    }
  }

  for (const candidate of data.candidates) {
    requireFields('candidate', candidate, ['name', 'why_interesting', 'missing', 'status', 'last_reviewed']);
    if (candidate.page_copy !== undefined) {
      for (const locale of ['en', 'zh-Hans', 'de']) {
        const copy = candidate.page_copy?.[locale];
        if (!copy || !['title', 'description', 'opening', 'buyer_checks', 'guide_text'].every(key => typeof copy[key] === 'string' && copy[key].trim()) ||
            typeof copy.guide_path !== 'string' || !/^\/(?:zh\/|de\/)?blog\/[a-z0-9-]+\/$/.test(copy.guide_path)) {
          errors.push(`candidate ${candidate.id}: invalid page_copy for ${locale}`);
        }
      }
    }
    if (!Array.isArray(candidate.missing) || candidate.missing.length === 0) errors.push(`candidate ${candidate.id}: missing must be a non-empty array`);
    if (!isDate(candidate.last_reviewed)) errors.push(`candidate ${candidate.id}: invalid last_reviewed`);
    if (candidate.reference_price_kind !== undefined && !['official', 'observed'].includes(candidate.reference_price_kind)) errors.push(`candidate ${candidate.id}: invalid reference_price_kind`);
    if (candidate.model_identity !== undefined && !['identified', 'unresolved'].includes(candidate.model_identity)) errors.push(`candidate ${candidate.id}: invalid model_identity`);
    if (candidate.list_related_builds !== undefined && (candidate.list_related_builds !== true || !isId(candidate.model_id)
      || candidate.model_identity !== 'identified' || !['frameset', 'complete-bike'].includes(candidate.type))) {
      errors.push(`candidate ${candidate.id}: related builds need an identified model, build type and platform ID`);
    }
    if (candidate.model_identity === 'identified' && UNRESOLVED_IDENTITY_STATUSES.includes(candidate.status)) errors.push(`candidate ${candidate.id}: model_identity contradicts status ${candidate.status}`);
    // Wording is never the decision, but wording that sounds unresolved needs one.
    if (candidate.model_identity === undefined && !UNRESOLVED_IDENTITY_STATUSES.includes(candidate.status)
      && /\bgeneric\b|model[ -]unclear|title[ -]mismatch|model[ -]unresolved|identity[ -]unresolved/i.test(`${candidate.name} ${candidate.status}`)) {
      errors.push(`candidate ${candidate.id}: name or status reads as an unresolved model; set model_identity explicitly`);
    }
    if (candidate.comparison_eligibility !== undefined) {
      const eligibility = candidate.comparison_eligibility;
      if (!isObject(eligibility) || !['complete_weight', 'frame_weight', 'price', 'builder_base'].every((key) => eligibility[key] === undefined || typeof eligibility[key] === 'boolean') ||
        typeof eligibility.note !== 'string' || !eligibility.note.trim() || !isDate(eligibility.reviewed_at)) errors.push(`candidate ${candidate.id}: invalid comparison_eligibility`);
    }
    if (candidate.existing_record_id && !variantIds.has(candidate.existing_record_id) && !candidateIds.has(candidate.existing_record_id)) errors.push(`candidate ${candidate.id}: unresolved existing_record_id ${candidate.existing_record_id}`);
    // Two retained records for one trim link each other instead of hiding either page or row.
    if (candidate.same_identity_as !== undefined) {
      const same = candidate.same_identity_as;
      const target = isObject(same) ? data.candidates.find((item) => item.id === same.record_id) : null;
      if (!isObject(same) || !isId(same.record_id) || same.record_id === candidate.id || (!variantIds.has(same.record_id) && !target)
        || typeof same.note !== 'string' || !same.note.trim() || !isDate(same.reviewed_at)) errors.push(`candidate ${candidate.id}: invalid same_identity_as`);
      else if (target && target.same_identity_as?.record_id !== candidate.id) errors.push(`candidate ${candidate.id}: same_identity_as must be reciprocal`);
    }
    if (candidate.source_url !== undefined) {
      try {
        const sourceUrl = new URL(candidate.source_url);
        if (sourceUrl.protocol !== 'https:') errors.push(`candidate ${candidate.id}: source_url must use HTTPS`);
      } catch {
        errors.push(`candidate ${candidate.id}: invalid source_url`);
      }
    }
    if (candidate.category && !hasSupportedCategory(candidate.category, categorySet)) errors.push(`candidate ${candidate.id}: unsupported category ${candidate.category}`);
    if (candidate.source_snapshot_id && !sourceIds.has(candidate.source_snapshot_id)) errors.push(`candidate ${candidate.id}: missing source snapshot ${candidate.source_snapshot_id}`);
    for (const sourceId of candidate.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`candidate ${candidate.id}: missing source ${sourceId}`);
    if (candidate.catalog_distinct_reason !== undefined && (!candidate.existing_record_id || typeof candidate.catalog_distinct_reason !== 'string' || !candidate.catalog_distinct_reason.trim())) {
      errors.push(`candidate ${candidate.id}: catalog_distinct_reason requires an existing_record_id and a non-empty explanation`);
    }
    if (candidate.facts !== undefined) {
      if (!isObject(candidate.facts)) {
        errors.push(`candidate ${candidate.id}: facts must be an object`);
      } else {
        for (const key of ['drivetrain', 'brakes', 'frame', 'frame_material', 'frame_construction', 'stiffness_evidence', 'bottom_bracket', 'wheels', 'tires', 'cockpit', 'sizes', 'storage', 'mounts']) {
          if (candidate.facts[key] !== undefined && (typeof candidate.facts[key] !== 'string' || !candidate.facts[key].trim())) {
            errors.push(`candidate ${candidate.id}: invalid facts.${key}`);
          }
        }
        if (candidate.facts.tire_clearance_drivetrain_limits_mm !== undefined) {
          const limits = candidate.facts.tire_clearance_drivetrain_limits_mm;
          if (!isObject(limits) || Object.keys(limits).some((key) => !['single', 'double'].includes(key)) ||
            !['single', 'double'].every((key) => limits[key] === null || (Number.isFinite(limits[key]) && limits[key] > 0 && limits[key] <= 100)) ||
          !['single', 'double'].some((key) => Number.isFinite(limits[key])) ||
            Math.max(limits.single, limits.double) !== candidate.facts.tire_clearance_mm) {
            errors.push(`candidate ${candidate.id}: invalid drivetrain clearance limits`);
          }
        }
        for (const key of ['complete_weight_g', 'frame_weight_g', 'tire_clearance_mm']) {
          if (candidate.facts[key] !== undefined && (typeof candidate.facts[key] !== 'number' || candidate.facts[key] <= 0)) {
            errors.push(`candidate ${candidate.id}: invalid facts.${key}`);
          }
        }
      }
    }
    if (candidate.drivetrain_compatibility !== undefined) {
      const support = candidate.drivetrain_compatibility;
      const keys = ['mechanical', 'electronic', 'single_max_chainring_teeth', 'supported_manufacturers', 'electronic_wireless_only', 'source_id', 'reviewed_at', 'note'];
      if (!isObject(support) || Object.keys(support).some((key) => !keys.includes(key)) ||
        !['mechanical', 'electronic'].every((type) => isObject(support[type]) && Object.keys(support[type]).every((key) => ['single', 'double'].includes(key)) && ['single', 'double'].every((layout) => support[type][layout] === null || typeof support[type][layout] === 'boolean')) ||
        !Number.isInteger(support.single_max_chainring_teeth) || support.single_max_chainring_teeth <= 0 || support.single_max_chainring_teeth > 100 ||
        !Array.isArray(support.supported_manufacturers) || !support.supported_manufacturers.length || support.supported_manufacturers.some((maker) => typeof maker !== 'string' || !/^[a-z][a-z0-9-]*$/.test(maker)) || new Set(support.supported_manufacturers).size !== support.supported_manufacturers.length ||
        (support.electronic_wireless_only !== undefined && typeof support.electronic_wireless_only !== 'boolean') ||
        !sourceIds.has(support.source_id) || !(candidate.source_ids ?? []).includes(support.source_id) || !isDate(support.reviewed_at) || typeof support.note !== 'string' || !support.note.trim()) errors.push(`candidate ${candidate.id}: invalid drivetrain_compatibility`);
    }
    if (candidate.geometry_evidence !== undefined) {
      const geometry = candidate.geometry_evidence;
      if (!isObject(geometry) || geometry.status !== 'source-inconsistent' || geometry.derived_fit_eligible !== false ||
        !sourceIds.has(geometry.source_id) || !isDate(geometry.reviewed_at) || typeof geometry.note !== 'string' || !geometry.note.trim()) errors.push(`candidate ${candidate.id}: invalid geometry_evidence`);
    }
    if (candidate.alternative_builds !== undefined) {
      if (!Array.isArray(candidate.alternative_builds) || candidate.alternative_builds.length === 0) {
        errors.push(`candidate ${candidate.id}: alternative_builds must be a non-empty array`);
      } else {
        const buildIds = new Set();
        for (const build of candidate.alternative_builds) {
          if (!isObject(build) || typeof build.id !== 'string' || !build.id.trim() || typeof build.label !== 'string' || !build.label.trim()) {
            errors.push(`candidate ${candidate.id}: alternative build needs an id and label`);
            continue;
          }
          if (buildIds.has(build.id)) errors.push(`candidate ${candidate.id}: duplicate alternative build ${build.id}`);
          buildIds.add(build.id);
          if (!Array.isArray(build.source_ids) || build.source_ids.length === 0) errors.push(`candidate ${candidate.id}: alternative build ${build.id} needs source_ids`);
          for (const sourceId of build.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`candidate ${candidate.id}: alternative build ${build.id} missing source ${sourceId}`);
          for (const key of ['drivetrain', 'weight_basis', 'wheels', 'tires', 'notes']) {
            if (build[key] !== undefined && (typeof build[key] !== 'string' || !build[key].trim())) errors.push(`candidate ${candidate.id}: invalid alternative build ${build.id}.${key}`);
          }
          if (build.complete_weight_g !== undefined && (typeof build.complete_weight_g !== 'number' || build.complete_weight_g <= 0)) errors.push(`candidate ${candidate.id}: invalid alternative build ${build.id}.complete_weight_g`);
          if (build.price !== undefined) {
            if (!isObject(build.price) || build.price.currency !== 'CNY' || !isDate(build.price.observed_at)) errors.push(`candidate ${candidate.id}: alternative build ${build.id} has invalid price identity`);
            if (build.price.amount_cny === undefined && build.price.low_cny === undefined) errors.push(`candidate ${candidate.id}: alternative build ${build.id} price needs amount_cny or low_cny`);
            for (const key of ['amount_cny', 'low_cny', 'high_cny']) if (build.price[key] !== undefined && (typeof build.price[key] !== 'number' || build.price[key] <= 0)) errors.push(`candidate ${candidate.id}: invalid alternative build ${build.id}.price.${key}`);
          }
        }
      }
    }
    for (const [priceKey, candidatePrice] of [['observed_price', candidate.observed_price], ['official_price', candidate.official_price], ['current_observed_price', candidate.current_observed_price]]) {
      if (candidatePrice === undefined) continue;
      if (candidatePrice?.package_components !== undefined) {
        const parts = candidatePrice.package_components;
        const categories = ['included', 'excluded', 'optional', 'unknown'];
        if (!isObject(parts) || !categories.every(key => Array.isArray(parts[key]) && parts[key].every(value => typeof value === 'string' && value.trim())) ||
          !sourceIds.has(parts.source_id) || !isDate(parts.evidence_date) ||
          new Set(categories.flatMap(key => parts[key] ?? [])).size !== categories.flatMap(key => parts[key] ?? []).length) {
          errors.push(`candidate ${candidate.id}: invalid ${priceKey}.package_components`);
        }
      }
      if (!isObject(candidatePrice)) {
        errors.push(`candidate ${candidate.id}: ${priceKey} must be an object`);
        continue;
      }
      if (candidatePrice.currency !== 'CNY') errors.push(`candidate ${candidate.id}: ${priceKey} currency must be CNY`);
      if (!isDate(candidatePrice.observed_at)) errors.push(`candidate ${candidate.id}: ${priceKey} needs a valid observed_at`);
      if (candidatePrice.amount_cny === undefined && candidatePrice.low_cny === undefined) errors.push(`candidate ${candidate.id}: ${priceKey} needs amount_cny or low_cny`);
      for (const key of ['amount_cny', 'low_cny', 'high_cny']) {
        if (candidatePrice[key] !== undefined && (typeof candidatePrice[key] !== 'number' || candidatePrice[key] <= 0)) errors.push(`candidate ${candidate.id}: invalid ${priceKey}.${key}`);
      }
      if (['reference-conversion', 'seller-listing-reference-conversion'].includes(candidatePrice.price_type)) {
        if (priceKey !== 'official_price') errors.push(`candidate ${candidate.id}: reference conversion must use official_price`);
        if (typeof candidatePrice.original_amount !== 'number' || candidatePrice.original_amount <= 0) errors.push(`candidate ${candidate.id}: reference conversion needs original_amount`);
        if (typeof candidatePrice.original_currency !== 'string' || !candidatePrice.original_currency.trim() || candidatePrice.original_currency === 'CNY') errors.push(`candidate ${candidate.id}: reference conversion needs a foreign original_currency`);
        if (typeof candidatePrice.conversion_rate_cny_per_original_unit !== 'number' || candidatePrice.conversion_rate_cny_per_original_unit <= 0) errors.push(`candidate ${candidate.id}: reference conversion needs a positive rate`);
        if (!isDate(candidatePrice.conversion_rate_date)) errors.push(`candidate ${candidate.id}: reference conversion needs conversion_rate_date`);
      }
    }
    for (const videoId of candidate.video_ids ?? []) {
      const video = data.videos.find((item) => item.id === videoId);
      if (!videoIds.has(videoId)) errors.push(`candidate ${candidate.id}: missing video ${videoId}`);
      else if (video?.target?.candidate_id !== candidate.id) errors.push(`candidate ${candidate.id}: video ${videoId} targets another record`);
    }
  }

  for (const exclusion of data.exclusions) {
    requireFields('exclusion', exclusion, ['name', 'reason', 'review_again_when', 'last_reviewed']);
    if (!isDate(exclusion.last_reviewed)) errors.push(`exclusion ${exclusion.id}: invalid last_reviewed`);
    if (exclusion.category && !hasSupportedCategory(exclusion.category, categorySet)) errors.push(`exclusion ${exclusion.id}: unsupported category ${exclusion.category}`);
    if (exclusion.source_snapshot_id && !sourceIds.has(exclusion.source_snapshot_id)) errors.push(`exclusion ${exclusion.id}: missing source snapshot ${exclusion.source_snapshot_id}`);
  }

  const dispositionIds = new Set([...variantIds, ...candidateIds, ...exclusionIds]);
  for (const snapshot of data.research) {
    requireFields('research', snapshot, ['source_id', 'observed_at', 'screenshot_count', 'listing_observation_count', 'model_group_count', 'group_dispositions']);
    if (!isDate(snapshot.observed_at)) errors.push(`research ${snapshot.id}: invalid observed_at`);
    if (!sourceIds.has(snapshot.source_id)) errors.push(`research ${snapshot.id}: missing source ${snapshot.source_id}`);
    if (snapshot.model_group_count !== snapshot.group_dispositions.length) errors.push(`research ${snapshot.id}: model_group_count does not match group_dispositions`);
    const groupIds = new Set();
    for (const group of snapshot.group_dispositions) {
      if (!isId(group.model_id)) errors.push(`research ${snapshot.id}: invalid model_id ${group.model_id}`);
      if (groupIds.has(group.model_id)) errors.push(`research ${snapshot.id}: duplicate model_id ${group.model_id}`);
      groupIds.add(group.model_id);
      if (!hasSupportedCategory(group.category, categorySet)) errors.push(`research ${snapshot.id}: unsupported category ${group.category}`);
      if (!['publish_now', 'verify_before_publish', 'research_queue', 'exclude', 'split_variants_before_publish'].includes(group.dashboard_status)) errors.push(`research ${snapshot.id}: invalid dashboard status ${group.dashboard_status}`);
      const disposition = group.disposition;
      if (!isObject(disposition) || !['published-variant', 'candidate', 'exclusion'].includes(disposition.disposition)) errors.push(`research ${snapshot.id}: invalid disposition for ${group.model_id}`);
      else if (!dispositionIds.has(disposition.record_id)) errors.push(`research ${snapshot.id}: missing disposition record ${disposition.record_id}`);
      if (group.dashboard_status === 'exclude' && disposition?.disposition !== 'exclusion') errors.push(`research ${snapshot.id}: excluded group ${group.model_id} is not an exclusion`);
      if (['verify_before_publish', 'research_queue'].includes(group.dashboard_status) && disposition?.disposition !== 'candidate') errors.push(`research ${snapshot.id}: unresolved group ${group.model_id} must remain a candidate`);
    }
    if (snapshot.priority_additions?.length !== 35) errors.push(`research ${snapshot.id}: expected 35 priority additions`);
    if (snapshot.titanium_additions?.length !== 13) errors.push(`research ${snapshot.id}: expected 13 titanium additions`);
    if (snapshot.missing_china_price_targets?.length !== 35) errors.push(`research ${snapshot.id}: expected 35 missing-price targets`);
  }

  const accuracyValues = new Set(['exact-variant', 'exact-platform', 'same-platform', 'same-model-different-color', 'same-model-different-market-build', 'illustrative']);
  const mediaValues = new Set(['official-product-photo', 'retailer-product-photo', 'community-post-photo', 'project-placeholder']);
  const rightsValues = new Set(['project-owned', 'contributor-owned', 'permission-granted', 'brand-media-license', 'cc-licensed', 'public-domain', 'official-page-embed', 'retailer-page-embed', 'public-post-embed', 'public-post-quotation', 'source-attributed-rehost']);
  for (const image of data.images) {
    requireFields('image', image, ['role', 'subject_accuracy', 'media_type', 'hosting', 'source_id', 'rights', 'credit', 'alt', 'reviewed_at']);
    const targetKeys = ['platform_id', 'candidate_id'].filter((key) => image[key] !== undefined);
    if (targetKeys.length !== 1) errors.push(`image ${image.id}: target must identify exactly one platform or candidate`);
    if (image.platform_id !== undefined && !platformIds.has(image.platform_id)) errors.push(`image ${image.id}: missing platform ${image.platform_id}`);
    if (image.candidate_id !== undefined && !candidateIds.has(image.candidate_id)) errors.push(`image ${image.id}: missing candidate ${image.candidate_id}`);
    if (!['primary', 'gallery'].includes(image.role)) errors.push(`image ${image.id}: unsupported role ${image.role}`);
    if (image.buyer_visibility !== undefined && !['show', 'omit'].includes(image.buyer_visibility)) errors.push(`image ${image.id}: invalid buyer_visibility`);
    if (!accuracyValues.has(image.subject_accuracy)) errors.push(`image ${image.id}: invalid subject_accuracy`);
    if (!mediaValues.has(image.media_type)) errors.push(`image ${image.id}: invalid media_type`);
    if (!isDate(image.reviewed_at)) errors.push(`image ${image.id}: invalid reviewed_at`);
    if (!sourceIds.has(image.source_id)) errors.push(`image ${image.id}: missing source ${image.source_id}`);
    if (image.source_media_page_url !== undefined && (typeof image.source_media_page_url !== 'string' || !image.source_media_page_url.startsWith('https://'))) errors.push(`image ${image.id}: source media page must use HTTPS`);
    if (!isObject(image.rights) || !rightsValues.has(image.rights?.status)) errors.push(`image ${image.id}: invalid rights status`);
    if (typeof image.alt !== 'string' || image.alt.trim().length < 10) errors.push(`image ${image.id}: alt text is too short`);
    if (typeof image.credit !== 'string' || image.credit.trim().length < 3) errors.push(`image ${image.id}: credit is required`);
    errors.push(...validateImageHealthCheck(image));
    if (image.review_evidence !== undefined) {
      const review = image.review_evidence;
      if (!review || typeof review !== 'object' || Array.isArray(review)) errors.push(`image ${image.id}: review_evidence must be an object`);
      else {
        if (!isDate(review.reviewed_at)) errors.push(`image ${image.id}: invalid review_evidence.reviewed_at`);
        if (typeof review.conclusion !== 'string' || !review.conclusion.trim()) errors.push(`image ${image.id}: review_evidence.conclusion is required`);
        if (!Array.isArray(review.source_ids) || !review.source_ids.length) errors.push(`image ${image.id}: review_evidence.source_ids is required`);
        for (const sourceId of review.source_ids ?? []) if (!sourceIds.has(sourceId)) errors.push(`image ${image.id}: missing review source ${sourceId}`);
      }
    }
    for (const variantId of image.variant_ids ?? []) {
      const variant = variantsById.get(variantId);
      if (!variant) errors.push(`image ${image.id}: missing variant ${variantId}`);
      else if (variant.platform_id !== image.platform_id) errors.push(`image ${image.id}: variant ${variantId} belongs to another platform`);
    }
    if (image.candidate_id !== undefined && image.variant_ids?.length) errors.push(`image ${image.id}: candidate image cannot target variants`);
    const mode = image.hosting?.mode;
    if (image.buyer_visibility !== 'omit' && mode === 'remote') errors.push(`image ${image.id}: displayed product images must be locally hosted`);
    if (mode === 'remote') {
      if (!['official-page-embed', 'retailer-page-embed', 'public-post-embed', 'public-post-quotation', 'permission-granted', 'brand-media-license', 'cc-licensed', 'public-domain'].includes(image.rights?.status)) errors.push(`image ${image.id}: remote image has incompatible rights status`);
      try {
        const parsed = new URL(image.hosting.remote_url);
        if (parsed.protocol !== 'https:') errors.push(`image ${image.id}: remote URL must use HTTPS`);
      } catch { errors.push(`image ${image.id}: invalid remote URL`); }
      if (image.rights?.status === 'public-post-quotation') {
        const variants = image.hosting?.variants;
        if (!Array.isArray(variants) || variants.length !== 2) {
          errors.push(`image ${image.id}: public-post quotation needs card and detail variants`);
        } else {
          const purposes = new Set();
          for (const variant of variants) {
            purposes.add(variant?.purpose);
            const byteLimit = variant?.purpose === 'card' ? 40_000 : variant?.purpose === 'detail' ? 88_000 : 0;
            const widthLimit = variant?.purpose === 'card' ? 480 : variant?.purpose === 'detail' ? 1200 : 0;
            if (!byteLimit) errors.push(`image ${image.id}: invalid media variant purpose`);
            if (!Number.isInteger(variant?.bytes) || variant.bytes < 1 || variant.bytes > byteLimit) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} variant exceeds its byte budget`);
            if (!Number.isInteger(variant?.width) || variant.width < 1 || variant.width > widthLimit) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} variant has invalid width`);
            if (!Number.isInteger(variant?.height) || variant.height < 1 || variant.height > 2400) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} variant has invalid height`);
            if (variant?.format !== 'image/webp') errors.push(`image ${image.id}: quotation variants must be WebP`);
            if (!/^[a-f0-9]{64}$/.test(variant?.sha256 ?? '')) errors.push(`image ${image.id}: quotation variant needs a SHA-256 digest`);
            try {
              const parsed = new URL(variant?.url);
              if (parsed.protocol !== 'https:' || parsed.hostname !== 'china-bike-media.161-97-123-19.sslip.io') errors.push(`image ${image.id}: quotation variant must use the approved media origin`);
              if (!/^\/media\/xhs\/[a-z0-9][a-z0-9-]*\/[a-f0-9]{16}-(?:card|detail)-w\d+\.webp$/.test(parsed.pathname)) errors.push(`image ${image.id}: quotation variant URL is not immutable`);
            } catch { errors.push(`image ${image.id}: invalid quotation variant URL`); }
          }
          if (purposes.size !== 2 || !purposes.has('card') || !purposes.has('detail')) errors.push(`image ${image.id}: public-post quotation needs one card and one detail variant`);
          const detail = variants.find((variant) => variant.purpose === 'detail');
          if (detail && image.hosting.remote_url !== detail.url) errors.push(`image ${image.id}: remote_url must be the detail variant`);
        }
        const quotation = image.editorial_quotation;
        if (quotation?.purpose !== 'editorial-identification-and-commentary'
          || quotation?.scope !== 'one-compressed-public-post-photo'
          || quotation?.source_link_required !== true
          || quotation?.no_license_asserted !== true) errors.push(`image ${image.id}: incomplete editorial quotation record`);
        try {
          const route = new URL(quotation?.removal_route);
          if (route.protocol !== 'https:') errors.push(`image ${image.id}: removal route must use HTTPS`);
        } catch { errors.push(`image ${image.id}: invalid removal route`); }
        const privacy = image.privacy_review;
        if (!isDate(privacy?.reviewed_at)
          || privacy?.embedded_metadata !== 'stripped'
          || privacy?.faces !== 'none-visible'
          || privacy?.vehicle_registration !== 'none-visible'
          || privacy?.account_identifiers !== 'none-visible'
          || privacy?.location_identifiers !== 'none-visible') errors.push(`image ${image.id}: incomplete privacy review`);
        const source = sourcesById.get(image.source_id);
        if (image.media_type !== 'community-post-photo' || !/^https:\/\/www\.xiaohongshu\.com\/explore\/[a-f0-9]{24}$/.test(source?.url ?? '')) {
          errors.push(`image ${image.id}: public-post quotation needs an exact public XHS source`);
        }
      }
    } else if (mode === 'local') {
      const localPath = image.hosting?.local_path;
      if (typeof localPath !== 'string' || !localPath.startsWith('/assets/images/')) errors.push(`image ${image.id}: invalid local_path`);
      else if (!fs.existsSync(path.join(root, localPath.replace(/^\//, '')))) errors.push(`image ${image.id}: missing local asset ${localPath}`);
      if (['official-page-embed', 'retailer-page-embed', 'public-post-embed', 'public-post-quotation'].includes(image.rights?.status)) errors.push(`image ${image.id}: third-party remote image cannot be stored locally`);
      if (image.rights?.status === 'source-attributed-rehost') {
        const variants = image.hosting?.variants;
        const localPattern = /^\/assets\/images\/sourced\/(xhs|taobao|xianyu|official|retailer)\/[a-z0-9][a-z0-9-]*\/[a-f0-9]{16}-(card|detail)-w\d+\.avif$/;
        if (!Array.isArray(variants) || variants.length !== 2) {
          errors.push(`image ${image.id}: sourced rehost needs card and detail variants`);
        } else {
          const purposes = new Set();
          for (const variant of variants) {
            purposes.add(variant?.purpose);
            const productPhoto = ['official', 'retailer'].includes(localPattern.exec(localPath ?? '')?.[1]);
            const byteLimit = variant?.purpose === 'card' ? (productPhoto ? 100_000 : 40_000) : variant?.purpose === 'detail' ? (productPhoto ? 400_000 : 88_000) : 0;
            const widthLimit = variant?.purpose === 'card' ? 480 : variant?.purpose === 'detail' ? 1200 : 0;
            const match = localPattern.exec(variant?.url ?? '');
            if (!byteLimit) errors.push(`image ${image.id}: invalid sourced variant purpose`);
            if (!match || match[2] !== variant?.purpose) errors.push(`image ${image.id}: sourced variant path is not immutable`);
            if (!Number.isInteger(variant?.bytes) || variant.bytes < 1 || variant.bytes > byteLimit) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} sourced variant exceeds its byte budget`);
            if (!Number.isInteger(variant?.width) || variant.width < 1 || variant.width > widthLimit) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} sourced variant has invalid width`);
            if (!Number.isInteger(variant?.height) || variant.height < 1 || variant.height > 2400) errors.push(`image ${image.id}: ${variant?.purpose ?? 'unknown'} sourced variant has invalid height`);
            if (variant?.format !== 'image/avif') errors.push(`image ${image.id}: sourced variants must be AVIF`);
            if (!/^[a-f0-9]{64}$/.test(variant?.sha256 ?? '')) errors.push(`image ${image.id}: sourced variant needs a SHA-256 digest`);
            if (match && !fs.existsSync(path.join(root, variant.url.replace(/^\//, '')))) errors.push(`image ${image.id}: missing sourced variant ${variant.url}`);
            else if (match && /^[a-f0-9]{64}$/.test(variant?.sha256 ?? '') && derivativeContentMismatch(variant)) errors.push(`image ${image.id}: sourced variant ${variant.url} bytes do not match its recorded digest`);
          }
          if (purposes.size !== 2 || !purposes.has('card') || !purposes.has('detail')) errors.push(`image ${image.id}: sourced rehost needs one card and one detail variant`);
          const detail = variants.find((variant) => variant.purpose === 'detail');
          if (detail && localPath !== detail.url) errors.push(`image ${image.id}: local_path must be the detail variant`);
          const source = sourcesById.get(image.source_id);
          const sourceUrl = source?.url ?? '';
          const channel = localPattern.exec(localPath ?? '')?.[1];
          const sourceMatches = channel === 'xhs'
            ? /^https:\/\/www\.xiaohongshu\.com\/explore\/[a-f0-9]{24}$/.test(sourceUrl)
            : channel === 'taobao'
              ? /^https:\/\/(?:item\.taobao\.com|detail\.tmall\.com)\/item\.htm\?id=\d+$/.test(sourceUrl)
              : channel === 'xianyu'
                ? /^https:\/\/www\.goofish\.com\/item\?id=\d+$/.test(sourceUrl)
                : ['official', 'retailer'].includes(channel) && sourceUrl.startsWith('https://');
          if (!sourceMatches) errors.push(`image ${image.id}: sourced rehost needs a matching identity-safe public source`);
          if (['official', 'retailer'].includes(channel)
            && (image.media_type !== `${channel}-product-photo`
              || !image.source_media_url?.startsWith('https://')
              || !/^[a-f0-9]{64}$/.test(image.source_media_sha256 ?? '')
              || image.editorial_quotation?.scope !== 'one-compressed-product-photo'
              || image.editorial_quotation?.no_license_asserted !== true)) errors.push(`image ${image.id}: incomplete product-photo provenance`);
        }
        const quotation = image.editorial_quotation;
        if (quotation?.purpose !== 'editorial-identification-and-commentary'
          || quotation?.source_link_required !== true) errors.push(`image ${image.id}: incomplete sourced editorial record`);
        try {
          const route = new URL(quotation?.removal_route);
          if (route.protocol !== 'https:') errors.push(`image ${image.id}: removal route must use HTTPS`);
        } catch { errors.push(`image ${image.id}: invalid removal route`); }
        const privacy = image.privacy_review;
        if (!isDate(privacy?.reviewed_at)
          || privacy?.embedded_metadata !== 'stripped'
          || privacy?.faces !== 'none-visible'
          || privacy?.vehicle_registration !== 'none-visible'
          || privacy?.account_identifiers !== 'none-visible'
          || privacy?.location_identifiers !== 'none-visible') errors.push(`image ${image.id}: incomplete privacy review`);
        if (!['community-post-photo', 'retailer-product-photo', 'official-product-photo'].includes(image.media_type)) errors.push(`image ${image.id}: sourced rehost needs a community, retailer, or official photo`);
      } else if (localPath?.startsWith('/assets/images/sourced/')) {
        errors.push(`image ${image.id}: sourced local media needs source-attributed-rehost rights status`);
      }
    } else errors.push(`image ${image.id}: hosting mode must be remote or local`);
  }

  for (const platform of data.platforms) {
    if (!data.images.some((image) => image.platform_id === platform.id && image.role === 'primary')) errors.push(`platform ${platform.id}: no primary visual`);
  }

  const youtubeIds = new Set();
  const xhsPostIds = new Set();
  const platformVideoCounts = new Map();
  const wheelsetVideoCounts = new Map();
  const wheelsetIds = new Set((data.wheelsets ?? []).map((wheelset) => wheelset.id));
  const videoFormats = new Set(['hands-on-review', 'long-term-review', 'model-overview', 'build-and-ride', 'workshop-guide', 'topic-explainer']);
  const videoRelationships = new Set(['retailer-linked', 'brand-published', 'product-supplied', 'publication-review', 'owner-review', 'community-post', 'unknown']);
  for (const video of data.videos) {
    requireFields('video', video, [
      'provider', 'title', 'channel_name', 'url', 'language', 'accessed_at', 'target',
      'match', 'format', 'relationship', 'disclosure', 'disclosure_url', 'summary'
    ]);
    if (video.provider === 'youtube') {
      requireFields('YouTube video', video, ['youtube_video_id', 'channel_url']);
      if (typeof video.youtube_video_id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(video.youtube_video_id)) errors.push(`video ${video.id}: invalid YouTube video ID`);
      if (youtubeIds.has(video.youtube_video_id)) errors.push(`video ${video.id}: duplicate YouTube video ID ${video.youtube_video_id}`);
      youtubeIds.add(video.youtube_video_id);
      if (video.url !== `https://www.youtube.com/watch?v=${video.youtube_video_id}`) errors.push(`video ${video.id}: URL must match its YouTube video ID`);
      try {
        const channel = new URL(video.channel_url);
        if (channel.protocol !== 'https:' || !['www.youtube.com', 'youtube.com'].includes(channel.hostname)) errors.push(`video ${video.id}: invalid YouTube channel URL`);
      } catch { errors.push(`video ${video.id}: invalid channel URL`); }
      const player = video.open_graph_player;
      if (player !== undefined && (player?.type !== 'text/html' || !Number.isInteger(player.width) || player.width < 1
        || !Number.isInteger(player.height) || player.height < 1 || !isDate(player.verified_at))) errors.push(`video ${video.id}: invalid open_graph_player`);
    } else if (video.provider === 'xhs') {
      requireFields('XHS video', video, ['xhs_post_id', 'source_capture_archive', 'source_archive_sha256']);
      if (typeof video.xhs_post_id !== 'string' || !/^[a-f0-9]{24}$/.test(video.xhs_post_id)) errors.push(`video ${video.id}: invalid XHS post ID`);
      if (xhsPostIds.has(video.xhs_post_id)) errors.push(`video ${video.id}: duplicate XHS post ID ${video.xhs_post_id}`);
      xhsPostIds.add(video.xhs_post_id);
      if (video.url !== `https://www.xiaohongshu.com/explore/${video.xhs_post_id}`) errors.push(`video ${video.id}: URL must match its XHS post ID`);
      if (video.disclosure_url !== video.url) errors.push(`video ${video.id}: XHS disclosure must link to its source post`);
      if (typeof video.source_capture_archive !== 'string' || !/^xhs-complete-[^/]+\.zip$/.test(video.source_capture_archive)) errors.push(`video ${video.id}: invalid source archive name`);
      if (typeof video.source_archive_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(video.source_archive_sha256)) errors.push(`video ${video.id}: invalid source archive hash`);
      if (video.youtube_video_id !== undefined || video.timestamps !== undefined || video.open_graph_player !== undefined) errors.push(`video ${video.id}: XHS link must not carry YouTube player metadata`);
    } else errors.push(`video ${video.id}: unsupported provider ${video.provider}`);
    if (!isDate(video.accessed_at)) errors.push(`video ${video.id}: invalid accessed_at`);
    if (video.published_at !== undefined && !isDate(video.published_at)) errors.push(`video ${video.id}: invalid published_at`);
    if (!videoFormats.has(video.format)) errors.push(`video ${video.id}: invalid format`);
    if (!videoRelationships.has(video.relationship)) errors.push(`video ${video.id}: invalid relationship`);
    if (video.timestamps !== undefined) {
      if (!Array.isArray(video.timestamps)) errors.push(`video ${video.id}: timestamps must be an array`);
      else for (const timestamp of video.timestamps) {
        if (!isObject(timestamp) || typeof timestamp.label !== 'string' || !timestamp.label.trim() || typeof timestamp.at_seconds !== 'number' || timestamp.at_seconds < 0) {
          errors.push(`video ${video.id}: invalid timestamp`);
        }
      }
    }
    errors.push(...validateVideoEvidence(video, isDate));
    if (typeof video.summary !== 'string' || video.summary.trim().length < 30) errors.push(`video ${video.id}: summary is too short`);
    if (typeof video.disclosure !== 'string' || video.disclosure.trim().length < 20) errors.push(`video ${video.id}: disclosure is too short`);
    try {
      const disclosureUrl = new URL(video.disclosure_url);
      if (disclosureUrl.protocol !== 'https:') errors.push(`video ${video.id}: disclosure URL must use HTTPS`);
    } catch { errors.push(`video ${video.id}: invalid disclosure URL`); }

    const target = isObject(video.target) ? video.target : {};
    const targetKeys = ['platform_id', 'variant_id', 'candidate_id', 'wheelset_id'].filter((key) => target[key] !== undefined);
    if (targetKeys.length !== 1) errors.push(`video ${video.id}: target must identify exactly one platform, variant, candidate, or wheelset`);
    if (target.platform_id !== undefined) {
      if (!platformIds.has(target.platform_id)) errors.push(`video ${video.id}: missing platform ${target.platform_id}`);
      if (video.match !== 'exact-platform') errors.push(`video ${video.id}: platform target must use exact-platform match`);
      if (video.provider === 'youtube') platformVideoCounts.set(target.platform_id, (platformVideoCounts.get(target.platform_id) ?? 0) + 1);
    }
    if (target.variant_id !== undefined) {
      if (!variantIds.has(target.variant_id)) errors.push(`video ${video.id}: missing variant ${target.variant_id}`);
      if (video.match !== 'exact-variant') errors.push(`video ${video.id}: variant target must use exact-variant match`);
    }
    if (target.candidate_id !== undefined) {
      if (!candidateIds.has(target.candidate_id)) errors.push(`video ${video.id}: missing candidate ${target.candidate_id}`);
      if (video.match !== 'exact-model-lead') errors.push(`video ${video.id}: candidate target must use exact-model-lead match`);
      const candidate = data.candidates.find((item) => item.id === target.candidate_id);
      if (candidate && !(candidate.video_ids ?? []).includes(video.id)) errors.push(`video ${video.id}: candidate ${target.candidate_id} does not link this video`);
    }
    if (target.wheelset_id !== undefined) {
      if (!wheelsetIds.has(target.wheelset_id)) errors.push(`video ${video.id}: missing wheelset ${target.wheelset_id}`);
      if (video.match !== 'exact-wheelset') errors.push(`video ${video.id}: wheelset target must use exact-wheelset match`);
      if (video.provider !== 'youtube') errors.push(`video ${video.id}: wheelset videos must be YouTube embeds`);
      wheelsetVideoCounts.set(target.wheelset_id, (wheelsetVideoCounts.get(target.wheelset_id) ?? 0) + 1);
    }
  }
  // Model pages embed the first two videos lazily and load the rest only on request.
  for (const [platformId, count] of platformVideoCounts) {
    if (count > MAX_MODEL_VIDEOS) errors.push(`platform ${platformId}: more than ${MAX_MODEL_VIDEOS} curated videos`);
  }
  for (const candidate of data.candidates ?? []) {
    if ((candidate.video_ids ?? []).length > MAX_MODEL_VIDEOS) errors.push(`candidate ${candidate.id}: more than ${MAX_MODEL_VIDEOS} curated videos`);
  }
  for (const collection of data.opinions ?? []) {
    errors.push(...validateOpinionCollection(collection, { platformIds, candidateIds, variantIds, videoIds: new Set(data.videos.map((video) => video.id)), isDate }));
  }
  const opinionTargets = new Set();
  for (const collection of data.opinions ?? []) {
    const key = collection.target?.platform_id ?? collection.target?.candidate_id;
    if (opinionTargets.has(key)) errors.push(`opinions ${collection.id}: duplicate collection for ${key}`);
    opinionTargets.add(key);
  }
  for (const [wheelsetId, count] of wheelsetVideoCounts) {
    if (count > 2) errors.push(`wheelset ${wheelsetId}: more than two curated videos`);
  }

  for (const recommendation of data.recommendations) if (!variantIds.has(recommendation.variant_id)) errors.push(`recommendation ${recommendation.id}: missing variant ${recommendation.variant_id}`);
  for (const variant of data.variants) if (!data.prices.some((price) => price.variant_id === variant.id)) errors.push(`variant ${variant.id}: no price record`);
  errors.push(...validateRegionalPricing(data));
  errors.push(...validateNameAliases(data));
  errors.push(...validateCategoryMemberships(data));
  return errors;
}

// Drop-bar road and gravel bikes can share categories; other disciplines stay apart.
const categoryDisciplines = { road: 'drop-bar', gravel: 'drop-bar' };
const WIDE_CLEARANCE_MM = 35;
const wideClearanceCategories = new Set(['aero-wide-clearance', 'all-road']);

function recordedMaximumClearance(type, record) {
  if (type === 'candidate') {
    const limits = record.facts?.tire_clearance_drivetrain_limits_mm ?? {};
    return Math.max(record.facts?.tire_clearance_mm ?? 0, limits.single ?? 0, limits.double ?? 0);
  }
  const clearance = record.tire_clearance ?? {};
  const limits = clearance.drivetrain_limits_mm ?? {};
  return Math.max(clearance.published_max_mm ?? 0, clearance.published_rear_max_mm ?? 0, limits.single ?? 0, limits.double ?? 0);
}

// Each extra category is a reviewed, sourced membership; it never replaces the primary category.
export function validateCategoryMemberships(data) {
  const errors = [];
  const sourceIds = new Set(data.sources.map((source) => source.id));
  const supported = new Set(supportedCategories);
  const records = [
    ...data.platforms.map((record) => ({ type: 'platform', record })),
    ...data.candidates.map((record) => ({ type: 'candidate', record }))
  ];
  for (const { type, record } of records) {
    if (record.additional_categories === undefined) continue;
    const label = `${type} ${record.id}`;
    const primary = String(record.category ?? '').split('|').filter(Boolean);
    if (!Array.isArray(record.additional_categories) || !record.additional_categories.length || !primary.length) {
      errors.push(`${label}: additional_categories needs a primary category and at least one membership`);
      continue;
    }
    const discipline = (category) => categoryDisciplines[categoryFamily(category)] ?? categoryFamily(category);
    const seen = new Set(primary);
    for (const membership of record.additional_categories) {
      const category = membership?.category;
      if (!isObject(membership) || !supported.has(category)) {
        errors.push(`${label}: unsupported additional category ${JSON.stringify(category)}`);
        continue;
      }
      if (seen.has(category)) errors.push(`${label}: additional category ${category} repeats a membership`);
      seen.add(category);
      if (discipline(category) !== discipline(primary[0])) errors.push(`${label}: ${category} is a different discipline from ${primary[0]}`);
      if (typeof membership.basis !== 'string' || !membership.basis.trim() || membership.basis.length > 320) errors.push(`${label}: ${category} needs a concise basis`);
      if (!isDate(membership.reviewed_at)) errors.push(`${label}: ${category} needs reviewed_at`);
      if (!Array.isArray(membership.source_ids) || !membership.source_ids.length || membership.source_ids.some((id) => !sourceIds.has(id))) {
        errors.push(`${label}: ${category} needs existing source_ids`);
      }
      if (wideClearanceCategories.has(category) && recordedMaximumClearance(type, record) < WIDE_CLEARANCE_MM) {
        errors.push(`${label}: ${category} needs a recorded maximum tire clearance of at least ${WIDE_CLEARANCE_MM} mm`);
      }
    }
  }
  return errors;
}

// Alternate names must come from the record's own evidence, never from a guess,
// and must not point at a different catalog identity.
export function validateNameAliases(data) {
  const errors = [];
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const opinionTitles = (key, id) => (data.opinions ?? [])
    .filter((collection) => collection.target?.[key] === id)
    .flatMap((collection) => (collection.opinions ?? []).map((opinion) => opinion.title));
  const records = [
    ...data.brands.map((record) => ({ type: 'brand', record, sourceIds: record.source_ids, extra: [] })),
    ...data.platforms.map((record) => ({ type: 'platform', record, sourceIds: record.source_ids, extra: opinionTitles('platform_id', record.id) })),
    ...data.variants.map((record) => ({
      type: 'variant', record,
      sourceIds: [...(record.source_ids ?? []), ...(data.platforms.find((platform) => platform.id === record.platform_id)?.source_ids ?? [])],
      extra: opinionTitles('platform_id', record.platform_id)
    })),
    ...data.candidates.map((record) => ({ type: 'candidate', record, sourceIds: record.source_ids, extra: opinionTitles('candidate_id', record.id) }))
  ];
  // Names and aliases already claimed by each record, for the cross-record check.
  const owners = new Map();
  const claim = (name, owner) => {
    const key = normalizeCatalogSearch(name);
    if (key) owners.set(key, [...(owners.get(key) ?? []), owner]);
  };
  for (const { type, record } of records) {
    claim(record.name, `${type}:${record.id}`);
    for (const alias of Array.isArray(record.aliases) ? record.aliases : []) claim(alias, `${type}:${record.id}`);
  }
  for (const { type, record, sourceIds, extra } of records) {
    const label = `${type} ${record.id}`;
    if (record.alias_note !== undefined && (typeof record.alias_note !== 'string' || !record.alias_note.trim() || record.alias_note.length > 260 || !record.aliases)) {
      errors.push(`${label}: alias_note needs aliases and at most 260 characters`);
    }
    if (record.aliases === undefined) continue;
    if (!Array.isArray(record.aliases) || !record.aliases.length || record.aliases.length > 6) {
      errors.push(`${label}: aliases must be a list of one to six names`);
      continue;
    }
    const evidence = normalizeCatalogSearch([
      ...(sourceIds ?? []).map((id) => sources.get(id)).filter(Boolean).flatMap((source) => [source.title, source.notes, source.publisher]),
      ...extra
    ].join(' '));
    const seen = new Set();
    for (const alias of record.aliases) {
      const key = normalizeCatalogSearch(alias);
      if (typeof alias !== 'string' || alias !== alias.trim() || alias.length > 60 || !key) {
        errors.push(`${label}: invalid alias ${JSON.stringify(alias)}`);
        continue;
      }
      if (seen.has(key) || key === normalizeCatalogSearch(record.name)) errors.push(`${label}: alias ${alias} repeats its name or another alias`);
      seen.add(key);
      if (!evidence.includes(key)) errors.push(`${label}: alias ${alias} is not attested by its own sources`);
      const others = (owners.get(key) ?? []).filter((owner) => owner !== `${type}:${record.id}`);
      if (others.length) errors.push(`${label}: alias ${alias} also names ${others.join(', ')}`);
    }
  }
  return errors;
}

function choosePrimaryImage(images, variantId) {
  return images.find((image) => image.role === 'primary' && image.variant_ids?.includes(variantId) && image.subject_accuracy === 'exact-variant')
    ?? images.find((image) => image.role === 'primary' && image.variant_ids?.includes(variantId))
    ?? images.find((image) => image.role === 'primary' && !(image.variant_ids?.length))
    ?? images.find((image) => image.role === 'primary')
    ?? null;
}

export function priceBounds(price) {
  if (!price) return [undefined, undefined];
  const low = price.amount_cny ?? price.low_cny;
  const high = price.amount_cny ?? price.high_cny ?? price.low_cny;
  return [low, high];
}

export function framesetBuildAssumption(data = loadDataset()) {
  return data.meta.frameset_build_assumption;
}

export function allInPriceFor(variant, price, data = loadDataset()) {
  const [rawLow, rawHigh] = priceBounds(price);
  if (rawLow === undefined) {
    return {
      estimated: variant.kind === 'frameset',
      low: undefined,
      high: undefined,
      midpoint: Number.POSITIVE_INFINITY,
      buildAmount: variant.kind === 'frameset' ? framesetBuildAssumption(data).amount_cny : 0,
      frameLow: rawLow,
      frameHigh: rawHigh
    };
  }
  const buildAmount = variant.kind === 'frameset' ? framesetBuildAssumption(data).amount_cny : 0;
  const low = rawLow + buildAmount;
  const high = priceEvidence(price).starting ? undefined : (rawHigh ?? rawLow) + buildAmount;
  return {
    estimated: variant.kind === 'frameset',
    low,
    high,
    midpoint: high === undefined ? Number.POSITIVE_INFINITY : Math.round((low + high) / 2),
    starting: priceEvidence(price).starting,
    buildAmount,
    frameLow: rawLow,
    frameHigh: rawHigh ?? rawLow
  };
}

export function joinProducts(data = loadDataset()) {
  const brands = new Map(data.brands.map((item) => [item.id, item]));
  const platforms = new Map(data.platforms.map((item) => [item.id, item]));
  const sources = new Map(data.sources.map((item) => [item.id, item]));
  return data.variants.map((variant) => {
    const platform = platforms.get(variant.platform_id);
    if (!platform) throw new Error(`Missing platform ${variant.platform_id}`);
    const brand = brands.get(platform.brand_id);
    if (!brand) throw new Error(`Missing brand ${platform.brand_id}`);
    const prices = data.prices.filter((price) => price.variant_id === variant.id && !price.market_ids).sort(latestPriceFirst);
    const latestPrice = prices[0];
    const platformImages = data.images.filter((image) => image.platform_id === platform.id && image.buyer_visibility !== 'omit');
    const selectedImage = choosePrimaryImage(platformImages, variant.id);
    const image = selectedImage ? {
      ...selectedImage,
      display_accuracy: selectedImage.subject_accuracy === 'illustrative'
        ? 'illustrative'
        : selectedImage.variant_ids?.includes(variant.id)
          ? selectedImage.subject_accuracy
          : 'same-platform'
    } : null;
    const galleryImages = platformImages
      .filter((item) => item.role === 'gallery' && (!(item.variant_ids?.length) || item.variant_ids.includes(variant.id)))
      .sort((a, b) => (a.sort_order ?? Number.POSITIVE_INFINITY) - (b.sort_order ?? Number.POSITIVE_INFINITY) || a.id.localeCompare(b.id))
      .map((item) => ({
        ...item,
        display_accuracy: item.variant_ids?.includes(variant.id)
          ? item.subject_accuracy
          : item.subject_accuracy === 'exact-variant'
            ? 'same-platform'
            : item.subject_accuracy,
        source: sources.get(item.source_id) ?? null
      }));
    const sourceIds = new Set([
      ...(variant.source_ids ?? []),
      ...(platform.source_ids ?? []),
      ...prices.flatMap((price) => price.source_ids ?? []),
      ...(image?.source_id ? [image.source_id] : []),
      ...galleryImages.map((item) => item.source_id)
    ]);
    // Videos with verified Open Graph player data stay featured; the rest follow by date.
    const videos = data.videos
      .filter((video) => video.target?.platform_id === platform.id || video.target?.variant_id === variant.id)
      .sort(featuredVideoOrder);
    const opinions = (data.opinions ?? []).find((collection) => collection.target?.platform_id === platform.id) ?? null;
    return {
      variant,
      platform,
      brand,
      categories: categoryMemberships(platform),
      prices,
      latestPrice,
      allInPrice: allInPriceFor(variant, latestPrice, data),
      image,
      imageSource: image ? sources.get(image.source_id) ?? null : null,
      galleryImages,
      videos,
      opinions,
      sources: [...sourceIds].map((id) => sources.get(id)).filter(Boolean)
    };
  }).sort((a, b) => a.allInPrice.midpoint - b.allInPrice.midpoint);
}

const UNRESOLVED_IDENTITY_STATUSES = ['research-queue', 'needs-exact-model'];

// Identity is an explicit editorial field, never inferred from the record's name.
export function candidateModelIdentity(candidate) {
  if (UNRESOLVED_IDENTITY_STATUSES.includes(candidate.status)) return 'unresolved';
  return candidate.model_identity ?? 'identified';
}

function candidateBrand(candidate, brands) {
  const identity = `${candidate.model_id ?? ''} ${candidate.id ?? ''}`.toLowerCase();
  const candidateName = String(candidate.name ?? '').trim();
  const name = candidateName.toLowerCase();
  const publishedBrand = brands
    .slice()
    .sort((a, b) => b.id.length - a.id.length)
    .find((brand) => {
      const idPattern = new RegExp(`(^|-)${brand.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(-|$)`);
      if (idPattern.test(identity.replaceAll(' ', '-'))) return true;
      const labels = [brand.name, brand.name_zh].filter(Boolean).map((value) => String(value).toLowerCase());
      return labels.some((label) => name === label || name.startsWith(`${label} `) || name.startsWith(`${label} /`));
    });
  if (publishedBrand) return publishedBrand;

  if (!candidateName || /^generic custom seller\b/i.test(candidateName)) return null;
  const multiwordPrefixes = [
    'DE ROSA',
    'Flying Pigeon',
    'Giant',
    'Hi-Light',
    'MY WAY',
    'Quick Pro',
    'ROLLING STONE',
    'TSB / Titan Super Bond',
    'Van Rysel',
    'WEST BIKING',
    'X-TREME / 美涵达',
    '轻鲨 QingSha'
  ];
  const displayName = multiwordPrefixes.find((prefix) => name === prefix.toLowerCase() || name.startsWith(`${prefix.toLowerCase()} `))
    ?? candidateName.split(/\s+/)[0];
  const id = displayName
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id ? { id: `candidate-brand-${id}`, name: displayName } : null;
}

/**
 * Candidate records stay distinct from publication-ready variants, but useful
 * candidates can share the catalog surface. Records pointing at an existing
 * published variant are omitted so one physical configuration never appears
 * twice. A materially distinct configuration can remain visible only when its
 * data record explains the split explicitly.
 */
export function joinCatalogCandidates(data = loadDataset()) {
  const sources = new Map(data.sources.map((item) => [item.id, item]));
  const videosById = new Map(data.videos.map((item) => [item.id, item]));
  return data.candidates
    .filter((candidate) => !candidate.existing_record_id || candidate.catalog_distinct_reason)
    .map((candidate) => {
      const categories = categoryMemberships(candidate);
      const observedPrice = candidate.observed_price ?? null;
      const datedPrices = (data.prices ?? []).filter((record) => record.candidate_id === candidate.id);
      const officialPrice = [candidate.official_price, ...datedPrices].filter(Boolean).sort(latestPriceFirst)[0] ?? null;
      const currentObservedPrice = candidate.current_observed_price ?? null;
      const preferredPrice = candidate.reference_price_kind === 'official'
        ? officialPrice
        : candidate.reference_price_kind === 'observed'
          ? observedPrice
          : null;
      const price = preferredPrice ?? [currentObservedPrice, observedPrice, officialPrice]
        .filter(Boolean)
        .sort((a, b) => String(b.observed_at ?? '').localeCompare(String(a.observed_at ?? '')))[0] ?? null;
      const priceKind = price === observedPrice || price === currentObservedPrice ? 'observed' : price === officialPrice ? 'official' : '';
      const sourceIds = [...new Set([...(candidate.source_ids ?? []), ...datedPrices.flatMap((record) => record.source_ids)])];
      const candidateSources = sourceIds.map((id) => sources.get(id)).filter(Boolean);
      const source = candidateSources.find((item) => item?.url) ?? null;
      const candidateImages = data.images.filter((item) => item.candidate_id === candidate.id && item.buyer_visibility !== 'omit');
      const image = candidateImages.find((item) => item.role === 'primary') ?? null;
      const galleryImages = candidateImages
        .filter((item) => item.role === 'gallery')
        .sort((a, b) => (a.sort_order ?? Number.POSITIVE_INFINITY) - (b.sort_order ?? Number.POSITIVE_INFINITY) || a.id.localeCompare(b.id))
        .map((item) => ({ ...item, source: sources.get(item.source_id) ?? null }));
      const videos = (candidate.video_ids ?? [])
        .map((id) => videosById.get(id))
        .filter(Boolean)
        .sort(featuredVideoOrder);
      const opinions = (data.opinions ?? []).find((collection) => collection.target?.candidate_id === candidate.id) ?? null;
      const priority = candidate.research_priority;
      const hasIdentifiableModel = candidateModelIdentity(candidate) === 'identified';
      const builderEligible = hasIdentifiableModel && candidate.comparison_eligibility?.builder_base !== false;
      return {
        id: `candidate-${candidate.id}`,
        candidate,
        brand: candidateBrand(candidate, data.brands),
        categories,
        category: categories[0] ?? '',
        kind: ['complete-bike', 'frameset'].includes(candidate.type) ? candidate.type : '',
        price,
        priceKind,
        previousPrices: datedPrices.length ? [...datedPrices, candidate.current_observed_price, observedPrice, candidate.official_price]
          .filter((record) => record && record !== price).sort(latestPriceFirst) : [],
        priceMidpoint: candidate.comparison_eligibility?.price === false ? Number.POSITIVE_INFINITY : priceMidpoint(price) ?? Number.POSITIVE_INFINITY,
        source,
        sources: candidateSources,
        image,
        imageSource: image ? sources.get(image.source_id) ?? null : null,
        galleryImages,
        videos,
        opinions,
        identifiableModel: hasIdentifiableModel,
        builderEligible,
        defaultVisible: Boolean(
          officialPrice ||
          (observedPrice && hasIdentifiableModel) ||
          priority === 'high' ||
          priority === 'medium' ||
          sourceIds.length >= 2
        )
      };
    })
    .sort((a, b) => a.priceMidpoint - b.priceMidpoint || a.candidate.name.localeCompare(b.candidate.name));
}

export function priceSortValue(price) { return price?.amount_cny ?? price?.low_cny ?? Number.POSITIVE_INFINITY; }
export function priceMidpoint(price) {
  if (!price) return undefined;
  if (price.amount_cny !== undefined) return price.amount_cny;
  if (price.low_cny !== undefined && price.high_cny !== undefined) return Math.round((price.low_cny + price.high_cny) / 2);
  return price.low_cny;
}
export function formatCny(value) { return value === undefined ? 'Price unknown' : `¥${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)}`; }
export function formatRange(low, high, { estimated = false } = {}) {
  if (low === undefined) return 'Price not verified';
  const prefix = estimated ? 'Est. ' : '';
  if (high === undefined || high === low) return `${prefix}${formatCny(low)}`;
  const number = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  return `${prefix}¥${number(low)}–${number(high)}`;
}
export function formatPrice(price) {
  const [low, high] = priceBounds(price);
  return formatRange(low, high);
}
export function formatAllInPrice(product) {
  return `${product.allInPrice.starting ? 'From ' : ''}${formatRange(product.allInPrice.low, product.allInPrice.high, { estimated: product.allInPrice.estimated })}`;
}
export function maxClearance(platform, layout) {
  const c = platform.tire_clearance;
  if (!c || c.maximum_unverified) return undefined;
  if (layout && c.drivetrain_limits_mm) return c.drivetrain_limits_mm[layout] ?? undefined;
  return c.published_max_mm ?? c.published_rear_max_mm;
}
export function clearanceLabel(platform, layout) {
  const c = platform.tire_clearance;
  if (!c) return 'Not applicable';
  if (layout && c.drivetrain_limits_mm) {
    const mm = maxClearance(platform, layout);
    return `${mm ? `${mm} mm` : 'unknown'} ${layout === 'single' ? '1×' : '2×'}`;
  }
  if (c.drivetrain_limits_mm) return `${c.drivetrain_limits_mm.single ?? 'unknown'}/${c.drivetrain_limits_mm.double ?? 'unknown'} mm (1×/2×)`;
  if (c.published_front_max_mm && c.published_rear_max_mm) return `${c.published_front_max_mm}/${c.published_rear_max_mm} mm`;
  if (c.maximum_unverified && c.stock_nominal_mm) return `${c.stock_nominal_mm} mm stock`;
  if (c.published_max_mm) return `${c.published_max_mm} mm`;
  if (c.stock_nominal_mm) return `${c.stock_nominal_mm} mm stock`;
  return 'Unverified';
}
export function clearanceLongLabel(platform) {
  const c = platform.tire_clearance;
  if (!c) return 'Not recorded for this category';
  if (c.drivetrain_limits_mm) return `${c.drivetrain_limits_mm.single === null ? 'Unknown' : 'Up to ' + c.drivetrain_limits_mm.single + ' mm'} with 1× / ${c.drivetrain_limits_mm.double === null ? 'unknown' : c.drivetrain_limits_mm.double + ' mm'} with 2×`;
  if (c.published_front_max_mm && c.published_rear_max_mm) return `${c.published_front_max_mm} mm front / ${c.published_rear_max_mm} mm rear`;
  if (c.maximum_unverified && c.stock_nominal_mm) return `${c.stock_nominal_mm} mm stock fit; maximum unverified`;
  if (c.published_max_mm) return `Up to ${c.published_max_mm} mm`;
  if (c.stock_nominal_mm) return `${c.stock_nominal_mm} mm stock; maximum unverified`;
  return 'Unverified';
}
export function freshness(observedAt, now = new Date()) {
  if (!observedAt) return { label: 'No price date', key: 'unknown' };
  const observed = new Date(`${observedAt}T00:00:00Z`);
  const days = Math.max(0, Math.floor((now.getTime() - observed.getTime()) / 86_400_000));
  if (days <= 30) return { label: 'Current', key: 'current', days };
  if (days <= 90) return { label: 'Recent', key: 'recent', days };
  if (days <= 180) return { label: 'Historical', key: 'historical', days };
  return { label: 'Old', key: 'old', days };
}

const TRANSCRIPT_STATUSES = new Set(['creator-captions', 'auto-captions', 'no-speech', 'unavailable']);
const TRANSCRIPT_METHODS = new Set(['youtube-transcript-panel', 'youtube-player-captions']);
const TAKEAWAY_KINDS = new Set(['measured', 'fit', 'build', 'ride', 'quality', 'support', 'price', 'claim']);

// Takeaways are paraphrases checked against a locally reviewed transcript; a
// video without an available transcript keeps its summary only.
export function validateVideoEvidence(video, isDate) {
  const errors = [];
  const where = `video ${video.id}`;
  const transcript = video.transcript;
  if (transcript !== undefined) {
    if (video.provider !== 'youtube') errors.push(`${where}: transcript status applies only to YouTube videos`);
    if (!isObject(transcript) || !TRANSCRIPT_STATUSES.has(transcript.status) || !TRANSCRIPT_METHODS.has(transcript.method) || !isDate(transcript.checked_at)) errors.push(`${where}: invalid transcript record`);
    else if (['creator-captions', 'auto-captions'].includes(transcript.status) && (typeof transcript.language !== 'string' || transcript.language.length < 2)) errors.push(`${where}: transcript needs its caption language`);
    if (transcript?.evidence_sha256 !== undefined && (typeof transcript.evidence_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(transcript.evidence_sha256))) errors.push(`${where}: invalid transcript evidence digest`);
    if (transcript?.method === 'youtube-player-captions' && (!/^[a-f0-9]{64}$/.test(transcript.evidence_sha256 ?? '') || transcript.status === 'unavailable')) errors.push(`${where}: player captions need reviewed evidence and an available track`);
    if (transcript?.note !== undefined && (typeof transcript.note !== 'string' || transcript.note.trim().length < 10)) errors.push(`${where}: transcript note is too short`);
  }
  if (video.takeaways !== undefined) {
    if (!['creator-captions', 'auto-captions'].includes(transcript?.status)) errors.push(`${where}: takeaways need a reviewed transcript`);
    if (!Array.isArray(video.takeaways) || !video.takeaways.length || video.takeaways.length > 8) errors.push(`${where}: takeaways must list one to eight points`);
    else for (const item of video.takeaways) {
      if (!isObject(item) || !TAKEAWAY_KINDS.has(item.kind) || typeof item.text !== 'string' || item.text.trim().length < 20 || item.text.length > 320
        || (item.at_seconds !== undefined && (!Number.isFinite(item.at_seconds) || item.at_seconds < 0))
        || Object.keys(item).some((key) => !['kind', 'at_seconds', 'text', 'text_i18n'].includes(key))) errors.push(`${where}: invalid takeaway`);
      // Reviewed translations come for both page languages and for every point of a video, so no
      // localized page mixes translated and English takeaways.
      else if (item.text_i18n !== undefined && (!isObject(item.text_i18n) || Object.keys(item.text_i18n).sort().join() !== 'de,zh-Hans'
        || Object.values(item.text_i18n).some((value) => typeof value !== 'string' || value.trim().length < 8 || value.length > 320))) errors.push(`${where}: invalid takeaway translation`);
    }
    if (Array.isArray(video.takeaways) && video.takeaways.some((item) => item?.text_i18n) && !video.takeaways.every((item) => item?.text_i18n)) errors.push(`${where}: translate all takeaways or none`);
  }
  return errors;
}

// A field report records what a reviewer saw on one exact build. It never
// replaces the recorded maximum and must point at a transcript-checked video
// of the same platform.
export function validateClearanceFieldReports(platform, data, isDate) {
  const reports = platform.tire_clearance?.field_reports;
  if (reports === undefined) return [];
  const where = `platform ${platform.id}`;
  if (!Array.isArray(reports) || !reports.length) return [`${where}: field_reports must be a non-empty array`];
  const variantIds = new Set(data.variants.filter((variant) => variant.platform_id === platform.id).map((variant) => variant.id));
  const errors = [];
  for (const report of reports) {
    const video = data.videos.find((item) => item.id === report?.video_id);
    if (!isObject(report) || Object.keys(report).some((key) => !['video_id', 'at_seconds', 'configuration', 'short', 'summary'].includes(key))) { errors.push(`${where}: invalid clearance field report`); continue; }
    if (!video || !(video.target?.platform_id === platform.id || variantIds.has(video.target?.variant_id))) errors.push(`${where}: field report must cite a video of this platform`);
    else if (!['creator-captions', 'auto-captions'].includes(video.transcript?.status)) errors.push(`${where}: field report video needs a reviewed transcript`);
    if (!Number.isFinite(report.at_seconds) || report.at_seconds < 0) errors.push(`${where}: field report needs a timestamp`);
    if (typeof report.short !== 'string' || !report.short.trim() || report.short.length > 60) errors.push(`${where}: field report short label must be 1-60 characters`);
    for (const key of ['configuration', 'summary']) if (typeof report[key] !== 'string' || report[key].trim().length < 20) errors.push(`${where}: field report ${key} is too short`);
  }
  return errors;
}

// A reviewer's weigh-in of one exact frame, cited to a transcript-checked
// video of the same platform; claimed weights stay separate.
export function validateMeasuredWeights(platform, data) {
  const weights = platform.frame?.measured_weights;
  if (weights === undefined) return [];
  const where = `platform ${platform.id}`;
  if (!Array.isArray(weights) || !weights.length) return [`${where}: measured_weights must be a non-empty array`];
  const variantIds = new Set(data.variants.filter((variant) => variant.platform_id === platform.id).map((variant) => variant.id));
  const errors = [];
  for (const item of weights) {
    if (!isObject(item) || Object.keys(item).some((key) => !['part', 'grams', 'size', 'basis', 'video_id', 'at_seconds'].includes(key))
      || !['frame', 'fork', 'frame-and-fork'].includes(item.part) || !Number.isFinite(item.grams) || item.grams <= 0 || item.grams > 5000
      || typeof item.size !== 'string' || !item.size.trim() || typeof item.basis !== 'string' || item.basis.trim().length < 5
      || !Number.isFinite(item.at_seconds) || item.at_seconds < 0) { errors.push(`${where}: invalid measured weight`); continue; }
    const video = data.videos.find((entry) => entry.id === item.video_id);
    if (!video || !(video.target?.platform_id === platform.id || variantIds.has(video.target?.variant_id))) errors.push(`${where}: measured weight must cite a video of this platform`);
    else if (!['creator-captions', 'auto-captions'].includes(video.transcript?.status)) errors.push(`${where}: measured weight video needs a reviewed transcript`);
  }
  return errors;
}
