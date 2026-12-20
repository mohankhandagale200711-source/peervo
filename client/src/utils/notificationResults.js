export function mergeNotificationArrivals(previous, fetched, recentIds) {
  const recent = previous.filter((item) => recentIds.has(item._id?.toString()));
  const ids = new Set(recent.map((item) => item._id?.toString()));
  return [...recent, ...fetched.filter((item) => !ids.has(item._id?.toString()))];
}
