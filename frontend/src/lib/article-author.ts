// Articles written from the default admin account would otherwise be bylined
// "System Administrator" in the page and in BlogPosting.author, which reads as
// unattributed content. Such names are dropped so the Organization is the author.
const SYSTEM_AUTHOR = /^(?:system(?:\s+administrator)?|admin(?:istrator)?|root|super\s*admin)$/i;

export function publicAuthorName(name?: string | null): string {
  const value = String(name || '').trim();
  return value && !SYSTEM_AUTHOR.test(value) ? value : '';
}
