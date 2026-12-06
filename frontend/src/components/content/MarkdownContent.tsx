import React from 'react';

interface MarkdownContentProps {
  content: string;
  className?: string;
  minHeadingLevel?: 1 | 2;
}

function safeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const url = new URL(trimmed);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function videoEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    let id = '';
    if (url.protocol !== 'https:') return null;
    if (url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be') id = url.pathname.slice(1).split('/')[0];
    if (url.hostname === 'youtube.com' || url.hostname === 'www.youtube.com' || url.hostname === 'm.youtube.com') {
      id = url.searchParams.get('v') || '';
      const match = url.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/);
      if (!id && match) id = match[1];
    }
    if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
    if (url.hostname === 'vimeo.com' || url.hostname === 'www.vimeo.com' || url.hostname === 'player.vimeo.com') {
      const vimeoId = url.pathname.split('/').filter(Boolean).pop() || '';
      if (/^\d{6,12}$/.test(vimeoId)) return `https://player.vimeo.com/video/${vimeoId}`;
    }
    return null;
  } catch {
    return null;
  }
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenPattern = /(!?\[[^\]]*\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*(?!\s)[^*\n]+?(?<!\s)\*)/g;
  const parts = text.split(tokenPattern).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    const image = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (image) {
      const src = safeUrl(image[2]);
      return src ? <img key={key} src={src} alt={image[1]} className="my-6 w-full rounded-xl border border-[#e7dcc9]" loading="lazy" /> : part;
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = safeUrl(link[2]);
      if (!href) return part;
      const external = href.startsWith('http://') || href.startsWith('https://');
      return (
        <a
          key={key}
          href={href}
          className="font-semibold text-[var(--site-primary)] underline decoration-[var(--site-primary)]/40 underline-offset-2 transition hover:decoration-[var(--site-primary)]"
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {link[1]}
        </a>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="font-bold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic text-slate-800">
          {renderInline(part.slice(1, -1), `${key}-em`)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={key} className="rounded-md border border-[#e7dcc9] bg-[var(--site-cream)] px-1.5 py-0.5 font-mono text-[13px] font-semibold text-slate-900">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export default function MarkdownContent({ content, className = '', minHeadingLevel = 1 }: MarkdownContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index++;
      continue;
    }

    if (line.startsWith('```')) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith('```')) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(
        <pre key={`code-${index}`} className="my-6 overflow-x-auto rounded-xl bg-slate-950 p-4 text-sm text-slate-100">
          <code data-language={language || undefined}>{code.join('\n')}</code>
        </pre>
      );
      continue;
    }

    if (/^---+$/.test(line)) {
      blocks.push(<hr key={`hr-${index}`} className="my-8 border-[#ebe1d1]" />);
      index++;
      continue;
    }

    // Markdown Table (| Header 1 | Header 2 |)
    if (line.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const headers = parseTableRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().includes('|')) {
        rows.push(parseTableRow(lines[index]));
        index++;
      }
      blocks.push(
        <div key={`tbl-${index}`} className="my-6 overflow-x-auto rounded-xl border border-[#e4d8c4] bg-white shadow-xs">
          <table className="min-w-full divide-y divide-[#ebe1d1] text-left text-sm">
            <thead className="bg-[var(--site-cream)]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="whitespace-nowrap px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
                    {renderInline(h, `th-${index}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2eadc] bg-white">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="transition-colors hover:bg-[#fffdf9]">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-3 align-top leading-relaxed ${
                        cIdx === headers.length - 1 ? 'whitespace-nowrap font-bold text-slate-950' : 'text-slate-700'
                      }`}
                    >
                      {renderInline(row[cIdx] || '', `td-${index}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    const videoMatch = line.match(/^@\[(?:youtube|video)\]\(([^)]+)\)$/i);
    const bareVideo = videoEmbedUrl(line);
    const embedUrl = videoMatch ? videoEmbedUrl(videoMatch[1]) : bareVideo;
    if (embedUrl) {
      blocks.push(
        <div key={`video-${index}`} className="my-8 aspect-video overflow-hidden rounded-xl bg-black">
          <iframe
            src={embedUrl}
            title="Embedded video"
            className="h-full w-full"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      );
      index++;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = Math.max(minHeadingLevel, heading[1].length);
      const classes =
        level === 1
          ? 'mt-9 mb-4 text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl'
          : level === 2
            ? 'mt-9 mb-3.5 border-b border-[#efe5d5] pb-2 text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl'
            : 'mt-6 mb-2.5 text-base font-bold text-slate-950 sm:text-lg';
      blocks.push(React.createElement(`h${level}`, { key: `h-${index}`, className: classes }, renderInline(heading[2], `h-${index}`)));
      index++;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) items.push(lines[index++].replace(/^\s*[-*]\s+/, ''));
      blocks.push(
        <ul key={`ul-${index}`} className="my-4 list-disc space-y-2 pl-5 text-slate-700 marker:text-[var(--site-primary)]">
          {items.map((item, i) => (
            <li key={i} className="leading-7">
              {renderInline(item, `ul-${index}-${i}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) items.push(lines[index++].replace(/^\s*\d+\.\s+/, ''));
      blocks.push(
        <ol key={`ol-${index}`} className="my-4 list-decimal space-y-2.5 pl-5 text-slate-700 marker:font-bold marker:text-[var(--site-primary)]">
          {items.map((item, i) => (
            <li key={i} className="leading-7">
              {renderInline(item, `ol-${index}-${i}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        quoteLines.push(lines[index++].trim().slice(2));
      }
      blocks.push(
        <blockquote
          key={`quote-${index}`}
          className="my-5 rounded-r-xl border-l-4 border-[var(--site-primary)] bg-[#fffaf2] px-4 py-3 text-sm leading-relaxed text-slate-800"
        >
          {renderInline(quoteLines.join(' '), `quote-${index}`)}
        </blockquote>
      );
      continue;
    }

    const paragraph: string[] = [line];
    index++;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,4}\s|[-*]\s|\d+\.\s|>\s|---+|```|@\[(?:youtube|video)\])/.test(lines[index].trim()) &&
      !(lines[index].includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) &&
      !videoEmbedUrl(lines[index].trim())
    ) {
      paragraph.push(lines[index].trim());
      index++;
    }
    blocks.push(
      <p key={`p-${index}`} className="mb-4 leading-7 text-slate-700 sm:leading-8">
        {renderInline(paragraph.join(' '), `p-${index}`)}
      </p>
    );
  }

  return <div className={className}>{blocks}</div>;
}
