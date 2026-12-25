# Changelog

## v3.2.0 — 2026-12-25
移動 WebApp 批（Kenny 恢復定期更新，取代先試真片暫停）：底部固定五分頁剪輯/字幕/Timeline/輸出/更多（≤1024px、56px 拇指掣、安全區 padding、內容唔遮）、卡片自動分頁歸類、跳轉自動切分頁、hash 深連結；頂部精簡（≤820px 收起 tagline）、首屏五步進度條+逐步顯示、進階功能入更多搜尋；manifest id/scope/display_override fullscreen/standalone、apple-touch-icon、全屏加到主畫面引導（溫和、只喺更多）；SW v3.2 快取 app shell+圖示、離線導航 fallback；大檔匯入進度條/計數、取消未開始匯入（真停佇列）、失敗逐檔隔離沿用唔假造時長；輸出前檢查清單一屏（7 項紅黃綠+分數+跳去修）；同類比較更新（CapCut/Opus/Descript 移動導航模式借鑑唔抄）。三語 926 keys。冇廣告、MIT、只上 GitHub，唔出 Release。
未驗：真長片、真 AI/素材 Key、iPhone/iPad 真機加主畫面全屏、Safari、4K、商標、CI、真 Whisper/TTS。

## v3.1.0 — 2026-12-21
試用自救批：真片試用精靈（匯入/精華/字幕/Timeline/輸出/QC/報告七步、每步通過條件+程式偵測+人手確認、卡住自救連結跳轉、試用報告匯出剔私隱）；錯誤自救中心（8 類常見錯誤碼/訊息搜尋、逐項修復步驟、診斷包 JSON 匯出剔 Key/電郵/電話/本機路徑，唔自動傳送）；桌面交接包（項目 JSON+逐軌 SRT+素材清單+doctor/輸出/QC 指令、FNV-1a 校驗碼誠實標示唔係加密簽名、還原檢查欠檔清單，原片唔包）；批量字幕配對（多字幕對多片檔名 stem+語言後綴自動配對建議、多候選/重複使用衝突提示、未配清單）；精華段標籤（批量加/移除/設定/改名、標籤統計段數秒數、篩選、未標籤數）；水印加強（文字/圖片、九宮格位置、透明度/大小/邊距、預覽框、安全區警告、多比例批量套用，預設關唔強制）；備份提醒（備份年齡紅黃綠、快照保留/提醒週期策略、儲存估算）；更新提示（版本比較、功能摘要、跳過版本/稍後 7 日、離線靜默，同源 manifest.json 檢查查唔到靜默）。三語 909 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI/素材 Key、iPhone/iPad 真機、Safari、背景鎖屏輸出、4K、商標、CI、真 Whisper/TTS 廣東話質素。

## v3.0.0 — 2026-12-21
大整合批：項目儀表板（精華/字幕/原片連接/QC/輸出紀錄/封存加權完成度、下一步建議、修復跳轉）；一鍵發布檢查（發布包完整性/平台規格/私隱/授權/字幕節奏/封面/QC/質素總表紅黃綠+分數，唔自動上載）；功能導航重整（25 項分類目錄搜尋/收藏/最近，一般模式只留五步+常用+收藏、進階全開）；桌面/Web 一致性報告（8 項功能對照、轉錄/輸出速度/QC/代理差異誠實標示、doctor/project/qc 交接指令）；效能預算（html/core/i18n/總量/DOM/資源數/第三方請求預算紅黃綠+優化建議，唔扮跑分）；文件中心（原有幫助+儀表板/一致性/故障排除/Key 常見問題，三語搜尋）；教學路徑（新手/教會/教學/新聞四條、逐項打勾進度本地、重置）；里程碑報告（完成度/發布分/功能總覽/未驗清單/真片試用清單匯出，剔 Key）。三語 877 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI/素材 Key、iPhone/iPad 真機、Safari、背景鎖屏輸出、4K、商標、CI、真 Whisper/TTS 廣東話質素。

## v2.9.0 — 2026-12-21
記憶封面節奏批：翻譯記憶加強（句對記憶相似句建議+相似度、批量套用逐項確認、匯入匯出剔 Key）；系列封面一致（統一版式/字級/顏色、逐張標題安全檢查、批量清單下載）；範本庫本機（內置+自訂搜尋/分類/收藏、匯入匯出剔未知欄位、預覽摘要、唔上傳）；音訊波形編輯（選區剪切/靜音/淡化/標記、重疊合併、桌面 FFmpeg 真處理參數）；字幕節奏分析（每秒字數密度熱圖、過密拆句建議、長者 8/兒童 10/一般 14 字每秒預設）；精華段版本對比（時長/平均分/必有字覆蓋並排、合併去重唔自動套用）；匯出驗證加強（輸出後自動 QC 入輸出歷史、失敗重試建議、檔案大小對估算偏差）；無障礙審計加強（焦點順序/標籤缺失/對比/觸控目標逐項量度報告+修復跳轉，唔係 WCAG 認證）。三語 852 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；翻譯記憶相似唔保證語境、無障礙係程式內量度唔係認證。

## v2.8.0 — 2026-12-21
封存歷史私隱批：項目封存（封存/解封/搜尋/封存包匯出，唔包原片 blob 同 Key、驗證剔除、解封要 relink）；輸出歷史（設定/QC 分/檔名時間紀錄、重用設定、CSV 本地匯出、平均 QC）；私隱審計匯出（Key 儲存/原片上傳/匯出剔除抽樣驗證/第三方請求/追蹤廣告/CSP 逐項報告下載，誠實唔係正式審計）；離線資源檢查（PWA 快取清單同版本、缺資源提示、舊快取偵測、離線可用功能表、更新檢查）；字幕詞彙加強（JSON/CSV 匯入匯出、術語一致檢查逐項提示唔自動改、專名/經文句批量鎖定）；講者顏色自動（色盲友善調色板、對比 AA 檢查、名字標籤唔淨靠顏色、字幕預覽）；片段動態預覽（精華段 GIF/WebP 參數同封面候選連動、批量清單同總大小估算）；快捷鍵教學（互動練習逐題核對、衝突提示、列印小抄下載）。三語 824 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；私隱審計係自查唔係正式審計、離線以裝置快取實測為準。

## v2.7.0 — 2026-12-21
試用效能批：真片試用包（合成範例一鍵載入、真片清單匯入/精華/字幕/Timeline/輸出/QC/重開 relink/真機逐項打勾本地保存、問題回報範本自動剔電郵電話 Key 路徑）；效能模式（低耗/平衡/高效預覽解像縮圖波形動畫、裝置能力偵測建議、記憶體警告，唔影響輸出質素）；復原歷史（標籤歷史清單、還原前預覽片段字幕變化、跳轉前自動備份）；輸出預設收藏（平台預設置頂、自訂保存一撳套用、匯入匯出唔包 Key）；項目搜尋（跨項目標題標籤逐字稿金句字幕、跳時間碼）；批量字幕校對（重複標點/字詞、全形數字、數字單位、常見錯字逐項接受，經文同鎖定句跳過）；朗讀預覽（字幕金句佇列、語速音量、停止，系統語音誠實標示）；教學互動（五步導覽進度、完成徽章本地、跳過重看）。三語 798 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；朗讀係系統語音、效能偵測係估算。

## v2.6.0 — 2026-12-20
代理/健康/備份批：代理媒體（桌面 `--proxy-batch` 批量 854px 代理逐條失敗隔離、WebApp 代理對應原片 ready/stale/missing 狀態、預覽用代理輸出用原片）；項目健康修復（缺片/字幕重疊/時間倒置/授權缺失/輸出衝突逐項建議、一鍵修安全項+修前備份、桌面 `--project-health [--fix --out]` 連 .bak.json，缺片同授權唔自動作）；加密備份（AES-GCM-256/PBKDF2 信封驗證、還原前驗證、唔包 Key、錯密碼誠實提示）；輸出命名範本（日期/項目/版本/平台/比例/解像度/序號變量、重名防撞、批量預覽，桌面 `--naming-preview`）；格式引導（MOV/HEVC/ProRes/AV1/MKV canPlayType 探測唔扮支援、轉碼/代理命令，桌面 `--format-guide`）；註解時間碼深連結（生成/分享文字/貼連結定位、載入深連結定位）；封面排版（自動換行縮放、安全區、對比、批量統一字級）；首屏精簡（一般模式自動收起進階卡、搜尋直達、五步唔加長、DOM/溢出審計）。三語 771 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；代理同格式支援以裝置實測為準。

## v2.5.0 — 2026-12-20
文字混音動圖批：文字剪片加強（逐字稿選句刪除/保留生成剪切、搜尋詞批量標記、句段拖拉排序預覽次序、還原全部，唔自動改原話）；多軌混音器（人聲/音樂/旁白/音效音量/聲像等功率 pan/靜音/獨奏、EQ preset 平直/人聲/溫暖/明亮/播客、ducking 曲線預覽，桌面 `--mixer` 同一組 FFmpeg filter 真混音）；動圖匯出（GIF/WebP 時長/尺寸/fps/檔案大小估算同警告，桌面 `--animated-image` palette GIF + libwebp_anim 真輸出）；金句牆（精華金句批量圖卡牆、揀選下載 ZIP 清單、品牌套件顏色/標誌、經文出處）；自動章節標題（停頓+主題詞分章建議、標題可改、時間碼文字匯出，冇逐字稿唔亂作）；字幕樣式預覽牆（六款並排預覽一撳套用、對比 AA 檢查+推薦）；音訊封面（播客 MP3/M4A 桌面真輸出、1400×1400 波形封面、FFMETADATA 章節標記，`--audio-edition`）；快捷操作（命令面板 Ctrl/⌘+K 搜尋全部功能跳卡、最近項目、快捷鍵自訂基本+衝突標示）。三語 746 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；動圖大小係估算、ffprobe 讀唔到動畫 WebP 尺寸（PIL 核實有效）。

## v2.4.0 — 2026-12-20
QC/批量/同步批：輸出 QC（抽幀黑幀/凍結幀、字幕安全區、音畫同步估算、響度/峰值、完整性報告+修復建議；桌面 `--qc` FFmpeg blackdetect/freezedetect/loudnorm 真量度）；本地媒體庫（索引/搜尋/標籤/收藏、hash 或大小+時長+檔名重複偵測、未用素材提示，只存索引唔上傳原片，桌面 `--media-library` 頭部 hash）；批量項目（多項目排隊精華/輸出狀態、逐項失敗/缺片隔離、批量發布包清單，桌面 `--batch-projects`）；渲染排程（桌面佇列排程時間/暫停恢復/完成通知檔，`--render-schedule [--paused]`，WebApp 誠實唔扮背景渲染）；多語言同步（繁簡英字幕句數/漂移/缺譯對齊檢查、旁白多語言版本清單）；章節封面自動（每章三抽幀候選時間、標題安全區檢查、批量檔名）；片段評分學習（接受/拒絕本地權重 0.3–2.0、可視化原因、重置）；匯入加強（YouTube 章節文字貼上解析唔下載影片、播客 RSS 本機清單解析唔自動下載、SRT 時間偏移批量桌面 `--shift-srt --offset-ms`）。三語 725 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI；QC 音畫同步係估算、抽幀唔代替逐幀檢查。

## v2.3.0 — 2026-12-20
旁白動畫圖卡批：旁白錄製台（逐段錄音/重錄/試聽、即時波形、RMS 音量對齊 gain、錄音入旁白軌桌面 adelay+volume 混音，咪權限拒絕誠實降級、唔上傳）+TTS 引導（系統語音 zh-HK 預覽、桌面 `--tts-check` 偵測 Edge TTS/Piper/eSpeak/say 安裝引導，唔自動下載、廣東話質素未驗明示、旁白稿逐句時間估算）；字幕動畫原創 preset（逐字彈出/打字機/滑入/重點放大，減少動畫只淡入，講者字幕顏色，預覽近似+桌面 ASS 真標籤+動畫 ASS 匯出）；標題動畫（下三分一/章節/經文/頂部標題條，滑入淡入、安全區字數檢查、品牌套件顏色，預覽+桌面 drawbox/drawtext 真渲染）；數據圖卡（數字大字/比較條形/清單/QR 本機生成入 Timeline、文字 fit 檢查）；新聞資訊模式（標題條/來源標籤/跑馬燈/重點卡/提要先行結構，借鑑模式唔抄品牌，來源逐項記錄、缺來源標示）；互動圖卡（投票/問題/留言引導/訂閱提醒，唔扮平台互動功能、唔自動上載）；音效庫引導（Pixabay/Freesound/Openverse/自錄來源+授權紀錄+未記授權警告，唔內置未授權音效）；項目範本（講道/教學/訪談/新聞/直播精華一鍵套設定+字幕動畫+標題+品牌，範本 JSON 匯出入剔 Key、唔郁片段字幕內容）。三語 702 keys。冇廣告、MIT、只上 GitHub。
未驗：真咪錄音質素/權限真機、TTS 廣東話質素、真長片、真 AI Key、iPhone/iPad 真機、Safari、4K、商標、CI。

## v2.2.1 — 2026-12-20
改名批：英文名由 EssenceCut Studio 改為 CantonReel Studio（Kenny 揀定首選候選；海外近似產品 Essence Cut AI 混淆風險，見 docs/名稱查冊.md、docs/英文名候選研究.md 一併上載）。中文名「精剪工坊」不變；GitHub 倉庫名 essencecut-studio 同 Pages 連結保留唔改免失效；介面三語/title/og/manifest/README/docs/桌面 --version/水印預設改新名，舊名只喺改名說明標原名；內部檔名 desktop/essencecut.py、本機儲存 key、備份格式等相容識別保留。官方商標檢索要驗證碼未完成，唔扮清權，冇申請商標/域名/社交。冇廣告、MIT、只上 GitHub。
未驗：官方商標查冊、域名註冊狀態、社交帳號可用性、真長片、真機、Safari、4K、CI。

## v2.2.0 — 2026-12-20
名稱查冊/安全無障礙/拼音直播封面批：名稱初步查冊 docs/名稱查冊.md（海外近似產品 Essence Cut AI 同類 AI 剪片，EssenceCut 英文名混淆風險中高；「精剪工坊」未見同類香港產品同名；香港商標註冊處官方檢索要驗證碼未完成，唔扮清權；域名未能可靠核實、社交未見明確同名但唔等於可用；只查唔申請唔買域名，唔係法律意見）；CSP meta 加固（object-src none/base-uri self/form-action self/worker/manifest 限制）＋docs/SECURITY_HEADERS.md 自架標頭範例（GitHub Pages 設唔到標頭、內嵌 script 仍要 unsafe-inline、connect-src 容許用戶 AI 端點同 localhost，誠實標示）；無障礙 WCAG 審核 docs/WCAG_AUDIT.md（橙掣白字 2.57:1 改深字 6.34:1、chip/summary 觸控 44px、prefers-reduced-motion、skip link、救援掣 aria-label；唔係認證，真螢幕閱讀器未驗）；粵語拼音搜尋逐字稿（唔分聲調、字典 958 字覆蓋率誠實）＋拼音字幕匯出 SRT/VTT/ASS/TTML/SBV；直播精華模式（章節/彈幕 CSV/JSON 標記匯入唔顯示用戶名、密度高潮建議、三預設）；封面變體批量（多標題×四構圖、安全區字數檢查、A/B 清單 CSV）；效能審核（大小預算、零第三方請求、header logo 改 64px 圖示）；分享 SEO（description/og/twitter/canonical/JSON-LD SoftwareApplication，分享圖用程式圖示）。三語 674 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI/素材 Key、真機、Safari、4K、官方商標查冊、域名註冊狀態、社交帳號可用性、真螢幕閱讀器、CI。

## v2.1.1 — 2026-12-20
跨平台打包修復（CI run 50614486150 Windows/macOS Tests 失敗）：drawtext 改 expansion=none，% 字面顯示唔再 \% 跳脫（新 FFmpeg「Stray %」）；drawtext 自動揀系統字型 fontfile（Windows 微軟正黑/雅黑、macOS PingFang、Linux Noto CJK，ffmpeg-full 無 fontconfig 預設字型都出到字）；字幕/LUT 路徑 Windows 磁碟機冒號單反斜線跳脫（雙反斜線會令冒號變選項分隔符、路徑尾段被當 original_size 解析，CI run 50617072766 Windows 9 項失敗根源；本地以冒號+~+空格路徑真 FFmpeg 重現同驗證）；subprocess 統一 UTF-8 解碼（Windows cp1252 唔再爆中文輸出）；測試暫存目錄 ignore_cleanup_errors（Windows 檔案鎖）。新增跨平台回歸測試 4 個（RUNNER~1 暫存路徑模擬+真渲染）。冇廣告、MIT。
CLI `--help`／無參數顯示用法 exit 0（CI Smoke test CLI 回歸測試 3 個）；Windows cp1252 console 中文 help UnicodeEncodeError 修復（CI run 50620742136 smoke 真因，PyInstaller exe 唔理 PYTHONUTF8）：啟動強制 stdout/stderr UTF-8+replace 容錯，補 `--version`（smoke 第二指令，原本未支援 exit 2），cp1252 模擬回歸測試。
未驗：Windows/macOS CI 重跑結果（上載後觸發）、真機。

## v2.1.0 — 2026-12-20
靜音贅詞/場景講者/幫助復原批：靜音與贅詞剪走建議（逐字稿間隔+桌面 silencedetect 長靜音、嗯啊口頭禪、重複句，逐項接受/拒絕唔自動刪，平滑 jump-cut，桌面渲染真剪走已接受 cleanupRangesV21）；場景/鏡頭偵測（桌面 FFmpeg scene detect `--scene-detect` 閾值可調、WebApp 取樣估算，切點標記可刪誤報作精華邊界）；講者分離引導（pyannote/WhisperX/sherpa-onnx 偵測/安裝/授權引導 `--diarize-check`，唔自動下載大模型，RTTM/CSV/JSON 講者標籤匯入、按講者篩選、手動標講者）；一般模式瘦身（首屏五步唔變長、進階分組收起、功能搜尋、最近使用本機記錄）；幫助中心（三語五步/桌面/字幕/輸出/缺片/私隱指南、搜尋、長者大字）；錯誤復原（診斷報告剔 Key/電郵/電話/路徑一鍵複製、安全重試步驟、項目損壞修復）；字幕格式（ASS/SSA/TTML/SBV 匯入匯出往返、樣式保留程度標示、桌面 `--subtitle-convert`、翻譯記憶本機學習/匯出入）；安全私隱自查（CSP/儲存/匯出剔除/依賴授權清單，唔扮正式審計）。三語 650 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真講者分離工具/模型、真 AI/素材 Key、真機、Safari、4K、商標、CI。

## v2.0.0 — 2026-12-20
專業交接/轉場色彩/綠幕多層批：桌面伴隨打包（scripts/package_desktop.py PyInstaller --onefile Mac/Windows/Linux、CI build.yml 四平台 artifact 附 SHA-256 同 --doctor smoke、docs/DESKTOP.md 一鍵安裝引導、--doctor 偵測 FFmpeg/FFprobe/Python/Whisper/Node 俾安裝指令唔自動安裝、批量佇列狀態檔 essencecut-queue.json+--queue-status；PyInstaller GPLv2 連分發例外、FFmpeg 唔捆綁；未真打包驗證唔扮有安裝檔，唔出 Release）；專業交接（EDL 匯出加 FROM CLIP NAME+匯入基本片段往返、FCPXML/Premiere XML 子集、OTIO JSON、--export-format/--import-edl，限制誠實標示）；原創轉場庫（fade/slide-left/zoom-in/blur/mask-circle/wipe-left，桌面 xfade+acrossfade 真做、zoom/blur 近似明示、預覽近似 parity 標示）+逐段色彩（6 preset、曝光/對比/飽和/白平衡 colorbalance 近似、.cube 3D LUT 解析驗證+桌面 lut3d、--lut-check）；綠幕色鍵（顏色/容差/邊緣、桌面 chromakey 合成背景）+多層（最多 6 層、順序、normal overlay/screen/multiply/overlay/softlight blend、授權未記警告）；速度曲線（分段常速真渲染、慢動作/加速/定格 freezeSec、音高保持 atempo）+位置/大小/透明度關鍵幀線性插值；首次教學五步+合成範例項目一鍵載入（冇真人私隱）+快捷鍵表；離線 PWA（online/offline 提示、快取版本、iOS/Android/桌面加入主畫面引導、beforeinstallprompt，唔扮離線處理所有大檔）；質素檢查總表（缺片/字幕覆核/私隱/授權/平台規格/響度/安全區/品牌紅黃綠+修復跳轉）。三語 619 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI/素材 Key、真機、Safari、4K 效能、商標、CI 結果、真安裝包（PyInstaller 未真跑）、綠幕真片邊緣、LUT 授權。

## v1.9.0 — 2026-12-20
修限制+覆核批：品牌標誌真嵌入（位置四角/大小/透明度/安全區，預覽 canvas+桌面 overlay，標誌檔放 media-dir）；音樂真 loop（低能量近節拍 loop 點分析 `--loop-point`/WebApp 解碼分析、每個 loop 邊界 acrossfade 真交叉、預覽邊界音量同步，唔只淡頭尾）；B-roll 影片同步逐段核對（起止/入點/速度/靜音/畫中畫，桌面 trim+setpts）；字幕覆核工作台（信心/專名/經文/數字/太密逐句標記、批量查找取代經文同鎖定詞跳過、繁簡英對照列、覆核完成率，唔自動改經文）；音訊修復（gentle/noisy/room/broadcast -23/social -14 LUFS preset、爆音/底噪/回音/響度偵測建議、桌面高通/afftdn/壓縮/alimiter/loudnorm 真鏈 `--audio-repair`、A/B 提示，WebApp 誠實唔扮 AI 修復）；自動構圖推近（主體焦點關鍵幀預覽+桌面 zoompan、投影片 contain 保護、減少動畫靜態、偵測唔到手動焦點明示）；金句圖卡批量 ZIP（9:16 1080×1920/1:1 1080×1080/16:9 1920×1080、經文出處、品牌色/標誌、文字 fit 自動縮放，WebApp canvas+桌面 `--quote-cards`）；平台規格核查（TikTok/Reels/Shorts/YouTube/Bilibili/小紅書比例/時長/大小/安全區/字幕，2026-12-20 標記來源，`--platform-check`，唔上載）；項目自動快照（保留數量修剪、差異摘要、還原前自動備份、儲存用量警告、剔 Key）；大檔效能（4K/500MB/30分鐘 proxy 引導同桌面指令、Timeline 虛擬化窗口、縮圖 LRU 快取上限、記憶體警告）。三語 577 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 AI/素材 Key、真機、Safari、4K 效能、商標、CI；平台規格以官方最新頁為準。

## v1.8.0 — 2026-12-20
B-roll/配樂/系列/協作批：B-roll 逐段關鍵詞同插入點建議（Openverse/Pexels/Pixabay 引導、自己上載或自帶免費 Key、逐條授權紀錄同未記錄警告、PiP/全屏/側邊、時長/位置/透明度，冇素材本機圖卡，預覽同桌面 overlay 真渲染）；配樂情緒/BPM 建議、節拍切點吸附、trim/loop crossfade/ducking 預覽輸出一致、音效標記點、授權紀錄；系列分集計劃（集數/每集時長/回顧預告）+發布日曆 ICS 草稿+逐集發布包清單，唔自動上載；表現回饋（手動/CSV 本機、完成率、A/B 開頭比較、個人配方更新要用戶確認、樣本細誠實標示）；協作批註（時間點/片段、批註包匯出入剔 Key、版本比較、交接清單，本地檔案唔做雲端帳號）；無障礙（口述影像稿生成編輯/朗讀、低刺激減少動畫、大字高對比字幕 preset、手語預留位誠實標示唔扮翻譯）；品牌範本套件（原創教會/機構/個人、標誌檔名/顏色/字幕大小/片頭片尾/水印、儲存套用匯出入、桌面 --brand-kit）；真樣本評估工具（命中/字幕錯誤/輸出時間本機報告）。三語 539 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真素材 Key、真 AI Key、真機、Safari、4K、商標、CI。

## v1.7.0 — 2026-12-20
一片多版/發布包/廣東話批：一片多版批量佇列（9:16/16:9/1:1/4:5 × 解像度 × 總時長 × 開頭變體、逐個進度/失敗重試/取消、檔名唔覆寫；WebApp 誠實即時錄製、桌面 `--variants` 佇列真輸出）；完整發布包 ZIP 本機生成（封面最終尺寸安全區、標題選擇、簡介、hashtag、章節、SRT/VTT、剪接清單、項目+manifest、桌面指令，唔自動上載唔收集密碼）；廣東話口語+書面雙字幕軌（字典輔助逐句覆核、專有名詞/經文出處/數字核對清單、詞彙表 JSON/CSV 匯出入）；講道/教學/訪談結構模式評分（理由顯示、桌面 `--mode`）；多機位切鏡建議（音量/人臉/投影片訊號、投影片 contain 保護、逐段手動覆寫、訊號不足降級手動）；私隱版權檢查（電郵/電話/身份證模式、敏感字、人臉模糊建議唔識別身份、授權紀錄鳴謝，唔係法律意見）；個人配方本機學習（常用比例/時長/字幕/模式建議套用可拒絕清除、匯出剔 Key）；更快輸出研究（WebCodecs 無 muxer+音訊不一、ffmpeg.wasm 約31MB+COOP/COEP GitHub Pages 設唔到+core 授權，結論桌面佇列優先，UI 能力探測，見 docs/FAST_EXPORT_RESEARCH.md）。三語 486 keys。冇廣告、MIT、只上 GitHub。
未驗：真長片、真 Whisper/廣東話質素、真 AI Key、iPhone/iPad 真機、Safari MP4、4K、商標、CI。

## v1.6.0 — 2026-12-20
基本完善批（審核 P0/P1 全做）：媒體 relink（manifest 檔名/大小/修改時間/時長/尺寸、缺失清單、自動配對+唔肯定確認、音樂都包、缺媒體預覽標示+輸出阻止、保存狀態顯示）；真逐字稿（桌面 Whisper faster-whisper/whisper.cpp/openai-whisper 偵測、模型大小引導、廣東話 preset、分段重疊合併去重、checkpoint 續跑、快取 SRT 唔覆寫、逐字時間/信心；`--essence ... --transcribe` 自動轉錄；WebApp 分清咪高峰聽寫≠影片轉錄+桌面交接指令）；逐來源字幕綁定 mediaId（檔名建議、可改、來源時間≠Timeline 時間）；失敗媒體隔離（修 MKV 分類 bug、metadata+seek probe、HEVC/MOV 提示、唔假造時長、桌面 `--transcode`/`--proxy`）；輸出可靠性（輸出前檢查、前景警告、Wake Lock、取消、ETA、掉幀/背景提示、完成驗證實際規格、逐段動態 gain/ducking）；預覽/桌面一致性（parity checklist、音訊淡入淡出、標題/結尾卡、水印、逐段標題、多軌 ASS 合併、轉場 fade 近似明示、無音軌/純音訊/圖片、缺媒體阻止）；精華質素（句界吸附、前後 roll、半句懲罰、語意重複、繁簡/詞彙變體+模糊建議、缺字修復引導、swap 防重疊、質素訊號）；Timeline（時間尺/playhead/zoom、縮圖/波形、逐幀、播放點拆分、吸附、J/K/L 等快捷鍵、撳 cue/時間尺 seek）；字幕 finishing（可讀性拆合、唔拆英文單字、TikTok/Reels/Shorts/YouTube 安全區、字體按短邊、karaoke+重點字並存、翻譯分段+詞彙表）；多 AI 誠實化（角色指派、subtitle/title/rhythm 真呼叫、schema 驗證、timeout、token 估算）；逐段 fit/focus、FaceDetector 提示、響度/靜音警告、音樂 trim/offset/授權備註。三語 455 keys。冇廣告、MIT、只上 GitHub。
未驗：真小時長片、真 Whisper 模型/廣東話質素（mock 測試）、真 AI Key、iPhone/iPad 真機、Safari MP4、HEVC 旋轉真機、背景鎖機輸出、4K、商標。

## v1.5.0 — 2026-12-20
長片精華剪接台（一般模式首要入口）：五步流程（放多段長片→揀總時長/段數/直橫/解像度實際像素/fps/畫質預計大小→必有/優先/避開重點字→AI 自動剪→Timeline 微調輸出）。必有重點字優先保證入選、缺失列明；可解釋評分拆解+後備候選換段；跨片多樣性、唔重疊；字幕對齊重定時、重點字高亮（預覽/ASS 燒入）、SRT/VTT；最多 5 個 BYOK AI 分工+共識/分歧+雲端只送逐字稿預覽確認；Timeline 一般模式可見，trim 滑桿/上下掣/分割複製刪除/轉場/標題字卡；輸出真像素（1:1 1080p=1080×1080 等）、fps/碼率估計；桌面 CLI `--essence` 跨多片自動剪+旁置 SRT+高亮燒入/軟字幕+精確規格 MP4。產品比較更新（Concat/CapCut/Descript/Opus Clip/Vizard/Submagic，2026-12-20 查閱官方頁）。冇廣告、MIT、只上 GitHub。

## v1.4.0 — 2026-12-19
MoneyPrinterTurbo / MoneyPrinterTurboEasy 模式參考（借鑑唔抄碼；後者共享 API Key 做法唔學，維持用家自帶 Key）：冇片都出片主題模式（稿件草稿/逐段素材關鍵詞/免費素材引導/配音語速音色/字幕配樂）、批量變體任務佇列逐階段進度+失敗重試、一個設定檔 JSON/TOML 匯入匯出（剔除 Key）、任務歷史、素材順序/隨機匹配+填滿/留邊、字幕樣式預設、配樂 ducking 預覽、桌面零安裝便攜強調+代理設定引導（密碼唔儲存）。冇廣告文案掃清：免費開源任何人可用，LICENSE 已按 Kenny 2026-12-20 批准採用 MIT 並加入 LICENSE 檔。

## v1.3.1 — 2026-12-19
冇廣告版（Kenny 2026-12-19 22:59 定案）：移除廣告示範位、付費去廣告開關同相關 CSS/i18n/邏輯；唔賣廣告、冇付費牆，免費、任何人都可以用全部功能。
