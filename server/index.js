// Cloudflare から呼ばれる入口。画面のファイルは public から直接出るので、ここには来ない
import { backupRoutes } from './backup.js';
import { budgetRoutes } from './budgets.js';
import { choicesRoutes } from './choices.js';
import { commuteRoutes } from './commute.js';
import { csvRoutes } from './csv.js';
import { HttpError, notFound, unreadable } from './errors.js';
import { finishLogin, logout, startLogin } from './login.js';
import { runNightly } from './nightly.js';
import { recurringRoutes } from './recurring.js';
import { findRoute } from './router.js';
import { serviceRoutes } from './services.js';
import { summaryRoutes } from './summaries.js';
import { transactionRoutes } from './transactions.js';
import { adminRoutes, findCurrentUser } from './users.js';

/** ログインしていなくても使える。 */
const openRoutes = [
  ['GET', '/login/discord', startLogin],
  ['GET', '/login/discord/callback', finishLogin],
  ['POST', '/api/logout', logout],
];

/** 許可された人だけが使える。 */
const memberRoutes = [
  ...transactionRoutes, ...budgetRoutes, ...choicesRoutes, ...summaryRoutes, ...recurringRoutes,
  ...serviceRoutes, ...commuteRoutes, ...csvRoutes, ...backupRoutes,
];

export default {
  async fetch(request, env) {
    try {
      return toResponse(await answer(request, env));
    } catch (e) {
      if (e instanceof HttpError) return toResponse({ message: e.message, fields: e.fields }, e.status);
      console.error(e); // 金額や店名は、エラーの文には入らない
      return toResponse({ message: 'うまくいきませんでした。もう一度試してください', fields: {} }, 500);
    }
  },

  async scheduled(controller, env) {
    await runNightly(env.DB);
  },
};

async function answer(request, env) {
  const url = new URL(request.url);
  // ほかのサイトから、勝手に書き込ませない
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    throw new HttpError(403, 'この画面からは送れません');
  }
  const context = { request, env, url, query: url.searchParams, db: env.DB, body: () => request.json().catch(() => { throw unreadable(); }) };
  const run = (routes) => {
    const route = findRoute(routes, request.method, url.pathname);
    if (!route) throw notFound('見つかりません');
    return route.handler({ ...context, params: route.params });
  };
  if (findRoute(openRoutes, request.method, url.pathname)) return run(openRoutes);

  const user = await findCurrentUser(context);
  if (!user) throw new HttpError(401, 'ログインしてください');
  if (url.pathname === '/api/me') return { name: user.name, status: user.status, admin: user.admin };
  if (user.status !== 'ACTIVE') throw new HttpError(403, 'まだ使えません');
  // 誰のデータかは、必ずログインから決める。画面から送られた値は使わない
  context.userId = user.id;
  if (!url.pathname.startsWith('/api/admin/')) return run(memberRoutes);
  if (!user.admin) throw new HttpError(403, '管理者だけが使えます');
  return run(adminRoutes);
}

/** 返すものがなければ204。お金の記録なので、途中のどこにも残させない。 */
function toResponse(result, status = 200) {
  if (result instanceof Response) return result;
  const headers = { 'Cache-Control': 'no-store' };
  return result == null ? new Response(null, { status: 204, headers }) : Response.json(result, { status, headers });
}
