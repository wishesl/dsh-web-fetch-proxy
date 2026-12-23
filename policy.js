/**
 * Pure URL, charset, and content-type policy for the web_fetch proxy provider.
 * Nothing here imports a transport or a Harness package: it is unit-testable with plain Node.
 */

export class ProxyFetchError extends Error {
  constructor(message, code, options) {
    super(message, options)
    this.name = 'ProxyFetchError'
    this.code = code
  }
}

/** Maximum accepted request URL length. */
export const MAX_URL_LENGTH = 2048

/**
 * Parse and validate one URL passed to web_fetch.
 * @param {string} input
 * @returns {URL}
 */
export function validateFetchUrl(input) {
  if (typeof input !== 'string') {
    throw new ProxyFetchError('invalid URL: expected a string', 'WEB_INVALID_URL')
  }
  if (input.length > MAX_URL_LENGTH) {
    throw new ProxyFetchError(`URL exceeds the maximum length of ${MAX_URL_LENGTH}`, 'WEB_INVALID_URL')
  }
  let url
  try {
    url = new URL(input)
  } catch (error) {
    throw new ProxyFetchError(`invalid URL: ${input}`, 'WEB_INVALID_URL', { cause: error })
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ProxyFetchError(`unsupported URL scheme "${url.protocol}" (only http and https are allowed)`, 'WEB_INVALID_URL')
  }
  if (url.username.length > 0 || url.password.length > 0) {
    throw new ProxyFetchError('credentials in URLs are not allowed', 'WEB_BLOCKED_URL')
  }
  return url
}

/**
 * Parse one HTTP(S) proxy URL from the plugin configuration. The caller must not echo the URL:
 * it may contain credentials.
 * @param {string} input
 * @returns {URL}
 */
export function validateProxyUrl(input) {
  const text = typeof input === 'string' ? input.trim() : ''
  if (text === '') {
    throw new ProxyFetchError('fixed proxy mode requires a proxy URL', 'WEB_FETCH_PROXY_CONFIG')
  }
  let url
  try {
    url = new URL(text)
  } catch (error) {
    throw new ProxyFetchError('the configured proxy URL is invalid', 'WEB_FETCH_PROXY_CONFIG', { cause: error })
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ProxyFetchError('the configured proxy URL must use http:// or https://', 'WEB_FETCH_PROXY_CONFIG')
  }
  if (url.hostname === '') {
    throw new ProxyFetchError('the configured proxy URL has no host', 'WEB_FETCH_PROXY_CONFIG')
  }
  return url
}

/**
 * Parse the PAC script URL from the plugin configuration.
 * @param {string} input
 * @returns {URL}
 */
export function validatePacUrl(input) {
  const text = typeof input === 'string' ? input.trim() : ''
  if (text === '') {
    throw new ProxyFetchError('PAC mode requires a PAC script URL', 'WEB_FETCH_PROXY_CONFIG')
  }
  let url
  try {
    url = new URL(text)
  } catch (error) {
    throw new ProxyFetchError('the configured PAC URL is invalid', 'WEB_FETCH_PROXY_CONFIG', { cause: error })
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ProxyFetchError('the configured PAC URL must use http:// or https://', 'WEB_FETCH_PROXY_CONFIG')
  }
  if (url.hostname === '') {
    throw new ProxyFetchError('the configured PAC URL has no host', 'WEB_FETCH_PROXY_CONFIG')
  }
  return url
}

/** Two URLs are same-origin when scheme, hostname, and port match. */
export function isSameOrigin(a, b) {
  return a.protocol === b.protocol && a.hostname === b.hostname && a.port === b.port
}

/** Whether a host names this machine; such requests never use a proxy. */
export function isLoopbackHost(hostname) {
  const host = String(hostname).replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::1' || host === '::' || host === '0.0.0.0') return true
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true
  const mappedHigh = /^::ffff:([0-9a-f]{1,4}):[0-9a-f]{1,4}$/.exec(host)?.[1]
  if (mappedHigh !== undefined) return Number.parseInt(mappedHigh, 16) >>> 8 === 127
  return false
}

/** Classify a response Content-Type into a decodable body kind, or undefined for unsupported types. */
export function classifyContentType(contentType) {
  const mime = String(contentType ?? '').replace(/;.*$/s, '').trim().toLowerCase()
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'html'
  if (mime.startsWith('text/')) return 'text'
  if (mime === 'application/json' || mime === 'application/xml' || mime.endsWith('+json') || mime.endsWith('+xml')) return 'text'
  return undefined
}

/** Extract the lower-cased charset parameter from a Content-Type header. */
export function parseCharset(contentType) {
  const match = /;\s*charset\s*=\s*"?([^";]+)"?/i.exec(String(contentType ?? ''))
  return match?.[1]?.trim().toLowerCase()
}

/** Build a TextDecoder for a declared charset, defaulting to UTF-8. */
export function decoderForCharset(charset) {
  const declared = charset ?? 'utf-8'
  try {
    return new TextDecoder(declared)
  } catch (error) {
    if (declared.split(/[\s,]+/).some((label) => {
      try {
        return new TextDecoder(label).encoding === 'utf-8'
      } catch {
        return false
      }
    })) {
      return new TextDecoder('utf-8', { fatal: true })
    }
    throw new ProxyFetchError(`unsupported charset "${declared}"`, 'WEB_UNSUPPORTED_CONTENT_TYPE', { cause: error })
  }
}
