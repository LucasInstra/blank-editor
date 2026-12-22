import worker from '../../worker/src/index.js'

/**
 * Cloudflare Pages Function catch-all for /api/*.
 * Routes are handled by the same fetch handler covered by the Worker tests.
 */
export const onRequest = (context) => worker.fetch(context.request, context.env, context)
