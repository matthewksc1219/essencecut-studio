# 安全標頭與 CSP（v2.2.0）

## 現況
- GitHub Pages 唔可以自訂 HTTP 標頭，所以頁首加咗 **meta CSP** 做後備：
  `default-src 'self'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`、
  `worker-src 'self' blob:`、`manifest-src 'self'`。
- 誠實限制：程式係單檔 WebApp，內嵌 script/style 仍要 `'unsafe-inline'`，
  唔係嚴格 CSP；`connect-src` 要容許 `https:`（用戶自帶 AI／素材 Key 端點）
  同 `http://localhost:*`／`127.0.0.1`（Ollama／LM Studio 等本地 Agent）。
  貼唔信任嘅端點之前要諗清楚，Key 只會送去你設定嘅端點。
- `frame-ancestors` 只可以經 HTTP 標頭生效，寫入 meta 無效，所以冇扮有防嵌入保護。

## 自架標頭範例（Nginx / Caddy / Cloudflare 等）
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
```
麥克風只俾同源（語音輸入）；唔用語音可改 `microphone=()`。

## 其他
- Key 只存裝置、匯出剔除、診斷報告剔 Key／電郵／電話／路徑。
- 原片本機處理；雲端 AI 只送逐字稿並先預覽確認。
- 零第三方 JS 依賴、冇廣告、冇追蹤。程式內「安全自查」唔係正式安全審計或認證。
