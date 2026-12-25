'use strict';
const assert = require('assert');
const C = require('../core.js');
const { T } = require('../i18n.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

// subtitles parse/export round trips (multi-track)
const srt = '1\n00:00:01,000 --> 00:00:03,500\n記住呢句金句\n\n2\n00:00:04,000 --> 00:00:06,000\nSecond line\n';
ok('parseSRT', () => { const c = C.parseSRT(srt); assert.strictEqual(c.length, 2); assert.strictEqual(c[0].start, 1); assert.strictEqual(c[0].end, 3.5); });
ok('SRT round trip', () => { const c = C.parseSRT(C.cuesToSRT(C.parseSRT(srt))); assert.strictEqual(c[1].text, 'Second line'); });
ok('VTT export/parse', () => { const v = C.cuesToVTT(C.parseSRT(srt)); assert.ok(v.startsWith('WEBVTT')); assert.strictEqual(C.parseVTT(v).length, 2); });
ok('ASS export/parse', () => { const a = C.cuesToASS(C.parseSRT(srt), { size: 48, color: '#ffe600', position: 'bottom' }, 'T');
  assert.ok(a.includes('Dialogue:')); assert.strictEqual(C.parseASS(a).length, 2); });
ok('parseSubtitles sniffing', () => { assert.strictEqual(C.parseSubtitles('WEBVTT\n\n00:00.000 --> 00:02.000\nHi', 'x.txt').length, 1); });
ok('transcript timed', () => { const c = C.transcriptToCues('[00:05] 第一句\n[00:10] 第二句'); assert.strictEqual(c[0].start, 5); assert.strictEqual(c[0].end, 10); });
ok('transcript untimed splits by sentence', () => { const c = C.transcriptToCues('第一句好重要。第二句都重要！第三句？', 30);
  assert.strictEqual(c.length, 3); assert.ok(Math.abs(c[2].end - 30) < 0.01); });

// highlight scoring
const cues = [
  { id: '1', start: 0, end: 5, text: '大家好，今日天氣唔錯，寒暄一下' },
  { id: '2', start: 5, end: 12, text: '記住呢個關鍵秘訣，重要到不得了！' },
  { id: '3', start: 12, end: 18, text: '廣告時間，唔好走開' },
  { id: '4', start: 18, end: 26, text: '原來恩典一直喺身邊，呢句金句要記住：「喜樂的心乃是良藥」' },
  { id: '5', start: 26, end: 60, text: '跟住講啲普通內容，冇乜特別，慢慢講，講好耐好耐好耐' }];
ok('scoreCue keep/avoid', () => { assert.ok(C.scoreCue(cues[1], { keep: ['秘訣'] }).score > 40);
  assert.ok(C.scoreCue(cues[2], { avoid: ['廣告'] }).score < 0); });
ok('pickHighlights respects avoid + target', () => {
  const hl = C.pickHighlights(cues, { targetSec: 20, totalDur: 60, keep: ['金句'], avoid: ['廣告'] });
  assert.ok(hl.length >= 1); assert.ok(hl.every(h => !(h.start < 18 && h.end > 12 && h.text.includes('廣告'))));
  assert.ok(hl[0].score >= 1 && hl[0].reasons.length >= 1);
  const total = hl.reduce((a, h) => a + h.end - h.start, 0); assert.ok(total <= 20 * 1.2); });
ok('pickHighlights uniform fallback labelled', () => { const hl = C.pickHighlights([], { targetSec: 30, totalDur: 120 });
  assert.ok(hl.length >= 2); assert.ok(hl[0].reasons[0].includes('均勻取樣')); });
ok('detectSilence', () => { const e = [{ t: 0, rms: .5 }, { t: 1, rms: .001 }, { t: 2, rms: .001 }, { t: 3, rms: .4 }];
  assert.deepStrictEqual(C.detectSilence(e, {}), [{ start: 1, end: 3 }]); });

// timeline ops
const clips = [
  { id: 'a', in: 0, out: 10, srcDur: 10, speed: 1 }, { id: 'b', in: 2, out: 8, srcDur: 10, speed: 2 },
  { id: 'c', in: 0, out: 4, srcDur: 4, speed: 1 }];
ok('timelineDur with speed', () => assert.strictEqual(C.timelineDur(clips), 17));
ok('splitClip', () => { const out = C.splitClip(clips, 'a', 4); assert.strictEqual(out.length, 4);
  assert.strictEqual(out[0].out, 4); assert.strictEqual(out[1].in, 4); assert.strictEqual(C.timelineDur(out), 17); });
ok('moveClip', () => assert.strictEqual(C.moveClip(clips, 'a', 1)[0].id, 'b'));
ok('duplicateClip', () => assert.strictEqual(C.duplicateClip(clips, 'b').length, 4));
ok('trimClip clamps', () => { const c = C.trimClip({ in: -5, out: 99, srcDur: 10, speed: 99, volume: 9 }, {});
  assert.strictEqual(c.in, 0); assert.strictEqual(c.out, 10); assert.strictEqual(c.speed, 4); assert.strictEqual(c.volume, 2); });
ok('splitCue/mergeCues/shiftCues', () => { const cs = C.parseSRT(srt);
  const sp = C.splitCue(cs, cs[0].id, 2); assert.strictEqual(sp.length, 3);
  assert.strictEqual(C.mergeCues(sp, sp[0].id).length, 2);
  assert.strictEqual(C.shiftCues(cs, 2)[0].start, 3); });

// formats / styles / misc
ok('formatDims', () => { assert.deepStrictEqual(C.formatDims('9:16', '1080p'), { w: 1080, h: 1920 });
  assert.deepStrictEqual(C.formatDims('16:9', '720p'), { w: 1280, h: 720 });
  assert.deepStrictEqual(C.formatDims('1:1', '1080p'), { w: 1080, h: 1080 }); /* v1.5 true pixels */ });
ok('platforms+styles exist', () => { assert.ok(C.PLATFORMS.length >= 8); assert.ok(C.STYLES.length >= 8);
  assert.ok(C.STYLES.some(s => s.id === 'church')); });
ok('karaokeWords', () => { const w = C.karaokeWords({ start: 0, end: 4, text: 'a b c d' }, 2); assert.ok(w.some(x => x.active)); });
ok('duckGain', () => { assert.ok(C.duckGain(0.5, 0.4, 12) < 0.15); assert.strictEqual(C.duckGain(0, 0.4, 12), 0.4); });
ok('buildEDL', () => { const edl = C.buildEDL({ title: 'T', clips }); assert.ok(edl.includes('TITLE: T')); assert.ok(edl.includes('001')); });
ok('publishPack', () => { const p = C.publishPack({ title: 'X', platform: 'shorts' }, [{ text: '金句' }]);
  assert.ok(p.hashtags.includes('#')); assert.ok(p.description.includes('金句')); });

// sanitize strips keys (export safety)
ok('sanitizeProject strips secrets', () => {
  const dirty = { title: 'T', apiKey: 'sk-'+'secret', agents: [{ provider: 'x', key: 'sk-'+'abc', model: 'm' }],
    nested: { token: 't', keep: 'yes' }, note: 'sk-'+'ant-123456' };
  const clean = C.sanitizeProject(dirty); const s = JSON.stringify(clean);
  assert.ok(!s.includes('sk-secret')); assert.strictEqual(clean.agents[0].model, 'm'); assert.strictEqual(clean.nested.keep, 'yes'); });
ok('project JSON round trip', () => { const p = { title: 'T', clips, subTracks: [{ lang: 'en', cues: C.parseSRT(srt) }] };
  const back = JSON.parse(JSON.stringify(C.sanitizeProject(p))); assert.strictEqual(back.clips.length, 3);
  assert.strictEqual(back.subTracks[0].cues.length, 2); });
ok('estimateProvider', () => { assert.strictEqual(C.estimateProvider('sk-'+'ant-x'), 'anthropic');
  assert.strictEqual(C.estimateProvider('gsk_x'), 'groq'); assert.strictEqual(C.estimateProvider(''), ''); });

// i18n completeness
ok('i18n three languages complete', () => {
  const langs = Object.keys(T); assert.deepStrictEqual(langs.sort(), ['en', 'zh-Hans', 'zh-Hant']);
  const keys = Object.keys(T['zh-Hant']);
  for (const l of langs) for (const k of keys) assert.ok(T[l][k] != null && T[l][k] !== '', l + ' missing ' + k);
  for (const l of langs) { assert.strictEqual(Object.keys(T[l].styles).length, C.STYLES.length);
    assert.strictEqual(Object.keys(T[l].platforms).length, C.PLATFORMS.length); }
  console.log('   i18n keys per language:', keys.length); });

console.log('\nAll ' + n + ' core tests passed.');

/* ---- v1 extras + rescue + duration (appended checks) ---- */
(function(){
  const cues2 = cues;
  const mv = C.multiVersionCandidates(cues2, { count: 3, targetSec: 20, totalDur: 60 });
  assert.ok(mv.length >= 1 && mv[0].platform); n++; console.log('ok - multiVersionCandidates');
  assert.strictEqual(C.hookVariants('金句').length, 6); n++; console.log('ok - hookVariants A/B');
  assert.strictEqual(C.batchCombos(['9:16','16:9'], ['zh-Hant','en']).length, 4); n++; console.log('ok - batchCombos');
  const g = C.applyGlossary([{id:'x',start:0,end:2,text:'耶穌基都好'}], [{from:'基都',to:'基督'}]);
  assert.strictEqual(g.changed, 1); assert.ok(g.cues[0].text.includes('基督')); n++; console.log('ok - glossary');
  assert.ok(C.detectScriptureRefs('睇約翰福音 3:16 同詩篇 23:1').length >= 1); n++; console.log('ok - scripture refs hint only');
  assert.strictEqual(C.SCENES.length, 6); n++; console.log('ok - scene presets');
  const cl = C.detectCleanup([{id:'a',start:0,end:2,text:'嗯，即係咁樣'},{id:'b',start:2,end:4,text:'重複句內容'},{id:'c',start:4,end:6,text:'重複句內容'}], [{start:6,end:8}]);
  assert.ok(cl.some(x=>x.kind==='filler') && cl.some(x=>x.kind==='repeat') && cl.some(x=>x.kind==='silence')); n++; console.log('ok - cleanup detection');
  const w = C.checkReadability([{id:'a',start:0,end:1,text:'呢句好長好長好長好長好長好長好長好長好長好長好長好長'}], {size:30});
  assert.ok(w.length >= 2); const fixed = C.fixReadability([{id:'a',start:0,end:1,text:'呢句好長'.repeat(12)}]);
  assert.ok(fixed.length >= 2); n++; console.log('ok - readability check+fix');
  assert.strictEqual(C.applyBrandKit({}, {church:true}).church, true); n++; console.log('ok - brand kit');
  const pp = C.publishPackPlus({title:'T'}, [{start:0,text:'金句'}]);
  assert.strictEqual(pp.titles.length, 3); assert.ok(pp.checklist.length >= 5); n++; console.log('ok - publish pack plus');
  assert.ok(C.PRIVACY_CHECKLIST.length >= 5); n++; console.log('ok - privacy checklist');
  assert.strictEqual(C.focusAt({focusKfs:[{t:0,x:0,y:0},{t:10,x:1,y:1}]}, 5).x, 0.5); n++; console.log('ok - focus keyframes');
  const snap = C.makeSnapshot({title:'T',clips:[],apiKey:'sk-'+'x'}, 'v1');
  assert.ok(!JSON.stringify(snap).includes('sk-'+'x')); assert.ok(C.diffSummary({clips:[]},{clips:[{}]}).length); n++; console.log('ok - snapshots');
  const ideas = C.ideaAnglesFromCues(cues2, {scene:'sermon'});
  assert.strictEqual(ideas.length, 10);
  assert.ok(ideas.every(a=>a.title&&a.hook&&a.structure.length===3&&a.audience&&a.estSec&&a.difficulty)); n++; console.log('ok - 10 idea angles complete');
  const d1 = C.drawInspiration({angle:'金句型'}, 42); assert.strictEqual(d1.angle, '金句型');
  const d2 = C.drawInspiration({angle:'金句型',hook:d1.hook}, 99); assert.strictEqual(d2.hook, d1.hook); n++; console.log('ok - inspiration draw lock');
  assert.strictEqual(C.STRUCTURES.length, 12); assert.ok(C.STRUCTURES.every(s=>s.parts.reduce((a,p)=>a+p[1],0)===s.sec)); n++; console.log('ok - 12 structures');
  assert.strictEqual(C.seriesCalendar(ideas,7).length, 7); n++; console.log('ok - series calendar');
  let lib = C.ideaLibraryOps([], 'add', ideas[0]); lib = C.ideaLibraryOps(lib,'add',ideas[1]);
  assert.strictEqual(C.ideaLibraryOps(lib,'search',ideas[0].title.slice(0,4)).length >= 1, true);
  lib = C.ideaLibraryOps(lib,'merge',[lib[0].id,lib[1].id]); assert.strictEqual(lib.length,3);
  const restored = JSON.parse(JSON.stringify(lib)); assert.strictEqual(restored.length,3); n++; console.log('ok - idea library save/search/merge/restore');
  assert.ok(C.dailyPrompt('2026-12-19')); assert.strictEqual(C.COACH_QUESTIONS.length,5); n++; console.log('ok - coach+daily');
  assert.strictEqual(C.mediaHealthCheck({}).find(x=>x.item.includes('抖動')).status.includes('未檢'), true); n++; console.log('ok - health honest unknown');
  assert.strictEqual(C.threeLengths(cues2,{totalDur:60}).length,3); n++; console.log('ok - three lengths');
  const rh = C.rhythmCheck([{in:0,out:15,srcDur:15,speed:1,text:''}],[]);
  assert.ok(rh.warnings.some(x=>x.kind==='slow-start')); assert.ok(C.emotionCurve(cues2)[0].estimated); n++; console.log('ok - rhythm+emotion estimate');
  assert.ok(C.audiencePreview('elder',{subTracks:[{style:{size:40}}],clips:[]}).some(x=>!x.ok)); n++; console.log('ok - audience preview');
  assert.ok(C.brollSuggestions(cues2).length); assert.ok(C.repurposePack({title:'T'},cues2).discussion.length===3); n++; console.log('ok - broll+repurpose');
  assert.ok(C.handoverCSV({clips}).includes('index,name')); assert.ok(C.vocabCards({cues:cues2},null).length); n++; console.log('ok - handover+vocab');
  const est = C.renderEstimate({clips,format:'9:16',quality:'1080p',platform:'shorts'});
  assert.ok(est.sizeMB>0 && est.note.includes('估算')); n++; console.log('ok - render estimate labelled');
  // custom duration + segments
  assert.strictEqual(C.parseDurationInput('1:30'),90); assert.strictEqual(C.parseDurationInput('45'),45);
  const cand=[{start:0,end:20,score:90,text:'a'},{start:30,end:55,score:80,text:'b'},{start:60,end:90,score:70,text:'c'},{start:100,end:130,score:60,text:'d'},{start:140,end:170,score:50,text:'e'}];
  const alloc=C.allocateSegments(cand,{totalSec:60,segCount:5});
  assert.strictEqual(alloc.actual,60); assert.strictEqual(alloc.avgEach,12);
  assert.strictEqual(alloc.segments[0].label,'Hook 開頭段'); assert.strictEqual(alloc.segments[4].label,'結尾段'); n++; console.log('ok - allocate 60s/5seg');
  const lockedAlloc=C.allocateSegments(cand,{totalSec:60,segCount:5,locked:[{start:0,end:12,score:99,text:'lock'}]});
  assert.ok(lockedAlloc.segments.some(s=>s.locked&&s.start===0&&s.end===12)); n++; console.log('ok - locked segment preserved');
  const shortAlloc=C.allocateSegments([{start:0,end:5,score:50}],{totalSec:60,segCount:5});
  assert.ok(shortAlloc.warnings.some(x=>x.includes('湊唔足')||x.includes('唔夠'))); n++; console.log('ok - insufficient honest warning');
  assert.strictEqual(C.allocateSegments(cand,{totalSec:15,segCount:50}).warnings.some(x=>x.includes('太碎')),true);
  assert.strictEqual(C.suggestSegmentCount(60),5); n++; console.log('ok - segment boundaries');
  console.log('\nTotal core tests now: '+n);
})();
(function(){
  const rows=C.bilingualRows({cues:[{start:0,end:2,text:'你好'}]},{cues:[]});
  assert.strictEqual(rows[0].untranslated,true); n++; console.log('ok - bilingual rows untranslated mark');
  const sp=C.parseSpeakers('講員：今日講恩典\n主持：多謝講員\n會眾：阿們');
  assert.strictEqual(sp.cues.length,3); assert.strictEqual(sp.speakers.length,3);
  assert.strictEqual(sp.cues[0].speaker,'講員'); n++; console.log('ok - speaker parse');
  const sum=C.summarizeChapters(cues,{}); assert.ok(sum.summary.length&&sum.chapters.length); n++; console.log('ok - summary chapters local');
  const q=C.batchRun(C.batchQueue(['a.mp4','b.mp4'],{format:'9:16'}),j=>{ if(j.name==='b.mp4') throw new Error('bad'); });
  assert.strictEqual(q[0].status,'done'); assert.strictEqual(q[1].status,'failed'); n++; console.log('ok - batch queue failure isolation');
  let lib=C.learnGlossary([], '基都','基督'); lib=C.learnGlossary(lib,'基都','基督耶穌');
  assert.strictEqual(lib.length,1); assert.strictEqual(lib[0].to,'基督耶穌'); n++; console.log('ok - glossary learning');
  console.log('\nFINAL total core tests: '+n);
})();
(function(){
  const many=[]; for(let i=0;i<60;i++) many.push({id:'c'+i,start:i*10,end:i*10+9,text:(i%10===0?'記住關鍵金句 ':'內容段落 ')+i});
  const r=C.splitEpisodes(many,{episodes:6,perEpSec:60,perEpSegs:5,method:'topic',totalDur:600});
  assert.strictEqual(r.episodes.length,6); assert.ok(r.episodes[0].name.startsWith('第1集'));
  assert.strictEqual(r.episodes[0].segments,5); assert.strictEqual(r.episodes[0].targetSec,60);
  assert.ok(r.episodes[1].recap.includes('上集回顧')); assert.ok(r.episodes[5].preview.includes('總結'));
  assert.ok(r.episodes[0].preview.includes('下集預告')); n++; console.log('ok - split 6 episodes recap/preview');
  const r2=C.splitEpisodes(many,{episodes:3,method:'time',totalDur:600,epSecs:[30,60,90],epSegs:[3,5,8]});
  assert.strictEqual(r2.episodes[2].targetSec,90); assert.strictEqual(r2.episodes[2].segments,8); n++; console.log('ok - per-episode duration/segments');
  assert.strictEqual(C.episodeFileName('講道系列',r.episodes[0],'9:16').includes('_EP01_'),true);
  assert.ok(C.seriesPlaylist('講道系列',r.episodes,'9:16').includes('EP06')); n++; console.log('ok - episode naming/playlist');
  const moved=C.moveSegmentToEpisode(r.episodes,0,1,{start:0,end:10});
  assert.strictEqual(moved[1].extraSegs.length,1); n++; console.log('ok - move segment across episodes');
  console.log('\nSERIES total core tests: '+n);
})();
(function(){ // v1.1 face / ASR / beats / episode choice
  const sm=C.smoothFocusKfs([{t:0,x:0,y:.5},{t:1,x:1,y:.5},{t:2,x:1,y:.5}],0.5);
  assert.ok(sm[1].x>0&&sm[1].x<1&&sm[2].x>sm[1].x); n++; console.log('ok - focus smoothing EMA');
  const faces=[{x:.1,y:.2,w:.1,h:.1},{x:.6,y:.2,w:.3,h:.3}];
  assert.ok(C.pickMainFace(faces,null,'largest').x>0.6);
  assert.ok(C.pickMainFace(faces,{x:.15,y:.25},'nearest').x<0.3); n++; console.log('ok - main face largest/nearest');
  const ft=C.faceSamplesToKfs([{t:0,faces},{t:.5,faces:[]},{t:1,faces}],{});
  assert.strictEqual(ft.ok,true); assert.strictEqual(ft.detected,2); assert.strictEqual(ft.kfs.length,3);
  assert.strictEqual(C.faceSamplesToKfs([{t:0,faces:[]}],{}).ok,false); n++; console.log('ok - face samples to kfs + no-face fallback');
  const en=[]; for(let i=0;i<200;i++){ const t=i*0.05; en.push({t,rms:(Math.abs(t%0.5)<0.051&&i>0)?0.9:0.1}); }
  const bt=C.detectBeats(en,{}); assert.ok(bt.beats.length>=8,'beats '+bt.beats.length);
  assert.ok(bt.bpm>=100&&bt.bpm<=140,'bpm '+bt.bpm); assert.strictEqual(bt.estimate,true);
  n++; console.log('ok - beat detection synthetic 120bpm');
  const snap=C.snapCutsToBeats([1.9,5.0],bt.beats,{everyN:4,tolerance:.6});
  assert.strictEqual(snap[0].snapped,true); assert.ok(Math.abs(snap[0].to%2)<0.11);
  assert.ok(C.beatCutPoints(bt.beats,4).length>=2); n++; console.log('ok - snap cuts to beats every 4');
  const cues=C.asrCuesFromResults([{text:'今日講',start:0,end:1},{text:'恩典',start:1.1,end:2},{text:'第二句說話',start:4,end:6}],0);
  assert.strictEqual(cues.length,2); assert.ok(cues[0].text.includes('恩典')); n++; console.log('ok - ASR results to cues merge');
  assert.strictEqual(C.asrFallbackPlan({speechRecognition:true}).lang,'yue-Hant-HK');
  const fb=C.asrFallbackPlan({speechRecognition:false});
  assert.strictEqual(fb.mode,'desktop-whisper'); assert.ok(fb.tools.includes('faster-whisper'));
  n++; console.log('ok - ASR fallback plan honest');
  assert.strictEqual(C.episodeChoicePlan('').ok,false);
  assert.strictEqual(C.episodeChoicePlan(1).count,1);
  assert.strictEqual(C.episodeChoicePlan(6).count,6);
  assert.strictEqual(C.episodeChoicePlan(99).count,30); n++; console.log('ok - episode count user decides 1-30');
  const I=require('../i18n.js').T, keys=['v11','faceTrack','faceHint','asrLocal','beatCut','chooseEps','needEpCount'];
  for(const lang of ['zh-Hant','zh-Hans','en']) for(const k of keys) assert.ok(I[lang][k],lang+' '+k);
  const counts=['zh-Hant','zh-Hans','en'].map(l=>Object.keys(I[l]).length);
  assert.ok(counts[0]===counts[1]&&counts[1]===counts[2],'i18n counts '+counts);
  n++; console.log('ok - i18n v1.1 keys all langs ('+counts[0]+' each)');
  console.log('\nV1.1 total core tests: '+n);
})();
(async function(){ // v1.2 reliability / multicam / handover / QR / backup / multi-import
  const rp=C.recorderPlan(['video/webm;codecs=vp9,opus','video/webm']);
  assert.strictEqual(rp.ext,'webm'); assert.strictEqual(C.recorderPlan(['video/mp4']).ext,'mp4');
  assert.strictEqual(C.recorderPlan([]).ok,false); n++; console.log('ok - recorder mime honest plan');
  assert.deepStrictEqual(C.exportLadder('1080p'),['1080p','720p','480p']);
  assert.strictEqual(C.exportRetryPlan('4K',2).quality,'1080p'); /* v1.5 ladder incl 1440p */
  assert.deepStrictEqual(C.exportLadder('4K'),['4K','1440p','1080p','720p','480p']);
  assert.strictEqual(C.exportRetryPlan('720p',9).canRetry,false); n++; console.log('ok - export downgrade ladder');
  assert.strictEqual(C.chunkPlan(200*1048576).chunks,4);
  assert.ok(C.chunkPlan(600*1048576).warn); n++; console.log('ok - large file chunk plan');
  const items=[{name:'a.mp4',kind:'video',dur:60,size:10485760},{name:'b.mov',kind:'video',dur:30,size:5242880},
    {name:'a.mp4',kind:'video',dur:60,size:10485760},{name:'c.srt',kind:'subtitle',dur:0,size:1024}];
  assert.strictEqual(C.classifyImport('x.mkv','').supported,false);
  assert.strictEqual(C.classifyImport('x.srt','').kind,'subtitle');
  assert.strictEqual(C.dedupeMedia(items).dupes.length,1);
  assert.strictEqual(C.sortMedia(items,'duration')[0].dur,60);
  assert.strictEqual(C.mediaTotals(items).videos,3); n++; console.log('ok - multi-import classify/dedupe/sort/totals');
  const merge=C.multiUsePlan(items,'merge',{}); assert.strictEqual(merge.assignments.length,3);
  const eps=C.multiUsePlan(items,'episodes',{}); assert.strictEqual(eps.episodes,3);
  const eps2=C.multiUsePlan(items,'episodes',{episodes:2}); assert.strictEqual(eps2.assignments.length,2);
  const cross=C.multiUsePlan(items,'cross',{targetSec:60});
  assert.strictEqual(cross.assignments.length,3); assert.ok(cross.assignments[0].source);
  n++; console.log('ok - multi-use merge/episodes/cross');
  const cues=[{id:'1',start:0,end:2,text:'耶穌基都嘅恩典',speaker:''},
    {id:'2',start:2,end:4,text:'約翰福音 3:16 講愛',speaker:'講員'}];
  const gp=C.glossaryPreview(cues,[{from:'基都',to:'基督'}]);
  assert.strictEqual(gp.count,1); assert.ok(gp.changes[0].after.includes('基督'));
  const cyc=C.cycleSpeaker(cues,'1',['講員','主持']); assert.strictEqual(cyc[0].speaker,'講員');
  const vc=C.verifyChecklist(cues,[{from:'基都',to:'基督'}]);
  assert.ok(vc.items.some(i=>i.type==='scripture')); n++; console.log('ok - glossary preview/speaker cycle/verify');
  assert.strictEqual(C.translatePlan(null,cues,'en').ok,false);
  assert.strictEqual(C.translatePlan({baseUrl:'http://localhost:11434/v1',model:'m'},cues,'en').mode,'local');
  assert.strictEqual(C.parseTranslateReply('["a","b"]',2).ok,true);
  assert.strictEqual(C.parseTranslateReply('["a"]',2).ok,false); n++; console.log('ok - translate plan/mock parse');
  const envA=[],envB=[]; for(let i=0;i<200;i++){ const t=i*0.1;
    const v=(i%37===0)?0.9:0.05+0.02*Math.sin(i);
    envA.push({t,rms:v}); envB.push({t:t+2.3,rms:v}); }
  const off=C.estimateOffset(envA,envB,{});
  assert.ok(Math.abs(off.offsetSec-2.3)<=0.11,'offset '+off.offsetSec);
  assert.ok(off.confidence>0.5); n++; console.log('ok - multicam waveform offset +2.3s');
  assert.strictEqual(C.proxyPlan(3840,2160).needed,true);
  assert.strictEqual(C.proxyPlan(640,360).needed,false);
  assert.strictEqual(C.switchPlan(60,[20,40]).length,3);
  assert.strictEqual(C.switchPlan(60,[20,40])[1].source,'slides'); n++; console.log('ok - proxy/switch plan');
  const proj={title:'測試<片>',format:'9:16',quality:'1080p',
    clips:[{name:'a.mp4',in:0,out:10,speed:1},{name:'b.mp4',in:5,out:15,speed:1}]};
  assert.ok(C.buildFCPXML(proj).includes('fcpxml'));
  assert.ok(C.buildFCPXML(proj).includes('&lt;'));
  assert.ok(C.buildPremiereXML(proj).includes('xmeml')); n++; console.log('ok - FCPXML/Premiere subset');
  const qr=C.qrMatrix('https://example.com/watch?v=abc123');
  assert.strictEqual(qr.ok,true); assert.strictEqual(qr.size,29);
  assert.strictEqual(qr.modules[0][0],1); assert.strictEqual(qr.modules[6][8],1);
  assert.ok(C.qrSvg('HELLO').svg.includes('<svg'));
  assert.strictEqual(C.qrMatrix('x'.repeat(200)).ok,false); n++; console.log('ok - QR local matrix/svg/limit');
  const enc=await C.encryptBackup({title:'秘密項目',clips:[],apiKey:'should-strip'},'test-password-123');
  assert.strictEqual(enc.ok,true);
  assert.ok(!JSON.stringify(enc.envelope).includes('秘密項目'));
  assert.ok(!JSON.stringify(enc.envelope).includes('should-strip'));
  const dec=await C.decryptBackup(enc.envelope,'test-password-123');
  assert.strictEqual(dec.ok,true); assert.strictEqual(dec.project.title,'秘密項目');
  const bad=await C.decryptBackup(enc.envelope,'wrong-password');
  assert.strictEqual(bad.ok,false); n++; console.log('ok - encrypted backup roundtrip/wrong pw');
  assert.strictEqual(C.imageGenPlan(null,'x','9:16').mode,'local-card');
  const ig=C.imageGenPlan({baseUrl:'http://localhost:8188/v1',model:'m'},'cover','9:16');
  assert.strictEqual(ig.mode,'local'); assert.ok(ig.endpoint.endsWith('/images/generations'));
  assert.strictEqual(C.parseImageReply({data:[{b64_json:'abc'}]}).kind,'b64');
  assert.strictEqual(C.parseImageReply({data:[]}).ok,false); n++; console.log('ok - AI image plan/parse/fallback');
  const duck=C.duckCurve([{t:0,rms:0.01},{t:1,rms:0.5},{t:2,rms:0.5},{t:3,rms:0.01}],{musicVol:0.35,duckDb:12});
  assert.ok(duck[2].gain<duck[0].gain);
  assert.ok(C.audioRepairPlan({denoise:true,dereverb:true}).ffmpeg.includes('afftdn'));
  n++; console.log('ok - duck curve/audio repair plan');
  assert.strictEqual(C.TEMPLATES_V12.length,5);
  const applied=C.applyTemplateToSeries([{ep:1,name:'第1集'}],'sermon');
  assert.strictEqual(applied[0].cover.label,'講道精華');
  const perf=C.performanceAdvice([{hook:'金句型',lengthBucket:'60s',views:1000,completion:70},
    {hook:'問題型',lengthBucket:'30s',views:500,completion:40}]);
  assert.strictEqual(perf.ok,true); assert.ok(perf.advice[0].includes('金句型'));
  n++; console.log('ok - templates/performance advice local');
  const I=require('../i18n.js').T, keys=['v12','multiImport','mergeOne','eachEp','crossPick','qrCard','encBackup','multicam'];
  for(const lang of ['zh-Hant','zh-Hans','en']) for(const k of keys) assert.ok(I[lang][k],lang+' '+k);
  const counts=['zh-Hant','zh-Hans','en'].map(l=>Object.keys(I[l]).length);
  assert.ok(counts[0]===counts[1]&&counts[1]===counts[2],'i18n counts '+counts);
  n++; console.log('ok - i18n v1.2 keys all langs ('+counts[0]+' each)');
  console.log('\nV1.2 total core tests: '+n);
})().catch(e=>{ console.error(e); process.exit(1); });

// v1.2b market-reference + manuscript + rescue
ok('transcript delete syncs timeline', () => {
  const cues=[{id:'a',start:0,end:4,text:'甲'},{id:'b',start:4,end:8,text:'乙'}];
  const p=C.transcriptDeletePlan(cues,['a'],[{id:'k',mediaId:'m',in:0,out:8}]);
  assert.strictEqual(p.newClips.length,1); assert.strictEqual(p.newClips[0].in,4); });
ok('virality breakdown + clarity mode', () => {
  const v=C.viralityBreakdown({start:0,end:45,text:'點解原來愛係咁重要？記住呢句金句'});
  assert.ok(v.total>50&&v.estimate);
  assert.strictEqual(C.viralityBreakdown({start:0,end:45,text:'x'},{clarityMode:true}).mode,'clarity'); });
ok('recipe roundtrip', () => {
  const r=C.makeRecipe({styleId:'s1',format:'9:16',subTracks:[{style:{size:40}}]},'講道');
  const res=C.applyRecipe({subTracks:[{style:{}}]},r);
  assert.ok(res.ok&&res.project.format==='9:16'&&res.project.subTracks[0].style.size===40);
  assert.ok(!C.applyRecipe({},{}).ok); });
ok('auto zoom off for sen', () => {
  assert.ok(!C.autoZoomPlan([],[],{sen:true}).enabled);
  assert.ok(C.autoZoomPlan([{in:0,out:10}],[{start:1,end:3,text:'愛係最重要嘅金句記住'}]).enabled); });
ok('teleprompter plan', () => { const p=C.teleprompterPlan('第一句\n第二句',{elder:true});
  assert.strictEqual(p.lines.length,2); assert.strictEqual(p.fontScale,1.6); });
ok('sub templates low-stimulus', () => {
  const tr=C.applySubTemplate({style:{}},'pop-word',{sen:true});
  assert.strictEqual(tr.style.anim,'none'); assert.ok(C.SUB_TEMPLATES.length>=5); });
ok('bad take checklist honest', () => {
  const r=C.badTakeCheck([{id:'a',start:0,end:2,text:'同一句'},{id:'b',start:6,end:8,text:'同一句'}],[{t:1,rms:.99}]);
  assert.ok(r.issues.some(i=>i.type==='long-pause')); assert.ok(r.issues.some(i=>i.type==='clipping'));
  assert.strictEqual(r.checked.frames,false); });
ok('manuscript parse sections speaker scripture', () => {
  const ms=C.parseManuscript('# 引言\n牧師：今日睇約翰福音 3:16 呢段經文。\n# 結語\n一齊祈禱。');
  assert.strictEqual(ms.count,2); assert.strictEqual(ms.sentences[0].speaker,'牧師');
  assert.ok(ms.sentences[0].scripture.includes('3:16')); });
ok('manuscript fuzzy align colloquial vs written', () => {
  const cues=[{id:'c1',start:0,end:4,text:'大家好今日我哋講愛'},{id:'c2',start:4,end:8,text:'呢個係好重要嘅金句'}];
  const a=C.alignManuscript('大家好，今天我們講愛。\n這是很重要的金句。\n這一句完全沒有講到xyz。',cues);
  assert.strictEqual(a.matched,2); assert.strictEqual(a.unmatched,1);
  assert.ok(a.suggestions[0].options.includes('teleprompter-rerecord')); });
ok('manuscript no timecode honest', () => {
  const a=C.alignManuscript('一句稿。',[]); assert.ok(!a.ok); });
ok('manuscript three modes', () => {
  const cues=[{id:'c1',start:0,end:4,text:'大家好今日講愛'},{id:'c2',start:4,end:8,text:'題外話講天氣'}];
  const a=C.alignManuscript('大家好，今天講愛。',cues);
  assert.strictEqual(C.manuscriptModePlan(a,cues,'follow').removeRanges.length,1);
  assert.strictEqual(C.manuscriptModePlan(a,cues,'reorder').order.length,1);
  assert.strictEqual(C.manuscriptModePlan(a,cues,'reference').boostedCueIds.length,1);
  assert.strictEqual(C.manuscriptToCues(a)[0].source,'manuscript'); });
ok('script rescue best take reorder coverage', () => {
  const cues=[{id:'c2',start:10,end:14,text:'呢個係好重要嘅金句'},
    {id:'c1a',start:0,end:3,text:'大家好今日講'},
    {id:'c1b',start:20,end:24,text:'大家好今日我哋講愛'}];
  const r=C.scriptRescuePlan('大家好，今天我們講愛。\n這是很重要的金句。\n缺咗嘅一句完全唔同xyz。',cues);
  assert.strictEqual(r.orderedClips[0].in,20); // best complete take chosen
  assert.strictEqual(r.orderedClips[1].in,10); // reordered to script
  assert.strictEqual(r.missing.length,1); assert.ok(r.coverage>=60&&r.coverage<=80); });
ok('cleanup false start repeat pause', () => {
  const cues=[{id:'a',start:0,end:1,text:'大家好今'},{id:'b',start:1,end:5,text:'大家好今日我哋講愛'},
    {id:'c',start:9,end:11,text:'同一句'},{id:'d',start:11,end:13,text:'同一句'}];
  const r=C.cleanupRanges(cues,new Set(['b']));
  assert.ok(r.some(x=>x.type==='long-pause')); assert.ok(r.some(x=>x.type==='repeat')); });

// v1.3 batch: prompt-first / Jyutping / schedule / performance / image-text /
// genre / link guide / dubbing / long-video / emoji / handover
ok('v1.3 prompt-first parse zh', () => {
  const p = C.parsePromptRequirement('剪成5段，每段12秒，畀青少年睇，感動啲，直度，保留金句，唔要寒暄');
  assert.strictEqual(p.segments, 5); assert.strictEqual(p.perSegSec, 12);
  assert.strictEqual(p.totalSec, 60); assert.strictEqual(p.audience, 'teen');
  assert.strictEqual(p.emotion, 'touching'); assert.strictEqual(p.format, '9:16');
  assert.deepStrictEqual(p.keep, ['金句']); assert.deepStrictEqual(p.avoid, ['寒暄']); });
ok('v1.3 prompt-first chinese numerals + church + landscape', () => {
  const p = C.parsePromptRequirement('做成三分鐘精華，分六集，畀教會弟兄姊妹，橫度投影，搞笑少少');
  assert.strictEqual(p.totalSec, 180); assert.strictEqual(p.episodes, 6);
  assert.strictEqual(p.audience, 'church'); assert.strictEqual(p.format, '16:9');
  assert.strictEqual(p.emotion, 'funny');
  const plan = C.promptApplyPlan(p, {});
  assert.strictEqual(plan.settings.targetSec, 180); assert.strictEqual(plan.settings.church, true);
  assert.strictEqual(plan.settings.styleId, 'church'); });
ok('v1.3 prompt-first english + empty honest', () => {
  const p = C.parsePromptRequirement('make 4 clips, each 15 seconds, vertical for shorts');
  assert.strictEqual(p.segments, 4); assert.strictEqual(p.perSegSec, 15);
  assert.strictEqual(p.platform, 'shorts'); assert.strictEqual(p.format, '9:16');
  assert.strictEqual(C.parsePromptRequirement('').matched.length, 0); });
ok('v1.3 jyutping dict size + common sentence', () => {
  assert.ok(C.jyutpingDictSize() >= 600, 'dict ' + C.jyutpingDictSize());
  const r = C.jyutpingOf('弟兄姊妹，今日我哋一齊睇經文，記住信心同盼望。');
  assert.strictEqual(r.coverage, 1);
  assert.ok(r.text.startsWith('dai6 hing1 zi2 mui6'));
  assert.ok(r.text.includes('gam1 jat6')); assert.ok(r.text.includes('seon3 sam1')); });
ok('v1.3 jyutping polyphone words + unknown marked', () => {
  assert.strictEqual(C.jyutpingOf('銀行').text, 'ngan4 hong4');
  assert.strictEqual(C.jyutpingOf('行路').text, 'haang4 lou6');
  assert.strictEqual(C.jyutpingOf('音樂同快樂').text, 'jam1 ngok6 tung4 faai3 lok6');
  const u = C.jyutpingOf('龘');
  assert.strictEqual(u.coverage, 0); assert.ok(u.text.includes('?'));
  assert.deepStrictEqual(u.unknownChars, ['龘']);
  assert.strictEqual(C.jyutpingOf('龘', { unknown: 'keep' }).text, '龘'); });
ok('v1.3 jyutping track from subtitle track + learning rows', () => {
  const track = { lang: 'zh-Hant', style: { size: 46 }, cues: [
    { id: 'a', start: 0, end: 3, text: '大家好，今日講信心' },
    { id: 'b', start: 3, end: 6, text: '耶穌基督嘅恩典' }] };
  const jt = C.jyutpingTrack(track, {});
  assert.strictEqual(jt.lang, 'yue-jyutping'); assert.strictEqual(jt.cues.length, 2);
  assert.ok(jt.cues[0].text.includes('\n')); assert.ok(jt.cues[0].jyutping.includes('daai6 gaa1 hou2'));
  assert.ok(jt.cues[1].jyutping.includes('je4 sou1 gei1 duk1'));
  assert.ok(jt.coverage > 0.9);
  const rows = C.jyutpingLearningRows(track.cues);
  assert.strictEqual(rows.length, 2); assert.ok(rows[0].tokens.length >= 5); });
ok('v1.3 schedule plan + ICS + checklist', () => {
  const plan = C.schedulePlan([{ ep: 1, title: '信心' }, { ep: 2, title: '盼望' }, { ep: 3, title: '愛' }],
    { startDate: '2026-12-21', time: '19:30', intervalDays: 2 });
  assert.ok(plan.ok); assert.strictEqual(plan.items[0].dateISO, '2026-12-21');
  assert.strictEqual(plan.items[1].dateISO, '2026-12-23');
  assert.strictEqual(plan.items[0].approved, false);
  assert.ok(plan.items[0].pack.some(p => p.item.includes('逐次批准')));
  const ics = C.scheduleICS(plan);
  assert.ok(ics.includes('BEGIN:VCALENDAR')); assert.ok(ics.includes('DTSTART:20261221T193000'));
  assert.ok(ics.includes('唔自動公開上載'));
  assert.strictEqual(C.schedulePlan([], { startDate: 'bad' }).ok, false); });
ok('v1.3 perf CSV parse + analysis', () => {
  const csv = '集,標題,觀看,讚,留言,開頭,長度\n1,金句片,12000,800,60,金句型,45\n2,問題片,8000,400,30,問題型,75\n3,金句片2,15000,900,80,金句型,50';
  const parsed = C.parsePerfCSV(csv);
  assert.ok(parsed.ok); assert.strictEqual(parsed.records.length, 3);
  assert.strictEqual(parsed.records[0].views, 12000); assert.strictEqual(parsed.records[0].hook, '金句型');
  const a = C.perfAnalysis(parsed.records);
  assert.ok(a.ok); assert.strictEqual(a.hooks[0].k, '金句型');
  assert.strictEqual(a.lengths[0].k, '31–60s');
  assert.strictEqual(a.recipeSuggestion.hook, '金句型');
  assert.strictEqual(C.perfAnalysis([{ views: 10 }]).ok, false);
  assert.strictEqual(C.lengthBucket(20), '≤30s'); assert.strictEqual(C.lengthBucket(120), '90s+'); });
ok('v1.3 quote cards + post copy + image-text pack', () => {
  const plan = C.quoteCardsPlan(['喜樂的心乃是良藥']);
  assert.strictEqual(plan.cards.length, 3);
  assert.deepStrictEqual(plan.cards.map(c => c.ratio), ['1:1', '9:16', '16:9']);
  assert.strictEqual(plan.cards[1].h, 1920);
  const copy = C.postCopy({ title: '講道精華', church: true }, ['喜樂的心乃是良藥']);
  assert.ok(copy.zhHant.includes('喜樂的心')); assert.ok(copy.zhHans.includes('讲道精华'));
  assert.ok(copy.en.includes('#cantonese'));
  const pack = C.imageTextPack({ title: 'T' }, ['金句一句']);
  assert.strictEqual(pack.files.length, 4);
  assert.ok(pack.checklist.some(x => x.item.includes('逐次批准'))); });
ok('v1.3 genre presets 8 + apply', () => {
  assert.strictEqual(C.GENRE_PRESETS.length, 8);
  assert.deepStrictEqual(C.GENRE_PRESETS.map(g => g.id),
    ['sermon', 'teach', 'interview', 'product', 'family', 'meeting', 'game', 'live']);
  for (const g of C.GENRE_PRESETS) {
    assert.ok(g.label['zh-Hant'] && g.label['zh-Hans'] && g.label.en);
    assert.ok(g.structure.length >= 3 && g.targetSec > 0 && g.segments > 0); }
  const r = C.applyGenrePreset({ title: 'x' }, 'sermon');
  assert.ok(r.ok); assert.strictEqual(r.project.church, true);
  assert.strictEqual(r.project.emojiCaptions, false);
  assert.strictEqual(C.applyGenrePreset({}, 'nope').ok, false); });
ok('v1.3 link import guide honest', () => {
  const g = C.linkImportGuide('https://www.youtube.com/watch?v=abc');
  assert.strictEqual(g.platform, 'YouTube'); assert.strictEqual(g.canDirectFetch, false);
  assert.strictEqual(g.ownContentOnly, true);
  assert.ok(g.warnings.some(w => w.includes('唔繞過')));
  assert.strictEqual(C.linkImportGuide('https://www.tiktok.com/@x/video/1').platform, 'TikTok');
  assert.ok(C.linkImportGuide('not a url').platform.includes('未辨識')); });
ok('v1.3 dubbing guide + mock', () => {
  const g = C.voiceDubGuide({});
  assert.strictEqual(g.providers[0].tier, 'local');
  assert.ok(g.providers.some(p => p.tier === 'free'));
  assert.ok(g.providers.some(p => p.tier === 'paid'));
  assert.ok(g.consentWarnings.some(w => w.includes('同意')));
  assert.strictEqual(g.workflow.length, 5);
  const mock = C.dubMockPlan([{ start: 0, end: 3, text: '你好' }], 'en');
  assert.ok(mock.mock); assert.ok(mock.lines[0].translated.includes('mock')); });
ok('v1.3 long video plan 3h + state ops', () => {
  const plan = C.longVideoPlan(3 * 3600, {});
  assert.strictEqual(plan.chunkCount, 18);
  assert.strictEqual(plan.chunks[17].end, 10800);
  assert.ok(plan.memoryHint.includes('桌面'));
  let s = C.analysisStateOps(null, 'start', { totalChunks: 18 });
  assert.strictEqual(s.status, 'running');
  s = C.analysisStateOps(s, 'completeChunk', { index: 0 });
  s = C.analysisStateOps(s, 'pause', {});
  assert.strictEqual(s.status, 'paused'); assert.strictEqual(s.remaining, 17);
  s = C.analysisStateOps(s, 'resume', {});
  for (let i = 1; i < 18; i++) s = C.analysisStateOps(s, 'completeChunk', { index: i });
  assert.strictEqual(s.status, 'done'); assert.strictEqual(s.progress, 1); });
ok('v1.3 emoji captions default off sen/church + apply', () => {
  assert.strictEqual(C.emojiCaptionPlan({ sen: true }).enabled, false);
  assert.strictEqual(C.emojiCaptionPlan({ church: true }).enabled, false);
  assert.strictEqual(C.emojiCaptionPlan({ persona: 'child' }).enabled, false);
  assert.strictEqual(C.emojiCaptionPlan({}).enabled, true);
  assert.strictEqual(C.emojiCaptionPlan({ church: true, enabled: true }).enabled, true);
  const cues = [{ id: 'a', start: 0, end: 3, text: '記住呢句金句' }, { id: 'b', start: 3, end: 6, text: '普通一句' }];
  const on = C.applyEmojiCaptions(cues, { enabled: true });
  assert.ok(on[0].text.includes('✨')); assert.strictEqual(on[1].text, '普通一句');
  const off = C.applyEmojiCaptions(cues, { enabled: false });
  assert.strictEqual(off[0].text, '記住呢句金句'); });
ok('v1.3 handover pack strips key/pin + import restores', () => {
  const project = { title: '講道', apiKey: 'sk-secretvalue123456', pin: '1234',
    agents: [{ name: 'local', key: 'sk-abc' }], clips: [] };
  const pack = C.handoverPack(project, [{ name: '配方', token: 'x' }], [['耶穌基都', '耶穌基督']],
    { now: '2026-12-19T00:00:00Z' });
  assert.strictEqual(pack.magic, 'ESSENCECUT-HANDOVER-1');
  assert.strictEqual(pack.verifiedClean, true);
  const json = JSON.stringify(pack);
  assert.ok(!json.includes('sk-secret')); assert.ok(!json.includes('"pin"'));
  assert.ok(C.verifyNoSecrets(pack).clean);
  assert.strictEqual(C.verifyNoSecrets({ a: { password: 'x' } }).clean, false);
  const back = C.importHandoverPack(pack);
  assert.ok(back.ok); assert.strictEqual(back.project.title, '講道');
  assert.strictEqual(back.recipes.length, 1); assert.strictEqual(back.glossary.length, 1);
  assert.strictEqual(C.importHandoverPack({}).ok, false);
  const dirty = C.importHandoverPack({ magic: 'ESSENCECUT-HANDOVER-1',
    project: { title: 't', apiKey: 'sk-xyz' }, recipes: [], glossary: [] });
  assert.ok(dirty.ok && dirty.strippedSecrets && !dirty.project.apiKey); });
ok('v1.3 i18n keys all langs', () => {
  const I = require('../i18n.js').T;
  const keys = ['v13', 'promptFirst', 'jyutping', 'schedule', 'perfAnalysis', 'imageText',
    'genrePresets', 'linkGuide', 'dubGuide', 'longVideo', 'emojiCap', 'handover', 'watchCli'];
  for (const lang of ['zh-Hant', 'zh-Hans', 'en'])
    for (const k of keys) assert.ok(I[lang][k], lang + ' missing ' + k);
  const counts = ['zh-Hant', 'zh-Hans', 'en'].map(l => Object.keys(I[l]).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  console.log('   i18n keys per language:', counts[0]); });
ok('ad-free: no ad slot/close/off/adsense in UI code', () => {
  const fs = require('fs'), path = require('path');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8');
  assert.ok(!/adSlot|adClose|adOff|adDemo|adsense/i.test(ui)); });
ok('v1.4 topic-to-video plan', () => {
  const p = C.topicScriptPlan('感恩', { keywords: '教會,敬拜', targetSec: 60 });
  assert.ok(p.ok); assert.strictEqual(p.lines.length, 5); assert.strictEqual(p.cues.length, 5);
  assert.ok(p.lines[0].text.includes('感恩')); assert.strictEqual(p.lines[0].keyword, '教會');
  assert.strictEqual(p.lines[1].keyword, '敬拜');
  assert.ok(p.cues[1].start >= p.cues[0].end - 0.01);
  assert.strictEqual(C.topicScriptPlan('').ok, false);
  const fast = C.topicScriptPlan('感恩', { targetSec: 60, rate: 1.5 });
  assert.ok(fast.voice.charsPerSec > p.voice.charsPerSec); });
ok('v1.4 voice plan cantonese free rate', () => {
  const v = C.voicePlan({ lang: 'yue', rate: 1.2 });
  assert.ok(v.voiceId.startsWith('zh-HK-')); assert.strictEqual(v.edgeRate, '+20%');
  assert.strictEqual(C.voicePlan({ rate: 9 }).rate, 2); });
ok('v1.4 stock guide own key no shared', () => {
  const g = C.stockSearchGuide('church worship');
  assert.strictEqual(g.providers.length, 3);
  assert.ok(g.providers[0].url.includes('pexels.com'));
  assert.ok(JSON.stringify(g).includes('唔內置共享 Key')); });
ok('v1.4 stock matching sequential/random/fit', () => {
  const lines = [{ keyword: 'a' }, { keyword: 'b' }, { keyword: 'c' }];
  const assets = [{ id: '1', name: 'x.mp4' }, { id: '2', name: 'y.mp4' }];
  const seq = C.matchStockSegments(lines, assets, {});
  assert.deepStrictEqual(seq.map(m => m.assetId), ['1', '2', '1']);
  const rnd1 = C.matchStockSegments(lines, assets, { mode: 'random', seed: 7 });
  const rnd2 = C.matchStockSegments(lines, assets, { mode: 'random', seed: 7 });
  assert.deepStrictEqual(rnd1.map(m => m.assetId), rnd2.map(m => m.assetId));
  assert.strictEqual(C.matchStockSegments(lines, [], {})[0].missing, true);
  assert.strictEqual(C.matchStockSegments(lines, assets, { fit: 'blur' })[0].fit, 'blur'); });
ok('v1.4 variant batch + queue stages fail retry', () => {
  const plan = C.variantBatchPlan({ topic: '感恩' },
    { hooks: [0, 1], durations: [30, 60], formats: ['9:16'], voices: ['a', 'b'] });
  assert.strictEqual(plan.jobs.length, 8); assert.strictEqual(plan.capped, false);
  let jobs = plan.jobs; const id = jobs[0].id;
  jobs = C.jobQueueOps(jobs, 'advance', { id });
  assert.strictEqual(jobs[0].stage, 'script'); assert.strictEqual(jobs[0].status, 'running');
  jobs = C.jobQueueOps(jobs, 'fail', { id, error: 'stock missing' });
  assert.strictEqual(jobs[0].status, 'failed');
  jobs = C.jobQueueOps(jobs, 'retry', { id });
  assert.strictEqual(jobs[0].status, 'queued'); assert.strictEqual(jobs[0].error, null);
  for (let i = 0; i < 6; i++) jobs = C.jobQueueOps(jobs, 'advance', { id });
  assert.strictEqual(jobs[0].status, 'done'); assert.strictEqual(jobs[0].progress, 1); });
ok('v1.4 settings file json+toml strip keys', () => {
  const pack = C.settingsExport({ format: '9:16', apiKey: 'sk-secret', voiceRate: 1.2 });
  assert.ok(pack.verifiedClean); assert.ok(!JSON.stringify(pack).includes('sk-secret'));
  const back = C.settingsImport(pack);
  assert.ok(back.ok); assert.strictEqual(back.settings.format, '9:16');
  const toml = C.configToml({ format: '16:9', targetSec: 45, token: 'x' });
  assert.ok(toml.includes('format = "16:9"')); assert.ok(!toml.includes('token'));
  const parsed = C.parseConfigToml(toml);
  assert.strictEqual(parsed.format, '16:9'); assert.strictEqual(parsed.targetSec, 45);
  assert.strictEqual(C.settingsImport({}).ok, false); });
ok('v1.4 history/substyle/duck/proxy/portable', () => {
  let h = C.taskHistoryOps([], { at: 't1', label: 'a' }, 2);
  h = C.taskHistoryOps(h, { at: 't2', label: 'b' }, 2);
  h = C.taskHistoryOps(h, { at: 't3', label: 'c' }, 2);
  assert.strictEqual(h.length, 2); assert.strictEqual(h[0].label, 'c');
  assert.ok(C.SUB_STYLE_PRESETS.length >= 6);
  const styled = C.applySubStyle({}, 'elder');
  assert.ok(styled.ok && styled.project.subStyle.size > 1);
  const duck = C.musicDuckPreviewPlan({ volume: 0.4 });
  assert.ok(duck.duringSpeech < duck.volume); assert.ok(duck.curve.length === 3);
  const proxy = C.proxyGuide('http://user:pass@127.0.0.1:7890');
  assert.ok(proxy.ok && proxy.hasPassword && !proxy.safeUrl.includes('pass'));
  assert.strictEqual(C.proxyGuide('ftp://x').ok, false);
  assert.ok(C.portablePlan().note.includes('no-shared-key')); });
ok('v1.4 i18n keys all langs', () => {
  const I = require('../i18n.js').T;
  const keys = ['v14', 'topic', 'topicGen', 'voiceSel', 'batchVar', 'settingsFile',
    'subStyle', 'proxyGuide', 'portable', 'adFree'];
  for (const lang of ['zh-Hant', 'zh-Hans', 'en'])
    for (const k of keys) assert.ok(I[lang][k], lang + ' missing ' + k);
  const counts = ['zh-Hant', 'zh-Hans', 'en'].map(l => Object.keys(I[l]).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  console.log('   i18n keys per language:', counts[0]); });
console.log('\nV1.4 total core tests: ' + n);

/* ---- v1.5 長片精華剪接台 ---- */
ok('v1.5 outputDims true pixels all ratios', () => {
  assert.deepStrictEqual(C.outputDims('9:16', '720p'), { w: 720, h: 1280 });
  assert.deepStrictEqual(C.outputDims('9:16', '1080p'), { w: 1080, h: 1920 });
  assert.deepStrictEqual(C.outputDims('16:9', '720p'), { w: 1280, h: 720 });
  assert.deepStrictEqual(C.outputDims('16:9', '1080p'), { w: 1920, h: 1080 });
  assert.deepStrictEqual(C.outputDims('16:9', '1440p'), { w: 2560, h: 1440 });
  assert.deepStrictEqual(C.outputDims('16:9', '4K'), { w: 3840, h: 2160 });
  assert.deepStrictEqual(C.outputDims('1:1', '1080p'), { w: 1080, h: 1080 });
  assert.deepStrictEqual(C.outputDims('4:5', '1080p'), { w: 1080, h: 1350 });
  assert.deepStrictEqual(C.formatDims('9:16', '720p'), { w: 720, h: 1280 }); });
ok('v1.5 planOutput validates total x segments', () => {
  const good = C.planOutput({ totalSec: 60, segCount: 5, minSeg: 3, maxSeg: 60 });
  assert.ok(good.ok && good.avgSec === 12 && good.sumCheck === 60);
  const tooMany = C.planOutput({ totalSec: 30, segCount: 20, minSeg: 3, maxSeg: 60 });
  assert.ok(!tooMany.ok && tooMany.errors.includes('avg-below-min') && tooMany.hints[0].includes('10'));
  const tooLong = C.planOutput({ totalSec: 300, segCount: 2, minSeg: 3, maxSeg: 60 });
  assert.ok(!tooLong.ok && tooLong.errors.includes('avg-above-max'));
  const exceeds = C.planOutput({ totalSec: 600, segCount: 5, sourceSec: 120 });
  assert.ok(!exceeds.ok && exceeds.errors.includes('total-exceeds-source'));
  const est = C.estimateOutput({ totalSec: 60, ratio: '9:16', quality: '1080p', fps: 30 });
  assert.ok(est.dims.w === 1080 && est.sizeMB > 10 && est.mbps > 1); });
ok('v1.5 parseKeywords comma/newline/dedupe', () => {
  assert.deepStrictEqual(C.parseKeywords('金句, 信心\n金句，感恩'), ['金句', '信心', '感恩']);
  assert.deepStrictEqual(C.parseKeywords(''), []); });
const essCuesA = [], essLinesA = ['歡迎大家寒暄一下今日天氣唔錯', '記住信心係一步一步行出嚟好重要。',
  '普通內容慢慢講冇乜特別嘢', '恩典一直喺身邊呢個係金句重點。', '廣告時間唔好走開快啲買嘢',
  '盼望帶我哋行落去唔好放棄。', '結論係感恩同愛最重要記住。'];
essLinesA.forEach((text, i) => essCuesA.push({ id: 'a' + i, start: i * 10, end: i * 10 + 10, text }));
const essCuesB = ['另一條片開頭介紹背景', '秘訣就係每日練習三十分鐘。', '中段普通分享冇重點',
  '終於成功啦好感恩好開心。', '最後總結方法同重點記住。']
  .map((text, i) => ({ id: 'b' + i, start: i * 10, end: i * 10 + 10, text }));
ok('v1.5 pickEssence must guaranteed + missing reported + no overlap', () => {
  const r = C.pickEssence({ sources: [{ id: 'a', name: 'A.mp4', dur: 70, cues: essCuesA },
    { id: 'b', name: 'B.mp4', dur: 50, cues: essCuesB }],
    totalSec: 40, segCount: 4, minSeg: 5, maxSeg: 20,
    must: '金句,秘訣,不存在詞', priority: '信心,感恩', avoid: '廣告' });
  assert.ok(r.ok && r.segments.length === 4);
  assert.ok(r.foundMust.includes('金句') && r.foundMust.includes('秘訣'));
  assert.deepStrictEqual(r.missingMust, ['不存在詞']);
  assert.ok(r.warnings.some(w => w.includes('不存在詞')));
  assert.ok(Math.abs(r.actualSec - 40) <= 2, 'actual ' + r.actualSec);
  for (let i = 0; i < r.segments.length; i++) for (let j = i + 1; j < r.segments.length; j++) {
    const x = r.segments[i], y = r.segments[j];
    assert.ok(!(x.sourceId === y.sourceId && x.start < y.end && y.start < x.end), 'overlap'); }
  assert.ok(r.segments.every(s => !s.text.includes('廣告')));
  assert.ok(r.segments.every(s => s.breakdown && s.reasons.length && s.sourceName));
  assert.ok(r.backups.length >= 1);
  const swapped = C.swapSegment(r.segments, 0, r.backups[0]);
  assert.strictEqual(swapped[0].start, r.backups[0].start); });
ok('v1.5 pickEssence no-transcript uniform labelled', () => {
  const r = C.pickEssence({ sources: [{ id: 'x', name: 'X.mp4', dur: 300, cues: [] }],
    totalSec: 60, segCount: 5, minSeg: 3, maxSeg: 30, must: '金句' });
  assert.ok(r.segments.length === 5);
  assert.ok(r.segments[0].reasons[0].includes('無逐字稿'));
  assert.deepStrictEqual(r.missingMust, ['金句']); });
ok('v1.5 highlightParts + ASS highlight + SRT plain', () => {
  const parts = C.highlightParts('記住呢句金句好重要', ['金句']);
  assert.ok(parts.some(p => p.hit && p.text === '金句'));
  const cues = [{ start: 0, end: 3, text: '記住金句' }];
  const ass = C.cuesToASSHighlight(cues, {}, 'T', ['金句']);
  assert.ok(ass.includes('\\c&H00E6FF&') && ass.includes('金句'));
  assert.ok(C.cuesToSRT(cues).includes('記住金句'));
  assert.ok(C.cuesToVTT(cues).startsWith('WEBVTT')); });
ok('v1.5 retimeCues onto output timeline', () => {
  const r = C.pickEssence({ sources: [{ id: 'a', name: 'A.mp4', dur: 70, cues: essCuesA }],
    totalSec: 20, segCount: 2, minSeg: 5, maxSeg: 20, must: '金句' });
  const cues = C.retimeCues(r.segments);
  assert.ok(cues.length >= 1 && cues[0].start >= 0);
  assert.ok(cues.every(c => c.end <= r.actualSec + 0.1));
  assert.ok(cues.some(c => c.text.includes('金句'))); });
ok('v1.5 timeline reorder/trim/undo primitives', () => {
  const clips = [{ id: 'a', in: 0, out: 10, srcDur: 20, speed: 1 },
    { id: 'b', in: 0, out: 8, srcDur: 20, speed: 1 }, { id: 'c', in: 0, out: 6, srcDur: 20, speed: 1 }];
  assert.deepStrictEqual(C.reorderClips(clips, 0, 2).map(c => c.id), ['b', 'c', 'a']);
  assert.deepStrictEqual(C.reorderClips(clips, 9, 0).map(c => c.id), ['a', 'b', 'c']);
  const trimmed = C.trimClip(clips[0], { in: 2, out: 9 });
  assert.strictEqual(C.clipDur(trimmed), 7);
  const history = [JSON.stringify(clips)];
  const changed = C.reorderClips(clips, 0, 1);
  assert.strictEqual(JSON.parse(history[0])[0].id, 'a'); // undo snapshot intact
  assert.strictEqual(changed[0].id, 'b'); });
ok('v1.5 multi-AI roles/cloud preview/consensus', () => {
  const roles = C.assignAgentRoles([{ baseUrl: 'http://localhost:11434/v1', model: 'm' },
    { baseUrl: 'https://api.example.com/v1', model: 'm', role: 'subtitle' }]);
  assert.strictEqual(roles[0].role, 'pick'); assert.ok(roles[0].local);
  assert.strictEqual(roles[1].role, 'subtitle'); assert.ok(!roles[1].local);
  assert.strictEqual(C.assignAgentRoles(new Array(9).fill({})).length, 5);
  const prev = C.cloudSendPreview([{ start: 0, end: 10, text: '金句內容' }], {});
  assert.ok(prev.sendsTranscriptOnly && !prev.sendsVideo && prev.requiresConfirm);
  const cons = C.agentConsensus([[{ start: 0, end: 10 }, { start: 20, end: 30 }],
    [{ start: 0, end: 10 }, { start: 40, end: 50 }]]);
  assert.strictEqual(cons.consensus.length, 1);
  assert.ok(cons.divergence.length >= 1); });
ok('v1.5 cut list + project export strips keys', () => {
  const proj = { title: 'T', transition: 'fade', essence: { must: '金句' },
    clips: [{ name: 'A.mp4', source: 'A.mp4', in: 10, out: 20, speed: 1, volume: 1, title: '金句' },
      { name: 'B.mp4', source: 'B.mp4', in: 0, out: 5, speed: 1, volume: 0.8 }],
    agents: [{ provider: 'x', key: 'sk-' + 'secret', model: 'm' }] };
  const rows = C.essenceCutList(proj);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[1].timelineStart, 10);
  assert.strictEqual(rows[0].title, '金句');
  const clean = JSON.stringify(C.sanitizeProject(proj));
  assert.ok(!clean.includes('sk-secret')); });
ok('v1.5 i18n keys all langs', () => {
  const I = require('../i18n.js').T;
  const keys = ['v15', 'essStep1', 'essStep5', 'essMust', 'essRun', 'essApply', 'essMissing'];
  for (const lang of ['zh-Hant', 'zh-Hans', 'en'])
    for (const k of keys) assert.ok(I[lang][k], lang + ' missing ' + k);
  const counts = ['zh-Hant', 'zh-Hans', 'en'].map(l => Object.keys(I[l]).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  console.log('   i18n keys per language:', counts[0]); });
console.log('\nV1.5 total core tests: ' + n);

/* ---- v1.6 基本完善批 ---- */
ok('v1.6 classifyImport MKV quarantine wins over MIME', () => {
  assert.strictEqual(C.classifyImport('x.mkv', 'video/x-matroska').supported, false);
  assert.ok(C.classifyImport('x.mkv', 'video/x-matroska').quarantined);
  assert.ok(C.classifyImport('x.mov', 'video/quicktime').probeRequired);
  assert.strictEqual(C.classifyImport('x.mp4', 'video/mp4').supported, true); });
ok('v1.6 relink matching + missing media + preflight block', () => {
  const proj = { clips: [{ id: 'c1', mediaId: 'm1', name: 'A.mp4', source: 'A.mp4', kind: 'video', in: 0, out: 10, srcDur: 60 }],
    music: { name: 'bg.mp3', volume: .3 }, subTracks: [] };
  proj.mediaManifest = C.buildMediaManifest(proj,
    [{ id: 'm1', name: 'A.mp4', type: 'video', size: 1000, lastModified: 5, dur: 60, w: 1920, h: 1080 }]);
  assert.ok(proj.mediaManifest.some(m => m.role === 'music'));
  const match = C.matchRelink(proj.mediaManifest,
    [{ name: 'A.mp4', size: 1000, lastModified: 5, dur: 60, w: 1920, h: 1080 }]);
  assert.strictEqual(match.matches.length, 1);
  assert.ok(C.missingMedia(proj, []).length >= 1);
  assert.strictEqual(C.missingMedia(proj, ['m1', 'music']).length, 0);
  const pre = C.exportPreflight(proj, { availableIds: [] });
  assert.ok(!pre.ok && pre.issues[0].code === 'missing-media');
  assert.ok(C.exportPreflight(proj, { availableIds: ['m1', 'music'] }).ok); });
ok('v1.6 two videos two SRT binding by mediaId + suggestion', () => {
  const media = [{ id: 'a', name: 'A.mp4', type: 'video', dur: 60 }, { id: 'b', name: 'B.mp4', type: 'video', dur: 60 }];
  assert.strictEqual(C.suggestSubBinding('B.srt', media).mediaId, 'b');
  const tracks = [{ id: 't1', mediaId: 'b', cues: [{ start: 0, end: 5, text: 'B金句。' }] },
    { id: 't2', mediaId: 'a', cues: [{ start: 0, end: 5, text: 'A信心。' }] }];
  const src = C.buildEssenceSources(media, [], tracks);
  assert.strictEqual(src[0].cues[0].text, 'A信心。');
  assert.strictEqual(src[1].cues[0].text, 'B金句。');
  const r = C.pickEssence({ sources: src, totalSec: 10, segCount: 2, minSeg: 3, maxSeg: 10, must: '金句,信心' });
  assert.deepStrictEqual(r.missingMust, []); });
ok('v1.6 keyword trad/simp variants + sentence snap + swap overlap guard', () => {
  assert.ok(C.keywordInText('这是关键重点', '關鍵'));
  assert.ok(C.keywordVariants('聖經').includes('圣经'));
  const cues = Array.from({ length: 20 }, (_, i) =>
    ({ id: 'c' + i, start: i * 5, end: i * 5 + 5, text: '第' + i + '句完整內容講重點。' }));
  const r = C.pickEssence({ sources: [{ id: 'a', name: 'A', dur: 100, cues }],
    totalSec: 37, segCount: 3, minSeg: 5, maxSeg: 20, must: '重點' });
  assert.ok(r.segments.every(s => Math.abs(s.end % 5) < 0.01 || s.end === 100), JSON.stringify(r.segments));
  const segs = [{ sourceId: 'a', start: 0, end: 10 }, { sourceId: 'a', start: 20, end: 30 }];
  const rejected = C.swapSegment(segs, 0, { sourceId: 'a', start: 25, end: 35 });
  assert.strictEqual(rejected[0].start, 0);
  assert.strictEqual(rejected.swapRejected, 'overlap'); });
ok('v1.6 subtitle readability/safe area/wrap english', () => {
  const cues = C.readableCues([{ id: 'x', start: 0, end: 2, text: '呢句好長'.repeat(20) }]);
  assert.ok(cues.length > 1 && cues.every(c => c.lines.length <= 2));
  assert.ok(C.wrapCaptionText('hello wonderful world today', 12).every(l => !/wonderfu$/.test(l)));
  assert.ok(C.SAFE_AREAS.tiktok.bottom > C.SAFE_AREAS.youtube.bottom);
  assert.strictEqual(C.subtitleFontPx({ size: 44 }, { w: 1080, h: 1920 }),
    C.subtitleFontPx({ size: 44 }, { w: 1920, h: 1080 })); });
ok('v1.6 AI schema validation + cost + timeline helpers', () => {
  const bad = C.validateAiPicks([{ start: 0, end: 10, sourceId: 'a', text: '金句' },
    { start: 5, end: 15, sourceId: 'a', text: 'x' }],
    { sources: [{ id: 'a', dur: 60 }], segCount: 2, totalSec: 20, must: '金句' });
  assert.ok(!bad.ok && bad.errors.some(e => e.includes('重疊')));
  assert.ok(C.estimateAiCost(2200, 2).estTotalTokens > 1000);
  const layout = C.timelineLayout([{ id: 'a', in: 0, out: 10, speed: 1 }], 12);
  assert.ok(layout.ticks.length >= 2 && layout.items[0].width >= 56);
  assert.ok(Math.abs(C.frameStep(1, 1, 30) - 1.033) < 0.001);
  assert.strictEqual(C.snapTime(10.1, [0, 10, 20], 0.35), 10);
  assert.deepStrictEqual(C.rotationDims(1920, 1080, 90), { w: 1080, h: 1920, rotation: 90 }); });
console.log('\nV1.6 total core tests: ' + n);

ok('v1.7 batch variant plan filenames + queue ops', () => {
  const plan = C.batchVariantPlan({ title: '講道 精華', fps: 30 },
    { ratios: ['9:16', '16:9'], qualities: ['1080p', '720p'], totalSecs: [60, 30], hooks: ['金句先行'] });
  assert.strictEqual(plan.jobs.length, 8);
  assert.strictEqual(new Set(plan.jobs.map(j => j.fileName)).size, 8);
  assert.ok(plan.jobs[0].fileName.includes('9x16'));
  let q = C.variantQueueOps(plan.jobs, 'start', 'job-1').jobs;
  q = C.variantQueueOps(q, 'fail', 'job-1', { error: 'x' }).jobs;
  assert.strictEqual(q[0].status, 'failed');
  q = C.variantQueueOps(q, 'retry', 'job-1').jobs;
  assert.strictEqual(q[0].status, 'queued');
  q = C.variantQueueOps(q, 'cancel').jobs;
  assert.ok(q.every(j => j.status === 'cancelled'));
  assert.strictEqual(C.variantFileName('a/b:c', { ratio: '9:16' }, ['a-b-c-9x16-1080p.mp4']),
    'a-b-c-9x16-1080p-2.mp4'); });
ok('v1.7 publish bundle contents + cover dims + no secrets', () => {
  const proj = { title: '信心精華', format: '9:16', quality: '1080p',
    clips: [{ id: 'c1', in: 0, out: 10, speed: 1, chapter: '金句' }],
    subTracks: [{ visible: true, cues: [{ start: 0, end: 3, text: '記住金句' }] }],
    agents: [{ key: 'sk-secret' }] };
  const b = C.publishBundlePlan(proj, {});
  const names = b.files.map(f => f.name);
  ['01-titles.txt', '04-chapters.txt', '05-subtitles.srt', '08-project.json',
   '09-manifest.json'].forEach(n => assert.ok(names.includes(n), n));
  assert.strictEqual(b.cover.dims.w, 1080); assert.strictEqual(b.cover.dims.h, 1920);
  assert.ok(!JSON.stringify(b).includes('sk-secret'));
  assert.strictEqual(b.manifest.autoUpload, false); });
ok('v1.7 Cantonese dual subtitles + proof + glossary roundtrip', () => {
  const cues = [{ id: '1', start: 0, end: 3, text: '我哋而家唔知點解，約翰福音3:16講信心' }];
  const dual = C.dualSubtitleTracks(cues, { '信心': '信心' });
  assert.strictEqual(dual.oral.cues[0].text, cues[0].text);
  assert.ok(dual.written.cues[0].text.includes('我們現在不知道為什麼'));
  assert.ok(dual.reviewCount >= 1);
  const proof = C.proofChecklist(cues, { x: '信心' });
  assert.ok(proof.items.some(i => i.kind === 'scripture'));
  const exp = C.glossaryExport({ '唔知': '不知道' });
  assert.strictEqual(C.glossaryImport(exp.json).glossary['唔知'], '不知道');
  assert.strictEqual(C.glossaryImport(exp.csv).glossary['唔知'], '不知道'); });
ok('v1.7 mode strategies score + essence integration', () => {
  assert.ok(C.modeScore('金句經文約翰福音3:16 應用禱告', 'sermon').score > 50);
  assert.ok(C.modeScore('第一步步驟方法例子練習總結', 'teaching').score > 50);
  assert.ok(C.modeScore('你點睇？我認為呢段經歷好難忘，故事好長好長', 'interview').score > 30);
  const cues = [{ id: '1', start: 0, end: 10, text: '寒暄一下今日天氣。' },
    { id: '2', start: 10, end: 20, text: '金句經文信心恩典應用禱告。' }];
  const r = C.pickEssence({ sources: [{ id: 'a', name: 'A', dur: 20, cues }],
    totalSec: 10, segCount: 1, minSeg: 5, maxSeg: 15, mode: 'sermon' });
  assert.strictEqual(r.segments[0].start, 10);
  assert.ok(r.segments[0].reasons.some(x => x.includes('講道'))); });
ok('v1.7 multicam switch slides protection + manual degrade', () => {
  const plan = C.multicamSwitchPlan([
    { id: 'cam1', dur: 12, samples: [{ t: 0, audio: .9, face: .8 }, { t: 4, audio: .1, face: .1 }] },
    { id: 'slides', dur: 12, samples: [{ t: 4, audio: .2, face: 0, slides: true }] }], {});
  assert.ok(plan.ok && plan.segments.length >= 2);
  assert.ok(plan.segments.some(s => s.protectSlides && s.fit === 'contain'));
  assert.strictEqual(C.multicamSwitchPlan([{ id: 'only', dur: 10 }], {}).ok, false); });
ok('v1.7 privacy scan + licence credits', () => {
  const r = C.privacyScan({ title: 'x', transcript: '打91234567或a@b.com，地址係秘密',
    music: { name: 'bg.mp3', licence: '' } }, { sensitiveWords: '秘密', faceCount: 2 });
  assert.ok(r.findings.some(f => f.kind === 'phone'));
  assert.ok(r.findings.some(f => f.kind === 'email'));
  assert.ok(r.findings.some(f => f.kind === 'face'));
  assert.ok(r.findings.some(f => f.kind === 'licence'));
  assert.ok(!JSON.stringify(r).includes('91234567')); });
ok('v1.7 personal recipe learn/clear/export no key', () => {
  let r = C.personalRecipeLearn(null, { format: '9:16', quality: '1080p',
    targetSec: 60, keep: '金句,信心' });
  r = C.personalRecipeLearn(r, { format: '9:16', quality: '720p', targetSec: 60, keep: '金句' });
  assert.strictEqual(r.suggestion.format, '9:16');
  assert.strictEqual(r.suggestion.targetSec, 60);
  assert.ok(r.suggestion.mustCategories.includes('金句'));
  assert.ok(!C.personalRecipeExport(r).includes('sk-secret'));
  assert.strictEqual(C.personalRecipeImport(C.personalRecipeExport(r)).ok, true);
  assert.strictEqual(C.personalRecipeLearn(r, {}, { clear: true }).cleared, true); });
ok('v1.7 faster export research honest recommendation', () => {
  const r = C.fasterExportResearch({ videoEncoder: true, crossOriginIsolated: false });
  assert.strictEqual(r.recommendation, 'desktop-queue-first');
  assert.ok(r.ffmpegWasm.verdict.includes('COOP/COEP'));
  assert.ok(r.note.includes('唔扮')); });
ok('v1.8 B-roll plan + apply licence warning', () => {
  const plan = C.brollPlan([{start:0,end:10,text:'信心同恩典嘅金句'}], [], {must:'金句',durSec:3,position:'pip',opacity:.8});
  assert.strictEqual(plan.items.length,1); assert.ok(plan.items[0].keyword);
  assert.ok(plan.items[0].guide.providers.length>=3);
  assert.ok(plan.note.includes('唔等於已取得授權'));
  const r = C.applyBroll({clips:[]}, plan.items[0], {name:'b.jpg',mediaId:'m1',source:'user-upload',licence:''});
  assert.strictEqual(r.project.broll[0].assetName,'b.jpg'); assert.ok(r.warning.includes('授權'));
  const r2 = C.applyBroll(r.project, r.item, {name:'b.jpg',mediaId:'m1',licence:'CC BY'});
  assert.strictEqual(r2.warning,''); assert.strictEqual(r2.project.assets[0].licence,'CC BY'); });
ok('v1.8 music plan mood beats sfx crossfade', () => {
  const plan = C.musicPlan({title:'講道',mode:'sermon',music:{duck:true,licence:'CC0'},
    clips:[{in:0,out:10,speed:1},{in:0,out:10,speed:1}],
    subTracks:[{visible:true,cues:[{start:2,end:4,text:'記住金句'}]}]},
    {beats:[0,5,10.1,15],loopCrossfade:2});
  assert.strictEqual(plan.mood,'warm-worship'); assert.ok(plan.bpmTarget>0);
  assert.ok(Math.abs(plan.beatCuts[0]-10.1)<0.01); assert.strictEqual(plan.loopCrossfade,2);
  assert.ok(plan.sfxMarks.some(x=>x.label.includes('重點'))); });
ok('v1.8 series plan schedule ICS pack', () => {
  const r = C.seriesPlanV18({title:'信心',clips:[{in:0,out:60,speed:1,chapter:'金句'}]},
    {episodes:3,startDate:'2026-12-21',intervalDays:2});
  assert.strictEqual(r.episodes.length,3); assert.strictEqual(r.episodes[1].start,20);
  assert.ok(r.episodes[1].recap); assert.ok(r.episodes[0].next);
  assert.ok(r.ics.includes('BEGIN:VEVENT')); assert.ok(r.episodes[0].pack.length>=5);
  assert.ok(r.note.includes('唔自動')); });
ok('v1.8 performance feedback AB completion confirm', () => {
  const parsed = C.parsePerfFeedback('集,標題,觀看,讚,留言,開頭,長度,完成率\n1,A,1000,50,5,金句先行,60,80%\n2,B,800,20,2,問題先行,60,50%\n3,C,1200,60,6,金句先行,45,90%');
  assert.strictEqual(parsed.records[0].completion,.8);
  const r = C.perfFeedback(parsed.records);
  assert.strictEqual(r.best.hook,'金句先行'); assert.strictEqual(r.recipeSuggestion.requiresConfirm,true);
  assert.ok(r.note.includes('唔上傳')); assert.ok(r.advice[0].includes('唔保證')); });
ok('v1.8 comments ops export import + version compare', () => {
  let comments = C.commentOps([],'add',{t:12.5,author:'Kenny',text:'呢度字幕錯',target:'clip'});
  assert.strictEqual(comments.length,1);
  comments = C.commentOps(comments,'resolve',{id:comments[0].id});
  assert.strictEqual(comments[0].resolved,true);
  const exp = C.commentsExport({title:'x',comments,agents:[{key:'sk-secret'}]});
  assert.ok(!exp.includes('sk-secret'));
  assert.strictEqual(C.commentsImport(exp).comments.length,1);
  const diff = C.versionCompare({clips:[{name:'a',in:0,out:5}],format:'9:16',subTracks:[]},
    {clips:[{name:'a',in:0,out:6}],format:'16:9',subTracks:[{cues:[{start:0,end:1,text:'x'}]}]});
  assert.ok(diff.changes.some(c=>c.kind==='clips'));
  assert.ok(diff.changes.some(c=>c.kind==='subtitles'));
  assert.ok(diff.handoverChecklist.length>=5); });
ok('v1.8 accessibility audio description sign reserve', () => {
  const proj={clips:[{in:0,out:5,speed:1,title:'開場'}],
    subTracks:[{visible:true,style:{size:40},cues:[{start:0,end:3,text:'歡迎'}]}]};
  const ad=C.audioDescription(proj); assert.ok(ad.cues[0].text.includes('開場'));
  assert.ok(ad.srt.includes('開場')); assert.ok(ad.note.includes('覆核'));
  const r=C.applyAccessibilityPreset(proj,'low-stimulus');
  assert.strictEqual(r.project.transition,'none');
  assert.ok(r.project.subTracks[0].style.size>=52);
  assert.ok(r.signLanguage.note.includes('唔係真手語')); });
ok('v1.8 brand kit apply export import sanitize', () => {
  const r=C.applyBrandKitV18({titleCard:'舊',subTracks:[{style:{size:40}}]},
    {name:'教會',kind:'church',color:'#0b5d4e',accent:'bad',titleCard:'新片頭',
     endCard:'多謝',watermark:'Church',subSize:56,logoName:'logo.png'});
  assert.strictEqual(r.project.titleCard,'新片頭');
  assert.strictEqual(r.kit.accent,'#f59e0b');
  assert.strictEqual(C.brandKitImport(C.brandKitExport(r.kit)).kit.name,'教會');
  assert.ok(C.BRAND_PRESETS.length>=3); });
ok('v1.8 evaluation report local suggestions', () => {
  const r=C.evaluationReport({hits:4,total:10,subtitleErrors:20,cueTotal:100,exportSec:400,device:'iPad'});
  assert.strictEqual(r.hitRate,.4); assert.strictEqual(r.subtitleAccuracy,.8);
  assert.ok(r.markdown.includes('只存本機')); assert.ok(r.suggestions.length>=3); });
ok('v1.8 i18n keys all langs', () => {
  const I=require('../i18n.js').T;
  const counts=Object.values(I).map(x=>Object.keys(x).length);
  assert.ok(counts[0]===counts[1]&&counts[1]===counts[2],'i18n counts '+counts);
  ['v18Title','v18Broll','v18Music','v18Series','v18Perf','v18Comments','v18Access','v18Brand','v18Eval']
    .forEach(k=>Object.values(I).forEach(x=>assert.ok(x[k],k)));
  console.log('   i18n keys per language:',counts[0]); });



ok('v1.9 logo overlay plan safe area', () => {
  const kit=C.brandKitSanitize({logoName:'logo.png',logoPos:'bottom-left',logoScale:.2,logoOpacity:.8});
  assert.strictEqual(kit.logoPos,'bottom-left');
  const plan=C.logoOverlayPlan(kit,{w:720,h:1280});
  assert.ok(plan.safe); assert.strictEqual(plan.w,144); assert.strictEqual(plan.opacity,.8);
  assert.ok(plan.x>=plan.margin); });
ok('v1.9 loop point low energy beat + music loop boundaries', () => {
  const energies=Array.from({length:120},(_,i)=>({t:i*.1,rms:i===80?.01:.4}));
  const found=C.findLoopPoint(energies,{bpm:75});
  assert.strictEqual(found.loopSec,8); assert.ok(found.beatAligned);
  const plan=C.musicLoopPlan({loopSec:8,loopCrossfade:1.5},20);
  assert.ok(plan.repeats>=3); assert.ok(plan.boundaries.length>=2);
  assert.ok(plan.note.includes('acrossfade')); });
ok('v1.9 broll sync check speed source need', () => {
  const okR=C.brollSyncCheck({start:1,dur:3,speed:2,sourceIn:1,position:'pip',opacity:.9},{dur:10},20);
  assert.ok(okR.ok); assert.strictEqual(okR.sourceNeedSec,7); assert.ok(okR.muted);
  const bad=C.brollSyncCheck({start:18,dur:3,speed:2},{dur:4},20);
  assert.ok(!bad.ok); assert.ok(bad.issues.length>=2); });
ok('v1.9 subtitle review flags + locked replace', () => {
  const cues=[{start:0,end:2,text:'約翰福音 3:16 講信心 2026年',confidence:.5},
    {start:2,end:4,text:'信心好重要',reviewed:true}];
  const r=C.subtitleReview(cues,{glossary:{faith:'信心'}});
  assert.ok(r.rows[0].flags.some(f=>f.kind==='scripture'));
  assert.ok(r.rows[0].flags.some(f=>f.kind==='low-confidence'));
  assert.strictEqual(r.completion,.5);
  const rep=C.findReplaceCues(cues,'信心','信靠',{lockedTerms:['信心']});
  assert.strictEqual(rep.changed,0); assert.ok(rep.skippedLocked>=1);
  const rep2=C.findReplaceCues([{start:0,end:1,text:'今日好開心'}],'開心','喜樂',{});
  assert.strictEqual(rep2.cues[0].text,'今日好喜樂');
  assert.strictEqual(C.reviewCompareRows([{lang:'zh',cues},{lang:'en',cues:[{text:'Faith'}]}])[0].cells.length,2); });
ok('v1.9 audio repair presets chain issues', () => {
  const r=C.audioRepairV19({peakDb:-0.2,noiseDb:-35,loudnessLufs:-24,reverbScore:.8},'room');
  assert.ok(r.issues.length>=3); assert.ok(r.ffmpegChain.includes('afftdn'));
  assert.ok(r.ffmpegChain.includes('alimiter')); assert.ok(r.ffmpegChain.includes('loudnorm=I=-16'));
  assert.ok(C.audioRepairV19({},'broadcast').ffmpegChain.includes('I=-23')); });
ok('v1.9 auto reframe slides protect + reduce motion + at', () => {
  const push=C.autoReframePlan({in:0,out:6,focus:{x:.6,y:.4}},{zoomTo:1.2});
  assert.strictEqual(push.mode,'subject-push');
  assert.ok(Math.abs(C.reframeAt(push,3).zoom-1.1)<.01);
  const slides=C.autoReframePlan({in:0,out:6,name:'投影片 slides'},{});
  assert.strictEqual(slides.fit,'contain'); assert.strictEqual(slides.keyframes[1].zoom,1);
  assert.strictEqual(C.autoReframePlan({in:0,out:6},{reduceMotion:true}).mode,'static'); });
ok('v1.9 quote cards fit sizes ref', () => {
  const r=C.quoteCardsV19([{text:'神愛世人，約翰福音 3:16'}],{color:'#0b5d4e',accent:'#f59e0b',logoName:'logo.png'});
  assert.strictEqual(r.cards.length,3);
  assert.deepStrictEqual(r.cards.map(c=>[c.w,c.h]),[[1080,1920],[1080,1080],[1920,1080]]);
  assert.ok(r.cards.every(c=>c.fits)); assert.ok(r.cards[0].ref.includes('約翰'));
  const long=C.quoteTextFit('信心'.repeat(80),1080,1080);
  assert.ok(long.fontSize<92); });
ok('v1.9 platform check specs dated', () => {
  const proj={format:'9:16',clips:[{in:0,out:200,speed:1}],subTracks:[{cues:[{text:'x'}]}]};
  const r=C.platformCheck(proj,'shorts',50);
  assert.ok(!r.ok); assert.ok(r.checks.some(c=>c.kind==='duration'&&!c.ok));
  assert.strictEqual(r.checkedAt,'2026-12-20');
  assert.ok(C.PLATFORM_SPECS_V19.platforms.some(p=>p.id==='xiaohongshu'));
  assert.ok(C.platformCheck({format:'16:9',clips:[{in:0,out:60}],subTracks:[{cues:[1]}]},'bilibili',100).ok); });
ok('v1.9 snapshots prune restore backup-first no keys', () => {
  let list=[];
  for(let i=0;i<4;i++){const r=C.snapshotOps(list,'add',
    {project:{title:'v'+i,clips:[],agents:[{key:'sk-secret'}]},keep:3,label:'s'+i});list=r.list;}
  assert.strictEqual(list.length,3);
  assert.ok(!JSON.stringify(list).includes('sk-secret'));
  const r=C.snapshotOps(list,'restore',{id:list[0].id,currentProject:{title:'now',clips:[]},keep:3});
  assert.ok(r.ok); assert.strictEqual(r.project.title,'v1');
  assert.ok(r.list.some(s=>s.label.includes('還原前'))); });
ok('v1.9 proxy virtual window memory thumb cache', () => {
  const r=C.proxyPlanV19({w:3840,h:2160,sizeMB:900,dur:2400});
  assert.ok(r.needed); assert.strictEqual(r.proxyW,854); assert.ok(r.command.includes('--proxy'));
  assert.ok(!C.proxyPlanV19({w:1280,h:720,sizeMB:50,dur:60}).needed);
  const win=C.timelineVirtualWindow(Array.from({length:100},(_,i)=>({id:i})),{scrollTop:640});
  assert.ok(win.rendered<20); assert.strictEqual(win.total,100);
  assert.strictEqual(C.memoryWarning([{sizeMB:2500}]).level,'high');
  let cache=[];for(let i=0;i<15;i++)cache=C.thumbCacheOps(cache,'put',{id:'t'+i,bytes:10,cap:10}).cache;
  assert.strictEqual(cache.length,10);
  assert.ok(C.thumbCacheOps(cache,'get',{id:'t14'}).hit); });
ok('v1.9 i18n keys all langs', () => {
  const I=require('../i18n.js').T;
  const counts=Object.values(I).map(x=>Object.keys(x).length);
  assert.ok(counts[0]===counts[1]&&counts[1]===counts[2],'i18n counts '+counts);
  ['v19Title','v19Fix','v19Review','v19Audio','v19Reframe','v19Quote','v19Platform','v19Snap','v19Proxy']
    .forEach(k=>Object.values(I).forEach(x=>assert.ok(x[k],k)));
  console.log('   i18n keys per language:',counts[0]); });
ok('v2.0 EDL round trip with spaces + OTIO/XML pack', () => {
  const proj = { title: '交接', format: '9:16', quality: '720p', clips: [
    { name: 'my sermon clip.mp4', in: 61.5, out: 70, speed: 1 },
    { name: 'b.mp4', in: 2, out: 5, speed: 1 }] };
  const parsed = C.parseEDL(C.buildEDL(proj));
  assert.strictEqual(parsed.title, '交接');
  assert.strictEqual(parsed.clips.length, 2);
  assert.strictEqual(parsed.clips[0].name, 'my sermon clip.mp4');
  assert.ok(Math.abs(parsed.clips[0].in - 61.5) < 0.01);
  assert.ok(Math.abs(parsed.clips[1].timelineStart - 8.5) < 0.01);
  const std = C.parseEDL('TITLE: X\n001  REEL V C 00:00:10:15 00:00:12:00 00:00:00:00 00:00:01:15\n');
  assert.ok(Math.abs(std.clips[0].in - 10.5) < 0.01);
  const otio = JSON.parse(C.buildOTIO(proj));
  assert.strictEqual(otio.OTIO_SCHEMA, 'Timeline.1');
  assert.strictEqual(otio.tracks.children[0].children.length, 2);
  const pack = C.interchangePack(proj);
  assert.ok(pack.fcpxml.includes('fcpxml') && pack.premiereXml.includes('xmeml'));
  assert.ok(pack.limits.length >= 3); });
ok('v2.0 transitions + colour + LUT parse', () => {
  const plan = C.transitionPlan({ transitionDur: 0.5, clips: [
    { in: 0, out: 5 }, { in: 0, out: 5, transition: 'slide-left' },
    { in: 0, out: 4, transition: 'mask-circle' }] });
  assert.strictEqual(plan.rows[1].xfade, 'slideleft');
  assert.strictEqual(plan.rows[2].xfade, 'circlecrop');
  assert.ok(Math.abs(plan.outputSec - 13) < 0.01);
  const col = C.colorAdjustPlan({ color: { preset: 'warm-church', exposure: 9 } });
  assert.strictEqual(col.exposure, 0.5);
  assert.ok(col.ffmpeg.includes('colorbalance') && col.css.includes('saturate'));
  const cube = 'TITLE "test"\nLUT_3D_SIZE 2\n' +
    Array.from({ length: 8 }, (_, i) => (i % 2) + ' ' + ((i >> 1) % 2) + ' ' + ((i >> 2) % 2)).join('\n');
  const lut = C.parseCubeLUT(cube);
  assert.ok(lut.ok && lut.size === 2 && lut.rows === 8);
  assert.ok(!C.parseCubeLUT('LUT_3D_SIZE 2\n0 0 0').ok);
  assert.ok(!C.parseCubeLUT('LUT_1D_SIZE 16\n0 0 0').ok); });
ok('v2.0 chroma + layers cap/order/blend', () => {
  const k = C.chromaKeyPlan({ chroma: { enabled: true, color: '00ff00', similarity: 2, blend: 0.1 } });
  assert.ok(k.enabled && k.similarity === 1 && k.ffmpeg.startsWith('chromakey=0x00ff00'));
  const plan = C.layerPlan({ layers: Array.from({ length: 8 }, (_, i) =>
    ({ name: 'L' + i, order: 8 - i, blend: i === 0 ? 'screen' : 'bogus' })) });
  assert.strictEqual(plan.layers.length, 6);
  assert.ok(plan.truncated && plan.layers[0].order < plan.layers[1].order);
  assert.ok(plan.layers.every(l => C.BLEND_MODES_V20.includes(l.blend)));
  assert.strictEqual(plan.missingLicence.length, 6); });
ok('v2.0 speed curve freeze + keyframe interpolation', () => {
  const plan = C.speedCurvePlan({ in: 10, out: 18, freezeSec: 2,
    speedCurve: [{ t: 0, speed: 1 }, { t: 4, speed: 0.5 }, { t: 6, speed: 0 }] });
  assert.strictEqual(plan.segments.length, 3);
  assert.ok(Math.abs(plan.outDur - (4 + 4 + 2)) < 0.01);
  assert.ok(plan.pitchKeep);
  const kf = C.keyframePlan({ in: 0, out: 10, keyframes: [
    { t: 0, x: 0, y: 0, scale: 1, opacity: 0 }, { t: 10, x: 1, y: 1, scale: 2, opacity: 1 }] });
  const mid = C.keyframeAt(kf, 5);
  assert.ok(Math.abs(mid.x - 0.5) < 0.01 && Math.abs(mid.scale - 1.5) < 0.01); });
ok('v2.0 desktop pack/install/queue/tutorial/sample/pwa', () => {
  assert.ok(C.desktopPackPlan('windows').artifact.endsWith('.exe'));
  assert.ok(C.desktopPackPlan('macos').honest.includes('唔'));
  const guide = C.installGuide('windows', { ffmpeg: false });
  assert.ok(!guide.ready && guide.rows[0].fix.includes('winget'));
  let q = C.queueStatusOps(null, 'start', { id: 'j1', label: 'render' });
  q = C.queueStatusOps(q, 'done', { id: 'j1' });
  assert.strictEqual(q.done, 1);
  assert.strictEqual(C.tutorialSteps().length, 5);
  const sample = C.sampleProject();
  assert.ok(sample.clips.length >= 2 && !JSON.stringify(sample).includes('sk-secret'));
  assert.ok(C.SHORTCUTS_V20.length >= 6);
  const pwa = C.pwaPlan({ platform: 'ios', online: false });
  assert.ok(pwa.installSteps.join('').includes('主畫面') && pwa.offlineNote.includes('離線')); });
ok('v2.0 quality dashboard red/yellow/green + fix targets', () => {
  const bad = C.qualityDashboard({ title: 'x', format: '9:16', platform: 'tiktok',
    clips: [{ name: 'a.mp4', mediaId: 'm1', kind: 'video', in: 0, out: 5 }],
    subTracks: [{ cues: [{ start: 0, end: 2, text: '聯絡 test@example.com' }] }] },
    { availableIds: [] });
  assert.ok(bad.counts.red >= 2 && !bad.canExport);
  assert.ok(bad.rows.every(r => r.target));
  const good = C.qualityDashboard({ title: 'x', format: '9:16', platform: 'tiktok',
    safeArea: 'tiktok', brandKit: { name: 'k' }, audioRepairV19: { preset: 'social' },
    clips: [{ name: 'card', kind: 'card', in: 0, out: 5 }],
    subTracks: [{ cues: [{ start: 0, end: 2, text: '記住金句', reviewed: true }] }] },
    { availableIds: [] });
  assert.ok(good.canExport && good.counts.red === 0); });
ok('v2.0 i18n keys all langs', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v20Title', 'v20Desktop', 'v20Interchange', 'v20Transition', 'v20Chroma',
   'v20Speed', 'v20Tutorial', 'v20Pwa', 'v20Quality']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(C.VERSION);
  console.log('   i18n keys per language:', counts[0]); });

ok('v2.1 cleanup suggestions item-by-item, nothing auto-deleted', () => {
  const cues = [{ id: 'a', start: 0, end: 2, text: '嗯，我哋開始' },
    { id: 'b', start: 6, end: 8, text: '記住呢句金句' },
    { id: 'c', start: 9, end: 11, text: '記住呢句金句' }];
  const r = C.cleanupSuggestionsV21(cues, [], {});
  assert.ok(r.counts.silence >= 1 && r.counts.filler >= 1 && r.counts.repeat >= 1);
  assert.ok(r.items.every(x => x.decision === 'pending'));
  const none = C.applyCleanupDecisions(r.items, [], {});
  assert.strictEqual(none.removeRanges.length, 0);
  const sil = r.items.find(x => x.kind === 'silence');
  const applied = C.applyCleanupDecisions(r.items, [sil.id], { jumpCut: true });
  assert.ok(applied.savedSec > 2 && applied.jumpCut === 'smooth'); });
ok('v2.1 scene cuts threshold/min-gap + ffmpeg log parse', () => {
  const r = C.sceneCutsFromScores([{ t: 2, score: 0.9 }, { t: 2.4, score: 0.95 },
    { t: 5, score: 0.2 }, { t: 8, score: 0.8 }], { threshold: 0.4 });
  assert.deepStrictEqual(r.cuts.map(x => x.t), [2, 8]);
  const log = 'frame:1 pts_time:3.500\nlavfi.scene_score=0.912\n';
  assert.strictEqual(C.parseSceneDetectLog(log)[0].t, 3.5); });
ok('v2.1 diarization guide + speaker labels assign/filter', () => {
  assert.ok(!C.diarizationGuide({}).ready);
  assert.ok(C.diarizationGuide({ sherpa: true }).ready);
  const segs = C.parseSpeakerLabels('SPEAKER rec 1 0.0 3.0 <NA> <NA> SPEAKER_00 <NA> <NA>\n3.0,6.0,SPEAKER_01');
  assert.strictEqual(segs.length, 2);
  const cues = C.assignSpeakers([{ start: 0, end: 2, text: 'a' }, { start: 4, end: 5, text: 'b' }], segs);
  assert.strictEqual(C.filterCuesBySpeaker(cues, 'SPEAKER_01')[0].text, 'b'); });
ok('v2.1 feature search/recent + help search trilingual', () => {
  assert.ok(C.searchFeatures('EDL', []).results.some(f => f.id === 'interchange'));
  assert.deepStrictEqual(C.recentFeaturesOps(['a', 'b'], 'b'), ['b', 'a']);
  assert.ok(C.searchHelp('輸出', 'zh-Hant').length >= 1);
  assert.ok(C.searchHelp('export', 'en')[0].title.length > 0);
  assert.ok(C.searchHelp('', 'zh-Hans').length >= 5); });
ok('v2.1 diagnostic redacts secrets + recovery/repair', () => {
  const d = C.diagnosticReport(new Error('fail sk-1234567890abcdef test@example.com 91234567 /Users/kenny/x.mp4'),
    { stage: 'export', userAgent: 'UA' });
  assert.ok(!d.text.includes('sk-1234') && !d.text.includes('test@example.com') &&
    !d.text.includes('91234567') && !d.text.includes('/Users/kenny'));
  assert.ok(C.recoveryPlan('export').steps.length >= 3);
  const rep = C.repairProject({ clips: [{ in: 0, out: 3 }, { in: 5, out: 2 }, null],
    subTracks: [{ cues: [{ start: 0, end: 1, text: '好' }, { start: 2, end: 1, text: '壞' }] }],
    apiKey: 'sk-secret' });
  assert.strictEqual(rep.project.clips.length, 1);
  assert.strictEqual(rep.project.subTracks[0].cues.length, 1);
  assert.ok(!JSON.stringify(rep.project).includes('sk-secret')); });
ok('v2.1 subtitle formats TTML/SBV/ASS round trip + style notes', () => {
  const cues = [{ start: 1, end: 3.5, text: '記住金句' }, { start: 4, end: 6, text: 'Second' }];
  for (const fmt of ['ttml', 'sbv', 'ass', 'srt', 'vtt']) {
    const r = C.subtitleFormatConvert(cues, fmt, {});
    const back = C.parseSubtitles(r.text, 'x.' + fmt);
    assert.strictEqual(back.length, 2, fmt);
    assert.ok(r.styleNote.length > 0, fmt); } });
ok('v2.1 translation memory learn/lookup/export/import', () => {
  let r = C.translationMemoryOps({}, 'learn', { source: '金句', target: 'key line', lang: 'en' });
  assert.strictEqual(C.translationMemoryOps(r.memory, 'lookup', { source: '金句' }).hit, 'key line');
  assert.strictEqual(C.translationMemoryOps(r.memory, 'lookup', { source: '未有' }).hit, null);
  const ex = C.translationMemoryOps(r.memory, 'export', {});
  assert.strictEqual(C.translationMemoryOps({}, 'import', { text: ex.text }).imported, 1); });
ok('v2.1 security audit + dependencies + i18n/version', () => {
  const a = C.securityAuditV21({ hasCsp: false, project: { title: 'x', apiKey: 'sk-1234567890abcdef' } });
  assert.ok(a.rows.some(r => r.id === 'csp' && r.level === 'yellow'));
  assert.ok(a.dependencies.length >= 4 && a.note.includes('唔係正式'));
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v21Title', 'v21Cleanup', 'v21Scene', 'v21Speaker', 'v21Help', 'v21Security']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });

ok('v2.2 security audit CSP + headers example', () => {
  const a = C.securityAuditV22({ hasCsp: true, csp: C.CSP_POLICY_V22, project: { title: 'x' } });
  assert.ok(a.rows.find(r => r.id === 'csp').level === 'green');
  assert.ok(C.CSP_POLICY_V22.includes("object-src 'none'"));
  assert.ok(C.selfHostHeadersV22().some(x => x.startsWith('X-Content-Type-Options')));
  assert.ok(a.note.includes('唔係正式')); });
ok('v2.2 accessibility contrast + audit', () => {
  assert.ok(C.contrastRatioV22('#14231f', '#ff7a59') >= 4.5);
  assert.ok(C.contrastRatioV22('#ffffff', '#ff7a59') < 4.5);
  const a = C.accessibilityAuditV22({ unlabelledButtons: 0 });
  assert.ok(a.rows.filter(r => r.id.startsWith('contrast')).every(r => r.level === 'green'));
  assert.ok(a.note.includes('唔係 WCAG 認證')); });
ok('v2.2 jyutping search tone-insensitive + subtitle export', () => {
  const cues = [{ start: 0, end: 2, text: '記住金句' }, { start: 3, end: 5, text: '多謝大家' }];
  assert.strictEqual(C.jyutpingSearchV22(cues, 'gam geoi').hits.length, 1);
  assert.strictEqual(C.jyutpingSearchV22(cues, '金句').hits[0].matched, 'text');
  const ex = C.jyutpingSubtitleExportV22(cues, 'srt', {});
  assert.ok(ex.text.includes('gam1 geoi3') && ex.coverage > 0);
  assert.ok(ex.note.includes('覆核')); });
ok('v2.2 live markers CSV/JSON + highlight plan', () => {
  const csv = C.parseLiveMarkersV22('time,label,kind,weight\n00:10,開場,chapter,1\n90,高潮,danmaku,20\n95,好正,danmaku,15\n600,尾聲,chapter,1');
  assert.strictEqual(csv.markers.length, 4);
  const json = C.parseLiveMarkersV22(JSON.stringify([{ time: 30, text: '彈幕', count: 5 }]));
  assert.strictEqual(json.markers[0].kind, 'danmaku');
  const plan = C.liveHighlightPlanV22(csv.markers, { preset: 'live-short' });
  assert.ok(plan.suggestions.length >= 1 && plan.suggestions[0].start <= 90);
  assert.ok(plan.note.includes('唔保證')); });
ok('v2.2 cover variants safe-area + A/B csv', () => {
  const r = C.coverVariantsV22({ title: '講道精華' }, ['金句先行', '呢句說話好長好長好長好長好長好長好長好長好長好長好長好長'], {});
  assert.strictEqual(r.variants.length, 8);
  assert.ok(r.variants.some(v => !v.safe && v.warning));
  assert.ok(r.abCsv.startsWith('variant,title,layout'));
  assert.ok(r.variants[0].fileName.endsWith('.png')); });
ok('v2.2 perf audit + seo meta + i18n/version', () => {
  const p = C.perfAuditV22({ html: 300 * 1024, core: 300 * 1024, i18n: 90 * 1024, icons: 11 * 1024 });
  assert.ok(p.rows.every(r => r.level === 'green') && p.totalKb > 600);
  const s = C.seoMetaV22();
  assert.ok(s.url.startsWith('https://') && s.price === '0');
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v22Title', 'v22Name', 'v22Jyut', 'v22Live', 'v22Cover', 'v22Perf']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });



ok('v2.3 narration timing waveform gain + tts guide', () => {
  const plan = C.narrationPlanV23(['記住呢句金句。', { text: 'Hello world', rmsDb: -28 }], {});
  assert.strictEqual(plan.segments.length, 2);
  assert.ok(plan.segments[1].start > plan.segments[0].end);
  assert.strictEqual(plan.segments[1].gainDb, 12);
  assert.ok(C.narrationEstimateSec('記住呢句金句。') > 1);
  const wave = C.waveformPeaksV23([0, 0.5, -1, 0.25], 4);
  assert.strictEqual(wave.peaks.length, 4); assert.ok(wave.rmsDb < 0);
  const guide = C.ttsGuideV23({ system: true });
  assert.ok(guide.ready && guide.note.includes('唔自動下載')); });
ok('v2.3 subtitle animation ASS + speaker colours + reduced motion', () => {
  const cues = [{ start: 0, end: 2, text: '金句', speaker: 'A' },
                { start: 2, end: 4, text: '回應', speaker: 'B' }];
  const r = C.cuesToASSAnimV23(cues, 'pop-word', {});
  assert.ok(r.text.includes('\\fscx112') && r.text.includes('Dialogue:'));
  assert.notStrictEqual(C.speakerColorV23('A'), C.speakerColorV23('B'));
  const reduced = C.subtitleAnimPlanV23(cues, 'pop-word', { reduceMotion: true });
  assert.ok(reduced.items.every(x => x.preview === 'fade'));
  const tw = C.subtitleAnimPlanV23(cues, 'typewriter', {});
  assert.ok(tw.items[0].charMs >= 30); });
ok('v2.3 title animation safe area + brand', () => {
  const r = C.titleAnimPlanV23([{ preset: 'scripture', title: '本週金句', subtitle: '詩篇' },
    { preset: 'lower-third', title: '呢個標題好長'.repeat(8) }], { brand: { color: '#123456' } });
  assert.strictEqual(r.items[0].band, 'middle'); assert.strictEqual(r.items[0].color, '#123456');
  assert.ok(!r.items[1].safe && r.items[1].warning); });
ok('v2.3 data cards fit bar qr list', () => {
  const bar = C.dataCardPlanV23({ kind: 'bar', title: '比較',
    rows: [{ label: '今年', value: 30 }, { label: '舊年', value: 10 }] }, {});
  assert.strictEqual(bar.rows[0].barPct, 100); assert.strictEqual(bar.rows[1].barPct, 33);
  assert.ok(C.dataCardPlanV23({ kind: 'qr', title: '掃碼', qrText: 'https://example.com' }, {}).qrOk);
  assert.ok(!C.textFitV23('長'.repeat(80), 400, 60).fits); });
ok('v2.3 news mode sources ticker structure', () => {
  const r = C.newsModePlanV23({ headline: '今日重點', source: '官方',
    items: [{ title: '第一項', source: '官方公佈' }, { title: '第二項' }] });
  assert.strictEqual(r.missingSources, 1);
  assert.ok(r.ticker.includes('第一項') && r.segments[0].kind === 'headline');
  assert.ok(r.note.includes('唔抄')); });
ok('v2.3 interactive + sfx licence plan', () => {
  const card = C.interactiveCardPlanV23('poll', { options: ['A', 'B'] });
  assert.ok(card.note.includes('唔係平台真投票'));
  const sfx = C.sfxPlanV23([{ name: 'ding.mp3', at: 2 }, { name: 'pop.mp3', at: 4, licence: 'CC0' }]);
  assert.strictEqual(sfx.unlicensed, 1); assert.ok(sfx.sources.length >= 4); });
ok('v2.3 templates apply export import round trip + graphics', () => {
  const applied = C.applyProjectTemplateV23({ clips: [{ id: 'a' }], apiKey: '<redacted>' }, 'sermon');
  assert.strictEqual(applied.project.subAnim, 'keyword-zoom');
  assert.strictEqual(applied.project.clips.length, 1);
  const ex = C.templateExportV23(applied.project);
  assert.ok(!ex.text.includes('sk-secret'));
  const back = C.templateImportV23(ex.text, { clips: [{ id: 'b' }] });
  assert.ok(back.ok && back.project.templateV23 === 'sermon' && back.project.clips[0].id === 'b');
  assert.ok(!C.templateImportV23('{}', {}).ok);
  const gfx = C.graphicsAtV23({ graphicsV23: [{ kind: 'number', title: '增長', value: '30%', start: 1, dur: 4 }],
    newsV23: { headline: '重點', source: '官方', ticker: '重點', totalSec: 9 } }, 2, 720, 1280);
  assert.strictEqual(gfx.length, 2); });
ok('v2.3 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v23Title', 'v23Narr', 'v23SubAnim', 'v23News', 'v23Tpl']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });



ok('v2.4 QC black freeze safe sync loudness integrity', () => {
  const good = C.qcReportV24({ frames: [{ t: 0, luma: 90, hash: 'a' }, { t: 2, luma: 80, hash: 'b' }],
    cues: [{ text: '金句' }], audio: { lufs: -16, peakDb: -2, syncOffsetSec: 0.05 },
    file: { size: 102400, duration: 60, expectedDuration: 60 } });
  assert.strictEqual(good.grade, 'pass'); assert.strictEqual(good.score, 100);
  const bad = C.qcReportV24({ frames: [{ t: 0, luma: 0, hash: 'x' }, { t: 2, luma: 0, hash: 'x' },
      { t: 4, luma: 0, hash: 'x' }],
    cues: [{ text: '長'.repeat(50), yRatio: 0.97 }],
    audio: { lufs: -8, peakDb: 0.5, syncOffsetSec: 0.8 },
    file: { size: 0, duration: 10, expectedDuration: 60 } });
  assert.strictEqual(bad.grade, 'fail');
  assert.ok(bad.checks.every(c => c.level !== 'green' || c.fix === ''));
  assert.ok(bad.checks.find(c => c.id === 'black').fix); });
ok('v2.4 media library duplicates unused search tags', () => {
  const r = C.mediaLibraryV24([
    { id: 'a', name: '講道.mp4', size: 100, dur: 60, hash: 'h1', tags: ['講道'], favourite: true },
    { id: 'b', name: '講道 (1).mp4', size: 100, dur: 60, hash: 'h1' },
    { id: 'c', name: '敬拜.mp4', size: 200, dur: 30, tags: ['敬拜'] }],
    { usedIds: ['a'], query: '講道' });
  assert.strictEqual(r.duplicates.length, 1);
  assert.deepStrictEqual(r.unused, ['b', 'c']);
  assert.strictEqual(r.items.length, 2);
  assert.ok(r.note.includes('唔上傳')); });
ok('v2.4 batch projects isolate + schedule pause notification', () => {
  const b = C.batchProjectsV24([{ title: 'A' }, { title: 'B', missingMedia: ['x.mp4'] },
    { title: 'C', error: 'boom' }]);
  assert.deepStrictEqual(b.items.map(x => x.status), ['queued', 'blocked', 'failed']);
  assert.ok(b.items[0].publishPack.every(x => x.ready));
  const s = C.renderScheduleV24([{ title: '直片', estSec: 60 }, { title: '橫片', estSec: 30 }],
    { startAt: '2026-12-20T00:00:00Z', paused: true });
  assert.ok(s.items.every(x => x.status === 'paused'));
  assert.ok(s.items[1].scheduledAt > s.items[0].scheduledAt);
  assert.ok(s.notification.text.includes('直片') && s.note.includes('唔扮背景')); });
ok('v2.4 multilang alignment missing narration', () => {
  const r = C.multilangAlignV24([
    { lang: 'zh-Hant', cues: [{ start: 0, text: '金句' }, { start: 2, text: '信心' }] },
    { lang: 'en', cues: [{ start: 0.1, text: 'Verse' }, { start: 3.5, text: '' }] }],
    { narrationLangs: ['zh-Hant'] });
  assert.ok(r.rows[0].aligned); assert.ok(!r.rows[1].aligned);
  assert.strictEqual(r.rows[1].missing, 1);
  assert.ok(r.narration[0].ready && !r.narration[1].ready); });
ok('v2.4 chapter covers candidates safe filenames', () => {
  const r = C.chapterCoversV24([{ start: 0, end: 100, title: '開場' },
    { start: 100, end: 200, title: '長'.repeat(40) }], {});
  assert.strictEqual(r.items[0].candidates.length, 3);
  assert.ok(r.items[0].titleSafe); assert.ok(!r.items[1].titleSafe);
  assert.strictEqual(r.items[1].fileName, 'chapter-02-cover.png'); });
ok('v2.4 learning weights bounded reasons', () => {
  const r = C.learnWeightsV24([{ accepted: true, features: ['keyword'] },
    { accepted: true, features: ['keyword'] }, { accepted: false, features: ['brevity'] }]);
  assert.strictEqual(r.weights.keyword, 1.24);
  assert.strictEqual(r.weights.brevity, 0.88);
  assert.ok(r.reasons.find(x => x.feature === 'keyword').label.includes('加重'));
  const many = C.learnWeightsV24(Array(30).fill({ accepted: true, features: ['emotion'] }));
  assert.strictEqual(many.weights.emotion, 2); });
ok('v2.4 chapters rss parse + shift cues', () => {
  const ch = C.parseYouTubeChaptersV24('00:00 開場\n01:30 重點\n1:02:03 總結\n唔係章節');
  assert.strictEqual(ch.chapters.length, 3);
  assert.strictEqual(ch.chapters[1].end, 3723);
  const rss = C.podcastRssV24('<rss><channel><item><title>第一集</title>' +
    '<enclosure url="https://example.com/a.mp3"/></item></channel></rss>');
  assert.strictEqual(rss.items[0].title, '第一集');
  assert.ok(rss.note.includes('唔自動下載'));
  const shifted = C.shiftCuesV24([{ start: 1, end: 2, text: 'a' }], -2000);
  assert.strictEqual(shifted[0].start, 0); });
ok('v2.4 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v24Title', 'v24Qc', 'v24Lib', 'v24Batch', 'v24Import']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });



ok('v2.5 text edit delete mark reorder undo', () => {
  const cues = [{ start: 0, end: 2, text: '開場金句' }, { start: 2, end: 4, text: '贅詞嗯' },
    { start: 4, end: 7, text: '信心重點' }];
  const r = C.textEditV25(cues, { deleteIds: ['cue-2'], search: '金句', order: ['cue-3', 'cue-1'] });
  assert.deepStrictEqual(r.marked, ['cue-1']);
  assert.deepStrictEqual(r.segments.map(x => x.id), ['cue-3', 'cue-1']);
  assert.strictEqual(r.totalSec, 5);
  assert.strictEqual(r.original[1].text, '贅詞嗯');
  const back = C.textEditV25(cues, r.undo);
  assert.strictEqual(back.segments.length, 3); });
ok('v2.5 mixer solo pan eq ducking', () => {
  const r = C.mixerV25({ voice: { volumeDb: 0, pan: -0.5, eq: 'voice' },
    music: { volumeDb: -12 }, narration: { solo: true }, sfx: { mute: true } },
    { voiceRanges: [{ start: 5, end: 10 }] });
  assert.ok(r.tracks.find(x => x.id === 'voice').muted);
  assert.ok(!r.tracks.find(x => x.id === 'narration').muted);
  assert.ok(r.tracks.find(x => x.id === 'sfx').muted);
  assert.ok(r.duckCurve.some(x => x.musicDb === -22));
  const r2 = C.mixerV25({ voice: { eq: 'voice' } });
  assert.ok(r2.tracks[0].ffmpeg.includes('equalizer')); });
ok('v2.5 animated image estimate warnings', () => {
  const g = C.animatedImagePlanV25({ format: 'gif', width: 480, fps: 12, durSec: 3 });
  assert.strictEqual(g.height, 854); assert.strictEqual(g.frames, 36);
  const big = C.animatedImagePlanV25({ format: 'gif', width: 1080, fps: 30, durSec: 20 });
  assert.ok(big.warnings.length >= 1);
  const w = C.animatedImagePlanV25({ format: 'webp', width: 480, fps: 12, durSec: 3 });
  assert.ok(w.estBytes < g.estBytes); });
ok('v2.5 quote wall select brand zip', () => {
  const r = C.quoteWallV25([{ id: 'a', text: '信心係所望之事嘅實底' },
    { id: 'b', text: '感恩每一天' }], { color: '#123456' }, { selected: ['a'] });
  assert.strictEqual(r.cards.length, 2); assert.strictEqual(r.chosen, 1);
  assert.deepStrictEqual(r.zipEntries, ['quote-wall-01.png']);
  assert.strictEqual(r.cards[0].color, '#123456'); });
ok('v2.5 auto chapters titles timecodes', () => {
  const cues = [];
  for (let i = 0; i < 20; i++) cues.push({ start: i * 30, end: i * 30 + 25,
    text: i < 10 ? '信心 盼望 信心' : '感恩 喜樂 感恩' });
  const r = C.autoChapterTitlesV25(cues, { count: 2 });
  assert.strictEqual(r.chapters.length, 2);
  assert.ok(r.chapters[0].title.includes('信心'));
  assert.ok(r.timecodes.startsWith('00:00 '));
  assert.strictEqual(C.autoChapterTitlesV25([]).chapters.length, 0); });
ok('v2.5 style wall contrast apply data', () => {
  const r = C.subtitleStyleWallV25({});
  assert.strictEqual(r.rows.length, C.SUB_STYLE_PRESETS.length);
  assert.ok(r.rows.every(x => x.sample && x.contrast != null));
  assert.ok(r.recommended); });
ok('v2.5 audio edition metadata estimate', () => {
  const r = C.audioEditionPlanV25({ format: 'm4a', durSec: 600, title: '講道',
    chapters: [{ start: 0, title: '開場' }, { start: 300, title: '重點' }] });
  assert.strictEqual(r.format, 'm4a'); assert.ok(r.estMB > 9);
  assert.ok(r.metadata.includes('[CHAPTER]') && r.metadata.includes('title=重點'));
  assert.strictEqual(r.cover.w, 1400); });
ok('v2.5 command palette search recent conflicts', () => {
  const r = C.commandPaletteV25('混音', { recentProjects: [{ title: '講道一' }],
    customShortcuts: { a: 'Ctrl+K', b: 'ctrl+k' } });
  assert.ok(r.hits.some(x => x.id === 'mixer'));
  assert.strictEqual(r.recent[0].title, '講道一');
  assert.strictEqual(r.conflicts.length, 1); });
ok('v2.5 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v25Title', 'v25Text', 'v25Mixer', 'v25Gif', 'v25Cmd']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });



ok('v2.6 proxy mapping ready stale export-original', () => {
  const r = C.proxyMediaV26([
    { mediaId: 'a', name: '講道.mp4', w: 3840, h: 2160, dur: 3600, proxyDur: 3600 },
    { mediaId: 'b', name: '教學.mov', w: 1920, h: 1080, dur: 600, proxyDur: 300 },
    { mediaId: 'c', name: '細片.mp4', w: 640, h: 360, dur: 30 }]);
  assert.strictEqual(r.rows[0].status, 'ready');
  assert.strictEqual(r.rows[0].previewSource, '講道_proxy.mp4');
  assert.strictEqual(r.rows[0].exportSource, '講道.mp4');
  assert.strictEqual(r.rows[1].status, 'stale');
  assert.strictEqual(r.rows[1].previewSource, '教學.mov');
  assert.strictEqual(r.ready, 1); assert.strictEqual(r.stale, 1);
  assert.ok(r.batchCommand.includes('--proxy-batch')); });
ok('v2.6 project health detect and safe fix with backup', () => {
  const proj = { title: '測試', fps: 17, quality: '999p', format: '3:2', targetSec: 60,
    clips: [{ id: 'c1', mediaId: 'm1', name: 'a.mp4', in: 10, out: 5 }],
    subTracks: [{ cues: [{ start: 0, end: 3, text: '一' }, { start: 2, end: 2, text: '二' }] }],
    music: { name: 'bgm.mp3' }, broll: [{ name: 'stock.mp4' }] };
  const h = C.projectHealthV26(proj, { availableIds: [] });
  const kinds = h.issues.map(x => x.kind);
  ['missing-media', 'time-inverted', 'cue-overlap', 'cue-inverted', 'licence-missing', 'export-conflict']
    .forEach(k => assert.ok(kinds.includes(k), k));
  const r = C.applyHealthFixV26(proj);
  assert.strictEqual(r.backup.fps, 17);
  assert.strictEqual(r.project.fps, 30);
  assert.strictEqual(r.project.quality, '1080p');
  assert.ok(r.project.clips[0].out > r.project.clips[0].in);
  const cues = r.project.subTracks[0].cues;
  assert.ok(cues[1].start >= cues[0].end && cues[1].end > cues[1].start);
  assert.ok(r.skipped.length >= 2);
  assert.ok(!r.after.issues.some(x => x.fixable)); });
ok('v2.6 encrypted backup roundtrip wrong password no keys', async () => {
  const proj = { title: '講道', clips: [], agents: [{ name: 'x', key: 'sk-secretsecretsecret' }],
    apiKey: 'sk-secretsecretsecret' };
  const enc = await C.encryptBackup(proj, 'correct-horse');
  assert.ok(enc.ok);
  const chk = C.backupEnvelopeCheckV26(enc.envelope);
  assert.ok(chk.ok && !chk.containsKeyLike);
  assert.ok(!JSON.stringify(enc.envelope).includes('sk-secret'));
  const dec = await C.decryptBackup(enc.envelope, 'correct-horse');
  assert.ok(dec.ok && dec.project.title === '講道');
  assert.ok(!JSON.stringify(dec.project).includes('sk-secret'));
  const bad = await C.decryptBackup(enc.envelope, 'wrong-password');
  assert.ok(!bad.ok);
  assert.ok(!C.backupEnvelopeCheckV26({ magic: 'x' }).ok); });
ok('v2.6 naming template variables collision batch', () => {
  const one = C.namingTemplateV26('{date}_{project}_{platform}_{ratio}_{version}',
    { date: '2026-12-20', project: '講道 精華', platform: 'shorts', ratio: '9:16' }, []);
  assert.strictEqual(one.name, '2026_12_20_講道_精華_shorts_9x16_v' + C.VERSION + '.mp4');
  const batch = C.namingBatchV26('{project}_{platform}',
    [{ project: '講道', platform: 'shorts' }, { project: '講道', platform: 'shorts' }],
    ['講道_shorts.mp4']);
  assert.deepStrictEqual(batch.names, ['講道_shorts-2.mp4', '講道_shorts-3.mp4']); });
ok('v2.6 format guide honest support', () => {
  const pro = C.formatGuideV26('講道.mov', 'prores');
  assert.strictEqual(pro.label, 'ProRes'); assert.ok(!pro.likelyPlayable);
  assert.ok(pro.browser.includes('未探測'));
  assert.ok(pro.transcodeCommand.includes('--transcode'));
  const hevc = C.formatGuideV26('片.mp4', 'hevc', { canPlay: false });
  assert.ok(hevc.browser.includes('唔可播'));
  const av1 = C.formatGuideV26('片.webm', 'av1', { canPlay: true });
  assert.ok(av1.likelyPlayable);
  const unk = C.formatGuideV26('片.xyz', '');
  assert.ok(unk.risk.includes('唔扮支援')); });
ok('v2.6 comment deep link roundtrip', () => {
  const r = C.commentLinkV26({ id: 'c9', t: 83.5, text: '呢度好', target: 'clip', targetId: 'k1' },
    'https://example.com/app/#old');
  assert.ok(r.url.includes('#t=83.50') && r.url.includes('comment=c9'));
  assert.ok(r.shareText.includes('1:23'));
  const back = C.parseCommentLinkV26(r.url);
  assert.ok(back.ok && back.t === 83.5 && back.commentId === 'c9' && back.targetId === 'k1');
  assert.ok(!C.parseCommentLinkV26('#hello').ok); });
ok('v2.6 cover layout wrap scale contrast batch consistency', () => {
  const r = C.coverLayoutV26(['信心盼望感恩喜樂平安健康幸福美滿長長標題測試文字',
    '短標題'], { ratio: '9:16', fg: '#ffffff', bg: '#0b5d4e' });
  assert.strictEqual(r.rows.length, 2);
  assert.ok(r.rows[0].lines.length >= 2 && r.rows[0].lines.length <= 3);
  assert.strictEqual(r.rows[0].batchFontPx, r.rows[1].batchFontPx);
  assert.ok(r.rows[0].contrastOk && r.contrast >= 4.5);
  const bad = C.coverLayoutV26(['標題'], { fg: '#ffffff', bg: '#eeeeee' });
  assert.ok(!bad.rows[0].contrastOk); });
ok('v2.6 first screen audit', () => {
  const good = C.firstScreenAuditV26({ stepChips: 5, openDetails: 1, totalDetails: 90,
    overflow: false, hasSearch: true, domNodes: 4000, cards: 25 });
  assert.strictEqual(good.green, good.total);
  const bad = C.firstScreenAuditV26({ stepChips: 0, openDetails: 20, overflow: true,
    hasSearch: false, domNodes: 9000, cards: 60 });
  assert.ok(bad.green < bad.total); });
ok('v2.6 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v26Title', 'v26Proxy', 'v26Health', 'v26Backup', 'v26Audit']
    .forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });


ok('v2.7 trial checklist toggle sample', () => {
  let r = C.trialToggleV27({}, 'import');
  assert.strictEqual(r.checklist.doneCount, 1);
  r = C.trialToggleV27(r.state, 'import');
  assert.strictEqual(r.checklist.doneCount, 0);
  assert.ok(!C.trialToggleV27({}, 'nope').ok);
  const s = C.trialSampleV27();
  assert.ok(s.project.clips.length >= 2 && s.checklist.total === 8); });
ok('v2.7 issue report redacts privacy', () => {
  const r = C.issueReportV27({ device: 'mail a@b.com 91234567 /home/kenny/x',
    actual: 'key ' + 'sk-' + '1'.repeat(24) + ' failed', trial: { done: { import: true } } });
  assert.ok(!r.text.includes('a@b.com') && !r.text.includes('91234567'));
  assert.ok(!r.text.includes('/home/kenny') && !/sk-[A-Za-z0-9]{20}/.test(r.text));
  assert.ok(r.text.includes('1/8')); });
ok('v2.7 perf modes recommend', () => {
  assert.strictEqual(C.perfModeV27({ mobile: true, hardwareConcurrency: 4 }).recommended, 'low');
  assert.strictEqual(C.perfModeV27({ hardwareConcurrency: 8, deviceMemory: 16 }).recommended, 'high');
  assert.strictEqual(C.perfModeV27({}).recommended, 'balanced');
  const chosen = C.perfModeV27({ mobile: true }, 'high');
  assert.strictEqual(chosen.mode.id, 'high');
  assert.ok(C.perfModeV27({ media: [{ sizeMB: 3000 }] }).memory.level === 'high'); });
ok('v2.7 history list preview jump', () => {
  let h = C.historyOpsV27([], 'push', { label: '初版', state: { title: 'A', clips: [] } }).entries;
  h = C.historyOpsV27(h, 'push', { label: '加片', state: { title: 'A',
    clips: [{ in: 0, out: 5 }], subTracks: [{ cues: [{ text: 'x' }] }] } }).entries;
  const list = C.historyOpsV27(h, 'list');
  assert.strictEqual(list.entries.length, 2);
  assert.strictEqual(list.entries[1].summary.clips, 1);
  const prev = C.historyOpsV27(h, 'preview', { index: 0, current: h[1].state });
  assert.strictEqual(prev.preview.clipDelta, -1);
  assert.strictEqual(prev.state, undefined);
  const jump = C.historyOpsV27(h, 'jump', { index: 0, current: h[1].state });
  assert.ok(jump.ok && jump.state.title === 'A');
  assert.ok(!C.historyOpsV27(h, 'jump', { index: 9 }).ok); });
ok('v2.7 export presets pin apply export import', () => {
  let r = C.presetOpsV27(null, 'list');
  assert.ok(r.presets[0].pinned);
  r = C.presetOpsV27(r.presets, 'add', { preset: { id: 'mine', name: '教會直片',
    format: '9:16', quality: '720p', fps: 25, apiKey: 'should-drop' } });
  const mine = r.presets.find(x => x.id === 'mine');
  assert.ok(mine && !('apiKey' in mine));
  const applied = C.presetOpsV27(r.presets, 'apply', { id: 'mine' });
  assert.strictEqual(applied.applied.quality, '720p');
  const exp = C.presetOpsV27(r.presets, 'export');
  assert.ok(!exp.json.includes('preset-shorts'));
  const imp = C.presetOpsV27(null, 'import', { json: exp.json });
  assert.ok(imp.ok && imp.presets.some(x => x.id === 'mine'));
  assert.ok(!C.presetOpsV27(null, 'import', { json: '{bad' }).ok);
  const del = C.presetOpsV27(r.presets, 'remove', { id: 'preset-shorts' });
  assert.ok(del.presets.some(x => x.id === 'preset-shorts')); });
ok('v2.7 cross project search', () => {
  const projects = [{ id: 'p1', title: '信心講道', tags: ['教會'],
      transcript: '今日講信心同盼望', clips: [{ name: '開場', text: '金句信心', timelineStart: 12 }],
      subTracks: [{ cues: [{ text: '信心唔係感覺', start: 83.5 }] }] },
    { id: 'p2', title: '教學', subTracks: [{ cues: [{ text: '信心練習', start: 5 }] }] }];
  const r = C.projectSearchV27(projects, '信心');
  assert.ok(r.total >= 5);
  assert.ok(r.hits.some(h => h.projectId === 'p2' && h.t === 5));
  assert.ok(r.hits.some(h => h.field === 'subtitle' && h.time === '1:23'));
  assert.strictEqual(C.projectSearchV27(projects, '').hits.length, 0); });
ok('v2.7 batch proof skips scripture and locked', () => {
  const tracks = [{ cues: [
    { id: 'a', start: 0, text: '信心信心，，慢慢嚟  。' },
    { id: 'b', start: 3, text: '約翰福音 3:16 信心信心，，' },
    { id: 'c', start: 6, text: '感恩感恩，，', locked: true },
    { id: 'd', start: 9, text: '等 ５ 秒，畀 100 %' }] }];
  const plan = C.batchProofV27(tracks);
  assert.strictEqual(plan.lockedSkipped, 2);
  assert.ok(plan.suggestions.length >= 3);
  assert.ok(plan.suggestions.every(s => s.cueIndex !== 1 && s.cueIndex !== 2));
  const one = plan.suggestions[0];
  const applied = C.applyProofV27(tracks, [one.id]);
  assert.strictEqual(applied.applied, 1);
  assert.strictEqual(applied.tracks[0].cues[1].text, tracks[0].cues[1].text); });
ok('v2.7 read aloud queue', () => {
  const r = C.readAloudQueueV27([{ text: '記住呢句金句', t: 0 }, '', { text: '慢慢嚟' }],
    { rate: 3, volume: 2 });
  assert.strictEqual(r.queue.length, 2);
  assert.strictEqual(r.rate, 2); assert.strictEqual(r.volume, 1);
  assert.ok(r.totalEstSec > 0 && r.note.includes('系統語音')); });
ok('v2.7 tutorial progress badge skip reset', () => {
  let s = {};
  ['import', 'settings', 'keywords', 'essence', 'export'].forEach(id => {
    s = C.tutorialProgressV27(s, 'done', id).state; });
  const done = C.tutorialProgressV27(s, 'list');
  assert.ok(done.complete && done.badge.includes('完成') && done.percent === 100);
  const skipped = C.tutorialProgressV27({}, 'skip');
  assert.ok(skipped.state.skipped && !skipped.complete);
  const reset = C.tutorialProgressV27(s, 'reset');
  assert.strictEqual(reset.doneCount, 0); });
ok('v2.7 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v27Title', 'v27Trial', 'v27Perf', 'v27Hist', 'v27Preset', 'v27Search', 'v27Proof',
   'v27Read', 'v27Tut'].forEach(k => Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });

ok('v2.8 archive search unarchive export strips media and keys', () => {
  const proj = { title: '信心講道', tags: ['教會'], clips: [{ name: 'a', dataUrl: 'data:video/mp4;base64,AAAA' }],
    subTracks: [{ cues: [{ text: '信心', start: 0 }] }],
    agents: [{ name: 'x', key: 'sk-' + 'a'.repeat(24) }] };
  let r = C.archiveOpsV28([], 'archive', { project: proj, id: 'a1' });
  assert.strictEqual(r.entries.length, 1);
  assert.ok(!JSON.stringify(r.entries).includes('data:video'));
  assert.ok(!JSON.stringify(r.entries).includes('sk-'));
  const found = C.archiveOpsV28(r.entries, 'search', { query: '教會' });
  assert.strictEqual(found.results.length, 1); assert.strictEqual(found.archivedCount, 1);
  const un = C.archiveOpsV28(r.entries, 'unarchive', { id: 'a1' });
  assert.ok(un.ok && un.project.title === '信心講道');
  const exp = C.archiveOpsV28(r.entries, 'export');
  assert.ok(exp.ok && exp.verifiedClean && !exp.json.includes('data:video')); });
ok('v2.8 export history reuse csv stats', () => {
  let r = C.exportHistoryV28([], 'add', { id: 'e1', fileName: 'a.mp4', platform: 'shorts',
    format: '9:16', quality: '720p', fps: 30, durSec: 42, qcScore: 90,
    settings: { platform: 'shorts', format: '9:16', quality: '720p', apiKey: 'x' } });
  r = C.exportHistoryV28(r.entries, 'add', { id: 'e2', fileName: 'b.mp4', qcScore: 70 });
  const list = C.exportHistoryV28(r.entries, 'list');
  assert.strictEqual(list.stats.total, 2); assert.strictEqual(list.stats.avgQc, 80);
  assert.ok(list.csv.includes('"a.mp4"') && list.csv.startsWith('time,fileName'));
  const reuse = C.exportHistoryV28(r.entries, 'reuse', { id: 'e1' });
  assert.ok(reuse.ok && reuse.settings.quality === '720p' && !('apiKey' in reuse.settings)); });
ok('v2.8 privacy audit report honest', () => {
  const r = C.privacyAuditV28({ agentCount: 2, thirdPartyRequests: 0,
    csp: "object-src 'none'", exportSample: { agents: [{ key: 'sk-x' }] } });
  assert.ok(r.green >= 4 && r.text.includes('唔係正式'));
  assert.ok(!r.text.includes('sk-x'));
  assert.strictEqual(JSON.parse(r.json).formalAudit, false); });
ok('v2.8 offline check missing stale features', () => {
  const okR = C.offlineCheckV28({ cachedUrls: ['index.html','core.js','i18n.js','manifest.webmanifest'],
    cacheName: 'essencecut-v' + C.VERSION, online: false });
  assert.ok(okR.ready && okR.missing.length === 0);
  assert.ok(okR.features.some(f => f.id === 'cloud-ai' && !f.offline));
  const bad = C.offlineCheckV28({ cachedUrls: ['index.html'], cacheName: 'essencecut-v2.7.0' });
  assert.ok(!bad.ready && bad.stale && bad.missing.includes('./core.js'));
  assert.strictEqual(C.offlineCheckV28({}).ready, null); });
ok('v2.8 glossary consistency lock export import', () => {
  const tracks = [{ cues: [{ text: '耶穌基督嘅恩典', start: 0 },
    { text: '約翰福音 3:16', start: 3 }, { text: '普通一句', start: 6 }] }];
  const r = C.glossaryV28([{ from: '耶穌基督', to: '主耶穌', locked: true }], tracks);
  assert.strictEqual(r.issues.length, 1);
  assert.ok(r.issues[0].suggestion.includes('主耶穌'));
  assert.ok(r.json.includes('主耶穌') && r.csv.includes('耶穌基督'));
  const imp = C.glossaryV28('from,to\n"恩典","恩惠"\n', tracks);
  assert.strictEqual(imp.entries[0].to, '恩惠');
  const locked = C.lockProperNamesV28(tracks, ['主耶穌', '恩典']);
  assert.ok(locked.tracks[0].cues[0].locked && locked.tracks[0].cues[1].locked);
  assert.ok(!locked.tracks[0].cues[2].locked); });
ok('v2.8 speaker colours contrast colourblind tag', () => {
  const r = C.speakerColorsV28(['阿明', '阿珍', '阿明', '牧師']);
  assert.strictEqual(r.rows.length, 3);
  assert.ok(r.rows.every(x => x.contrastOk && x.tag.includes(x.speaker)));
  assert.strictEqual(new Set(r.rows.map(x => x.color)).size, 3);
  const many = C.speakerColorsV28(Array.from({ length: 10 }, (_, i) => 'S' + i));
  assert.ok(many.warnings.some(w => w.includes('重用'))); });
ok('v2.8 clip preview plan cover linkage batch', () => {
  const r = C.clipPreviewPlanV28([{ name: '金句段', start: 10, end: 16 },
    { name: '應用段', start: 30, end: 34 }], { format: 'webp', ratio: '9:16' });
  assert.strictEqual(r.items.length, 2);
  assert.ok(r.items[0].fileName.endsWith('.webp') && r.items[0].coverCandidates.length === 3);
  assert.ok(r.items[0].coverPick > 10 && r.totalEstMB > 0); });
ok('v2.8 shortcut practice conflicts cheatsheet', () => {
  const r = C.shortcutPracticeV28({ '自訂動作': 'Space' }, { seed: 1 });
  assert.ok(r.conflicts.some(c => c.keys === 'space'));
  assert.ok(r.quiz.length >= 5 && r.cheatSheet.includes('小抄'));
  assert.ok(r.checkAnswer(' ctrl/⌘+z ', 'Ctrl/⌘+Z'));
  assert.ok(!r.checkAnswer('S', 'Space')); });
ok('v2.8 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v28Title','v28Archive','v28ExportHist','v28Privacy','v28Offline','v28Glossary',
   'v28Speaker','v28ClipPrev','v28Shortcut'].forEach(k =>
   Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.ok(['2.8.0','3.0.0','3.1.0','3.2.0'].includes(C.VERSION));
  console.log('   i18n keys per language:', counts[0]); });

console.log('\nV2.8 total core tests: ' + n);

ok('v2.9 translation memory suggest apply export import', () => {
  const learned = C.tmV29([], 'learn', { pairs: [
    { source: '信心可以移山', target: 'Faith can move mountains', lang: 'en', apiKey: 'x' },
    { source: '愛係永不止息', target: 'Love never fails', lang: 'en' }] });
  assert.strictEqual(learned.entries.length, 2);
  const sug = C.tmV29(learned.entries, 'suggest',
    { sentences: ['信心可以移山', '信心可以移大山', '完全唔同嘅一句說話內容'], lang: 'en' });
  assert.ok(sug.suggestions[0].suggestion.exact);
  assert.ok(sug.suggestions[1].suggestion.similarity >= 0.5);
  assert.strictEqual(sug.suggestions[2].suggestion, null);
  const applied = C.tmV29(learned.entries, 'apply',
    { sentences: ['信心可以移山', '愛係永不止息'], accepted: [0], lang: 'en' });
  assert.strictEqual(applied.sentences[0], 'Faith can move mountains');
  assert.strictEqual(applied.sentences[1], '愛係永不止息');
  const exp = C.tmV29(learned.entries, 'export');
  assert.ok(!exp.text.includes('apiKey'));
  const imp = C.tmV29([], 'import', { text: exp.text });
  assert.strictEqual(imp.imported, 2);
  assert.strictEqual(C.tmV29([], 'import', { text: 'bad' }).ok, false); });
ok('v2.9 cover series consistent safe list', () => {
  const r = C.coverSeriesV29(['信心之路', '愛與盼望同行嘅旅程', '長'.repeat(200)], {});
  assert.strictEqual(r.rows.length, 3); assert.ok(r.consistent);
  assert.ok(r.rows.every(x => x.fontPx === r.fontPx && x.layout === r.layout));
  assert.ok(r.rows[0].safe && r.list.includes('cover-01'));
  assert.ok(r.rows[2].warning || !r.rows[2].fits); });
ok('v2.9 template library search fav export import', () => {
  let user = C.templateLibraryV29([], 'add', { template:
    { id: 'mine', label: '我嘅講道範本', category: 'sermon', format: '9:16', apiKey: 'secret' } }).user;
  assert.ok(!('apiKey' in user[0]));
  user = C.templateLibraryV29(user, 'fav', { id: 'mine' }).user;
  const r = C.templateLibraryV29(user, 'search', { query: '講道' });
  assert.ok(r.results.some(x => x.id === 'mine' && x.favourite && x.preview.includes('9:16')));
  assert.ok(r.results.some(x => x.builtin));
  const exp = C.templateLibraryV29(user, 'export');
  assert.ok(!exp.text.includes('secret'));
  assert.strictEqual(C.templateLibraryV29([], 'import', { text: exp.text }).imported, 1); });
ok('v2.9 waveform edit merge filters kept', () => {
  const r = C.waveformEditV29([
    { type: 'cut', start: 2, end: 4 }, { type: 'cut', start: 3, end: 5 },
    { type: 'mute', start: 6, end: 7 }, { type: 'fade-in', start: 0, end: 1 },
    { type: 'marker', start: 8, end: 8.1 }, { type: 'bad', start: 9, end: 8 }],
    { duration: 10 });
  assert.strictEqual(r.cuts.length, 1); assert.strictEqual(r.cutSec, 3);
  assert.strictEqual(r.keptSec, 7); assert.strictEqual(r.markers.length, 1);
  assert.ok(r.ffmpegAudioFilters.some(f => f.includes('volume=0')));
  assert.ok(r.ffmpegAudioFilters.some(f => f.includes('afade=t=in'))); });
ok('v2.9 subtitle rhythm heat split presets', () => {
  const cues = [{ start: 0, end: 2, text: '短句' },
    { start: 2, end: 3, text: '呢一句非常之長而且講得好快好快好快，要拆開先睇得切' }];
  const elder = C.subtitleRhythmV29(cues, { preset: 'elder' });
  assert.strictEqual(elder.maxCps, 8); assert.strictEqual(elder.hotCount, 1);
  assert.ok(elder.heatmap.includes('🔴') && elder.rows[1].splitSuggestion.includes('⏎'));
  const fast = C.subtitleRhythmV29(cues, { preset: 'fast' });
  assert.ok(fast.maxCps > elder.maxCps); });
ok('v2.9 version compare merge dedupe keywords', () => {
  const a = [{ start: 0, end: 10, text: '信心金句', score: 80 },
             { start: 20, end: 30, text: '應用', score: 60 }];
  const b = [{ start: 0, end: 10, text: '信心金句', score: 80 },
             { start: 40, end: 45, text: '盼望', score: 90 }];
  const r = C.versionCompareV29([{ name: 'A', clips: a }, { name: 'B', clips: b }],
    { mustHave: '信心,盼望', mergeIndexes: [0, 1] });
  assert.strictEqual(r.rows[0].keywordCoverage, 50);
  assert.strictEqual(r.rows[1].avgScore, 85); assert.strictEqual(r.bestScore, 'B');
  assert.strictEqual(r.merged.clipCount, 3); assert.strictEqual(r.merged.durSec, 25); });
ok('v2.9 export verify deviation qc history advice', () => {
  const r = C.exportVerifyV29({ ok: true, fileName: 'a.mp4', estMB: 10, actualMB: 15,
    durSec: 60, qcInput: { frames: [{ t: 0, luma: 100, hash: 'a' }],
      audio: { lufs: -16, peakDb: -2, syncOffsetSec: 0 },
      file: { size: 1000, duration: 60, expectedDuration: 60 }, cues: [] } }, []);
  assert.strictEqual(r.deviationPct, 50);
  assert.ok(r.advice.some(x => x.includes('50%')));
  assert.strictEqual(r.history.length, 1);
  assert.strictEqual(r.entry.qcScore, r.qc.score);
  const fail = C.exportVerifyV29({ ok: false, qcInput: { file: { size: 0 } } }, []);
  assert.ok(!fail.ok && fail.advice.some(x => x.includes('重試'))); });
ok('v2.9 a11y audit focus labels contrast touch jump', () => {
  const r = C.a11yAuditV29({ positiveTabindex: 2, unlabelled: ['btnX'],
    contrastPairs: [['#14231f', '#ffffff', '正文'], ['#aaaaaa', '#ffffff', '淺灰']],
    touchTargets: [{ id: 'smallBtn', w: 30, h: 30 }, { id: 'bigBtn', w: 80, h: 48 }] });
  assert.ok(r.rows.find(x => x.id === 'focus-order').level === 'yellow');
  assert.ok(r.rows.find(x => x.id === 'labels').detail.includes('btnX'));
  assert.ok(r.rows.find(x => x.id === 'contrast-淺灰').level === 'yellow');
  const touch = r.rows.find(x => x.id === 'touch');
  assert.ok(touch.level === 'yellow' && touch.jump === 'smallBtn');
  assert.ok(r.score < 100 && r.note.includes('唔係 WCAG 認證'));
  const good = C.a11yAuditV29({});
  assert.strictEqual(good.score, 100); });
ok('v2.9 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v29Title','v29Tm','v29Cover','v29Tpl','v29Wave','v29Rhythm','v29Compare',
   'v29Verify','v29A11y'].forEach(k =>
   Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.strictEqual(C.VERSION, '3.2.0');
  console.log('   i18n keys per language:', counts[0]); });



ok('v3.0 dashboard completion next steps', () => {
  const p = { title: '測試', format: '9:16', quality: '1080p', keep: '信心',
    clips: [{ in: 0, out: 10, text: '信心金句' }],
    subTracks: [{ cues: [{ start: 0, end: 2, text: '信心' }] }] };
  const r = C.dashboardV30(p, { missingMedia: [], qcScore: 90,
    exportHistory: [{ fileName: 'a.mp4', qcScore: 90 }], archives: [{}] });
  assert.strictEqual(r.completion, 100); assert.strictEqual(r.counts.green, 6);
  assert.strictEqual(r.nextSteps.length, 0);
  const empty = C.dashboardV30({}, {});
  assert.ok(empty.completion < 50 && empty.nextSteps[0].id === 'highlights');
  assert.ok(empty.sections.find(s => s.id === 'media').level === 'yellow'); });
ok('v3.0 publish check bundle privacy qc jumps', () => {
  const p = { title: '測試', format: '9:16', quality: '1080p', platform: 'tiktok',
    clips: [{ in: 0, out: 30, text: '信心' }],
    subTracks: [{ cues: [{ start: 0, end: 2, text: '信心' }] }] };
  const r = C.publishCheckV30(p, { platform: 'tiktok', qcScore: 90 });
  assert.strictEqual(r.rows.length, 8);
  assert.ok(r.bundleFiles.includes('05-subtitles.srt'));
  assert.ok(r.rows.every(x => x.target));
  assert.strictEqual(r.canPublish, r.counts.red === 0);
  const bad = C.publishCheckV30(Object.assign({}, p,
    { title: '聯絡 test@example.com' }), { platform: 'tiktok' });
  assert.ok(bad.rows.find(x => x.id === 'privacy').level === 'red');
  assert.strictEqual(bad.canPublish, false);
  assert.ok(bad.note.includes('唔自動上載')); });
ok('v3.0 feature navigation general advanced favourites recent', () => {
  const gen = C.featureNavV30('', { mode: 'general' });
  const adv = C.featureNavV30('', { mode: 'advanced' });
  assert.ok(gen.visibleCount < adv.visibleCount);
  assert.ok(gen.results.every(f => f.common));
  assert.strictEqual(adv.visibleCount, C.FEATURE_CATALOG_V30.length);
  const search = C.featureNavV30('字幕', { mode: 'advanced' });
  assert.ok(search.results.length >= 3 && search.groups.subtitle);
  let st = C.featureNavOpsV30({}, 'fav', 'tm').state;
  st = C.featureNavOpsV30(st, 'use', 'tm').state;
  const withFav = C.featureNavV30('', { mode: 'general',
    favorites: st.favorites, recent: st.recent });
  assert.ok(withFav.results.some(f => f.id === 'tm' && f.favourite && f.recent));
  assert.strictEqual(C.featureNavOpsV30(st, 'fav', 'nope').ok, false); });
ok('v3.0 parity report handover honest differences', () => {
  const r = C.parityReportV30({ projectTitle: '講道 精華' });
  assert.ok(r.rows.length >= 8 && r.counts.different >= 3);
  assert.ok(r.rows.find(x => x.id === 'transcribe').web === 'partial');
  assert.ok(r.handover.includes('--doctor') && r.handover.includes('--qc'));
  assert.ok(r.note.includes('唔扮')); });
ok('v3.0 performance budget levels advice', () => {
  const good = C.perfBudgetV30({ html: 390 * 1024, core: 430 * 1024,
    i18n: 120 * 1024, icons: 20 * 1024, dom: 3800, resources: 6, thirdParty: 0 });
  assert.strictEqual(good.counts.red, 0); assert.ok(good.ok);
  const bad = C.perfBudgetV30({ html: 900 * 1024, core: 900 * 1024,
    i18n: 300 * 1024, dom: 9000, resources: 40, thirdParty: 5 });
  assert.ok(bad.counts.red >= 4 && !bad.ok);
  assert.ok(bad.rows.find(x => x.id === 'third-party').advice.includes('追蹤'));
  assert.ok(good.note.includes('唔扮分數')); });
ok('v3.0 docs search trilingual faq troubleshoot', () => {
  const zh = C.docsSearchV30('故障', 'zh-Hant');
  assert.ok(zh.results.some(x => x.id === 'troubleshoot'));
  const en = C.docsSearchV30('desktop', 'en');
  assert.ok(en.results.some(x => x.id === 'parity'));
  assert.ok(en.results[0].title.length > 0);
  const faq = C.docsSearchV30('Key', 'zh-Hans');
  assert.ok(faq.results.some(x => x.id === 'faq-keys'));
  assert.strictEqual(C.docsSearchV30('不存在詞彙xyz', 'en').results.length, 0); });
ok('v3.0 learning paths progress toggle reset', () => {
  let r = C.learningPathV30({});
  assert.strictEqual(r.paths.length, 4);
  assert.deepStrictEqual(r.paths.map(p => p.id),
    ['beginner', 'church', 'teaching', 'news']);
  r = C.learningPathV30(r.state, 'toggle', 'beginner', 'import');
  assert.strictEqual(r.paths[0].doneCount, 1);
  assert.strictEqual(r.paths[0].percent, 25);
  r = C.learningPathV30(r.state, 'toggle', 'beginner', 'import');
  assert.strictEqual(r.paths[0].doneCount, 0);
  C.LEARNING_PATHS_V30[1].steps.forEach(s => {
    r = C.learningPathV30(r.state, 'toggle', 'church', s.id); });
  assert.ok(r.paths[1].complete);
  r = C.learningPathV30(r.state, 'reset', 'church');
  assert.strictEqual(r.paths[1].doneCount, 0); });
ok('v3.0 milestone report unverified trial no secrets', () => {
  const fakeKey = 'sk-' + 'a'.repeat(24);
  const r = C.milestoneReportV30({ title: '測試 ' + fakeKey, format: '9:16',
    clips: [{ in: 0, out: 10, text: '信心' }],
    subTracks: [{ cues: [{ start: 0, end: 2, text: '信心' }] }] },
    { missingMedia: [], qcScore: 90, trialState: { done: { import: true } } });
  assert.ok(r.text.includes('v3.2.0') && r.text.includes('未驗清單'));
  assert.ok(r.text.includes('真長片') && r.text.includes('☑ 匯入真長片'));
  assert.ok(!r.text.includes(fakeKey) && !r.json.includes(fakeKey));
  assert.strictEqual(r.featureCount, C.FEATURE_CATALOG_V30.length);
  assert.ok(r.unverified.length >= 8); });
ok('v3.0 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v30Title','v30Dash','v30Pub','v30Nav','v30Parity','v30Budget','v30Docs',
   'v30Learn','v30Mile'].forEach(k =>
   Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.strictEqual(C.VERSION, '3.2.0');
  console.log('   i18n keys per language:', counts[0]); });

console.log('\nV3.0 total core tests: ' + n);

ok('v3.1 trial wizard pass conditions rescue report', () => {
  const empty = C.trialWizardV31({ title: 'x', clips: [] }, {});
  assert.strictEqual(empty.currentStep, 'import');
  assert.strictEqual(empty.doneCount, 0);
  assert.ok(empty.steps.every(s => s.pass && s.rescue && s.target));
  const p = { title: '講道 test@example.com', clips: [
      { id: 'a', mediaId: 'm1', kind: 'video', in: 0, out: 10 },
      { id: 'b', mediaId: 'm1', kind: 'video', in: 10, out: 20 }],
    subTracks: [{ lang: 'zh-Hant', cues: [{ start: 0, end: 2, text: '信心' }] }] };
  let st = C.trialWizardOpsV31({}, 'toggle', 'report', '打電話 91234567').state;
  const r = C.trialWizardV31(p, st, { exportHistory: [{ qcScore: 88 }] });
  assert.strictEqual(r.doneCount, 7); assert.ok(r.complete);
  assert.ok(r.report.includes('試用報告') && !r.report.includes('test@example.com'));
  assert.ok(!r.report.includes('91234567'));
  assert.strictEqual(C.trialWizardOpsV31(st, 'toggle', 'nope').ok, false);
  st = C.trialWizardOpsV31(st, 'reset').state;
  assert.deepStrictEqual(st.done, {}); });
ok('v3.1 error rescue search diagnostic pack redacted', () => {
  assert.ok(C.errorRescueV31('輸出失敗').results.some(e => e.code === 'EXPORT-FAILED'));
  assert.ok(C.errorRescueV31('HEVC').results.some(e => e.code === 'CODEC-UNSUPPORTED'));
  assert.strictEqual(C.errorRescueV31('不存在xyz').results.length, 0);
  const fakeKey = 'sk-' + 'b'.repeat(24);
  const r = C.diagnosticPackV31({ stage: 'export', device: 'iPad ' + fakeKey,
    error: 'fail test@example.com /home/user/secret.mp4',
    clipCount: 3, cueCount: 9, mediaCount: 1 });
  assert.ok(!r.json.includes(fakeKey) && !r.json.includes('test@example.com'));
  assert.ok(!r.text.includes('/home/user'));
  assert.strictEqual(r.pack.counts.clips, 3);
  assert.ok(r.note.includes('唔會自動傳送')); });
ok('v3.1 desktop handover checksum restore check', () => {
  const p = { title: '講道 精華', clips: [{ id: 'a', name: 'sermon.mp4',
      mediaId: 'm1', kind: 'video', in: 0, out: 10 }],
    mediaManifest: [{ mediaId: 'm1', name: 'sermon.mp4', status: 'ready' }],
    subTracks: [{ lang: 'zh-Hant', cues: [{ start: 0, end: 2, text: '信心' }] }],
    agents: [{ name: 'x', key: 'sk-' + 'c'.repeat(24) }] };
  const r = C.desktopHandoverV31(p);
  assert.ok(r.files.some(f => f.name.endsWith('-project.json')));
  assert.ok(r.files.some(f => f.name.endsWith('.srt') && f.content.includes('信心')));
  assert.ok(r.commands.some(c => c.includes('--doctor')));
  assert.ok(r.commands.some(c => c.includes('--qc')));
  assert.ok(/^[0-9a-f]{8}$/.test(r.checksum));
  assert.ok(!JSON.stringify(r.files).includes('sk-' + 'c'.repeat(24)));
  assert.ok(r.listText.includes('sermon.mp4') && r.listText.includes('唔包'));
  const all = r.manifest.files.map(f => f.name).concat(r.mediaNeeded);
  assert.ok(C.handoverRestoreCheckV31(r.manifest, all).ok);
  const miss = C.handoverRestoreCheckV31(r.manifest, all.slice(1));
  assert.ok(!miss.ok && miss.missingFiles.length === 1);
  assert.strictEqual(C.fnv1aV31('abc'), C.fnv1aV31('abc')); });
ok('v3.1 batch subtitle match conflicts unmatched', () => {
  const r = C.subtitleBatchMatchV31(
    ['sermon-01.mp4', 'teaching-02.mp4', 'orphan.mp4'],
    ['sermon-01.zh-Hant.srt', 'teaching-02.en.srt', 'extra.srt']);
  assert.strictEqual(r.pairs.length, 2);
  assert.strictEqual(r.pairs[0].score, 100);
  assert.ok(r.unmatchedMedia.includes('orphan.mp4'));
  assert.ok(r.unmatchedSubs.includes('extra.srt'));
  const dup = C.subtitleBatchMatchV31(['a.mp4'],
    ['a.zh-Hant.srt', 'a.en.srt']);
  assert.ok(dup.conflicts.length >= 1);
  assert.strictEqual(C.subtitleStemV31('Sermon_01.zh-HK.srt'), 'sermon01'); });
ok('v3.1 clip tags bulk stats filter rename', () => {
  const clips = [{ id: 'a', in: 0, out: 10, tags: ['金句'] },
    { id: 'b', in: 0, out: 20, speed: 2, tags: [] },
    { id: 'c', in: 5, out: 15, tags: ['金句', '敬拜'] }];
  let r = C.clipTagsV31(clips, 'add', { tags: '講道, 金句' });
  assert.ok(r.clips.every(c => c.tags.includes('講道')));
  assert.strictEqual(r.stats.find(s => s.tag === '金句').count, 3);
  assert.strictEqual(r.untagged, 0);
  r = C.clipTagsV31(r.clips, 'remove', { ids: ['b'], tags: ['講道'] });
  assert.ok(!r.clips[1].tags.includes('講道'));
  r = C.clipTagsV31(r.clips, 'rename', { from: '敬拜', to: '詩歌' });
  assert.ok(r.clips[2].tags.includes('詩歌'));
  const f = C.clipTagsV31(r.clips, '', { filterTag: '金句' });
  assert.strictEqual(f.filtered.length, 3);
  assert.deepStrictEqual(C.normalizeTagsV31('#a, a、b'), ['a', 'b']); });
ok('v3.1 watermark plan optional position batch warnings', () => {
  const off = C.watermarkPlanV31({}, { w: 720, h: 1280 });
  assert.strictEqual(off.enabled, false);
  assert.ok(off.note.includes('唔強制'));
  const on = C.watermarkPlanV31({ enabled: true, text: 'CantonReel',
    position: 'bottom-right', opacity: 0.5 }, { w: 720, h: 1280 },
    [{ ratio: '16:9', quality: '720p' }]);
  assert.ok(on.box.x > 360 && on.box.y > 1000);
  assert.strictEqual(on.opacity, 0.5);
  assert.strictEqual(on.batch[0].w, 1280);
  assert.ok(on.warnings.some(w => w.includes('安全區')));
  const img = C.watermarkPlanV31({ enabled: true, kind: 'image' },
    { w: 720, h: 1280 });
  assert.ok(img.warnings.some(w => w.includes('圖片'))); });
ok('v3.1 backup reminder age policy storage', () => {
  const now = Date.parse('2026-12-21T00:00:00Z');
  const none = C.backupReminderV31({}, now, { title: 'x' });
  assert.strictEqual(none.level, 'red'); assert.ok(none.due);
  const fresh = C.backupReminderV31(
    { lastBackupAt: '2026-12-20T00:00:00Z' }, now, { title: 'x' });
  assert.strictEqual(fresh.level, 'green'); assert.strictEqual(fresh.ageDays, 1);
  const old = C.backupReminderV31(
    { lastBackupAt: '2026-12-01T00:00:00Z', policy: { keep: 5, everyDays: 7 } },
    now, { title: 'x' });
  assert.strictEqual(old.level, 'red'); assert.strictEqual(old.policy.keep, 5);
  assert.ok(old.storageEstimateKB > 0 && old.nextDueAt); });
ok('v3.1 update prompt skip snooze offline silent', () => {
  const now = Date.parse('2026-12-21T00:00:00Z');
  const r = C.updatePromptV31('3.0.0', '3.1.0', {}, now, true);
  assert.ok(r.show && r.hasUpdate && r.summary.length >= 5);
  assert.ok(!C.updatePromptV31('3.1.0', '3.1.0', {}, now, true).show);
  assert.ok(!C.updatePromptV31('3.0.0', '3.1.0', {}, now, false).show);
  let st = C.updatePromptOpsV31({}, 'skip', '3.1.0', now).state;
  assert.ok(!C.updatePromptV31('3.0.0', '3.1.0', st, now, true).show);
  assert.ok(C.updatePromptV31('3.0.0', '3.2.0', st, now, true).show);
  st = C.updatePromptOpsV31({}, 'snooze', '3.1.0', now).state;
  assert.ok(!C.updatePromptV31('3.0.0', '3.1.0', st, now + 86400000, true).show);
  assert.ok(C.updatePromptV31('3.0.0', '3.1.0', st, now + 8 * 86400000, true).show);
  assert.strictEqual(C.compareVersionV31('3.1.0', '3.0.9'), 1); });
ok('v3.1 i18n/version', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n counts ' + counts);
  ['v31Title','v31Wizard','v31Error','v31Handover','v31Match','v31Tags',
   'v31Watermark','v31Backup','v31Update'].forEach(k =>
   Object.values(I).forEach(x => assert.ok(x[k], k)));
  assert.strictEqual(C.VERSION, '3.2.0');
  console.log('   i18n keys per language:', counts[0]); });


ok('v3.2 mobile tabs mapping and nav plan', () => {
  assert.deepStrictEqual(C.MOBILE_TABS_V32.map(t => t.id),
    ['edit','sub','timeline','export','more']);
  assert.strictEqual(C.mobileTabForCardV32('essenceCard'), 'edit');
  assert.strictEqual(C.mobileTabForCardV32('subCard'), 'sub');
  assert.strictEqual(C.mobileTabForCardV32('timelineCard'), 'timeline');
  assert.strictEqual(C.mobileTabForCardV32('step3'), 'export');
  assert.strictEqual(C.mobileTabForCardV32('v99Card', '字幕校對'), 'sub');
  assert.strictEqual(C.mobileTabForCardV32('v99Card', '神秘功能'), 'more');
  const phone = C.mobileNavPlanV32({ width: 390, active: 'sub' });
  assert.ok(phone.bottomBar && phone.compactHeader && phone.stepPager);
  assert.strictEqual(phone.tabs.filter(t => t.active)[0].id, 'sub');
  assert.ok(phone.safeBottomPx >= 84 && phone.thumbMinPx >= 48);
  const desk = C.mobileNavPlanV32({ width: 1440 });
  assert.ok(!desk.bottomBar && desk.safeBottomPx === 0);
  assert.strictEqual(C.mobileNavPlanV32({ width: 820, active: 'bogus' }).active, 'edit'); });
ok('v3.2 import queue large quarantine cancel isolation', () => {
  let q = C.importQueueV32([
    { name: '講道.mp4', size: 600 * 1048576, type: 'video/mp4' },
    { name: '壞檔.xyz', size: 100 },
    { name: '小片.mp4', size: 1048576, type: 'video/mp4' }]);
  assert.strictEqual(q.total, 3); assert.strictEqual(q.large, 1);
  assert.strictEqual(q.quarantined, 1); assert.strictEqual(q.queued, 2);
  assert.ok(q.cancellable && q.items[0].large);
  q = C.importQueueOpsV32(q, 'start', { index: 0 });
  q = C.importQueueOpsV32(q, 'fail', { index: 0 });
  assert.strictEqual(q.items[0].status, 'failed');
  assert.strictEqual(q.items[2].status, 'queued'); // isolation
  q = C.importQueueOpsV32(q, 'cancel');
  assert.strictEqual(q.items[2].status, 'cancelled');
  assert.strictEqual(q.progress.pct, 100); assert.ok(!q.cancellable);
  q = C.importQueueOpsV32(q, 'retry', { index: 2 });
  assert.strictEqual(q.items[2].status, 'queued'); });
ok('v3.2 export checklist one screen red yellow green', () => {
  const bad = C.exportChecklistV32({ clipCount: 0, missingCount: 2,
    quarantineCount: 1, cueCount: 0, mustMissing: ['金句'], format: '', totalSec: 0 });
  assert.ok(!bad.ready && bad.reds >= 3 && bad.score < 50);
  assert.ok(bad.items.every(x => x.fixTab));
  const good = C.exportChecklistV32({ clipCount: 3, missingCount: 0,
    quarantineCount: 0, cueCount: 12, mustMissing: [],
    format: '9:16', quality: '1080p', totalSec: 60 });
  assert.ok(good.ready && good.score === 100);
  assert.strictEqual(good.items.length, 7); });
ok('v3.2 i18n/version/manifest', () => {
  const I = require('../i18n.js').T;
  const counts = Object.values(I).map(x => Object.keys(x).length);
  assert.ok(counts[0] === counts[1] && counts[1] === counts[2], 'i18n ' + counts);
  ['v32TabEdit','v32TabSub','v32TabTimeline','v32TabExport','v32TabMore',
   'v32ImportCancel','v32Checklist','v32Install'].forEach(k =>
   Object.values(I).forEach(x => assert.ok(x[k], k)));
  const man = JSON.parse(require('fs').readFileSync(__dirname + '/../manifest.webmanifest', 'utf8'));
  assert.strictEqual(man.display, 'standalone');
  assert.ok(man.display_override.includes('fullscreen'));
  assert.ok(man.icons.some(i => i.sizes === '512x512'));
  const up = C.updatePromptV32 ? null :
    C.updatePromptV31('3.1.0', '3.2.0', {}, Date.now(), true);
  assert.ok(up.show && up.summary.join('').includes('分頁'));
  console.log('   i18n keys per language:', counts[0]); });

console.log('\nV3.2 total core tests: ' + n);
