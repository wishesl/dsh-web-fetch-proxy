# 网页抓取代理（dsh-web-fetch-proxy）

为 DSH 的 `web_fetch` 单独配置出网方式，不改动模型调用、网页搜索等其他流量。

兼容性：需要 DSH `0.4.0-rc.1` 或更高的 `0.4.x` 版本。

## 功能

- 注册一个名为 `web-fetch-proxy` 的 `web_fetch` 抓取提供方，插件启用后可在网页设置的“网页搜索与获取”（Web search and fetch）里选择它。仅安装插件不会改变当前抓取提供方。
- 四种模式：
  - **跟随全局**：沿用 DSH 的全局代理策略（`HTTP_PROXY` / `HTTPS_PROXY` 环境变量或 TUN）。
  - **直连**：`web_fetch` 绕过全局代理直接连接。
  - **固定代理**：`web_fetch` 固定走一个 `http://` 或 `https://` 代理，地址可包含凭据。
  - **PAC 脚本**：填写 `http://` 或 `https://` 的 PAC 地址，按 `FindProxyForURL` 为每个 URL 选择代理，支持 `DIRECT`、`PROXY`、`HTTPS` 及其顺序回退。
- 配置页面：**设置 → 网页抓取代理**，或 **插件 → 网页抓取代理** 的详情页。保存即时生效，无需重启；保存本页会把 `web_fetch` 的提供方切换为本插件（页面顶部也会显示当前提供方并提供手动切换按钮）。

## 使用

1. 在 **插件 → 添加插件** 里从 npm 安装 `dsh-web-fetch-proxy`，或安装本地目录后启用。
2. 打开 **设置 → 网页抓取代理**。
3. 选择模式并填写地址，点击保存。
4. 保存本页即可；如果页面顶部显示 `web_fetch` 当前使用的不是本插件，也可以点击“设为 web_fetch 的提供方”（或在“网页搜索与获取”设置里选择 `Web fetch proxy`）。

示例 PAC 地址：`http://192.168.102.7:51081/myss.pac`。

## 限制

- 只影响 `web_fetch`，不改变其他使用代理的流量。
- 本机地址（`localhost`、`127.0.0.1` 等）始终直连。
- PAC 脚本在 Node `vm` 沙箱里执行；依赖同步 DNS 的 PAC 函数（`myIpAddress`、域名形式的 `isInNet`、非 IP 字面量的 `dnsResolve` / `isResolvable`）暂不支持；PAC 结果里的 `SOCKS*` 暂不支持。
- PAC 脚本缓存默认 300 秒，可在配置中修改；刷新失败时沿用上一次成功获取的脚本。
- 做 TLS 拦截的企业代理仍需在启动 DSH 前设置 `NODE_EXTRA_CA_CERTS`。
- 代理 URL 中的凭据会被写入 profile 配置；请注意本机配置文件的可见范围。
- 在“网页搜索与获取”中选定 `Web fetch proxy` 后再禁用或卸载本插件，`web` 的设置仍指向已移除的提供方；请把抓取提供方改回“本机直接获取”或其它可用项。
- 抓取提供方返回的仍是普通 HTTP 抓取结果，不执行 JavaScript，不跟随跨域重定向，大小与超时限制与内置抓取一致。

## English

Gives `web_fetch` its own outbound routing without changing model calls, web search, or other traffic.

Install `dsh-web-fetch-proxy` from npm on the Plugins page, or add a local copy of this package there, then enable it.

- Registers the `web-fetch-proxy` fetch provider for the DSH web seam. Installing the plugin does not change the current fetch provider by itself.
- Modes: follow the process proxy policy, connect directly, use one fixed `http://` or `https://` proxy (credentials may be in the URL), or evaluate a PAC script per URL and fall back through its `DIRECT` / `PROXY` / `HTTPS` entries.
- Configure in **Settings → Web fetch proxy** or on the bundle page under **Plugins**. Saving the page applies live and selects this provider for `web_fetch`; the page also shows the current provider and offers a manual switch.
- Loopback addresses always stay direct. PAC scripts run in a Node `vm` sandbox; PAC helpers that need synchronous DNS (`myIpAddress`, hostname forms of `isInNet`, non-IP-literal `dnsResolve` / `isResolvable`) and `SOCKS*` results are unsupported. PAC scripts are cached for 300 seconds by default and the last good copy is kept if a refresh fails.
- A TLS-intercepting proxy still needs `NODE_EXTRA_CA_CERTS` before DSH starts. Proxy credentials are stored in the profile configuration. After disabling or removing the plugin, switch the web fetch provider back if the setting still names `Web fetch proxy`.
