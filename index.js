/**
 * Host half of the web_fetch proxy plugin: registers one WebFetchProvider. Selection is owned by
 * the web settings ("Web search and fetch" provider menu) or this plugin's own page, which switches
 * the web fetch provider to this one when its settings are saved. Routing is configured by this
 * plugin's live (volatile) Config fields; the browser half edits them through the settings forms.
 */

import z from '@deepseek-ai/schemastery'
import { ProxyFetchProvider } from './provider.js'

export const name = 'web-fetch-proxy'

export const inject = ['web']

/** Live fields: the settings form reads and writes them, and the provider reads `.get()` per request. */
export const Config = z.object({
  mode: z.union([z.const('off'), z.const('direct'), z.const('fixed'), z.const('pac')]).default('off').volatile(),
  proxyUrl: z.string().default('').volatile(),
  pacUrl: z.string().default('').volatile(),
  pacCacheSeconds: z.number().min(0).step(1).default(300).volatile(),
})

export function apply(ctx, config) {
  const provider = new ProxyFetchProvider(ctx, config)
  // The registry registration lives with this plugin's effect so unloading removes the provider.
  ctx.effect(() => ctx.web.registerFetchProvider(provider), 'web-fetch-proxy: register fetch provider')
  ctx.effect(() => async () => {
    await provider.dispose()
  }, 'web-fetch-proxy: close proxy transports')
}
