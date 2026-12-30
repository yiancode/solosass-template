type Destination = { label: string; href: string };

function normalize(value: string) {
  return value.toLowerCase().replace(/[\s/_-]+/g, "");
}

export function matchDestinations<T extends Destination>(items: T[], query: string) {
  const term = normalize(query);
  if (!term) return items;
  const exact: T[] = [];
  const partial: T[] = [];
  for (const item of items) {
    const label = normalize(item.label);
    const path = normalize(item.href);
    const page = normalize(item.href.split("/").at(-1) ?? "");
    if (term === label || term === path || term === page) exact.push(item);
    else if (label.includes(term) || path.includes(term)) partial.push(item);
  }
  return [...exact, ...partial];
}
