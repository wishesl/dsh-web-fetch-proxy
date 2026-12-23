window.__ModuleLoader__.load({
  id: '@local/dsh-web-fetch-proxy',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useId, useState, useSyncExternalStore } = React

    const PACKAGE_NAME = '@local/dsh-web-fetch-proxy'
    const ENTRY_ID = 'web-fetch-proxy'
    const PROVIDER_ID = 'web-fetch-proxy'
    const NS = 'webFetchProxy'

    const MODES = [
      { id: 'off', label: 'modeOff' },
      { id: 'direct', label: 'modeDirect' },
      { id: 'fixed', label: 'modeFixed' },
      { id: 'pac', label: 'modePac' },
    ]
    const MODE_HINTS = {
      off: 'modeHintOff',
      direct: 'modeHintDirect',
      fixed: 'modeHintFixed',
      pac: 'modeHintPac',
    }

    const zh = {
      pageTitle: '网页抓取代理',
      intro: '只作用于 web_fetch：选择下面的模式决定它如何访问网络；保存本页会把 web_fetch 的提供方切换为本插件，模型调用和其他功能不受影响。',
      modeLabel: '抓取网络模式',
      modeOff: '跟随全局',
      modeDirect: '直连',
      modeFixed: '固定代理',
      modePac: 'PAC 脚本',
      modeHintOff: '沿用 DSH 的全局代理设置（HTTP_PROXY / HTTPS_PROXY 等环境变量或代理策略）。',
      modeHintDirect: 'web_fetch 直接连接目标，绕过全局代理。',
      modeHintFixed: 'web_fetch 固定通过下面的代理访问。',
      modeHintPac: '根据 PAC 脚本为每个 URL 选择代理，脚本顺序回退。',
      proxyUrlLabel: '代理地址',
      proxyUrlPlaceholder: 'http://127.0.0.1:7890',
      proxyUrlHint: '支持 http:// 或 https:// 代理，可带凭据：http://user:pass@host:port（凭据会以明文保存到本机 profile 配置）。',
      pacUrlLabel: 'PAC 脚本地址',
      pacUrlPlaceholder: 'http://192.168.102.7:51081/myss.pac',
      pacUrlHint: '填写 http:// 或 https:// 的 PAC 地址，脚本中的 FindProxyForURL 会被调用。',
      pacCacheLabel: 'PAC 缓存时间（秒）',
      pacCacheHint: '再次拉取 PAC 脚本前等待的秒数；0 表示每次抓取都重新获取。',
      errorHttpUrl: '请填写以 http:// 或 https:// 开头的完整地址。',
      errorProxyUrlEmpty: '请填写代理地址。',
      errorPacUrlEmpty: '请填写 PAC 脚本地址。',
      errorCache: '请填写不小于 0 的整数。',
      currentProvider: 'web_fetch 当前使用：{provider}',
      providerSelf: 'Web fetch proxy（本插件）',
      providerHttp: '本机直接获取',
      providerAuto: '自动选择',
      providerOther: '{id}',
      useForFetch: '设为 web_fetch 的提供方',
      inUse: '已在使用',
      selecting: '切换中…',
      selectFailed: '切换失败，请重试。',
      savedSelectSkipped: '配置已保存，但未能自动切换 web_fetch 的提供方，请到“网页搜索与获取”中选择 Web fetch proxy。',
      webLoading: '正在读取 web_fetch 的提供方设置…',
      webUnavailable: '当前 profile 未提供 web 抓取设置；保存后请到“网页搜索与获取”中手动选择 Web fetch proxy。',
      save: '保存',
      saving: '保存中…',
      saveFailed: '保存未生效（可能是配置已被其它页面修改），请检查后重试。',
      readOnly: '当前配置为只读，无法保存修改。',
      unavailable: '当前 profile 未提供此插件的配置表单。',
      loading: '正在读取配置…',
      loopbackNote: '提示：localhost、127.0.0.1 等本机地址始终直连，不走代理。',
      pacHelperNote: 'PAC 中依赖同步 DNS 解析的函数（如 myIpAddress、域名形式的 isInNet、非 IP 字面量的 dnsResolve）暂不支持。',
    }

    const en = {
      pageTitle: 'Web fetch proxy',
      intro: 'Applies to web_fetch only: choose how it reaches the network below. Saving this page also selects this plugin as the web fetch provider; model calls and other features are unaffected.',
      modeLabel: 'Fetch network mode',
      modeOff: 'Follow process',
      modeDirect: 'Direct',
      modeFixed: 'Fixed proxy',
      modePac: 'PAC script',
      modeHintOff: 'Use the process-wide DSH proxy policy (HTTP_PROXY / HTTPS_PROXY and friends).',
      modeHintDirect: 'web_fetch connects directly, bypassing the process proxy.',
      modeHintFixed: 'web_fetch always connects through the proxy below.',
      modeHintPac: 'Choose a proxy per URL with a PAC script, falling back through its entries in order.',
      proxyUrlLabel: 'Proxy URL',
      proxyUrlPlaceholder: 'http://127.0.0.1:7890',
      proxyUrlHint: 'An http:// or https:// proxy; credentials may be included as http://user:pass@host:port (stored in plain text in the local profile configuration).',
      pacUrlLabel: 'PAC script URL',
      pacUrlPlaceholder: 'http://192.168.102.7:51081/myss.pac',
      pacUrlHint: 'An http:// or https:// PAC URL whose FindProxyForURL is evaluated for each fetch.',
      pacCacheLabel: 'PAC cache (seconds)',
      pacCacheHint: 'Seconds before fetching the PAC script again; 0 fetches it on every request.',
      errorHttpUrl: 'Enter a full URL that starts with http:// or https://.',
      errorProxyUrlEmpty: 'Enter a proxy URL.',
      errorPacUrlEmpty: 'Enter a PAC script URL.',
      errorCache: 'Enter an integer of 0 or greater.',
      currentProvider: 'web_fetch currently uses: {provider}',
      providerSelf: 'Web fetch proxy (this plugin)',
      providerHttp: 'Direct fetch',
      providerAuto: 'Automatic',
      providerOther: '{id}',
      useForFetch: 'Use for web_fetch',
      inUse: 'In use',
      selecting: 'Switching…',
      selectFailed: 'Could not switch the provider. Try again.',
      savedSelectSkipped: 'Settings saved, but the web fetch provider could not be switched automatically. Choose Web fetch proxy in the web search and fetch settings.',
      webLoading: 'Reading the web_fetch provider setting…',
      webUnavailable: 'This profile does not serve the web fetch settings; after saving, choose Web fetch proxy manually in the web search and fetch settings.',
      save: 'Save',
      saving: 'Saving…',
      saveFailed: 'The save did not take effect (the settings may have changed in another view). Check the values and try again.',
      readOnly: 'This configuration is read-only; changes cannot be saved.',
      unavailable: 'This profile does not serve a configuration form for this plugin.',
      loading: 'Loading configuration…',
      loopbackNote: 'Note: loopback addresses such as localhost and 127.0.0.1 always stay direct.',
      pacHelperNote: 'PAC helpers that need synchronous DNS (myIpAddress, hostname forms of isInNet, dnsResolve on non-IP-literal hosts) are not supported.',
    }

    const CSS = `
.wfp-page { display: flex; flex-direction: column; gap: 14px; max-width: 720px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5; }
.wfp-page * { box-sizing: border-box; }
.wfp-intro { margin: 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.wfp-status { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1)); }
.wfp-status-text { flex: 1; min-width: 180px; }
.wfp-field { display: flex; flex-direction: column; gap: 6px; }
.wfp-fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.wfp-label { padding: 0; font-weight: 500; }
.wfp-modes { display: flex; flex-wrap: wrap; gap: 8px; }
.wfp-mode { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; cursor: pointer; user-select: none; background: var(--dsw-alias-bg-base); }
.wfp-mode input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
.wfp-mode-active { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.wfp-mode:has(input:disabled) { opacity: 0.45; cursor: default; }
.wfp-mode:has(input:focus-visible) { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: 1px; }
.wfp-input { width: 100%; min-height: 34px; padding: 5px 10px; border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-md, 6px); background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); font: inherit; }
.wfp-input:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.wfp-input:disabled { opacity: 0.5; cursor: default; }
.wfp-input-invalid { border-color: var(--dsw-alias-state-error-primary); }
.wfp-hint { margin: 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; }
.wfp-note { margin: 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; }
.wfp-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; }
.wfp-readonly { margin: 0; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 6px); background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.wfp-footer { display: flex; align-items: center; gap: 10px; padding-top: 2px; }
.wfp-footer .wfp-error { flex: 1; min-width: 0; }
.wfp-btn { appearance: none; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 6px); padding: 5px 14px; font: inherit; font-size: 13px; line-height: 1.5; cursor: pointer; white-space: nowrap; }
.wfp-btn:disabled { opacity: 0.4; cursor: default; }
.wfp-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: 1px; }
.wfp-btn-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-1); }
.wfp-btn-primary:not(:disabled):hover { opacity: 0.88; }
.wfp-btn-outline { border-color: var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); }
.wfp-btn-outline:not(:disabled):hover { background: var(--dsw-alias-bg-layer-2); }
.wfp-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
`

    function normalize(value) {
      const source = value !== null && typeof value === 'object' ? value : {}
      const mode = MODES.some((entry) => entry.id === source.mode) ? source.mode : 'off'
      const proxyUrl = typeof source.proxyUrl === 'string' ? source.proxyUrl : ''
      const pacUrl = typeof source.pacUrl === 'string' ? source.pacUrl : ''
      const cache = typeof source.pacCacheSeconds === 'number' && Number.isFinite(source.pacCacheSeconds)
        ? String(source.pacCacheSeconds)
        : '300'
      return { mode, proxyUrl, pacUrl, pacCacheSeconds: cache }
    }

    function useFormSnapshot(form) {
      const subscribe = useCallback((listener) => form.subscribe(listener), [form])
      const getSnapshot = useCallback(() => form.getSnapshot(), [form])
      return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    }

    function checkHttpUrl(text, translate) {
      try {
        const url = new URL(text.trim())
        if (url.protocol === 'http:' || url.protocol === 'https:') return ''
      } catch {
        // fall through to the shared message
      }
      return translate('errorHttpUrl')
    }

    function createPage(ctx, t) {
      const form = ctx.configForms.get(ENTRY_ID)
      const webForm = ctx.configForms.get('web')

      function ProxyConfigPage(props = {}) {
        const translate = typeof props.t === 'function' ? props.t : t
        const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')
        const snap = useFormSnapshot(form)
        const webSnap = useFormSnapshot(webForm)
        const [draft, setDraft] = useState(null)
        const [saving, setSaving] = useState(false)
        const [failed, setFailed] = useState(false)
        const [selecting, setSelecting] = useState(false)
        const [selectNotice, setSelectNotice] = useState('')

        const saved = normalize(snap.value)
        // A draft belongs to one Host revision; a change from another editor rebases it to the
        // accepted snapshot instead of letting stale fields overwrite the newer state.
        const d = draft !== null && draft.revision === snap.revision ? draft.values : saved
        const proxyDraft = d.proxyUrl.trim()
        const pacDraft = d.pacUrl.trim()
        const cacheText = d.pacCacheSeconds.trim()
        const cacheCanonical = /^\d+$/.test(cacheText) ? String(Number(cacheText)) : cacheText
        const dirty = d.mode !== saved.mode
          || (d.mode === 'fixed' && proxyDraft !== saved.proxyUrl)
          || (d.mode === 'pac' && (pacDraft !== saved.pacUrl || cacheCanonical !== saved.pacCacheSeconds))
        const disabled = !snap.writable || saving

        const proxyError = d.mode !== 'fixed' ? ''
          : proxyDraft === '' ? translate('errorProxyUrlEmpty')
            : checkHttpUrl(proxyDraft, translate)
        const pacError = d.mode !== 'pac' ? ''
          : pacDraft === '' ? translate('errorPacUrlEmpty')
            : checkHttpUrl(pacDraft, translate)
        const cacheError = d.mode !== 'pac' ? ''
          : /^\d+$/.test(cacheText) ? '' : translate('errorCache')
        const invalid = proxyError !== '' || pacError !== '' || cacheError !== ''

        const editField = useCallback((field, value) => {
          setFailed(false)
          setSelectNotice('')
          setDraft((previous) => {
            const base = previous !== null && previous.revision === snap.revision ? previous.values : normalize(snap.value)
            return { values: { ...base, [field]: value }, revision: snap.revision }
          })
        }, [snap])

        const save = useCallback(async () => {
          if (saving || invalid || !dirty || !snap.writable) return
          setSaving(true)
          setFailed(false)
          setSelectNotice('')
          const submitted = { ...d, proxyUrl: proxyDraft, pacUrl: pacDraft, pacCacheSeconds: cacheCanonical }
          // Send the mode plus only the fields of the mode being saved, so a draft left in a
          // hidden field can neither leak a NaN into the request nor mask a future composed default.
          const ops = []
          if (submitted.mode !== saved.mode) ops.push({ op: 'set', path: ['mode'], value: submitted.mode })
          if (submitted.mode === 'fixed' && submitted.proxyUrl !== saved.proxyUrl) {
            ops.push({ op: 'set', path: ['proxyUrl'], value: submitted.proxyUrl })
          }
          if (submitted.mode === 'pac') {
            if (submitted.pacUrl !== saved.pacUrl) ops.push({ op: 'set', path: ['pacUrl'], value: submitted.pacUrl })
            if (submitted.pacCacheSeconds !== saved.pacCacheSeconds) {
              ops.push({ op: 'set', path: ['pacCacheSeconds'], value: Number(submitted.pacCacheSeconds) })
            }
          }
          if (ops.length === 0) {
            setSaving(false)
            return
          }
          try {
            const accepted = await form.mutate(ops, snap.revision)
            if (!accepted) {
              setFailed(true)
              return
            }
            setDraft(null)
            // Saving this page expresses the intent that web_fetch use this provider; make sure
            // the web seam points at it unless the page owner does not serve that setting form.
            if (webSnap.status === 'ready' && webSnap.writable) {
              const current = typeof webSnap.value?.fetchProvider === 'string' ? webSnap.value.fetchProvider : ''
              if (current !== PROVIDER_ID) {
                try {
                  const switched = await webForm.mutate([
                    { op: 'set', path: ['fetchProvider'], value: PROVIDER_ID },
                  ], webSnap.revision)
                  if (!switched) setSelectNotice(translate('selectFailed'))
                } catch {
                  setSelectNotice(translate('selectFailed'))
                }
              }
            } else if (webSnap.status !== 'loading') {
              setSelectNotice(translate('savedSelectSkipped'))
            }
          } catch {
            setFailed(true)
          } finally {
            setSaving(false)
          }
        }, [cacheCanonical, d, dirty, form, invalid, pacDraft, proxyDraft, saved, saving, snap, translate, webForm, webSnap])

        const selectSelf = useCallback(async () => {
          if (selecting || webSnap.status !== 'ready' || !webSnap.writable) return
          setSelecting(true)
          setSelectNotice('')
          try {
            const accepted = await webForm.mutate([
              { op: 'set', path: ['fetchProvider'], value: PROVIDER_ID },
            ], webSnap.revision)
            if (!accepted) setSelectNotice(translate('selectFailed'))
          } catch {
            setSelectNotice(translate('selectFailed'))
          } finally {
            setSelecting(false)
          }
        }, [selecting, translate, webForm, webSnap])

        if (snap.status === 'unavailable') {
          return h('div', { className: 'wfp-page' }, h('p', { className: 'wfp-note', role: 'status' }, translate('unavailable')))
        }
        if (snap.status === 'loading') {
          return h('div', { className: 'wfp-page' }, h('p', { className: 'wfp-note', role: 'status' }, translate('loading')))
        }

        let providerText = ''
        let selectedId = ''
        if (webSnap.status === 'ready') {
          selectedId = typeof webSnap.value?.fetchProvider === 'string' ? webSnap.value.fetchProvider : ''
          providerText = selectedId === '' ? translate('providerAuto')
            : selectedId === PROVIDER_ID ? translate('providerSelf')
              : selectedId === 'http' ? translate('providerHttp')
                : translate('providerOther', { id: selectedId })
        }

        const modeHintId = `${prefix}-mode-hint`
        const loopbackNoteId = `${prefix}-loopback-note`
        const proxyId = `${prefix}-proxy-url`
        const pacId = `${prefix}-pac-url`
        const cacheId = `${prefix}-pac-cache`
        const radioName = `${prefix}-mode`

        const modeSection = h('fieldset', {
          className: 'wfp-fieldset',
          'aria-describedby': `${modeHintId} ${loopbackNoteId}`,
        },
        h('legend', { className: 'wfp-label' }, translate('modeLabel')),
        h('div', { className: 'wfp-modes' },
          MODES.map((entry) => h('label', {
            key: entry.id,
            className: d.mode === entry.id ? 'wfp-mode wfp-mode-active' : 'wfp-mode',
          },
          h('input', {
            type: 'radio',
            name: radioName,
            value: entry.id,
            checked: d.mode === entry.id,
            disabled,
            onChange: () => editField('mode', entry.id),
          }),
          h('span', null, translate(entry.label))))),
        h('p', { id: modeHintId, className: 'wfp-hint' }, translate(MODE_HINTS[d.mode] ?? 'modeHintOff')),
        h('p', { id: loopbackNoteId, className: 'wfp-note' }, translate('loopbackNote')))

        const fixedSection = d.mode === 'fixed' ? h('div', { className: 'wfp-field' },
          h('label', { className: 'wfp-label', htmlFor: proxyId }, translate('proxyUrlLabel')),
          h('input', {
            id: proxyId,
            className: proxyError === '' ? 'wfp-input' : 'wfp-input wfp-input-invalid',
            type: 'text',
            inputMode: 'url',
            autoComplete: 'off',
            spellCheck: false,
            value: d.proxyUrl,
            placeholder: translate('proxyUrlPlaceholder'),
            disabled,
            'aria-invalid': proxyError === '' ? undefined : true,
            'aria-describedby': `${proxyId}-msg`,
            onChange: (event) => editField('proxyUrl', event.target.value),
          }),
          h('p', { id: `${proxyId}-msg`, className: proxyError === '' ? 'wfp-hint' : 'wfp-error' },
            proxyError === '' ? translate('proxyUrlHint') : proxyError)) : null

        const pacSection = d.mode === 'pac' ? h('div', { className: 'wfp-grid' },
          h('div', { className: 'wfp-field' },
            h('label', { className: 'wfp-label', htmlFor: pacId }, translate('pacUrlLabel')),
            h('input', {
              id: pacId,
              className: pacError === '' ? 'wfp-input' : 'wfp-input wfp-input-invalid',
              type: 'text',
              inputMode: 'url',
              autoComplete: 'off',
              spellCheck: false,
              value: d.pacUrl,
              placeholder: translate('pacUrlPlaceholder'),
              disabled,
              'aria-invalid': pacError === '' ? undefined : true,
              'aria-describedby': `${pacId}-msg`,
              onChange: (event) => editField('pacUrl', event.target.value),
            }),
            h('p', { id: `${pacId}-msg`, className: pacError === '' ? 'wfp-hint' : 'wfp-error' },
              pacError === '' ? translate('pacUrlHint') : pacError)),
          h('div', { className: 'wfp-field' },
            h('label', { className: 'wfp-label', htmlFor: cacheId }, translate('pacCacheLabel')),
            h('input', {
              id: cacheId,
              className: cacheError === '' ? 'wfp-input' : 'wfp-input wfp-input-invalid',
              type: 'text',
              inputMode: 'numeric',
              autoComplete: 'off',
              value: d.pacCacheSeconds,
              disabled,
              'aria-invalid': cacheError === '' ? undefined : true,
              'aria-describedby': `${cacheId}-msg`,
              onChange: (event) => editField('pacCacheSeconds', event.target.value),
            }),
            h('p', { id: `${cacheId}-msg`, className: cacheError === '' ? 'wfp-hint' : 'wfp-error' },
              cacheError === '' ? translate('pacCacheHint') : cacheError)),
          h('p', { className: 'wfp-note' }, translate('pacHelperNote'))) : null

        const inUse = selectedId === PROVIDER_ID
        return h(React.Fragment, null,
          h('style', null, CSS),
          h('div', { className: 'wfp-page' },
            h('p', { className: 'wfp-intro' }, translate('intro')),
            !snap.writable ? h('p', { className: 'wfp-readonly', role: 'status' }, translate('readOnly')) : null,
            webSnap.status === 'ready'
              ? h('div', { className: 'wfp-status' },
                h('span', { className: 'wfp-status-text', 'aria-live': 'polite' },
                  translate('currentProvider', { provider: providerText })),
                webSnap.writable ? h('button', {
                  type: 'button',
                  className: 'wfp-btn wfp-btn-outline',
                  disabled: selecting || inUse,
                  onClick: selectSelf,
                }, inUse ? translate('inUse') : selecting ? translate('selecting') : translate('useForFetch')) : null)
              : h('p', { className: 'wfp-note', role: 'status' },
                translate(webSnap.status === 'loading' ? 'webLoading' : 'webUnavailable')),
            selectNotice !== '' ? h('p', { className: 'wfp-error', role: 'status' }, selectNotice) : null,
            modeSection,
            fixedSection,
            pacSection,
            h('div', { className: 'wfp-footer' },
              failed ? h('p', { className: 'wfp-error', role: 'status' }, translate('saveFailed')) : null,
              h('button', {
                type: 'button',
                className: 'wfp-btn wfp-btn-primary',
                disabled: !dirty || invalid || saving || !snap.writable,
                onClick: save,
              }, saving ? translate('saving') : translate('save')))))
      }

      return ProxyConfigPage
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'web-fetch-proxy: dictionaries')
        const t = ctx.locale.bind(NS)
        const Page = createPage(ctx, t)

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: ENTRY_ID,
          order: 45,
          label: () => t('pageTitle'),
          locale: NS,
        }, Page))

        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: PACKAGE_NAME,
          locale: NS,
        }, (props) => (props && props.view === 'summary' ? null : h(Page, props))))
      },
    }
  },
})
