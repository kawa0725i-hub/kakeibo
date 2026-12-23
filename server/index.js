// Cloudflare から呼ばれる入口。画面のファイルは public から直接出るので、ここには来ない
import { AppError, notFound, unreadable } from '../public/book/errors.js';
import { accountRoutes, joinRoutes } from './accounts.js';
import { bookRoutes } from './book.js';
import { login, logout } from './login.js';
import { runNightly } from './nightly.js';
import { pushRoutes } from './push.js';
import { findRoute } from './router.js';
import { findCurrentUser, renewSession } from './sessions.js';
import { suggestionAdminRoutes, suggestionRoutes } from './suggestions.js';
import { adminRoutes } from './users.js';

/** ログインしていなくても使える。 */
const openRoutes = [
  ['POST', '/api/login', login],
  ['POST', '/api/logout', logout],
  ...joinRoutes,
];

export default {
  async fetch(request, env, ctx) {
    try {
      return toResponse(await answer(request, env, ctx));
    } catch (e) {
      if (e instanceof AppError) return toResponse({ message: e.message, fields: e.fields }, e.status);
      console.error(e); // 記録は暗号のまま届くので、中身がここに出ることはない
      return toResponse({ message: 'うまくいきませんでした。もう一度試してください', fields: {} }, 500);
    }
  },

  async scheduled(controller, env) {
    await runNightly(env.DB);
  },
};

async function answer(request, env, ctx) {
  const url = new URL(request.url);
  // ほかのサイトから、勝手に書き込ませない
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    throw new AppError(403, 'この画面からは送れません');
  }
  const context = { request, env, url, query: url.searchParams, db: env.DB, body: () => request.json().catch(() => { throw unreadable(); }) };
  const run = (routes) => {
    const route = findRoute(routes, request.method, url.pathname);
    if (!route) throw notFound('見つかりません');
    return route.handler({ ...context, params: route.params });
  };
  if (findRoute(openRoutes, request.method, url.pathname)) return run(openRoutes);

  const user = await findCurrentUser(context);
  if (!user) throw new AppError(401, 'ログインしてください');
  if (url.pathname === '/api/me') return renewSession(context, user);
  // 誰のデータかは、必ずログインから決める。画面から送られた値は使わない
  Object.assign(context, { userId: user.id, tokenHash: user.tokenHash, later: (work) => ctx.waitUntil(work) });
  if (!url.pathname.startsWith('/api/admin/')) return run([...bookRoutes, ...accountRoutes, ...pushRoutes, ...suggestionRoutes]);
  if (!user.admin) throw new AppError(403, '管理者だけが使えます');
  return run([...adminRoutes, ...suggestionAdminRoutes]);
}

/** 返すものがなければ204。お金の記録なので、途中のどこにも残させない。 */
function toResponse(result, status = 200) {
  if (result instanceof Response) return result;
  const headers = { 'Cache-Control': 'no-store' };
  return result == null ? new Response(null, { status: 204, headers }) : Response.json(result, { status, headers });
}
