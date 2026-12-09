function normalizeLabel(label) {
  return label.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function discoveryKey({ company, role, sourceUrl }) {
  const url = URL.parse(sourceUrl);
  if (url) {
    url.hash = '';
    url.searchParams.sort();
  }
  return JSON.stringify([normalizeLabel(company), normalizeLabel(role), url?.href ?? sourceUrl]);
}
