# 精剪工坊 CantonReel Studio v2.2.1

> **v2.2.1 改名**：英文名由 EssenceCut Studio 改為 **CantonReel Studio**（Kenny 2026-12-20 揀定；因海外近似產品 Essence Cut AI 混淆風險，見 docs/名稱查冊.md 同 docs/英文名候選研究.md）。中文名「精剪工坊」、GitHub 倉庫名 `essencecut-studio` 同 Pages 連結保留唔改，免連結失效；內部檔名 `desktop/essencecut.py`、本機儲存 key 等相容識別保留。官方商標檢索未完成，唔係清權，冇申請商標/域名/社交。

> **v2.2.0 下一批**：名稱初步查冊（docs/名稱查冊.md；海外已有近似產品 Essence Cut AI，英文名有混淆風險，香港官方檢索要驗證碼未完成，唔扮清權、唔申請唔買域名）、CSP meta 加固＋自架安全標頭範例（docs/SECURITY_HEADERS.md，內嵌 script 仍要 unsafe-inline 誠實標示）、無障礙 WCAG 審核（docs/WCAG_AUDIT.md；橙掣對比 2.57→6.34:1、觸控目標 44px、prefers-reduced-motion、skip link）、粵語拼音搜尋逐字稿（唔分聲調都得）＋拼音字幕匯出（覆蓋率/未知字標示）、直播精華模式（章節/彈幕 CSV/JSON 標記匯入、高潮密度建議、三個直播預設）、封面變體批量（多標題×四構圖、安全區檢查、A/B 清單 CSV）、效能審核（檔案大小預算、零第三方請求、logo 用細圖示）、分享 SEO（og/twitter 卡、canonical、JSON-LD，分享圖用程式圖示唔用真人相）。三語 674 keys。冇廣告、MIT、只上 GitHub。
>
> **v2.1.0**：靜音與贅詞剪走建議（長靜音/嗯啊口頭禪/重複句逐項接受拒絕，唔自動刪內容，平滑 jump-cut，桌面渲染真剪走已接受範圍）、場景/鏡頭偵測（桌面 FFmpeg scene detect `--scene-detect`、WebApp 字幕間隔估算，切點標記可刪誤報）、講者分離引導（pyannote/WhisperX/sherpa-onnx 偵測同安裝引導 `--diarize-check`，唔自動下載大模型，講者標籤 RTTM/CSV/JSON 匯入、訪談按講者篩選、冇工具手動標）、一般模式瘦身（首屏五步唔變長，進階收起分組+功能搜尋+最近使用）、幫助中心（三語逐步指南+搜尋+長者大字）、錯誤復原（診斷報告一鍵複製剔 Key/電郵/電話/路徑、安全自動重試步驟、項目損壞修復建議）、字幕格式擴充（ASS/SSA/TTML/YouTube SBV 匯入匯出+樣式保留標示，桌面 `--subtitle-convert`，翻譯記憶本機學習匯出入）、安全私隱自查（CSP/權限/儲存/匯出剔除清單+依賴授權清單，唔扮正式審計）。桌面：`--scene-detect`、`--silence-detect`、`--diarize-check`、`--subtitle-convert --to ass|ttml|sbv`。冇廣告、MIT、只上 GitHub。

> **v2.0.0 下一批**：桌面伴隨打包（PyInstaller Mac/Windows/Linux 打包腳本+CI workflow artifact 附 SHA-256、一鍵安裝引導同 `--doctor` 偵測 FFmpeg/Whisper/Node、批量佇列狀態檔，唔出 Release、未真打包唔扮有安裝檔，見 docs/DESKTOP.md）、專業交接格式（EDL 匯出入往返含空格檔名、FCPXML/Premiere XML 子集、OTIO JSON，限制誠實標示）、原創轉場庫（淡化/滑動/縮放近似/模糊近似/圓形遮罩/抹入，桌面 xfade+acrossfade 真做）同逐段色彩（preset/曝光對比飽和白平衡、.cube LUT 匯入驗格式+桌面 lut3d）、綠幕色鍵（取樣顏色/容差/邊緣）同多層畫中畫（最多 6 層、順序、screen/multiply/overlay/softlight 混合）、速度曲線（慢動作/加速/定格、音高保持 atempo）同位置大小透明度關鍵幀、首次教學五步+合成範例項目一鍵載入+快捷鍵表、離線 PWA（狀態提示/快取版本/加入主畫面引導）、質素檢查總表（缺片/字幕覆核/私隱/授權/平台規格/響度/安全區/品牌紅黃綠+修復跳轉）。桌面：`--doctor`、`--export-format edl|otio|fcpxml|premiere`、`--import-edl`、`--queue-status`、`--package-plan`、`--lut-check`。冇廣告、MIT、只上 GitHub。
>
> **v1.9.0**：修 v1.8 限制（品牌標誌圖片真嵌入預覽/桌面渲染，位置/大小/透明度/安全區；音樂低能量近節拍 loop 點+每個 loop 邊界 acrossfade 真交叉，唔只淡頭尾；B-roll 影片起止/速度/靜音/畫中畫逐段同步核對）、字幕覆核工作台（信心/專名/經文/數字逐句標記、批量查找取代經文鎖定跳過、繁簡英對照、覆核完成率）、音訊修復 preset（響度 -14/-16/-23 LUFS、爆音/底噪/回音偵測建議、桌面 FFmpeg 高通/降噪/壓限/去混響風格鏈，WebApp 唔扮 AI 修復）、自動構圖推近（主體焦點關鍵幀、投影片 contain 保護、減少動畫靜態替代）、金句圖卡批量 ZIP（9:16/1:1/16:9、經文出處、品牌色/標誌、文字 fit 檢查）、平台規格核查（TikTok/Reels/Shorts/YouTube/Bilibili/小紅書，2026-12-20 標記來源，唔上載）、項目自動快照（保留數量/差異摘要/還原前自動備份/剔 Key）、大檔 proxy 引導+Timeline 虛擬化+縮圖快取上限+記憶體警告。桌面：`--quote-cards`、`--platform-check`、`--audio-repair`、`--loop-point`。冇廣告、MIT、只上 GitHub。
>
> **v1.8.0**：B-roll/配圖建議（逐段關鍵詞+插入點、自己上載或自帶免費素材 Key、逐條授權紀錄、PiP/全屏/側邊透明度，冇素材本機圖卡）、配樂情緒/BPM/節拍吸附/loop crossfade/ducking/音效標記、系列分集+排程 ICS 草稿、表現回饋 A/B 開頭（本機 CSV、配方套用要確認）、協作批註包+版本比較交接、無障礙 preset/口述影像稿/字幕朗讀/手語預留位誠實標示、品牌範本套件（原創教會/機構/個人、匯出入）、真樣本評估報告本機生成。桌面真渲染 B-roll+音樂+品牌片頭。唔自動上載、唔收集密碼、唔內置未授權素材/音樂。
>
> **v1.7.0**：一片多版批量佇列（多比例/解像度/時長/開頭、失敗重試、唔覆寫）、完整發布包 ZIP（封面最終尺寸+標題簡介 hashtag 章節字幕剪接清單 manifest，唔自動上載）、廣東話口語+書面雙字幕（逐句覆核、專名經文核對、詞彙表匯出入）、講道/教學/訪談結構模式、多機位切鏡建議（投影片保護、手動覆寫）、私隱版權掃描、個人配方本機學習、更快輸出研究（桌面佇列真輸出，唔扮 WebCodecs/ffmpeg.wasm）。詳見 CHANGELOG 同 docs/FAST_EXPORT_RESEARCH.md。
>
> 桌面批量：`python3 desktop/essencecut.py --project project.json --media-dir . --variants 9:16,16:9,1:1 --qualities 1080p,720p --variant-totals 60,30 --out-dir publish-variants`
> 發布包：`python3 desktop/essencecut.py --project project.json --media-dir . --publish-pack --out publish-pack.zip`


長片精華剪接台 · 多語多軌字幕 · 冇 Idea 救援站 · 一站式剪片（WebApp PWA + 桌面 CLI）
Long video to highlights · multi-track subtitles · No-Idea Rescue Station · all-in-one editor.
长片变精华 · 多语多轨字幕 · 没 Idea 救援站 · 一站式剪片。

## 點用 / How to use / 怎样用
1. 開 `index.html`（或部署後網址）。首次開啟需要網絡，之後 PWA 可離線。檔案只喺裝置處理，唔上傳。
2. 一般模式先入「冇 Idea 救援站」揀入口，或匯入影片/用示範項目。
3. 講要求、揀風格/格式、自定總時長+段數，撳「AI 搵精華」，套用候選。
4. 預覽後輸出 WebM（MP4 視瀏覽器）；桌面版出 MP4/MKV：
   `python3 desktop/essencecut.py --project project.json --media-dir . --out out.mp4`
   選項：`--soft-subs` `--loudnorm` `--denoise` `--dereverb` `--proxy 影片` `--sync-offset A B` `--export-xml fcpxml|premiere` `--qr 文字` `--batch 資料夾` `--watch 資料夾 --once`（autopilot 草稿）`--dry-run`。需要系統 FFmpeg（watch 草稿冇 ffprobe 都行，時長標未知）。
5. 繁/簡/英即時切換；一般/進階雙模式；長者/SEN/小朋友/教會模式。

## v1.5 長片精華剪接台（一般模式首要入口，五步一眼明）
1. **① 放片**：一段或多段長影片，可追加；逐條顯示時長/解像度/大小/總時長，失敗逐條標示。
2. **② 揀輸出**：總時長 30/60/90 秒、3/5 分鐘＋自訂；片段數量自訂；每段平均/最短/最長自動計並驗證總數吻合，唔合理即提示點改；直片 9:16／橫片 16:9／1:1／4:5；解像度顯示實際像素（720×1280、1080×1920、1280×720、1920×1080、1440p/4K 視裝置效能誠實標示）；fps、畫質/預計檔案大小。
3. **③ 重點字**：必有重點字／優先主題／避開字三欄（逗號/換行多個）；必有字優先保證入選，搵唔到列明缺失唔扮有；字幕重點字高亮可開關，燒入或匯出 SRT/VTT。
4. **④ AI 自動剪**：本機規則無 Key 照用（重點字、句子完整、情緒/資訊密度、靜音重複清理、跨片/時間分佈多樣性、避免重疊；每段顯示來源、起止、時長、分數拆解、入選理由、包含重點字，可換後備候選）。最多 5 個 BYOK AI 分工（精華挑選/字幕校對翻譯/標題重點字/節奏檢查/後備），本地免費優先，Key 只存裝置匯出剔除；雲端送出前預覽、只送逐字稿片段唔送原片（除非用戶明示）；多 AI 顯示共識/分歧同後備切換。
5. **⑤ Timeline 微調＋輸出**：順序預覽、拖拉或上下掣重排、trim 滑桿＋秒數、分割/刪除/複製/換候選、轉場、速度、音量、標題字卡、字幕同步編輯、undo/redo；手機/iPad 觸控可用。WebApp Canvas+MediaRecorder 按方向/解像度實際輸出（MP4/WebM 按瀏覽器誠實標示，失敗降級講明實際規格）；匯出項目 JSON（剔 Key）、SRT/VTT、剪接清單 CSV。
- 桌面 CLI 跨多片自動剪（每片同名 .srt 旁置字幕）：`python3 desktop/essencecut.py --essence a.mp4 b.mp4 --total-sec 60 --segments 5 --must 金句,信心 --priority 感恩 --avoid 廣告 --format 9:16 --quality 1080p --fps 30 --out essence.mp4 --project-out project.json`；FFmpeg concat 多段、精確解像度/fps/碼率、字幕重點字高亮燒入（ASS）或 `--soft-subs` 軟字幕。
- 冇逐字稿時唔扮準確字幕：貼稿/匯入字幕/瀏覽器語音辨識入口，均勻取樣誠實標示。

## v1.4 加強（MoneyPrinterTurbo 模式參考，借鑑唔抄碼）
- **冇片都出片（主題模式）**：輸入主題/關鍵詞→本機範本稿件草稿（BYOK 可改寫）→逐段素材關鍵詞（可改）→Pexels/Pixabay/Openverse 免費素材搜尋引導（自己下載或自己免費 Key，逐條核對授權，**唔內置共享 Key**）→配音計劃（Edge TTS 免費優先、廣東話聲線、語速/音色自訂、瀏覽器試聽）→字幕軌+配樂 ducking 預覽→套用到項目合成。桌面：`--topic 主題 --keywords 教會,敬拜 --out plan.md`。
- **批量生成變體**：同一主題批量唔同開頭/時長/格式/配音，任務佇列逐階段進度（稿/配音/素材/字幕/渲染），失敗逐條標示可重試；任務歷史本機。
- **一個設定檔**：設定匯入匯出 JSON + `config.toml`（剔除 Key，桌面 `--config` 載入）；桌面版零安裝便攜（`--portable`），WebApp 開網址即用。
- **素材匹配/字幕樣式**：順序/隨機匹配、裁切填滿/留邊、片段速度轉場；字幕樣式預設六款（長者/SEN/教會）；配樂音量 ducking 預覽。
- **代理引導**：素材下載慢時桌面 `--proxy-url`（密碼唔儲存唔顯示）；WebApp 用瀏覽器網絡設定。
- **冇廣告定案**：全版本冇廣告、冇付費牆，免費任何人可用（v1.3.1 已移除示範位/開關，v1.4 再掃清文案）。

## v1.3 加強
- **一句要求剪輯（Prompt-first）**：打一句講明段數/每段秒數/總時長/受眾（青少年/長者/教會）/情緒（感動/搞笑）/格式（直橫），本機規則解析成參數預覽可改，套用到精華設定；唔使 Key，BYOK 可選。
- **粵語拼音字幕軌（Jyutping）**：本機常用字字典（958 字＋詞彙表處理破音字）由現有字幕軌生成學習軌，原文＋拼音一齊顯示；查唔到標「?」唔亂估，覆蓋率如實顯示。差異化功能，教學前請校對多音字。
- **發布排程日曆（草稿）**：系列集數排日期時間、逐集發布包清單、匯出 ICS；唔自動公開上載，逐次批准先發布。
- **表現分析（本機）**：匯入 CSV/手動輸入（集數/標題/觀看/讚/留言/開頭類型/長度），分析邊種開頭同長度表現好，畀配方建議；唔上傳，樣本細唔保證。
- **一片變圖文**：金句圖卡 Canvas 多尺寸（1:1/9:16/16:9 PNG 下載）、帖文文案三語生成（簡體基本轉換要校對）、圖文包清單。
- **類型預設擴充**：講道/教學/訪問/產品/家庭/會議/遊戲/直播精華八類，各有策略參數一鍵套用。
- **連結匯入引導**：貼連結辨識平台＋版權警告＋只下載自己有權內容嘅步驟；唔繞過限制，唔假裝直抓。
- **桌面監察資料夾（Autopilot 草稿）**：`--watch 資料夾` 輪詢，新片出精華草稿報告 JSON/MD，`--once` 單次掃描；唔自動發布。
- **配音翻譯引導**：供應商清單免費本地優先（本地 TTS/本地 LLM 翻譯誠實標能力）、聲音授權同意警告、粵/普/英三版流程、mock 測試；唔假裝克隆聲。
- **長片效能**：3 小時切段分析計劃（每段 10 分鐘）、暫停/續跑狀態存本機、記憶體提示；字幕重點詞 emoji 可開關（SEN/教會/小朋友預設關）。
- **團隊交接包**：項目＋配方＋詞庫打包 JSON，剔除 Key/PIN 並驗證乾淨，匯入還原。

## v1.2 加強
- **匯入多條影片**：一次多選/拖放多檔/逐次追加，音訊/圖片/字幕混合；媒體庫縮圖/時長/大小/格式/總計、排序/拖動/移除/重複提示；三種用法大卡（合併剪精華／每條各剪一集集數可改／跨片抽精華標來源）；大檔逐條進度、失敗逐條標示、唔支援格式誠實提示轉檔。
- **可靠輸出**：MediaRecorder 格式實測（MP4/WebM 誠實選擇）、失敗自動降解像度重試、IndexedDB 自動保存離線還原。
- **廣東話準確**：詞庫校正預覽、逐句一撳換講者、經文/專名核對清單、翻譯連接測試（mock+真連接，失敗保留原文）。
- **多機位**：波形對齊估計偏移（可手動微調）、主畫面/投影片切換、Proxy 低清預覽（桌面 `--proxy`）。
- **專業交接**：FCPXML/Premiere XML 子集（誠實標）、QR 連結卡本機生成、AES-GCM 加密備份（密碼自定唔儲存）。
- **AI 生圖插入**：BYOK 直連（本地優先），CORS/失敗降級本機圖卡；**音訊修復**桌面真做（降噪/去回音設定/音量一致/音樂 sidechain ducking），WebApp 設定預覽。
- **稿件參考剪輯+亂講救援**：貼稿/匯入 TXT·MD·DOCX/語音大意，口語↔書面模糊對齊信心顯示；跟稿剪/跟稿排次序/稿做參考三模式；左稿右片對照、缺句標示補錄；「我有 script 但講到亂晒」一鍵按稿重排、逐句最佳 take、清 false start/重複/口頭禪/長停頓、覆蓋率報告、缺句提詞器只重錄嗰句；稿做字幕底稿。
- **範本+表現記錄**：講道/教學/產品/家庭/會議結構+封面範本；表現手動記錄本機學習建議，唔上傳。
- **市面參考批**：逐字稿剪輯（刪句同步刪畫面、可還原）、吸引力分數拆解（估計唔保證爆紅，教會/教學可改清晰度分數）、我的配方 Recipes、自動縮放（SEN/減少動畫自動關）、提詞器錄影、字幕動態模板、壞鏡頭偵測清單。借鑑模式唔抄品牌/模板素材。

## 誠實界線
- 無 Key 本機規則搵精華/出 idea，唔假裝真 AI 生片。
- v1.1 三功能：人臉追蹤（瀏覽器 FaceDetector 有先自動，只偵測位置唔識別身份/唔存模板，冇就手動焦點；桌面 CLI 讀焦點關鍵幀 crop 跟隨）；本機語音辨識（瀏覽器 SpeechRecognition 廣東話優先，有先用；桌面 `--transcribe` 本地 Whisper 類，冇工具畀安裝引導，唔內置模型、唔上傳，真質素未驗）；節拍切鏡（WebAudio/CLI `--beats` 能量峰值，BPM 係估計，切點吸附可手動移）。
- 集數由用家決定：一般模式大卡揀 1–30 集（唔預設逼 6 集），每集時長/段數自定。名稱定案「精剪工坊 CantonReel Studio」（原名 EssenceCut Studio，Kenny 2026-12-20 改名拍板；正式商標/域名/社交官方檢索未完成，唔註冊）。
- AI Agent 最多 5 個自帶 Key（本地/免費優先），只存裝置，匯出剔除，費用自付。
- 冇廣告版、免費開源、任何人都可以用全部功能：唔賣廣告、冇廣告位、冇付費牆，教會模式一樣冇廣告。本項目以 MIT License 開源（見 LICENSE 檔），免費任何人可用、可用於任何用途，保留版權聲明即可。
- 本機功能唔設分鐘上限；長片效能視裝置，桌面版適合長片批量。

## 測試
`node tests/test_core.js` · `python3 -m unittest tests.test_cli` · `python3 scripts/automate.py`
