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
  assert.deepStrictEqual(C.formatDims('1:1', '1080p'), { w: 1920, h: 1920 }); });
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
  assert.ok(!s.includes('sk-')); assert.strictEqual(clean.agents[0].model, 'm'); assert.strictEqual(clean.nested.keep, 'yes'); });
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
  assert.strictEqual(C.exportRetryPlan('4K',2).quality,'720p');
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
