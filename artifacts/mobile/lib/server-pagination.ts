export type ServerPageInfo = {
  currentPage: number;
  lastPage: number;
  total: number | null;
  hasPrevious: boolean;
  hasNext: boolean;
};

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function positiveInteger(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isInteger(number) && number > 0 ? number : null;
}

export function serverPageInfo(response: unknown): ServerPageInfo | null {
  const root = objectValue(response);
  const payload = objectValue(root.data);
  const meta = objectValue(root.meta ?? payload.meta);
  const links = objectValue(root.links ?? payload.links);
  const currentPage = positiveInteger(meta.current_page ?? root.current_page) ?? 1;
  const reportedLastPage = positiveInteger(meta.last_page ?? root.last_page);
  const hasNextLink = Boolean(links.next);
  const hasPreviousLink = Boolean(links.prev ?? links.previous);
  const lastPage = reportedLastPage ?? (hasNextLink ? currentPage + 1 : currentPage);
  const totalValue = meta.total ?? root.total;
  const total = typeof totalValue === 'number' && Number.isFinite(totalValue)
    ? totalValue
    : typeof totalValue === 'string' && totalValue.trim() && Number.isFinite(Number(totalValue))
      ? Number(totalValue)
      : null;

  if (reportedLastPage === null && !hasNextLink && !hasPreviousLink && total === null) return null;

  return {
    currentPage,
    lastPage: Math.max(currentPage, lastPage),
    total,
    hasPrevious: currentPage > 1 || hasPreviousLink,
    hasNext: currentPage < lastPage || hasNextLink,
  };
}
