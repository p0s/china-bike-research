import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogPhotos, resolveBlogPhoto } from '../src/lib/editorial-images.mjs';
import { loadDataset } from '../src/lib/data.mjs';
import { remoteImageResources } from '../src/lib/image-health.mjs';

const concurrency = 6;
const timeoutMs = 12_000;

export function classifyImageResponse({ status, contentType = '' }) {
  if ([401, 403, 429].includes(status)) return 'host-blocked';
  if (status < 200 || status >= 400) return 'broken';
  return contentType.toLowerCase().startsWith('image/') ? 'healthy' : 'wrong-content-type';
}

export function isBlockingImageResult(result) {
  if (result.id?.startsWith('guide:')) return result.classification !== 'healthy';
  let projectOperated = false;
  try { projectOperated = new URL(result.url).hostname === 'china-bike-media.161-97-123-19.sslip.io'; } catch { /* malformed URLs are handled by data validation */ }
  return ['broken', 'wrong-content-type'].includes(result.classification)
    || (projectOperated && result.classification !== 'healthy');
}

async function requestImage(url, method = 'HEAD', redirect = 'follow') {
  const headers = { 'user-agent': 'china-bike-research-image-health/1.0' };
  if (method === 'GET') headers.range = 'bytes=0-2047';
  const response = await fetch(url, {
    method,
    headers,
    redirect,
    signal: AbortSignal.timeout(timeoutMs)
  });
  const result = {
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    finalUrl: response.url
  };
  if (response.body) await response.body.cancel();
  return result;
}

async function inspect(target) {
  const { id, url } = target;
  try {
    let response = await requestImage(url, 'HEAD', target.guidePhoto ? 'manual' : 'follow');
    let classification = target.guidePhoto && response.status >= 300 && response.status < 400 ? 'broken' : classifyImageResponse(response);
    if (!target.guidePhoto && !['healthy', 'host-blocked'].includes(classification)) {
      response = await requestImage(url, 'GET');
      classification = classifyImageResponse(response);
    }
    return { id, url, classification, ...response };
  } catch (error) {
    return { id, url, classification: 'unreachable', error: error instanceof Error ? error.message : String(error) };
  }
}

async function inspectBatch(images) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < images.length) {
      const target = images[next++];
      results.push(await inspect(target));
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, images.length) }, worker));
  return results.sort((a, b) => a.id.localeCompare(b.id));
}

export function imageHealthTargets(data = loadDataset()) {
  const catalogTargets = data.images
    .filter((image) => image.hosting.mode === 'remote' && image.buyer_visibility !== 'omit')
    .flatMap(remoteImageResources);
  const groupsetTargets = data.groupsets
    .filter((groupset) => groupset.image?.remote_url)
    .map((groupset) => ({ id: `groupset:${groupset.id}`, url: groupset.image.remote_url }));
  const wheelsetTargets = (data.wheelsets ?? [])
    .filter((wheelset) => wheelset.image?.remote_url)
    .map((wheelset) => ({ id: `wheelset:${wheelset.id}`, url: wheelset.image.remote_url }));
  // Tire photos load from their owners' servers: the detail file and any resized thumbnail.
  const tireTargets = (data.tires ?? [])
    .filter((tire) => tire.image?.remote_url)
    .flatMap((tire) => [
      { id: `tire:${tire.id}`, url: tire.image.remote_url },
      ...(tire.image.thumb_url ? [{ id: `tire:${tire.id}:thumb`, url: tire.image.thumb_url }] : [])
    ]);
  return [...catalogTargets, ...groupsetTargets, ...wheelsetTargets, ...tireTargets];
}

export function filterImageHealthTargets(targets, imageIds) {
  if (!imageIds?.length) return targets;
  const requested = new Set(imageIds);
  const selected = targets.filter((target) => [...requested].some((id) => target.id === id || target.id.startsWith(`${id}:`)));
  const found = new Set(selected.flatMap((target) => [...requested].filter((id) => target.id === id || target.id.startsWith(`${id}:`))));
  const unknown = [...requested].filter((id) => !found.has(id));
  if (unknown.length) throw new Error(`unknown remote image id(s): ${unknown.join(', ')}`);
  return selected;
}

export function formatImageHealthJson(results, checkedAt) {
  return JSON.stringify({
    checked_at: checkedAt,
    results: results.map(({ id, url, classification, status, contentType }) => ({
      id, url, classification,
      ...(status === undefined ? {} : { status }),
      ...(contentType === undefined ? {} : { content_type: contentType })
    }))
  }, null, 2);
}

function requestedImageIds(args) {
  const index = args.findIndex((arg) => arg === '--ids' || arg.startsWith('--ids='));
  if (index < 0) return [];
  const value = args[index].startsWith('--ids=') ? args[index].slice(6) : args[index + 1] ?? '';
  return value.split(',').map((id) => id.trim()).filter(Boolean);
}

async function main() {
  const args = process.argv.slice(2);
  const ids = requestedImageIds(args);
  const data = loadDataset();
  const candidates = imageHealthTargets(data);
  // Guide photos are checked one at a time on request. Keep their reviewed host and never follow a redirect.
  if (ids.some((id) => id.startsWith('guide:'))) {
    if (ids.length !== 1) throw new Error('A guide photo check requires one exact ID.');
    const photo = blogPhotos.find((item) => `guide:${item.id}` === ids[0]);
    if (!photo || resolveBlogPhoto({ data }, photo.id).image.hosting.mode !== 'remote') throw new Error('Unknown maker-hosted guide photo.');
    candidates.push({ id: ids[0], url: photo.external.image.hosting.remote_url, guidePhoto: true });
  }
  const targets = filterImageHealthTargets(candidates, ids);
  const results = await inspectBatch(targets);
  const checkedAt = new Date().toISOString().slice(0, 10);
  if (args.includes('--json')) {
    console.log(formatImageHealthJson(results, checkedAt));
    if (args.includes('--strict') && results.some(isBlockingImageResult)) process.exitCode = 1;
    return;
  }
  const summary = Object.fromEntries(['healthy', 'host-blocked', 'wrong-content-type', 'broken', 'unreachable'].map((key) => [key, results.filter((result) => result.classification === key).length]));
  for (const result of results) {
    const detail = result.status ? `${result.status} ${result.contentType || 'unknown content type'}` : result.error;
    console.log(`${result.classification.padEnd(18)} ${result.id} — ${detail}`);
  }
  console.log(`\nChecked ${results.length} remote image resources: ${Object.entries(summary).map(([key, count]) => `${count} ${key}`).join(', ')}.`);
  console.log('Historical third-party sources are excluded when their image records are hidden; other displayed images are served locally. A maker host may refuse this script\'s user agent (host-blocked) while serving browsers normally.');
  if (process.argv.includes('--strict') && results.some(isBlockingImageResult)) process.exitCode = 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
