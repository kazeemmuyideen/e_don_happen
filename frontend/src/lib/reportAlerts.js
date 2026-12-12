export function reportSubscription(report, radius = 5) {
  if (!report?.category)
    throw new Error('This report has no category to follow.');
  const coordinates = report.coordinates?.coordinates;
  const latitude = Number(report.latitude ?? coordinates?.[1]);
  const longitude = Number(report.longitude ?? coordinates?.[0]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    throw new Error('This report has no usable area for alerts.');
  const name = report.areaName || report.metadata?.areaName || 'Report area';
  return {
    category: report.category,
    latitude,
    longitude,
    areaOrRadius: radius,
    priorityThreshold: 'normal',
    areas: [{ name, latitude, longitude, areaOrRadius: radius }],
  };
}
