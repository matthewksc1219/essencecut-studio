# 精剪工坊 EssenceCut Studio v1.2.0

長片變精華 · 多語多軌字幕 · 冇 Idea 救援站 · 一站式剪片（WebApp PWA + 桌面 CLI）
Long video to highlights · multi-track subtitles · No-Idea Rescue Station · all-in-one editor.
长片变精华 · 多语多轨字幕 · 没 Idea 救援站 · 一站式剪片。

## 點用 / How to use / 怎样用
1. 開 `index.html`（或部署後網址）。首次開啟需要網絡，之後 PWA 可離線。檔案只喺裝置處理，唔上傳。
2. 一般模式先入「冇 Idea 救援站」揀入口，或匯入影片/用示範項目。
3. 講要求、揀風格/格式、自定總時長+段數，撳「AI 搵精華」，套用候選。
4. 預覽後輸出 WebM（MP4 視瀏覽器）；桌面版出 MP4/MKV：
   `python3 desktop/essencecut.py --project project.json --media-dir . --out out.mp4`
   選項：`--soft-subs` `--loudnorm` `--denoise` `--dereverb` `--proxy 影片` `--sync-offset A B` `--export-xml fcpxml|premiere` `--qr 文字` `--batch 資料夾` `--dry-run`。需要系統 FFmpeg。
5. 繁/簡/英即時切換；一般/進階雙模式；長者/SEN/小朋友/教會模式。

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
- 集數由用家決定：一般模式大卡揀 1–30 集（唔預設逼 6 集），每集時長/段數自定。名稱定案「精剪工坊 EssenceCut Studio」（Kenny 2026-12-19 拍板；正式商標/域名/社交仍未查，公開前必須查，唔註冊）。
- AI Agent 最多 5 個自帶 Key（本地/免費優先），只存裝置，匯出剔除，費用自付。
- 免費版廣告示範位（未接真廣告）；教會模式永不賣廣告。未公開、未收款。
- 本機功能唔設分鐘上限；長片效能視裝置，桌面版適合長片批量。

## 測試
`node tests/test_core.js` · `python3 -m unittest tests.test_cli` · `python3 scripts/automate.py`
