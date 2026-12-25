# 產品比較（2026-12-19 製作時核實；借鑑模式，唔抄程式碼/品牌/文案）

定位：唔聲稱全面比 Final Cut Pro/Premiere 更強。我哋強項係香港廣東話/三語、一般+進階雙模式、
AI 精華+多軌字幕+冇 Idea 救援+本機私隱一站式；專業調色/多機位/插件生態係缺口（見路線圖）。

| 產品 | 強項 | 缺口/取捨 | 我哋對照 |
|---|---|---|---|
| Opus Clip | 長片自動出 Shorts、自動重構圖、字幕 | 雲端上傳、訂閱、廣東話/教會場景弱 | 本機唔上傳、多軌字幕、救援站、教會無廣告 |
| Descript | 文字剪輯、轉錄、去填充詞 | 雲端、訂閱、英文中心 | 逐字稿評分+清理清單本機做，唔假裝 ASR |
| CapCut | 範本/特效豐富、手機易用 | 帳號/雲端、私隱條款、專業交接有限 | PWA 免安裝、本機私隱、EDL/CSV 交接 |
| VEED/Kapwing | 瀏覽器字幕/翻譯方便 | 雲端上傳、免費層限制 | 本機無分鐘上限（裝置效能如實）、BYOK |
| Concat 類拼接工具 | 簡單合併片段 | 精華挑選/多字幕/風格弱 | 精華+多軌+風格+AI 插入一站式 |
| Final Cut Pro/Premiere/DaVinci | 專業時間軸、調色、多機位、插件 | 學習曲線、價格、無廣東話精華救援 | 雙模式易用、救援站；專業深度係我哋缺口 |
| Shotcut/Kdenlive（開源） | 免費桌面專業剪輯 | AI 精華/字幕救援弱 | 桌面 CLI 補 MP4/批量；WebApp 補 AI |
| ffmpeg.wasm/Remotion/OpenCut | 技術路線參考 | 整合/效能/授權要逐個查 | v1 用 Canvas+MediaRecorder+系統 FFmpeg，唔綁重依賴 |
| SubEasy（subeasy.ai/zh-TW，Kenny 提供） | 第三方帖文提及轉錄匯出 SRT、免費層 30 分鐘限制（2026-12-19 主助手搜尋，來源為公開帖文）；官網製作時抓取失敗，雙語編輯/講者分離/AI 摘要/批量/AI 配音/Chrome 擴充/MCP 等**未核實**，唔寫成事實 | 雲端轉錄方便（若屬實）但要上傳 | 我哋：本機唔上傳、廣東話多軌並排、免費本地優先無分鐘上限、教會無廣告、精華+救援一站式；講者標籤手動/格式辨認，唔假裝 AI 分離 |

| Submagic/Captions | 自動縮放、B-roll、去壞鏡頭、提詞器、聊天式編輯（2026-12-19 主助手第三方比較核實） | 雲端訂閱 | 我哋 v1.2 本機做自動縮放/壞鏡頭清單/提詞器錄影；聊天式編輯未做 |
| OpusClip/Descript/CapCut/VEED（v1.2 更新） | Virality Score、講者追蹤、逐字稿剪輯、Studio Sound、Eye Contact、綠幕、範本、一鍵字幕、Magic Cut（同上核實；價格未逐項核實唔寫數字） | 雲端上傳/訂閱/英文中心 | v1.2 已做：逐字稿剪輯、吸引力分數拆解、配方、字幕動態模板、稿件參考剪輯+亂講救援；Eye Contact/綠幕/AI 分身/排程發布排路線圖 |

差異化：本機私隱唔上傳、廣東話口語↔書面稿對齊、冇 Idea 救援、冇廣告版免費任何人可用、免費本地無分鐘上限、稿件亂講救援。

## 平台建議
- 試點：GitHub 私人倉庫派發 zip/PWA，5–10 位熟人真片測試。
- 公開（需 Kenny 逐次批准）：GitHub Pages/itch.io 先；Microsoft Store/Mac App Store 後（審核/簽署成本）。
- 收款前（如有）：商業登記/稅務、商標查冊、FFmpeg 授權合規。冇廣告版唔賣廣告、冇付費牆（2026-12-19 定案）。
- 只上 GitHub，唔放 Cloudflare（Kenny 定案）。

## v1.3 更新（2026 對手；2026-12-19 主助手搜尋核實，價格未逐項核實唔寫數字）
| 產品 | 強項（2026 趨勢） | 缺口/取捨 | 我哋 v1.3 對照 |
|---|---|---|---|
| Reap | 長片自動精華、排程發布、AI 配音翻譯 | 雲端上傳、訂閱、英文中心 | 排程日曆草稿+ICS（唔自動發布）、配音翻譯引導（本地免費優先，唔假裝克隆） |
| Vizard | Prompt-first 一句要求剪輯、自動字幕、團隊工作區 | 雲端、訂閱 | Prompt-first 本機規則解析預覽（唔使 Key）；團隊用交接包 JSON（雲端工作區係缺口） |
| Klap | 一鍵 Shorts、API/MCP、autopilot 自動化 | 雲端 API、按量收費 | 桌面 --watch autopilot 草稿（本機，唔自動發布）；API/MCP 未做，排路線圖 |
| Opus Clip / Submagic / Captions（v1.3 再對照） | 排程直發、AI 配音克隆、表現分析儀表板 | 雲端上傳、訂閱、廣東話弱 | 表現分析本機 CSV（唔上傳）；真排程直發/真配音克隆係缺口，誠實排路線圖 |
| 通用趨勢 | 粵語/小語種字幕仍弱、多數工具冇拼音學習軌 | — | **差異化：粵語拼音 Jyutping 字幕學習軌**（958 字本機字典、未識字標 ?、原文+拼音），教會/教學/語言學習場景 |

誠實缺口（v1.3 後）：真排程直發（要平台授權+逐次批准界線設計）、真 AI 配音克隆（要授權同意流程+供應商）、雲端團隊工作區（私隱評估先）、API/MCP（權限審計設計先）。全部排入 ROADMAP，唔假裝已做。

## v1.4 更新（MoneyPrinterTurbo 參考；2026-12-19 主助手核實）
| 產品 | 強項 | 缺口/取捨 | 我哋 v1.4 對照 |
|---|---|---|---|
| MoneyPrinterTurbo（harry0703，MIT，約15萬星） | 主題/關鍵詞一鍵生成短片：自動腳本、素材匹配、配音、字幕、配樂合成；WebUI/API/CLI、批量生成、任務進度、設定匯入匯出、Pexels/Pixabay 免費素材、Edge TTS 免費配音、多模型 BYOK | 要自己部署/設定、廣東話同教會場景弱、素材授權要自己核 | 借鑑模式唔抄碼：冇片都出片主題模式+批量變體佇列+一個設定檔；差異係廣東話聲線優先、雙模式三語、本機私隱、冇廣告免費、稿件亂講救援 |
| MoneyPrinterTurboEasy（yl365，簡化復刻，授權未明示） | 綠色版 exe 免安裝、改 config.toml 雙擊運行、一句話生成、語速/音色/尺寸自訂、代理伺服器設定 | **內置共享 Pexels/Pixabay API Key 畀所有用戶共用**（安全+限速風險）；授權未明示唔整合其程式碼 | 學：桌面零安裝便攜+一個設定檔+語速音色+代理引導；**唔學共享 Key**——維持用家自帶免費 Key/手動下載，逐條核對素材授權 |

## v1.5 更新（2026-12-20 查閱官方頁；事實與推論分開，借鑑模式唔抄碼唔抄品牌）

先釐清 Concat：剪片相關嘅 Concat 係 concatapp.com／GitHub `jub0t/Concat`，免費開源跨平台 CapCut 替代剪片器（beta），唔係專門長片自動精華工具；concat.pro 係另一間 AI 營銷公司，與剪片無關。

| 產品 | 長片自動精華 | 字幕 | 多 AI／BYOK | Timeline 微調 | 直／橫輸出 | 私隱 | 價格／免費限制 | 授權 |
|---|---|---|---|---|---|---|---|---|
| Concat | 官方 README 未列自動精華挑選；一般剪片器 | 本機自動字幕（本地模型離線），上 timeline styling | 本地 AI（字幕/TTS/去背景）＋MCP server 俾外部 Agent；查唔到 BYOK | 強：多軌、split/trim/ripple、關鍵幀 | H.264/HEVC/AV1 最高 4K60；比例清單查唔到 | 全本機：no account、no upload、離線 | 完全免費無水印無訂閱 | **AGPL-3.0-or-later**（核實 README）；閉源商用另購商業授權——我哋只外部參考模式，唔整合其程式碼 |
| CapCut | 官方資源頁稱 AI 長片轉 Shorts（最長約 3 小時）；屬行銷文章非規格頁 | 自動字幕 20+ 語言（官方文章）；免費範圍官方講法不一 | 多模型 AI credits；查唔到 BYOK | 強：多軌、關鍵幀、範本 | Smart reframe 橫轉直 9:16 | App 可本機剪，AI/雲端儲存涉及上載 | Free 基本剪輯；Pro US$19.99/月起（按地區/平台而異） | 專有訂閱 |
| Descript | Create Clips 挖最佳片段；核心係逐字稿剪輯 | 即時逐字稿、一鍵字幕、30+ 語言翻譯配音 | Underlord AI 副剪輯師；查唔到 BYOK | 文字剪輯為主 | 匯出 Free 720p／Hobbyist 1080p／Creator 4K | 雲端為主，按 media hours 計 | Free 每月 1 media hour、720p 有水印；付費 US$16/人/月起（年繳價） | 專有 SaaS |
| Opus Clip | 強項：AI clipping、Virality Score、prompt-to-clip（Pro） | 動畫字幕、emoji＋關鍵詞 highlight | Agent Opus、MCP/API（Pro）；查唔到 BYOK | Text & timeline（Starter 起，Free 冇編輯） | Free/Starter 只 9:16；Pro 加 1:1、16:9 | 雲端上載，媒體儲存有期限 | Free 每月 60 credits 有水印（第三方讀官方頁記錄）；Starter US$15/月、Pro US$29/月 | 專有 SaaS |
| Vizard | 強項：AI clipping、auto reframe、auto B-roll、關鍵詞 highlight | Auto-subtitling、翻譯；SRT 下載付費 | Vizard Agent 分級模型、Clipping API/MCP；查唔到 BYOK | 有編輯器改字幕/reframe/B-roll | Auto reframe；比例清單查唔到 | 雲端上載（Free 最長 60 分鐘/1GB） | Free 60 credits/月、720p；Creator 年繳 US$174（官方 help）；水印講法不一以官網即時為準 | 專有 SaaS |
| Submagic | Magic Clips 長片抽精華（來源最長 3 小時，條數按計劃） | 強項：118 語言動畫字幕範本 | Iris AI Agent 對話改片；查唔到 BYOK | Text-based trimming 為主 | 主打直式；Starter 1080p／Pro 2K／Business 4K60 | 雲端上載 | 無永久免費版（Trial 一次性 15 credits）；Starter US$19/月起 | 專有 SaaS |
| **精剪工坊 v1.5** | 長片精華剪接台五步：多片、總時長/段數自訂、必有重點字保證入選+缺失報告、可解釋分數拆解+後備候選 | 多軌繁/簡/英/粵語口語/Jyutping、重點字高亮、燒入或 SRT/VTT | 本機規則無 Key；最多 5 個 BYOK 分工（本地免費優先）、共識/分歧、雲端只送逐字稿預覽確認 | 拖拉/上下掣重排、trim 滑桿、分割/複製/刪除/換候選、轉場/速度/音量/標題、undo/redo | 9:16/16:9/1:1/4:5 真像素至 4K、fps/碼率估計 | 本機優先唔上傳原片 | 冇廣告、免費任何人可用全部功能 | MIT 開源 |

推論（易用/定位）：Opus Clip/Vizard 上載即出片最省步但免費版受限；CapCut 範本最成熟但計劃分層複雜；Descript 對唔識 timeline 嘅人友善但計量複雜；Submagic 字幕最快但 credits/片長上限緊；Concat 本機完整又免費但 beta+安裝警告+模型下載令新手卻步。六者官方頁都查唔到一般/進階雙模式或正式無障礙聲明（查唔到唔等於冇）。我哋定位係缺口組合：**長片自動精華＋字幕自動化，配本機私隱、BYOK 唔綁 credits、雙模式、繁簡英三語、無障礙、冇廣告免費開源、廣東話認真做**。誠實缺口：自動精華準確度、字幕範本豐富度、批量速度短期難追雲端模型；Concat 多軌深度亦非我哋強項。唔聲稱全面超越。

來源（查閱 2026-12-20）：Concat https://concatapp.com/ 、https://github.com/jub0t/Concat ；CapCut https://www.capcut.com/pricing ；Descript https://www.descript.com/captions ；Opus Clip https://www.opus.pro/pricing ；Vizard https://vizard.ai/pricing ；Submagic https://www.submagic.co/pricing 。部分定價頁以 JavaScript 顯示數字，文字抓取讀唔到嘅 credits/月繳價來自第三方讀官方頁記錄，已喺表內註明；官方頁互相矛盾處（CapCut 免費 AI、Vizard 水印、Submagic 試用）唔寫死，以官網即時顯示為準。


## v1.6.0 審核跟進（2026-12-20）
審核確認嘅基本缺口（relink、真逐字稿、逐來源字幕、失敗隔離、輸出可靠性、預覽/桌面一致性、精華質素、Timeline 基本、字幕 finishing、多 AI 誠實化）已喺 v1.6.0 逐項實作，見 CHANGELOG。仍落後競品：原生幀準確剪接/代理（Concat）、整合 ASR+自動重構圖成熟度（CapCut）、逐字稿優先編輯（Descript）、雲端批量出片/發布（Opus Clip/Vizard/Submagic）。定位不變：免費冇廣告 MIT、本機私隱、必有字保證、可解釋評分、廣東話、教會/SEN/長者模式。唔抄 Concat AGPL 或競品模板。

## v1.8.0 跟進（2026-12-20）
補 B-roll 建議/授權、配樂節拍、系列排程、表現回饋、批註交接、無障礙、品牌套件同真樣本評估。仍唔追雲端協作帳號、自動社交上載、未授權素材庫或 generic virality 宣稱；差異化維持本機私隱、免費冇廣告 MIT、廣東話、教會/SEN/長者、必有字同可解釋評分。

## v3.2 更新（2026-12-25 移動端模式對照，借鑑唔抄）
| 產品 | 移動模式強項 | 取捨 | 我哋 v3.2 對照 |
|---|---|---|---|
| CapCut 手機版 | 底部工具列、專案首頁、範本入口一撳到 | 帳號/雲端、廣告式推廣、範本生態我哋冇 | 底部五分頁+更多搜尋，唔抄範本/品牌；冇廣告冇帳號 |
| Opus Clip / Vizard | 網頁一鍵出片、結果卡片流 | 雲端上傳訂閱、手機編輯深度有限 | 本機處理、Timeline/字幕分頁保留深度 |
| Descript | 文字剪輯、專案文件式導航 | 雲端英文中心 | 逐字稿/字幕分頁+廣東話三語 |
| 通用 PWA 模式 | 加主畫面全屏、離線 shell、底部導航 | iOS 安裝要人手分享加入、背景限制 | manifest+SW+溫和引導，誠實標示背景輸出限制 |
缺口：原生手勢時間軸、真機全屏安全區、雲端範本生態（唔做廣告/付費牆）、真 ASR 廣東話質素。排 ROADMAP。
