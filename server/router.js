// アドレスと処理を結びつける

/** routes は ['GET', '/api/budgets/:month', 処理] の並び。:month の部分は params.month に入る。 */
export function findRoute(routes, method, path) {
  const parts = path.split('/');
  for (const [routeMethod, pattern, handler] of routes) {
    const names = pattern.split('/');
    if (routeMethod !== method || names.length !== parts.length) continue;
    const params = {};
    const matches = names.every((name, i) => {
      if (!name.startsWith(':')) return name === parts[i];
      params[name.slice(1)] = decode(parts[i]);
      return params[name.slice(1)] !== null;
    });
    if (matches) return { handler, params };
  }
  return null;
}

function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
