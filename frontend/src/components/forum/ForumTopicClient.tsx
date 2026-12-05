'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { HandThumbUpIcon as HandThumbUpSolid } from '@heroicons/react/24/solid';
import { ArrowLeftIcon, ChatBubbleLeftRightIcon, EyeIcon, FlagIcon, HandThumbUpIcon, LockClosedIcon, PencilSquareIcon, TrashIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { AuthorBadge, ForumAvatar, ForumContent, ForumImagePicker, PostTypePill, StatusPill, timeAgo } from '@/components/forum/ForumUI';
import { ForumService, forumProductHubPath, type ForumReply, type ForumThread } from '@/services/forum.service';
import { useCustomer } from '@/store/customer.store';
import { formatCurrency, getProductImageUrl, productPathSegment } from '@/lib/utils';
import type { Product } from '@/types';

function LikeButton({ liked, count, onClick }: { liked?: boolean; count: number; onClick: () => void }) {
  const Icon = liked ? HandThumbUpSolid : HandThumbUpIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!liked}
      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-semibold transition-all duration-150 active:scale-95 ${liked ? 'border-[var(--site-primary)] bg-[var(--site-primary)] text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-[var(--site-primary)]'}`}
    >
      <Icon className="h-4 w-4" />
      {count > 0 ? count : 'Like'}
    </button>
  );
}

export default function ForumTopicClient({ initial }: { initial: ForumThread }) {
  const router = useRouter();
  const { isAuthenticated, customer } = useCustomer();
  const [thread, setThread] = useState<ForumThread>(initial);
  const [reply, setReply] = useState('');
  const [replyImages, setReplyImages] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [editingReply, setEditingReply] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const pendingLikesRef = useRef<Set<string>>(new Set());
  const post = thread.post;
  const needsName = isAuthenticated && !customer?.display_name;

  const refresh = useCallback(async (countView = false) => {
    try {
      setThread(await ForumService.thread(post.id, countView));
    } catch {
      // keep server-rendered copy
    }
  }, [post.id]);

  useEffect(() => {
    // Counts one view per page load and loads viewer-specific like state / own pending replies.
    void refresh(true);
  }, [refresh, isAuthenticated]);

  const requireLogin = (): boolean => {
    if (isAuthenticated) return true;
    router.push(`/login?returnUrl=${encodeURIComponent(window.location.pathname)}`);
    return false;
  };

  const like = async (type: 'post' | 'reply', id: number) => {
    if (!requireLogin()) return;
    const key = `${type}:${id}`;
    if (pendingLikesRef.current.has(key)) return;

    const currentItem =
      type === 'post' ? thread.post : thread.replies.find((x) => x.id === id);
    if (!currentItem) return;

    const prevLiked = Boolean(currentItem.liked_by_me);
    const prevCount = currentItem.like_count;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    const applyState = (liked: boolean, likeCount: number) => {
      setThread((t) =>
        type === 'post'
          ? { ...t, post: { ...t.post, liked_by_me: liked, like_count: likeCount } }
          : {
              ...t,
              replies: t.replies.map((x) =>
                x.id === id ? { ...x, liked_by_me: liked, like_count: likeCount } : x
              ),
            }
      );
    };

    pendingLikesRef.current.add(key);
    // Optimistic update for instant visual feedback
    applyState(nextLiked, nextCount);
    try {
      const r = await ForumService.toggleLike(type, id);
      applyState(r.liked, r.like_count);
    } catch {
      // Revert if server rejected or network failed
      applyState(prevLiked, prevCount);
    } finally {
      pendingLikesRef.current.delete(key);
    }
  };

  const report = async (type: 'post' | 'reply', id: number) => {
    if (!requireLogin()) return;
    const reason = window.prompt('Why should a moderator look at this? (optional)') ?? null;
    if (reason === null) return;
    try {
      await ForumService.report(type, id, reason);
      toast.success('Thanks, a moderator will take a look.');
    } catch {
      // handled
    }
  };

  const submitReply = async () => {
    if (!requireLogin()) return;
    if (reply.trim().length < 2) {
      toast.error('Please write a reply first');
      return;
    }
    setSending(true);
    try {
      const { reply: created, message } = await ForumService.reply(post.id, reply, replyImages);
      setThread((t) => ({ ...t, replies: [...t.replies, created], post: { ...t.post, reply_count: t.post.reply_count + (created.status === 'approved' ? 1 : 0) } }));
      setReply('');
      setReplyImages([]);
      toast.success(message || 'Reply posted');
    } catch {
      // handled
    } finally {
      setSending(false);
    }
  };

  const saveReplyEdit = async (r: ForumReply) => {
    try {
      const { status } = await ForumService.updateReply(r.id, editText, r.image_list);
      setThread((t) => ({ ...t, replies: t.replies.map((x) => (x.id === r.id ? { ...x, content: editText, status } : x)) }));
      setEditingReply(null);
      toast.success(status === 'pending' ? 'Saved — awaiting review' : 'Reply updated');
    } catch {
      // handled
    }
  };

  const removeReply = async (id: number) => {
    if (!window.confirm('Delete this reply?')) return;
    try {
      await ForumService.deleteReply(id);
      setThread((t) => ({ ...t, replies: t.replies.filter((x) => x.id !== id) }));
    } catch {
      // handled
    }
  };

  const removePost = async () => {
    if (!window.confirm('Delete this topic and all its replies?')) return;
    try {
      await ForumService.deletePost(post.id);
      toast.success('Topic deleted');
      router.push('/forum');
    } catch {
      // handled
    }
  };

  const product = thread.product?.[0];

  return (
    <Layout>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <nav className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-500" aria-label="Breadcrumb">
          <Link href="/forum" className="inline-flex items-center gap-1 font-semibold hover:text-[var(--site-primary)]"><ArrowLeftIcon className="h-4 w-4" />Forum</Link>
          {post.category ? (
            <>
              <span aria-hidden="true">/</span>
              <Link href={`/forum?category=${post.category.slug}`} className="font-semibold hover:text-[var(--site-primary)]">{post.category.name}</Link>
            </>
          ) : null}
        </nav>

        <article className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 sm:p-7">
          {post.status !== 'approved' ? (
            <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <StatusPill status={post.status} />{' '}
              {post.status === 'pending' ? 'Only you can see this topic until a moderator approves it.' : post.reject_reason || 'This topic is not public.'}
            </div>
          ) : null}
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <PostTypePill type={post.post_type} />
            {post.engine_spec ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#e3d7c3] bg-[var(--site-cream)] px-2.5 py-0.5 text-xs font-bold text-[#614a35]">
                <WrenchScrewdriverIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                {post.engine_spec}
              </span>
            ) : null}
          </div>
          <h1 className="kv-display flex items-start gap-2 text-2xl font-extrabold leading-tight text-[var(--site-ink)] sm:text-3xl">
            {post.is_locked ? <LockClosedIcon className="mt-1.5 h-6 w-6 shrink-0 text-slate-500" aria-label="Locked" /> : null}
            {post.title}
          </h1>
          <div className="mt-4 flex items-center gap-3">
            <ForumAvatar author={post.author} size={44} />
            <div className="text-sm">
              <div className="flex items-center gap-2 font-bold text-slate-900">{post.author.display_name} <AuthorBadge author={post.author} /></div>
              <div className="text-slate-500">
                <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
                {post.edited_at ? ' · edited' : ''}
              </div>
            </div>
          </div>
          <div className="mt-5">
            <ForumContent text={post.content} images={post.image_list} videos={post.video_list || []} />
          </div>

          {product ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-slate-200 p-3 hover:border-[var(--site-ink)]">
              <Link href={`/products/${productPathSegment(product as unknown as Product)}`} className="flex min-w-0 flex-1 items-center gap-3">
                <img src={getProductImageUrl(product.image_urls || [], '/images/default-product.svg')} alt={product.name} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase text-slate-500">Product discussed</p>
                  <p className="truncate font-semibold text-slate-900">{product.name}</p>
                  {product.price > 0 ? <p className="text-sm font-bold text-[var(--site-primary)]">{formatCurrency(product.price)}</p> : null}
                </div>
              </Link>
              <Link
                href={forumProductHubPath(product)}
                className="shrink-0 rounded-full border border-[#dfd3c0] bg-[var(--site-cream)] px-3 py-1.5 text-xs font-extrabold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
              >
                All discussions for this model →
              </Link>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-sm">
            <LikeButton liked={post.liked_by_me} count={post.like_count} onClick={() => void like('post', post.id)} />
            <span className="inline-flex items-center gap-1 text-slate-500"><ChatBubbleLeftRightIcon className="h-4 w-4" />{post.reply_count}</span>
            <span className="inline-flex items-center gap-1 text-slate-500"><EyeIcon className="h-4 w-4" />{post.view_count}</span>
            <span className="flex-1" />
            {post.is_mine ? (
              <>
                <Link href={`/forum/new?edit=${post.id}`} className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"><PencilSquareIcon className="h-4 w-4" />Edit</Link>
                <button type="button" onClick={() => void removePost()} className="inline-flex items-center gap-1 font-semibold text-red-600 hover:text-red-700"><TrashIcon className="h-4 w-4" />Delete</button>
              </>
            ) : (
              <button type="button" onClick={() => void report('post', post.id)} className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600"><FlagIcon className="h-4 w-4" />Report</button>
            )}
          </div>
        </article>

        <section className="mt-6" aria-labelledby="replies-heading">
          <h2 id="replies-heading" className="mb-3 text-lg font-bold text-slate-900">{thread.replies.length} {thread.replies.length === 1 ? 'reply' : 'replies'}</h2>
          <ol className="space-y-3">
            {thread.replies.map((r) => (
              <li key={r.id} id={`reply-${r.id}`} className={`rounded-xl border-2 bg-white p-4 ${r.author.type === 'staff' ? 'border-[var(--site-primary)]/60' : 'border-slate-200'}`}>
                <div className="flex items-center gap-3">
                  <ForumAvatar author={r.author} size={36} />
                  <div className="text-sm">
                    <div className="flex items-center gap-2 font-bold text-slate-900">{r.author.display_name} <AuthorBadge author={r.author} /></div>
                    <div className="text-xs text-slate-500"><time dateTime={r.created_at}>{timeAgo(r.created_at)}</time>{r.edited_at ? ' · edited' : ''}</div>
                  </div>
                  {r.status !== 'approved' ? <span className="ml-auto"><StatusPill status={r.status} /></span> : null}
                </div>
                <div className="mt-3">
                  {editingReply === r.id ? (
                    <div>
                      <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} className="w-full rounded-lg border-2 border-slate-200 p-2 text-sm focus:border-[var(--site-ink)] focus:outline-none" />
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => void saveReplyEdit(r)} className="kv-btn kv-btn-red kv-btn-sm">Save</button>
                        <button type="button" onClick={() => setEditingReply(null)} className="text-sm font-semibold text-slate-600">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <ForumContent text={r.content} images={r.image_list} />
                  )}
                </div>
                <div className="mt-3 flex items-center gap-3 text-sm">
                  <LikeButton liked={r.liked_by_me} count={r.like_count} onClick={() => void like('reply', r.id)} />
                  <span className="flex-1" />
                  {r.is_mine ? (
                    <>
                      <button type="button" onClick={() => { setEditingReply(r.id); setEditText(r.content); }} className="font-semibold text-slate-600 hover:text-slate-900">Edit</button>
                      <button type="button" onClick={() => void removeReply(r.id)} className="font-semibold text-red-600">Delete</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => void report('reply', r.id)} className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600"><FlagIcon className="h-4 w-4" />Report</button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-6 rounded-2xl border-2 border-slate-200 bg-white p-5">
          {post.is_locked ? (
            <p className="flex items-center gap-2 text-sm text-slate-600"><LockClosedIcon className="h-5 w-5" />This topic is locked. New replies are disabled.</p>
          ) : post.status !== 'approved' ? (
            <p className="text-sm text-slate-600">Replies open once the topic is approved.</p>
          ) : !isAuthenticated ? (
            <p className="text-sm text-slate-700">
              <Link href={`/login?returnUrl=${encodeURIComponent(`/forum/${post.id}-${post.slug}`)}`} className="font-bold text-[var(--site-primary)] underline">Log in</Link> or{' '}
              <Link href={`/register?returnUrl=${encodeURIComponent(`/forum/${post.id}-${post.slug}`)}`} className="font-bold text-[var(--site-primary)] underline">create a free account</Link> to join the discussion.
            </p>
          ) : needsName ? (
            <p className="text-sm text-slate-700">
              Choose a display name in your <Link href="/account/community" className="font-bold text-[var(--site-primary)] underline">community profile</Link> before replying.
            </p>
          ) : (
            <div>
              <label htmlFor="reply-box" className="mb-2 block text-sm font-bold text-slate-900">Write a reply</label>
              <textarea
                id="reply-box"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={5}
                maxLength={5000}
                placeholder="Share your experience, settings or a tip…"
                className="w-full rounded-lg border-2 border-slate-200 p-3 text-sm focus:border-[var(--site-ink)] focus:outline-none"
              />
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <ForumImagePicker images={replyImages} onChange={setReplyImages} max={4} />
                <button type="button" disabled={sending} onClick={() => void submitReply()} className="kv-btn kv-btn-red">
                  {sending ? 'Posting…' : 'Post reply'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
