export function extractImageSrc(item: unknown): string {
  if (typeof item === 'string') return item.trim();
  if (!item || typeof item !== 'object') return '';
  const rec = item as Record<string, unknown>;
  const src = rec.src ?? rec.url ?? rec.path ?? rec.href;
  return typeof src === 'string' ? src.trim() : '';
}

export function isRedrawnImage(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  return (item as { is_redrawn?: unknown }).is_redrawn === true;
}

export function normalizeExamImages(val: unknown): {
  images: string[];
  redrawn_images: string[];
} {
  if (!Array.isArray(val)) return { images: [], redrawn_images: [] };
  const images: string[] = [];
  const redrawn_images: string[] = [];
  for (const item of val) {
    const src = extractImageSrc(item);
    if (!src) continue;
    images.push(src);
    if (isRedrawnImage(item)) redrawn_images.push(src);
  }
  return { images, redrawn_images };
}

export function parseAnswerMeta(raw: unknown):
  | { is_ai_answer?: boolean; badge_label?: string }
  | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const badge_label =
    typeof rec.badge_label === 'string' && rec.badge_label.trim()
      ? rec.badge_label.trim()
      : undefined;
  const is_ai_answer = rec.is_ai_answer === true;
  if (!is_ai_answer && !badge_label) return undefined;
  return { is_ai_answer: is_ai_answer || Boolean(badge_label), badge_label };
}
