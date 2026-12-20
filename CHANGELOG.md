# Changelog

## v1.6.0 — 2026-12-20
基本完善批（審核 P0/P1 全做）：媒體 relink（manifest 檔名/大小/修改時間/時長/尺寸、缺失清單、自動配對+唔肯定確認、音樂都包、缺媒體預覽標示+輸出阻止、保存狀態顯示）；真逐字稿（桌面 Whisper faster-whisper/whisper.cpp/openai-whisper 偵測、模型大小引導、廣東話 preset、分段重疊合併去重、checkpoint 續跑、快取 SRT 唔覆寫、逐字時間/信心；`--essence ... --transcribe` 自動轉錄；WebApp 分清咪高峰聽寫≠影片轉錄+桌面交接指令）；逐來源字幕綁定 mediaId（檔名建議、可改、來源時間≠Timeline 時間）；失敗媒體隔離（修 MKV 分類 bug、metadata+seek probe、HEVC/MOV 提示、唔假造時長、桌面 `--transcode`/`--proxy`）；輸出可靠性（輸出前檢查、前景警告、Wake Lock、取消、ETA、掉幀/背景提示、完成驗證實際規格、逐段動態 gain/ducking）；預覽/桌面一致性（parity checklist、音訊淡入淡出、標題/結尾卡、水印、逐段標題、多軌 ASS 合併、轉場 fade 近似明示、無音軌/純音訊/圖片、缺媒體阻止）；精華質素（句界吸附、前後 roll、半句懲罰、語意重複、繁簡/詞彙變體+模糊建議、缺字修復引導、swap 防重疊、質素訊號）；Timeline（時間尺/playhead/zoom、縮圖/波形、逐幀、播放點拆分、吸附、J/K/L 等快捷鍵、撳 cue/時間尺 seek）；字幕 finishing（可讀性拆合、唔拆英文單字、TikTok/Reels/Shorts/YouTube 安全區、字體按短邊、karaoke+重點字並存、翻譯分段+詞彙表）；多 AI 誠實化（角色指派、subtitle/title/rhythm 真呼叫、schema 驗證、timeout、token 估算）；逐段 fit/focus、FaceDetector 提示、響度/靜音警告、音樂 trim/offset/授權備註。三語 455 keys。冇廣告、MIT、只上 GitHub。
未驗：真小時長片、真 Whisper 模型/廣東話質素（mock 測試）、真 AI Key、iPhone/iPad 真機、Safari MP4、HEVC 旋轉真機、背景鎖機輸出、4K、商標。

## v1.5.0 — 2026-12-20
長片精華剪接台（一般模式首要入口）：五步流程（放多段長片→揀總時長/段數/直橫/解像度實際像素/fps/畫質預計大小→必有/優先/避開重點字→AI 自動剪→Timeline 微調輸出）。必有重點字優先保證入選、缺失列明；可解釋評分拆解+後備候選換段；跨片多樣性、唔重疊；字幕對齊重定時、重點字高亮（預覽/ASS 燒入）、SRT/VTT；最多 5 個 BYOK AI 分工+共識/分歧+雲端只送逐字稿預覽確認；Timeline 一般模式可見，trim 滑桿/上下掣/分割複製刪除/轉場/標題字卡；輸出真像素（1:1 1080p=1080×1080 等）、fps/碼率估計；桌面 CLI `--essence` 跨多片自動剪+旁置 SRT+高亮燒入/軟字幕+精確規格 MP4。產品比較更新（Concat/CapCut/Descript/Opus Clip/Vizard/Submagic，2026-12-20 查閱官方頁）。冇廣告、MIT、只上 GitHub。

## v1.4.0 — 2026-12-19
MoneyPrinterTurbo / MoneyPrinterTurboEasy 模式參考（借鑑唔抄碼；後者共享 API Key 做法唔學，維持用家自帶 Key）：冇片都出片主題模式（稿件草稿/逐段素材關鍵詞/免費素材引導/配音語速音色/字幕配樂）、批量變體任務佇列逐階段進度+失敗重試、一個設定檔 JSON/TOML 匯入匯出（剔除 Key）、任務歷史、素材順序/隨機匹配+填滿/留邊、字幕樣式預設、配樂 ducking 預覽、桌面零安裝便攜強調+代理設定引導（密碼唔儲存）。冇廣告文案掃清：免費開源任何人可用，LICENSE 已按 Kenny 2026-12-20 批准採用 MIT 並加入 LICENSE 檔。

## v1.3.1 — 2026-12-19
冇廣告版（Kenny 2026-12-19 22:59 定案）：移除廣告示範位、付費去廣告開關同相關 CSS/i18n/邏輯；唔賣廣告、冇付費牆，免費、任何人都可以用全部功能。
