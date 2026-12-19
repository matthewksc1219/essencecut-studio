/* EssenceCut Studio i18n — zh-Hant (default, HK wording) / zh-Hans / en */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.EssenceI18n = factory(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const T = {
'zh-Hant': { appName:'精剪工坊', tagline:'長片變精華 · 多語字幕 · 一站式剪片', general:'一般模式', advanced:'進階模式',
 step1:'第 1 步：揀片', step2:'第 2 步：講要求、揀風格格式', step3:'第 3 步：一鍵精華、預覽、輸出',
 importMedia:'匯入影片／音訊／圖片', importHint:'檔案只喺你部裝置處理，唔會上傳。首次開啟需要網絡，之後可離線用。',
 demo:'用示範項目試玩', mediaLib:'媒體庫', timeline:'時間軸', preview:'預覽', play:'播放', pause:'暫停',
 requirement:'你想要點剪？（例如：剪成 60 秒精華，保留金句，唔要寒暄）', targetSec:'目標長度（秒）',
 keepKw:'保留關鍵字／人物／金句（逗號分隔）', avoidKw:'唔要嘅內容（逗號分隔）', purpose:'用途', platform:'平台', format:'格式', quality:'解像度', style:'風格',
 aiPick:'AI 搵精華', aiPicking:'分析緊…', highlights:'精華候選片段', applyAll:'一鍵套用全部', applySel:'套用已剔選',
 score:'分數', noMedia:'未有媒體，先匯入影片或用示範項目。', noHighlights:'未有候選，先撳「AI 搵精華」。',
 transcript:'逐字稿／字幕文字', transcriptHint:'貼上逐字稿（可加 [01:23] 時間）或匯入 SRT/VTT/ASS，AI 評分會更準。本工具唔會假裝做到語音辨識。',
 importSub:'匯入字幕檔', genSubFromTranscript:'由逐字稿生成字幕軌', speechRec:'語音輸入（瀏覽器支援先有）',
 subtitles:'字幕軌（可多條同時顯示）', addSubTrack:'加字幕軌', subLang:'語言', show:'顯示', karaoke:'逐字高亮',
 export:'輸出', exportVideo:'輸出影片（WebM）', exportNote:'WebApp 用瀏覽器即時渲染 WebM；MP4 視瀏覽器支援，桌面程式版可穩定出 MP4/MKV。',
 exportSrt:'匯出字幕', exportEdl:'匯出剪輯清單 EDL', exportCover:'匯出封面圖', exportPack:'發布包（標題／說明／Hashtag）',
 exportProject:'匯出項目 JSON', importProject:'匯入項目', saveNote:'項目自動保存喺呢部裝置（唔包 Key）。',
 insertGen:'AI 生成插入片段', insertPrompt:'描述想要嘅插入片段（例如：數據卡顯示「增長 30%」）', genCard:'本機生成動態圖卡', genPromptCopy:'生成提示詞（複製去外部 AI）',
 agents:'AI Agent（最多 5 個，自帶 Key）', agentsHint:'免費優先、本地優先。Key 只存呢部裝置，絕不上傳後端，匯出項目自動剔除，費用自付。無 Key 本機核心照用。',
 addAgent:'加 Agent', testConn:'測試連線', translate:'翻譯字幕軌', translateNote:'無 Key 時保留原文並標示「待翻譯」，唔會填假翻譯。',
 undo:'復原', redo:'重做', split:'分割', duplicate:'複製', del:'刪除', moveL:'左移', moveR:'右移',
 speed:'速度', volume:'音量', mute:'靜音', fadeIn:'淡入（秒）', fadeOut:'淡出（秒）', inPoint:'入點', outPoint:'出點',
 filter:'濾鏡', brightness:'亮度', contrast:'對比', saturate:'飽和', transition:'轉場', fitMode:'畫面填充', fitCover:'裁切填滿', fitBlur:'留邊模糊背景',
 titleCard:'標題卡文字', endCard:'片尾卡文字', watermark:'水印文字', music:'背景音樂', ducking:'自動壓低音樂（ducking）',
 persona:'使用者', child:'小朋友（家長陪同）', teen:'青少年', adult:'成年人', elder:'長者特大字', sen:'SEN 低刺激',
 highContrast:'高對比', reduceMotion:'減少動畫', focusMode:'專注模式', readAloud:'朗讀', churchMode:'教會模式（永不賣廣告）',
 adDemo:'廣告示範位（未接真廣告）', adOff:'付費去廣告（示範開關）', close:'關閉',
 styles:{'fresh-teach':'清新教學','church':'教會敬拜／講道精華','vlog':'Vlog','promo':'商業宣傳','news':'新聞資訊','anime':'動漫字幕','cinema':'電影感','elder':'長者大字'},
 platforms:{shorts:'YouTube Shorts',reels:'IG Reels',tiktok:'TikTok',youtube:'YouTube',igpost:'IG 帖文',church:'教會投影',teach:'教學',square:'方形帖文'},
 purposes:{share:'社交分享',teach:'教學',church:'教會',promo:'宣傳',family:'家庭留念',news:'資訊'},
 trackMain:'主影片軌', trackOverlay:'覆蓋／AI 插入軌', trackText:'文字／貼圖軌', trackMusic:'音樂／旁白軌',
 rendering:'渲染緊…', done:'完成', failed:'失敗', honestAsr:'瀏覽器唔支援語音辨識，已標示；請貼逐字稿或匯入字幕。',
 localFirst:'本地優先（完全本機、唔上傳）', freeFirst:'免費額度優先（唔綁卡）', paidOptional:'付費可選（明示收費）',
 cueStart:'開始', cueEnd:'結束', cueText:'字幕文字', addCue:'加一句', mergeNext:'同下一句合併', splitCue:'分割呢句',
 subSize:'字體大小', subColor:'字色', subPos:'位置', posBottom:'底部', posMiddle:'中間', posTop:'頂部', safeArea:'安全區',
 projectTitle:'項目名稱', untitled:'未命名精華短片', insertAt:'插入位置', endOfTimeline:'時間軸尾', afterSelected:'已選片段之後' },
'zh-Hans': { appName:'精剪工坊', tagline:'长片变精华 · 多语字幕 · 一站式剪片', general:'一般模式', advanced:'进阶模式',
 step1:'第 1 步：选片', step2:'第 2 步：讲要求、选风格格式', step3:'第 3 步：一键精华、预览、输出',
 importMedia:'导入影片／音频／图片', importHint:'文件只在这台设备处理，不会上传。首次打开需要网络，之后可离线用。',
 demo:'用示范项目试玩', mediaLib:'媒体库', timeline:'时间轴', preview:'预览', play:'播放', pause:'暂停',
 requirement:'你想怎样剪？（例如：剪成 60 秒精华，保留金句，不要寒暄）', targetSec:'目标长度（秒）',
 keepKw:'保留关键字／人物／金句（逗号分隔）', avoidKw:'不要的内容（逗号分隔）', purpose:'用途', platform:'平台', format:'格式', quality:'分辨率', style:'风格',
 aiPick:'AI 找精华', aiPicking:'分析中…', highlights:'精华候选片段', applyAll:'一键套用全部', applySel:'套用已勾选',
 score:'分数', noMedia:'还没有媒体，先导入影片或用示范项目。', noHighlights:'还没有候选，先按「AI 找精华」。',
 transcript:'逐字稿／字幕文字', transcriptHint:'贴上逐字稿（可加 [01:23] 时间）或导入 SRT/VTT/ASS，AI 评分会更准。本工具不会假装做到语音识别。',
 importSub:'导入字幕档', genSubFromTranscript:'由逐字稿生成字幕轨', speechRec:'语音输入（浏览器支持才有）',
 subtitles:'字幕轨（可多条同时显示）', addSubTrack:'加字幕轨', subLang:'语言', show:'显示', karaoke:'逐字高亮',
 export:'输出', exportVideo:'输出影片（WebM）', exportNote:'WebApp 用浏览器即时渲染 WebM；MP4 视浏览器支持，桌面程式版可稳定出 MP4/MKV。',
 exportSrt:'导出字幕', exportEdl:'导出剪辑清单 EDL', exportCover:'导出封面图', exportPack:'发布包（标题／说明／Hashtag）',
 exportProject:'导出项目 JSON', importProject:'导入项目', saveNote:'项目自动保存在这台设备（不含 Key）。',
 insertGen:'AI 生成插入片段', insertPrompt:'描述想要的插入片段（例如：数据卡显示「增长 30%」）', genCard:'本机生成动态图卡', genPromptCopy:'生成提示词（复制去外部 AI）',
 agents:'AI Agent（最多 5 个，自带 Key）', agentsHint:'免费优先、本地优先。Key 只存这台设备，绝不上传后端，导出项目自动剔除，费用自付。无 Key 本机核心照用。',
 addAgent:'加 Agent', testConn:'测试连线', translate:'翻译字幕轨', translateNote:'无 Key 时保留原文并标示「待翻译」，不会填假翻译。',
 undo:'复原', redo:'重做', split:'分割', duplicate:'复制', del:'删除', moveL:'左移', moveR:'右移',
 speed:'速度', volume:'音量', mute:'静音', fadeIn:'淡入（秒）', fadeOut:'淡出（秒）', inPoint:'入点', outPoint:'出点',
 filter:'滤镜', brightness:'亮度', contrast:'对比', saturate:'饱和', transition:'转场', fitMode:'画面填充', fitCover:'裁切填满', fitBlur:'留边模糊背景',
 titleCard:'标题卡文字', endCard:'片尾卡文字', watermark:'水印文字', music:'背景音乐', ducking:'自动压低音乐（ducking）',
 persona:'使用者', child:'小朋友（家长陪同）', teen:'青少年', adult:'成年人', elder:'长者特大字', sen:'SEN 低刺激',
 highContrast:'高对比', reduceMotion:'减少动画', focusMode:'专注模式', readAloud:'朗读', churchMode:'教会模式（永不卖广告）',
 adDemo:'广告示范位（未接真广告）', adOff:'付费去广告（示范开关）', close:'关闭',
 styles:{'fresh-teach':'清新教学','church':'教会敬拜／讲道精华','vlog':'Vlog','promo':'商业宣传','news':'新闻资讯','anime':'动漫字幕','cinema':'电影感','elder':'长者大字'},
 platforms:{shorts:'YouTube Shorts',reels:'IG Reels',tiktok:'TikTok',youtube:'YouTube',igpost:'IG 帖文',church:'教会投影',teach:'教学',square:'方形帖文'},
 purposes:{share:'社交分享',teach:'教学',church:'教会',promo:'宣传',family:'家庭留念',news:'资讯'},
 trackMain:'主影片轨', trackOverlay:'覆盖／AI 插入轨', trackText:'文字／贴图轨', trackMusic:'音乐／旁白轨',
 rendering:'渲染中…', done:'完成', failed:'失败', honestAsr:'浏览器不支持语音识别，已标示；请贴逐字稿或导入字幕。',
 localFirst:'本地优先（完全本机、不上传）', freeFirst:'免费额度优先（不绑卡）', paidOptional:'付费可选（明示收费）',
 cueStart:'开始', cueEnd:'结束', cueText:'字幕文字', addCue:'加一句', mergeNext:'与下一句合并', splitCue:'分割这句',
 subSize:'字体大小', subColor:'字色', subPos:'位置', posBottom:'底部', posMiddle:'中间', posTop:'顶部', safeArea:'安全区',
 projectTitle:'项目名称', untitled:'未命名精华短片', insertAt:'插入位置', endOfTimeline:'时间轴尾', afterSelected:'已选片段之后' },
'en': { appName:'EssenceCut Studio', tagline:'Long video to highlights · Multi-track subtitles · All-in-one editor', general:'Simple mode', advanced:'Pro mode',
 step1:'Step 1: Pick your video', step2:'Step 2: Describe it, choose style & format', step3:'Step 3: One-tap highlights, preview, export',
 importMedia:'Import video / audio / images', importHint:'Files stay on this device and are never uploaded. First open needs network; then it works offline.',
 demo:'Try the demo project', mediaLib:'Media library', timeline:'Timeline', preview:'Preview', play:'Play', pause:'Pause',
 requirement:'How should it be cut? (e.g. 60-second highlight, keep the key quotes, drop small talk)', targetSec:'Target length (sec)',
 keepKw:'Keep keywords / people / quotes (comma separated)', avoidKw:'Exclude (comma separated)', purpose:'Purpose', platform:'Platform', format:'Format', quality:'Resolution', style:'Style',
 aiPick:'AI find highlights', aiPicking:'Analysing…', highlights:'Highlight candidates', applyAll:'Apply all', applySel:'Apply ticked',
 score:'Score', noMedia:'No media yet. Import a video or try the demo.', noHighlights:'No candidates yet. Tap “AI find highlights”.',
 transcript:'Transcript / subtitle text', transcriptHint:'Paste a transcript (optional [01:23] times) or import SRT/VTT/ASS for better scoring. We never fake speech recognition.',
 importSub:'Import subtitle file', genSubFromTranscript:'Create subtitle track from transcript', speechRec:'Voice input (if browser supports it)',
 subtitles:'Subtitle tracks (several can show at once)', addSubTrack:'Add subtitle track', subLang:'Language', show:'Show', karaoke:'Word highlight',
 export:'Export', exportVideo:'Export video (WebM)', exportNote:'The WebApp renders WebM in your browser; MP4 depends on browser support. The desktop app exports MP4/MKV reliably.',
 exportSrt:'Export subtitles', exportEdl:'Export edit list (EDL)', exportCover:'Export cover image', exportPack:'Publish pack (title / description / hashtags)',
 exportProject:'Export project JSON', importProject:'Import project', saveNote:'Project auto-saves on this device (keys excluded).',
 insertGen:'AI insert clip', insertPrompt:'Describe the insert (e.g. data card showing “+30% growth”)', genCard:'Generate animated card locally', genPromptCopy:'Build prompt (copy to external AI)',
 agents:'AI Agents (max 5, bring your own key)', agentsHint:'Free-first and local-first. Keys stay on this device, never uploaded, stripped from exports; usage fees are yours. Core features work without a key.',
 addAgent:'Add agent', testConn:'Test connection', translate:'Translate subtitle track', translateNote:'Without a key the original text is kept and marked “to translate” — never fake translations.',
 undo:'Undo', redo:'Redo', split:'Split', duplicate:'Duplicate', del:'Delete', moveL:'Move left', moveR:'Move right',
 speed:'Speed', volume:'Volume', mute:'Mute', fadeIn:'Fade in (sec)', fadeOut:'Fade out (sec)', inPoint:'In point', outPoint:'Out point',
 filter:'Filter', brightness:'Brightness', contrast:'Contrast', saturate:'Saturation', transition:'Transition', fitMode:'Frame fit', fitCover:'Crop to fill', fitBlur:'Blurred background bars',
 titleCard:'Title card text', endCard:'End card text', watermark:'Watermark text', music:'Background music', ducking:'Auto-duck music',
 persona:'User type', child:'Child (with a parent)', teen:'Teen', adult:'Adult', elder:'Elder extra-large text', sen:'SEN low-stimulation',
 highContrast:'High contrast', reduceMotion:'Reduce motion', focusMode:'Focus mode', readAloud:'Read aloud', churchMode:'Church mode (never any ads)',
 adDemo:'Ad demo slot (no real ads connected)', adOff:'Paid ad-free (demo switch)', close:'Close',
 styles:{'fresh-teach':'Fresh teaching','church':'Church worship / sermon','vlog':'Vlog','promo':'Promo','news':'News','anime':'Anime captions','cinema':'Cinematic','elder':'Elder large text'},
 platforms:{shorts:'YouTube Shorts',reels:'IG Reels',tiktok:'TikTok',youtube:'YouTube',igpost:'IG post',church:'Church projection',teach:'Teaching',square:'Square post'},
 purposes:{share:'Social sharing',teach:'Teaching',church:'Church',promo:'Promotion',family:'Family keepsake',news:'Information'},
 trackMain:'Main video track', trackOverlay:'Overlay / AI insert track', trackText:'Text / sticker track', trackMusic:'Music / voice track',
 rendering:'Rendering…', done:'Done', failed:'Failed', honestAsr:'This browser has no speech recognition; paste a transcript or import subtitles instead.',
 localFirst:'Local-first (fully on-device, no upload)', freeFirst:'Free quota first (no card)', paidOptional:'Paid optional (fees stated)',
 cueStart:'Start', cueEnd:'End', cueText:'Caption text', addCue:'Add cue', mergeNext:'Merge with next', splitCue:'Split this cue',
 subSize:'Font size', subColor:'Text colour', subPos:'Position', posBottom:'Bottom', posMiddle:'Middle', posTop:'Top', safeArea:'Safe area',
 projectTitle:'Project title', untitled:'Untitled highlight', insertAt:'Insert at', endOfTimeline:'End of timeline', afterSelected:'After selected clip' }
};

Object.assign(T['zh-Hant'],{rescue:'冇 Idea 救援站',rescueHint:'人手剪輯最怕冇 idea — 由呢度開始，唔使一入嚟就揀參數。',entryNone:'完全冇 idea，畀靈感我',entrySome:'有少少想法，未完整',entryMaterial:'有素材，唔知點剪',angles:'剪輯角度卡（10 個）',genAngles:'由素材生 10 個角度',drawCards:'靈感抽卡',redraw:'再抽（保留已鎖定）',coach:'創意教練追問',coachNext:'下一題',coachDone:'整理成想法卡',hookRescue:'開頭救援 Hook',structures:'結構範本庫',ideaLib:'想法庫',saveIdea:'保存想法',series:'一週短片日曆草稿',tools:'進階工具：多版／清理／檢查／品牌／私隱',multiVer:'一片多版',cleanup:'智能清理清單',readability:'字幕可讀性檢查',brandKit:'品牌套件',privacy:'私隱遮蔽',snapshots:'版本快照',glossary:'專有名詞校正表',scene:'場景模式',previewQ:'預覽畫質',renderQueue:'渲染佇列',apply:'套用',daily:'每日一題'});
Object.assign(T['zh-Hans'],{rescue:'没 Idea 救援站',rescueHint:'人手剪辑最怕没 idea — 由这里开始，不用一进来就选参数。',entryNone:'完全没 idea，给我灵感',entrySome:'有一点想法，未完整',entryMaterial:'有素材，不知怎样剪',angles:'剪辑角度卡（10 个）',genAngles:'由素材生 10 个角度',drawCards:'灵感抽卡',redraw:'再抽（保留已锁定）',coach:'创意教练追问',coachNext:'下一题',coachDone:'整理成想法卡',hookRescue:'开头救援 Hook',structures:'结构范本库',ideaLib:'想法库',saveIdea:'保存想法',series:'一周短片日历草稿',tools:'进阶工具：多版／清理／检查／品牌／隐私',multiVer:'一片多版',cleanup:'智能清理清单',readability:'字幕可读性检查',brandKit:'品牌套件',privacy:'隐私遮蔽',snapshots:'版本快照',glossary:'专有名词校正表',scene:'场景模式',previewQ:'预览画质',renderQueue:'渲染队列',apply:'套用',daily:'每日一题'});
Object.assign(T['en'],{rescue:'No-Idea Rescue Station',rescueHint:'The hardest part of editing is having no idea — start here, not with parameters.',entryNone:'No idea at all — inspire me',entrySome:'A rough idea, not complete',entryMaterial:'I have footage, unsure how to cut',angles:'Edit angle cards (10)',genAngles:'Generate 10 angles from footage',drawCards:'Inspiration cards',redraw:'Redraw (keep locked)',coach:'Creative coach',coachNext:'Next question',coachDone:'Make idea card',hookRescue:'Hook rescue',structures:'Structure templates',ideaLib:'Idea library',saveIdea:'Save idea',series:'One-week shorts calendar draft',tools:'Pro tools: versions / cleanup / checks / brand / privacy',multiVer:'One video, many versions',cleanup:'Smart cleanup list',readability:'Caption readability check',brandKit:'Brand kit',privacy:'Privacy masking',snapshots:'Version snapshots',glossary:'Glossary correction',scene:'Scene mode',previewQ:'Preview quality',renderQueue:'Render queue',apply:'Apply',daily:'Daily prompt'});


Object.assign(T['zh-Hant'],{health:'素材健檢',threeLen:'一內容三長度',rhythm:'節奏／留人檢查',audience:'受眾預覽',broll:'B-roll 建議清單',repurpose:'一片變多內容',handover:'專業交接匯出',learn:'邊剪邊學',interactive:'互動卡',langLearn:'語言學習模式',licence:'授權記錄庫',estimate:'渲染估算'});
Object.assign(T['zh-Hans'],{health:'素材健检',threeLen:'一内容三长度',rhythm:'节奏／留人检查',audience:'受众预览',broll:'B-roll 建议清单',repurpose:'一片变多内容',handover:'专业交接导出',learn:'边剪边学',interactive:'互动卡',langLearn:'语言学习模式',licence:'授权记录库',estimate:'渲染估算'});
Object.assign(T['en'],{health:'Media health check',threeLen:'One content, three lengths',rhythm:'Pacing / retention check',audience:'Audience preview',broll:'B-roll suggestions',repurpose:'One clip, many contents',handover:'Pro handover export',learn:'Learn while editing',interactive:'Interactive card',langLearn:'Language learning mode',licence:'Licence log',estimate:'Render estimate'});


Object.assign(T['zh-Hant'],{duration:'自定總時長',segments:'段數',segAuto:'自動（AI 建議）',perSeg:'平均每段',allocate:'按時長＋段數分配',tolerance:'誤差容忍',minSeg:'每段最短（秒）',maxSeg:'每段最長（秒）'});
Object.assign(T['zh-Hans'],{duration:'自定总时长',segments:'段数',segAuto:'自动（AI 建议）',perSeg:'平均每段',allocate:'按时长＋段数分配',tolerance:'误差容忍',minSeg:'每段最短（秒）',maxSeg:'每段最长（秒）'});
Object.assign(T['en'],{duration:'Custom total duration',segments:'Segments',segAuto:'Auto (AI suggests)',perSeg:'Average per segment',allocate:'Allocate by duration + segments',tolerance:'Tolerance',minSeg:'Min per segment (sec)',maxSeg:'Max per segment (sec)'});


Object.assign(T['zh-Hant'],{bilingual:'雙語並排編輯',speakers:'講者標籤',summary:'AI 摘要／章節',batchQ:'批量佇列（套範本）',voiceover:'AI 配音／旁白',noMinuteLimit:'本機功能唔設分鐘上限（裝置效能限制如實）'});
Object.assign(T['zh-Hans'],{bilingual:'双语并排编辑',speakers:'讲者标签',summary:'AI 摘要／章节',batchQ:'批量队列（套范本）',voiceover:'AI 配音／旁白',noMinuteLimit:'本机功能不设分钟上限（装置效能限制如实）'});
Object.assign(T['en'],{bilingual:'Bilingual side-by-side editing',speakers:'Speaker labels',summary:'AI summary / chapters',batchQ:'Batch queue (apply template)',voiceover:'AI voiceover',noMinuteLimit:'No minute cap on local features (device limits apply)'});


Object.assign(T['zh-Hant'],{seriesMode:'系列分集模式',episodes:'集數',perEp:'每集',splitEps:'一鍵分集',epName:'集名'});
Object.assign(T['zh-Hans'],{seriesMode:'系列分集模式',episodes:'集数',perEp:'每集',splitEps:'一键分集',epName:'集名'});
Object.assign(T['en'],{seriesMode:'Series episodes mode',episodes:'Episodes',perEp:'Per episode',splitEps:'Split into episodes',epName:'Episode title'});

Object.assign(T['zh-Hant'],{v11:'智能加強：人臉追蹤／本機語音辨識／節拍切鏡',faceTrack:'人臉自動追蹤',faceHint:'只偵測位置跟隨裁切，唔識別身份、唔儲存臉部模板。瀏覽器有 FaceDetector 先自動，冇就手動焦點。',faceRun:'開始追蹤主臉',faceMode:'主臉選擇',faceLargest:'最大張臉',faceNearest:'跟住上一位置',asrLocal:'本機語音辨識',asrHint:'瀏覽器支援先即時辨識（廣東話優先）；冇就用桌面版本地 Whisper，唔上傳、唔假裝內置模型。',asrRun:'開始辨識做字幕草稿',beatCut:'音樂節拍切鏡',beatHint:'分析音樂節拍（BPM 係估計），切點吸附節拍，可手動再移。',beatRun:'偵測節拍',beatEvery:'每幾拍切一次',beatApply:'切點吸附節拍',chooseEps:'你想剪幾多集？自己決定',chooseEpsHint:'1 集都得，最多 30 集；每集時長同段數自己定，唔預設逼你分 6 集。',epCustom:'自訂集數',needEpCount:'請先揀集數（1–30）',selfTrial:'自己先試'});
Object.assign(T['zh-Hans'],{v11:'智能加强：人脸追踪／本机语音辨识／节拍切镜',faceTrack:'人脸自动追踪',faceHint:'只侦测位置跟随裁切，不识别身份、不储存脸部模板。浏览器有 FaceDetector 才自动，没有就手动焦点。',faceRun:'开始追踪主脸',faceMode:'主脸选择',faceLargest:'最大张脸',faceNearest:'跟住上一位置',asrLocal:'本机语音辨识',asrHint:'浏览器支援才即时辨识（广东话优先）；没有就用桌面版本地 Whisper，不上传、不假装内置模型。',asrRun:'开始辨识做字幕草稿',beatCut:'音乐节拍切镜',beatHint:'分析音乐节拍（BPM 是估计），切点吸附节拍，可手动再移。',beatRun:'侦测节拍',beatEvery:'每几拍切一次',beatApply:'切点吸附节拍',chooseEps:'你想剪多少集？自己决定',chooseEpsHint:'1 集也可以，最多 30 集；每集时长和段数自己定，不预设逼你分 6 集。',epCustom:'自订集数',needEpCount:'请先选集数（1–30）',selfTrial:'自己先试'});
Object.assign(T['en'],{v11:'Smart boost: face tracking / local speech / beat cutting',faceTrack:'Face auto-tracking',faceHint:'Detects position only to follow the crop. No identity recognition, no face template stored. Uses FaceDetector when available, else manual focus.',faceRun:'Track main face',faceMode:'Main face',faceLargest:'Largest face',faceNearest:'Follow previous position',asrLocal:'Local speech recognition',asrHint:'Live recognition when the browser supports it (Cantonese first); otherwise desktop local Whisper. No upload, no fake bundled model.',asrRun:'Recognise into caption draft',beatCut:'Music beat cutting',beatHint:'Analyse beats (BPM is an estimate); cuts snap to beats and stay manually adjustable.',beatRun:'Detect beats',beatEvery:'Cut every N beats',beatApply:'Snap cuts to beats',chooseEps:'How many episodes? You decide',chooseEpsHint:'From 1 to 30 episodes; per-episode length and segments are yours. No forced 6-episode default.',epCustom:'Custom episodes',needEpCount:'Choose episode count first (1–30)',selfTrial:'Try it yourself first'});

Object.assign(T['zh-Hant'],{v12:'v1.2 加強：可靠輸出／多片匯入／多機位／專業交接',multiImport:'匯入多條影片',multiHint:'可一次揀多條影片，連音訊／圖片／字幕混合匯入；拖放多檔或逐次追加都得。手機相簿可多選。檔案只喺裝置處理。',mergeOne:'① 合併成一條再剪精華',eachEp:'② 每條各剪一集',crossPick:'③ 跨多條片抽精華砌一條',dupWarn:'重複檔案提示',sortBy:'排序',totalMedia:'媒體總計',reliability:'可靠輸出',exportFmt:'輸出格式（瀏覽器實測）',autosaveNote:'項目自動保存（IndexedDB＋本機），離線重開自動還原；大檔逐條載入，失敗逐條標示唔停晒。',glossaryPreview:'詞庫校正預覽',speakerCycle:'逐句換講者',verifyList:'經文／專名核對清單',translateTest:'翻譯連接測試',multicam:'多機位同步',syncOffset:'波形對齊估計偏移',proxyMode:'Proxy 低清預覽',handoverXml:'FCPXML／Premiere XML（子集）',qrCard:'QR 連結卡（本機生成）',encBackup:'加密備份（密碼自定唔儲存）',aiImage:'AI 生圖插入（BYOK）',audioRepair:'音訊修復設定',templates12:'範本庫（講道／教學／產品／家庭／會議）',perfLog:'表現記錄（本機手動輸入）',dropHere:'拖放多個檔案到呢度',removeMedia:'移除',sourceVideo:'來源影片'});
Object.assign(T['zh-Hans'],{v12:'v1.2 加强：可靠输出／多片导入／多机位／专业交接',multiImport:'导入多条影片',multiHint:'可一次选多条影片，连音频／图片／字幕混合导入；拖放多档或逐次追加都可以。手机相簿可多选。档案只在装置处理。',mergeOne:'① 合并成一条再剪精华',eachEp:'② 每条各剪一集',crossPick:'③ 跨多条片抽精华砌一条',dupWarn:'重复档案提示',sortBy:'排序',totalMedia:'媒体总计',reliability:'可靠输出',exportFmt:'输出格式（浏览器实测）',autosaveNote:'项目自动保存（IndexedDB＋本机），离线重开自动还原；大档逐条载入，失败逐条标示不停晒。',glossaryPreview:'词库校正预览',speakerCycle:'逐句换讲者',verifyList:'经文／专名核对清单',translateTest:'翻译连接测试',multicam:'多机位同步',syncOffset:'波形对齐估计偏移',proxyMode:'Proxy 低清预览',handoverXml:'FCPXML／Premiere XML（子集）',qrCard:'QR 连结卡（本机生成）',encBackup:'加密备份（密码自定不储存）',aiImage:'AI 生图插入（BYOK）',audioRepair:'音频修复设定',templates12:'范本库（讲道／教学／产品／家庭／会议）',perfLog:'表现记录（本机手动输入）',dropHere:'拖放多个档案到这里',removeMedia:'移除',sourceVideo:'来源影片'});
Object.assign(T['en'],{v12:'v1.2 boost: reliable export / multi-import / multicam / pro handover',multiImport:'Import multiple videos',multiHint:'Pick many videos at once, mixed with audio/images/subtitles; drag-and-drop or add in batches. Multi-select works in phone albums. Files stay on device.',mergeOne:'1. Merge into one, then highlight',eachEp:'2. One episode per video',crossPick:'3. Cross-video highlights into one',dupWarn:'Duplicate file warning',sortBy:'Sort by',totalMedia:'Media totals',reliability:'Reliable export',exportFmt:'Export format (browser-tested)',autosaveNote:'Project auto-saves (IndexedDB + local) and restores offline; large files load one by one, failures are marked per file.',glossaryPreview:'Glossary correction preview',speakerCycle:'Cycle speaker per cue',verifyList:'Scripture / proper-noun checklist',translateTest:'Translation connection test',multicam:'Multicam sync',syncOffset:'Waveform offset estimate',proxyMode:'Proxy low-res preview',handoverXml:'FCPXML / Premiere XML (subset)',qrCard:'QR link card (generated locally)',encBackup:'Encrypted backup (your password, never stored)',aiImage:'AI image insert (BYOK)',audioRepair:'Audio repair settings',templates12:'Templates (sermon/teach/product/family/meeting)',perfLog:'Performance log (manual, local only)',dropHere:'Drop multiple files here',removeMedia:'Remove',sourceVideo:'Source video'});

Object.assign(T['zh-Hant'],{v12bTitle:'市面參考加強',transcriptEdit:'逐字稿剪輯（刪句同步刪畫面）',virality:'吸引力分數拆解（估計，唔保證爆紅）',recipes:'我的配方',autoZoom:'自動縮放',teleprompter:'提詞器錄影',subTemplates:'字幕動態模板',badTakes:'壞鏡頭偵測清單',manuscript:'稿件參考剪輯',msFollow:'跟稿剪（只留稿有內容）',msReorder:'跟稿排次序',msReference:'稿做參考（精華優先重點段）',msNotFound:'稿有但片冇講到',msOffScript:'片有但唔喺稿入面',msNeedTimecode:'要先有逐字稿時間碼先可自動對齊',scriptRescue:'我有 script，但講到亂晒',coverage:'Script 覆蓋率',bestTake:'最佳 take'});
Object.assign(T['zh-Hans'],{v12bTitle:'市面参考加强',transcriptEdit:'逐字稿剪辑（删句同步删画面）',virality:'吸引力分数拆解（估计）',recipes:'我的配方',autoZoom:'自动缩放',teleprompter:'提词器录影',subTemplates:'字幕动态模板',badTakes:'坏镜头检测清单',manuscript:'稿件参考剪辑',msFollow:'跟稿剪（只留稿有内容）',msReorder:'跟稿排次序',msReference:'稿做参考',msNotFound:'稿有但片没讲到',msOffScript:'片有但不在稿内',msNeedTimecode:'要先有逐字稿时间码才可自动对齐',scriptRescue:'我有 script，但讲到乱晒',coverage:'Script 覆盖率',bestTake:'最佳 take'});
Object.assign(T['en'],{v12bTitle:'Pro-inspired extras',transcriptEdit:'Transcript editing',virality:'Virality score breakdown (estimate)',recipes:'My recipes',autoZoom:'Auto zoom',teleprompter:'Teleprompter recording',subTemplates:'Dynamic caption templates',badTakes:'Bad-take checklist',manuscript:'Manuscript-guided editing',msFollow:'Follow script',msReorder:'Reorder to script',msReference:'Script as reference',msNotFound:'In script, not in video',msOffScript:'In video, off-script',msNeedTimecode:'Needs timed transcript first',scriptRescue:'I have a script but messed it up',coverage:'Script coverage',bestTake:'Best take'});

Object.assign(T['zh-Hant'],{v13:'v1.3 加強：一句要求／粵語拼音／排程／表現／圖文包',promptFirst:'一句要求剪輯（Prompt-first）',promptHint:'打一句講明想要點剪，本機規則即時解析成參數預覽，你改完先套用。唔使 Key；有 Key 可選用 AI 再理解。',promptParse:'解析要求',promptApply:'套用到精華設定',jyutping:'粵語拼音字幕軌（Jyutping 學習）',jyutpingHint:'由現有字幕軌本機生成拼音軌，常用字字典覆蓋，查唔到會標「?」唔亂估。學習模式原文＋拼音一齊顯示。',jyutpingGen:'生成拼音字幕軌',schedule:'發布排程日曆（草稿）',scheduleHint:'系列集數排日期時間＋逐集發布包清單，可匯出 ICS 入日曆。唔自動公開上載，逐次批准先發布。',scheduleGen:'生成排程',scheduleIcs:'匯出 ICS 日曆',perfAnalysis:'表現分析（本機）',perfHint:'匯入 CSV 或手動輸入觀看/讚/留言/開頭類型，分析邊種開頭同長度表現好。資料唔上傳。',perfCsv:'匯入 CSV',perfRun:'分析表現',imageText:'一片變圖文',imageTextHint:'金句圖卡（1:1／9:16／16:9 PNG）＋帖文文案三語＋圖文包清單，全部本機生成。',quoteGen:'生成金句圖卡',copyGen:'生成帖文文案',genrePresets:'類型預設（一鍵套用）',linkGuide:'連結匯入引導',linkHint:'貼連結辨識平台同版權警告。只下載自己有權嘅內容，唔繞過限制，唔假裝直抓。',linkCheck:'檢查連結',dubGuide:'配音翻譯引導',dubHint:'免費本地優先供應商清單、聲音授權同意警告、粵/普/英三版流程。唔假裝克隆聲。',dubMock:'Mock 測試配音計劃',longVideo:'長片分段分析',longHint:'3 小時長片切段分析，進度可暫停續跑，狀態存本機。',longPlan:'生成分段計劃',emojiCap:'字幕重點詞 Emoji',emojiHint:'可開關；SEN／教會／小朋友預設關。',handover:'團隊交接包',handoverHint:'項目＋配方＋詞庫打包 JSON，自動剔除 Key/PIN 並驗證；匯入還原。',handoverExport:'匯出交接包',handoverImport:'匯入交接包',watchCli:'桌面監察資料夾（Autopilot 草稿）',watchHint:'桌面版：python3 desktop/essencecut.py --watch 資料夾 --once；新片出精華草稿報告，唔自動發布。',startDate:'開始日期',intervalDays:'每幾日一集',publishTime:'發布時間',quoteText:'金句（每行一句）',perfManual:'手動輸入（集,標題,觀看,讚,留言,開頭,長度秒）'});
Object.assign(T['zh-Hans'],{v13:'v1.3 加强：一句要求／粤语拼音／排程／表现／图文包',promptFirst:'一句要求剪辑（Prompt-first）',promptHint:'打一句讲明想要怎样剪，本机规则即时解析成参数预览，你改完才套用。不用 Key；有 Key 可选用 AI 再理解。',promptParse:'解析要求',promptApply:'套用到精华设定',jyutping:'粤语拼音字幕轨（Jyutping 学习）',jyutpingHint:'由现有字幕轨本机生成拼音轨，常用字字典覆盖，查不到会标「?」不乱估。学习模式原文＋拼音一起显示。',jyutpingGen:'生成拼音字幕轨',schedule:'发布排程日历（草稿）',scheduleHint:'系列集数排日期时间＋逐集发布包清单，可导出 ICS 入日历。不自动公开上传，逐次批准才发布。',scheduleGen:'生成排程',scheduleIcs:'导出 ICS 日历',perfAnalysis:'表现分析（本机）',perfHint:'导入 CSV 或手动输入观看/赞/留言/开头类型，分析哪种开头和长度表现好。资料不上传。',perfCsv:'导入 CSV',perfRun:'分析表现',imageText:'一片变图文',imageTextHint:'金句图卡（1:1／9:16／16:9 PNG）＋帖文文案三语＋图文包清单，全部本机生成。',quoteGen:'生成金句图卡',copyGen:'生成帖文文案',genrePresets:'类型预设（一键套用）',linkGuide:'连结导入引导',linkHint:'贴连结辨识平台和版权警告。只下载自己有权的内容，不绕过限制，不假装直抓。',linkCheck:'检查连结',dubGuide:'配音翻译引导',dubHint:'免费本地优先供应商清单、声音授权同意警告、粤/普/英三版流程。不假装克隆声。',dubMock:'Mock 测试配音计划',longVideo:'长片分段分析',longHint:'3 小时长片切段分析，进度可暂停续跑，状态存本机。',longPlan:'生成分段计划',emojiCap:'字幕重点词 Emoji',emojiHint:'可开关；SEN／教会／小朋友预设关。',handover:'团队交接包',handoverHint:'项目＋配方＋词库打包 JSON，自动剔除 Key/PIN 并验证；导入还原。',handoverExport:'导出交接包',handoverImport:'导入交接包',watchCli:'桌面监察资料夹（Autopilot 草稿）',watchHint:'桌面版：python3 desktop/essencecut.py --watch 资料夹 --once；新片出精华草稿报告，不自动发布。',startDate:'开始日期',intervalDays:'每几日一集',publishTime:'发布时间',quoteText:'金句（每行一句）',perfManual:'手动输入（集,标题,观看,赞,留言,开头,长度秒）'});
Object.assign(T['en'],{v13:'v1.3 boost: prompt-first / Jyutping / schedule / performance / image-text',promptFirst:'One-sentence editing (prompt-first)',promptHint:'Describe the cut in one sentence. Local rules parse it into an editable preview before applying. No key needed; BYOK AI is optional.',promptParse:'Parse request',promptApply:'Apply to highlight settings',jyutping:'Cantonese Jyutping caption track (learning)',jyutpingHint:'Generated locally from your caption track with a common-character dictionary. Unknown characters are marked "?", never guessed. Learning mode shows original + Jyutping.',jyutpingGen:'Generate Jyutping track',schedule:'Publish schedule calendar (draft)',scheduleHint:'Schedule episodes with dates, times and per-episode publish checklists; export ICS. Never auto-posts — each post needs your approval.',scheduleGen:'Build schedule',scheduleIcs:'Export ICS calendar',perfAnalysis:'Performance analysis (local)',perfHint:'Import CSV or type views/likes/comments/hook type to see which hooks and lengths work. Nothing is uploaded.',perfCsv:'Import CSV',perfRun:'Analyse performance',imageText:'Video to image-text pack',imageTextHint:'Quote cards (1:1 / 9:16 / 16:9 PNG), trilingual post copy and a pack checklist, all generated locally.',quoteGen:'Generate quote cards',copyGen:'Generate post copy',genrePresets:'Genre presets (one tap)',linkGuide:'Link import guide',linkHint:'Paste a link to identify the platform and see copyright guidance. Only download content you have rights to; no bypassing, no fake direct fetching.',linkCheck:'Check link',dubGuide:'Dubbing & translation guide',dubHint:'Free/local-first provider list, voice-consent warnings, and a Cantonese/Mandarin/English workflow. No fake voice cloning.',dubMock:'Mock dubbing plan test',longVideo:'Long-video segmented analysis',longHint:'Split a 3-hour video into segments; pause and resume, state saved locally.',longPlan:'Build segment plan',emojiCap:'Emoji keyword captions',emojiHint:'Toggleable; off by default for SEN / church / children.',handover:'Team handover pack',handoverHint:'Project + recipes + glossary as JSON, keys/PIN stripped and verified; import to restore.',handoverExport:'Export handover pack',handoverImport:'Import handover pack',watchCli:'Desktop folder watch (autopilot draft)',watchHint:'Desktop: python3 desktop/essencecut.py --watch FOLDER --once; new videos get a highlight draft report, never auto-published.',startDate:'Start date',intervalDays:'Days between episodes',publishTime:'Publish time',quoteText:'Quotes (one per line)',perfManual:'Manual entry (ep,title,views,likes,comments,hook,length sec)'});

return { T, langs: Object.keys(T) };
});
