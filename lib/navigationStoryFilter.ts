// Compatibility between existing navigation URLs and editorial classifications.
// Keep these aliases here, rather than creating additional navigation links.
const aliases: Record<string, string[]> = {
  'la-porte-city': ['lpc', 'lpc-government'],
  dysart: ['dysart-government'],
  sports: ['school-sports', 'sports-leagues'],
  ucsd: ['union-community-school-district'],
  'lpc-elementary': ['la-porte-city-elementary'],
  'dg-elementary': ['dysart-geneseo-elementary'],
  ums: ['union-middle-school'],
  uhs: ['union-high-school'],
  vscsd: ['vinton-shellsburg-community-school-district'],
  bcsd: ['benton-community-school-district'],
};

// PostgREST quoted filter values must escape quotes and backslashes. In
// particular JSON objects contain commas that must not split the OR expression.
function quoted(value: string) {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

export function navigationStoryFilter(slugs: string[]) {
  const legacy = [...new Set(slugs.flatMap(slug => [slug, ...(aliases[slug] || [])]))];
  const filters = [
    `tags.ov.{${legacy.map(quoted).join(',')}}`,
    `nrcs_category->>slug.in.(${legacy.map(quoted).join(',')})`,
  ];
  for (const slug of slugs) {
    const terms = [slug, ...(aliases[slug] || [])];
    const dimensions = slug === 'sports' ? ['news_category']
      : ['ucsd', 'vscsd', 'bcsd'].includes(slug) ? ['geography', 'school']
      : /elementary|^ums$|^uhs$|middle-school|high-school/.test(slug) ? ['school', 'building']
      : ['geography'];
    for (const dimension of dimensions) {
      for (const term of terms) {
        const value = { dimensions: { [dimension]: { state: 'known', terms: [{ slug: term }] } } };
        filters.push(`content_taxonomy.cs.${quoted(JSON.stringify(value))}`);
      }
    }
  }
  return filters.join(',');
}
