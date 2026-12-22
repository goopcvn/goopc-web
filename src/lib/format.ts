/** 2026-12-22 -> 22/12/2026 */
export const vnDate = (d: string) => d.split("-").reverse().join("/");

export const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const slugify = (s: string) =>
  s.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const newest = (dates: (string | undefined)[]): string | undefined => dates.filter(Boolean).sort().at(-1) as string | undefined;
export const oldest = (dates: string[]): string | undefined => [...dates].sort()[0];
