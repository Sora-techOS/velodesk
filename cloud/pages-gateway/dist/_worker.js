const FALLBACK_ORIGIN = 'https://velodesk-bot.velodesk-sora.workers.dev';

export default {
  async fetch(request, env) {
    if (env && env.VELODESK && typeof env.VELODESK.fetch === 'function') {
      return env.VELODESK.fetch(request);
    }
    const url = new URL(request.url);
    const target = new URL(url.pathname + url.search, FALLBACK_ORIGIN);
    const init = {
      method: request.method,
      headers: request.headers,
      redirect: 'manual',
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }
    return fetch(target.toString(), init);
  },
};
