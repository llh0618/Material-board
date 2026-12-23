import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { BrowserContext, CardType, DropPayload, MaterialCard } from '../src/shared/types';

export interface ParsedDropResult {
  type: CardType;
  title: string;
  content: string;
  sourceUrl: string;
  sourceTitle: string;
  fragmentUrl: string;
  linkUrl: string;
  imageRemoteUrl: string;
  imageDataUrl?: string;
}

const IMAGE_EXT_REGEX = /\.(png|jpe?g|gif|webp|bmp|svg|avif)(\?.*)?$/i;

export function parseCfHtmlSourceUrl(input: Buffer | string): string | null {
  const str = Buffer.isBuffer(input) ? input.toString('utf8') : input;
  if (!str) return null;
  const match = str.match(/^\s*SourceURL:([^\r\n]+)/im);
  if (!match) return null;
  const url = match[1].trim();
  if (/^https?:\/\//i.test(url)) return url;
  return null;
}

export function extractDomain(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

export function cleanText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isHttpUrl(str: string): boolean {
  const s = str.trim();
  if (!s || /\s/.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function encodeFragmentComponent(s: string): string {
  return encodeURIComponent(s).replace(/-/g, '%2D');
}

function trimSnippetForFragment(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  // Remove leading/trailing quotes or bullets that sometimes fail matching
  return normalized.replace(/^[•·\-—\s]+|[•·\-—\s]+$/g, '').trim();
}

export function buildTextFragmentUrl(sourceUrl: string, text: string): string {
  if (!sourceUrl || !isHttpUrl(sourceUrl)) return sourceUrl || '';
  if (sourceUrl.includes(':~:text=')) return sourceUrl;

  const cleaned = trimSnippetForFragment(text);
  if (cleaned.length < 3) return sourceUrl;

  // Use base URL without existing hash so Chromium highlights reliably
  const hashIdx = sourceUrl.indexOf('#');
  const base = hashIdx >= 0 ? sourceUrl.slice(0, hashIdx) : sourceUrl;

  // For multi-paragraph or long selections, use start,end syntax for robustness
  const lines = cleaned
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const target = lines[0] || cleaned;

  if (cleaned.length <= 36 && lines.length === 1) {
    return `${base}#:~:text=${encodeFragmentComponent(cleaned)}`;
  }

  // Pick a clean start and end chunk (respecting word boundaries for English)
  let start = target.slice(0, 18).trim();
  let end = (lines[lines.length - 1] || cleaned).slice(-18).trim();

  if (/^[a-zA-Z0-9\s.,;:'"!?()-]+$/.test(start)) {
    const words = target.split(/\s+/).slice(0, 4).join(' ');
    if (words.length >= 4) start = words;
  }
  if (/^[a-zA-Z0-9\s.,;:'"!?()-]+$/.test(end)) {
    const lastLineWords = (lines[lines.length - 1] || cleaned).split(/\s+/);
    const words = lastLineWords.slice(-4).join(' ');
    if (words.length >= 4) end = words;
  }

  if (!start) return sourceUrl;
  if (!end || end === start) {
    return `${base}#:~:text=${encodeFragmentComponent(start)}`;
  }
  return `${base}#:~:text=${encodeFragmentComponent(start)},${encodeFragmentComponent(end)}`;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstImgSrc(html: string): { src: string; alt: string } | null {
  if (!html) return null;
  const match = html.match(/<img\b[^>]*>/i);
  if (!match) return null;
  const tag = match[0];
  const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i) || tag.match(/\bsrc\s*=\s*([^\s>]+)/i);
  if (!srcMatch) return null;
  const altMatch = tag.match(/\balt\s*=\s*["']([^"']*)["']/i);
  const src = decodeHtmlEntities(srcMatch[1].trim());
  const alt = altMatch ? decodeHtmlEntities(altMatch[1].trim()) : '';
  return src ? { src, alt } : null;
}

function extractFirstAnchor(html: string): { href: string; text: string } | null {
  if (!html) return null;
  const match = html.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
  if (!match) return null;
  const attrs = match[1];
  const inner = match[2];
  const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i) || attrs.match(/\bhref\s*=\s*([^\s>]+)/i);
  if (!hrefMatch) return null;
  const href = decodeHtmlEntities(hrefMatch[1].trim());
  if (!isHttpUrl(href)) return null;
  const text = stripHtmlTags(inner);
  return { href, text };
}

function extractUriListFirst(uriList: string): string {
  if (!uriList) return '';
  const lines = uriList
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  for (const l of lines) {
    if (isHttpUrl(l)) return l;
  }
  return '';
}

function hasSubstantialNonImageHtml(html: string): boolean {
  if (!html) return false;
  const text = stripHtmlTags(html.replace(/<img\b[^>]*>/gi, ''));
  return text.length > 35;
}

export function classifyDropPayload(
  payload: DropPayload,
  browserCtx?: BrowserContext | null,
  cfHtmlSourceUrl?: string | null
): ParsedDropResult | null {
  const plain = cleanText(payload.plainText || '');
  const html = payload.html || '';
  const uri = extractUriListFirst(payload.uriList || '');
  const rawUrl = (payload.url || '').trim();
  const droppedUrl = isHttpUrl(uri) ? uri : isHttpUrl(rawUrl) ? rawUrl : '';

  const sourceFromHtml = cfHtmlSourceUrl || parseCfHtmlSourceUrl(html);
  const sourceUrl = sourceFromHtml || (browserCtx && isHttpUrl(browserCtx.url) ? browserCtx.url : '');
  const sourceTitle = (browserCtx?.title || '').trim() || (sourceUrl ? extractDomain(sourceUrl) : '');

  // 1. Dropped image file(s) from OS or browser
  if (payload.files && payload.files.length > 0) {
    const imgFile = payload.files.find((f) => f.type.startsWith('image/') || IMAGE_EXT_REGEX.test(f.name));
    if (imgFile && imgFile.dataUrl) {
      return {
        type: 'image',
        title: imgFile.name && imgFile.name !== 'image.png' ? imgFile.name.replace(/\.[^.]+$/, '') : '',
        content: '',
        sourceUrl,
        sourceTitle,
        fragmentUrl: sourceUrl,
        linkUrl: '',
        imageRemoteUrl: isHttpUrl(droppedUrl) ? droppedUrl : '',
        imageDataUrl: imgFile.dataUrl,
      };
    }
  }

  // 2. HTML containing <img> without lots of surrounding text (typical Edge image drag)
  const imgInfo = extractFirstImgSrc(html);
  if (imgInfo && !hasSubstantialNonImageHtml(html)) {
    const imgSrc = imgInfo.src;
    if (imgSrc.startsWith('data:image/')) {
      return {
        type: 'image',
        title: imgInfo.alt || '',
        content: '',
        sourceUrl,
        sourceTitle,
        fragmentUrl: sourceUrl,
        linkUrl: '',
        imageRemoteUrl: '',
        imageDataUrl: imgSrc,
      };
    }
    if (isHttpUrl(imgSrc)) {
      return {
        type: 'image',
        title: imgInfo.alt || '',
        content: '',
        sourceUrl: sourceUrl || imgSrc,
        sourceTitle: sourceTitle || extractDomain(imgSrc),
        fragmentUrl: sourceUrl || '',
        linkUrl: '',
        imageRemoteUrl: imgSrc,
      };
    }
  }

  // 3. Direct image URL dropped
  if (droppedUrl && IMAGE_EXT_REGEX.test(droppedUrl) && (!plain || plain === droppedUrl)) {
    return {
      type: 'image',
      title: '',
      content: '',
      sourceUrl: sourceUrl || droppedUrl,
      sourceTitle: sourceTitle || extractDomain(droppedUrl),
      fragmentUrl: sourceUrl || '',
      linkUrl: '',
      imageRemoteUrl: droppedUrl,
    };
  }

  // 4. Dropped link or browser tab URL
  const anchor = extractFirstAnchor(html);
  const plainIsUrlOnly = plain.length > 0 && isHttpUrl(plain) && !plain.includes('\n');

  if (droppedUrl && (plainIsUrlOnly || !plain || (anchor && plain === anchor.text))) {
    const linkTitle =
      (anchor && anchor.href === droppedUrl && anchor.text) ||
      (plain && !plainIsUrlOnly ? plain : '') ||
      (browserCtx && browserCtx.url === droppedUrl ? browserCtx.title : '') ||
      extractDomain(droppedUrl);

    return {
      type: 'link',
      title: linkTitle.slice(0, 120),
      content: droppedUrl,
      sourceUrl: sourceUrl && sourceUrl !== droppedUrl ? sourceUrl : droppedUrl,
      sourceTitle: sourceTitle || extractDomain(droppedUrl),
      fragmentUrl: droppedUrl,
      linkUrl: droppedUrl,
      imageRemoteUrl: '',
    };
  }

  if (plainIsUrlOnly) {
    const linkTitle =
      (anchor && anchor.text) ||
      (browserCtx && browserCtx.url === plain ? browserCtx.title : '') ||
      extractDomain(plain);
    return {
      type: 'link',
      title: linkTitle.slice(0, 120),
      content: plain,
      sourceUrl: plain,
      sourceTitle: sourceTitle || extractDomain(plain),
      fragmentUrl: plain,
      linkUrl: plain,
      imageRemoteUrl: '',
    };
  }

  // 5. Text selection (the primary flow!)
  if (plain) {
    return {
      type: 'text',
      title: '',
      content: plain,
      sourceUrl,
      sourceTitle,
      fragmentUrl: buildTextFragmentUrl(sourceUrl, plain),
      linkUrl: '',
      imageRemoteUrl: '',
    };
  }

  // 6. Anchor fallback if plain text was empty
  if (anchor) {
    return {
      type: 'link',
      title: (anchor.text || extractDomain(anchor.href)).slice(0, 120),
      content: anchor.href,
      sourceUrl: sourceUrl || anchor.href,
      sourceTitle: sourceTitle || extractDomain(anchor.href),
      fragmentUrl: anchor.href,
      linkUrl: anchor.href,
      imageRemoteUrl: '',
    };
  }

  return null;
}

function guessExtFromMime(mime: string, fallbackUrl = ''): string {
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return '.png';
  if (lower.includes('jpeg') || lower.includes('jpg')) return '.jpg';
  if (lower.includes('gif')) return '.gif';
  if (lower.includes('webp')) return '.webp';
  if (lower.includes('svg')) return '.svg';
  if (lower.includes('bmp')) return '.bmp';
  if (lower.includes('avif')) return '.avif';
  const m = fallbackUrl.match(IMAGE_EXT_REGEX);
  if (m) return `.${m[1].toLowerCase().replace('jpeg', 'jpg')}`;
  return '.png';
}

export async function saveImageAsset(
  assetsDir: string,
  parsed: ParsedDropResult
): Promise<{ imageFile: string; imageRemoteUrl: string }> {
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }

  const id = crypto.randomBytes(8).toString('hex');

  // Case A: Data URL from dropped file / clipboard image
  if (parsed.imageDataUrl && parsed.imageDataUrl.startsWith('data:image/')) {
    const match = parsed.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (match) {
      const ext = guessExtFromMime(match[1]);
      const filename = `img_${Date.now()}_${id}${ext}`;
      const fullPath = path.join(assetsDir, filename);
      fs.writeFileSync(fullPath, Buffer.from(match[2], 'base64'));
      return { imageFile: filename, imageRemoteUrl: parsed.imageRemoteUrl };
    }
  }

  // Case B: Download remote image URL with Referer header
  if (parsed.imageRemoteUrl && isHttpUrl(parsed.imageRemoteUrl)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      };
      if (parsed.sourceUrl && isHttpUrl(parsed.sourceUrl)) {
        headers['Referer'] = parsed.sourceUrl;
      }
      const res = await fetch(parsed.imageRemoteUrl, {
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const arrBuf = await res.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length > 64) {
          const ext = guessExtFromMime(contentType, parsed.imageRemoteUrl);
          const filename = `img_${Date.now()}_${id}${ext}`;
          fs.writeFileSync(path.join(assetsDir, filename), buf);
          return { imageFile: filename, imageRemoteUrl: parsed.imageRemoteUrl };
        }
      }
    } catch {
      // Fallback to remote URL if download fails
    }
  }

  return { imageFile: '', imageRemoteUrl: parsed.imageRemoteUrl || '' };
}

export function buildCardFromParsed(
  parsed: ParsedDropResult,
  imageFile: string,
  position: { x: number; y: number }
): MaterialCard {
  const now = Date.now();
  const isLongText = parsed.type === 'text' && (parsed.content.length > 140 || parsed.content.split('\n').length > 5);
  return {
    id: `card_${now}_${crypto.randomBytes(4).toString('hex')}`,
    type: parsed.type,
    title: parsed.title,
    content: parsed.content,
    note: '',
    sourceUrl: parsed.sourceUrl,
    sourceTitle: parsed.sourceTitle,
    fragmentUrl: parsed.fragmentUrl,
    linkUrl: parsed.linkUrl,
    imageFile,
    imageRemoteUrl: parsed.imageRemoteUrl,
    color: 'default',
    used: false,
    collapsed: isLongText,
    position,
    createdAt: now,
    updatedAt: now,
  };
}
