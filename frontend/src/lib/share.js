export function reportUrl(reportId) {
  const path = `/dashboard?report=${encodeURIComponent(reportId)}`;
  if (typeof window === 'undefined') return path;
  return new URL(path, window.location.origin).toString();
}

export function reportShareText(report) {
  const category = report?.category
    ? report.category.charAt(0).toUpperCase() + report.category.slice(1)
    : 'Community';
  const area = report?.areaName || 'your area';
  return `${category} report around ${area}. Check it on E don happen.`;
}

export async function shareReport(report) {
  const url = reportUrl(report.id);
  const text = reportShareText(report);
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'E don happen report', text, url });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Sharing is not supported on this device.');
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
