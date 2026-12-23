/**
 * PAC script fetching, sandboxed evaluation, and proxy result parsing for the web_fetch proxy.
 * Only Node built-ins are used here, so the module is unit-testable outside a Harness profile.
 */

import vm from 'node:vm'
import { ProxyFetchError } from './policy.js'

/** Upper bound on the PAC script size we accept, in characters. */
export const PAC_SCRIPT_MAX_CHARS = 1024 * 1024

/** Upper bound on one PAC evaluation call. */
export const PAC_EVAL_TIMEOUT_MS = 1000

/** Default cache lifetime of a fetched PAC script. */
export const DEFAULT_PAC_CACHE_SECONDS = 300

/**
 * Convert a dotted IPv4 literal to an unsigned 32-bit integer.
 * @param {unknown} value
 * @returns {number | undefined}
 */
function ipv4ToInt(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  const parts = text.split('.')
  if (parts.length !== 4) return undefined
  let result = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return undefined
    const octet = Number(part)
    if (octet > 255) return undefined
    result = (result * 256) + octet
  }
  return result >>> 0
}

/**
 * PAC's `shExpMatch`: shell-style `*` and `?` matching over the whole string.
 * @param {string} str
 * @param {string} shexp
 * @returns {boolean}
 */
export function shExpMatch(str, shexp) {
  const pattern = String(shexp)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${pattern}$`).test(String(str))
}

/** A PAC helper this environment cannot serve synchronously. */
function unsupportedHelper(name) {
  return () => {
    throw new ProxyFetchError(
      `PAC helper ${name} needs synchronous DNS, which this plugin does not support`,
      'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
    )
  }
}

/** The non-standard helper functions a PAC script may call. */
function createPacSandbox() {
  return {
    isPlainHostName(host) {
      return String(host).indexOf('.') === -1
    },
    dnsDomainIs(host, domain) {
      const value = String(host)
      const suffix = String(domain)
      return value.length >= suffix.length && value.substring(value.length - suffix.length) === suffix
    },
    localHostOrDomainIs(host, hostdom) {
      const value = String(host)
      const full = String(hostdom)
      return value === full || full.startsWith(`${value}.`)
    },
    dnsDomainLevels(host) {
      return String(host).split('.').length - 1
    },
    shExpMatch,
    alert() {},
    dnsResolve(host) {
      const value = typeof host === 'string' ? host.trim() : ''
      if (ipv4ToInt(value) !== undefined) return value
      return unsupportedHelper('dnsResolve')()
    },
    isResolvable(host) {
      const value = typeof host === 'string' ? host.trim() : ''
      if (ipv4ToInt(value) !== undefined) return true
      return unsupportedHelper('isResolvable')()
    },
    isInNet(host, pattern, mask) {
      const hostInt = ipv4ToInt(host)
      if (hostInt === undefined) return unsupportedHelper('isInNet')()
      const patternInt = ipv4ToInt(pattern)
      const maskInt = ipv4ToInt(mask)
      if (patternInt === undefined || maskInt === undefined) {
        throw new ProxyFetchError('PAC isInNet received an invalid IPv4 pattern or mask', 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
      }
      return ((hostInt & maskInt) >>> 0) === ((patternInt & maskInt) >>> 0)
    },
    myIpAddress: unsupportedHelper('myIpAddress'),
    weekdayRange: unsupportedHelper('weekdayRange'),
    dateRange: unsupportedHelper('dateRange'),
    timeRange: unsupportedHelper('timeRange'),
  }
}

/**
 * Compile one PAC script into an evaluator bound to its sandbox.
 * @param {string} script
 * @param {string} [filename]
 * @returns {(url: string, host: string) => string}
 */
export function compilePacScript(script, filename = 'proxy.pac') {
  const source = String(script)
  if (source.length > PAC_SCRIPT_MAX_CHARS) {
    throw new ProxyFetchError(
      `PAC script exceeds the maximum of ${PAC_SCRIPT_MAX_CHARS} characters`,
      'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
    )
  }
  const context = vm.createContext(createPacSandbox(), { name: 'web-fetch-proxy PAC' })
  try {
    vm.runInContext(source, context, { filename, timeout: PAC_EVAL_TIMEOUT_MS })
  } catch (error) {
    throw new ProxyFetchError(
      `PAC script failed to load: ${error instanceof Error ? error.message : String(error)}`,
      'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
      { cause: error },
    )
  }
  let defined
  try {
    defined = vm.runInContext('typeof FindProxyForURL', context, { timeout: PAC_EVAL_TIMEOUT_MS }) === 'function'
  } catch (error) {
    throw new ProxyFetchError(
      `PAC script failed to load: ${error instanceof Error ? error.message : String(error)}`,
      'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
      { cause: error },
    )
  }
  if (!defined) {
    throw new ProxyFetchError('PAC script does not define FindProxyForURL', 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
  }
  return (url, host) => {
    context.__wfp_url = String(url)
    context.__wfp_host = String(host)
    try {
      return vm.runInContext('FindProxyForURL(__wfp_url, __wfp_host)', context, { timeout: PAC_EVAL_TIMEOUT_MS })
    } catch (error) {
      if (error instanceof ProxyFetchError) throw error
      throw new ProxyFetchError(
        `PAC evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
        'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
        { cause: error },
      )
    }
  }
}

/**
 * Parse the return value of FindProxyForURL into ordered routing candidates.
 * @param {unknown} value
 * @returns {Array<{ kind: 'direct' } | { kind: 'proxy', proxyUrl: string }>}
 */
export function parsePacResult(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ProxyFetchError('PAC script returned no routing result', 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
  }
  const candidates = []
  for (const raw of value.split(';')) {
    const entry = raw.trim()
    if (entry === '') continue
    const match = /^(DIRECT|PROXY|HTTPS|SOCKS|SOCKS4|SOCKS5)\b(?:\s+(\S+))?$/i.exec(entry)
    if (match === null) {
      throw new ProxyFetchError(
        `PAC script returned an unrecognized entry "${entry.slice(0, 80)}"`,
        'WEB_FETCH_PROXY_PAC_EVAL_FAILED',
      )
    }
    const kind = match[1].toUpperCase()
    if (kind === 'DIRECT') {
      candidates.push({ kind: 'direct' })
      continue
    }
    if (kind !== 'PROXY' && kind !== 'HTTPS') {
      throw new ProxyFetchError(
        `PAC script requested an unsupported ${kind} proxy; only DIRECT, PROXY, and HTTPS are supported`,
        'WEB_FETCH_PROXY_UNSUPPORTED',
      )
    }
    const address = match[2]
    if (address === undefined) {
      throw new ProxyFetchError(`PAC entry "${entry.slice(0, 80)}" names no proxy address`, 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
    }
    let url
    try {
      url = new URL(`${kind === 'HTTPS' ? 'https' : 'http'}://${address}`)
    } catch (error) {
      throw new ProxyFetchError(`PAC entry "${entry.slice(0, 80)}" has an invalid proxy address`, 'WEB_FETCH_PROXY_PAC_EVAL_FAILED', { cause: error })
    }
    candidates.push({ kind: 'proxy', proxyUrl: url.toString() })
  }
  if (candidates.length === 0) {
    throw new ProxyFetchError('PAC script returned no routing result', 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
  }
  return candidates
}

/**
 * Caches one PAC script per URL, refreshes it after its TTL, and keeps the last good copy when a
 * refresh fails. A changed PAC URL or a changed TTL is picked up on the next resolution.
 */
export class PacResolver {
  /**
   * @param {{ fetchScript: (pacUrl: string, signal?: AbortSignal) => Promise<string>, ttlSeconds: () => number, logger?: { warn: (...args: unknown[]) => void } }} options
   */
  constructor(options) {
    this.fetchScript = options.fetchScript
    this.ttlSeconds = options.ttlSeconds
    this.logger = options.logger
    this.cache = undefined
  }

  /** Forget the cached script. */
  invalidate() {
    this.cache = undefined
  }

  /**
   * Resolve one target URL through the PAC script at `pacUrl`.
   * @param {string} pacUrl
   * @param {URL} url
   * @param {AbortSignal} [signal]
   * @returns {Promise<Array<{ kind: 'direct' } | { kind: 'proxy', proxyUrl: string }>>}
   */
  async resolve(pacUrl, url, signal) {
    const compiled = await this.compiled(pacUrl, signal)
    const raw = compiled.evaluate(url.toString(), url.hostname)
    return parsePacResult(raw)
  }

  /** @param {string} pacUrl @param {AbortSignal | undefined} signal */
  async compiled(pacUrl, signal) {
    const ttl = Number(this.ttlSeconds())
    const now = Date.now()
    const cached = this.cache
    const fresh = cached !== undefined
      && cached.pacUrl === pacUrl
      && ttl > 0
      && (now - cached.fetchedAt) < ttl * 1000
    if (fresh) return cached
    let script
    try {
      script = await this.fetchScript(pacUrl, signal)
    } catch (error) {
      if (cached !== undefined && cached.pacUrl === pacUrl) {
        this.logger?.warn('web-fetch-proxy: PAC refresh failed; using the last fetched PAC script')
        return cached
      }
      throw error
    }
    const evaluate = compilePacScript(script, pacUrl)
    this.cache = { pacUrl, evaluate, fetchedAt: Date.now() }
    return this.cache
  }
}
