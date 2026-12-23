import test from 'node:test'
import assert from 'node:assert/strict'
import { PacResolver, compilePacScript, parsePacResult, shExpMatch } from '../pac.js'
import {
  isLoopbackHost,
  validateFetchUrl,
  validatePacUrl,
  validateProxyUrl,
} from '../policy.js'

const SAMPLE = `
function FindProxyForURL(url, host) {
  if (host === 'direct.example') return 'DIRECT';
  if (shExpMatch(host, '*.internal')) return 'DIRECT';
  if (dnsDomainIs(host, '.corp.example')) return 'PROXY 10.0.0.1:3128; DIRECT';
  return 'PROXY 192.168.102.7:51081';
}
`

test('shExpMatch understands shell wildcards', () => {
  assert.equal(shExpMatch('www.example.com', '*.example.com'), true)
  assert.equal(shExpMatch('example.com', '*.example.com'), false)
  assert.equal(shExpMatch('a1.example.com', 'a?.example.com'), true)
  assert.equal(shExpMatch('a12.example.com', 'a?.example.com'), false)
})

test('parsePacResult returns ordered candidates and rejects SOCKS', () => {
  const result = parsePacResult('PROXY 127.0.0.1:8080; DIRECT')
  assert.deepEqual(result, [
    { kind: 'proxy', proxyUrl: 'http://127.0.0.1:8080/' },
    { kind: 'direct' },
  ])
  assert.throws(() => parsePacResult('SOCKS5 127.0.0.1:1080'), (error) => error.code === 'WEB_FETCH_PROXY_UNSUPPORTED')
  assert.throws(() => parsePacResult(''), (error) => error.code === 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
})

test('compilePacScript evaluates the sample script per URL', () => {
  const evaluate = compilePacScript(SAMPLE, 'sample.pac')
  assert.equal(evaluate('https://direct.example/', 'direct.example'), 'DIRECT')
  assert.equal(evaluate('https://a.internal/', 'a.internal'), 'DIRECT')
  assert.equal(evaluate('https://x.corp.example/', 'x.corp.example'), 'PROXY 10.0.0.1:3128; DIRECT')
  assert.equal(evaluate('https://www.example.com/', 'www.example.com'), 'PROXY 192.168.102.7:51081')
})

test('PAC isInNet works for IP literals and rejects hostname lookups', () => {
  const evaluate = compilePacScript(`
    function FindProxyForURL(url, host) {
      if (isInNet(host, '10.0.0.0', '255.0.0.0')) return 'DIRECT';
      return 'PROXY 127.0.0.1:8080';
    }
  `)
  assert.equal(evaluate('http://10.1.2.3/', '10.1.2.3'), 'DIRECT')
  assert.throws(() => evaluate('http://intranet.example/', 'intranet.example'), (error) => error.code === 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
})

test('a PAC script without FindProxyForURL is rejected', () => {
  assert.throws(() => compilePacScript('var x = 1'), (error) => error.code === 'WEB_FETCH_PROXY_PAC_EVAL_FAILED')
})

test('PacResolver caches a fresh script and keeps the last good copy on refresh failure', async () => {
  let calls = 0
  let fail = false
  const resolver = new PacResolver({
    fetchScript: async () => {
      calls += 1
      if (fail) throw new Error('PAC server offline')
      return SAMPLE
    },
    ttlSeconds: () => 0,
  })
  const url = new URL('https://www.example.com/')
  const first = await resolver.resolve('http://pac.local/proxy.pac', url)
  assert.deepEqual(first, [{ kind: 'proxy', proxyUrl: 'http://192.168.102.7:51081/' }])
  fail = true
  const cached = await resolver.resolve('http://pac.local/proxy.pac', url)
  assert.deepEqual(cached, first)
  assert.equal(calls, 2)
})

test('URL validation enforces http(s), credential, and length rules', () => {
  assert.equal(validateFetchUrl('https://example.com/a').hostname, 'example.com')
  assert.throws(() => validateFetchUrl('ftp://example.com/'), (error) => error.code === 'WEB_INVALID_URL')
  assert.throws(() => validateFetchUrl('https://user:pass@example.com/'), (error) => error.code === 'WEB_BLOCKED_URL')
  assert.throws(() => validateFetchUrl(`https://example.com/${'a'.repeat(2100)}`), (error) => error.code === 'WEB_INVALID_URL')
  assert.equal(validateProxyUrl('http://127.0.0.1:7890').port, '7890')
  assert.throws(() => validateProxyUrl('socks5://127.0.0.1:1080'), (error) => error.code === 'WEB_FETCH_PROXY_CONFIG')
  assert.equal(validatePacUrl('http://192.168.102.7:51081/myss.pac').pathname, '/myss.pac')
})

test('loopback host detection covers localhost and 127/8', () => {
  assert.equal(isLoopbackHost('localhost'), true)
  assert.equal(isLoopbackHost('api.localhost'), true)
  assert.equal(isLoopbackHost('127.0.0.1'), true)
  assert.equal(isLoopbackHost('127.8.9.10'), true)
  assert.equal(isLoopbackHost('::1'), true)
  assert.equal(isLoopbackHost('0.0.0.0'), true)
  assert.equal(isLoopbackHost('example.com'), false)
  assert.equal(isLoopbackHost('128.0.0.1'), false)
})
