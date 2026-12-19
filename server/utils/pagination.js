function pageOptions(query) {
  if (query.page === undefined) return null;
  const page = Math.max(1, Math.min(100000, Number.parseInt(query.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(query.limit, 10) || 24));
  return { page, limit, skip: (page - 1) * limit };
}

function pageResult(items, options) {
  if (!options) return items;
  return { items: items.slice(0, options.limit), page: options.page, hasMore: items.length > options.limit };
}

module.exports = { pageOptions, pageResult };
