/**
 * A WebFetchProvider for web_fetch whose transport is configured by the plugin's own settings:
 * follow the process proxy policy, connect directly, use one fixed HTTP(S) proxy, or resolve a
 * proxy per URL through a PAC script.
 */

import { Agent, ProxyAgent, fetch } from 'undici'
import { WebError } from '@deepseek-ai/dsh-web'
import {
  ProxyFetchError,
  classifyContentType,
  decoderForCharset,
  isLoopbackHost,
  isSameOrigin,
  parseCharset,
  validateFetchUrl,
  validatePacUrl,
  validateProxyUrl,
} from './policy.js'
import { PacResolver } from './pac.js'

/** The registry id this provider registers and web forwarding selects. */
export const PROVIDER_ID = 'web-fetch-proxy'

const LIMITS = {
  maxResponseBytes: 5_000_000,
  maxBodyChars: 100_000,
  timeoutMs: 30_000,
  maxRedirects: 5,
  userAgent: 'deepseek-harness/0.0.1 (+https://github.com/deepseek-ai)',
}

const PAC_TIMEOUT_MS = 10_000
const PAC_MAX_BYTES = 1024 * 1024

const FAILURE_CLASSES = [
  {
    code: 'WEB_FETCH_DNS_FAILED',
    summary: 'could not resolve the host name',
    systemCodes: ['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL', 'EAI_NONAME', 'EAI_NODATA'],
  },
  { code: 'WEB_FETCH_CONNECTION_REFUSED', summary: 'the server refused the connection', systemCodes: ['ECONNREFUSED'] },
  { code: 'WEB_FETCH_CONNECTION_TIMEOUT', summary: 'the connection timed out', systemCodes: ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'] },
  {
    code: 'WEB_FETCH_CERTIFICATE_INVALID',
    summary: 'the server certificate could not be verified',
    systemCodes: [
      'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'CERT_REVOKED', 'CERT_UNTRUSTED', 'CERT_REJECTED',
      'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT',
      'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID',
    ],
  },
  {
    code: 'WEB_FETCH_CONNECTION_INTERRUPTED',
    summary: 'the connection was interrupted',
    systemCodes: ['ECONNRESET', 'ECONNABORTED', 'EPIPE', 'UND_ERR_SOCKET'],
  },
  {
    code: 'WEB_FETCH_NETWORK_UNREACHABLE',
    summary: 'the network or host is unreachable',
    systemCodes: ['ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'EHOSTDOWN'],
  },
]

/** Collect system codes from a rejection cause chain and one aggregate layer. */
function systemCodesOf(error) {
  const codes = []
  const visit = (value, depth) => {
    if (value === null || value === undefined || depth > 4) return
    if (value instanceof AggregateError) {
      for (const member of value.errors.slice(0, 4)) visit(member, depth + 1)
    }
    if (value instanceof Error && typeof value.code === 'string') codes.push(value.code)
    if (value instanceof Error && value.cause !== undefined) visit(value.cause, depth + 1)
  }
  visit(error, 0)
  return codes
}

/** Classify a transport rejection into a WebError code and model-visible message. */
function classifyTransportFailure(error) {
  const codes = systemCodesOf(error)
  const match = FAILURE_CLASSES.find((entry) => codes.some((code) => entry.systemCodes.includes(code)))
  const failure = match ?? { code: 'WEB_FETCH_NETWORK_ERROR', summary: 'the network request failed' }
  const code = match === undefined ? undefined : codes.find((value) => match.systemCodes.includes(value))
  const raw = error instanceof Error && error.message !== '' ? error.message : String(error)
  const detail = raw.length > 500 ? `${raw.slice(0, 500)}…` : raw
  return {
    code: failure.code,
    message: `${failure.summary}${code === undefined ? '' : ` (${code})`}: ${detail}`,
  }
}

function isRedirectStatus(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

/** Read a response body up to a byte cap, reporting whether bytes were dropped. */
async function readCappedBytes(response, maxBytes) {
  const declared = response.headers.get('content-length')
  if (declared !== null) {
    const length = Number(declared)
    if (Number.isFinite(length) && length > maxBytes) {
      await response.body?.cancel()
      return undefined
    }
  }
  if (response.body === null) return { bytes: new Uint8Array(0), truncated: false }
  const chunks = []
  let total = 0
  let truncated = false
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const remaining = maxBytes - total
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining))
        total += remaining
        truncated = true
        break
      }
      chunks.push(value)
      total += value.byteLength
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { bytes, truncated }
}

/** The web_fetch provider whose route is owned by this plugin. */
export class ProxyFetchProvider {
  constructor(ctx, config) {
    this.ctx = ctx
    this.config = config
    this.id = PROVIDER_ID
    this.title = 'Web fetch proxy'
    this.description = {
      en: 'Routes web_fetch through the fixed proxy or PAC script configured in this plugin. Loopback stays direct.',
      zh: '按本插件配置的固定代理或 PAC 脚本抓取网页；本机地址保持直连。',
    }
    this.proxyAgents = new Map()
    this.directAgent = undefined
    this.pac = new PacResolver({
      fetchScript: (pacUrl, signal) => this.fetchPacScript(pacUrl, signal),
      ttlSeconds: () => {
        const value = Number(this.config.pacCacheSeconds.get())
        return Number.isFinite(value) && value >= 0 ? value : 300
      },
      logger: ctx.logger,
    })
  }

  /**
   * Always usable. The base bundle already pins the web fetch provider ("http"), so a second
   * usable provider never creates the ambiguous-selection error; selecting another provider simply
   * leaves this one unused.
   */
  available() {
    return true
  }

  mode() {
    const value = this.config.mode.get()
    return value === 'direct' || value === 'fixed' || value === 'pac' ? value : 'off'
  }

  direct() {
    if (this.directAgent === undefined) this.directAgent = new Agent()
    return this.directAgent
  }

  proxyAgent(proxyUrl) {
    let agent = this.proxyAgents.get(proxyUrl)
    if (agent === undefined) {
      agent = new ProxyAgent(proxyUrl)
      this.proxyAgents.set(proxyUrl, agent)
    }
    return agent
  }

  /** Close every transport this provider created. */
  async dispose() {
    const agents = [...this.proxyAgents.values()]
    this.proxyAgents.clear()
    if (this.directAgent !== undefined) {
      agents.push(this.directAgent)
      this.directAgent = undefined
    }
    this.pac.invalidate()
    await Promise.allSettled(agents.map((agent) => agent.close()))
  }

  /**
   * Retrieve one URL. The outer timeout covers all routing candidates and redirect hops.
   * @param {{ url: string }} request
   * @param {AbortSignal} [signal]
   */
  async fetch(request, signal) {
    if (signal?.aborted) throw new WebError('web fetch aborted', 'WEB_ABORTED')
    const timeoutSignal = AbortSignal.timeout(LIMITS.timeoutMs)
    const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal])
    try {
      return await this.followAndRead(request.url, combined)
    } catch (error) {
      if (error instanceof WebError) throw error
      if (timeoutSignal.aborted) throw new WebError('web fetch timed out', 'WEB_FETCH_TIMEOUT', { cause: error })
      if (signal?.aborted) throw new WebError('web fetch aborted', 'WEB_ABORTED', { cause: error })
      if (error instanceof ProxyFetchError) throw new WebError(error.message, error.code, { cause: error })
      const failure = classifyTransportFailure(error)
      throw new WebError(`web fetch failed: ${failure.message}`, failure.code, { cause: error })
    }
  }

  async followAndRead(initialUrl, signal) {
    let currentUrl = validateFetchUrl(initialUrl)
    let redirectsFollowed = 0
    for (;;) {
      const plan = await this.planFor(currentUrl, signal)
      const response = await this.requestOnce(currentUrl, plan, signal)
      if (!isRedirectStatus(response.status)) return await this.readBody(response, currentUrl, signal)
      if (redirectsFollowed >= LIMITS.maxRedirects) {
        await response.body?.cancel()
        throw new WebError(`exceeded the maximum of ${LIMITS.maxRedirects} redirects`, 'WEB_REDIRECT_BLOCKED')
      }
      const location = response.headers.get('location')
      if (location === null) {
        await response.body?.cancel()
        throw new WebError(`redirect response (HTTP ${response.status}) without a Location header`, 'WEB_PROVIDER_ERROR')
      }
      let target
      try {
        target = new URL(location, currentUrl)
      } catch (error) {
        await response.body?.cancel()
        throw new WebError(`invalid redirect Location "${location}"`, 'WEB_PROVIDER_ERROR', { cause: error })
      }
      await response.body?.cancel()
      const validated = validateFetchUrl(target.toString())
      if (!isSameOrigin(validated, currentUrl)) {
        throw new WebError(
          `cross-origin redirect to ${validated.origin} is not followed automatically; retry against that URL directly`,
          'WEB_REDIRECT_BLOCKED',
        )
      }
      currentUrl = validated
      redirectsFollowed += 1
    }
  }

  /** Resolve the ordered transport candidates for one URL under the current settings. */
  async planFor(url, signal) {
    const mode = this.mode()
    if (mode === 'off') return [{}]
    if (mode === 'direct') return [{ dispatcher: this.direct() }]
    if (isLoopbackHost(url.hostname)) return [{ dispatcher: this.direct() }]
    if (mode === 'fixed') {
      const proxyUrl = validateProxyUrl(this.config.proxyUrl.get()).toString()
      return [{ dispatcher: this.proxyAgent(proxyUrl) }]
    }
    const pacUrl = validatePacUrl(this.config.pacUrl.get()).toString()
    const candidates = await this.pac.resolve(pacUrl, url, signal)
    return candidates.map((candidate) => candidate.kind === 'direct'
      ? { dispatcher: this.direct() }
      : { dispatcher: this.proxyAgent(candidate.proxyUrl) })
  }

  /** Try each PAC candidate in order, moving to the next only on a transport failure. */
  async requestOnce(url, plan, signal) {
    const headers = {
      'user-agent': LIMITS.userAgent,
      'accept': 'text/html,application/xhtml+xml,text/*;q=0.9,application/json;q=0.8',
    }
    let lastError
    for (const candidate of plan) {
      try {
        return await fetch(url, { method: 'GET', redirect: 'manual', headers, signal, ...candidate })
      } catch (error) {
        if (signal.aborted) throw error
        lastError = error
      }
    }
    throw lastError ?? new Error('no PAC routing candidate was available')
  }

  async readBody(response, finalUrl, signal) {
    const contentType = response.headers.get('content-type')
    const kind = classifyContentType(contentType)
    if (kind === undefined) {
      await response.body?.cancel()
      throw new WebError(`unsupported content type "${contentType ?? 'unknown'}"`, 'WEB_UNSUPPORTED_CONTENT_TYPE')
    }
    let decoder
    try {
      decoder = decoderForCharset(parseCharset(contentType))
    } catch (error) {
      await response.body?.cancel()
      throw error
    }
    const capped = await readCappedBytes(response, LIMITS.maxResponseBytes)
    if (capped === undefined) {
      throw new WebError(`response exceeds the maximum of ${LIMITS.maxResponseBytes} bytes`, 'WEB_FETCH_TOO_LARGE')
    }
    let decoded
    try {
      decoded = decoder.decode(capped.bytes, { stream: decoder.fatal && capped.truncated })
    } catch (error) {
      throw new WebError(
        'response body is not valid UTF-8 for the malformed charset declaration',
        'WEB_UNSUPPORTED_CONTENT_TYPE',
        { cause: error },
      )
    }
    const truncatedByChars = decoded.length > LIMITS.maxBodyChars
    const content = truncatedByChars ? decoded.slice(0, LIMITS.maxBodyChars) : decoded
    const body = kind === 'html' ? { kind: 'html', content } : { kind: 'text', content }
    return {
      url: finalUrl.toString(),
      statusCode: response.status,
      body,
      truncated: capped.truncated || truncatedByChars,
    }
  }

  /** Fetch the PAC script through DSH's normal network policy. */
  async fetchPacScript(pacUrl, signal) {
    const timeoutSignal = AbortSignal.timeout(PAC_TIMEOUT_MS)
    const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal])
    let response
    try {
      response = await fetch(pacUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'user-agent': LIMITS.userAgent,
          'accept': 'application/x-ns-proxy-autoconfig,application/x-javascript,text/plain,*/*',
        },
        signal: combined,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      if (timeoutSignal.aborted) {
        throw new ProxyFetchError('timed out while fetching the PAC script', 'WEB_FETCH_PROXY_PAC_FETCH_FAILED', { cause: error })
      }
      throw new ProxyFetchError(
        `could not fetch the PAC script: ${error instanceof Error ? error.message : String(error)}`,
        'WEB_FETCH_PROXY_PAC_FETCH_FAILED',
        { cause: error },
      )
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new ProxyFetchError(`PAC script request failed with HTTP ${response.status}`, 'WEB_FETCH_PROXY_PAC_FETCH_FAILED')
    }
    const capped = await readCappedBytes(response, PAC_MAX_BYTES)
    if (capped === undefined || capped.truncated) {
      throw new ProxyFetchError(`PAC script exceeds the maximum of ${PAC_MAX_BYTES} bytes`, 'WEB_FETCH_PROXY_PAC_FETCH_FAILED')
    }
    return new TextDecoder('utf-8').decode(capped.bytes)
  }
}
