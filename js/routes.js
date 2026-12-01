export const ROUTES = ['/', '/about/'];

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function suggestRoute(rawPathname, routes = ROUTES) {
  let clean = '/';
  try {
    clean = decodeURIComponent(rawPathname || '/').toLowerCase();
  } catch {
    return null;
  }
  clean = clean.replace(/\/+$/, '') || '/';
  if (routes.includes(clean) || routes.includes(clean + '/')) {
    return null;
  }

  const targetSlug = clean.replace(/^\/+/, '');
  if (!targetSlug || targetSlug.includes('/')) {
    // Only suggest top-level known pages when close
    const lastSeg = targetSlug.split('/').pop() || '';
    if (lastSeg.length < 3) return null;
    for (const route of routes) {
      if (route === '/') continue;
      const slug = route.replace(/^\/|\/$/g, '');
      if (slug.startsWith(lastSeg) || levenshtein(lastSeg, slug) <= 2) {
        return route;
      }
    }
    return null;
  }

  let bestRoute = null;
  let bestScore = Infinity;

  for (const route of routes) {
    if (route === '/') continue;
    const slug = route.replace(/^\/|\/$/g, '');
    if (slug.startsWith(targetSlug) || targetSlug.startsWith(slug)) {
      return route;
    }
    const dist = levenshtein(targetSlug, slug);
    if (dist <= 2 && dist < bestScore) {
      bestScore = dist;
      bestRoute = route;
    }
  }

  return bestRoute;
}
