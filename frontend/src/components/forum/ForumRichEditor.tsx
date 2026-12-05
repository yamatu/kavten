'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  BoldIcon,
  ChatBubbleBottomCenterTextIcon,
  H2Icon,
  H3Icon,
  ItalicIcon,
  ListBulletIcon,
  MinusIcon,
  NumberedListIcon,
  PhotoIcon,
  VideoCameraIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { ForumService, type ForumVideo } from '@/services/forum.service';
import {
  buildImageBlockHtml,
  buildUploadingBlockHtml,
  buildVideoBlockHtml,
  editorHtmlToMarkdown,
  markdownToEditorHtml,
} from '@/components/forum/forumEditorCodec';

export interface ForumRichEditorHandle {
  insertImage: (src: string) => void;
  insertVideo: (video: ForumVideo) => void;
  replaceMarkdown: (md: string) => void;
  focus: () => void;
}

interface ForumRichEditorProps {
  value: string;
  videos: ForumVideo[];
  maxImages?: number;
  maxVideos?: number;
  maxLength?: number;
  imageCount: number;
  onChange: (markdown: string) => void;
  onImageUploaded: (url: string) => void;
  /** Called when the last copy of a photo is removed from the post body. */
  onImageRemoved?: (url: string) => void;
  /** Called when a video is added from the toolbar or by pasting a YouTube link. */
  onVideoAdded?: (video: ForumVideo) => void;
  /** Called with "youtube:ID" when the last copy of a video is removed from the post body. */
  onVideoRemoved?: (key: string) => void;
  /** Ctrl/Cmd + Enter. */
  onSubmitShortcut?: () => void;
}

type DropTarget = { node: HTMLElement | null; position: 'before' | 'after' } | null;
type BlockKind = 'p' | 'h2' | 'h3' | 'blockquote' | 'ul' | 'ol';
interface ToolbarState {
  bold: boolean;
  italic: boolean;
  block: BlockKind;
}
const IDLE_STATE: ToolbarState = { bold: false, italic: false, block: 'p' };

const YT_URL_RE = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?\S*v=|shorts\/|embed\/|live\/)|youtu\.be\/)[A-Za-z0-9_-]{11}\S*$/i;
const ATOMIC_TAGS = new Set(['FIGURE', 'HR']);

function topBlockOf(root: HTMLElement, node: Node | null): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur.parentNode !== root) cur = cur.parentNode;
  return cur instanceof HTMLElement ? cur : null;
}

function selectionInside(root: HTMLElement): Selection | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !root.contains(sel.anchorNode)) return null;
  return sel;
}

function textBeforeCaret(block: HTMLElement, sel: Selection): string {
  const r = document.createRange();
  r.selectNodeContents(block);
  r.setEnd(sel.anchorNode as Node, sel.anchorOffset);
  return r.toString();
}

function textAfterCaret(block: HTMLElement, sel: Selection): string {
  const r = document.createRange();
  r.selectNodeContents(block);
  r.setStart(sel.anchorNode as Node, sel.anchorOffset);
  return r.toString();
}

function placeCaret(el: HTMLElement, atEnd = false) {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(!atEnd);
  sel.removeAllRanges();
  sel.addRange(r);
}

function newParagraph(): HTMLParagraphElement {
  const p = document.createElement('p');
  p.innerHTML = '<br />';
  return p;
}

function blockKindOf(block: HTMLElement | null): BlockKind {
  const tag = block?.tagName.toLowerCase();
  if (tag === 'h1' || tag === 'h2') return 'h2';
  if (tag === 'h3' || tag === 'h4') return 'h3';
  if (tag === 'blockquote' || tag === 'ul' || tag === 'ol') return tag;
  return 'p';
}

let uploadSeq = 0;

const ForumRichEditor = forwardRef<ForumRichEditorHandle, ForumRichEditorProps>(function ForumRichEditor(
  {
    value,
    videos,
    maxImages = 8,
    maxVideos = 4,
    maxLength = 20000,
    imageCount,
    onChange,
    onImageUploaded,
    onImageRemoved,
    onVideoAdded,
    onVideoRemoved,
    onSubmitShortcut,
  },
  ref
) {
  const editorRef = useRef<HTMLDivElement>(null);
  const toolbarHostRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef<string>('');
  const draggingBlockRef = useRef<HTMLElement | null>(null);
  const dropTargetRef = useRef<DropTarget>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [isEmpty, setIsEmpty] = useState(!value.trim());
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dropHintY, setDropHintY] = useState<number | null>(null);
  const [toolbar, setToolbar] = useState<ToolbarState>(IDLE_STATE);
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoBusy, setVideoBusy] = useState(false);
  const [stickyTop, setStickyTop] = useState(0);
  const [focused, setFocused] = useState(false);

  // Live counts so async callbacks never read stale props.
  const imageCountRef = useRef(imageCount);
  imageCountRef.current = imageCount;
  const videosRef = useRef(videos);
  videosRef.current = videos;

  const syncOut = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    const md = editorHtmlToMarkdown(root);
    lastEmittedRef.current = md;
    setIsEmpty(!md.trim() && !root.querySelector('figure'));
    onChange(md);
  }, [onChange]);

  // Hydrate editor when value changes externally (edit-mode load, draft restore, template insert)
  useEffect(() => {
    const root = editorRef.current;
    if (!root) return;
    if (value === lastEmittedRef.current && root.innerHTML) return;
    root.innerHTML = markdownToEditorHtml(value, videos);
    lastEmittedRef.current = value;
    setIsEmpty(!value.trim());
  }, [value, videos]);

  // Keep the toolbar pinned just below whatever part of the site header is visible.
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const header = document.querySelector('header.sticky');
      let bottom = 0;
      if (header) {
        for (const child of Array.from(header.children)) {
          const r = child.getBoundingClientRect();
          if (r.height > 0 && r.height < 200 && r.bottom > bottom) bottom = r.bottom;
        }
      }
      const next = Math.max(0, Math.round(bottom));
      setStickyTop((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // Toolbar active state follows the caret.
  useEffect(() => {
    const onSel = () => {
      const root = editorRef.current;
      if (!root) return;
      const sel = selectionInside(root);
      if (!sel) return;
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      let bold = false;
      let italic = false;
      try {
        bold = document.queryCommandState('bold');
        italic = document.queryCommandState('italic');
      } catch {
        // queryCommandState is best-effort
      }
      const block = blockKindOf(topBlockOf(root, sel.anchorNode));
      setToolbar((prev) => (prev.bold === bold && prev.italic === italic && prev.block === block ? prev : { bold, italic, block }));
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const ensureTrailingParagraph = (root: HTMLElement) => {
    const last = root.lastElementChild;
    if (!last || ATOMIC_TAGS.has(last.tagName)) root.appendChild(newParagraph());
  };

  /** Make sure the caret is inside the editor (restores the last known position when focus moved to the toolbar). */
  const restoreSelection = () => {
    const root = editorRef.current;
    if (!root) return;
    if (selectionInside(root)) return;
    root.focus();
    const saved = savedRangeRef.current;
    const sel = window.getSelection();
    if (saved && sel && root.contains(saved.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(saved);
    }
  };

  /** Inserts a block element. With no explicit target it goes at the caret line; an empty caret line is kept below so typing can continue. */
  const insertBlockAt = useCallback(
    (html: string, target?: DropTarget): HTMLElement | null => {
      const root = editorRef.current;
      if (!root) return null;
      const tpl = document.createElement('template');
      tpl.innerHTML = html.trim();
      const el = tpl.content.firstElementChild as HTMLElement | null;
      if (!el) return null;

      if (target?.node && target.node.parentElement === root) {
        root.insertBefore(el, target.position === 'before' ? target.node : target.node.nextSibling);
      } else {
        const sel = selectionInside(root);
        const saved = savedRangeRef.current;
        const anchorNode = sel?.anchorNode || (saved && root.contains(saved.startContainer) ? saved.startContainer : null);
        const anchorBlock = topBlockOf(root, anchorNode);
        if (anchorBlock && !ATOMIC_TAGS.has(anchorBlock.tagName) && !(anchorBlock.textContent || '').trim()) {
          // Empty line: media goes here, the empty line stays underneath for the next sentence.
          root.insertBefore(el, anchorBlock);
        } else if (anchorBlock) {
          root.insertBefore(el, anchorBlock.nextSibling);
        } else {
          root.appendChild(el);
        }
      }
      ensureTrailingParagraph(root);
      const next = el.nextElementSibling as HTMLElement | null;
      if (next && !ATOMIC_TAGS.has(next.tagName)) placeCaret(next, true);
      return el;
    },
    []
  );

  const insertHtmlNodeAt = useCallback(
    (html: string, target?: DropTarget) => {
      const el = insertBlockAt(html, target);
      if (el) syncOut();
    },
    [insertBlockAt, syncOut]
  );

  const addVideo = useCallback(
    (video: ForumVideo, target?: DropTarget) => {
      const key = `${video.provider}:${video.video_id}`;
      const known = videosRef.current.some((v) => `${v.provider}:${v.video_id}` === key);
      if (!known && videosRef.current.length >= maxVideos) {
        toast.error(`You can add up to ${maxVideos} videos`);
        return;
      }
      if (!known) onVideoAdded?.(video);
      insertHtmlNodeAt(buildVideoBlockHtml(video), target);
    },
    [insertHtmlNodeAt, maxVideos, onVideoAdded]
  );

  const resolveAndAddVideo = useCallback(
    async (url: string, target?: DropTarget) => {
      setVideoBusy(true);
      try {
        const video = await ForumService.videoPreview(url.trim());
        addVideo(video, target);
        return true;
      } catch {
        return false; // API layer shows the server message
      } finally {
        setVideoBusy(false);
      }
    },
    [addVideo]
  );

  useImperativeHandle(
    ref,
    () => ({
      insertImage: (src: string) => insertHtmlNodeAt(buildImageBlockHtml(src)),
      insertVideo: (video: ForumVideo) => insertHtmlNodeAt(buildVideoBlockHtml(video)),
      replaceMarkdown: (md: string) => {
        const root = editorRef.current;
        if (!root) return;
        root.innerHTML = markdownToEditorHtml(md, videos);
        lastEmittedRef.current = md;
        setIsEmpty(!md.trim());
        onChange(md);
      },
      focus: () => {
        const root = editorRef.current;
        if (!root) return;
        root.focus();
        const last = root.lastElementChild as HTMLElement | null;
        if (last && !ATOMIC_TAGS.has(last.tagName)) placeCaret(last, true);
      },
    }),
    [insertHtmlNodeAt, onChange, videos]
  );

  const uploadFilesAt = useCallback(
    async (files: FileList | File[], target?: DropTarget) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (list.length === 0) return;
      const room = Math.max(0, maxImages - imageCountRef.current - uploadingCount);
      if (room <= 0) {
        toast.error(`You can add up to ${maxImages} photos`);
        return;
      }
      if (list.length > room) toast(`Only ${room} more photo${room === 1 ? '' : 's'} can be added`, { icon: 'ℹ️' });
      const accepted = list.slice(0, room).filter((file) => {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`${file.name} is larger than 10 MB`);
          return false;
        }
        return true;
      });
      if (!accepted.length) return;

      // Drop all placeholders first so photos keep the order they were picked in.
      const jobs: Array<{ file: File; holder: HTMLElement | null }> = [];
      let anchor: DropTarget = target ?? null;
      for (const file of accepted) {
        uploadSeq += 1;
        const holder = insertBlockAt(buildUploadingBlockHtml(`u${uploadSeq}`, file.name), anchor);
        jobs.push({ file, holder });
        if (holder) anchor = { node: holder, position: 'after' };
      }
      setUploadingCount((n) => n + jobs.length);

      for (const job of jobs) {
        try {
          const url = await ForumService.uploadImage(job.file);
          onImageUploaded(url);
          if (job.holder?.isConnected) {
            const tpl = document.createElement('template');
            tpl.innerHTML = buildImageBlockHtml(url).trim();
            const fig = tpl.content.firstElementChild;
            if (fig) job.holder.replaceWith(fig);
          }
        } catch {
          job.holder?.remove(); // API layer shows the error toast
        } finally {
          setUploadingCount((n) => Math.max(0, n - 1));
          syncOut();
        }
      }
    },
    [insertBlockAt, maxImages, onImageUploaded, syncOut, uploadingCount]
  );

  const exec = (cmd: string, arg?: string) => {
    restoreSelection();
    document.execCommand(cmd, false, arg);
    syncOut();
  };

  /** Turn the current heading/quote back into a normal paragraph. */
  const unwrapToParagraph = (block: HTMLElement) => {
    const root = editorRef.current;
    if (!root) return;
    const p = document.createElement('p');
    while (block.firstChild) p.appendChild(block.firstChild);
    if (!p.firstChild) p.innerHTML = '<br />';
    root.replaceChild(p, block);
    placeCaret(p, true);
    syncOut();
  };

  const toggleBlock = (kind: 'h2' | 'h3' | 'blockquote') => {
    const root = editorRef.current;
    if (!root) return;
    restoreSelection();
    const sel = selectionInside(root);
    const block = sel ? topBlockOf(root, sel.anchorNode) : null;
    if (block && blockKindOf(block) === kind) {
      unwrapToParagraph(block);
      return;
    }
    exec('formatBlock', kind.toUpperCase());
  };

  /** Markdown-style shortcuts, Enter/Backspace handling around headings & quotes, Ctrl+Enter submit. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmitShortcut?.();
      return;
    }
    if (e.nativeEvent.isComposing) return;
    const root = editorRef.current;
    if (!root) return;
    const sel = selectionInside(root);
    if (!sel || !sel.isCollapsed) return;
    const block = topBlockOf(root, sel.anchorNode);
    if (!block) return;
    const tag = block.tagName;

    if (e.key === ' ' && (tag === 'P' || tag === 'DIV')) {
      const before = textBeforeCaret(block, sel).replace(/\u00a0/g, ' ');
      const map: Record<string, () => void> = {
        '#': () => document.execCommand('formatBlock', false, 'H2'),
        '##': () => document.execCommand('formatBlock', false, 'H2'),
        '###': () => document.execCommand('formatBlock', false, 'H3'),
        '-': () => document.execCommand('insertUnorderedList'),
        '*': () => document.execCommand('insertUnorderedList'),
        '1.': () => document.execCommand('insertOrderedList'),
        '1)': () => document.execCommand('insertOrderedList'),
        '>': () => document.execCommand('formatBlock', false, 'BLOCKQUOTE'),
      };
      const apply = map[before];
      if (apply) {
        e.preventDefault();
        const r = document.createRange();
        r.selectNodeContents(block);
        r.setEnd(sel.anchorNode as Node, sel.anchorOffset);
        r.deleteContents();
        if (!block.textContent) block.innerHTML = '<br />';
        placeCaret(block);
        apply();
        syncOut();
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      if ((tag === 'P' || tag === 'DIV') && (block.textContent || '').trim() === '---' && !textAfterCaret(block, sel).trim()) {
        e.preventDefault();
        const hr = document.createElement('hr');
        const p = newParagraph();
        root.replaceChild(hr, block);
        root.insertBefore(p, hr.nextSibling);
        placeCaret(p);
        syncOut();
        return;
      }
      // Headings and quotes are single blocks: Enter at the end starts a normal paragraph (Shift+Enter = new line inside).
      if ((tag === 'H2' || tag === 'H3' || tag === 'BLOCKQUOTE') && !textAfterCaret(block, sel).trim()) {
        e.preventDefault();
        const p = newParagraph();
        root.insertBefore(p, block.nextSibling);
        placeCaret(p);
        syncOut();
      }
      return;
    }

    if (e.key === 'Backspace' && (tag === 'H2' || tag === 'H3' || tag === 'BLOCKQUOTE') && !textBeforeCaret(block, sel)) {
      e.preventDefault();
      const p = document.createElement('p');
      while (block.firstChild) p.appendChild(block.firstChild);
      if (!p.firstChild) p.innerHTML = '<br />';
      root.replaceChild(p, block);
      placeCaret(p);
      syncOut();
    }
  };

  const computeDropTarget = (clientY: number) => {
    const root = editorRef.current;
    if (!root) return null;
    const rootRect = root.getBoundingClientRect();
    const children = Array.from(root.children) as HTMLElement[];
    if (children.length === 0) {
      return { node: null, position: 'after' as const, lineY: 16 };
    }
    for (const child of children) {
      const rect = child.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      if (clientY < mid) {
        return { node: child, position: 'before' as const, lineY: Math.max(4, rect.top - rootRect.top - 2) };
      }
    }
    const last = children[children.length - 1];
    const lastRect = last.getBoundingClientRect();
    return { node: last, position: 'after' as const, lineY: lastRect.bottom - rootRect.top + 2 };
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    const fig = (e.target as HTMLElement)?.closest('figure.kv-ed-media') as HTMLElement | null;
    if (!fig || fig.hasAttribute('data-uploading')) return;
    draggingBlockRef.current = fig;
    e.dataTransfer.setData('application/x-kavten-move', '1');
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const types = Array.from(e.dataTransfer.types || []);
    const accepted =
      types.includes('Files') ||
      types.includes('application/x-kavten-image') ||
      types.includes('application/x-kavten-video') ||
      types.includes('application/x-kavten-move');
    if (!accepted) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = types.includes('application/x-kavten-move') ? 'move' : 'copy';
    const hit = computeDropTarget(e.clientY);
    if (hit) {
      dropTargetRef.current = { node: hit.node, position: hit.position };
      setDropHintY(hit.lineY);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const target = dropTargetRef.current;
    setDropHintY(null);
    dropTargetRef.current = null;
    const root = editorRef.current;
    if (!root) return;

    if (draggingBlockRef.current && e.dataTransfer.getData('application/x-kavten-move')) {
      e.preventDefault();
      const moving = draggingBlockRef.current;
      draggingBlockRef.current = null;
      if (target?.node && target.node !== moving && target.node.parentElement === root) {
        root.insertBefore(moving, target.position === 'before' ? target.node : target.node.nextSibling);
        ensureTrailingParagraph(root);
        syncOut();
      }
      return;
    }

    const trayImg = e.dataTransfer.getData('application/x-kavten-image');
    if (trayImg) {
      e.preventDefault();
      insertHtmlNodeAt(buildImageBlockHtml(trayImg), target);
      return;
    }

    const trayVidRaw = e.dataTransfer.getData('application/x-kavten-video');
    if (trayVidRaw) {
      e.preventDefault();
      try {
        insertHtmlNodeAt(buildVideoBlockHtml(JSON.parse(trayVidRaw) as ForumVideo), target);
      } catch {
        // ignore malformed drag payload
      }
      return;
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      await uploadFilesAt(e.dataTransfer.files, target);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement)?.closest<HTMLButtonElement>('button[data-ed-action]');
    if (!btn) return;
    e.preventDefault();
    const fig = btn.closest('figure.kv-ed-media') as HTMLElement | null;
    const root = editorRef.current;
    if (!fig || !root || fig.parentElement !== root) return;
    const action = btn.dataset.edAction;
    if (action === 'remove') {
      const imgSrc = fig.getAttribute('data-forum-img');
      const vidKey = fig.getAttribute('data-forum-video');
      fig.remove();
      ensureTrailingParagraph(root);
      // Removing the last copy from the post also removes the attachment, so it doesn't reappear under the post.
      if (imgSrc && !root.querySelector(`figure[data-forum-img="${CSS.escape(imgSrc)}"]`)) onImageRemoved?.(imgSrc);
      if (vidKey && !root.querySelector(`figure[data-forum-video="${CSS.escape(vidKey)}"]`)) onVideoRemoved?.(vidKey);
    } else if (action === 'up' && fig.previousElementSibling) {
      root.insertBefore(fig, fig.previousElementSibling);
    } else if (action === 'down' && fig.nextElementSibling) {
      root.insertBefore(fig.nextElementSibling, fig);
    }
    syncOut();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target?.tagName === 'INPUT') return;
    const imageFiles = Array.from(e.clipboardData.items || [])
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (imageFiles.length > 0) {
      e.preventDefault();
      void uploadFilesAt(imageFiles);
      return;
    }
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    // A lone YouTube link becomes an embedded video card, like Reddit.
    if (YT_URL_RE.test(text.trim())) {
      void resolveAndAddVideo(text.trim()).then((ok) => {
        if (!ok) {
          restoreSelection();
          document.execCommand('insertText', false, text);
          syncOut();
        }
      });
      return;
    }
    document.execCommand('insertText', false, text);
    syncOut();
  };

  const submitVideoUrl = async () => {
    const url = videoUrl.trim();
    if (!url) return;
    const ok = await resolveAndAddVideo(url);
    if (ok) {
      setVideoUrl('');
      setVideoOpen(false);
    }
  };

  const charCount = Array.from(value).length;
  const nearLimit = charCount > maxLength * 0.9;
  const overLimit = charCount > maxLength;
  const photoFull = imageCount + uploadingCount >= maxImages;

  const toolBtn = (active: boolean) =>
    `inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg px-2 transition-colors ${
      active
        ? 'bg-[var(--site-ink)] text-white'
        : 'text-[var(--site-ink)] hover:bg-white active:bg-[#efe5d4]'
    }`;

  // onMouseDown preventDefault keeps the caret in the editor while clicking toolbar buttons.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div
      className={`overflow-clip rounded-xl border-2 border-[var(--site-ink)] bg-white transition-shadow duration-200 motion-reduce:transition-none ${
        focused ? 'shadow-[3px_3px_0_var(--site-primary)]' : 'shadow-[2px_2px_0_var(--site-ink)]'
      }`}
    >
      {/* Toolbar: one row, scrolls sideways on phones, stays visible while writing long posts */}
      <div
        ref={toolbarHostRef}
        style={{ top: stickyTop }}
        className="sticky z-30 rounded-t-[10px] border-b border-[#efe5d4] bg-[#fbf7f0]/95 backdrop-blur supports-[backdrop-filter]:bg-[#fbf7f0]/85"
      >
        <div className="kv-scrollbar-none flex items-center gap-0.5 overflow-x-auto px-1.5 py-1.5" role="toolbar" aria-label="Formatting">
          <button type="button" onMouseDown={keepFocus} onClick={() => toggleBlock('h2')} title="Heading  (type ## then space)" aria-label="Heading" aria-pressed={toolbar.block === 'h2'} className={toolBtn(toolbar.block === 'h2')}>
            <H2Icon className="h-5 w-5" />
          </button>
          <button type="button" onMouseDown={keepFocus} onClick={() => toggleBlock('h3')} title="Subheading  (type ### then space)" aria-label="Subheading" aria-pressed={toolbar.block === 'h3'} className={toolBtn(toolbar.block === 'h3')}>
            <H3Icon className="h-5 w-5" />
          </button>
          <span className="mx-1 h-5 w-px shrink-0 bg-[#e3d7c3]" aria-hidden />
          <button type="button" onMouseDown={keepFocus} onClick={() => exec('bold')} title="Bold  (Ctrl+B)" aria-label="Bold" aria-pressed={toolbar.bold} className={toolBtn(toolbar.bold)}>
            <BoldIcon className="h-[18px] w-[18px]" />
          </button>
          <button type="button" onMouseDown={keepFocus} onClick={() => exec('italic')} title="Italic  (Ctrl+I)" aria-label="Italic" aria-pressed={toolbar.italic} className={toolBtn(toolbar.italic)}>
            <ItalicIcon className="h-[18px] w-[18px]" />
          </button>
          <span className="mx-1 h-5 w-px shrink-0 bg-[#e3d7c3]" aria-hidden />
          <button type="button" onMouseDown={keepFocus} onClick={() => exec('insertUnorderedList')} title="Bullet list  (type - then space)" aria-label="Bullet list" aria-pressed={toolbar.block === 'ul'} className={toolBtn(toolbar.block === 'ul')}>
            <ListBulletIcon className="h-5 w-5" />
          </button>
          <button type="button" onMouseDown={keepFocus} onClick={() => exec('insertOrderedList')} title="Numbered list  (type 1. then space)" aria-label="Numbered list" aria-pressed={toolbar.block === 'ol'} className={toolBtn(toolbar.block === 'ol')}>
            <NumberedListIcon className="h-5 w-5" />
          </button>
          <button type="button" onMouseDown={keepFocus} onClick={() => toggleBlock('blockquote')} title="Quote  (type > then space)" aria-label="Quote" aria-pressed={toolbar.block === 'blockquote'} className={toolBtn(toolbar.block === 'blockquote')}>
            <ChatBubbleBottomCenterTextIcon className="h-5 w-5" />
          </button>
          <button type="button" onMouseDown={keepFocus} onClick={() => insertHtmlNodeAt('<hr />')} title="Divider  (type --- then Enter)" aria-label="Divider" className={toolBtn(false)}>
            <MinusIcon className="h-5 w-5" />
          </button>
          <span className="mx-1 h-5 w-px shrink-0 bg-[#e3d7c3]" aria-hidden />
          <button
            type="button"
            onMouseDown={keepFocus}
            disabled={photoFull}
            onClick={() => fileInputRef.current?.click()}
            title={photoFull ? `Up to ${maxImages} photos` : 'Add photos (or paste / drop them)'}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-extrabold text-[var(--site-primary)] transition-colors hover:bg-white disabled:opacity-40"
          >
            <PhotoIcon className="h-5 w-5" />
            <span>{uploadingCount > 0 ? `Uploading ${uploadingCount}…` : 'Photo'}</span>
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => {
              setVideoOpen((o) => !o);
              window.setTimeout(() => videoInputRef.current?.focus(), 50);
            }}
            aria-expanded={videoOpen}
            title="Add a YouTube video (or paste a YouTube link into the text)"
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-extrabold transition-colors ${
              videoOpen ? 'bg-[var(--site-ink)] text-white' : 'text-[var(--site-primary)] hover:bg-white'
            }`}
          >
            <VideoCameraIcon className="h-5 w-5" />
            <span>Video</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) void uploadFilesAt(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Inline YouTube link row (no browser prompt) */}
        <div className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${videoOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
          <div className="overflow-hidden">
            <form
              className="flex items-center gap-2 border-t border-[#efe5d4] px-2.5 py-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submitVideoUrl();
              }}
            >
              <input
                ref={videoInputRef}
                type="url"
                inputMode="url"
                value={videoUrl}
                tabIndex={videoOpen ? 0 : -1}
                onChange={(e) => setVideoUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setVideoOpen(false);
                }}
                placeholder="Paste a YouTube link"
                className="min-w-0 flex-1 rounded-lg border border-[#dfd3c0] bg-white px-3 py-2 text-base text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                tabIndex={videoOpen ? 0 : -1}
                disabled={videoBusy || !videoUrl.trim()}
                className="shrink-0 rounded-lg bg-[var(--site-primary)] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#b5141a] disabled:opacity-45"
              >
                {videoBusy ? 'Checking…' : 'Add'}
              </button>
              <button
                type="button"
                tabIndex={videoOpen ? 0 : -1}
                onClick={() => setVideoOpen(false)}
                aria-label="Close"
                className="shrink-0 rounded-lg p-2 text-[var(--site-muted)] hover:bg-white"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Writing area */}
      <div className="relative bg-white">
        {dropHintY !== null ? (
          <div style={{ top: dropHintY }} className="pointer-events-none absolute left-3 right-3 z-20 flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--site-primary)]" />
            <span className="h-0.5 flex-1 rounded-full bg-[var(--site-primary)]" />
            <span className="rounded-full bg-[var(--site-primary)] px-2 py-0.5 text-[10px] font-extrabold text-white shadow">Drop here</span>
          </div>
        ) : null}

        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Topic details"
          data-empty={isEmpty ? 'true' : undefined}
          data-placeholder="Write your post here. Paste or drop photos anywhere, or paste a YouTube link to embed it."
          data-placeholder-short="Write your post… paste photos or a YouTube link anytime."
          spellCheck
          onFocus={() => {
            setFocused(true);
            try {
              document.execCommand('defaultParagraphSeparator', false, 'p');
            } catch {
              // older browsers
            }
          }}
          onBlur={() => setFocused(false)}
          onInput={syncOut}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onPaste={handlePaste}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHintY(null);
          }}
          onDrop={(e) => void handleDrop(e)}
          onDragEnd={() => {
            draggingBlockRef.current = null;
            setDropHintY(null);
          }}
          className="kv-forum-wysiwyg relative min-h-[220px] px-4 py-4 text-base leading-relaxed text-[var(--site-ink)] caret-[var(--site-primary)] focus:outline-none sm:min-h-[300px]"
        />
      </div>

      <div className="flex items-center justify-between gap-3 rounded-b-[10px] border-t border-[#f2eadc] bg-[#fffdf9] px-3.5 py-1.5 text-[11px] text-[var(--site-muted)]">
        <span className="hidden min-w-0 truncate sm:inline">
          <b>##</b> heading · <b>-</b> list · <b>1.</b> numbered · <b>&gt;</b> quote · <b>Ctrl+Enter</b> publish
        </span>
        <span className="min-w-0 truncate sm:hidden">
          {imageCount}/{maxImages} photos · {videos.length}/{maxVideos} videos
        </span>
        <span className={`shrink-0 font-bold tabular-nums ${overLimit ? 'text-[var(--site-primary)]' : nearLimit ? 'text-amber-600' : ''}`}>
          {charCount.toLocaleString()}/{maxLength.toLocaleString()}
        </span>
      </div>
    </div>
  );
});

export default ForumRichEditor;
