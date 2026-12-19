/* EssenceCut Studio core logic — shared by WebApp (browser) and Node tests. MIT-style original code. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.EssenceCore = factory(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const uid = (p) => (p || 'id') + '-' + Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function fmtTime(s) { s = Math.max(0, s || 0); const m = Math.floor(s / 60), sec = Math.floor(s % 60); return m + ':' + String(sec).padStart(2, '0'); }
function srtTime(s) { s = Math.max(0, s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = Math.floor(s % 60), ms = Math.round((s - Math.floor(s)) * 1000); return [h, m, sec].map(x => String(x).padStart(2, '0')).join(':') + ',' + String(ms).padStart(3, '0'); }
function vttTime(s) { return srtTime(s).replace(',', '.'); }
function assTime(s) { s = Math.max(0, s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = Math.floor(s % 60), cs = Math.round((s - Math.floor(s)) * 100); return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '.' + String(cs).padStart(2, '0'); }
function parseClock(t) { const p = String(t).trim().replace(',', '.').split(':').map(Number); if (p.some(isNaN)) return 0; return p.reduce((a, x) => a * 60 + x, 0); }

function parseSRT(text) {
  const cues = []; const blocks = String(text || '').replace(/\r/g, '').split(/\n\n+/);
  for (const b of blocks) { const lines = b.split('\n').filter(x => x.trim() !== ''); const ti = lines.findIndex(l => l.includes('-->')); if (ti < 0) continue;
    const [a, bb] = lines[ti].split('-->'); const txt = lines.slice(ti + 1).join('\n').trim(); if (!txt) continue;
    cues.push({ id: uid('cue'), start: parseClock(a), end: Math.max(parseClock(a) + 0.1, parseClock(bb)), text: txt }); }
  return cues.sort((x, y) => x.start - y.start);
}
function parseVTT(text) { return parseSRT(String(text || '').replace(/^WEBVTT.*$/m, '')); }
function parseASS(text) {
  const cues = []; for (const line of String(text || '').split(/\r?\n/)) { if (!line.startsWith('Dialogue:')) continue;
    const parts = line.slice(9).split(','); if (parts.length < 10) continue;
    const txt = parts.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/g, '\n').trim(); if (!txt) continue;
    cues.push({ id: uid('cue'), start: parseClock(parts[1]), end: parseClock(parts[2]), text: txt }); }
  return cues.sort((x, y) => x.start - y.start);
}
function parseSubtitles(text, name) { const n = (name || '').toLowerCase();
  if (n.endsWith('.vtt') || /^WEBVTT/.test(text)) return parseVTT(text);
  if (n.endsWith('.ass') || n.endsWith('.ssa') || /\[Script Info\]/.test(text)) return parseASS(text);
  return parseSRT(text); }
function cuesToSRT(cues) { return cues.map((c, i) => (i + 1) + '\n' + srtTime(c.start) + ' --> ' + srtTime(c.end) + '\n' + c.text + '\n').join('\n'); }
function cuesToVTT(cues) { return 'WEBVTT\n\n' + cues.map(c => vttTime(c.start) + ' --> ' + vttTime(c.end) + '\n' + c.text + '\n').join('\n'); }
function hexToAss(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '&H00FFFFFF'; const v = m[1]; return '&H00' + v.slice(4, 6) + v.slice(2, 4) + v.slice(0, 2); }
function cuesToASS(cues, style, title) { style = style || {};
  const align = { bottom: 2, middle: 5, top: 8 }[style.position || 'bottom'] || 2;
  const head = '[Script Info]\nTitle: ' + (title || 'EssenceCut') + '\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginV, Outline, Shadow\nStyle: Default,' + (style.font || 'Noto Sans TC') + ',' + Math.round((style.size || 42)) + ',' + hexToAss(style.color || '#ffffff') + ',' + hexToAss(style.outline || '#000000') + ',&H80000000,1,' + align + ',60,2,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  return head + cues.map(c => 'Dialogue: 0,' + assTime(c.start) + ',' + assTime(c.end) + ',Default,,0,0,0,,' + c.text.replace(/\n/g, '\\N')).join('\n') + '\n'; }

/* Transcript (plain text, optional [mm:ss] markers) -> cues */
function transcriptToCues(text, totalDur) {
  const raw = String(text || '').trim(); if (!raw) return [];
  const lines = raw.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const timed = lines.map(l => { const m = /^\[?(\d+:\d{2}(?::\d{2})?)\]?\s*(.*)$/.exec(l); return m && m[2] ? { t: parseClock(m[1]), text: m[2] } : null; });
  if (timed.every(Boolean) && timed.length) return timed.map((x, i) => ({ id: uid('cue'), start: x.t, end: (timed[i + 1] ? timed[i + 1].t : x.t + 3), text: x.text }));
  const sentences = raw.replace(/\n+/g, ' ').split(/(?<=[。！？!?…])\s*/).map(s => s.trim()).filter(Boolean);
  const parts = sentences.length ? sentences : [raw];
  const dur = totalDur && totalDur > 0 ? totalDur : parts.length * 3;
  const weights = parts.map(p => Math.max(4, p.length)); const sum = weights.reduce((a, b) => a + b, 0);
  let t = 0; return parts.map((p, i) => { const d = dur * weights[i] / sum; const c = { id: uid('cue'), start: t, end: t + d, text: p }; t += d; return c; });
}

/* ---------- AI highlight scoring (local rule engine, honest: no fake ASR) ---------- */
const EMOTION = ['重要','關鍵','記住','原來','竟然','終於','最','第一','唯一','秘訣','方法','點解','點樣','唔好','千祈','小心','愛','感恩','盼望','信心','恩典','神','耶穌','聖經','金句','笑','驚喜','震撼','必睇','精華','重點','結論','所以','因此','但是','不過','important','key','remember','secret','amazing','finally','love','hope','faith','重要','关键','记住','原来','竟然','终于','秘诀','方法','为什么','小心','感恩','盼望','信心','恩典','重点','结论','所以'];
function scoreCue(cue, opts) {
  opts = opts || {}; const text = cue.text || ''; let score = 0; const reasons = [];
  const keep = (opts.keep || []).filter(Boolean), avoid = (opts.avoid || []).filter(Boolean);
  for (const k of keep) if (text.toLowerCase().includes(k.toLowerCase())) { score += 30; reasons.push('命中保留關鍵字「' + k + '」'); }
  for (const k of avoid) if (text.toLowerCase().includes(k.toLowerCase())) { score -= 60; reasons.push('含唔要內容「' + k + '」'); }
  let emo = 0; for (const w of EMOTION) if (text.includes(w)) emo++;
  if (emo) { score += Math.min(24, emo * 6); reasons.push('重點/情緒詞 ×' + emo); }
  if (/[！？!?]/.test(text)) { score += 6; reasons.push('語氣強烈'); }
  if (/[「『"].+[」』"]/.test(text)) { score += 8; reasons.push('疑似金句/引言'); }
  const len = text.length; if (len >= 8 && len <= 60) score += 6; else if (len > 120) score -= 6;
  const d = cue.end - cue.start; if (d >= 1.2 && d <= 8) score += 4;
  if (typeof cue.energy === 'number') { score += Math.round(clamp(cue.energy, 0, 1) * 18); if (cue.energy > 0.6) reasons.push('音量能量高'); }
  return { score, reasons };
}
/* Pick highlight windows from cues (or uniform sampling when no cues). Returns candidates sorted by time. */
function pickHighlights(cues, opts) {
  opts = opts || {}; const target = opts.targetSec || 60, total = opts.totalDur || (cues.length ? cues[cues.length - 1].end : 0);
  const minSeg = opts.minSeg || 4, maxSeg = opts.maxSeg || 30;
  if (!cues.length) { // uniform sampling fallback, honestly labelled
    if (!total) return []; const n = clamp(Math.round(target / 12), 1, 12); const seg = Math.min(maxSeg, target / n);
    const out = []; for (let i = 0; i < n; i++) { const start = total * (i + 0.5) / n - seg / 2;
      out.push({ id: uid('hl'), start: clamp(start, 0, Math.max(0, total - seg)), end: clamp(start + seg, seg, total), score: 50, reasons: ['無逐字稿：均勻取樣（建議匯入字幕提升準確度）'], text: '' }); }
    return out; }
  const scored = cues.map(c => Object.assign({}, c, scoreCue(c, opts)));
  // merge neighbouring positive cues into windows
  const windows = []; let cur = null;
  for (const c of scored) { if (c.score <= -20) { if (cur) { windows.push(cur); cur = null; } continue; }
    if (cur && c.start - cur.end <= 2.5 && (c.end - cur.start) <= maxSeg) { cur.end = c.end; cur.score += c.score; cur.texts.push(c.text); cur.reasons.push(...c.reasons); }
    else { if (cur) windows.push(cur); cur = { start: c.start, end: c.end, score: c.score, texts: [c.text], reasons: [...c.reasons] }; } }
  if (cur) windows.push(cur);
  for (const w of windows) { if (w.end - w.start < minSeg) { const pad = (minSeg - (w.end - w.start)) / 2; w.start = Math.max(0, w.start - pad); w.end = total ? Math.min(total, w.end + pad) : w.end + pad; }
    w.density = w.score / Math.max(1, w.end - w.start); }
  const ranked = [...windows].sort((a, b) => b.density - a.density);
  const chosen = []; let used = 0;
  for (const w of ranked) { const d = w.end - w.start; if (used + d > target * 1.15 && chosen.length) continue;
    if (chosen.some(c => w.start < c.end && c.start < w.end)) continue; chosen.push(w); used += d; if (used >= target) break; }
  return chosen.sort((a, b) => a.start - b.start).map(w => ({ id: uid('hl'), start: +w.start.toFixed(2), end: +w.end.toFixed(2),
    score: clamp(Math.round(50 + w.density * 4), 1, 99), reasons: [...new Set(w.reasons)].slice(0, 4), text: w.texts.join(' ').slice(0, 120) }));
}
function detectSilence(energies, opts) { // energies: [{t, rms}] -> silent ranges
  opts = opts || {}; const th = opts.threshold != null ? opts.threshold : 0.02, min = opts.minSec || 0.8;
  const out = []; let start = null;
  for (const e of energies) { if (e.rms < th) { if (start === null) start = e.t; } else { if (start !== null && e.t - start >= min) out.push({ start, end: e.t }); start = null; } }
  if (start !== null && energies.length && energies[energies.length - 1].t - start >= min) out.push({ start, end: energies[energies.length - 1].t });
  return out;
}

/* ---------- Timeline ops (pure) ---------- */
function clipDur(c) { return Math.max(0.1, (c.out - c.in) / (c.speed || 1)); }
function timelineDur(clips) { return clips.reduce((a, c) => a + clipDur(c), 0); }
function splitClip(clips, id, atTimeline) { // atTimeline seconds from timeline start
  let acc = 0; const out = [];
  for (const c of clips) { const d = clipDur(c);
    if (c.id === id && atTimeline > acc + 0.05 && atTimeline < acc + d - 0.05) {
      const cutSrc = c.in + (atTimeline - acc) * (c.speed || 1);
      out.push(Object.assign({}, c, { id: uid('clip'), out: cutSrc }));
      out.push(Object.assign({}, c, { id: uid('clip'), in: cutSrc }));
    } else out.push(c); acc += d; }
  return out;
}
function moveClip(clips, id, dir) { const i = clips.findIndex(c => c.id === id); const j = i + dir;
  if (i < 0 || j < 0 || j >= clips.length) return clips.slice();
  const out = clips.slice(); [out[i], out[j]] = [out[j], out[i]]; return out; }
function duplicateClip(clips, id) { const i = clips.findIndex(c => c.id === id); if (i < 0) return clips.slice();
  const out = clips.slice(); out.splice(i + 1, 0, Object.assign({}, clips[i], { id: uid('clip') })); return out; }
function trimClip(clip, patch) { const c = Object.assign({}, clip, patch);
  c.in = clamp(c.in, 0, (c.srcDur || c.out) - 0.1); c.out = clamp(c.out, c.in + 0.1, c.srcDur || c.out);
  c.speed = clamp(c.speed || 1, 0.25, 4); c.volume = clamp(c.volume != null ? c.volume : 1, 0, 2); return c; }
function splitCue(cues, id, at) { const out = [];
  for (const c of cues) { if (c.id === id && at > c.start + 0.1 && at < c.end - 0.1) {
      const ratio = (at - c.start) / (c.end - c.start); const cut = Math.max(1, Math.round(c.text.length * ratio));
      out.push(Object.assign({}, c, { id: uid('cue'), end: at, text: c.text.slice(0, cut).trim() || c.text }));
      out.push(Object.assign({}, c, { id: uid('cue'), start: at, text: c.text.slice(cut).trim() || c.text }));
    } else out.push(c); } return out; }
function mergeCues(cues, id) { const i = cues.findIndex(c => c.id === id); if (i < 0 || i >= cues.length - 1) return cues.slice();
  const out = cues.slice(); out.splice(i, 2, Object.assign({}, cues[i], { end: cues[i + 1].end, text: cues[i].text + ' ' + cues[i + 1].text })); return out; }
function shiftCues(cues, delta) { return cues.map(c => Object.assign({}, c, { start: Math.max(0, c.start + delta), end: Math.max(0.1, c.end + delta) })); }

/* ---------- Formats / platforms / styles ---------- */
const FORMATS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5], '4:3': [4, 3], '21:9': [21, 9] };
function formatDims(ratio, quality) { const r = FORMATS[ratio] || [9, 16]; const long = { '720p': 1280, '1080p': 1920, '4K': 3840 }[quality] || 1920;
  let w, h; if (r[0] >= r[1]) { w = long; h = Math.round(long * r[1] / r[0]); } else { h = long; w = Math.round(long * r[0] / r[1]); }
  return { w: w - w % 2, h: h - h % 2 }; }
const PLATFORMS = [
  { id: 'shorts', ratio: '9:16', quality: '1080p', maxSec: 180 }, { id: 'reels', ratio: '9:16', quality: '1080p', maxSec: 180 },
  { id: 'tiktok', ratio: '9:16', quality: '1080p', maxSec: 600 }, { id: 'youtube', ratio: '16:9', quality: '1080p', maxSec: 0 },
  { id: 'igpost', ratio: '4:5', quality: '1080p', maxSec: 60 }, { id: 'church', ratio: '16:9', quality: '1080p', maxSec: 0 },
  { id: 'teach', ratio: '16:9', quality: '1080p', maxSec: 0 }, { id: 'square', ratio: '1:1', quality: '1080p', maxSec: 60 }];
const STYLES = [
  { id: 'fresh-teach', sub: { color: '#ffffff', outline: '#0b5d4e', size: 44, position: 'bottom', bg: 'rgba(11,93,78,.75)' }, filter: { brightness: 1.05, contrast: 1.05, saturate: 1.1, hue: 0 }, transition: 'fade', accent: '#0e9f7a' },
  { id: 'church', sub: { color: '#fff7e0', outline: '#3a2a10', size: 46, position: 'bottom', bg: 'rgba(40,30,10,.65)' }, filter: { brightness: 1.03, contrast: 1.02, saturate: 1.05, hue: 8 }, transition: 'fade', accent: '#c99a2e' },
  { id: 'vlog', sub: { color: '#ffffff', outline: '#111111', size: 48, position: 'bottom', bg: 'rgba(0,0,0,.45)' }, filter: { brightness: 1.08, contrast: 1.08, saturate: 1.25, hue: 0 }, transition: 'slide', accent: '#ff7a59' },
  { id: 'promo', sub: { color: '#ffe600', outline: '#000000', size: 52, position: 'middle', bg: 'rgba(0,0,0,.55)' }, filter: { brightness: 1.06, contrast: 1.15, saturate: 1.3, hue: 0 }, transition: 'zoom', accent: '#e63946' },
  { id: 'news', sub: { color: '#ffffff', outline: '#0a2a5e', size: 40, position: 'bottom', bg: 'rgba(10,42,94,.85)' }, filter: { brightness: 1, contrast: 1.05, saturate: 0.95, hue: 0 }, transition: 'fade', accent: '#1d6fd1' },
  { id: 'anime', sub: { color: '#ffffff', outline: '#5b2a86', size: 46, position: 'bottom', bg: 'rgba(91,42,134,.55)' }, filter: { brightness: 1.07, contrast: 1.1, saturate: 1.35, hue: 0 }, transition: 'slide', accent: '#8b5cf6' },
  { id: 'cinema', sub: { color: '#f5f0e6', outline: '#000000', size: 38, position: 'bottom', bg: 'rgba(0,0,0,.35)' }, filter: { brightness: 0.98, contrast: 1.18, saturate: 0.85, hue: -6 }, transition: 'fade', accent: '#8a7a5c' },
  { id: 'elder', sub: { color: '#ffffff', outline: '#000000', size: 64, position: 'bottom', bg: 'rgba(0,0,0,.85)' }, filter: { brightness: 1.05, contrast: 1.1, saturate: 1, hue: 0 }, transition: 'fade', accent: '#0b5d4e' }];
function karaokeWords(cue, t) { const words = String(cue.text).split(/(\s+)/).filter(x => x !== '');
  const p = clamp((t - cue.start) / Math.max(0.1, cue.end - cue.start), 0, 1);
  const active = Math.floor(p * words.length);
  return words.map((w, i) => ({ w, active: i <= active })); }
function duckGain(voiceLevel, musicVol, duckDb) { // simple ducking model for preview/export planning
  const duck = Math.pow(10, -(duckDb != null ? duckDb : 12) / 20);
  return +(musicVol * (voiceLevel > 0.05 ? duck : 1)).toFixed(3); }
function buildEDL(project) { let t = 0; const lines = ['TITLE: ' + (project.title || 'EssenceCut'), 'FCM: NON-DROP FRAME', ''];
  (project.clips || []).forEach((c, i) => { const d = clipDur(c);
    lines.push(String(i + 1).padStart(3, '0') + '  ' + (c.name || c.mediaId || 'CLIP').slice(0, 24).padEnd(24) + ' V     C        ' +
      srtTime(c.in).replace(',', ':') + ' ' + srtTime(c.out).replace(',', ':') + ' ' + srtTime(t).replace(',', ':') + ' ' + srtTime(t + d).replace(',', ':')); t += d; });
  return lines.join('\n') + '\n'; }
function publishPack(project, highlights) { const title = project.title || '精華短片';
  const tags = ['#精華', '#短片', '#' + (project.platform || 'shorts')];
  const desc = (highlights && highlights.length ? highlights.map(h => '• ' + (h.text || fmtTime(h.start))).join('\n') : title);
  return { title, description: desc, hashtags: tags.join(' ') }; }

/* ---------- Project sanitize: strip keys/secrets on export ---------- */
const SECRET_RE = /(api[_-]?key|secret|token|password|authorization|bearer)/i;
function sanitizeProject(obj) { if (Array.isArray(obj)) return obj.map(sanitizeProject);
  if (obj && typeof obj === 'object') { const out = {};
    for (const [k, v] of Object.entries(obj)) { if (SECRET_RE.test(k)) continue; if (k === 'agents') { out[k] = (v || []).map(a => { const c = Object.assign({}, a); delete c.key; return c; }); continue; } out[k] = sanitizeProject(v); }
    return out; }
  if (typeof obj === 'string' && /^(sk-|sk-ant-|AIza|gsk_|xai-)/.test(obj)) return '';
  return obj; }
function estimateProvider(key) { const k = String(key || '').trim();
  if (/^sk-ant-/.test(k)) return 'anthropic'; if (/^AIza/.test(k)) return 'google'; if (/^gsk_/.test(k)) return 'groq';
  if (/^sk-or-/.test(k)) return 'openrouter'; if (/^sk-/.test(k)) return 'openai-compatible'; return ''; }

/* ---------- v1 extras: multi-version, glossary, scenes, cleanup, readability,
   brand kit, publish pack+, privacy masks, focus, snapshots ---------- */
function multiVersionCandidates(cues, opts) {
  opts = opts || {}; const count = clamp(opts.count || 5, 1, 10);
  const base = pickHighlights(cues, Object.assign({}, opts, { targetSec: (opts.targetSec || 60) * count }));
  // If fewer windows than requested, split longest windows to reach count where possible
  const out = base.map(h => Object.assign({}, h));
  while (out.length < count) {
    const i = out.findIndex(h => h.end - h.start > 16); if (i < 0) break;
    const h = out[i], mid = (h.start + h.end) / 2;
    out.splice(i, 1, Object.assign({}, h, { id: uid('hl'), end: mid }),
      Object.assign({}, h, { id: uid('hl'), start: mid, score: clamp(h.score - 4, 1, 99) }));
  }
  return out.slice(0, count).map((h, i) => Object.assign(h, {
    version: i + 1,
    platform: (h.end - h.start) <= 60 ? 'shorts/reels/tiktok' : (h.end - h.start) <= 180 ? 'reels/youtube' : 'youtube/church' }));
}
function hookVariants(text) {
  const core = String(text || '').trim().replace(/[。！？!?]+$/, '') || '呢個重點';
  return [
    { id: 'quote-first', label: '金句先行', hook: '「' + core + '」', audience: '教會/教學/情感' },
    { id: 'question-first', label: '問題先行', hook: '你有冇諗過：' + core + '？', audience: '教學/訪問/社交' },
    { id: 'result-first', label: '結果先行', hook: '睇完你會明白：' + core, audience: '宣傳/教學/清單' },
    { id: 'number-first', label: '數字先行', hook: '3 個重點，第一個最重要：' + core, audience: '清單/教學' },
    { id: 'contrast-first', label: '反差先行', hook: '好多人以為唔係咁，其實：' + core, audience: '反差/誤解澄清' },
    { id: 'story-first', label: '故事懸念', hook: '嗰日發生咗一件事，令我明白：' + core, audience: '見證/故事/Vlog' }];
}
function batchCombos(formats, subLangs) {
  const out = []; for (const f of formats) for (const s of (subLangs.length ? subLangs : ['none']))
    out.push({ format: f, subtitles: s, name: f.replace(':', 'x') + '-' + s });
  return out;
}
function applyGlossary(cues, table) { // table: [{from,to}] proper-noun correction
  let changed = 0;
  const out = cues.map(c => { let text = c.text;
    for (const g of table || []) if (g.from && text.includes(g.from)) { text = text.split(g.from).join(g.to); changed++; }
    return Object.assign({}, c, { text }); });
  return { cues: out, changed };
}
const SCRIPTURE_RE = /(創世記|出埃及記|利未記|民數記|申命記|約書亞記|士師記|路得記|撒母耳記|列王紀|歷代志|以斯拉記|尼希米記|以斯帖記|約伯記|詩篇|箴言|傳道書|雅歌|以賽亞書|耶利米書|以西結書|但以理書|何西阿書|約珥書|阿摩司書|約拿書|彌迦書|哈巴谷書|撒迦利亞書|瑪拉基書|馬太福音|馬可福音|路加福音|約翰福音|使徒行傳|羅馬書|哥林多前書|哥林多後書|加拉太書|以弗所書|腓立比書|歌羅西書|帖撒羅尼迦前書|提摩太前書|提多書|希伯來書|雅各書|彼得前書|約翰一書|啟示錄)\s*(\d{1,3})[:：](\d{1,3})/g;
function detectScriptureRefs(text) { const out = []; let m;
  SCRIPTURE_RE.lastIndex = 0;
  while ((m = SCRIPTURE_RE.exec(String(text || '')))) out.push({ ref: m[0], note: '請核對經文出處同譯本，工具唔會自動改經文' });
  return out; }
const SCENES = [
  { id: 'sermon', style: 'church', chapters: true, quoteCards: true, hint: '章節＋金句卡，投影片畫面保留' },
  { id: 'teach', style: 'fresh-teach', chapters: true, quoteCards: false, hint: '三步結構，重點字卡' },
  { id: 'meeting', style: 'news', chapters: true, quoteCards: false, hint: '決議/行動項目段落' },
  { id: 'interview', style: 'cinema', chapters: false, quoteCards: true, hint: '問答段落，保留提問' },
  { id: 'vlog', style: 'vlog', chapters: false, quoteCards: false, hint: '節奏快，開頭 Hook' },
  { id: 'product', style: 'promo', chapters: false, quoteCards: false, hint: '賣點清單＋行動呼籲' }];
const FILLERS = ['嗯', '即係', '咁樣', '嗰個', '其實呢', '即是', '嗯嗯', 'er', 'um', 'uh'];
function detectCleanup(cues, silences) {
  const items = [];
  (silences || []).forEach(s => items.push({ id: uid('cl'), kind: 'silence', start: s.start, end: s.end,
    label: '靜音 ' + (s.end - s.start).toFixed(1) + 's（保留自然停頓，建議只縮短）', checked: true }));
  const seen = new Map();
  for (const c of cues || []) {
    for (const f of FILLERS) if (c.text.includes(f))
      items.push({ id: uid('cl'), kind: 'filler', start: c.start, end: c.end, cueId: c.id,
        label: '口頭禪「' + f + '」：' + c.text.slice(0, 30), checked: false });
    const norm = c.text.replace(/\s/g, '');
    if (seen.has(norm) && norm.length > 4)
      items.push({ id: uid('cl'), kind: 'repeat', start: c.start, end: c.end, cueId: c.id,
        label: '重複句：' + c.text.slice(0, 30), checked: true });
    seen.set(norm, c.id);
  }
  return items;
}
function checkReadability(cues, style) {
  style = style || {}; const warnings = [];
  for (const c of cues || []) { const d = Math.max(0.1, c.end - c.start); const cps = c.text.length / d;
    if (cps > 12) warnings.push({ cueId: c.id, kind: 'cps', msg: '每秒 ' + cps.toFixed(1) + ' 字，太快（建議 ≤12）', fix: 'extend' });
    if (c.text.length > 42) warnings.push({ cueId: c.id, kind: 'long', msg: '一句 ' + c.text.length + ' 字太長，建議分割', fix: 'split' });
    if (d < 1) warnings.push({ cueId: c.id, kind: 'short', msg: '顯示少於 1 秒', fix: 'extend' }); }
  if ((style.size || 44) < 36) warnings.push({ kind: 'size', msg: '字體偏細，長者難睇（建議 ≥40）', fix: 'size' });
  if (style.color && style.bg && style.color.toLowerCase() === '#ffffff' && /rgba\(255/.test(style.bg))
    warnings.push({ kind: 'contrast', msg: '白字淺底對比不足', fix: 'contrast' });
  return warnings;
}
function fixReadability(cues) { // split long, extend short (non-overlapping best effort)
  let out = cues.map(c => Object.assign({}, c));
  for (const c of [...out]) if (c.text.length > 42) out = splitCue(out, c.id, (c.start + c.end) / 2);
  out.sort((a, b) => a.start - b.start);
  out.forEach((c, i) => { const need = Math.max(1.2, c.text.length / 12);
    if (c.end - c.start < need) { const limit = out[i + 1] ? out[i + 1].start : c.start + need;
      c.end = Math.min(limit, c.start + need); if (c.end <= c.start) c.end = c.start + 0.5; } });
  return out;
}
function applyBrandKit(project, kit) { const p = Object.assign({}, project);
  if (kit.titleCard != null) p.titleCard = kit.titleCard;
  if (kit.endCard != null) p.endCard = kit.endCard;
  if (kit.watermark != null) p.watermark = kit.watermark;
  if (kit.styleId) p.styleId = kit.styleId;
  if (kit.church != null) p.church = kit.church;
  return p; }
function publishPackPlus(project, highlights) {
  const base = publishPack(project, highlights); const title = project.title || '精華短片';
  const chapters = (highlights || []).map((h, i) => fmtTime(i === 0 ? 0 : h.start) + ' 精華 ' + (i + 1)).join('\n');
  return { titles: [title, title + '｜精華版', '唔好錯過：' + title], description: base.description,
    hashtags: base.hashtags, coverIdeas: ['大字標題＋主角特寫', '金句卡封面', '前後對比封面'],
    chapters, firstComment: '你最有共鳴係邊一段？留言話我知 👇',
    checklist: ['格式/比例啱平台', '字幕安全區無遮擋', '封面文字清晰', '版權/私隱檢查完成',
      '標題唔誇大失實', '發布需逐次批准，工具唔自動上載'] };
}
const PRIVACY_CHECKLIST = ['未成年人出鏡已獲家長同意', '車牌/地址/證件已遮蔽', '背景音樂有版權許可',
  '引用片段符合合理使用/已獲授權', '敏感內容（醫療/輔導）已去識別', '機構/教會內部畫面可公開'];
function focusAt(clip, local) { // manual focus keyframes (honest: no fake face tracking)
  const kfs = (clip && clip.focusKfs) || [];
  if (!kfs.length) return (clip && clip.focus) || { x: 0.5, y: 0.5 };
  const sorted = [...kfs].sort((a, b) => a.t - b.t);
  if (local <= sorted[0].t) return sorted[0];
  if (local >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) { const a = sorted[i], b = sorted[i + 1];
    if (local >= a.t && local <= b.t) { const p = (local - a.t) / Math.max(0.01, b.t - a.t);
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }; } }
  return sorted[0];
}
function makeSnapshot(project, label) { return { id: uid('snap'), label: label || new Date().toISOString(),
  at: Date.now(), project: sanitizeProject(JSON.parse(JSON.stringify(project))) }; }
function diffSummary(a, b) { const out = [];
  const ca = (a.clips || []).length, cb = (b.clips || []).length;
  if (ca !== cb) out.push('片段數 ' + ca + ' → ' + cb);
  if (a.title !== b.title) out.push('標題改咗');
  if (a.format !== b.format) out.push('格式 ' + a.format + ' → ' + b.format);
  const sa = (a.subTracks || []).length, sb = (b.subTracks || []).length;
  if (sa !== sb) out.push('字幕軌 ' + sa + ' → ' + sb);
  return out.length ? out : ['無明顯分別'];
}
/* ---------- 冇 Idea 救援站 ---------- */
const IDEA_ANGLES = [
  { id: 'quote', name: '金句型', structure: ['金句開頭', '解釋一句', '金句卡結尾'], difficulty: '易' },
  { id: 'question', name: '問題型', structure: ['拋問題', '拆解', '畀答案'], difficulty: '易' },
  { id: 'story', name: '故事型', structure: ['場景懸念', '轉捩點', '領悟'], difficulty: '中' },
  { id: 'teach3', name: '教學三步型', structure: ['目標', '三步做法', '重溫'], difficulty: '易' },
  { id: 'contrast', name: '反差型', structure: ['常見以為', '其實係', '證據'], difficulty: '中' },
  { id: 'emotion', name: '情感型', structure: ['共鳴時刻', '陪伴說話', '盼望結尾'], difficulty: '易' },
  { id: 'list', name: '清單型', structure: ['預告數量', '逐點', '總結清單卡'], difficulty: '易' },
  { id: 'myth', name: '常見誤解型', structure: ['誤解', '澄清', '正確做法'], difficulty: '中' },
  { id: 'testimony', name: '見證型', structure: ['之前', '改變', '之後'], difficulty: '中' },
  { id: 'suspense', name: '懸念型', structure: ['懸念開頭', '逐步揭曉', '答案＋反思'], difficulty: '中' }];
function ideaAnglesFromCues(cues, opts) {
  opts = opts || {}; const scene = opts.scene || 'teach';
  const ranked = [...(cues || [])].map(c => Object.assign({}, c, scoreCue(c, opts)))
    .sort((a, b) => b.score - a.score);
  const pick = i => ranked.length ? ranked[i % ranked.length] : null;
  return IDEA_ANGLES.map((a, i) => { const c = pick(i);
    const text = c ? c.text : '（匯入素材後會自動填入真片段）';
    const hooks = hookVariants(text.slice(0, 40));
    return { id: uid('idea'), angle: a.id, title: a.name + '：' + text.slice(0, 24),
      hook: hooks[i % hooks.length].hook, structure: a.structure,
      start: c ? c.start : 0, end: c ? Math.min(c.end + 20, c.start + 45) : 30,
      audience: { sermon: '教會會眾/慕道友', teach: '學生/家長', church: '教會', promo: '潛在客戶',
        vlog: '社交追蹤者', family: '家人', elder: '長者', sen: 'SEN 學習者' }[scene] || '一般觀眾',
      estSec: [30, 45, 60, 60, 45, 45, 60, 45, 60, 45][i], difficulty: a.difficulty, scene }; });
}
const INSPIRATION = {
  angle: IDEA_ANGLES.map(a => a.name), 
  hook: ['你有冇試過…？', '記住呢一句…', '3 個方法，第三個最有效', '好多人做錯咗呢一步',
    '嗰日，我學識咗…', '如果只可以揀一個…', '唔好再…，試下咁', '原來係咁簡單'],
  effect: ['金句卡停留 2 秒', '逐字高亮字幕', '慢推近特寫 (Ken Burns)', '淡入淡出轉場',
    '數據卡彈出', '前後對比分割畫面', '章節標題卡', '片尾問題卡'],
  cta: ['留言分享你嘅想法', '分享畀有需要嘅朋友', '收藏慢慢睇', '下一集講埋…',
    '試下今日做一步', '同家人一齊睇', '有問題留言問我'] };
function drawInspiration(locked, seed) { // locked: {angle,hook,effect,cta} keep those, redraw rest
  locked = locked || {}; let s = seed != null ? seed : Math.floor(Math.random() * 1e9);
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = {};
  for (const k of Object.keys(INSPIRATION))
    out[k] = locked[k] || INSPIRATION[k][Math.floor(rnd() * INSPIRATION[k].length)];
  return out;
}
const COACH_QUESTIONS = ['畀邊個睇？（小朋友/家長/長者/會眾/客戶…）',
  '想佢睇完有咩感受，或者做咩？', '成條片最重要一句係咩？',
  '有冇一個真實故事或例子？', '想幾長？放邊個平台？'];
const DAILY_PROMPTS = ['今日用 30 秒講清一個你最近學識嘅嘢', '只用 3 個鏡頭講一個故事',
  '唔出鏡，淨係用聲音同畫面講', 'What-if：如果觀眾只睇頭 3 秒，你會講咩？',
  '將一段舊素材剪成全新角度', '用一條問題開頭，結尾先畀答案',
  '教長者一個手機小技巧，60 秒內'];
function dailyPrompt(dateStr) { let h = 0; for (const ch of String(dateStr)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return DAILY_PROMPTS[h % DAILY_PROMPTS.length]; }
const STRUCTURES = [
  { id: 's15-hook', sec: 15, name: '15秒 Hook', parts: [['Hook', 3], ['重點', 9], ['結尾句', 3]] },
  { id: 's15-quote', sec: 15, name: '15秒金句', parts: [['金句', 5], ['解釋', 7], ['金句卡', 3]] },
  { id: 's30-teach', sec: 30, name: '30秒教學', parts: [['問題', 5], ['做法', 20], ['重溫', 5]] },
  { id: 's30-list', sec: 30, name: '30秒清單', parts: [['預告', 4], ['三點', 21], ['總結', 5]] },
  { id: 's30-story', sec: 30, name: '30秒故事', parts: [['懸念', 6], ['經過', 18], ['領悟', 6]] },
  { id: 's60-sermon', sec: 60, name: '60秒講道精華', parts: [['金句', 8], ['講解', 40], ['應用', 9], ['祝福', 3]] },
  { id: 's60-interview', sec: 60, name: '60秒訪問', parts: [['提問', 8], ['回答精華', 44], ['金句收尾', 8]] },
  { id: 's60-promo', sec: 60, name: '60秒宣傳', parts: [['痛點', 10], ['方案', 35], ['證明', 10], ['行動呼籲', 5]] },
  { id: 's60-myth', sec: 60, name: '60秒誤解澄清', parts: [['誤解', 10], ['澄清', 40], ['正確做法', 10]] },
  { id: 's90-teach', sec: 90, name: '90秒教學三步', parts: [['目標', 10], ['三步', 65], ['練習提示', 15]] },
  { id: 's90-testimony', sec: 90, name: '90秒見證', parts: [['之前', 25], ['改變', 40], ['之後', 25]] },
  { id: 's90-vlog', sec: 90, name: '90秒 Vlog', parts: [['開場', 10], ['精華片段', 65], ['感想結尾', 15]] }];
function seriesCalendar(ideas, days) { // one long video -> a week of shorts draft
  const out = []; const n = days || 7;
  for (let i = 0; i < n; i++) { const idea = ideas && ideas.length ? ideas[i % ideas.length] : null;
    out.push({ day: i + 1, title: idea ? idea.title : '第 ' + (i + 1) + ' 條（待定角度）',
      angle: idea ? idea.angle : '', estSec: idea ? idea.estSec : 45 }); }
  return out;
}
function ideaLibraryOps(lib, action, payload) { // pure ops for save/search/merge/rate
  lib = (lib || []).slice();
  if (action === 'add') lib.push(Object.assign({ id: uid('idea'), tags: [], rating: 0 }, payload));
  if (action === 'rate') lib = lib.map(x => x.id === payload.id ? Object.assign({}, x, { rating: payload.rating }) : x);
  if (action === 'search') { const q = String(payload || '').toLowerCase();
    return lib.filter(x => JSON.stringify(x).toLowerCase().includes(q)); }
  if (action === 'merge') { const a = lib.find(x => x.id === payload[0]), b = lib.find(x => x.id === payload[1]);
    if (a && b) lib.push({ id: uid('idea'), title: a.title + ' ＋ ' + b.title,
      hook: a.hook, structure: [...(a.structure || []), ...(b.structure || [])], tags: ['合併'], rating: 0 }); }
  return lib;
}

/* ---------- batch2: health check, 3 lengths, rhythm, audience, b-roll,
   repurpose, handover, learn, interactive cards, language learning, licences, estimate ---------- */
function mediaHealthCheck(info) { // info from real metadata; unknown = 未檢, never fake scores
  const out = [];
  const add = (item, status, advice) => out.push({ item, status, advice });
  if (info.width && info.height) add('解像度', info.width + '×' + info.height,
    info.height >= 1080 ? '足夠 1080p 輸出' : '低於 1080p，建議輸出 720p 避免放大模糊');
  else add('解像度', '未檢', '匯入後由瀏覽器讀取');
  add('比例', info.ratio || '未檢', '9:16 直片注意焦點裁切');
  if (typeof info.silenceRatio === 'number') add('靜音比例', Math.round(info.silenceRatio * 100) + '%',
    info.silenceRatio > 0.3 ? '靜音偏多，建議智能清理縮短' : '正常');
  else add('靜音比例', '未檢', '有逐字稿/音量分析先計到');
  add('字幕', info.hasSubtitles ? '齊全' : '未有', info.hasSubtitles ? '' : '建議匯入 SRT 或貼逐字稿生成');
  add('抖動/畫面穩定', '未檢（估計）', 'v1 唔做假檢測；桌面版防抖入路線圖');
  add('音量一致', info.loudness || '未檢', '桌面版 loudnorm 真做；WebApp 音量設定');
  return out;
}
function threeLengths(cues, opts) { // 15/30/60 drafts keeping core quote
  opts = opts || {}; const lengths = opts.lengths || [15, 30, 60];
  return lengths.map(sec => { const hl = pickHighlights(cues, Object.assign({}, opts, { targetSec: sec }));
    return { sec, highlights: hl, total: +hl.reduce((a, h) => a + h.end - h.start, 0).toFixed(1) }; });
}
function rhythmCheck(clips, subTracks) {
  const warnings = []; const total = timelineDur(clips);
  const heat = clips.map((c, i) => ({ i, dur: +clipDur(c).toFixed(1),
    change: c.kind === 'card' ? '圖卡' : '畫面', level: clipDur(c) > 12 ? '拖沓' : clipDur(c) < 1.5 ? '太急' : '適中' }));
  if (clips.length && clipDur(clips[0]) > 8) warnings.push({ kind: 'slow-start', msg: '開頭片段超過 8 秒，頭 3 秒要有 Hook', fix: 'hook' });
  heat.filter(h => h.level === '拖沓').forEach(h => warnings.push({ kind: 'drag', msg: '第 ' + (h.i + 1) + ' 段 ' + h.dur + 's 偏長，考慮分割/加字卡', fix: 'split' }));
  const hasCta = clips.some(c => /留言|分享|收藏|訂閱|follow|share/i.test(c.text || ''));
  if (!hasCta) warnings.push({ kind: 'no-cta', msg: '結尾未有行動呼籲', fix: 'cta' });
  const cueCount = (subTracks || []).reduce((a, t) => a + t.cues.length, 0);
  if (total > 20 && cueCount < total / 6) warnings.push({ kind: 'sparse-sub', msg: '字幕密度偏低，中段可能悶', fix: 'subtitles' });
  return { heat, warnings, total: +total.toFixed(1) };
}
function emotionCurve(cues) { // estimate only, labelled as such
  return (cues || []).map(c => ({ t: c.start, level: clamp(30 + scoreCue(c, {}).score, 0, 100), estimated: true }));
}
function audiencePreview(persona, project) {
  const checks = []; const track = (project.subTracks || [])[0];
  const size = track ? track.style.size : 44;
  const need = { teen: 40, parent: 42, elder: 60, church: 46, sen: 52 }[persona] || 44;
  checks.push({ item: '字幕大小', ok: size >= need, advice: size >= need ? '合適' : '建議加大至 ' + need });
  checks.push({ item: '刺激程度', ok: persona !== 'sen' || project.transition === 'fade',
    advice: persona === 'sen' ? 'SEN 建議淡入淡出、低刺激' : '正常' });
  checks.push({ item: '安全區', ok: true, advice: '開啟安全區預覽核對平台按鈕遮擋' });
  checks.push({ item: '速度', ok: !(project.clips || []).some(c => (c.speed || 1) > 1.5),
    advice: '超過 1.5× 長者/SEN 難跟' });
  return checks;
}
function brollSuggestions(cues) {
  return (cues || []).slice(0, 30).map(c => ({ time: c.start, cue: c.text,
    suggestion: /神|恩典|祈禱/.test(c.text) ? '敬拜/光線畫面' : /學|方法|步驟/.test(c.text) ? '示範特寫/投影片'
      : /故事|嗰日/.test(c.text) ? '情境重演/舊相' : '講者特寫或相關空鏡',
    prompt: 'B-roll, ' + c.text.slice(0, 30) + ', natural light, no text',
    search: c.text.slice(0, 12) + ' 素材', note: '只建議，唔自動下載未授權素材' }));
}
function repurposePack(project, cues) {
  const lines = (cues || []).map(c => c.text); const title = project.title || '精華';
  const quotes = [...(cues || [])].sort((a, b) => scoreCue(b, {}).score - scoreCue(a, {}).score)
    .slice(0, 5).map(c => c.text);
  return { socialPost: title + '\n\n' + (lines[0] || '') + '\n\n#精華 #短片',
    article: '# ' + title + '\n\n' + lines.join('\n\n'),
    quoteCards: quotes, discussion: ['邊一句最觸動你？點解？', '呢個信息點應用喺今個星期？', '有冇邊段想同朋友分享？'],
    newsletter: '今期精華《' + title + '》：' + (quotes[0] || lines[0] || '') };
}
function handoverCSV(project) { let t = 0; const rows = ['index,name,kind,in,out,speed,timeline_start,duration'];
  (project.clips || []).forEach((c, i) => { const d = clipDur(c);
    rows.push([i + 1, '"' + String(c.name || '').replace(/"/g, '""') + '"', c.kind, c.in, c.out, c.speed || 1,
      t.toFixed(2), d.toFixed(2)].join(',')); t += d; });
  return rows.join('\n') + '\n'; }
function vocabCards(trackA, trackB) {
  if (!trackA) return [];
  return trackA.cues.map((c, i) => ({ front: c.text, back: trackB && trackB.cues[i] ? trackB.cues[i].text : '',
    start: c.start, end: c.end }));
}
function renderEstimate(project) { const total = timelineDur(project.clips || []);
  const dims = formatDims(project.format, project.quality);
  const mbps = project.quality === '4K' ? 35 : project.quality === '1080p' ? 10 : 5;
  const sizeMB = +(total * mbps / 8).toFixed(1);
  const plat = PLATFORMS.find(p => p.id === project.platform);
  return { totalSec: +total.toFixed(1), dims, sizeMB, estMinutes: +(total / 60 * (project.quality === '4K' ? 2.5 : 1)).toFixed(1),
    warning: plat && plat.maxSec && total > plat.maxSec ? '超過 ' + plat.id + ' 建議長度 ' + plat.maxSec + 's' : '',
    note: '估算，實際視裝置同內容' };
}

/* ---------- custom duration + segment allocation ---------- */
function parseDurationInput(v) { const s = String(v == null ? '' : v).trim();
  if (/^\d+:\d{1,2}$/.test(s)) { const [m, sec] = s.split(':').map(Number); return m * 60 + sec; }
  const n = parseFloat(s); return isFinite(n) ? n : 0; }
function suggestSegmentCount(totalSec) { return clamp(Math.round(totalSec / 12), 1, 50); }
function allocateSegments(candidates, opts) {
  opts = opts || {}; const total = clamp(opts.totalSec || 60, 5, 3600);
  const count = clamp(opts.segCount || suggestSegmentCount(total), 1, 50);
  const minSeg = opts.minSeg || 3, maxSeg = opts.maxSeg || 30;
  const tol = opts.tolerance === 'strict' ? 0.5 : opts.tolerance === 'pct5' ? total * 0.05 : 2;
  const locked = (opts.locked || []).map(s => Object.assign({}, s, { locked: true }));
  const lockedDur = locked.reduce((a, s) => a + (s.end - s.start), 0);
  const pool = [...(candidates || [])].filter(c => !locked.some(l => c.start < l.end && l.start < c.end))
    .sort((a, b) => (b.score || 50) - (a.score || 50));
  const need = Math.max(0, count - locked.length);
  const targetEach = need ? Math.max(minSeg, Math.min(maxSeg, (total - lockedDur) / need)) : 0;
  const chosen = [];
  for (const c of pool) { if (chosen.length >= need) break;
    let start = c.start, end = c.end; const d = end - start;
    if (d > targetEach) { const mid = (start + end) / 2; start = mid - targetEach / 2; end = mid + targetEach / 2; }
    else if (d < targetEach) { const pad = (targetEach - d) / 2; start = Math.max(0, start - pad); end = end + pad; }
    chosen.push({ id: uid('seg'), start: +start.toFixed(2), end: +end.toFixed(2),
      score: c.score || 50, text: c.text || '', locked: false }); }
  const segments = [...locked, ...chosen].sort((a, b) => a.start - b.start)
    .map((s, i, arr) => Object.assign(s, { label: i === 0 ? 'Hook 開頭段' : i === arr.length - 1 ? '結尾段' : '中段 ' + i }));
  const actual = +segments.reduce((a, s) => a + s.end - s.start, 0).toFixed(1);
  const diff = +(actual - total).toFixed(1);
  const warnings = []; const avg = count ? total / count : 0;
  if (avg < 3) warnings.push('段數太多，每段平均少於 3 秒太碎，建議 ' + suggestSegmentCount(total) + ' 段');
  if (avg > 20) warnings.push('段數太少，每段平均超過 20 秒太長，建議 ' + suggestSegmentCount(total) + ' 段');
  if (Math.abs(diff) > tol) warnings.push(diff < 0
    ? '湊唔足：差 ' + Math.abs(diff) + ' 秒。建議加段、改短總時長，或匯入更多素材（唔硬湊低質片段）'
    : '超出 ' + diff + ' 秒。建議減段或改長總時長');
  if (segments.length < count) warnings.push('候選片段唔夠：只有 ' + segments.length + '/' + count + ' 段');
  return { segments, total, actual, diff, avgEach: +avg.toFixed(1), count,
    withinTolerance: Math.abs(diff) <= tol, warnings };
}

/* ---------- SubEasy-inspired (patterns only): bilingual rows, speakers,
   summary/chapters, batch queue, glossary learning ---------- */
function bilingualRows(trackA, trackB) {
  const a = trackA ? trackA.cues : [], b = trackB ? trackB.cues : [];
  const n = Math.max(a.length, b.length); const rows = [];
  for (let i = 0; i < n; i++) rows.push({ i, start: (a[i] || b[i] || {}).start || 0,
    end: (a[i] || b[i] || {}).end || 0, left: a[i] ? a[i].text : '', right: b[i] ? b[i].text : '',
    untranslated: !!(a[i] && (!b[i] || !b[i].text || b[i].text === a[i].text)) });
  return rows;
}
function parseSpeakers(text) { // "姓名：內容" lines -> cues with speaker labels (manual/honest)
  const cues = []; const speakers = {}; let t = 0;
  for (const line of String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean)) {
    const m = /^([^：:]{1,12})[：:]\s*(.+)$/.exec(line);
    const speaker = m ? m[1] : ''; const body = m ? m[2] : line;
    if (speaker && !speakers[speaker]) speakers[speaker] = { name: speaker,
      color: ['#0b7a5f', '#e63946', '#1d6fd1', '#c99a2e', '#8b5cf6'][Object.keys(speakers).length % 5] };
    const dur = Math.max(2, body.length / 6);
    cues.push({ id: uid('cue'), start: t, end: t + dur, text: body, speaker }); t += dur; }
  return { cues, speakers: Object.values(speakers) };
}
function summarizeChapters(cues, opts) { // local rule summary, no key needed
  opts = opts || {}; const ranked = [...(cues || [])]
    .map(c => Object.assign({}, c, scoreCue(c, opts))).sort((a, b) => b.score - a.score);
  const summary = ranked.slice(0, 3).sort((a, b) => a.start - b.start).map(c => c.text);
  const chapters = []; const total = cues && cues.length ? cues[cues.length - 1].end : 0;
  const n = clamp(Math.round(total / 120) || 1, 1, 12);
  for (let i = 0; i < n; i++) { const from = total * i / n;
    const cue = (cues || []).find(c => c.start >= from) || (cues || [])[0];
    chapters.push({ start: +from.toFixed(1), title: cue ? cue.text.slice(0, 24) : '章節 ' + (i + 1) }); }
  return { summary, chapters, method: '本機規則（無 Key）；BYOK 可加強' };
}
function batchQueue(items, template) { // state machine; one failure doesn't stop others
  return (items || []).map((name, i) => ({ id: uid('job'), name, status: 'queued',
    template: template || {}, error: '' }));
}
function batchRun(queue, runner) { // runner(job) may throw; returns updated queue
  return queue.map(job => { try { runner(job); return Object.assign({}, job, { status: 'done' }); }
    catch (e) { return Object.assign({}, job, { status: 'failed', error: String(e.message || e) }); } });
}
function learnGlossary(lib, from, to) { // personal correction library, reversible
  lib = (lib || []).filter(g => g.from !== from);
  if (from && to && from !== to) lib.push({ from, to, learnedAt: Date.now() });
  return lib;
}

/* ---------- series episodes: one long video -> EP01..EPnn ---------- */
function splitEpisodes(cues, opts) {
  opts = opts || {}; const count = clamp(opts.episodes || 6, 1, 30);
  const perEpSec = opts.perEpSec || 60, perEpSegs = opts.perEpSegs || 5;
  const method = opts.method || 'topic'; // topic|time|chapter|score
  const total = opts.totalDur || (cues && cues.length ? cues[cues.length - 1].end : count * perEpSec);
  let windows = [];
  if (method === 'time' || !cues || !cues.length) {
    for (let i = 0; i < count; i++) windows.push({ start: total * i / count, end: total * (i + 1) / count, text: '' });
  } else if (method === 'chapter') {
    const heads = cues.filter(c => /^(第.+[章節課]|#|【)/.test(c.text));
    if (heads.length >= 2) { for (let i = 0; i < Math.min(count, heads.length); i++)
      windows.push({ start: heads[i].start, end: heads[i + 1] ? heads[i + 1].start : total, text: heads[i].text }); }
    while (windows.length < count) { const last = windows[windows.length - 1];
      if (!last || last.end - last.start < 20) break; const mid = (last.start + last.end) / 2;
      windows.push({ start: mid, end: last.end, text: '' }); last.end = mid; }
    windows.sort((a, b) => a.start - b.start);
  } else { // topic / score: highlight windows grouped in time order, natural breaks
    const cands = multiVersionCandidates(cues, { count: Math.min(30, count * 2),
      targetSec: perEpSec, totalDur: total, keep: opts.keep, avoid: opts.avoid })
      .sort((a, b) => a.start - b.start);
    if (method === 'score') cands.sort((a, b) => b.score - a.score);
    windows = cands.slice(0, count).sort((a, b) => a.start - b.start)
      .map(c => ({ start: c.start, end: Math.min(total, c.start + perEpSec), text: c.text || '', score: c.score }));
    while (windows.length < count) { const s = windows.length ? windows[windows.length - 1].end : 0;
      if (s >= total) break; windows.push({ start: s, end: Math.min(total, s + perEpSec), text: '' }); }
  }
  const eps = windows.slice(0, count).map((w, i) => {
    const cue = (cues || []).find(c => c.start >= w.start && c.start < w.end);
    const theme = (w.text || (cue ? cue.text : '')).slice(0, 30);
    return { id: uid('ep'), ep: i + 1, name: '第' + (i + 1) + '集' + (theme ? '：' + theme.slice(0, 16) : ''),
      theme, start: +w.start.toFixed(1), end: +w.end.toFixed(1),
      estSec: +(w.end - w.start).toFixed(1), targetSec: (opts.epSecs && opts.epSecs[i]) || perEpSec,
      segments: (opts.epSegs && opts.epSegs[i]) || perEpSegs, locked: false,
      recap: i === 0 ? '' : '上集回顧：' + ((windows[i - 1].text || '').slice(0, 30) || '上集重點'),
      preview: i === count - 1 ? '總結：多謝收看，留言分享你嘅得著'
        : '下集預告：' + ((windows[i + 1] && windows[i + 1].text || '').slice(0, 30) || '下一集更精彩') };
  });
  const warnings = eps.filter(e => Math.abs(e.estSec - e.targetSec) > e.targetSec * 0.5)
    .map(e => e.name + ' 預估 ' + e.estSec + 's 同目標 ' + e.targetSec + 's 差好遠');
  return { episodes: eps, totalSec: +eps.reduce((a, e) => a + e.estSec, 0).toFixed(1), warnings, method };
}
function episodeFileName(series, ep, format) {
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_');
  return clean(series || '系列') + '_EP' + String(ep.ep).padStart(2, '0') + '_' +
    clean(ep.name.replace(/^第\d+集：?/, '') || '精華') + '_' + String(format || '9:16').replace(':', 'x');
}
function moveSegmentToEpisode(episodes, fromIdx, toIdx, seg) { // pure: returns new episodes
  const eps = episodes.map(e => Object.assign({}, e, { extraSegs: [...(e.extraSegs || [])] }));
  if (!eps[fromIdx] || !eps[toIdx] || eps[toIdx].locked) return eps;
  eps[toIdx].extraSegs.push(seg); eps[toIdx].estSec = +(eps[toIdx].estSec + (seg.end - seg.start)).toFixed(1);
  eps[fromIdx].estSec = +(eps[fromIdx].estSec - (seg.end - seg.start)).toFixed(1);
  return eps;
}
function seriesPlaylist(series, episodes, format) {
  return episodes.map(e => episodeFileName(series, e, format) + '.mp4\t' + e.name + '\t' + e.estSec + 's').join('\n') + '\n';
}

/* ---------- v1.1: face tracking / local ASR / beat cutting (honest, on-device) ---------- */
function smoothFocusKfs(samples, alpha) { // EMA smoothing; samples [{t,x,y}] 0..1
  const a = alpha == null ? 0.35 : clamp(alpha, 0.05, 1); const out = []; let prev = null;
  for (const sm of [...(samples || [])].sort((x, y) => x.t - y.t)) {
    const cur = prev ? { t: +sm.t.toFixed(2), x: +(prev.x + (clamp(sm.x,0,1) - prev.x) * a).toFixed(4),
      y: +(prev.y + (clamp(sm.y,0,1) - prev.y) * a).toFixed(4) }
      : { t: +sm.t.toFixed(2), x: +clamp(sm.x,0,1).toFixed(4), y: +clamp(sm.y,0,1).toFixed(4) };
    if (out.length && Math.abs(out[out.length-1].t - cur.t) < 0.01) out[out.length-1] = cur; else out.push(cur);
    prev = cur; }
  return out; }
function pickMainFace(faces, prev, mode) { // faces [{x,y,w,h}] normalized; NO identity recognition
  if (!faces || !faces.length) return null;
  const c = f => ({ x: f.x + (f.w||0)/2, y: f.y + (f.h||0)/2, area: (f.w||0.1)*(f.h||0.1), raw: f });
  const cs = faces.map(c);
  if (mode === 'nearest' && prev) return cs.sort((a,b) =>
    ((a.x-prev.x)**2+(a.y-prev.y)**2) - ((b.x-prev.x)**2+(b.y-prev.y)**2))[0];
  return cs.sort((a,b) => b.area - a.area)[0]; } // default: largest face
function faceSamplesToKfs(samples, opts) { // [{t,faces:[...]}] -> smoothed focus keyframes; gaps hold last
  opts = opts || {}; const pts = []; let prev = null, detected = 0;
  for (const sm of [...(samples || [])].sort((a,b)=>a.t-b.t)) {
    const f = pickMainFace(sm.faces, prev, opts.mode || 'largest');
    if (f) { prev = { x: f.x, y: f.y }; detected++; }
    if (prev) pts.push({ t: sm.t, x: prev.x, y: prev.y }); }
  return { kfs: smoothFocusKfs(pts, opts.alpha), detected, total: (samples||[]).length,
    ok: detected > 0, note: detected ? 'face-detected' : 'no-face-fallback-manual' }; }
function detectBeats(energies, opts) { // energies [{t,rms}] -> onset peaks + BPM estimate (labelled estimate)
  opts = opts || {}; const minGap = opts.minGap || 0.28, sens = opts.sensitivity || 1;
  const e = [...(energies || [])].sort((a,b)=>a.t-b.t); if (e.length < 4) return { beats: [], bpm: 0, estimate: true };
  const diffs = e.map((x,i) => i ? Math.max(0, x.rms - e[i-1].rms) : 0);
  const mean = diffs.reduce((a,b)=>a+b,0)/diffs.length;
  const sd = Math.sqrt(diffs.reduce((a,b)=>a+(b-mean)**2,0)/diffs.length);
  const thr = mean + sd * (1.1 / sens); const beats = [];
  for (let i = 1; i < e.length - 1; i++) {
    if (diffs[i] > thr && diffs[i] >= diffs[i-1] && diffs[i] >= diffs[i+1] &&
        (!beats.length || e[i].t - beats[beats.length-1] >= minGap)) beats.push(+e[i].t.toFixed(3)); }
  let bpm = 0;
  if (beats.length > 2) { const iv = []; for (let i=1;i<beats.length;i++) iv.push(beats[i]-beats[i-1]);
    iv.sort((a,b)=>a-b); let med = iv[Math.floor(iv.length/2)];
    while (med > 0 && 60/med < 60) med /= 2; while (med > 0 && 60/med > 180) med *= 2;
    bpm = med ? Math.round(60/med) : 0; }
  return { beats, bpm, estimate: true }; }
function beatCutPoints(beats, everyN, start, end) {
  const n = Math.max(1, Math.round(everyN || 4));
  return (beats || []).filter((b,i) => i % n === 0 && b > (start||0) && (end==null || b < end)); }
function snapCutsToBeats(cuts, beats, opts) { // move each cut to nearest beat within tolerance; report shifts
  opts = opts || {}; const tol = opts.tolerance == null ? 0.35 : opts.tolerance;
  const pool = opts.everyN ? beatCutPoints(beats, opts.everyN) : (beats || []);
  return (cuts || []).map(c => { let best = null;
    for (const b of pool) if (best == null || Math.abs(b-c) < Math.abs(best-c)) best = b;
    const snapped = best != null && Math.abs(best-c) <= tol;
    return { from: c, to: snapped ? best : c, shift: snapped ? +(best-c).toFixed(3) : 0, snapped }; }); }
function asrCuesFromResults(results, offset) { // [{text,start,end,final}] -> subtitle cues (draft, user edits)
  const out = [];
  for (const r of (results || [])) { const text = String(r.text || '').trim(); if (!text) continue;
    const start = Math.max(0, (r.start || 0) + (offset || 0));
    const end = Math.max(start + 0.8, (r.end != null ? r.end : start + Math.max(1.2, text.length * 0.22)) + (offset || 0));
    const last = out[out.length-1];
    if (last && start - last.end < 0.4 && (last.text + text).length <= 42) { last.text += text; last.end = +end.toFixed(2); }
    else out.push({ id: uid('cue'), start: +start.toFixed(2), end: +end.toFixed(2), text }); }
  return out; }
function asrFallbackPlan(env) { // honest capability plan; never pretends a model is bundled
  env = env || {};
  if (env.speechRecognition) return { mode: 'browser', lang: env.lang || 'yue-Hant-HK',
    note: 'browser-speech-recognition', local: 'depends-on-browser' };
  return { mode: 'desktop-whisper', lang: env.lang || 'yue',
    note: 'no-browser-asr-use-desktop-whisper-or-paste-transcript', local: true,
    tools: ['faster-whisper', 'whisper.cpp', 'openai-whisper'] }; }
function episodeChoicePlan(count) { // user decides episode count 1..30; no forced default
  const presets = [1,2,3,4,5,6,8,10,12];
  if (count == null || count === '' || isNaN(+count)) return { ok: false, count: null, presets, note: 'choose-episode-count' };
  const n = clamp(Math.round(+count), 1, 30);
  return { ok: true, count: n, presets, note: n === 1 ? 'single-episode' : 'series' }; }


/* ---------- v1.2: reliability / Cantonese accuracy / multicam / handover /
   AI image insert / audio repair / templates / multi-import (honest, local) ---------- */
function recorderPlan(supported) { // supported: array of mime strings the browser accepts
  const cand = [['video/mp4;codecs=avc1,mp4a.40.2','mp4'],['video/mp4;codecs=avc1','mp4'],
    ['video/mp4','mp4'],['video/webm;codecs=vp9,opus','webm'],['video/webm;codecs=vp8,opus','webm'],['video/webm','webm']];
  const set = new Set(supported || []);
  for (const [mime, ext] of cand) if (set.has(mime))
    return { mime, ext, ok: true, note: ext === 'mp4' ? 'browser-mp4' : 'browser-webm-only-desktop-for-mp4' };
  return { mime: '', ext: '', ok: false, note: 'no-mediarecorder-use-desktop-cli' }; }
function exportLadder(quality) { const all = ['4K','1080p','720p','480p'];
  const i = Math.max(0, all.indexOf(quality || '1080p')); return all.slice(i); }
function exportRetryPlan(quality, attempt) { const ladder = exportLadder(quality);
  const a = clamp(attempt || 0, 0, ladder.length - 1);
  return { quality: ladder[a], attempt: a, canRetry: a < ladder.length - 1,
    next: a < ladder.length - 1 ? ladder[a + 1] : null, note: a ? 'downgraded-after-failure' : 'first-try' }; }
function chunkPlan(sizeBytes, chunkMB) { const mb = (sizeBytes || 0) / 1048576;
  const chunk = chunkMB || 64; const chunks = Math.max(1, Math.ceil(mb / chunk));
  return { sizeMB: +mb.toFixed(1), chunks, chunkMB: chunk,
    warn: mb > 500 ? 'very-large-use-desktop-or-proxy' : mb > 150 ? 'large-load-in-parts' : '',
    note: 'load-one-by-one-progress' }; }
function classifyImport(name, mime) { const n = String(name || '').toLowerCase();
  const ext = (n.match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (/\.(srt|vtt|ass|ssa)$/.test(n)) return { kind: 'subtitle', ext, supported: true };
  if ((mime || '').startsWith('video/') || ['mp4','webm','mov','m4v'].includes(ext))
    return { kind: 'video', ext, supported: ext !== 'mov' || (mime || '').includes('quicktime'),
      note: ext === 'mov' ? 'mov-depends-on-browser-codec' : '' };
  if ((mime || '').startsWith('audio/') || ['mp3','wav','m4a','aac','ogg'].includes(ext))
    return { kind: 'audio', ext, supported: true };
  if ((mime || '').startsWith('image/') || ['jpg','jpeg','png','webp','gif'].includes(ext))
    return { kind: 'image', ext, supported: true };
  if (['mkv','avi','wmv','flv','ts'].includes(ext))
    return { kind: 'video', ext, supported: false, note: 'unsupported-convert-first-desktop-batchmedia' };
  return { kind: 'unknown', ext, supported: false, note: 'unsupported-file-type' }; }
function dedupeMedia(list) { const seen = new Map(); const dupes = [];
  for (const m of (list || [])) { const key = String(m.name || '').toLowerCase() + '|' + (m.size || 0);
    if (seen.has(key)) dupes.push({ name: m.name, size: m.size || 0, dupeOf: seen.get(key) });
    else seen.set(key, m.name); }
  return { unique: (list || []).filter(m => !dupes.some(d => d.name === m.name && d.size === (m.size || 0)
    && (list || []).indexOf(m) !== (list || []).findIndex(x => x.name === m.name && (x.size || 0) === (m.size || 0)))),
    dupes }; }
function sortMedia(list, mode) { const arr = [...(list || [])];
  if (mode === 'name') arr.sort((a,b) => String(a.name).localeCompare(String(b.name), 'zh-Hant'));
  else if (mode === 'duration') arr.sort((a,b) => (b.dur || 0) - (a.dur || 0));
  else if (mode === 'size') arr.sort((a,b) => (b.size || 0) - (a.size || 0));
  return arr; } // manual = keep order
function mediaTotals(list) { return { count: (list || []).length,
  videos: (list || []).filter(m => m.kind === 'video').length,
  totalSec: +(list || []).reduce((a,m) => a + (m.dur || 0), 0).toFixed(1),
  totalMB: +((list || []).reduce((a,m) => a + (m.size || 0), 0) / 1048576).toFixed(1) }; }
function multiUsePlan(items, mode, opts) { // items: media meta [{name,kind,dur,score?}]
  opts = opts || {}; const vids = (items || []).filter(m => m.kind === 'video' || m.kind === 'audio');
  if (!vids.length) return { mode, ok: false, note: 'no-video-imported', assignments: [] };
  if (mode === 'episodes') { const count = clamp(opts.episodes || vids.length, 1, 30);
    const per = Math.ceil(vids.length / count); const assignments = [];
    for (let e = 0; e < count; e++) assignments.push({ ep: e + 1,
      sources: vids.slice(e * per, (e + 1) * per).map(m => m.name),
      estSec: +vids.slice(e * per, (e + 1) * per).reduce((a,m) => a + (m.dur || 0), 0).toFixed(1) });
    return { mode, ok: true, episodes: count, assignments: assignments.filter(a => a.sources.length),
      note: 'one-episode-per-video-adjustable' }; }
  if (mode === 'cross') { const target = opts.targetSec || 60;
    const total = vids.reduce((a,m) => a + (m.dur || 0), 0) || 1;
    const assignments = vids.map(m => ({ source: m.name,
      shareSec: Math.max(3, Math.round(target * (m.dur || 0) / total)),
      note: 'pick-best-from-this-source' }));
    return { mode, ok: true, targetSec: target, assignments, note: 'cross-video-highlights-source-labelled' }; }
  return { mode: 'merge', ok: true, // default: merge into one timeline then highlight
    assignments: vids.map((m,i) => ({ order: i + 1, source: m.name, dur: m.dur || 0 })),
    totalSec: +vids.reduce((a,m) => a + (m.dur || 0), 0).toFixed(1), note: 'merge-then-highlight' }; }
function glossaryPreview(cues, table) { const changes = [];
  for (const cue of (cues || [])) { let after = cue.text;
    for (const g of (table || [])) if (g.from && after.includes(g.from)) after = after.split(g.from).join(g.to);
    if (after !== cue.text) changes.push({ cueId: cue.id, start: cue.start, before: cue.text, after }); }
  return { changes, count: changes.length }; }
function cycleSpeaker(cues, cueId, speakers) { const names = ['', ...(speakers || [])];
  return (cues || []).map(c => { if (c.id !== cueId) return c;
    const i = names.indexOf(c.speaker || ''); return Object.assign({}, c, { speaker: names[(i + 1) % names.length] }); }); }
function verifyChecklist(cues, table) { const items = [];
  for (const cue of (cues || [])) { for (const ref of detectScriptureRefs(cue.text))
      items.push({ type: 'scripture', start: cue.start, text: ref.raw, note: 'verify-verse-text-manually' });
    for (const g of (table || [])) if (g.to && cue.text.includes(g.to))
      items.push({ type: 'proper-noun', start: cue.start, text: g.to, note: 'check-spelling' }); }
  return { items, count: items.length }; }
function translatePlan(agent, cues, targetLang) {
  if (!agent || !agent.baseUrl || !agent.model)
    return { ok: false, mode: 'pending', note: 'no-agent-keep-original-mark-pending' };
  const local = /localhost|127\.0\.0\.1/.test(agent.baseUrl);
  return { ok: true, mode: local ? 'local' : 'cloud-byok', targetLang: targetLang || 'en',
    lines: (cues || []).length, note: local ? 'local-no-upload' : 'byok-cloud-fees-yours' }; }
function parseTranslateReply(text, count) { try {
    const arr = JSON.parse(String(text || '').replace(/```json|```/g, '').trim());
    if (Array.isArray(arr) && arr.length === count) return { ok: true, lines: arr.map(String) };
    return { ok: false, note: 'count-mismatch-keep-original' }; }
  catch (e) { return { ok: false, note: 'bad-reply-keep-original' }; } }
function estimateOffset(envA, envB, opts) { // cross-correlation of RMS envelopes -> B offset vs A (sec)
  opts = opts || {}; const step = opts.step || 0.1, maxLag = opts.maxLagSec || 30;
  const resample = env => { const m = new Map();
    for (const p of (env || [])) { const k = Math.round(p.t / step); m.set(k, Math.max(m.get(k) || 0, p.rms || 0)); }
    return m; };
  const A = resample(envA), B = resample(envB);
  if (A.size < 5 || B.size < 5) return { ok: false, offsetSec: 0, confidence: 0, note: 'not-enough-audio' };
  let best = { lag: 0, score: -1 };
  const maxK = Math.round(maxLag / step);
  for (let lag = -maxK; lag <= maxK; lag++) { let dot = 0, na = 0, nb = 0, n = 0;
    for (const [k, v] of A) { const w = B.get(k + lag); if (w == null) continue;
      dot += v * w; na += v * v; nb += w * w; n++; }
    if (n < 5 || !na || !nb) continue;
    const score = dot / Math.sqrt(na * nb) * Math.sqrt(n / Math.max(A.size, B.size)); // overlap-weighted: avoid periodic alias
    if (score > best.score) best = { lag, score }; }
  return { ok: best.score > 0.35, offsetSec: +(best.lag * step).toFixed(2),
    confidence: +Math.max(0, best.score).toFixed(3),
    note: best.score > 0.35 ? 'waveform-aligned-fine-tune-manually' : 'low-confidence-align-manually' }; }
function proxyPlan(w, h, maxLong) { const m = maxLong || 854; const long = Math.max(w || 0, h || 0);
  if (!long || long <= m) return { needed: false, w: w || 0, h: h || 0, note: 'already-small' };
  const s = m / long; const pw = Math.round((w * s) / 2) * 2, ph = Math.round((h * s) / 2) * 2;
  return { needed: true, w: pw, h: ph, note: 'proxy-preview-original-kept-for-export' }; }
function switchPlan(totalSec, switchTimes, labels) { const cuts = [0, ...(switchTimes || [])
    .filter(t => t > 0 && t < totalSec).sort((a,b) => a - b), totalSec];
  const L = labels || ['main', 'slides']; const segs = [];
  for (let i = 0; i < cuts.length - 1; i++)
    segs.push({ start: +cuts[i].toFixed(2), end: +cuts[i+1].toFixed(2), source: L[i % L.length] });
  return segs; }
const xmlEsc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function buildFCPXML(project) { // subset: spine clips + markers; honest subset label
  const dims = formatDims(project.format, project.quality); let t = 0;
  const clips = (project.clips || []).map(c => { const d = clipDur(c);
    const s = '      <asset-clip name="' + xmlEsc(c.name) + '" offset="' + t.toFixed(2) + 's" start="' +
      (c.in || 0).toFixed(2) + 's" duration="' + d.toFixed(2) + 's"/>'; t += d; return s; }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- EssenceCut FCPXML subset: spine clips only; effects/subtitles via EDL+SRT -->\n' +
    '<fcpxml version="1.10">\n  <resources><format id="r1" width="' + dims.w + '" height="' + dims.h +
    '" frameDuration="1/30s"/></resources>\n  <library><event name="' + xmlEsc(project.title || 'EssenceCut') +
    '"><project name="' + xmlEsc(project.title || 'EssenceCut') + '"><sequence format="r1" duration="' +
    t.toFixed(2) + 's"><spine>\n' + clips + '\n    </spine></sequence></project></event></library>\n</fcpxml>\n'; }
function buildPremiereXML(project) { // xmeml subset: video track clips
  const dims = formatDims(project.format, project.quality); let frame = 0;
  const clips = (project.clips || []).map((c,i) => { const d = Math.round(clipDur(c) * 30);
    const s = '        <clipitem id="clip' + i + '"><name>' + xmlEsc(c.name) + '</name><start>' + frame +
      '</start><end>' + (frame + d) + '</end><in>' + Math.round((c.in || 0) * 30) + '</in><out>' +
      Math.round((c.out || 0) * 30) + '</out></clipitem>'; frame += d; return s; }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- EssenceCut Premiere xmeml subset: video track only -->\n' +
    '<xmeml version="5"><sequence><name>' + xmlEsc(project.title || 'EssenceCut') + '</name><rate><timebase>30</timebase></rate>' +
    '<media><video><format><samplecharacteristics><width>' + dims.w + '</width><height>' + dims.h +
    '</height></samplecharacteristics></format><track>\n' + clips + '\n      </track></video></media></sequence></xmeml>\n'; }
/* QR encoder: byte mode, ECC level M, versions 1-6 (original implementation of ISO/IEC 18004) */
const QR_M = [null,
  { total: 26, ec: 10, blocks: [[1,16]], align: [], rem: 0 },
  { total: 44, ec: 16, blocks: [[1,28]], align: [6,18], rem: 7 },
  { total: 70, ec: 26, blocks: [[1,44]], align: [6,22], rem: 7 },
  { total: 100, ec: 18, blocks: [[2,32]], align: [6,26], rem: 7 },
  { total: 134, ec: 24, blocks: [[2,43]], align: [6,30], rem: 7 },
  { total: 172, ec: 16, blocks: [[4,27]], align: [6,34], rem: 7 }];
const GF_EXP = new Array(512), GF_LOG = new Array(256);
(function(){ let x = 1; for (let i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i;
  x <<= 1; if (x & 0x100) x ^= 0x11d; } for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i-255]; })();
const gfMul = (a,b) => a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
function rsGenerator(deg) { let poly = [1];
  for (let i = 0; i < deg; i++) { const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) { next[j] ^= gfMul(poly[j], GF_EXP[i]); next[j+1] ^= poly[j]; }
    poly = next; }
  return poly; } // coefficients low->high, leading coeff last =1
function rsEncode(data, ecLen) { const gen = rsGenerator(ecLen); const res = new Array(ecLen).fill(0);
  for (const byte of data) { const factor = byte ^ res.shift(); res.push(0);
    for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[ecLen - 1 - i], factor); }
  return res; }
function qrMatrix(text) { const bytes = [...new TextEncoder().encode(String(text || ''))];
  let version = 0;
  for (let v = 1; v <= 6; v++) { const dataCw = QR_M[v].blocks.reduce((a,[n,d]) => a + n*d, 0);
    if (4 + 8 + bytes.length * 8 <= dataCw * 8) { version = v; break; } }
  if (!version) return { ok: false, note: 'text-too-long-for-qr-v6m-max-106-bytes' };
  const spec = QR_M[version]; const dataCw = spec.blocks.reduce((a,[n,d]) => a + n*d, 0);
  const bits = []; const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4); push(bytes.length, 8); bytes.forEach(b => push(b, 8));
  push(0, Math.min(4, dataCw * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8)
    data.push(bits.slice(i, i+8).reduce((a,b) => a*2+b, 0));
  for (let pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks = []; let off = 0;
  for (const [count, per] of spec.blocks) for (let i = 0; i < count; i++) {
    const chunk = data.slice(off, off + per); off += per;
    blocks.push({ data: chunk, ec: rsEncode(chunk, spec.ec) }); }
  const codewords = [];
  const maxData = Math.max(...blocks.map(b => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) codewords.push(b.data[i]);
  for (let i = 0; i < spec.ec; i++) for (const b of blocks) codewords.push(b.ec[i]);
  const size = version * 4 + 17;
  const mod = Array.from({length: size}, () => new Array(size).fill(null));
  const reserved = Array.from({length: size}, () => new Array(size).fill(false));
  const set = (x,y,v) => { if (x>=0 && y>=0 && x<size && y<size) { mod[y][x] = v; reserved[y][x] = true; } };
  const finder = (cx,cy) => { for (let dy=-4; dy<=4; dy++) for (let dx=-4; dx<=4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    set(cx+dx, cy+dy, d !== 2 && d !== 4 ? 1 : 0); } };
  finder(3,3); finder(size-4,3); finder(3,size-4);
  for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0 ? 1 : 0); set(6, i, i % 2 === 0 ? 1 : 0); }
  for (const cy of spec.align) for (const cx of spec.align) {
    if ((cx===6&&cy===6)||(cx===6&&cy===size-7)||(cx===size-7&&cy===6)) continue;
    for (let dy=-2; dy<=2; dy++) for (let dx=-2; dx<=2; dx++)
      set(cx+dx, cy+dy, Math.max(Math.abs(dx),Math.abs(dy)) !== 1 ? 1 : 0); }
  set(8, size-8, 1); // dark module
  for (let i = 0; i < 9; i++) { reserved[8][i] = true; reserved[i][8] = true; }
  for (let i = 0; i < 8; i++) { reserved[8][size-1-i] = true; reserved[size-1-i][8] = true; }
  const dataBits = []; codewords.forEach(c => { for (let i=7;i>=0;i--) dataBits.push((c>>i)&1); });
  for (let i = 0; i < spec.rem; i++) dataBits.push(0);
  const masks = [(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,
    (x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,(x,y)=>(x*y)%2+(x*y)%3===0,
    (x,y)=>((x*y)%2+(x*y)%3)%2===0,(x,y)=>((x+y)%2+(x*y)%3)%2===0];
  const place = mask => { const m = mod.map(r => [...r]); let idx = 0;
    for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j; const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!reserved[y][x]) { let v = idx < dataBits.length ? dataBits[idx++] : 0;
          if (masks[mask](x,y)) v ^= 1; m[y][x] = v; } } }
    // format info (EC M = 00)
    let fmt = (0b00 << 3) | mask; let rem = fmt;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const fmtBits = ((fmt << 10) | (rem & 0x3ff)) ^ 0x5412;
    const fb = i => (fmtBits >> i) & 1;
    for (let i = 0; i <= 5; i++) m[i][8] = fb(i);
    m[7][8] = fb(6); m[8][8] = fb(7); m[8][7] = fb(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = fb(i);
    for (let i = 0; i < 8; i++) m[8][size - 1 - i] = fb(i);
    for (let i = 8; i < 15; i++) m[size - 15 + i][8] = fb(i);
    m[size - 8][8] = 1;
    return m; };
  const penalty = m => { let p = 0;
    const runScore = line => { let s = 0, run = 1;
      for (let i = 1; i <= line.length; i++) { if (line[i] === line[i-1]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; } } return s; };
    for (let y = 0; y < size; y++) { p += runScore(m[y]); p += runScore(m.map(r => r[y])); }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++)
      if (m[y][x]===m[y][x+1] && m[y][x]===m[y+1][x] && m[y][x]===m[y+1][x+1]) p += 3;
    const pat1 = [1,0,1,1,1,0,1,0,0,0,0], pat2 = [0,0,0,0,1,0,1,1,1,0,1];
    const match = (line,i,pat) => pat.every((v,j) => line[i+j] === v);
    for (let y = 0; y < size; y++) for (let i = 0; i + 11 <= size; i++) {
      if (match(m[y],i,pat1) || match(m[y],i,pat2)) p += 40;
      const col = m.map(r => r[y]); if (match(col,i,pat1) || match(col,i,pat2)) p += 40; }
    const dark = m.flat().filter(v => v).length; const pct = dark * 100 / (size*size);
    p += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return p; };
  let best = null;
  for (let mask = 0; mask < 8; mask++) { const m = place(mask); const p = penalty(m);
    if (!best || p < best.p) best = { m, p, mask }; }
  return { ok: true, version, size, mask: best.mask, modules: best.m }; }
function qrSvg(text, scale) { const q = qrMatrix(text); if (!q.ok) return q;
  const s = scale || 8, quiet = 4, dim = (q.size + quiet*2) * s; let path = '';
  q.modules.forEach((row,y) => row.forEach((v,x) => { if (v) path += 'M'+((x+quiet)*s)+' '+((y+quiet)*s)+'h'+s+'v'+s+'h-'+s+'z'; }));
  return { ok: true, version: q.version,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="'+dim+'" height="'+dim+'"><rect width="100%" height="100%" fill="#fff"/><path d="'+path+'" fill="#000"/></svg>' }; }
const b64enc = buf => { const bytes = new Uint8Array(buf); let s = '';
  bytes.forEach(b => s += String.fromCharCode(b));
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(bytes).toString('base64'); };
const b64dec = str => { const s = typeof atob === 'function' ? atob(str) : Buffer.from(str,'base64').toString('binary');
  return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function deriveKey(password, salt) { const subtle = globalThis.crypto.subtle;
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']); }
async function encryptBackup(project, password) { // AES-GCM, password never stored
  if (!password || password.length < 6) return { ok: false, note: 'password-too-short-min-6' };
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plain = new TextEncoder().encode(JSON.stringify(sanitizeProject(project)));
  const cipher = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { ok: true, envelope: { magic: 'ESSENCECUT-BACKUP-1', kdf: 'PBKDF2-SHA256-150k',
    cipher: 'AES-GCM-256', salt: b64enc(salt), iv: b64enc(iv), data: b64enc(cipher) } }; }
async function decryptBackup(envelope, password) { try {
    if (!envelope || envelope.magic !== 'ESSENCECUT-BACKUP-1') return { ok: false, note: 'not-essencecut-backup' };
    const key = await deriveKey(password, b64dec(envelope.salt));
    const plain = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64dec(envelope.iv) }, key, b64dec(envelope.data));
    return { ok: true, project: JSON.parse(new TextDecoder().decode(plain)) }; }
  catch (e) { return { ok: false, note: 'wrong-password-or-corrupt' }; } }
function imageGenPlan(agent, prompt, format) {
  if (!agent || !agent.baseUrl) return { ok: false, mode: 'local-card', note: 'no-agent-local-card-fallback' };
  const local = /localhost|127\.0\.0\.1/.test(agent.baseUrl);
  const dims = formatDims(format || '9:16', '720p');
  return { ok: true, mode: local ? 'local' : 'cloud-byok',
    endpoint: agent.baseUrl.replace(/\/$/, '') + '/images/generations',
    body: { model: agent.imageModel || agent.model || 'image-model', prompt: String(prompt || ''),
      size: dims.w + 'x' + dims.h, n: 1 },
    note: local ? 'local-comfyui-gateway-no-upload' : 'byok-cloud-fees-yours-cors-may-block' }; }
function parseImageReply(json) { try { const d = (json.data || [])[0] || {};
    if (d.b64_json) return { ok: true, kind: 'b64', data: d.b64_json };
    if (d.url) return { ok: true, kind: 'url', data: d.url };
    return { ok: false, note: 'no-image-in-reply-fallback-local-card' }; }
  catch (e) { return { ok: false, note: 'bad-reply-fallback-local-card' }; } }
function duckCurve(voiceEnergies, opts) { opts = opts || {};
  const base = opts.musicVol == null ? 0.35 : opts.musicVol;
  const duckDb = opts.duckDb == null ? 12 : opts.duckDb;
  const ducked = base * Math.pow(10, -duckDb / 20);
  const thr = opts.threshold == null ? 0.08 : opts.threshold;
  const pts = (voiceEnergies || []).map(p => ({ t: +p.t.toFixed(2),
    gain: +((p.rms || 0) > thr ? ducked : base).toFixed(3) }));
  // smooth: limit gain change per step
  for (let i = 1; i < pts.length; i++) { const d = pts[i].gain - pts[i-1].gain;
    if (Math.abs(d) > 0.12) pts[i].gain = +(pts[i-1].gain + Math.sign(d) * 0.12).toFixed(3); }
  return pts; }
function audioRepairPlan(settings) { settings = settings || {}; const filters = [];
  if (settings.highpass !== false) filters.push('highpass=f=80');
  if (settings.denoise) filters.push('afftdn=nf=-25');
  if (settings.dereverb) filters.push('afftdn=nf=-20,acompressor=threshold=-18dB:ratio=2:attack=5:release=120');
  if (settings.loudnorm !== false) filters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
  return { filters, ffmpeg: filters.join(','), note: 'desktop-ffmpeg-real-webapp-preview-settings-only' }; }
const TEMPLATES_V12 = [
  { id:'sermon', scene:'講道', structure:['金句開頭','經文背景','三個重點','生活應用','禱告結尾'], cover:{hue:160,label:'講道精華'} },
  { id:'teach', scene:'教學', structure:['問題開頭','概念講解','例子示範','練習','總結'], cover:{hue:210,label:'教學精華'} },
  { id:'product', scene:'產品', structure:['痛點','示範','證明','價錢規格','行動呼籲'], cover:{hue:20,label:'產品介紹'} },
  { id:'family', scene:'家庭', structure:['溫馨開頭','故事','笑位/感動位','金句','祝福結尾'], cover:{hue:330,label:'家庭回憶'} },
  { id:'meeting', scene:'會議', structure:['結論先行','背景','討論重點','決定','下一步'], cover:{hue:260,label:'會議重點'} }];
function applyTemplateToSeries(episodes, templateId) {
  const tpl = TEMPLATES_V12.find(x => x.id === templateId) || TEMPLATES_V12[0];
  return (episodes || []).map((e,i) => Object.assign({}, e,
    { template: tpl.id, structure: tpl.structure, cover: Object.assign({}, tpl.cover,
      { title: e.name, ep: e.ep || i + 1 }) })); }
function performanceAdvice(records) { // local manual records only, nothing uploaded
  const recs = records || []; if (recs.length < 2)
    return { ok: false, note: 'record-at-least-2-results-local-only', advice: [] };
  const group = key => { const m = {};
    for (const r of recs) { const k = r[key] || 'unknown';
      (m[k] = m[k] || []).push(r); }
    return Object.entries(m).map(([k,rs]) => ({ k, n: rs.length,
      avgViews: Math.round(rs.reduce((a,r) => a + (+r.views || 0), 0) / rs.length),
      avgCompletion: +(rs.reduce((a,r) => a + (+r.completion || 0), 0) / rs.length).toFixed(1) }))
      .sort((a,b) => b.avgCompletion - a.avgCompletion || b.avgViews - a.avgViews); };
  const hooks = group('hook'), lens = group('lengthBucket');
  const advice = [];
  if (hooks.length) advice.push('Hook「' + hooks[0].k + '」完成率最高（' + hooks[0].avgCompletion + '%，' + hooks[0].n + ' 條），下次優先試');
  if (lens.length) advice.push('長度「' + lens[0].k + '」表現最好（完成率 ' + lens[0].avgCompletion + '%）');
  return { ok: true, hooks, lengths: lens, advice, note: 'local-records-only-not-uploaded' }; }


/* ---------- v1.2 market-reference batch (patterns only, no copied assets) ---------- */
function removeTimelineRanges(clips, ranges) { // remove [start,end] timeline ranges, split clips
  const rs = [...(ranges || [])].filter(r => r.end > r.start).sort((a,b) => a.start - b.start);
  if (!rs.length) return (clips || []).map(c => Object.assign({}, c));
  const out = []; let t = 0;
  for (const clip of (clips || [])) { const d = clipDur(clip); const cs = t, ce = t + d; t = ce;
    // keep sub-ranges of [cs,ce] outside removed ranges
    let segs = [[cs, ce]];
    for (const r of rs) { const next = [];
      for (const [a,b] of segs) { if (r.end <= a || r.start >= b) { next.push([a,b]); continue; }
        if (r.start > a) next.push([a, Math.min(r.start, b)]);
        if (r.end < b) next.push([Math.max(r.end, a), b]); }
      segs = next; }
    for (const [a,b] of segs) { if (b - a < 0.05) continue;
      const speed = clip.speed || 1;
      out.push(Object.assign({}, clip, { id: uid('clip'),
        in: +(clip.in + (a - cs) * speed).toFixed(2),
        out: +(clip.in + (b - cs) * speed).toFixed(2) })); } }
  return out; }
function transcriptDeletePlan(cues, deleteIds, clips) {
  const del = (cues || []).filter(c => (deleteIds || []).includes(c.id));
  const ranges = del.map(c => ({ start: c.start, end: c.end, text: c.text }));
  const removedSec = +ranges.reduce((a,r) => a + r.end - r.start, 0).toFixed(1);
  return { ranges, removedSec, keptCues: (cues || []).filter(c => !(deleteIds || []).includes(c.id)),
    newClips: removeTimelineRanges(clips || [], ranges),
    note: 'preview-before-apply-undo-available' }; }
function viralityBreakdown(candidate, opts) { // estimate only, never guarantees reach
  opts = opts || {}; const text = String((candidate && candidate.text) || '');
  const dur = candidate ? Math.max(1, candidate.end - candidate.start) : 30;
  const hookWords = ['點解','點樣','原來','竟然','記住','唔好','第一','秘訣','?','？','why','how','secret'];
  const hook = clamp(40 + hookWords.filter(w => text.includes(w)).length * 18, 5, 98);
  const quote = clamp(35 + EMOTION.filter(w => text.includes(w)).length * 12, 5, 98);
  const emotion = clamp(30 + ['愛','感恩','盼望','笑','驚喜','震撼','love','hope'].filter(w => text.includes(w)).length * 16, 5, 98);
  const completeness = clamp(text.length >= 18 ? 82 : 40 + text.length * 2, 5, 95);
  const length = clamp(100 - Math.abs(dur - (opts.targetSec || 45)) * 1.2, 10, 98);
  const parts = { hook: Math.round(hook), quote: Math.round(quote), emotion: Math.round(emotion),
    completeness: Math.round(completeness), length: Math.round(length) };
  const total = Math.round(parts.hook*.3 + parts.quote*.25 + parts.emotion*.15 +
    parts.completeness*.15 + parts.length*.15);
  const clarity = Math.round(parts.completeness*.5 + parts.length*.3 + parts.hook*.2);
  return { parts, total, clarity, mode: opts.clarityMode ? 'clarity' : 'virality',
    display: opts.clarityMode ? clarity : total, estimate: true,
    note: opts.clarityMode ? 'clarity-score-church-teach' : 'estimate-not-a-virality-guarantee' }; }
function makeRecipe(project, name) { return { magic: 'ESSENCECUT-RECIPE-1', name: name || '我的配方',
  settings: { styleId: project.styleId, format: project.format, quality: project.quality,
    targetSec: project.targetSec, platform: project.platform, transition: project.transition,
    fit: project.fit, filter: Object.assign({}, project.filter),
    subStyle: project.subTracks && project.subTracks[0] ? Object.assign({}, project.subTracks[0].style) : null,
    church: !!project.church, template: project.template || null,
    audioRepair: project.audioRepair || null } }; }
function applyRecipe(project, recipe) { if (!recipe || recipe.magic !== 'ESSENCECUT-RECIPE-1')
    return { ok: false, note: 'not-a-recipe' };
  const p = Object.assign({}, project); const s = recipe.settings || {};
  for (const k of ['styleId','format','quality','targetSec','platform','transition','fit','church','template','audioRepair'])
    if (s[k] != null) p[k] = s[k];
  if (s.filter) p.filter = Object.assign({}, s.filter);
  if (s.subStyle && p.subTracks) p.subTracks = p.subTracks.map(tr =>
    Object.assign({}, tr, { style: Object.assign({}, tr.style, s.subStyle) }));
  return { ok: true, project: sanitizeProject(p) }; }
function autoZoomPlan(clips, cues, opts) { opts = opts || {};
  if (opts.sen || opts.reduceMotion) return { enabled: false, keyframes: [], note: 'auto-off-sen-reduce-motion' };
  const kfs = []; let t = 0; const clipStarts = (clips || []).map(c => { const s = t; t += clipDur(c); return s; });
  for (const cue of (cues || [])) { const sc = scoreCue(cue, opts);
    if (sc.score >= (opts.threshold || 70)) kfs.push({ t: +cue.start.toFixed(2), scale: 1.08, cue: cue.text.slice(0, 24) },
      { t: +cue.end.toFixed(2), scale: 1 }); }
  for (let i = 1; i < (clips || []).length; i++)
    kfs.push({ t: +clipStarts[i].toFixed(2), scale: 1.05, transition: true },
      { t: +(clipStarts[i] + 0.6).toFixed(2), scale: 1 });
  return { enabled: true, keyframes: kfs.sort((a,b) => a.t - b.t), note: 'gentle-zoom-highlight-sentences' }; }
function teleprompterPlan(text, opts) { opts = opts || {}; const wpm = opts.wpm || 140;
  const lines = String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
  let t = 0; return { lines: lines.map(line => { const dur = Math.max(1.5, line.length / (wpm / 60) * 0.55);
      const item = { text: line, start: +t.toFixed(1), dur: +dur.toFixed(1) }; t += dur; return item; }),
    totalSec: +t.toFixed(1), fontScale: opts.elder ? 1.6 : 1, note: 'camera-permission-required' }; }
const SUB_TEMPLATES = [
  { id:'calm', label:'低刺激（預設）', anim:'none', size:44, color:'#ffffff', outline:2 },
  { id:'pop-word', label:'逐字彈出', anim:'pop', size:48, color:'#ffffff', outline:3 },
  { id:'keyword-big', label:'重點詞放大', anim:'keyword', size:46, color:'#ffe9a8', outline:3 },
  { id:'dual-line', label:'雙行對照', anim:'none', size:36, color:'#ffffff', outline:2, dual:true },
  { id:'karaoke', label:'卡拉OK逐字高亮', anim:'karaoke', size:46, color:'#ffffff', outline:2 }];
function applySubTemplate(track, templateId, opts) { opts = opts || {};
  const tpl = SUB_TEMPLATES.find(x => x.id === templateId) || SUB_TEMPLATES[0];
  const anim = (opts.sen || opts.reduceMotion) ? 'none' : tpl.anim;
  return Object.assign({}, track, { karaoke: anim === 'karaoke' || track.karaoke,
    style: Object.assign({}, track.style, { size: tpl.size, color: tpl.color, anim, template: tpl.id }) }); }
function badTakeCheck(cues, energies, frames) { const issues = [];
  const sorted = [...(cues || [])].sort((a,b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) { const gap = sorted[i].start - sorted[i-1].end;
    if (gap > 2.5) issues.push({ type:'long-pause', start:+sorted[i-1].end.toFixed(1), detail:'停頓 '+gap.toFixed(1)+' 秒' });
    if (sorted[i].text && sorted[i].text === sorted[i-1].text)
      issues.push({ type:'repeat', start:sorted[i].start, detail:'重複同一句' }); }
  for (const e of (energies || [])) if ((e.rms || 0) > 0.98)
    issues.push({ type:'clipping', start:+e.t.toFixed(1), detail:'音量可能爆' });
  if (frames && frames.length) { let run = 0;
    for (const f of frames) { if ((f.luma == null ? 1 : f.luma) < 0.02) { run++;
        if (run === 3) issues.push({ type:'black', start:+f.t.toFixed(1), detail:'畫面全黑段' }); }
      else run = 0; } }
  return { issues, count: issues.length,
    checked: { cues: true, audio: !!(energies && energies.length), frames: !!(frames && frames.length) },
    note: frames && frames.length ? 'checked-with-frame-luma' : 'black-frame-not-checked-no-frame-data' }; }

/* ---------- v1.2 manuscript-guided editing ---------- */
const COLLOQUIAL_MAP = [['唔係','不是'],['點解','為什麼'],['點樣','怎樣'],['冇','沒有'],['唔','不'],
['嘅','的'],['係','是'],['咗','了'],['佢哋','他們'],['佢','他'],['我哋','我們'],['你哋','你們'],
['呢度','這裡'],['呢','這'],['嗰','那'],['啲','些'],['乜嘢','什麼'],['乜','什麼'],['嚟','來'],
['畀','給'],['俾','給'],['睇','看'],['講','說'],['知唔知','知不知道'],['真係','真是'],['好','很']];
function normalizeForAlign(s) { let t = String(s || '');
for (const [a,b] of COLLOQUIAL_MAP) t = t.split(a).join(b);
return t.replace(/[\s，。！？、；：「」『』（）()\[\]《》〈〉…—·.,!?;:'"“”‘’\-_/|]/g, '').toLowerCase();}
function bigramSim(a, b) { a = normalizeForAlign(a); b = normalizeForAlign(b);
if (!a ||!b) return 0; if (a === b) return 1;
if (a.includes(b) || b.includes(a)) return 0.92;
const grams = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) {
const g = s.slice(i, i+2); m.set(g, (m.get(g) || 0) + 1);} return m;};
const ga = grams(a), gb = grams(b); let hit = 0, total = 0;
for (const [g,n] of ga) { total += n; hit += Math.min(n, gb.get(g) || 0);}
for (const [,n] of gb) total += n;
return total? +(2 * hit / total).toFixed(3): 0;}
const MS_SCRIPTURE_RE = /([\u4e00-\u9fff]{2,6}\s?\d{1,3}\s?[:：]\s?\d{1,3}(?:\s?[-–~]\s?\d{1,3})?)/;
function parseManuscript(text) { const sections = []; let cur = { title:'開首', sentences: []};
sections.push(cur);
for (const rawLine of String(text || '').split(/\n+/)) { const line = rawLine.trim(); if (!line) continue;
const head = line.match(/^#{1,3}\s*(.+)$/) || line.match(/^$/) || line.match(/^第[一二三四五六七八九十\d]+[段部分章][：:、.]?\s*(.*)$/);
if (head) { cur = { title: (head[1] || line).trim() || line, sentences: []}; sections.push(cur); continue;}
const spk = line.match(/^([^：:]{1,12})[：:]\s*(.+)$/);
const body = spk &&!/^\d+$/.test(spk[1])? spk[2]: line;
const speaker = spk &&!/^\d+$/.test(spk[1])? spk[1].trim(): '';
for (const part of body.split(/(?<=[。！？!?；;])\s*/).map(s => s.trim()).filter(Boolean)) {
const ref = part.match(MS_SCRIPTURE_RE);
cur.sentences.push({ id: uid('ms'), text: part, speaker, section: cur.title,
scripture: ref? ref[1].replace(/\s/g,''): ''});}}
const sentences = sections.flatMap(s => s.sentences);
return { sections: sections.filter(s => s.sentences.length || s.title!== '開首'), sentences,
count: sentences.length};}
function alignManuscript(manuscript, cues, glossary) {
const ms = typeof manuscript === 'string'? parseManuscript(manuscript): manuscript;
const timed = (cues || []).filter(c => c.end > c.start);
if (!timed.length) return { ok: false, note: 'need-transcript-timecodes-first',
alignments: ms.sentences.map(s => ({ sentence: s, cue: null, confidence: 0, status: 'no-timecode'})),
offScript: [], matched: 0, unmatched: ms.count};
const used = new Set(); const alignments = ms.sentences.map(s => {
let best = null, bestScore = 0;
for (const cue of timed) { let sc = bigramSim(s.text, cue.text);
for (const g of (glossary || [])) if (g.from && s.text.includes(g.to) && cue.text.includes(g.from)) sc += 0.08;
if (used.has(cue.id)) sc *= 0.55;
if (sc > bestScore) { bestScore = sc; best = cue;}}
const confidence = +Math.min(1, bestScore).toFixed(2);
if (best && confidence >= 0.35) { used.add(best.id);
return { sentence: s, cue: best, confidence, status: confidence >= 0.7? 'matched': 'fuzzy'};}
return { sentence: s, cue: null, confidence, status: 'not-found'};});
const offScript = timed.filter(c =>!used.has(c.id));
return { ok: true, alignments, offScript,
matched: alignments.filter(a => a.status!== 'not-found').length,
unmatched: alignments.filter(a => a.status === 'not-found').length,
suggestions: alignments.filter(a => a.status === 'not-found').map(a => ({
sentence: a.sentence.text, options: ['teleprompter-rerecord','ai-voiceover-guide','broll-card']}))};}
function manuscriptModePlan(alignResult, cues, mode) {
const a = (alignResult && alignResult.alignments) || [];
const found = a.filter(x => x.cue);
if (mode === 'follow') return { mode, keepRanges: found.map(x =>
({ start: x.cue.start, end: x.cue.end, text: x.sentence.text})),
removeRanges: (alignResult.offScript || []).map(c => ({ start: c.start, end: c.end, text: c.text})),
note: 'keep-only-script-content'};
if (mode === 'reorder') return { mode, order: found.map(x =>
({ cueId: x.cue.id, start: x.cue.start, end: x.cue.end, section: x.sentence.section, text: x.sentence.text})),
note: 'clips-reordered-to-manuscript-sections'};
// reference: boost highlight scoring for on-script cues
const onScript = new Set(found.map(x => x.cue.id));
return { mode: 'reference', boostedCueIds: [...onScript],
boost: 25, note: 'ai-highlights-prefer-script-key-points'};}
function manuscriptToCues(alignResult) { return ((alignResult && alignResult.alignments) || [])
.filter(a => a.cue).map(a => ({ id: uid('cue'), start: a.cue.start, end: a.cue.end,
text: a.sentence.text, speaker: a.sentence.speaker || a.cue.speaker || '',
source: 'manuscript'})).sort((x,y) => x.start - y.start);}
const MANUSCRIPT_TEMPLATES = [
{ id:'sermon', label:'講道稿', text:'# 引言\n弟兄姊妹，今日我哋一齊睇一段經文。\n# 經文\n（寫低經文引用，例如 約翰福音 3:16）\n# 第一點\n# 第二點\n# 應用與結語\n'},
{ id:'teaching', label:'教學稿', text:'# 學習目標\n# 概念講解\n# 例子\n# 練習\n# 總結\n'},
{ id:'script', label:'劇本', text:'# 第一場\n旁白：\n主角：\n# 第二場\n'}];

/* ---------- v1.2 script rescue: messy delivery ---------- */
const FILLER_RE = /(嗯+|呃+|即係咁|咁樣啦|嗰個呢|其實呢|um+|uh+|er+)/gi;
function takeScore(sentence, cue, energies) { const sim = bigramSim(sentence.text, cue.text);
  const completeness = clamp(normalizeForAlign(cue.text).length /
    Math.max(1, normalizeForAlign(sentence.text).length), 0, 1);
  const fillers = (cue.text.match(FILLER_RE) || []).length;
  let volume = 0.7; const seg = (energies || []).filter(e => e.t >= cue.start && e.t <= cue.end);
  if (seg.length) { const rms = seg.reduce((a,e) => a + (e.rms || 0), 0) / seg.length;
    volume = clamp(1 - Math.abs(rms - 0.45) * 1.6, 0, 1); }
  const pausePenalty = cue.pauseAfter > 2.5 ? 0.12 : 0;
  return { sim: +sim.toFixed(2), completeness: +completeness.toFixed(2), volume: +volume.toFixed(2),
    fillers, score: +clamp(sim*.5 + completeness*.3 + volume*.2 - fillers*.05 - pausePenalty, 0, 1).toFixed(3) }; }
function bestTakes(manuscript, cues, energies) {
  const ms = typeof manuscript === 'string' ? parseManuscript(manuscript) : manuscript;
  return ms.sentences.map(sentence => { const takes = (cues || [])
      .map(cue => ({ cue, ...takeScore(sentence, cue, energies) }))
      .filter(t => t.sim >= 0.3).sort((a,b) => b.score - a.score);
    const best = takes[0] || null;
    const status = !best ? 'missing' : (best.completeness < 0.65 || best.sim < 0.55 ? 'partial' : 'complete');
    return { sentence, takes, best, status }; }); }
function coverageReport(manuscript, cues, energies) { const rows = bestTakes(manuscript, cues, energies);
  const complete = rows.filter(r => r.status === 'complete').length;
  const partial = rows.filter(r => r.status === 'partial').length;
  const missing = rows.filter(r => r.status === 'missing');
  const coverage = rows.length ? Math.round((complete + partial * 0.5) / rows.length * 100) : 0;
  return { rows, complete, partial, missing: missing.map(r => r.sentence), coverage,
    note: 'missing-sentences-can-rerecord-one-by-one' }; }
function cleanupRanges(cues, chosenIds) { const ranges = []; const sorted = [...(cues || [])]
    .sort((a,b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) { const c = sorted[i];
    const next = sorted[i+1];
    if (next && next.start - c.end > 2.5)
      ranges.push({ start: +(c.end + 0.4).toFixed(1), end: +(next.start - 0.2).toFixed(1),
        type: 'long-pause', text: '' });
    if (chosenIds && chosenIds.has(c.id)) continue;
    // false start: short fragment then restart of similar sentence
    if (next && c.text === next.text)
      ranges.push({ start: c.start, end: c.end, type: 'repeat', text: c.text });
    else if (next && normalizeForAlign(c.text).length <= 8 &&
        bigramSim(c.text, next.text.slice(0, Math.max(6, c.text.length))) > 0.3)
      ranges.push({ start: c.start, end: c.end, type: 'false-start', text: c.text });
    else if ((c.text.match(FILLER_RE) || []).length >= 2 && normalizeForAlign(c.text).length <= 10)
      ranges.push({ start: c.start, end: c.end, type: 'filler', text: c.text });
  }
  return ranges; }
function scriptRescuePlan(manuscript, cues, opts) { opts = opts || {};
  const cov = coverageReport(manuscript, cues, opts.energies);
  const chosen = new Set(); const orderedClips = [];
  for (const row of cov.rows) { if (!row.best) continue; chosen.add(row.best.cue.id);
    orderedClips.push({ id: uid('clip'), mediaId: row.best.cue.mediaId || opts.mediaId || 'main',
      in: row.best.cue.start, out: row.best.cue.end, speed: 1,
      label: row.sentence.text.slice(0, 30), sourceName: row.best.cue.sourceName || '' }); }
  const cleanup = cleanupRanges(cues, chosen);
  const offScriptGood = (cues || []).filter(c => !chosen.has(c.id) &&
    !cleanup.some(r => r.start === c.start) && scoreCue(c, opts).score >= 65)
    .map(c => ({ cue: c, note: 'off-script-but-good-keep?' }));
  return { coverage: cov.coverage, complete: cov.complete, partial: cov.partial,
    missing: cov.missing, rows: cov.rows, orderedClips, cleanup, offScriptGood,
    insertPlan: cov.missing.map(s => ({ sentence: s.text, section: s.section,
      action: 'teleprompter-rerecord-one-sentence-then-auto-insert' })),
    note: 'reordered-to-script-best-takes-chosen' }; }

return { recorderPlan, exportLadder, exportRetryPlan, chunkPlan, classifyImport, dedupeMedia, sortMedia, mediaTotals, multiUsePlan, glossaryPreview, cycleSpeaker, verifyChecklist, translatePlan, parseTranslateReply, estimateOffset, proxyPlan, switchPlan, buildFCPXML, buildPremiereXML, qrMatrix, qrSvg, encryptBackup, decryptBackup, imageGenPlan, parseImageReply, duckCurve, audioRepairPlan, TEMPLATES_V12, applyTemplateToSeries, performanceAdvice, removeTimelineRanges, transcriptDeletePlan, viralityBreakdown, makeRecipe, applyRecipe, autoZoomPlan, teleprompterPlan, SUB_TEMPLATES, applySubTemplate, badTakeCheck, normalizeForAlign, bigramSim, parseManuscript, alignManuscript, manuscriptModePlan, manuscriptToCues, MANUSCRIPT_TEMPLATES, takeScore, bestTakes, coverageReport, cleanupRanges, scriptRescuePlan, uid, smoothFocusKfs, pickMainFace, faceSamplesToKfs, detectBeats, beatCutPoints, snapCutsToBeats, asrCuesFromResults, asrFallbackPlan, episodeChoicePlan, splitEpisodes, episodeFileName, moveSegmentToEpisode, seriesPlaylist, bilingualRows, parseSpeakers, summarizeChapters, batchQueue, batchRun, learnGlossary, parseDurationInput, suggestSegmentCount, allocateSegments, mediaHealthCheck, threeLengths, rhythmCheck, emotionCurve, audiencePreview, brollSuggestions, repurposePack, handoverCSV, vocabCards, renderEstimate, multiVersionCandidates, hookVariants, batchCombos, applyGlossary, detectScriptureRefs, SCENES, detectCleanup, checkReadability, fixReadability, applyBrandKit, publishPackPlus, PRIVACY_CHECKLIST, focusAt, makeSnapshot, diffSummary, IDEA_ANGLES, ideaAnglesFromCues, INSPIRATION, drawInspiration, COACH_QUESTIONS, dailyPrompt, STRUCTURES, seriesCalendar, ideaLibraryOps, clamp, fmtTime, srtTime, vttTime, assTime, parseClock, parseSRT, parseVTT, parseASS, parseSubtitles,
  cuesToSRT, cuesToVTT, cuesToASS, transcriptToCues, scoreCue, pickHighlights, detectSilence,
  clipDur, timelineDur, splitClip, moveClip, duplicateClip, trimClip, splitCue, mergeCues, shiftCues,
  FORMATS, formatDims, PLATFORMS, STYLES, karaokeWords, duckGain, buildEDL, publishPack, sanitizeProject, estimateProvider };
});
