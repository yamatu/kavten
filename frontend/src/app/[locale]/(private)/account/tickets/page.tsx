'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  ChatBubbleLeftRightIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  LifebuoyIcon,
  PaperAirplaneIcon,
  PhoneIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import AccountShell from '@/components/account/AccountShell';
import { TicketService, type Ticket } from '@/services/ticket.service';
import { CustomerService } from '@/services/customer.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { getErrorMessage } from '@/lib/errors';
import type { Order } from '@/types';
import { cn } from '@/lib/utils';

const TICKET_STATUS_META: Record<string, { label: string; cls: string }> = {
  open: { label: 'Open', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  in_progress: { label: 'In Progress', cls: 'border-blue-200 bg-blue-50 text-blue-800' },
  waiting_customer: { label: 'Waiting for You', cls: 'border-rose-200 bg-rose-50 text-rose-800' },
  resolved: { label: 'Resolved', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  closed: { label: 'Closed', cls: 'border-stone-200 bg-stone-100 text-stone-700' },
};

const CATEGORIES = [
  { value: 'order', label: 'Order & Shipping' },
  { value: 'technical', label: 'Engine Setup & Wiring' },
  { value: 'product', label: 'Product & Spare Parts' },
  { value: 'warranty', label: 'Warranty & Returns' },
  { value: 'general', label: 'General Question' },
];

function TicketsPageInner() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams?.get('order') || '';
  const { href } = usePublicI18n();
  const { isAuthenticated } = useCustomer();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(Boolean(initialOrder));
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyingId, setReplyingId] = useState<number | null>(null);

  // Create form state
  const [subject, setSubject] = useState(initialOrder ? `Question about Order #${initialOrder}` : '');
  const [category, setCategory] = useState(initialOrder ? 'order' : 'general');
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [ticketList, orderList] = await Promise.all([
        TicketService.getMyTickets(),
        CustomerService.getMyOrders().catch(() => []),
      ]);
      setTickets(ticketList || []);
      setOrders(orderList || []);
      if ((ticketList || []).length > 0 && !initialOrder) {
        setExpandedId((prev) => prev ?? ticketList[0].id);
      }
    } catch (error) {
      console.error('Failed to load tickets:', error);
    } finally {
      setLoading(false);
    }
  }, [initialOrder]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadData();
  }, [isAuthenticated, loadData]);

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error('Please enter both a subject and message');
      return;
    }
    setSubmitting(true);
    try {
      const created = await TicketService.createTicket({
        subject: subject.trim(),
        category,
        priority,
        order_number: orderNumber.trim() || undefined,
        message: message.trim(),
      });
      setTickets((prev) => [created, ...prev]);
      setExpandedId(created.id);
      setShowForm(false);
      setSubject('');
      setMessage('');
      setOrderNumber('');
      setCategory('general');
      setPriority('normal');
      toast.success('Support ticket submitted! We will reply shortly.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to create ticket'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (ticketId: number) => {
    const text = (replyDrafts[ticketId] || '').trim();
    if (!text) return;
    setReplyingId(ticketId);
    try {
      const reply = await TicketService.replyToTicket(ticketId, { message: text });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                status: t.status === 'resolved' || t.status === 'waiting_customer' ? 'open' : t.status,
                replies: [...(t.replies || []), reply],
              }
            : t,
        ),
      );
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      toast.success('Reply sent');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to send reply'));
    } finally {
      setReplyingId(null);
    }
  };

  const openCount = tickets.filter((t) => ['open', 'in_progress', 'waiting_customer'].includes(t.status)).length;

  return (
    <AccountShell
      active="tickets"
      title="Support & Tickets"
      subtitle="Submit a support request, track replies from our workshop team, or reach us directly."
      badges={{ tickets: openCount }}
      headerAction={
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--site-primary-strong)]"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          <span>{showForm ? 'Close Form' : 'New Ticket'}</span>
        </button>
      }
    >
      {/* Create Support Ticket Form */}
      {showForm ? (
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.22)]">
          <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">
            Open a Support Ticket
          </h3>
          <p className="mt-0.5 text-xs text-[var(--site-muted)]">
            Include your order number or engine model code so our team can give you an exact answer faster.
          </p>

          <form onSubmit={(e) => void handleCreateTicket(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="tkt-subject" className="block text-xs font-bold text-[var(--site-ink)]">
                Subject
              </label>
              <input
                id="tkt-subject"
                type="text"
                maxLength={180}
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Need replacement glow plug for FS-L200AC or shipping status"
                className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3.5 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="tkt-cat" className="block text-xs font-bold text-[var(--site-ink)]">
                  Topic
                </label>
                <select
                  id="tkt-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tkt-order" className="block text-xs font-bold text-[var(--site-ink)]">
                  Related Order <span className="font-normal text-[var(--site-muted)]">(optional)</span>
                </label>
                {orders.length > 0 ? (
                  <select
                    id="tkt-order"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
                  >
                    <option value="">None / General</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.order_number}>
                        #{o.order_number}
                      </option>
                    ))}
                    {initialOrder && !orders.some((o) => o.order_number === initialOrder) ? (
                      <option value={initialOrder}>#{initialOrder}</option>
                    ) : null}
                  </select>
                ) : (
                  <input
                    id="tkt-order"
                    type="text"
                    maxLength={100}
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="Order number"
                    className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label htmlFor="tkt-prio" className="block text-xs font-bold text-[var(--site-ink)]">
                  Priority
                </label>
                <select
                  id="tkt-prio"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')}
                  className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="tkt-msg" className="block text-xs font-bold text-[var(--site-ink)]">
                Message
              </label>
              <textarea
                id="tkt-msg"
                rows={4}
                maxLength={5000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question, part number, or issue in detail…"
                className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3.5 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-[11px] border border-[#dfd2be] px-4 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-ink)] px-5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[var(--site-primary)] disabled:opacity-50"
              >
                <PaperAirplaneIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Submitting…' : 'Submit Ticket'}</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Ticket History & Inline Conversation Threads */}
      <section className="space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-[16px] border border-[#e5d9c6] bg-white" />
            ))}
          </div>
        ) : tickets.length > 0 ? (
          tickets.map((ticket) => {
            const st = TICKET_STATUS_META[ticket.status] || TICKET_STATUS_META.open;
            const isOpen = expandedId === ticket.id;
            const replies = ticket.replies || [];
            const isClosed = ticket.status === 'closed';

            return (
              <article
                key={ticket.id}
                className="overflow-hidden rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)]"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : ticket.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#fdfaf5]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--site-muted)]">
                        {ticket.ticket_number}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                      {ticket.order_number ? (
                        <span className="rounded-full border border-[#e5d8c3] bg-[#faf5ec] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--site-ink)]">
                          Order #{ticket.order_number}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-1 truncate text-sm font-extrabold text-[var(--site-ink)] sm:text-base">
                      {ticket.subject}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--site-muted)]">
                      {new Date(ticket.created_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                      {' · '}
                      {replies.length} repl{replies.length === 1 ? 'y' : 'ies'}
                    </p>
                  </div>
                  <ChevronDownIcon
                    className={cn(
                      'h-5 w-5 shrink-0 text-[var(--site-muted)] transition-transform duration-200',
                      isOpen && 'rotate-180 text-[var(--site-primary)]',
                    )}
                    aria-hidden="true"
                  />
                </button>

                {isOpen ? (
                  <div className="border-t border-[#f1e8d9] bg-[#fdfaf5] p-5 space-y-4">
                    {/* Original Message */}
                    <div className="rounded-[12px] border border-[#e7dcc9] bg-white p-4">
                      <div className="flex items-center justify-between text-xs text-[var(--site-muted)]">
                        <span className="font-bold text-[var(--site-ink)]">You</span>
                        <span>{new Date(ticket.created_at).toLocaleString()}</span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--site-ink)]/90">
                        {ticket.message}
                      </p>
                    </div>

                    {/* Replies */}
                    {replies.map((reply) => {
                      const isStaff = Boolean(reply.admin_user_id) || !reply.customer_id;
                      return (
                        <div
                          key={reply.id}
                          className={cn(
                            'rounded-[12px] border p-4',
                            isStaff
                              ? 'border-[#f0d8d8] bg-[#fff7f7]'
                              : 'border-[#e7dcc9] bg-white',
                          )}
                        >
                          <div className="flex items-center justify-between text-xs text-[var(--site-muted)]">
                            <span className={cn('font-bold', isStaff ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]')}>
                              {isStaff ? 'Kavten Support Team' : 'You'}
                            </span>
                            <span>{new Date(reply.created_at).toLocaleString()}</span>
                          </div>
                          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--site-ink)]/90">
                            {reply.message}
                          </p>
                        </div>
                      );
                    })}

                    {/* Reply Box */}
                    {!isClosed ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <textarea
                          rows={2}
                          value={replyDrafts[ticket.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                          }
                          placeholder="Write a follow-up message…"
                          className="min-w-0 flex-1 rounded-[11px] border border-[#dfd2be] bg-white px-3.5 py-2 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={replyingId === ticket.id || !(replyDrafts[ticket.id] || '').trim()}
                          onClick={() => void handleReply(ticket.id)}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-[11px] bg-[var(--site-ink)] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[var(--site-primary)] disabled:opacity-50"
                        >
                          <PaperAirplaneIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{replyingId === ticket.id ? 'Sending…' : 'Reply'}</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-[var(--site-muted)]">
                        This ticket is closed. Open a new ticket if you need further assistance.
                      </p>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })
        ) : (
          <div className="rounded-[16px] border border-dashed border-[#dfd2be] bg-white px-6 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f7f4] text-emerald-700">
              <LifebuoyIcon className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-extrabold text-[var(--site-ink)]">No support tickets yet</h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-[var(--site-muted)] sm:text-sm">
              Need help with an order, spare parts compatibility, or engine startup? Open a ticket and keep the whole conversation organized here.
            </p>
            {!showForm ? (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--site-primary-strong)]"
              >
                <PlusIcon className="h-4 w-4" aria-hidden="true" />
                <span>Create First Support Ticket</span>
              </button>
            ) : null}
          </div>
        )}
      </section>

      {/* Direct Support Channels Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <a
          href="mailto:service@kavten.com"
          className="rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-colors hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#fdf1ee] text-[var(--site-primary)]">
            <EnvelopeIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2.5 text-xs font-semibold text-[var(--site-muted)]">Direct Email</p>
          <p className="mt-0.5 text-sm font-extrabold text-[var(--site-ink)]">service@kavten.com</p>
        </a>

        <a
          href="tel:+8619306210855"
          className="rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-colors hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#f1f6fa] text-sky-700">
            <PhoneIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2.5 text-xs font-semibold text-[var(--site-muted)]">Phone · Mon–Fri</p>
          <p className="mt-0.5 text-sm font-extrabold text-[var(--site-ink)]">+86 193 0621 0855</p>
        </a>

        <Link
          href={href('/forum')}
          className="rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-colors hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#fdf6e4] text-amber-800">
            <ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2.5 text-xs font-semibold text-[var(--site-muted)]">Community Help</p>
          <p className="mt-0.5 text-sm font-extrabold text-[var(--site-ink)]">Ask the Kavten Forum →</p>
        </Link>
      </section>
    </AccountShell>
  );
}

export default function AccountTicketsPage() {
  return (
    <Suspense fallback={null}>
      <TicketsPageInner />
    </Suspense>
  );
}
