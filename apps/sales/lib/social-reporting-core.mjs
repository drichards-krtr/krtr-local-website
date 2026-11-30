export const metricNames = Object.freeze(['video_views','reach','engagement','likes','comments','shares','saves','link_clicks','post_clicks']);

// Preserve provider identifiers larger than JavaScript's exact integer range.
// Scan tokens so digits inside captions and escaped strings remain untouched.
export function parseProviderJson(text) {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new Error('Invalid reporting response');
  let output = '', index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '"') {
      const start = index++;
      while (index < text.length) {
        if (text[index] === '\\') { index += 2; continue; }
        if (text[index++] === '"') break;
      }
      output += text.slice(start, index);
    } else if (char === '-' || /[0-9]/.test(char)) {
      const token = text.slice(index).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (!token) throw new Error('Invalid reporting response');
      const value = token[0];
      output += /^-?\d+$/.test(value) && !Number.isSafeInteger(Number(value)) ? JSON.stringify(value) : value;
      index += value.length;
    } else { output += char; index++; }
  }
  return JSON.parse(output);
}

export function verifiedWorkspace(workspaces, settings) {
  if (!Array.isArray(workspaces)) throw new Error('Invalid workspace response');
  const matches = workspaces.filter(w => settings.workspace_id ? w.id === settings.workspace_id : w.name === settings.workspace_name);
  if (matches.length !== 1 || !/^[a-f0-9]{24}$/.test(matches[0].id)) throw new Error('Reporting workspace must match one configured workspace');
  return matches[0].id;
}

export function reportingAccounts(accounts) {
  if (!Array.isArray(accounts) || accounts.length > 100) throw new Error('Invalid accounts response');
  const relevant = accounts.filter(a => ['facebook','instagram','tiktok'].includes(a.provider));
  if (!relevant.length || relevant.some(a => !/^[a-f0-9]{24}$/.test(a.id) || typeof a.name !== 'string' || !a.name.trim() || a.name.length > 300) || new Set(relevant.map(a => a.id)).size !== relevant.length) throw new Error('Invalid reporting accounts');
  return relevant.map(({id,provider,name}) => ({id,provider,name}));
}

export function normalizeInsights(response, accountId) {
  if (!response || !Array.isArray(response.posts) || response.posts.length > 100 || !Number.isSafeInteger(response.total) || response.total < 0) throw new Error('Invalid insights response');
  const posts = response.posts.map(post => {
    if (post.account_id !== accountId || !['string','number'].includes(typeof post.id) || (typeof post.id === 'number' && !Number.isSafeInteger(post.id)) || !/^[a-zA-Z0-9_-]{1,100}$/.test(String(post.id))) throw new Error('Invalid post identity');
    const published = new Date(post.scheduled_at);
    if (!post.scheduled_at || !Number.isFinite(published.valueOf())) throw new Error('Invalid publication date');
    const caption = post.text ?? post.title ?? '';
    if (typeof caption !== 'string' || caption.length > 10000) throw new Error('Invalid post caption');
    const metrics = Object.fromEntries(metricNames.map(metric => {
      const entry = post.analytics?.[metric];
      let value = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry.value : entry;
      // The live API wraps counts in {name,value,tooltip}; the documented
      // numeric form remains supported. Never turn rounded "1.2K" into an
      // exact count, and never interpret an unavailable marker as zero.
      if (entry && typeof entry === 'object' && typeof value === 'string' && /^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(value.trim())) value=Number(value.replaceAll(',',''));
      // Missing, unsupported and imprecise counts stay unavailable, never zero.
      return [metric, Number.isSafeInteger(value) && value >= 0 ? value : null];
    }));
    let publishedUrl=null;
    if(typeof post.post_link==='string')try{const url=new URL(post.post_link);if(url.protocol==='https:'&&!url.username&&!url.password&&['facebook.com','www.facebook.com','fb.watch','instagram.com','www.instagram.com','tiktok.com','www.tiktok.com'].includes(url.hostname))publishedUrl=url.href;}catch{/* A missing or invalid public link remains unavailable. */}
    const type=post.post_type??post.type;
    return {id:String(post.id),caption,published_at:published.toISOString(),published_url:publishedUrl,post_type:typeof type === 'string' ? type.slice(0,100) : '',metrics};
  });
  return {posts,total:response.total};
}
