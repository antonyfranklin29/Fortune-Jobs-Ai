// Analyze a bounded prefix but return only fixed categories/numbers. Never
// return raw provider text, arbitrary header values, URLs, keys or query data.
export async function providerDiagnostic(response) {
  let prefix = '';
  const reader = response.body?.getReader();
  try {
    if (reader) {
      const chunks = [], cap = 4096;
      let length = 0;
      while (length < cap) {
        const {done,value} = await reader.read();
        if (done) break;
        const part = value.subarray(0,cap-length);
        chunks.push(part); length += part.length;
      }
      const bytes = new Uint8Array(length);
      let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
      prefix = new TextDecoder().decode(bytes).toLowerCase();
    }
  } catch { /* keep the HTTP status even if its body cannot be read */ }
  finally { try { await reader?.cancel(); } catch {} }
  const numeric = (name,max) => {
    const value=response.headers.get(name)||'';
    return /^\d{1,8}$/.test(value)?Math.min(max,Number(value)):null;
  };
  const type=(response.headers.get('content-type')||'').toLowerCase();
  const server=(response.headers.get('server')||'').toLowerCase();
  const category = response.status===429 || /rate.?limit|usage.?limits?|quota|too.?many.?requests|limits?.{0,20}exceed|exceed.{0,20}limits?|throttl/.test(prefix) ? 'rate_limit'
    : /timed?\s*out|timeout|time.?out|deadline exceeded/.test(prefix) ? 'upstream_timeout'
    : /unauthori[sz]ed|invalid.{0,20}(?:key|app)|access denied|forbidden|not authorized/.test(prefix) ? 'access_restricted'
    : /(?:invalid|unknown|unrecogni[sz]ed).{0,30}location/.test(prefix) ? 'invalid_location'
    : /query.{0,30}(?:syntax|parse|invalid|complex)|(?:invalid|malformed).{0,20}query/.test(prefix) ? 'invalid_query'
    : /captcha|challenge|bot detection/.test(prefix) ? 'access_challenge'
    : /maintenance/.test(prefix) ? 'maintenance'
    : /service unavailable|temporarily unavailable/.test(prefix) ? 'service_unavailable' : 'unclassified';
  return {status:response.status,category,
    format:type.includes('json')?'json':type.includes('html')?'html':type.startsWith('text/')?'text':'other',
    server:server.includes('cloudflare')?'cloudflare':server.includes('varnish')?'varnish':server.includes('nginx')?'nginx':server.includes('apache')?'apache':'other',
    retry_after_seconds:numeric('retry-after',86400),cache_age_seconds:numeric('age',86400)};
}
