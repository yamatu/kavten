import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';

export interface EmailPublicConfig {
  enabled: boolean;
  provider: string;
  verification_enabled: boolean;
  marketing_enabled: boolean;
  code_expiry_minutes: number;
  code_resend_seconds: number;
}

export interface EmailSettings {
  id: number;
  enabled: boolean;
  provider: string;
  from_name: string;
  from_email: string;
  reply_to: string;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  smtp_password: string;
  smtp_tls_mode: string;

  resend_api_key?: string;
  resend_webhook_secret?: string;
  alimail_endpoint?: string;
  alimail_client_id?: string;
  alimail_client_secret?: string;
  alimail_account_email?: string;
  verification_enabled: boolean;
  marketing_enabled: boolean;
  shipping_notifications_enabled?: boolean;
  // Legacy: kept for compatibility.
  order_notifications_enabled?: boolean;
  order_created_notifications_enabled?: boolean;
  order_paid_notifications_enabled?: boolean;
  order_notification_emails?: string;
  contact_notifications_enabled?: boolean;
  contact_notification_emails?: string;
  code_expiry_minutes: number;
  code_resend_seconds: number;
  has_smtp_password?: boolean;
  has_resend_api_key?: boolean;
  has_alimail_client_secret?: boolean;
}

export interface MailboxFolder {
  id: string;
  key: string;
  name: string;
  label: string;
}

export interface MailboxConfig {
  enabled: boolean;
  provider: string;
  account_email: string;
  from_email: string;
  from_name: string;
  reply_to: string;
  folders: MailboxFolder[];
  can_read: boolean;
}

export interface MailboxMessage {
  id?: string;
  messageId?: string;
  mailId?: string;
  subject?: string;
  title?: string;
  from?: string | { email?: string; name?: string };
  sender?: string | { email?: string; name?: string };
  senderEmail?: string;
  fromEmail?: string;
  sentDateTime?: string;
  receivedDateTime?: string;
  createdDateTime?: string;
  date?: string;
  hasAttachments?: boolean;
  attachments?: MailboxAttachment[];
  body?: { bodyHtml?: string; bodyText?: string };
  bodyHtml?: string;
  html?: string;
  bodyText?: string;
  text?: string;
  summary?: string;
  [key: string]: unknown;
}

export interface MailboxAttachment {
  id?: string;
  name?: string;
  filename?: string;
  contentType?: string;
  size?: number;
  [key: string]: unknown;
}

export interface MailboxMessagesResponse {
  messages?: MailboxMessage[];
  items?: MailboxMessage[];
  data?: { messages?: MailboxMessage[] };
  nextCursor?: string;
  hasMore?: boolean;
}

export interface MailboxMessageResponse {
  message?: MailboxMessage;
  data?: { message?: MailboxMessage };
}

export interface ResendWebhook {
  id: string;
  endpoint?: string;
  events?: string[];
  status?: string;
  [key: string]: unknown;
}

export type ResendWebhooksResponse = { data?: ResendWebhook[]; webhooks?: ResendWebhook[] } | ResendWebhook[];


export interface EmailAccountView {
  id: number;
  name: string;
  role: 'sales' | 'service' | 'general' | string;
  badge_color: string;
  email: string;
  display_name: string;
  reply_to: string;
  provider: 'imap_smtp' | 'alimail' | string;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  smtp_tls_mode: string;
  imap_host: string;
  imap_port: number;
  imap_username: string;
  imap_tls: boolean;
  alimail_endpoint?: string;
  alimail_client_id?: string;
  signature_html?: string;
  signature_text?: string;
  forward_enabled: boolean;
  forward_to: string;
  forward_prefix: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  last_seen_uid?: number;
  last_sync_at?: string | null;
  last_sync_error?: string;
  has_smtp_password: boolean;
  has_imap_password: boolean;
  has_alimail_secret: boolean;
  is_configured: boolean;
}

export interface EmailForwardLog {
  id: number;
  account_id: number;
  account_email: string;
  account_role: string;
  message_uid: string;
  from_email: string;
  subject: string;
  forwarded_to: string;
  status: string;
  error_msg?: string;
  created_at: string;
}

export interface WebmailFolder {
  id: string;
  name: string;
  label: string;
  role: string;
  total: number;
  unread: number;
}

export interface WebmailMessageSummary {
  id: string;
  uid?: number;
  account_id: number;
  account_email: string;
  account_name: string;
  account_role: string;
  account_color: string;
  folder: string;
  subject: string;
  from_name: string;
  from_email: string;
  to?: string[];
  cc?: string[];
  date: string;
  timestamp: number;
  is_read: boolean;
  is_starred: boolean;
  has_attachments: boolean;
  message_id?: string;
  size?: number;
}

export interface WebmailAttachmentMeta {
  id: string;
  filename: string;
  content_type: string;
  size: number;
}

export interface WebmailMessageDetail extends WebmailMessageSummary {
  reply_to?: string;
  text_body: string;
  html_body: string;
  attachments: WebmailAttachmentMeta[];
}

export class EmailService {
  static async getPublicConfig(): Promise<EmailPublicConfig> {
    const res = await apiClient.get<APIResponse<EmailPublicConfig>>('/public/email/config');
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to load email config');
  }

  static async sendCode(payload: { email: string; purpose: 'register' | 'reset' }): Promise<void> {
    const res = await apiClient.post<APIResponse<void>>('/public/email/send-code', payload);
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to send code');
  }

  static async requestPasswordReset(email: string): Promise<void> {
    const res = await apiClient.post<APIResponse<void>>('/customer/password-reset/request', { email });
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to request reset');
  }

  static async confirmPasswordReset(payload: { email: string; code: string; new_password: string; confirm_password: string }): Promise<void> {
    const res = await apiClient.post<APIResponse<void>>('/customer/password-reset/confirm', payload);
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to reset password');
  }

  // Admin
  static async getSettings(): Promise<EmailSettings> {
    const res = await apiClient.get<APIResponse<EmailSettings>>('/admin/email/settings');
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to load email settings');
  }

  static async updateSettings(payload: Partial<EmailSettings>): Promise<EmailSettings> {
    const res = await apiClient.put<APIResponse<EmailSettings>>('/admin/email/settings?allow_clear=1', payload);
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to save email settings');
  }

  static async sendTest(to: string): Promise<void> {
    const res = await apiClient.post<APIResponse<void>>('/admin/email/test', { to });
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to send test');
  }

  static async send(payload: { to: string; subject: string; html?: string; text?: string }): Promise<void> {
    const res = await apiClient.post<APIResponse<void>>('/admin/email/send', payload);
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to send');
  }

  static async mailboxConfig(): Promise<MailboxConfig> {
    const res = await apiClient.get<APIResponse<MailboxConfig>>('/admin/email/mailbox/config');
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to load mailbox config');
  }

  static async mailboxMessages(folderId: string, params?: { cursor?: string; size?: number }): Promise<MailboxMessagesResponse> {
    const res = await apiClient.get<APIResponse<MailboxMessagesResponse>>(`/admin/email/mailbox/folders/${encodeURIComponent(folderId)}/messages`, { params });
    if (res.data.success) return res.data.data || {};
    throw new Error(res.data.message || res.data.error || 'Failed to load messages');
  }

  static async mailboxMessage(messageId: string): Promise<MailboxMessageResponse> {
    const res = await apiClient.get<APIResponse<MailboxMessageResponse>>(`/admin/email/mailbox/messages/${encodeURIComponent(messageId)}`);
    if (res.data.success) return res.data.data || {};
    throw new Error(res.data.message || res.data.error || 'Failed to load message');
  }

  static async mailboxAttachments(messageId: string): Promise<{ attachments?: MailboxAttachment[]; data?: { attachments?: MailboxAttachment[] } }> {
    const res = await apiClient.get<APIResponse<{ attachments?: MailboxAttachment[]; data?: { attachments?: MailboxAttachment[] } }>>(`/admin/email/mailbox/messages/${encodeURIComponent(messageId)}/attachments`);
    if (res.data.success) return res.data.data || {};
    throw new Error(res.data.message || res.data.error || 'Failed to load attachments');
  }

  static async downloadAttachment(messageId: string, attachmentId: string): Promise<{ blob: Blob; filename: string }> {
    const res = await apiClient.get<Blob>(`/admin/email/mailbox/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/download`, {
      responseType: 'blob',
    });
    const disposition = String(res.headers?.['content-disposition'] || '');
    const match = disposition.match(/filename="?([^"]+)"?/i);
    return { blob: res.data, filename: match?.[1] || 'attachment' };
  }

  static async resendWebhooksList(): Promise<ResendWebhooksResponse> {
    const res = await apiClient.get<APIResponse<ResendWebhooksResponse>>('/admin/email/resend/webhooks');
    if (res.data.success && res.data.data !== undefined) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to list webhooks');
  }

  static async resendWebhooksCreate(payload: { endpoint: string; events: string[] }): Promise<ResendWebhook> {
    const res = await apiClient.post<APIResponse<ResendWebhook>>('/admin/email/resend/webhooks', payload);
    if (res.data.success && res.data.data !== undefined) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to create webhook');
  }

  static async resendWebhooksUpdate(id: string, payload: { endpoint?: string; events?: string[]; status?: string }): Promise<ResendWebhook> {
    const res = await apiClient.put<APIResponse<ResendWebhook>>(`/admin/email/resend/webhooks/${id}`, payload);
    if (res.data.success && res.data.data !== undefined) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to update webhook');
  }

  static async resendWebhooksRemove(id: string): Promise<unknown> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/email/resend/webhooks/${id}`);
    if (res.data.success) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to delete webhook');
  }

  static async broadcast(payload: {
    subject: string;
    html: string;
    text?: string;
    test_to?: string;
    limit?: number;
  }): Promise<{ sent?: number; failed?: number; total?: number; skipped?: number }> {
    const res = await apiClient.post<APIResponse<{ sent?: number; failed?: number; total?: number; skipped?: number }>>('/admin/email/broadcast', payload);
    if (res.data.success) return res.data.data || {};
    throw new Error(res.data.message || res.data.error || 'Failed to send broadcast');
  }

  // ==================== Multi-Account Webmail & QQ Auto-Forward ====================

  static async listAccounts(): Promise<EmailAccountView[]> {
    const res = await apiClient.get<APIResponse<EmailAccountView[]>>('/admin/email/accounts');
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || 'Failed to load email accounts');
  }

  static async createAccount(payload: Record<string, unknown>): Promise<EmailAccountView> {
    const res = await apiClient.post<APIResponse<EmailAccountView>>('/admin/email/accounts', payload);
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to create email account');
  }

  static async updateAccount(id: number, payload: Record<string, unknown>): Promise<EmailAccountView> {
    const res = await apiClient.put<APIResponse<EmailAccountView>>(`/admin/email/accounts/${id}`, payload);
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to update email account');
  }

  static async deleteAccount(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/email/accounts/${id}`);
    if (!res.data.success) throw new Error(res.data.message || 'Failed to delete email account');
  }

  static async testAccount(id: number): Promise<Record<string, any>> {
    const res = await apiClient.post<APIResponse<Record<string, any>>>(`/admin/email/accounts/${id}/test`);
    return res.data.data || {};
  }

  static async syncForwardAccount(id: number, testLatest = false): Promise<{
    baselined?: boolean;
    checked: number;
    forwarded: number;
    skipped: number;
    last_seen_uid: number;
    error?: string;
  }> {
    const res = await apiClient.post<APIResponse<any>>(`/admin/email/accounts/${id}/sync-forward${testLatest ? '?test_latest=1' : ''}`);
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || 'Sync forward failed');
  }

  static async listForwardLogs(): Promise<EmailForwardLog[]> {
    const res = await apiClient.get<APIResponse<EmailForwardLog[]>>('/admin/email/forward-logs');
    if (res.data.success && res.data.data) return res.data.data;
    return [];
  }

  static async webmailFolders(accountId: number | 'all'): Promise<WebmailFolder[]> {
    const res = await apiClient.get<APIResponse<WebmailFolder[]>>('/admin/email/webmail/folders', {
      params: { account_id: accountId },
    });
    if (res.data.success && res.data.data) return res.data.data;
    return [];
  }

  static async webmailMessages(params: {
    account_id: number | 'all';
    folder?: string;
    page?: number;
    page_size?: number;
    q?: string;
    unread_only?: boolean;
  }): Promise<{ messages: WebmailMessageSummary[]; total: number; page: number; warnings?: string[] }> {
    const res = await apiClient.get<APIResponse<any>>('/admin/email/webmail/messages', {
      params: {
        account_id: params.account_id,
        folder: params.folder || 'INBOX',
        page: params.page || 1,
        page_size: params.page_size || 25,
        q: params.q || '',
        unread_only: params.unread_only ? '1' : '0',
      },
    });
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || res.data.error || 'Failed to load messages');
  }

  static async webmailMessageDetail(accountId: number, folder: string, msgId: string): Promise<WebmailMessageDetail> {
    const res = await apiClient.get<APIResponse<WebmailMessageDetail>>(
      `/admin/email/webmail/messages/${encodeURIComponent(msgId)}`,
      { params: { account_id: accountId, folder } }
    );
    if (res.data.success && res.data.data) return res.data.data;
    throw new Error(res.data.message || 'Failed to load message');
  }

  static async webmailDownloadAttachment(accountId: number, folder: string, msgId: string, attId: string): Promise<{ blob: Blob }> {
    const res = await apiClient.get<Blob>(
      `/admin/email/webmail/messages/${encodeURIComponent(msgId)}/attachments/${encodeURIComponent(attId)}`,
      { params: { account_id: accountId, folder }, responseType: 'blob' }
    );
    return { blob: res.data };
  }

  static async webmailUpdateFlags(msgId: string, payload: { account_id: number; folder: string; seen?: boolean; starred?: boolean }): Promise<void> {
    await apiClient.patch(`/admin/email/webmail/messages/${encodeURIComponent(msgId)}/flags`, payload);
  }

  static async webmailDeleteMessage(accountId: number, folder: string, msgId: string, permanent = false): Promise<void> {
    await apiClient.delete(`/admin/email/webmail/messages/${encodeURIComponent(msgId)}`, {
      params: { account_id: accountId, folder, permanent: permanent ? '1' : '0' },
    });
  }

  static async webmailSend(payload: {
    account_id: number;
    to: string;
    cc?: string;
    bcc?: string;
    subject: string;
    text?: string;
    html?: string;
    in_reply_to?: string;
    references?: string;
    append_signature?: boolean;
    files?: File[];
  }): Promise<void> {
    if (payload.files && payload.files.length > 0) {
      const fd = new FormData();
      fd.append('account_id', String(payload.account_id));
      fd.append('to', payload.to);
      if (payload.cc) fd.append('cc', payload.cc);
      if (payload.bcc) fd.append('bcc', payload.bcc);
      fd.append('subject', payload.subject);
      if (payload.text) fd.append('text', payload.text);
      if (payload.html) fd.append('html', payload.html);
      if (payload.in_reply_to) fd.append('in_reply_to', payload.in_reply_to);
      if (payload.references) fd.append('references', payload.references);
      fd.append('append_signature', payload.append_signature === false ? 'false' : 'true');
      payload.files.forEach((f) => fd.append('attachments', f));
      const res = await apiClient.post<APIResponse<unknown>>('/admin/email/webmail/send', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to send');
      return;
    }
    const res = await apiClient.post<APIResponse<unknown>>('/admin/email/webmail/send', payload);
    if (!res.data.success) throw new Error(res.data.message || res.data.error || 'Failed to send');
  }
}
