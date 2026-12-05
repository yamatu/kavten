import type { ForumVideo } from '@/services/forum.service';

const IMG_LINE_RE = /^!\[([^\]]*)\]\((\/uploads\/(?:forum|media)\/[^\s)]+)\)$/;
const VID_LINE_RE = /^\[video:(youtube):([A-Za-z0-9_-]+)\]$/;
/** Numbered list line: "1. text" or "1) text" (max 3 digits so years like "2024." stay plain text). */
export const OL_LINE_RE = /^(\d{1,3})[.)]\s+/;
const UL_LINE_RE = /^[-*•]\s+/;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMdToHtml(text: string): string {
  const safe = escapeHtml(text);
  return safe
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
}

const MEDIA_ACTIONS =
  `<div class="kv-ed-media-actions">` +
  `<button type="button" data-ed-action="up" title="Move up" aria-label="Move up">↑</button>` +
  `<button type="button" data-ed-action="down" title="Move down" aria-label="Move down">↓</button>` +
  `<button type="button" data-ed-action="remove" title="Remove" aria-label="Remove">✕</button>` +
  `</div>`;

export function buildImageBlockHtml(src: string, caption = ''): string {
  const safeSrc = escapeHtml(src);
  const safeCap = escapeHtml(caption);
  return (
    `<figure contenteditable="false" draggable="true" data-forum-img="${safeSrc}" data-caption="${safeCap}" class="kv-ed-media">` +
    `<div class="kv-ed-media-bar">` +
    `<span class="kv-ed-drag-hint">⋮⋮ Photo</span>` +
    MEDIA_ACTIONS +
    `</div>` +
    `<img src="${safeSrc}" alt="${safeCap || 'Photo'}" draggable="false" />` +
    `<input type="text" data-ed-caption="1" value="${safeCap}" placeholder="Add a caption (optional)" />` +
    `</figure>`
  );
}

/** Temporary block shown in the post while a photo uploads. Never serialized. */
export function buildUploadingBlockHtml(uploadId: string, fileName = ''): string {
  return (
    `<figure contenteditable="false" data-uploading="${escapeHtml(uploadId)}" class="kv-ed-media kv-ed-uploading">` +
    `<div class="kv-ed-upload-box"><span class="kv-ed-spinner" aria-hidden="true"></span>` +
    `<span>Uploading ${escapeHtml(fileName || 'photo')}…</span></div>` +
    `</figure>`
  );
}

export function buildVideoBlockHtml(video: ForumVideo): string {
  const safeId = escapeHtml(video.video_id);
  const safeTitle = escapeHtml(video.title || 'YouTube Video');
  const safeThumb = escapeHtml(video.thumbnail_url || `https://i.ytimg.com/vi/${video.video_id}/hqdefault.jpg`);
  return (
    `<figure contenteditable="false" draggable="true" data-forum-video="youtube:${safeId}" class="kv-ed-media kv-ed-video">` +
    `<div class="kv-ed-media-bar">` +
    `<span class="kv-ed-drag-hint">⋮⋮ YouTube video</span>` +
    MEDIA_ACTIONS +
    `</div>` +
    `<div class="kv-ed-video-thumb">` +
    `<img src="${safeThumb}" alt="${safeTitle}" draggable="false" />` +
    `<span class="kv-ed-video-play">▶</span>` +
    `<span class="kv-ed-video-title">${safeTitle}</span>` +
    `</div>` +
    `</figure>`
  );
}

function isBlockStart(t: string): boolean {
  return (
    /^-{3,}$/.test(t) ||
    t.startsWith('## ') ||
    t.startsWith('### ') ||
    t.startsWith('> ') ||
    UL_LINE_RE.test(t) ||
    OL_LINE_RE.test(t) ||
    IMG_LINE_RE.test(t) ||
    VID_LINE_RE.test(t)
  );
}

export function markdownToEditorHtml(md: string, videos: ForumVideo[] = []): string {
  const videoMap = new Map<string, ForumVideo>();
  for (const v of videos) videoMap.set(`${v.provider}:${v.video_id}`, v);

  const lines = (md || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) { i++; continue; }
    if (/^-{3,}$/.test(trimmed)) { out.push('<hr />'); i++; continue; }

    const imgM = IMG_LINE_RE.exec(trimmed);
    if (imgM) { out.push(buildImageBlockHtml(imgM[2], imgM[1].trim())); i++; continue; }

    const vidM = VID_LINE_RE.exec(trimmed);
    if (vidM) {
      const v = videoMap.get(`youtube:${vidM[2]}`) || {
        url: `https://www.youtube.com/watch?v=${vidM[2]}`,
        provider: 'youtube',
        video_id: vidM[2],
        title: 'YouTube Video',
        thumbnail_url: `https://i.ytimg.com/vi/${vidM[2]}/hqdefault.jpg`,
        embed_url: `https://www.youtube-nocookie.com/embed/${vidM[2]}?autoplay=1&rel=0`,
      };
      out.push(buildVideoBlockHtml(v));
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) { out.push(`<h2>${inlineMdToHtml(trimmed.slice(3))}</h2>`); i++; continue; }
    if (trimmed.startsWith('### ')) { out.push(`<h3>${inlineMdToHtml(trimmed.slice(4))}</h3>`); i++; continue; }

    if (trimmed.startsWith('> ')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        q.push(inlineMdToHtml(lines[i].trim().slice(2)));
        i++;
      }
      out.push(`<blockquote>${q.join('<br />')}</blockquote>`);
      continue;
    }

    if (UL_LINE_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && UL_LINE_RE.test(lines[i].trim())) {
        items.push(`<li>${inlineMdToHtml(lines[i].trim().replace(UL_LINE_RE, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    const olM = OL_LINE_RE.exec(trimmed);
    if (olM) {
      const start = Number(olM[1]) || 1;
      const items: string[] = [];
      while (i < lines.length && OL_LINE_RE.test(lines[i].trim())) {
        items.push(`<li>${inlineMdToHtml(lines[i].trim().replace(OL_LINE_RE, ''))}</li>`);
        i++;
      }
      out.push(`<ol${start > 1 ? ` start="${start}"` : ''}>${items.join('')}</ol>`);
      continue;
    }

    const para: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t || isBlockStart(t)) break;
      para.push(inlineMdToHtml(lines[i]));
      i++;
    }
    if (para.length) out.push(`<p>${para.join('<br />')}</p>`);
  }

  return out.length ? out.join('') : '<p><br /></p>';
}

function serializeInline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\u00a0/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return '\n';
  if (tag === 'figure' || tag === 'hr') return '';
  const inner = Array.from(el.childNodes).map(serializeInline).join('');
  if (tag === 'strong' || tag === 'b') {
    const t = inner.trim();
    return t ? `**${t}**` : '';
  }
  if (tag === 'em' || tag === 'i') {
    const t = inner.trim();
    return t ? `*${t}*` : '';
  }
  // Block children inside a paragraph-ish wrapper (Chrome sometimes nests <div>/<p>) become new lines.
  if ((tag === 'div' || tag === 'p') && inner && !inner.endsWith('\n')) return `${inner}\n`;
  return inner;
}

export function editorHtmlToMarkdown(root: HTMLElement): string {
  const blocks: string[] = [];

  const pushNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (txt) blocks.push(txt);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    // Upload placeholders are UI only.
    if (el.hasAttribute('data-uploading')) return;

    if (el.hasAttribute('data-forum-img')) {
      const src = el.getAttribute('data-forum-img') || '';
      const capInput = el.querySelector<HTMLInputElement>('input[data-ed-caption]');
      const cap = (capInput ? capInput.value : el.getAttribute('data-caption') || '').replace(/[\[\]\r\n]/g, ' ').trim();
      if (src) blocks.push(`![${cap}](${src})`);
      return;
    }

    if (el.hasAttribute('data-forum-video')) {
      const key = el.getAttribute('data-forum-video') || '';
      if (key.startsWith('youtube:')) blocks.push(`[video:${key}]`);
      return;
    }

    if (tag === 'hr') {
      blocks.push('---');
      return;
    }

    if (tag === 'h1' || tag === 'h2') {
      const txt = serializeInline(el).replace(/\n+/g, ' ').trim();
      if (txt) blocks.push(`## ${txt}`);
      return;
    }

    if (tag === 'h3' || tag === 'h4') {
      const txt = serializeInline(el).replace(/\n+/g, ' ').trim();
      if (txt) blocks.push(`### ${txt}`);
      return;
    }

    if (tag === 'blockquote') {
      const lines = serializeInline(el).split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length) blocks.push(lines.map((l) => `> ${l}`).join('\n'));
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll('li'))
        .map((li) => serializeInline(li).replace(/\n+/g, ' ').trim())
        .filter(Boolean);
      if (!items.length) return;
      if (tag === 'ol') {
        const start = Number(el.getAttribute('start') || 1) || 1;
        blocks.push(items.map((it, idx) => `${start + idx}. ${it}`).join('\n'));
      } else {
        blocks.push(items.map((it) => `- ${it}`).join('\n'));
      }
      return;
    }

    // Recurse into wrapper divs that contain media figures or block elements
    if (tag === 'div' && el.querySelector('figure, h2, h3, ul, ol, blockquote, hr, p')) {
      Array.from(el.childNodes).forEach(pushNode);
      return;
    }

    const txt = serializeInline(el).replace(/\n{3,}/g, '\n\n').trim();
    if (txt) blocks.push(txt);
  };

  Array.from(root.childNodes).forEach(pushNode);
  return blocks.join('\n\n').trim();
}
