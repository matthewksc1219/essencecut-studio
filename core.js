/* CantonReel Studio core logic — shared by WebApp (browser) and Node tests. MIT-style original code. */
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
  if (n.endsWith('.ttml') || n.endsWith('.xml') || /<tt[\s>]/.test(text)) return parseTTML(text);
  if (n.endsWith('.sbv') || /^\d+:\d{2}:\d{2}[.,]\d+,\d+:\d{2}:\d{2}/.test(String(text||'').trim())) return parseSBV(text);
  return parseSRT(text); }
function cuesToSRT(cues) { return cues.map((c, i) => (i + 1) + '\n' + srtTime(c.start) + ' --> ' + srtTime(c.end) + '\n' + c.text + '\n').join('\n'); }
function cuesToVTT(cues) { return 'WEBVTT\n\n' + cues.map(c => vttTime(c.start) + ' --> ' + vttTime(c.end) + '\n' + c.text + '\n').join('\n'); }
function hexToAss(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '&H00FFFFFF'; const v = m[1]; return '&H00' + v.slice(4, 6) + v.slice(2, 4) + v.slice(0, 2); }
function cuesToASS(cues, style, title) { style = style || {};
  const align = { bottom: 2, middle: 5, top: 8 }[style.position || 'bottom'] || 2;
  const head = '[Script Info]\nTitle: ' + (title || 'EssenceCut') + '\nScriptType: v4.00+\nPlayResX: ' + (style.playResX || 1080) + '\nPlayResY: ' + (style.playResY || 1920) + '\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginV, Outline, Shadow\nStyle: Default,' + (style.font || 'Noto Sans TC') + ',' + Math.round((style.size || 42)) + ',' + hexToAss(style.color || '#ffffff') + ',' + hexToAss(style.outline || '#000000') + ',&H80000000,1,' + align + ',60,2,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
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
function formatDims(ratio, quality) { return outputDims(ratio, quality); } /* v1.5: true short-side pixels */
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
    const reel = String(c.name || c.mediaId || 'CLIP').replace(/\s+/g, '_').slice(0, 24);
    lines.push(String(i + 1).padStart(3, '0') + '  ' + reel.padEnd(24) + ' V     C        ' +
      srtTime(c.in).replace(',', ':') + ' ' + srtTime(c.out).replace(',', ':') + ' ' + srtTime(t).replace(',', ':') + ' ' + srtTime(t + d).replace(',', ':'));
    lines.push('* FROM CLIP NAME: ' + (c.name || c.mediaId || 'CLIP')); t += d; });
  return lines.join('\n') + '\n'; }
function publishPack(project, highlights) { const title = project.title || '精華短片';
  const tags = ['#精華', '#短片', '#' + (project.platform || 'shorts')];
  const desc = (highlights && highlights.length ? highlights.map(h => '• ' + (h.text || fmtTime(h.start))).join('\n') : title);
  return { title, description: desc, hashtags: tags.join(' ') }; }

/* ---------- Project sanitize: strip keys/secrets on export ---------- */
const SECRET_RE = /(api[_-]?key|secret|token|password|authorization|bearer|(^|[^a-z])pin([^a-z]|$))/i;
function sanitizeProject(obj) { if (Array.isArray(obj)) return obj.map(sanitizeProject);
  if (obj && typeof obj === 'object') { const out = {};
    for (const [k, v] of Object.entries(obj)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; if (SECRET_RE.test(k)) continue; if (k === 'id' && typeof v === 'string') { out[k] = v.replace(/[^A-Za-z0-9_-]/g, ''); continue; } if (k === 'agents') { out[k] = (v || []).map(a => { const c = Object.assign({}, a); delete c.key; return c; }); continue; } out[k] = sanitizeProject(v); }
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
function fixReadability(cues) { return readableCues(cues || []); }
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
function exportLadder(quality) { const all = ['4K','1440p','1080p','720p','480p'];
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
  const mt = String(mime || '').toLowerCase();
  if (/\.(srt|vtt|ass|ssa)$/.test(n)) return { kind: 'subtitle', ext, supported: true };
  /* v1.6: unsupported container wins over a generic video/* MIME (MKV bug) */
  if (['mkv','avi','wmv','flv','ts','mts','m2ts','mpg','mpeg','3gp'].includes(ext))
    return { kind: 'video', ext, supported: false, quarantined: true,
      note: 'unsupported-container-convert-first-desktop-proxy-transcode' };
  if (mt.startsWith('video/') || ['mp4','webm','mov','m4v'].includes(ext)) {
    const hevc = /hvc1|hev1|hevc|h265/.test(mt) || ext === 'mov';
    return { kind: 'video', ext, supported: true, probeRequired: true,
      note: hevc ? 'mov-hevc-depends-on-browser-codec-probe-required' : '' }; }
  if (mt.startsWith('audio/') || ['mp3','wav','m4a','aac','ogg','flac'].includes(ext))
    return { kind: 'audio', ext, supported: true, probeRequired: true };
  if (mt.startsWith('image/') || ['jpg','jpeg','png','webp','gif','heic','heif'].includes(ext))
    return { kind: 'image', ext, supported: !['heic','heif'].includes(ext),
      quarantined: ['heic','heif'].includes(ext),
      note: ['heic','heif'].includes(ext) ? 'heic-convert-first' : '' };
  return { kind: 'unknown', ext, supported: false, quarantined: true, note: 'unsupported-file-type' }; }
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

/* ---------- v1.3: prompt-first, Jyutping, schedule, performance, image-text,
   genre presets, link guide, dubbing guide, long-video, emoji captions, handover ---------- */
const VERSION = '3.2.0';
const CN_NUM = { '一':1,'二':2,'兩':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'廿':20,'卅':30 };
function cnNum(s) { s = String(s || '').trim(); if (/^\d+$/.test(s)) return +s;
  if (s.length === 1) return CN_NUM[s] || null;
  if (s[0] === '十') return 10 + (CN_NUM[s[1]] || 0);
  if (s[1] === '十') return (CN_NUM[s[0]] || 0) * 10 + (CN_NUM[s[2]] || 0);
  return null; }
function parsePromptRequirement(text) {
  const s = String(text || ''); const matched = [];
  const num = '(\\d+|[一二兩两三四五六七八九十廿卅]+)';
  let segments = null, perSegSec = null, totalSec = null, episodes = null;
  let m = new RegExp('每(?:段|集|條|条)(?:約|约|大概)?\\s*' + num + '\\s*(秒|分鐘|分钟|分)').exec(s)
       || new RegExp('each[^0-9]{0,12}(\\d+)\\s*(s|sec|seconds)','i').exec(s);
  if (m) { perSegSec = cnNum(m[1]) * (/分/.test(m[2]) ? 60 : 1); matched.push('perSegSec'); }
  m = new RegExp(num + '\\s*(?:段|個片段|个片段|segments?|clips?)','i').exec(s);
  if (m) { segments = cnNum(m[1]); matched.push('segments'); }
  m = new RegExp(num + '\\s*(?:集|episodes?)','i').exec(s);
  if (m) { episodes = cnNum(m[1]); matched.push('episodes'); }
  m = new RegExp('(?:總共|总共|一共|剪成|做成|整成|total(?:ly)?)\\s*(?:約|约)?\\s*' + num + '\\s*(秒|分鐘|分钟|分|seconds?|minutes?)','i').exec(s)
   || new RegExp(num + '\\s*(秒|分鐘|分钟)\\s*(?:精華|精华|短片|片|highlight)','i').exec(s);
  if (m) { totalSec = cnNum(m[1]) * (/分|minute/i.test(m[2]) ? 60 : 1); matched.push('totalSec'); }
  if (!totalSec && segments && perSegSec) totalSec = segments * perSegSec;
  if (!perSegSec && totalSec && segments) perSegSec = Math.round(totalSec / segments);
  if (!segments && totalSec && perSegSec) segments = Math.max(1, Math.round(totalSec / perSegSec));
  const audMap = [['青少年|年青人|年輕人|年輕|中學生|teen','teen'],['長者|老人家|elder|senior','elder'],
    ['教會|教会|弟兄姊妹|會眾|会众|church','church'],['小朋友|兒童|儿童|kids?|children','child'],
    ['家長|家长|父母|parents?','parent'],['家庭|家人|family','family']];
  let audience = null; for (const [re, v] of audMap) if (new RegExp(re, 'i').test(s)) { audience = v; matched.push('audience'); break; }
  const emoMap = [['感動|感动|催淚|touching','touching'],['搞笑|好笑|笑位|funny','funny'],
    ['溫馨|温馨|暖心|warm','warm'],['震撼|熱血|热血|exciting','exciting'],['嚴肅|严肃|莊重|庄重|serious','serious'],
    ['輕鬆|轻松|chill|relax','relaxed'],['勵志|励志|inspiring','inspiring']];
  let emotion = null; for (const [re, v] of emoMap) if (new RegExp(re, 'i').test(s)) { emotion = v; matched.push('emotion'); break; }
  let format = null;
  if (/9\s*[:：]\s*16|直(?:度|片|版|式)|豎屏|竖屏|vertical|portrait/i.test(s)) format = '9:16';
  else if (/16\s*[:：]\s*9|橫(?:度|片|版|式)|横(?:屏|版)|horizontal|landscape/i.test(s)) format = '16:9';
  else if (/1\s*[:：]\s*1|方形|square/i.test(s)) format = '1:1';
  else if (/4\s*[:：]\s*5/.test(s)) format = '4:5';
  if (format) matched.push('format');
  let platform = null;
  if (/shorts/i.test(s)) platform = 'shorts'; else if (/reels/i.test(s)) platform = 'reels';
  else if (/tiktok|抖音/i.test(s)) platform = 'tiktok'; else if (/youtube|油管/i.test(s)) platform = 'youtube';
  else if (/教會投影|教会投影|投影/.test(s)) platform = 'church';
  if (platform) { matched.push('platform'); if (!format) format = (PLATFORMS.find(p => p.id === platform) || {}).ratio || null; }
  const clause = (re) => { const mm = re.exec(s); if (!mm) return [];
    return mm[1].split(/[,，、和同與与]/).map(x => x.trim()).filter(x => x && x.length <= 12); };
  const keep = clause(/(?:保留|留低|keep)\s*([^，。；;]+)/i);
  const avoid = clause(/(?:唔要|不要|剪走|刪走|删走|去掉|avoid|remove)\s*([^，。；;]+)/i);
  if (keep.length) matched.push('keep'); if (avoid.length) matched.push('avoid');
  return { segments, perSegSec, totalSec, episodes, audience, emotion, format, platform, keep, avoid, matched,
    note: matched.length ? 'local-rule-parse-preview-editable-byok-optional' : 'nothing-recognised-edit-manually' };
}
function promptApplyPlan(parsed, current) {
  parsed = parsed || {}; current = current || {}; const settings = {}; const changes = [];
  const set = (k, v, label) => { if (v != null && v !== '' && current[k] !== v) { settings[k] = v; changes.push(label + ' → ' + v); } };
  set('targetSec', parsed.totalSec, '總時長(秒)'); set('segCount', parsed.segments, '段數');
  set('format', parsed.format, '格式'); set('platform', parsed.platform, '平台');
  if (parsed.audience === 'church') { set('purpose', 'church', '用途'); set('styleId', 'church', '風格'); settings.church = true; changes.push('教會模式 → 開（永不賣廣告）'); }
  if (parsed.audience === 'elder') set('styleId', 'elder', '風格');
  if (parsed.audience === 'teen' && parsed.emotion === 'funny') set('styleId', 'vlog', '風格');
  if (parsed.keep && parsed.keep.length) set('keep', parsed.keep.join(','), '保留關鍵字');
  if (parsed.avoid && parsed.avoid.length) set('avoid', parsed.avoid.join(','), '唔要內容');
  return { settings, changes, episodes: parsed.episodes || null,
    note: 'preview-only-apply-after-user-confirms' };
}

/* Jyutping (粵語拼音) local dictionary: common Cantonese + church vocabulary.
   One common reading per character; word table overrides polyphones.
   Unknown characters are honestly marked, never guessed silently. */
const JYUT_DICT_SRC = [
'我ngo5 你nei5 佢keoi5 哋dei6 們mun4 呢ni1 嗰go2 邊bin1 度dou6 點dim2 樣joeng6 咩me1 乜mat1 嘢je5 係hai6 唔m4 有jau5 冇mou5 嘅ge3 咗zo2 喺hai2 嚟lai4 去heoi3 到dou3 咁gam3 呀aa3 啦laa1 喎wo3 啲di1 曬saai3 晒saai3 埋maai4 添tim1 咋zaa3 啫ze1 喇laa3 啊aa3 囉lo1 嘛maa3 啩gwaa3 掛gwaa3 滯zai6 勁ging6 掂dim6 啱ngaam1 錯co3 對deoi3',
'講gong2 聽teng1 睇tai2 食sik6 飲jam2 行haang4 走zau2 跑paau2 坐co5 企kei5 瞓fan3 起hei2 做zou6 買maai5 賣maai6 畀bei2 拎ling1 攞lo2 放fong3 開hoi1 關gwaan1 閂saan1 入jap6 出ceot1 上soeng5 落lok6 過gwo3 返faan1 知zi1 明ming4 白baak6 諗nam2 覺gok3 得dak1 想soeng2 要jiu3 會wui5 可ho2 以ji5 能nang4 應jing1 該goi1 敢gam2 肯hang2 願jyun6 意ji3 愛oi3 恨han6 怕paa3 驚geng1 笑siu3 喊haam3 叫giu3 問man6 答daap3 話waa6 讀duk6 寫se2 學hok6 教gaau3 練lin6 習zaap6 玩waan2 唱coeng3 跳tiu3 舞mou5 畫waak6 影jing2 打daa2 幫bong1 助zo6 等dang2 搵wan2 揀gaan2 選syun2 換wun6 改goi2 整zing2 修sau1 洗sai2 煮zyu2 燒siu1 炒caau2 蒸zing1 焗guk6 切cit3 斬zaam2 死sei2 活wut6 生saang1 病beng6 痛tung3 醫ji1 治zi6 療liu4 救gau3 護wu6 照ziu3 顧gu3 養joeng5 育juk6 訓fan3 沖cung1 涼loeng4 刷caat3 著zoek3 除ceoi4 遊jau4 泳wing6 踢tek3 拍paak3 錄luk6 播bo3 剪zin2 貼tip3 傳cyun4 送sung3 收sau1 發faat3 寄gei3 借ze3 還waan4 欠him3 賺zaan6 蝕sit6 輸syu1 贏jeng4 考haau2 試si3 溫wan1 習zaap6 功gung1 課fo3 測cak1 驗jim6 畢bat1 業jip6 入jap6 職zik1 辭ci4 職zik1 升sing1 職zik1 加gaa1 薪san1 減gaam2 薪san1 退休teoi3 休jau1',
'人jan4 男naam4 女neoi5 仔zai2 囡naam4 父fu6 母mou5 爸baa1 媽maa1 哥go1 姐ze2 弟dai6 妹mui6 朋pang4 友jau5 老lou5 師si1 先sin1 小siu2 太taai3 牧muk6 傳cyun4 兄hing1 姊zi2 眾zung3 基gei1 督duk1 耶je4 穌sou1 神san4 帝dai3 聖sing3 靈ling4 經ging1 文man4 福fuk1 音jam1 祈kei4 禱tou2 敬ging3 拜baai3 詩si1 歌go1 恩jan1 典din2 信seon3 心sam1 盼paan3 望mong6 喜hei2 樂lok6 平ping4 安on1 希hei1 兒ji4 童tung4 青cing1 年nin4 長zoeng2 者ze2 家gaa1 庭ting4 夫fu1 妻cai1 婚fan1 姻jan1 孩haai4 子zi2 孫syun1 爺je4 嫲maa4 公gung1 婆po4 叔suk1 伯baak3 姑gu1 姨ji4 舅kau5 甥sang1 姪zat6 鄰leon4 居geoi1 同tung4 事si6 上soeng6 司si1 老lou5 細sai3 客haak3 戶wu6 顧gu3 客haak3 醫ji1 生saang1 護wu6 士si6 警ging2 察caat3 消siu1 防fong4 員jyun4 司si1 機gei1 廚cyu4 師si1 侍si6 應jing3 售sau6 貨fo3 員jyun4 收sau1 銀ngan4 員jyun4 保bou2 安on1 清cing1 潔git3 工gung1 農nung4 民man4 工gung1 人jan4 商soeng1 人jan4 律leot6 師si1 會wui6 計gai3 師si1 工gung1 程cing4 師si1 設cit3 計gai3 師si1 記gei3 者ze2 主zyu2 持ci4 人jan4 演jin2 員jyun4 歌go1 手sau2 作zok3 家gaa1 畫waak6 家gaa1 科fo1 學hok6 家gaa1',
'一jat1 二ji6 三saam1 四sei3 五ng5 六luk6 七cat1 八baat3 九gau2 十sap6 百baak3 千cin1 萬maan6 億jik1 零ling4 第dai6 年nin4 月jyut6 日jat6 時si4 分fan1 秒miu5 鐘zung1 今gam1 天tin1 明ming4 昨zok6 晚maan5 早zou2 朝ziu1 下haa6 午ng5 夜je6 晝zau3 星sing1 期kei4 禮lai5 周zau1 末mut6 春ceon1 夏haa6 秋cau1 冬dung1 季gwai3 節zit3 誕daan3 新san1 尋cam4 琴kam4 聽ting1 晝zau3 傍pong4 晚maan5 深sam1 夜je6 凌ling4 晨san4 上soeng6 午ng5 中zung1 午ng5 下haa6 午ng5 黃wong4 昏fan1 半bun3 夜je6 每mui5 逐zuk6 全cyun4 部bou6 分fan6 半bun3 齊cai4 幾gei2 多do1 少siu2 啲di1 點dim2 解gaai2 邊bin1 個go3 邊bin1 度dou6 幾gei2 時si4 邊bin1 啲di1 呢ni1 啲di1 嗰go2 啲di1',
'大daai6 小siu2 多do1 少siu2 好hou2 壞waai6 新san1 舊gau6 長coeng4 短dyun2 高gou1 低dai1 快faai3 慢maan6 熱jit6 冷laang5 暖nyun5 涼loeng4 乾gon1 濕sap1 光gwong1 暗am3 亮loeng6 黑hak1 白baak6 紅hung4 黃wong4 藍laam4 綠luk6 紫zi2 灰fui1 粉fan2 橙caang2 金gam1 銀ngan4 銅tung4 鐵tit3 靚leng3 醜cau2 美mei5 麗lai6 淨zing6 污wu1 糟zou1 忙mong4 閒haan4 累leoi6 攰gui6 精zing1 神san4 傷soeng1 感gam2 動dung6 搞gaau2 趣ceoi3 悶mun6 重cung5 輕heng1 硬ngaang6 軟jyun5 粗cou1 幼jau3 厚hau5 薄bok6 闊fut3 窄zaak3 深sam1 淺cin2 遠jyun5 近kan5 左zo2 右jau6 前cin4 後hau6 內noi6 外ngoi6 中zung1 間gaan1 旁pong4 頂ding2 底dai2 滿mun5 空hung1 實sat6 虛heoi1 真zan1 假gaa2 正zing3 確kok3 難naan4 易ji6 簡gaan2 單daan1 複fuk1 雜zaap6 特dak6 別bit6 普pou2 通tung1 凡faan4 偉wai5 強koeng4 弱joek6 富fu3 貴gwai3 窮kung4 貧pan4 健gin6 康hong1 壯zong3 瘦sau3 肥fei4 圓jyun4 方fong1 直zik6 彎waan1 尖zim1 鈍deon6 利lei6 滑waat6 澀sap1 香hoeng1 臭cau3 甜tim4 酸syun1 苦fu2 辣laat6 鹹haam4 淡daam6 鮮sin1 腥seng1 濃nung4 稀hei1 密mat6 疏so1 鬆sung1 緊gan2 彈daan6 性sing3 穩wan2 定ding6 危ngai4 險him2 安on1 全cyun4 舒syu1 服fuk6 辛san1 苦fu2 幸hang6 福fuk1 快faai3 樂lok6 悲bei1 傷soeng1 憤fan5 怒nou6 恐hung2 懼geoi6 驚ging1 喜hei2 意ji3 外ngoi6 失sat1 望mong6 滿mun5 足zuk1 感gam2 恩jan1 驕giu1 傲ngou6 謙him1 虛heoi1 勇jung5 敢gam2 膽daam2 小siu2 聰cung1 明ming4 蠢ceon2 笨ban6 勤kan4 力lik6 懶laan5 惰do6 誠sing4 實sat6 謊fong1 言jin4 善sin6 良loeng4 惡ok3 毒duk6',
'屋uk1 房fong4 門mun4 窗coeng1 牆coeng4 樓lau4 梯tai1 街gaai1 路lou6 橋kiu4 車ce1 船syun4 飛fei1 機gei1 火fo2 地dei6 鐵tit3 巴baa1 士si2 的dik1 店dim3 舖pou3 市si5 場coeng4 超ciu1 級kap1 校haau6 院jyun2 園jyun4 山saan1 河ho4 海hoi2 湖wu4 島dou2 森sam1 林lam4 樹syu6 花faa1 草cou2 葉jip6 果gwo2 菜coi3 飯faan6 麵min6 包baau1 茶caa4 啡fe1 酒zau2 水seoi2 奶naai5 糖tong4 鹽jim4 油jau4 肉juk6 魚jyu4 雞gai1 豬zyu1 牛ngau4 羊joeng4 蝦haa1 蟹haai5 蛋daan2 湯tong1 粥zuk1 餅beng2 糕gou1 廚cyu4 房fong4 廁ci3 所so2 浴juk6 室sat1 客haak3 廳teng1 睡seoi6 房fong4 書syu1 房fong4 陽joeng4 台toi4 天tin1 台toi4 地dei6 下haa6 停ting4 車ce1 場coeng4 商soeng1 場coeng4 街gaai1 市si5 超ciu1 市si5 便bin6 利lei6 店dim3 餐caan1 廳teng1 茶caa4 餐caan1 廳teng1 酒zau2 樓lau4 咖gaa3 啡fe1 店dim3 書syu1 店dim3 藥joek6 房fong4 醫ji1 院jyun2 診can2 所so2 學hok6 校haau6 幼jau3 稚zi6 園jyun4 小siu2 學hok6 中zung1 學hok6 大daai6 學hok6 圖tou4 書syu1 館gun2 博bok3 物mat6 館gun2 戲hei3 院jyun2 音jam1 樂ngok6 廳teng1 體tai2 育juk6 館gun2 游jau4 泳wing6 池ci4 公gung1 園jyun4 遊jau4 樂lok6 場coeng4 動dung6 物mat6 園jyun4 植zik6 物mat6 園jyun4 海hoi2 洋joeng4 公gung1 園jyun4 沙saa1 灘taan1 碼maa5 頭tau4 機gei1 場coeng4 火fo2 車ce1 站zaam6 巴baa1 士si2 站zaam6 地dei6 鐵tit3 站zaam6',
'頭tau4 臉lim5 眼ngaan5 耳ji5 鼻bei6 口hau2 嘴zeoi2 牙ngaa4 舌sit6 頸geng2 肩gin1 手sau2 指zi2 腳goek3 腿teoi2 膝sat1 肚tou5 背bui3 胸hung1 肝gon1 肺fai3 腦nou5 血hyut3 骨gwat1 皮pei4 毛mou4 髮faat3 眉mei4 睫zit6 毛mou4 眼ngaan5 睛zing1 眼ngaan5 淚leoi6 汗hon6 鼻bei6 涕tai3 口hau2 水seoi2 喉hau4 嚨lung4 聲seng1 帶daai3 肺fai3 部bou6 心sam1 臟zong6 胃wai6 腸coeng4 腎san6 脾pei4 膽daam2 膀pong4 胱gwong1 子zi2 宮gung1 乳jyu5 房fong4 陰jam1 道dou6 陰jam1 莖ging1 睪gou1 丸jyun2 肛gong1 門mun4 屁pei3 股gu2 大daai6 腿teoi2 小siu2 腿teoi2 腳goek3 趾zi2 腳goek3 跟gan1 手sau2 掌zoeng2 手sau2 指zi2 甲gaap3 手sau2 肘zau2 手sau2 臂bei3',
'事si6 情cing4 題tai4 方fong1 法faat3 原jyun4 因jan1 結git3 果gwo2 目muk6 的dik1 義ji6 價gaa3 值zik6 夢mung6 希hei1 望mong6 未mei6 來lai4 過gwo3 去heoi3 現jin6 在zoi6 世sai3 界gaai3 社se5 文man4 化faa3 歷lik6 史si2 地dei6 理lei5 科fo1 數sou3 語jyu5 言jin4 英jing1 中zung1 廣gwong2 東dung1 普pou2 通tung1 樂ngok6 電din6 影jing2 視si6 頻pan4 片pin3 字zi6 幕mok6 聲seng1 圖tou4 書syu1 報bou3 紙zi2 筆bat1 腦nou5 手sau2 機gei1 網mong5 絡lok3 錢cin4 銀ngan4 行hong4 工gung1 職zik1 業jip6 公gung1 司si1 生saang1 意ji3 客haak3 戶wu6 服fuk6 務mou6 產caan2 品ban2 折zit3 扣kau3 免min5 費fai3 時si4 間gaan1 空hung1 間gaan1 環waan4 境ging2 自zi6 然jin4 天tin1 氣hei3 雨jyu5 雪syut3 風fung1 雲wan4 霧mou6 雷leoi4 電din6 陽joeng4 光gwong1 月jyut6 亮loeng6 星sing1 星sing1 地dei6 球kau4 太taai3 陽joeng4 系hai6 宇jyu5 宙zau6 生saang1 命ming6 死sei2 亡mong4 出ceot1 生saang1 成sing4 長zoeng2 老lou5 化faa3 疾zat6 病beng6 健gin6 康hong1 醫ji1 療liu4 藥joek6 物mat6 手sau2 術seot6 康hong1 復fuk6 心sam1 理lei5 情cing4 緒seoi5 思si1 想soeng2 觀gun1 念nim6 價gaa3 值zik6 觀gun1 信seon3 仰joeng5 宗zung1 教gaau3 佛fat6 教gaau3 道dou6 教gaau3 伊ji1 斯si1 蘭laan4 教gaau3 天tin1 主zyu2 教gaau3 基gei1 督duk1 教gaau3',
'同tung4 埋maai4 與jyu5 及kap6 或waak6 但daan6 因jan1 為wai6 所so2 以ji5 如jyu4 果gwo2 就zau6 都dou1 也jaa5 仲zung6 再zoi3 又jau6 先sin1 後hau6 然jin4 之zi1 前cin4 已ji5 經ging1 未mei6 曾cang4 剛gong1 馬maa5 上soeng5 立lap6 即zik1 慢maan6 仔zi2 細sai3 認jing6 真zan1 定ding6 必bit1 須seoi1 使sai2 用jung6 俾bei2 讓joeng6 被bei6 把baa2 將zoeng1 對deoi3 於jyu1 關gwaan1 依ji1 照ziu3 根gan1 據geoi3 通tung1 過gwo3 向hoeng3 從cung4 自zi6 達daat6 離lei4 距keoi5 雖seoi1 然jin4 只zi2 要jiu3 除ceoi4 非fei1 無mou4 論leon6 總zung2 跟gan1 住zyu6 首sau2 其kei4 次ci3 最zeoi3 終zung1 啱ngaam1 頭tau4 差caa1 完jyun4 全cyun4 部bou6 逐zuk6 句geoi3 段dyun6 每mui5 個go3 日jat6 年nin4 月jyut6 星sing1 期kei4',
'講gong2 道dou6 見gin3 證zing3 敬ging3 拜baai3 祈kei4 禱tou2 經ging1 文man4 金gam1 句geoi3 恩jan1 典din2 信seon3 心sam1 盼paan3 望mong6 喜hei2 樂lok6 平ping4 安on1 救gau3 恩jan1 十sap6 字zi6 架gaa3 復fuk6 活wut6 永wing5 生saang1 天tin1 國gwok3 靈ling4 修sau1 團tyun4 契kai3 小siu2 組zou2 崇sung4 拜baai3 主zyu2 日jat6 奉fung6 獻hin3 宣syun1 教gaau3 福fuk1 音jam1 洗sai2 禮lai5 聖sing3 餐caan1 罪zeoi6 悔fui3 改goi2 赦se3 免min5 饒jiu4 恕syu3 憐lin4 憫man5 慈ci4 愛oi3 良loeng4 善sin6 溫wan1 柔jau4 節zit3 制zai3 忍jan2 耐noi6 謙him1 卑bei1 順seon6 服fuk6 聽teng1 從cung4 依ji1 靠kaau3 交gaau1 託tok3 仰joeng5 望mong6 讚zaan3 美mei5 榮wing4 耀jiu6 尊zyun1 貴gwai3 權kyun4 能nang4 智zi3 慧wai6 知zi1 識sik1 真zan1 理lei5 道dou6 路lou6 生saang1 命ming6 光gwong1 明ming4 黑hak1 暗am3 創cong3 造zou6 起hei2 初co1 太taai3 初co1 天tin1 地dei6 萬maan6 物mat6 人jan4 類leoi6 亞aa3 當dong1 夏haa6 娃waa1 挪no4 亞aa3 摩mo1 西sai1 大daai6 衛wai6 所so2 羅lo4 門mun4 以ji5 色sik1 列lit6 猶jau4 太taai3 耶je4 路lou6 撒saat3 冷laang5 伯baak3 利lei6 恆hang4 加gaa1 利lei6 利lei6 約joek3 翰hon6 彼bei2 得dak1 保bou2 羅lo4 馬maa5 太taai3 馬maa5 可ho2 路lou6 加gaa1 使si2 徒tou4 先sin1 知zi1 祭zai3 司si1 法faat3 利lei6 賽coi3 文man4 士si6 詩si1 篇pin1 箴zam1 言jin4 傳cyun4 道dou6 書syu1 以ji5 賽coi3 亞aa3 耶je4 利lei6 米mai5 以ji5 西sai1 結git3 但daan6 以ji5 理lei5 何ho4 西sai1 阿aa3 約joek3 珥ji5 阿aa3 摩mo1 司si1 俄ngo4 巴baa1 底dai2 亞aa3 約joek3 拿naa4 彌mei4 迦gaa1 那naa5 鴻hung4 哈haa1 巴baa1 谷guk1 西sai1 番faan1 雅ngaa5 哈haa1 該goi1 撒saat3 迦gaa1 利lei6 亞aa3 瑪maa5 拉laai1 基gei1',
'香hoeng1 港gong2 九gau2 龍lung4 新san1 界gaai3 屯tyun4 門mun4 元jyun4 朗long5 荃cyun4 灣waan1 葵kwai4 青cing1 沙saa1 田tin4 大daai6 埔bou3 北bak1 區keoi1 西sai1 貢gung3 將zoeng1 軍gwan1 澳ou3 觀gun1 塘tong4 黃wong4 大daai6 仙sin1 九gau2 龍lung4 城sing4 油jau4 尖zim1 旺wong6 深sam1 水seoi2 埗bou2 中zung1 西sai1 灣waan1 仔zai2 東dung1 區keoi1 南naam4 區keoi1 離lei4 島dou2 長coeng4 洲zau1 大daai6 嶼jyu4 山saan1 南naam4 丫aa1 島dou2 坪ping4 洲zau1 梅mui4 窩wo1 東dung1 涌cung1 天tin1 水seoi2 圍wai4 洪hung4 水seoi2 橋kiu4 錦gam2 田tin4 上soeng6 水seoi2 粉fan2 嶺ling5 大daai6 埔bou3 墟heoi1 火fo2 炭taan3 馬maa5 鞍on1 山saan1 烏wu1 溪kai1 沙saa1 西sai1 貢gung3 坑haang1 口hau2 清cing1 水seoi2 灣waan1 調diu6 景ging2 嶺ling5 油jau4 塘tong4 藍laam4 田tin4 秀sau3 茂mau6 坪ping4 順seon6 利lei6 邨cyun1 牛ngau4 頭tau4 角gok3 九gau2 龍lung4 灣waan1 彩coi2 虹hung4 鑽zyun3 石sek6 山saan1 樂lok6 富fu3 黃wong4 大daai6 仙sin1 慈ci4 雲wan4 山saan1 牛ngau4 池ci4 灣waan1 鑽zyun3 石sek6 山saan1',
'謝ze6 該goi1 住zyu6 要jiu3 謂wai6 但daan6 便bin6 其kei4 實sat6 即zik1 刻haak1 家gaa1 且ce2 不bat1 過gwo3 謂wai6 是si6 但daan6 隨ceoi4 便bin6 求kau4 其kei4 差caa1 唔m4 多do1 一jat1 齊cai4 大daai6 家gaa1 今gam1 日jat6 聽ting1 日jat6 尋cam4 日jat6 琴kam4 日jat6 今gam1 晚maan5 朝ziu1 早zou2 下haa6 晝zau3 夜je6 晚maan5 星sing1 期kei4 禮lai5 拜baai3 生saang1 日jat6 聖sing3 誕daan3 新san1 年nin4 朋pang4 友jau5 老lou5 師si1 學hok6 生saang1 先sin1 生saang1 小siu2 姐ze2 太taai3 太taai2 牧muk6 師si1 傳cyun4 道dou6 弟dai6 兄hing1 姊zi2 妹mui6 會wui6 眾zung3 小siu2 朋pang4 友jau5 年nin4 青cing1 人jan4 年nin4 輕hing1 人jan4 長zoeng2 者ze2 老lou5 人jan4 家gaa1 屋uk1 企kei2 返faan1 工gung1 返faan1 學hok6 放fong3 工gung1 放fong3 假gaa3 食sik6 飯faan6 飲jam2 茶caa4 飲jam2 水seoi2 瞓fan3 覺gaau3 起hei2 身san1 沖cung1 涼loeng4 刷caat3 牙ngaa4 洗sai2 面min6 著zoek3 衫saam1 除ceoi4 鞋haai4 行haang4 街gaai1 買maai5 嘢je5 睇tai2 戲hei3 睇tai2 書syu1 聽teng1 歌go1 唱coeng3 歌go1 跳tiu3 舞mou5 運wan6 動dung6 跑paau2 步bou6 游jau4 水seoi2 打daa2 波bo1 踢tek3 波bo1 電din6 話waa2 電din6 腦nou5 手sau2 機gei1 電din6 視si6 電din6 影jing2 字zi6 幕mok6 聲seng1 音jam1 圖tou4 片pin2 影jing2 片pin2 短dyun2 片pin2 精zing1 華waa4 重zung6 點dim2'
];
const JYUT_DICT = {};
for (const line of JYUT_DICT_SRC) for (const tok of line.split(/\s+/)) {
  const m = /^([\u4e00-\u9fff])([a-z]+[1-6])$/.exec(tok); if (m && !JYUT_DICT[m[1]]) JYUT_DICT[m[1]] = m[2]; }
const JYUT_WORDS = { '銀行':'ngan4 hong4','行路':'haang4 lou6','音樂':'jam1 ngok6','快樂':'faai3 lok6',
 '重要':'zung6 jiu3','重複':'cung4 fuk6','長大':'zoeng2 daai6','長短':'coeng4 dyun2','覺得':'gok3 dak1',
 '睡覺':'seoi6 gaau3','瞓覺':'fan3 gaau3','教會':'gaau3 wui6','教育':'gaau3 juk6','方便':'fong1 bin6',
 '便宜':'pin4 ji4','參加':'caam1 gaa1','人參':'jan4 sam1','香港':'hoeng1 gong2','廣東話':'gwong2 dung1 waa2',
 '普通話':'pou2 tung1 waa2','唔該':'m4 goi1','多謝':'do1 ze6','對唔住':'deoi3 m4 zyu6','冇問題':'mou5 man6 tai4',
 '講道':'gong2 dou6','見證':'gin3 zing3','敬拜':'ging3 baai3','祈禱':'kei4 tou2','經文':'ging1 man4',
 '金句':'gam1 geoi3','弟兄姊妹':'dai6 hing1 zi2 mui6','耶穌基督':'je4 sou1 gei1 duk1','聖靈':'sing3 ling4',
 '天父':'tin1 fu6','上帝':'soeng6 dai3','信心':'seon3 sam1','盼望':'paan3 mong6','喜樂':'hei2 lok6',
 '平安':'ping4 on1','恩典':'jan1 din2','救恩':'gau3 jan1','十字架':'sap6 zi6 gaa3','復活':'fuk6 wut6',
 '永生':'wing5 saang1','天國':'tin1 gwok3','靈修':'ling4 sau1','團契':'tyun4 kai3','崇拜':'sung4 baai3',
 '主日學':'zyu2 jat6 hok6','奉獻':'fung6 hin3','宣教':'syun1 gaau3','福音':'fuk1 jam1','洗禮':'sai2 lai5',
 '聖餐':'sing3 caan1','悔改':'fui3 goi2','饒恕':'jiu4 syu3','讚美':'zaan3 mei5','榮耀':'wing4 jiu6',
 '智慧':'zi3 wai6','真理':'zan1 lei5','生命':'saang1 ming6','創造':'cong3 zou6','起初':'hei2 co1',
 '天地':'tin1 dei6','萬物':'maan6 mat6','以色列':'ji5 sik1 lit6','耶路撒冷':'je4 lou6 saat3 laang5',
 '約翰福音':'joek3 hon6 fuk1 jam1','點解':'dim2 gaai2','點樣':'dim2 joeng6','邊度':'bin1 dou6',
 '邊個':'bin1 go3','幾多':'gei2 do1','幾時':'gei2 si4','而家':'ji4 gaa1','頭先':'tau4 sin1',
 '啱啱':'ngaam1 ngaam1','跟住':'gan1 zyu6','然後':'jin4 hau6','因為':'jan1 wai6','所以':'so2 ji5',
 '如果':'jyu4 gwo2','雖然':'seoi1 jin4','但是':'daan6 si6','不過':'bat1 gwo3','其實':'kei4 sat6',
 '即係':'zik1 hai6','唔係':'m4 hai6','冇錯':'mou5 co3','唔好':'m4 hou2','唔使':'m4 sai2',
 '唔緊要':'m4 gan2 jiu3','冇所謂':'mou5 so2 wai6','是但':'si6 daan6','隨便':'ceoi4 bin6',
 '求其':'kau4 kei4','差唔多':'caa1 m4 do1','一齊':'jat1 cai4','逐個':'zuk6 go3','逐句':'zuk6 geoi3',
 '大家':'daai6 gaa1','今日':'gam1 jat6','聽日':'ting1 jat6','尋日':'cam4 jat6','琴日':'kam4 jat6',
 '今晚':'gam1 maan5','朝早':'ziu1 zou2','下晝':'haa6 zau3','夜晚':'je6 maan5','星期':'sing1 kei4',
 '禮拜':'lai5 baai3','生日':'saang1 jat6','聖誕':'sing3 daan3','新年':'san1 nin4','朋友':'pang4 jau5',
 '老師':'lou5 si1','學生':'hok6 saang1','先生':'sin1 saang1','小姐':'siu2 ze2','牧師':'muk6 si1',
 '傳道':'cyun4 dou6','弟兄':'dai6 hing1','姊妹':'zi2 mui6','會眾':'wui6 zung3','小朋友':'siu2 pang4 jau5',
 '年青人':'nin4 cing1 jan4','長者':'zoeng2 ze2','老人家':'lou5 jan4 gaa1','屋企':'uk1 kei2',
 '返屋企':'faan1 uk1 kei2','返工':'faan1 gung1','返學':'faan1 hok6','放工':'fong3 gung1','放假':'fong3 gaa3',
 '食飯':'sik6 faan6','飲茶':'jam2 caa4','飲水':'jam2 seoi2','起身':'hei2 san1','沖涼':'cung1 loeng4',
 '刷牙':'caat3 ngaa4','洗面':'sai2 min6','著衫':'zoek3 saam1','除鞋':'ceoi4 haai4','行街':'haang4 gaai1',
 '買嘢':'maai5 je5','睇戲':'tai2 hei3','睇書':'tai2 syu1','聽歌':'teng1 go1','唱歌':'coeng3 go1',
 '跳舞':'tiu3 mou5','做運動':'zou6 wan6 dung6','運動':'wan6 dung6','跑步':'paau2 bou6','游水':'jau4 seoi2',
 '打波':'daa2 bo1','踢波':'tek3 bo1','電話':'din6 waa2','電腦':'din6 nou5','手機':'sau2 gei1',
 '電視':'din6 si6','電影':'din6 jing2','字幕':'zi6 mok6','聲音':'seng1 jam1','圖片':'tou4 pin2',
 '影片':'jing2 pin2','短片':'dyun2 pin2','精華':'zing1 waa4','重點':'zung6 dim2','冇問題':'mou5 man6 tai4' };
const JYUT_WORD_KEYS = Object.keys(JYUT_WORDS).sort((a, b) => b.length - a.length);
function jyutpingDictSize() { return Object.keys(JYUT_DICT).length; }
function jyutpingOf(text, opts) {
  opts = opts || {}; const unknownMode = opts.unknown || 'mark'; // 'mark' -> 字? ; 'keep' -> 字
  const s = String(text || ''); const tokens = []; let cjk = 0, known = 0; const unknownChars = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const word = JYUT_WORD_KEYS.find(w => rest.startsWith(w));
    if (word) { const syl = JYUT_WORDS[word].split(' ');
      [...word].forEach((ch, k) => { tokens.push({ char: ch, jyutping: syl[k] || '?', confidence: 0.95, known: true }); cjk++; known++; });
      i += word.length; continue; }
    const ch = s[i];
    if (/[\u4e00-\u9fff]/.test(ch)) { cjk++;
      if (JYUT_DICT[ch]) { tokens.push({ char: ch, jyutping: JYUT_DICT[ch], confidence: 0.85, known: true }); known++; }
      else { tokens.push({ char: ch, jyutping: unknownMode === 'keep' ? ch : ch + '?', confidence: 0, known: false });
        if (!unknownChars.includes(ch)) unknownChars.push(ch); }
    } else if (/\s/.test(ch)) tokens.push({ char: ch, jyutping: ' ', confidence: 1, known: true, space: true });
    else tokens.push({ char: ch, jyutping: ch, confidence: 1, known: true, punct: true });
    i++;
  }
  const out = tokens.map(t => t.jyutping).join(' ').replace(/\s+([，。！？、；：,.!?;:])/g, '$1')
    .replace(/\s{2,}/g, ' ').trim();
  return { text: out, tokens, coverage: cjk ? +(known / cjk).toFixed(3) : 1,
    unknownChars, note: unknownChars.length ? 'unknown-marked-not-guessed' : 'all-known-common-reading' };
}
function jyutpingTrack(track, opts) {
  opts = opts || {}; const cues = (track && track.cues) || [];
  let covSum = 0; const unknown = new Set();
  const newCues = cues.map(c => { const r = jyutpingOf(c.text, opts); covSum += r.coverage;
    r.unknownChars.forEach(x => unknown.add(x));
    return { id: uid('cue'), start: c.start, end: c.end,
      text: opts.bilingual === false ? r.text : (c.text + '\n' + r.text),
      jyutping: r.text, coverage: r.coverage, source: 'jyutping-local-dict' }; });
  return { id: uid('track'), lang: 'yue-jyutping', label: '粵語拼音 Jyutping（學習）',
    visible: true, karaoke: false, learning: true,
    style: Object.assign({}, (track && track.style) || {}, { size: Math.max(24, (((track || {}).style || {}).size || 42) - 8) }),
    cues: newCues, coverage: cues.length ? +(covSum / cues.length).toFixed(3) : 1,
    unknownChars: [...unknown], dictSize: jyutpingDictSize(),
    note: 'local-dictionary-common-reading-unknown-marked-check-before-teaching' };
}
function jyutpingLearningRows(cues) {
  return (cues || []).map(c => { const r = jyutpingOf(c.text);
    return { start: c.start, end: c.end, original: c.text, jyutping: r.text,
      tokens: r.tokens.filter(t => !t.space && !t.punct), coverage: r.coverage }; });
}

/* Schedule calendar (draft only: never auto-publishes; each post needs approval) */
function publishPackChecklist(ep) {
  ep = ep || {};
  return ['影片檔（格式/解像度核對）', '封面圖', '標題', '說明', 'Hashtag', '字幕檔（SRT/VTT）',
    '逐次批准先公開上載（唔自動發布）'].map((item, i) => ({ item, done: false, order: i + 1, ep: ep.ep || null }));
}
function schedulePlan(episodes, opts) {
  opts = opts || {}; const start = opts.startDate || '2026-12-21';
  const time = /^\d{2}:\d{2}$/.test(opts.time || '') ? opts.time : '19:00';
  const interval = clamp(opts.intervalDays || 1, 1, 30);
  const base = new Date(start + 'T00:00:00Z');
  if (isNaN(base)) return { ok: false, note: 'bad-start-date', items: [] };
  const items = (episodes || []).map((e, i) => {
    const d = new Date(base.getTime() + i * interval * 86400000);
    const dateISO = d.toISOString().slice(0, 10);
    return { ep: e.ep || i + 1, title: e.title || e.name || ('第 ' + (i + 1) + ' 集'),
      dateISO, time, datetime: dateISO + 'T' + time + ':00', approved: false,
      pack: publishPackChecklist({ ep: e.ep || i + 1 }) }; });
  return { ok: true, items, note: 'draft-calendar-never-auto-publish-each-post-needs-approval' };
}
function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function scheduleICS(plan, opts) {
  opts = opts || {}; const items = (plan && plan.items) || plan || [];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CantonReel Studio//Schedule Draft//ZH'];
  items.forEach((it, i) => { const dt = String(it.datetime || '').replace(/[-:]/g, '').replace('T', 'T').slice(0, 15);
    lines.push('BEGIN:VEVENT', 'UID:essencecut-ep' + it.ep + '-' + dt + '@local',
      'DTSTART:' + dt, 'SUMMARY:' + icsEscape('發布草稿 第' + it.ep + '集 ' + it.title),
      'DESCRIPTION:' + icsEscape('發布包清單：' + (it.pack || []).map(p => p.item).join('；') +
        '。唔自動公開上載，逐次批准先發布。'), 'END:VEVENT'); });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/* Local performance analysis (manual/CSV only, nothing uploaded) */
function parsePerfCSV(text) {
  const rows = String(text || '').replace(/\r/g, '').split('\n').filter(x => x.trim());
  if (rows.length < 2) return { ok: false, note: 'need-header-plus-rows', records: [] };
  const split = (line) => { const out = []; let cur = '', q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out.map(x => x.trim()); };
  const head = split(rows[0]).map(h => h.toLowerCase());
  const col = (names) => head.findIndex(h => names.some(n => h.includes(n)));
  const idx = { ep: col(['集', 'episode', 'ep']), title: col(['標題', '标题', 'title']),
    views: col(['觀看', '观看', 'views']), likes: col(['讚', '赞', 'likes']),
    comments: col(['留言', 'comments']), hook: col(['開頭', '开头', 'hook']),
    length: col(['長度', '长度', 'length', 'duration', '秒']) };
  const records = rows.slice(1).map((line, i) => { const c = split(line);
    const num = (k) => idx[k] >= 0 ? (parseFloat(String(c[idx[k]]).replace(/[^0-9.]/g, '')) || 0) : 0;
    return { ep: idx.ep >= 0 ? c[idx.ep] : String(i + 1), title: idx.title >= 0 ? c[idx.title] : '',
      views: num('views'), likes: num('likes'), comments: num('comments'),
      hook: idx.hook >= 0 && c[idx.hook] ? c[idx.hook] : '未標', lengthSec: num('length') }; });
  return { ok: true, records, note: 'parsed-locally-not-uploaded' };
}
function lengthBucket(sec) { sec = +sec || 0; return sec <= 30 ? '≤30s' : sec <= 60 ? '31–60s' : sec <= 90 ? '61–90s' : '90s+'; }
function perfAnalysis(records) {
  const recs = (records || []).filter(r => (+r.views || 0) > 0);
  if (recs.length < 2) return { ok: false, note: 'need-at-least-2-records-with-views-local-only', advice: [] };
  const group = (keyFn) => { const m = {};
    for (const r of recs) { const k = keyFn(r); (m[k] = m[k] || []).push(r); }
    return Object.entries(m).map(([k, rs]) => ({ k, n: rs.length,
      avgViews: Math.round(rs.reduce((a, r) => a + (+r.views || 0), 0) / rs.length),
      avgEngagement: +(rs.reduce((a, r) => a + ((+r.likes || 0) + (+r.comments || 0)) / Math.max(1, +r.views || 1), 0) / rs.length * 100).toFixed(2) }))
      .sort((a, b) => b.avgViews - a.avgViews || b.avgEngagement - a.avgEngagement); };
  const hooks = group(r => r.hook || '未標');
  const lengths = group(r => lengthBucket(r.lengthSec));
  const advice = [];
  if (hooks.length) advice.push('開頭「' + hooks[0].k + '」平均觀看最高（' + hooks[0].avgViews + '，' + hooks[0].n + ' 條），下次優先試呢種開頭');
  if (lengths.length) advice.push('長度「' + lengths[0].k + '」表現最好（平均觀看 ' + lengths[0].avgViews + '）');
  const best = [...recs].sort((a, b) => (+b.views || 0) - (+a.views || 0))[0];
  return { ok: true, hooks, lengths, best, advice,
    recipeSuggestion: { hook: hooks[0] && hooks[0].k, lengthBucket: lengths[0] && lengths[0].k,
      note: 'small-sample-local-records-not-a-guarantee' },
    note: 'local-records-only-not-uploaded' };
}

/* One video -> image-text pack */
const QUOTE_SIZES = [{ ratio: '1:1', w: 1080, h: 1080 }, { ratio: '9:16', w: 1080, h: 1920 }, { ratio: '16:9', w: 1920, h: 1080 }];
function wrapQuote(text, perLine) { const s = String(text || ''); const lines = [];
  for (let i = 0; i < s.length; i += perLine) lines.push(s.slice(i, i + perLine));
  return lines.length ? lines : ['']; }
function quoteCardsPlan(quotes, opts) {
  opts = opts || {}; const sizes = opts.sizes || QUOTE_SIZES;
  const cards = [];
  (quotes || []).filter(Boolean).forEach((q, qi) => sizes.forEach(sz => {
    const perLine = sz.ratio === '16:9' ? 18 : sz.ratio === '9:16' ? 10 : 12;
    cards.push({ quote: q, ratio: sz.ratio, w: sz.w, h: sz.h, lines: wrapQuote(q, perLine),
      fontSize: Math.round(sz.w / (perLine + 2)), filename: 'quote-' + (qi + 1) + '-' + sz.ratio.replace(':', 'x') + '.png' }); }));
  return { cards, note: 'canvas-png-download-local' };
}
const T2S = { '這':'这','個':'个','們':'们','為':'为','與':'与','點':'点','樣':'样','邊':'边','時':'时','間':'间','開':'开','關':'关','聽':'听','講':'讲','話':'话','語':'语','廣':'广','東':'东','樂':'乐','愛':'爱','歡':'欢','謝':'谢','請':'请','讓':'让','還':'还','進':'进','遠':'远','運':'运','動':'动','學':'学','習':'习','書':'书','讀':'读','寫':'写','見':'见','證':'证','禱':'祷','經':'经','靈':'灵','聖':'圣','禱':'祷','讚':'赞','榮':'荣','耀':'耀','實':'实','現':'现','來':'来','過':'过','後':'后','裡':'里','麼':'么','麼':'么','長':'长','門':'门','問':'问','題':'题','頭':'头','臉':'脸','髮':'发','風':'风','雲':'云','電':'电','話':'话','視':'视','頻':'频','圖':'图','片':'片','精':'精','華':'华','重':'重','點':'点','金':'金','句':'句','分':'分','享':'享','給':'给','朋':'朋','友':'友','家':'家','人':'人' };
function toSimplified(s) { return [...String(s || '')].map(ch => T2S[ch] || ch).join(''); }
function postCopy(project, quotes) {
  project = project || {}; const title = project.title || '精華短片';
  const q = (quotes || []).filter(Boolean);
  const tags = '#精華 #短片 #廣東話' + (project.church ? ' #教會 #講道精華' : '');
  const zhHant = title + '\n' + q.map(x => '「' + x + '」').join('\n') + '\n完整版喺影片入面，歡迎分享畀朋友。\n' + tags;
  const zhHans = toSimplified(title) + '\n' + q.map(x => '「' + toSimplified(x) + '」').join('\n') +
    '\n完整版在影片里面，欢迎分享给朋友。\n' + toSimplified(tags);
  const en = title + '\n' + q.map(x => '"' + x + '"').join('\n') +
    '\nWatch the full highlight in the video and share it with a friend.\n#highlights #shorts #cantonese';
  return { zhHant, zhHans, en, note: 'template-copy-edit-before-posting-simplified-is-basic-conversion-check-wording' };
}
function imageTextPack(project, quotes) {
  const plan = quoteCardsPlan(quotes); const copy = postCopy(project, quotes);
  return { cards: plan.cards, copy,
    checklist: ['金句圖卡 PNG（1:1 / 9:16 / 16:9）', '帖文文案（繁/簡/英，發布前自己校對）',
      'Hashtag', '逐次批准先公開發布（唔自動上載）'].map((item, i) => ({ item, done: false, order: i + 1 })),
    files: plan.cards.map(c => c.filename).concat(['post-copy.txt']),
    note: 'local-pack-never-auto-post' };
}

/* Genre presets (8) */
const GENRE_PRESETS = [
 { id:'sermon', label:{'zh-Hant':'講道','zh-Hans':'讲道','en':'Sermon'}, targetSec:60, segments:5, format:'9:16', styleId:'church', church:true, hook:'金句先行', structure:['金句開頭','經文背景','重點','生活應用','禱告結尾'], keep:['金句','經文'], avoid:['寒暄','報告事項'], subSize:46, emoji:false },
 { id:'teach', label:{'zh-Hant':'教學','zh-Hans':'教学','en':'Teaching'}, targetSec:90, segments:6, format:'16:9', styleId:'fresh-teach', hook:'問題先行', structure:['問題','概念','例子','練習','總結'], keep:['重點','例子'], avoid:['離題'], subSize:44, emoji:true },
 { id:'interview', label:{'zh-Hant':'訪問','zh-Hans':'访问','en':'Interview'}, targetSec:60, segments:4, format:'9:16', styleId:'news', hook:'最勁一句先行', structure:['金句','背景','問答精華','結語'], keep:['金句'], avoid:['寒暄','重複'], subSize:42, emoji:false },
 { id:'product', label:{'zh-Hant':'產品','zh-Hans':'产品','en':'Product'}, targetSec:45, segments:4, format:'9:16', styleId:'promo', hook:'痛點先行', structure:['痛點','示範','證明','行動呼籲'], keep:['價錢','規格'], avoid:['冗長介紹'], subSize:48, emoji:true },
 { id:'family', label:{'zh-Hant':'家庭','zh-Hans':'家庭','en':'Family'}, targetSec:60, segments:5, format:'16:9', styleId:'vlog', hook:'溫馨畫面先行', structure:['溫馨開頭','故事','笑位/感動位','祝福結尾'], keep:[], avoid:['爭拗'], subSize:46, emoji:true },
 { id:'meeting', label:{'zh-Hant':'會議','zh-Hans':'会议','en':'Meeting'}, targetSec:120, segments:6, format:'16:9', styleId:'news', hook:'結論先行', structure:['結論','背景','討論重點','決定','下一步'], keep:['決定','下一步'], avoid:['閒聊'], subSize:40, emoji:false },
 { id:'game', label:{'zh-Hant':'遊戲','zh-Hans':'游戏','en':'Gaming'}, targetSec:45, segments:6, format:'9:16', styleId:'anime', hook:'高潮先行', structure:['高潮','背景','過程精華','結果'], keep:['勝負','笑位'], avoid:['等待','讀取畫面'], subSize:48, emoji:true },
 { id:'live', label:{'zh-Hant':'直播精華','zh-Hans':'直播精华','en':'Livestream highlights'}, targetSec:60, segments:6, format:'9:16', styleId:'vlog', hook:'熱點先行', structure:['熱點','互動精華','金句','下次預告'], keep:['金句','互動'], avoid:['冷場','技術問題'], subSize:46, emoji:true } ];
function genrePreset(id) { return GENRE_PRESETS.find(g => g.id === id) || null; }
function applyGenrePreset(project, id) {
  const g = genrePreset(id); if (!g) return { ok: false, note: 'unknown-genre' };
  const p = Object.assign({}, project || {}, { targetSec: g.targetSec, segCount: g.segments,
    format: g.format, styleId: g.styleId, genre: g.id, hook: g.hook, structure: g.structure,
    keep: g.keep.join(','), avoid: g.avoid.join(','), emojiCaptions: g.emoji });
  if (g.church) p.church = true;
  return { ok: true, project: p, preset: g, note: 'one-tap-preset-editable-after' };
}

/* Link import guide (honest: no direct fetching, no bypassing) */
function linkImportGuide(url) {
  const s = String(url || '').trim(); let host = '';
  try { host = new URL(s).hostname.replace(/^www\./, ''); } catch (e) { /* not a URL */ }
  const map = [['youtube.com','YouTube'],['youtu.be','YouTube'],['vimeo.com','Vimeo'],
    ['facebook.com','Facebook'],['instagram.com','Instagram'],['tiktok.com','TikTok'],
    ['bilibili.com','Bilibili'],['drive.google.com','Google Drive'],['dropbox.com','Dropbox'],
    ['onedrive.live.com','OneDrive']];
  const hit = map.find(([h]) => host === h || host.endsWith('.' + h));
  const platform = hit ? hit[1] : (host ? '其他網站（' + host + '）' : '未辨識（唔係有效連結）');
  return { url: s, host, platform, canDirectFetch: false, ownContentOnly: true,
    warnings: ['只下載/剪輯你自己有權使用嘅內容（自己拍、已獲授權、或平台容許下載嘅）',
      '唔繞過登入、付費牆、DRM 或地區限制；本工具唔會假裝可以直接抓片',
      '轉載他人內容要先取得授權，發布時標明來源'],
    steps: ['1. 喺原平台用官方功能下載你自己嘅影片（如 YouTube Studio 下載自己影片）',
      '2. 或用平台容許嘅匯出/分享方式取得檔案',
      '3. 返嚟呢度匯入檔案剪精華（檔案只喺裝置處理）',
      '4. 記錄授權來源（授權記錄庫），發布前逐次批准'],
    note: 'guide-only-no-fetching-no-bypass' };
}

/* Dubbing / translation guide (free + local first, honest capability) */
const DUB_PROVIDERS = [
 { id:'browser-tts', tier:'local', label:'瀏覽器內置朗讀（Web Speech）', capability:'即時朗讀預覽；聲線/語言視裝置，唔保證廣東話，唔係克隆聲', cost:'免費' },
 { id:'local-tts', tier:'local', label:'本地 TTS（Piper / Coqui 等，自行安裝）', capability:'完全本機唔上傳；要自己裝模型，廣東話聲線有限，質素自己驗', cost:'免費（硬件自付）' },
 { id:'ollama-translate', tier:'local', label:'本地 LLM 翻譯（Ollama / LM Studio）', capability:'只做文字翻譯，唔出聲音；配本地 TTS 先成配音流程', cost:'免費（硬件自付）' },
 { id:'cloud-free', tier:'free', label:'雲端免費額度 TTS/翻譯（自帶 Key）', capability:'額度/語言以供應商為準，唔綁卡優先；文字會上傳供應商', cost:'免費額度，超出自付' },
 { id:'cloud-paid', tier:'paid', label:'付費配音/克隆服務（可選，明示收費）', capability:'聲線較自然；克隆真人聲必須有本人書面同意', cost:'付費，費用自付' } ];
function voiceDubGuide(opts) {
  opts = opts || {};
  return { providers: DUB_PROVIDERS,
    consentWarnings: ['克隆或模仿真人聲音必須先取得本人明確同意，唔可用嚟冒充他人',
      '教會/機構同工聲音要先講明用途同發布範圍', '配音內容要自己校對，唔好將 AI 講錯嘅嘢當真'],
    workflow: ['1. 先有準確字幕軌（粵語原文校對）', '2. 翻譯成普通話/英文稿（本地優先，逐句校對）',
      '3. 揀配音方式（本地 TTS → 免費額度 → 付費可選）', '4. 逐句生成對齊時間碼，唔啱就重錄/改稿',
      '5. 三版（粵/普/英）分別匯出，發布前逐次批准'],
    targets: ['yue', 'zh-Hans', 'en'],
    note: 'guide-and-mock-only-no-fake-voice-clone' };
}
function dubMockPlan(cues, targetLang) {
  return { ok: true, mock: true, targetLang: targetLang || 'en',
    lines: (cues || []).map(c => ({ start: c.start, end: c.end, original: c.text,
      translated: '[mock 待真配音] ' + c.text })),
    note: 'mock-test-only-not-a-real-dub' };
}

/* Long-video segmented analysis + resumable state */
function longVideoPlan(totalSec, opts) {
  opts = opts || {}; const total = Math.max(0, +totalSec || 0);
  const chunkSec = clamp(opts.chunkSec || 600, 60, 3600);
  const chunks = []; for (let t = 0, i = 0; t < total; t += chunkSec, i++)
    chunks.push({ index: i, start: t, end: Math.min(total, t + chunkSec), status: 'pending' });
  const hours = total / 3600;
  const memoryHint = hours >= 2 ? '長片（2 小時+）：建議桌面版或分段分析，關閉其他分頁，預留裝置空間'
    : hours >= 0.5 ? '中長片：分段分析會穩陣啲' : '短片：可直接分析';
  return { totalSec: total, chunkSec, chunks, chunkCount: chunks.length, memoryHint,
    resumeKey: 'ec-longvideo-state', note: 'segmented-plan-pause-resume-state-saved-locally' };
}
function analysisStateOps(state, action, payload) {
  payload = payload || {};
  let s = state && state.totalChunks != null ? JSON.parse(JSON.stringify(state))
    : { totalChunks: payload.totalChunks || 0, done: [], status: 'idle' };
  if (action === 'start') { s.totalChunks = payload.totalChunks || s.totalChunks; s.status = 'running'; }
  else if (action === 'pause') s.status = 'paused';
  else if (action === 'resume') s.status = 'running';
  else if (action === 'completeChunk') { if (!s.done.includes(payload.index)) s.done.push(payload.index);
    s.done.sort((a, b) => a - b);
    if (s.totalChunks && s.done.length >= s.totalChunks) s.status = 'done'; }
  else if (action === 'reset') s = { totalChunks: payload.totalChunks || 0, done: [], status: 'idle' };
  s.progress = s.totalChunks ? +(s.done.length / s.totalChunks).toFixed(3) : 0;
  s.remaining = Math.max(0, s.totalChunks - s.done.length);
  if (payload.now) s.updatedAt = payload.now;
  return s;
}

/* Emoji keyword captions (off by default for SEN / church) */
const EMOJI_KEYWORDS = [['愛','❤️'],['感恩','🙏'],['祈禱','🙏'],['喜樂','😊'],['笑','😂'],['驚喜','😲'],
  ['重要','⭐'],['金句','✨'],['音樂','🎵'],['歌','🎵'],['食物','🍽️'],['食','🍽️'],['運動','🏃'],
  ['學習','📚'],['家庭','🏠'],['屋企','🏠'],['錢','💰'],['時間','⏰'],['心','💛'],['光','💡'],['火','🔥']];
function emojiCaptionPlan(opts) {
  opts = opts || {};
  const defaultOff = !!(opts.sen || opts.church || opts.persona === 'sen' || opts.persona === 'child');
  const enabled = opts.enabled != null ? !!opts.enabled : !defaultOff;
  return { enabled, defaultOff, note: defaultOff ? 'default-off-sen-church-child' : 'optional-toggle' };
}
function applyEmojiCaptions(cues, plan) {
  if (!plan || !plan.enabled) return (cues || []).map(c => Object.assign({}, c));
  return (cues || []).map(c => { const hit = EMOJI_KEYWORDS.find(([k]) => String(c.text).includes(k));
    return hit ? Object.assign({}, c, { text: c.text + ' ' + hit[1] }) : Object.assign({}, c); });
}

/* Team handover pack (project + recipes + glossary; keys/PIN stripped + verified) */
function verifyNoSecrets(obj) {
  let clean = true; const hits = [];
  const walk = (v, path) => { if (Array.isArray(v)) return v.forEach((x, i) => walk(x, path + '[' + i + ']'));
    if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => {
      if (SECRET_RE.test(k) || /(^|[^a-z])pin([^a-z]|$)/i.test(k)) { clean = false; hits.push(path + '.' + k); }
      walk(x, path + '.' + k); });
    if (typeof v === 'string' && /^(sk-|sk-ant-|AIza|gsk_|xai-)/.test(v)) { clean = false; hits.push(path); } };
  walk(obj, '$'); return { clean, hits };
}
function handoverPack(project, recipes, glossary, opts) {
  opts = opts || {};
  const pack = { magic: 'ESSENCECUT-HANDOVER-1', version: VERSION,
    exportedAt: opts.now || null,
    project: sanitizeProject(project || {}),
    recipes: sanitizeProject(recipes || []),
    glossary: sanitizeProject(glossary || []) };
  const check = verifyNoSecrets(pack);
  pack.verifiedClean = check.clean; pack.hits = check.hits;
  return pack;
}
function importHandoverPack(pack) {
  if (!pack || pack.magic !== 'ESSENCECUT-HANDOVER-1') return { ok: false, note: 'not-a-handover-pack' };
  const before = verifyNoSecrets(pack);
  const clean = { project: sanitizeProject(pack.project || {}),
    recipes: sanitizeProject(pack.recipes || []), glossary: sanitizeProject(pack.glossary || []) };
  return { ok: true, project: clean.project, recipes: clean.recipes, glossary: clean.glossary,
    strippedSecrets: !before.clean, note: 'keys-and-pin-never-imported' };
}

/* ---------- v1.4: topic-to-video (MoneyPrinterTurbo-inspired pattern, original code) ---------- */
const VOICE_OPTIONS = [
  { id: 'zh-HK-HiuMaanNeural', lang: 'yue', label: '廣東話女聲 HiuMaan', provider: 'edge-tts', free: true },
  { id: 'zh-HK-HiuGaaiNeural', lang: 'yue', label: '廣東話女聲 HiuGaai', provider: 'edge-tts', free: true },
  { id: 'zh-HK-WanLungNeural', lang: 'yue', label: '廣東話男聲 WanLung', provider: 'edge-tts', free: true },
  { id: 'zh-CN-XiaoxiaoNeural', lang: 'zh', label: '普通話女聲 Xiaoxiao', provider: 'edge-tts', free: true },
  { id: 'zh-TW-HsiaoChenNeural', lang: 'zh-tw', label: '台灣國語女聲 HsiaoChen', provider: 'edge-tts', free: true },
  { id: 'en-US-AriaNeural', lang: 'en', label: 'English Aria', provider: 'edge-tts', free: true },
  { id: 'local-system', lang: 'any', label: '本機系統語音（瀏覽器/桌面 TTS）', provider: 'local', free: true }];
function voicePlan(opts) {
  opts = opts || {};
  const lang = opts.lang || 'yue';
  const voice = VOICE_OPTIONS.find(v => v.id === opts.voiceId) ||
    VOICE_OPTIONS.find(v => v.lang === lang) || VOICE_OPTIONS[0];
  const rate = clamp(opts.rate == null ? 1 : +opts.rate, 0.5, 2);
  const ratePct = Math.round((rate - 1) * 100);
  return { voiceId: voice.id, label: voice.label, lang: voice.lang, provider: voice.provider,
    free: true, rate, ratePct, edgeRate: (ratePct >= 0 ? '+' : '') + ratePct + '%',
    charsPerSec: +(4.2 * rate).toFixed(2),
    note: 'edge-tts-free-no-key-desktop-or-byok; cantonese-voices-listed-first; ' +
      'webapp-preview-uses-browser-speech-if-available; verify-voice-language-by-listening-not-by-name' };
}
const TOPIC_HOOKS = [
  t => '你有冇諗過，' + t + '其實可以好簡單？',
  t => '三分鐘，同你講清' + t + '。',
  t => '好多人對' + t + '都有個誤會，今日一次講明。',
  t => '由今日開始，' + t + '唔使再估估下。'];
const TOPIC_BEATS = ['背景', '重點一', '重點二', '例子', '方法', '提醒', '總結', '行動'];
function topicScriptPlan(topic, opts) {
  opts = opts || {};
  topic = String(topic || '').trim();
  if (!topic) return { ok: false, note: 'topic-required' };
  const keywords = String(opts.keywords || '').split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean);
  const targetSec = clamp(opts.targetSec || 60, 10, 600);
  const voice = voicePlan(opts);
  const segCount = clamp(opts.segments || Math.max(3, Math.round(targetSec / 12)), 2, 30);
  const perSec = targetSec / segCount;
  const audience = opts.audience || 'adult';
  const hooks = TOPIC_HOOKS.map(f => f(topic));
  const hook = hooks[clamp(opts.hookIndex || 0, 0, hooks.length - 1)];
  const lines = [];
  for (let i = 0; i < segCount; i++) {
    const beat = i === 0 ? '開頭' : i === segCount - 1 ? '結尾' : TOPIC_BEATS[Math.min(i, TOPIC_BEATS.length - 2)];
    let text;
    if (i === 0) text = hook;
    else if (i === segCount - 1) text = '記住：' + topic + '，最緊要係開始行第一步。留言話我知你嘅想法。';
    else if (beat === '例子') text = '舉個例，日常生活中' + topic + '最常見嘅情況，係我哋成日忽略細節。';
    else if (beat === '方法') text = '方法好簡單：先定目標，再拆細步，每日做少少，' + topic + '就會見到進展。';
    else if (beat === '提醒') text = '提提你，' + topic + '唔好急，穩陣行先至行得遠。';
    else text = '講到' + topic + '，第' + i + '個重點係：先理解，再行動，最後檢討。';
    const kw = keywords.length ? keywords[i % keywords.length] : topic;
    const estSec = Math.max(2, Math.round(text.length / voice.charsPerSec));
    lines.push({ index: i, beat, text, keyword: kw, stockKeyword: kw,
      targetSec: +perSec.toFixed(1), estVoiceSec: estSec,
      fit: opts.fit || 'cover', speed: 1, transition: i === 0 ? 'none' : (opts.transition || 'fade') });
  }
  let acc = 0;
  const cues = lines.map(l => { const c = { id: uid('cue'), start: +acc.toFixed(2),
    end: +(acc + Math.max(l.estVoiceSec, l.targetSec)).toFixed(2), text: l.text };
    acc = c.end; return c; });
  return { ok: true, topic, keywords, audience, targetSec, segments: segCount, hook, hooks,
    lines, cues, totalEstSec: +acc.toFixed(1), voice,
    format: opts.format || '9:16', styleId: opts.styleId || 'fresh-teach',
    music: { volume: opts.musicVolume == null ? 0.25 : clamp(opts.musicVolume, 0, 1), ducking: true },
    note: 'local-template-draft-edit-before-use; byok-ai-can-rewrite; stock-and-voice-are-guided-not-bundled' };
}
function stockSearchGuide(keyword, opts) {
  opts = opts || {};
  const q = encodeURIComponent(String(keyword || '').trim());
  return { keyword: String(keyword || ''),
    providers: [
      { id: 'pexels', name: 'Pexels', url: 'https://www.pexels.com/search/videos/' + q + '/',
        license: 'Pexels License：一般可免費使用，仍要睇每條素材頁面條款，唔好暗示代言。',
        keyNote: '用家自己申請免費 API Key（唔綁卡）或手動下載；本程式唔內置共享 Key。' },
      { id: 'pixabay', name: 'Pixabay', url: 'https://pixabay.com/videos/search/' + q + '/',
        license: 'Pixabay Content License：一般可免費使用，仍要睇每條素材頁面條款。',
        keyNote: '用家自己申請免費 API Key 或手動下載；本程式唔內置共享 Key。' },
      { id: 'openverse', name: 'Openverse', url: 'https://openverse.org/search/image?q=' + q,
        license: '逐項 CC 授權唔同，必須逐條核對標示要求。',
        keyNote: '免 Key 搜尋；下載前核對授權。' }],
    note: 'no-shared-api-key; download-then-import; keep-license-record-per-asset' };
}
function seededRand(seed) { let s = (seed || 42) % 2147483647; if (s <= 0) s += 2147483646;
  return () => (s = s * 16807 % 2147483647) / 2147483647; }
function matchStockSegments(lines, assets, opts) {
  opts = opts || {};
  const pool = (assets || []).slice();
  const mode = opts.mode === 'random' ? 'random' : 'sequential';
  const rnd = seededRand(opts.seed || 42);
  const order = pool.map((a, i) => i);
  if (mode === 'random') for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return (lines || []).map((l, i) => {
    const asset = pool.length ? pool[order[i % order.length]] : null;
    return { index: i, keyword: l.keyword || l.stockKeyword || '', beat: l.beat || '',
      assetId: asset ? (asset.id || asset.name || String(order[i % order.length])) : null,
      assetName: asset ? (asset.name || '') : '',
      missing: !asset, fit: l.fit || opts.fit || 'cover',
      speed: clamp(l.speed || opts.speed || 1, 0.25, 4),
      transition: l.transition || opts.transition || 'fade',
      targetSec: l.targetSec || opts.perSec || 5,
      note: asset ? 'matched-imported-asset' : 'download-stock-or-use-generated-card' };
  });
}
const JOB_STAGES = ['script', 'voice', 'stock', 'captions', 'render'];
function variantBatchPlan(base, axes, opts) {
  base = base || {}; axes = axes || {}; opts = opts || {};
  const hooks = axes.hooks && axes.hooks.length ? axes.hooks : [0];
  const durations = axes.durations && axes.durations.length ? axes.durations : [base.targetSec || 60];
  const formats = axes.formats && axes.formats.length ? axes.formats : [base.format || '9:16'];
  const voices = axes.voices && axes.voices.length ? axes.voices : [base.voiceId || 'zh-HK-HiuMaanNeural'];
  const cap = clamp(opts.cap || 24, 1, 100);
  const jobs = [];
  for (const h of hooks) for (const d of durations) for (const f of formats) for (const v of voices) {
    if (jobs.length >= cap) break;
    jobs.push({ id: uid('job'), topic: base.topic || '', hookIndex: h, targetSec: d, format: f,
      voiceId: v, status: 'queued', stage: null, stageIndex: -1, progress: 0, error: null,
      stages: JOB_STAGES.map(s => ({ id: s, status: 'pending' })) });
  }
  const totalCombos = hooks.length * durations.length * formats.length * voices.length;
  return { jobs, totalCombos, capped: totalCombos > jobs.length,
    note: 'queue-plan; render-uses-existing-export; failures-marked-per-job-retryable' };
}
function jobQueueOps(jobs, action, payload) {
  payload = payload || {};
  const list = (jobs || []).map(j => JSON.parse(JSON.stringify(j)));
  const job = list.find(j => j.id === payload.id);
  if (action === 'advance' && job) {
    job.status = 'running';
    if (job.stageIndex >= 0 && job.stages[job.stageIndex]) job.stages[job.stageIndex].status = 'done';
    job.stageIndex++;
    if (job.stageIndex >= JOB_STAGES.length) { job.status = 'done'; job.stage = null; job.progress = 1; }
    else { job.stage = JOB_STAGES[job.stageIndex]; job.stages[job.stageIndex].status = 'running';
      job.progress = +(job.stageIndex / JOB_STAGES.length).toFixed(2); }
  } else if (action === 'fail' && job) {
    job.status = 'failed'; job.error = payload.error || 'failed';
    if (job.stageIndex >= 0 && job.stages[job.stageIndex]) job.stages[job.stageIndex].status = 'failed';
  } else if (action === 'retry' && job) {
    job.status = 'queued'; job.error = null;
    job.stages.forEach(s => { if (s.status === 'failed') s.status = 'pending'; });
    job.stageIndex = Math.max(-1, job.stageIndex - 1);
  } else if (action === 'clearDone') {
    return list.filter(j => j.status !== 'done');
  }
  return list;
}
function settingsExport(settings, opts) {
  opts = opts || {};
  const clean = sanitizeProject(settings || {});
  const pack = { magic: 'ESSENCECUT-SETTINGS-1', version: VERSION,
    exportedAt: opts.now || null, settings: clean };
  pack.verifiedClean = verifyNoSecrets(pack).clean;
  return pack;
}
function settingsImport(pack) {
  if (!pack || pack.magic !== 'ESSENCECUT-SETTINGS-1') return { ok: false, note: 'not-a-settings-file' };
  const before = verifyNoSecrets(pack);
  return { ok: true, settings: sanitizeProject(pack.settings || {}),
    strippedSecrets: !before.clean, note: 'keys-never-imported-enter-your-own' };
}
function configToml(settings) {
  const s = sanitizeProject(settings || {});
  const lines = ['# CantonReel Studio settings (no keys in this file — enter your own in the app)',
    '[essencecut]'];
  const flat = {};
  const walk = (v, prefix) => { if (v && typeof v === 'object' && !Array.isArray(v))
      Object.entries(v).forEach(([k, x]) => walk(x, prefix ? prefix + '.' + k : k));
    else flat[prefix] = v; };
  walk(s, '');
  Object.entries(flat).forEach(([k, v]) => {
    if (typeof v === 'string') lines.push(k + ' = "' + v.replace(/"/g, '\\"') + '"');
    else if (typeof v === 'number' || typeof v === 'boolean') lines.push(k + ' = ' + v);
    else if (Array.isArray(v)) lines.push(k + ' = [' + v.map(x => '"' + String(x).replace(/"/g, '\\"') + '"').join(', ') + ']');
  });
  return lines.join('\n') + '\n';
}
function parseConfigToml(text) {
  const out = {};
  String(text || '').split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('[')) return;
    const m = line.match(/^([A-Za-z0-9_.]+)\s*=\s*(.+)$/); if (!m) return;
    let v = m[2].trim();
    if (/^".*"$/.test(v)) v = v.slice(1, -1).replace(/\\"/g, '"');
    else if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean);
    else if (v === 'true') v = true; else if (v === 'false') v = false;
    else if (!isNaN(+v)) v = +v;
    const parts = m[1].split('.'); if (parts.some(x => ['__proto__','constructor','prototype'].includes(x))) return; let cur = out;
    parts.slice(0, -1).forEach(p => { cur[p] = cur[p] || {}; cur = cur[p]; });
    cur[parts[parts.length - 1]] = v;
  });
  return sanitizeProject(out);
}
function taskHistoryOps(list, entry, cap) {
  const out = (list || []).slice();
  if (entry) out.unshift(Object.assign({ at: entry.at || null }, entry));
  return out.slice(0, clamp(cap || 50, 1, 500));
}
const SUB_STYLE_PRESETS = [
  { id: 'clean', label: '清爽白字黑邊', font: 'sans', color: '#ffffff', bg: 'rgba(0,0,0,0.55)', stroke: '#000000', size: 1 },
  { id: 'elder', label: '長者特大黃字', font: 'sans', color: '#ffe600', bg: 'rgba(0,0,0,0.75)', stroke: '#000000', size: 1.5 },
  { id: 'church', label: '教會溫暖', font: 'serif', color: '#fff7e6', bg: 'rgba(60,40,20,0.6)', stroke: '#3c2814', size: 1.1 },
  { id: 'pop', label: '短片彈跳', font: 'sans', color: '#ffffff', bg: 'rgba(230,80,40,0.85)', stroke: '#7a2400', size: 1.2 },
  { id: 'minimal', label: '極簡無底', font: 'sans', color: '#ffffff', bg: 'transparent', stroke: '#000000', size: 0.95 },
  { id: 'sen', label: 'SEN 低刺激', font: 'sans', color: '#f5f5f0', bg: 'rgba(40,50,60,0.8)', stroke: '#28323c', size: 1.25 }];
function applySubStyle(project, presetId) {
  const p = SUB_STYLE_PRESETS.find(x => x.id === presetId);
  if (!p) return { ok: false, note: 'unknown-preset' };
  const next = JSON.parse(JSON.stringify(project || {}));
  next.subStyle = Object.assign({}, p);
  return { ok: true, project: next, preset: p };
}
function musicDuckPreviewPlan(opts) {
  opts = opts || {};
  const vol = clamp(opts.volume == null ? 0.25 : opts.volume, 0, 1);
  const duck = clamp(opts.duckLevel == null ? 0.3 : opts.duckLevel, 0, 1);
  return { volume: vol, ducking: opts.ducking !== false, duckLevel: duck,
    duringSpeech: +(vol * duck).toFixed(3), duringSilence: vol,
    curve: duckCurve([{t:0,e:0},{t:1,rms:0.5},{t:2,e:0}], {musicVol: vol}),
    note: 'preview-gain-only; final-mix-in-export-or-desktop' };
}
function proxyGuide(url) {
  const raw = String(url || '').trim();
  if (!raw) return { ok: false, note: 'proxy-empty-optional-only-if-downloads-slow' };
  let u; try { u = new URL(raw); } catch (e) { return { ok: false, note: 'proxy-url-invalid' }; }
  if (!['http:', 'https:', 'socks5:'].includes(u.protocol))
    return { ok: false, note: 'proxy-protocol-must-be-http-https-socks5' };
  const hasPassword = !!u.password;
  const safe = u.protocol + '//' + u.hostname + (u.port ? ':' + u.port : '');
  return { ok: true, safeUrl: safe, hasPassword,
    env: { HTTP_PROXY: safe, HTTPS_PROXY: safe },
    cli: 'python3 desktop/essencecut.py --proxy-url ' + safe + ' …',
    note: hasPassword ? 'password-detected-not-stored-not-echoed-use-env-var-yourself'
      : 'desktop-cli-only; webapp-uses-browser-network-settings' };
}
function portablePlan() {
  return { webapp: 'open-url-no-install', desktop: 'single-file-portable-no-installer',
    settingsFile: 'one config file (JSON/TOML) import/export, keys excluded',
    note: 'portable-build-via-github-actions-artifacts; no-admin-needed; ' +
      'your-own-api-keys-only-no-shared-key' };
}


/* ===== v1.5 長片精華剪接台 (Essence Desk) =====
   Explainable local highlight picking across one/many long videos.
   No key needed; BYOK agents only re-rank/advise, never required. */
const OUTPUT_RATIOS = ['9:16', '16:9', '1:1', '4:5'];
const OUTPUT_QUALITIES = ['480p', '720p', '1080p', '1440p', '4K'];
/* Short-side based pixels: 9:16@720p=720x1280, 16:9@1080p=1920x1080,
   1:1@1080p=1080x1080, 4:5@1080p=1080x1350, 16:9@4K=3840x2160. */
function outputDims(ratio, quality) {
  const r = FORMATS[ratio] || [9, 16];
  const short = { '480p': 480, '720p': 720, '1080p': 1080, '1440p': 1440, '4K': 2160 }[quality] || 1080;
  let w, h;
  if (r[0] <= r[1]) { w = short; h = Math.round(short * r[1] / r[0]); }
  else { h = short; w = Math.round(short * r[0] / r[1]); }
  return { w: w - w % 2, h: h - h % 2 };
}
function parseKeywords(text) {
  if (Array.isArray(text)) return [...new Set(text.map(s => String(s).trim()).filter(Boolean))];
  return [...new Set(String(text || '').split(/[,，、;；\n]+/).map(s => s.trim()).filter(Boolean))];
}
/* Validate total duration x segment count x per-segment bounds; give fix hints. */
function planOutput(opts) {
  opts = opts || {};
  const totalSec = clamp(+opts.totalSec || 60, 5, 3600);
  const segCount = clamp(Math.round(+opts.segCount || suggestSegmentCount(totalSec)), 1, 50);
  const minSeg = clamp(+opts.minSeg || 3, 1, 300);
  const maxSeg = Math.max(minSeg, clamp(+opts.maxSeg || 60, 2, 600));
  const avg = totalSec / segCount;
  const errors = [], hints = [];
  if (avg < minSeg) { errors.push('avg-below-min'); hints.push('每段平均 ' + avg.toFixed(1) + ' 秒，短過最短 ' + minSeg + ' 秒：減少段數至 ' + Math.max(1, Math.floor(totalSec / minSeg)) + ' 段，或加長總時長至 ' + (segCount * minSeg) + ' 秒，或調低最短段長。'); }
  if (avg > maxSeg) { errors.push('avg-above-max'); hints.push('每段平均 ' + avg.toFixed(1) + ' 秒，長過最長 ' + maxSeg + ' 秒：增加段數至 ' + Math.ceil(totalSec / maxSeg) + ' 段，或縮短總時長至 ' + (segCount * maxSeg) + ' 秒，或調高最長段長。'); }
  const sourceSec = +opts.sourceSec || 0;
  if (sourceSec && totalSec > sourceSec) { errors.push('total-exceeds-source'); hints.push('目標 ' + totalSec + ' 秒長過素材總長 ' + Math.round(sourceSec) + ' 秒：縮短目標，或再加影片。'); }
  if (sourceSec && segCount * minSeg > sourceSec) { errors.push('not-enough-source'); hints.push('素材唔夠切 ' + segCount + ' 段每段最少 ' + minSeg + ' 秒：減少段數或調低最短段長。'); }
  return { ok: !errors.length, totalSec, segCount, minSeg, maxSeg,
    avgSec: +avg.toFixed(2), sumCheck: +(avg * segCount).toFixed(2),
    feasibleSegRange: [Math.max(1, Math.ceil(totalSec / maxSeg)), Math.min(50, Math.floor(totalSec / minSeg))],
    errors, hints };
}
function estimateOutput(opts) {
  opts = opts || {};
  const dims = outputDims(opts.ratio || '9:16', opts.quality || '1080p');
  const fps = clamp(+opts.fps || 30, 12, 60);
  const totalSec = clamp(+opts.totalSec || 60, 1, 3600);
  const tier = opts.tier || 'standard';
  const bpp = tier === 'high' ? 0.14 : tier === 'small' ? 0.05 : 0.09; // bits/pixel/frame, H.264-ish estimate
  const videoMbps = dims.w * dims.h * fps * bpp / 1e6;
  const audioMbps = 0.16;
  const mbps = +(videoMbps + audioMbps).toFixed(2);
  return { dims, fps, mbps, sizeMB: +(mbps * totalSec / 8).toFixed(1),
    note: '估計值，實際視內容複雜度同瀏覽器/裝置編碼器' };
}
const ESS_FILLER_RE = /^(嗯+|啊+|呃+|即係|咁樣|然後|跟住|um+|uh+|er+)[，。、\s]*$/i;
function scoreBreakdown(text, opts) {
  opts = opts || {}; const t = String(text || ''); const low = t.toLowerCase();
  const must = parseKeywords(opts.must), priority = parseKeywords(opts.priority), avoid = parseKeywords(opts.avoid);
  const mustHits = must.filter(k => keywordInText(t, k, opts.glossary));
  const priorityHits = priority.filter(k => keywordInText(t, k, opts.glossary));
  const avoidHits = avoid.filter(k => keywordInText(t, k, opts.glossary));
  let emotion = 0; for (const w of EMOTION) if (t.includes(w)) emotion++;
  const info = (t.match(/\d+/g) || []).length + (/[？?]/.test(t) ? 1 : 0) + (/[「『"].+[」』"]/.test(t) ? 1 : 0);
  const complete = /[。！？!?…」』]$/.test(t.trim()) ? 1 : 0;
  const filler = ESS_FILLER_RE.test(t.trim()) || t.trim().length < 4;
  const parts = {
    must: mustHits.length * 100,
    priority: priorityHits.length * 35,
    emotion: Math.min(24, emotion * 6),
    info: Math.min(15, info * 5),
    sentence: complete ? 8 : -10,
    halfStart: /^(所以|因此|但是|不過|而且|然後|跟住|呢個|嗰個|佢|它|這|那)/.test(t.trim()) ? -6 : 0,
    length: t.length >= 8 && t.length <= 90 ? 6 : t.length > 160 ? -6 : 0,
    cleanup: filler ? -25 : 0,
    avoid: avoidHits.length * -200,
  };
  const mode = (typeof modeScore === 'function' && opts.mode) ? modeScore(t, opts.mode) : null;
  if (mode) parts.mode = mode.score;
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const reasons = [];
  if (mustHits.length) reasons.push('必有重點字：' + mustHits.join('、'));
  if (priorityHits.length) reasons.push('優先主題：' + priorityHits.join('、'));
  if (emotion) reasons.push('情緒/重點詞 ×' + emotion);
  if (info) reasons.push('資訊密度高（數字/提問/引言）');
  if (complete) reasons.push('句子完整');
  if (filler) reasons.push('似填充/停頓，已扣分');
  if (avoidHits.length) reasons.push('含避開字：' + avoidHits.join('、'));
  if (mode) reasons.push(...mode.reasons);
  return { total, parts, mustHits, priorityHits, avoidHits, reasons, mode };
}
/* Build candidate windows per source from cues (sentence-boundary aware),
   or uniform windows when a source has no transcript (honestly labelled). */
function essenceCandidates(source, opts) {
  const avg = opts.avgSec, minSeg = opts.minSeg, maxSeg = opts.maxSeg;
  const dur = +source.dur || 0;
  const cues = (source.cues || []).filter(c => c && c.end > c.start).slice().sort((a, b) => a.start - b.start);
  const out = [];
  const mk = (start, end, texts, cueList, labelled) => {
    start = clamp(start, 0, Math.max(0, dur - 0.5));
    end = clamp(end, start + 0.5, dur || end);
    if (end - start < Math.min(minSeg, dur || minSeg) * 0.6) return;
    const text = texts.join(' ');
    const bd = scoreBreakdown(text, opts);
    const q = source.quality || {};
    if (q.silenceRatio > 0.5) { bd.total -= 18; bd.parts.silence = -18; bd.reasons.push('靜音比例高，已扣分'); }
    if (q.blackRatio > 0.4) { bd.total -= 18; bd.parts.black = -18; bd.reasons.push('黑畫面比例高，已扣分'); }
    if (q.peakDb != null && q.peakDb > -1) { bd.total -= 8; bd.parts.clipping = -8; bd.reasons.push('音量接近爆音，已扣分'); }
    if (q.rmsDb != null && q.rmsDb < -35) { bd.total -= 8; bd.parts.quiet = -8; bd.reasons.push('音量偏細，已扣分'); }
    out.push({ id: uid('cand'), sourceId: source.id, sourceName: source.name || '',
      start: +start.toFixed(2), end: +end.toFixed(2), dur: +(end - start).toFixed(2),
      text, cues: cueList, score: bd.total, breakdown: bd.parts,
      mustHits: bd.mustHits, priorityHits: bd.priorityHits, avoidHits: bd.avoidHits,
      reasons: labelled ? [labelled] : bd.reasons, hasTranscript: !!cueList.length });
  };
  if (!cues.length) {
    if (!dur) return out;
    const step = Math.max(avg, dur / 24);
    for (let s = 0; s + Math.min(avg, dur) <= dur + 0.01; s += step)
      mk(s, Math.min(dur, s + avg), [], [], '無逐字稿：均勻取樣（匯入字幕/貼稿會準好多）');
    if (!out.length) mk(0, dur, [], [], '無逐字稿：全段取樣');
    return out;
  }
  for (let i = 0; i < cues.length; i++) {
    let end = cues[i].end, j = i;
    while (end - cues[i].start < avg && j + 1 < cues.length && cues[j + 1].end - cues[i].start <= maxSeg) { j++; end = cues[j].end; }
    if (end - cues[i].start > maxSeg) end = cues[i].start + maxSeg;
    const list = cues.slice(i, j + 1);
    const pre = clamp(+opts.preRoll || 0, 0, 3), post = clamp(+opts.postRoll || 0, 0, 3);
    mk(Math.max(0, cues[i].start - pre), Math.min(dur || end + post, end + post), list.map(c => c.text), list);
  }
  return out;
}
const overlaps = (a, b) => a.sourceId === b.sourceId && a.start < b.end - 0.05 && b.start < a.end - 0.05;
/* Main picker: must-keywords guaranteed first, then diversity-aware fill.
   Returns segments (timeline order = source order then time), backups,
   and an honest missingMust report. Never overlaps within a source. */
function pickEssence(opts) {
  opts = opts || {};
  const sources = (opts.sources || []).filter(s => s && (+s.dur > 0 || (s.cues || []).length));
  const sourceSec = sources.reduce((a, s) => a + (+s.dur || 0), 0);
  const plan = planOutput(Object.assign({}, opts, { sourceSec }));
  const must = parseKeywords(opts.must);
  const warnings = plan.hints.slice();
  if (!sources.length) return { ok: false, plan, segments: [], backups: [], foundMust: [], missingMust: must, warnings: ['未有影片：先放一段或多段長影片。'] };
  let pool = [];
  for (const s of sources) pool = pool.concat(essenceCandidates(s, Object.assign({}, opts, plan)));
  pool = pool.filter(c => !c.avoidHits.length);
  // de-duplicate near-identical windows per source (keep best score)
  pool.sort((a, b) => b.score - a.score);
  const dedup = [];
  for (const c of pool) if (!dedup.some(d => d.sourceId === c.sourceId && Math.abs(d.start - c.start) < 1 && Math.abs(d.end - c.end) < 1)) dedup.push(c);
  pool = dedup;
  const chosen = [];
  const tryAdd = c => { if (chosen.length >= plan.segCount) return false;
    if (chosen.some(x => overlaps(x, c))) return false; chosen.push(c); return true; };
  // 1) guarantee must keywords (greedy cover: most uncovered musts first)
  const uncovered = new Set(must);
  while (uncovered.size && chosen.length < plan.segCount) {
    const cand = pool.filter(c => !chosen.includes(c) && c.mustHits.some(k => uncovered.has(k)) && !chosen.some(x => overlaps(x, c)))
      .sort((a, b) => (b.mustHits.filter(k => uncovered.has(k)).length - a.mustHits.filter(k => uncovered.has(k)).length) || b.score - a.score)[0];
    if (!cand) break;
    tryAdd(cand);
    cand.mustHits.forEach(k => uncovered.delete(k));
  }
  // 2) fill remaining with score + diversity (source balance + time spread)
  while (chosen.length < plan.segCount) {
    let best = null, bestVal = -Infinity;
    for (const c of pool) {
      if (chosen.includes(c) || chosen.some(x => overlaps(x, c))) continue;
      const sameSource = chosen.filter(x => x.sourceId === c.sourceId).length;
      const srcDur = (sources.find(s => s.id === c.sourceId) || {}).dur || 1;
      const bucket = Math.floor(c.start / Math.max(1, srcDur) * 6);
      const sameBucket = chosen.filter(x => x.sourceId === c.sourceId &&
        Math.floor(x.start / Math.max(1, srcDur) * 6) === bucket).length;
      const repeatText = chosen.some(x => x.text && c.text &&
        (x.text === c.text || bigramSim(x.text, c.text) > 0.72)) ? 30 : 0;
      const val = c.score - sameSource * 4 - sameBucket * 10 - repeatText + (c.hasTranscript ? 0 : -5);
      if (val > bestVal) { bestVal = val; best = c; }
    }
    if (!best) break;
    chosen.push(best);
  }
  if (chosen.length < plan.segCount)
    warnings.push('只搵到 ' + chosen.length + ' 段唔重疊候選（要求 ' + plan.segCount + ' 段）：素材太短、避開字太多，或減少段數。');
  // 3) adjust durations toward total within [minSeg,maxSeg], source bounds, no overlap
  const order = new Map(sources.map((s, i) => [s.id, i]));
  chosen.sort((a, b) => (order.get(a.sourceId) - order.get(b.sourceId)) || a.start - b.start);
  const segs = chosen.map(c => Object.assign({}, c));
  const srcDurOf = id => +((sources.find(s => s.id === id) || {}).dur || 0);
  let diff = plan.totalSec - segs.reduce((a, s) => a + (s.end - s.start), 0);
  for (let round = 0; round < 4 && Math.abs(diff) > 0.05; round++) {
    for (let i = 0; i < segs.length && Math.abs(diff) > 0.05; i++) {
      const s = segs[i], share = diff / (segs.length - i);
      if (share > 0) {
        const room = Math.min(plan.maxSeg - (s.end - s.start), srcDurOf(s.sourceId) - s.end,
          ...segs.filter((x, j) => j !== i && x.sourceId === s.sourceId && x.start >= s.end).map(x => x.start - s.end), Infinity);
        let add = clamp(Math.min(share, room), 0, share);
        const nextCueEnd = (s.cues && s.cues.length)
          ? Math.min(...pool.filter(c => c.sourceId === s.sourceId && c.start >= s.end - 0.01)
              .map(c => c.end).concat([Infinity])) : Infinity;
        if (isFinite(nextCueEnd) && nextCueEnd > s.end && nextCueEnd - s.end <= room &&
            Math.abs((nextCueEnd - s.end) - add) < Math.abs(add) * 0.6 + 1) add = nextCueEnd - s.end;
        s.end = +(s.end + add).toFixed(2); diff -= add;
      } else {
        const room = (s.end - s.start) - plan.minSeg;
        let cut = clamp(Math.min(-share, room), 0, -share);
        const cueEnds = (s.cues || []).map(c => c.end).filter(e => e > s.start + plan.minSeg && e < s.end);
        if (cueEnds.length) { const target = Math.max(...cueEnds);
          if (Math.abs((s.end - target) - cut) < Math.abs(cut) * 0.6 + 1) cut = s.end - target; }
        s.end = +(s.end - cut).toFixed(2); diff += cut;
      }
      s.dur = +(s.end - s.start).toFixed(2);
    }
  }
  /* v1.6 sentence-boundary snap: prefer whole cues over exact seconds */
  const srcCues = new Map(sources.map(s => [s.id, (s.cues || []).slice().sort((a,b)=>a.start-b.start)]));
  for (const s of segs) {
    const bounds = (srcCues.get(s.sourceId) || []).map(c => c.end)
      .filter(e => e >= s.start + plan.minSeg && e <= s.start + plan.maxSeg && e <= srcDurOf(s.sourceId));
    if (bounds.length) {
      const nearest = bounds.reduce((best, e) => Math.abs(e - s.end) < Math.abs(best - s.end) ? e : best, bounds[0]);
      const clash = segs.some(x => x !== s && x.sourceId === s.sourceId && s.start < x.end && x.start < nearest);
      if (!clash && Math.abs(nearest - s.end) <= 3) s.end = +nearest.toFixed(2);
    }
    s.dur = +(s.end - s.start).toFixed(2);
  }
  for (let guard = 0; guard < 12; guard++) {
    const cur = segs.reduce((a, s) => a + (s.end - s.start), 0);
    const d = plan.totalSec - cur;
    if (Math.abs(d) <= 2) break;
    let moved = false;
    for (const s of segs) {
      const bounds = (srcCues.get(s.sourceId) || []).map(c => c.end)
        .filter(e => e >= s.start + plan.minSeg && e <= s.start + plan.maxSeg);
      const target = d > 0 ? bounds.find(e => e > s.end + 0.01)
        : bounds.filter(e => e < s.end - 0.01).pop();
      if (target == null) continue;
      if (segs.some(x => x !== s && x.sourceId === s.sourceId && s.start < x.end && x.start < target)) continue;
      if (Math.abs(plan.totalSec - (cur + (target - s.end))) < Math.abs(d)) {
        s.end = +target.toFixed(2); s.dur = +(s.end - s.start).toFixed(2); moved = true; break;
      }
    }
    if (!moved) break;
  }
  const actualSec = +segs.reduce((a, s) => a + (s.end - s.start), 0).toFixed(2);
  if (Math.abs(actualSec - plan.totalSec) > Math.max(2, plan.totalSec * 0.05))
    warnings.push('實際總長 ' + actualSec + ' 秒，同目標 ' + plan.totalSec + ' 秒有差距（受最短/最長段長同素材長度限制），可在 Timeline 微調。');
  const foundMust = [...new Set(segs.flatMap(s => s.mustHits))];
  const missingMust = must.filter(k => !foundMust.includes(k));
  if (missingMust.length) { warnings.push('必有重點字搵唔到/入唔到選：' + missingMust.join('、') + '（逐字稿冇出現，或段數唔夠）。');
    warnings.push('修復建議：加段數至 ' + Math.min(50, plan.segCount + missingMust.length) +
      '、加長總時長、放寬最長段長，或將較次要嘅必有字改做優先主題；亦檢查逐字稿有冇錯字/繁簡寫法。'); }
  const backups = pool.filter(c => !chosen.includes(c) && !segs.some(s => overlaps(s, c)))
    .sort((a, b) => b.score - a.score).slice(0, 12)
    .map(c => Object.assign({}, c, { dur: +(c.end - c.start).toFixed(2) }));
  return { ok: segs.length > 0, plan, segments: segs, backups, foundMust, missingMust,
    actualSec, warnings, candidateCount: pool.length };
}
/* Swap a chosen segment for a backup candidate (keeps timeline position). */
function swapSegment(segments, index, backup) {
  const out = (segments || []).slice();
  if (index < 0 || index >= out.length || !backup) return out;
  const clash = out.some((x, j) => j !== index && overlaps(x, backup));
  if (clash) { out.swapRejected = 'overlap'; return out; }
  out[index] = Object.assign({}, backup, { dur: +(backup.end - backup.start).toFixed(2) });
  return out;
}
function reorderClips(clips, from, to) {
  const out = (clips || []).slice();
  if (from < 0 || from >= out.length || to < 0 || to >= out.length) return out;
  const [mv] = out.splice(from, 1); out.splice(to, 0, mv); return out;
}
/* Keyword highlight parts for subtitle preview / ASS burn-in. */
function highlightParts(text, keywords) {
  const kws = parseKeywords(keywords).sort((a, b) => b.length - a.length);
  if (!kws.length) return [{ text: String(text || ''), hit: false }];
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + kws.map(escRe).join('|') + ')', 'gi');
  return String(text || '').split(re).filter(x => x !== '')
    .map(x => ({ text: x, hit: kws.some(k => k.toLowerCase() === x.toLowerCase()) }));
}
function cuesToASSHighlight(cues, style, title, keywords) {
  style = Object.assign({}, style || {});
  const base = cuesToASS(cues, style, title);
  if (!parseKeywords(keywords).length) return base;
  // Rebuild Dialogue lines with colour override around keyword hits.
  const head = base.split('[Events]')[0] + '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  const hl = '{\\c&H00E6FF&\\b1}'; const reset = '{\\c' + hexToAss(style.color || '#ffffff') + '}';
  const lines = (cues || []).map(c => 'Dialogue: 0,' + assTime(c.start) + ',' + assTime(c.end) + ',Default,,0,0,0,,' +
    highlightParts(c.text, keywords).map(p => p.hit ? hl + p.text + reset : p.text).join('').replace(/\n/g, '\\N'));
  return head + lines.join('\n') + '\n';
}
/* Re-time source cues onto the output timeline defined by segments. */
function retimeCues(segments) {
  const out = []; let offset = 0;
  for (const s of segments || []) {
    for (const c of s.cues || []) {
      const a = Math.max(c.start, s.start), b = Math.min(c.end, s.end);
      if (b - a < 0.1) continue;
      out.push({ id: uid('cue'), start: +(a - s.start + offset).toFixed(2),
        end: +(b - s.start + offset).toFixed(2), text: c.text, sourceName: s.sourceName,
        speaker: c.speaker || '', words: c.words || undefined, confidence: c.confidence });
    }
    offset += s.end - s.start;
  }
  return readableCues(out.sort((a, b) => a.start - b.start));
}
/* Multi-AI roles (max 5 BYOK). Local/free first; cloud sends transcript only. */
const AGENT_ROLES = [
  { id: 'pick', label: '精華挑選' }, { id: 'subtitle', label: '字幕校對/翻譯' },
  { id: 'title', label: '標題/重點字' }, { id: 'rhythm', label: '節奏檢查' },
  { id: 'backup', label: '後備切換' }];
function assignAgentRoles(agents) {
  return (agents || []).slice(0, 5).map((a, i) => ({
    index: i, role: (a && a.role) || AGENT_ROLES[i].id,
    roleLabel: (AGENT_ROLES.find(r => r.id === ((a && a.role) || AGENT_ROLES[i].id)) || {}).label || '',
    local: /localhost|127\.0\.0\.1/.test((a && a.baseUrl) || ''),
    configured: !!(a && a.baseUrl && a.model) }));
}
/* What would be sent to a cloud agent: transcript snippets only, never video
   unless the user explicitly opts in. Preview before sending. */
function cloudSendPreview(segments, opts) {
  opts = opts || {};
  const lines = (segments || []).map(s => '[' + fmtTime(s.start) + '-' + fmtTime(s.end) + '] ' + (s.text || ''));
  const text = lines.join('\n');
  return { sendsVideo: !!opts.sendVideoExplicit, sendsTranscriptOnly: !opts.sendVideoExplicit,
    chars: text.length, lines: lines.length, preview: text.slice(0, 600),
    requiresConfirm: true,
    note: opts.sendVideoExplicit ? '用戶明示要送原片（雲端費用/私隱自付）' : '只送逐字稿片段文字，唔送原片；送出前請確認' };
}
/* Consensus / divergence across multiple AI picks (arrays of {start,end}). */
function agentConsensus(picksByAgent) {
  const lists = (picksByAgent || []).filter(l => Array.isArray(l) && l.length);
  if (!lists.length) return { agents: 0, consensus: [], divergence: [], note: '未有 AI 結果，用本機規則' };
  const key = p => Math.round(p.start) + '-' + Math.round(p.end);
  const counts = new Map();
  for (const l of lists) for (const p of new Set(l.map(key))) counts.set(p, (counts.get(p) || 0) + 1);
  const consensus = [], divergence = [];
  for (const [k, n] of counts) (n * 2 > lists.length ? consensus : divergence).push({ window: k, votes: n });
  return { agents: lists.length, consensus, divergence,
    note: lists.length === 1 ? '只有一個 AI 結果，未有共識可比' : '共識=過半 AI 都揀；分歧=少數揀，可人手決定' };
}
function essenceCutList(project) {
  const clips = (project && project.clips) || [];
  let offset = 0;
  return clips.map((c, i) => { const d = clipDur(c); const row = { index: i + 1,
    source: c.source || c.name || '', sourceIn: c.in, sourceOut: c.out,
    timelineStart: +offset.toFixed(2), timelineEnd: +(offset + d).toFixed(2),
    dur: +d.toFixed(2), speed: c.speed || 1, volume: c.volume != null ? c.volume : 1,
    transition: c.transition || (project && project.transition) || 'none',
    title: c.title || c.text || '' }; offset += d; return row; });
}

/* ===== v1.6 基本完善批 ===== */
const TRAD_SIMP_PAIRS = [['關鍵','关键'],['記住','记住'],['重點','重点'],['信心','信心'],['感恩','感恩'],['恩典','恩典'],['聖經','圣经'],['耶穌','耶稣'],['禱告','祷告'],['學習','学习'],['教學','教学'],['講道','讲道'],['廣東話','广东话'],['字幕','字幕'],['影片','影片'],['長片','长片'],['精華','精华'],['愛','爱'],['歡喜','欢喜'],['盼望','盼望'],['秘訣','秘诀'],['結論','结论'],['原來','原来'],['終於','终于'],['點解','为什么'],['點樣','怎样'],['唔係','不是'],['冇','没有'],['唔好','不要'],['謝謝','谢谢'],['多謝','多谢']];
function keywordVariants(kw, glossary) {
  const k = String(kw || '').trim(); const out = new Set([k]);
  for (const [a, b] of TRAD_SIMP_PAIRS) { if (k.includes(a)) out.add(k.split(a).join(b)); if (k.includes(b)) out.add(k.split(b).join(a)); }
  for (const g of glossary || []) {
    if (g.from && k.includes(g.from)) out.add(k.split(g.from).join(g.to || ''));
    if (g.to && k.includes(g.to)) out.add(k.split(g.to).join(g.from || ''));
  }
  return [...out].filter(Boolean);
}
function keywordInText(text, kw, glossary) {
  const low = String(text || '').toLowerCase();
  return keywordVariants(kw, glossary).some(v => low.includes(v.toLowerCase()));
}
function fuzzyKeywordSuggestions(text, kw) {
  const words = String(text || '').split(/[\s，。！？、；：,.!?;:「」『』（）()]+/).filter(w => w.length >= 2);
  return [...new Set(words.filter(w => bigramSim(w, kw) > 0.45 && w !== kw))].slice(0, 5);
}
/* --- media manifest / relink --- */
function mediaManifestEntry(m) {
  if (!m) return null;
  return { mediaId: m.id || m.mediaId || '', name: m.name || '', kind: m.type || m.kind || 'video',
    size: m.size || 0, lastModified: m.lastModified || 0, dur: +(m.dur || 0).toFixed(2),
    w: m.w || 0, h: m.h || 0, ext: m.ext || '', sampleHash: m.sampleHash || '',
    rotation: m.rotation || 0, status: m.status || 'ready' };
}
function buildMediaManifest(project, mediaList, music) {
  const byId = new Map((mediaList || []).map(m => [m.id || m.mediaId, mediaManifestEntry(m)]));
  const out = new Map();
  for (const c of (project && project.clips) || []) {
    if (!c.mediaId || c.kind === 'card') continue;
    if (byId.has(c.mediaId)) out.set(c.mediaId, byId.get(c.mediaId));
    else if (!out.has(c.mediaId)) out.set(c.mediaId, { mediaId: c.mediaId, name: c.source || c.name || '',
      kind: c.kind || 'video', size: 0, lastModified: 0, dur: c.srcDur || 0, w: 0, h: 0, ext: '', sampleHash: '', status: 'missing' });
  }
  for (const m of mediaList || []) { const e = mediaManifestEntry(m); if (e && e.mediaId) out.set(e.mediaId, e); }
  const mu = music || (project && project.music) || {};
  if (mu.name) out.set(mu.mediaId || 'music', { mediaId: mu.mediaId || 'music', name: mu.name,
    kind: 'audio', size: mu.size || 0, lastModified: mu.lastModified || 0, dur: mu.dur || 0,
    w: 0, h: 0, ext: '', sampleHash: mu.sampleHash || '', status: mu.mediaId ? 'ready' : 'missing',
    role: 'music', trimStart: mu.trimStart || 0, offset: mu.offset || 0, licence: mu.licence || '' });
  return [...out.values()];
}
function relinkScore(entry, file) {
  if (!entry || !file) return 0; let score = 0; const reasons = [];
  const en = String(entry.name || '').toLowerCase(), fn = String(file.name || '').toLowerCase();
  if (en && en === fn) { score += 50; reasons.push('same-name'); }
  else if (en && fn && en.replace(/\.[^.]+$/, '') === fn.replace(/\.[^.]+$/, '')) { score += 30; reasons.push('same-basename'); }
  if (entry.size && file.size && entry.size === file.size) { score += 30; reasons.push('same-size'); }
  else if (entry.size && file.size && Math.abs(entry.size - file.size) / entry.size < 0.02) { score += 10; reasons.push('similar-size'); }
  if (entry.lastModified && file.lastModified && entry.lastModified === file.lastModified) { score += 15; reasons.push('same-modified'); }
  if (entry.dur && file.dur && Math.abs(entry.dur - file.dur) < 0.6) { score += 20; reasons.push('same-duration'); }
  if (entry.w && file.w && entry.w === file.w && entry.h === file.h) { score += 10; reasons.push('same-dimensions'); }
  if (entry.sampleHash && file.sampleHash && entry.sampleHash === file.sampleHash) { score += 60; reasons.push('same-sample-hash'); }
  return { score, reasons, confident: score >= 70, possible: score >= 40 };
}
function matchRelink(manifest, files) {
  const used = new Set(); const matches = [], ambiguous = [], unmatched = [];
  for (const entry of manifest || []) {
    const scored = (files || []).map((f, i) => ({ file: f, index: i, ...relinkScore(entry, f) }))
      .filter(x => x.possible && !used.has(x.index)).sort((a, b) => b.score - a.score);
    if (!scored.length) { unmatched.push(entry); continue; }
    if (scored[0].confident && (scored.length === 1 || scored[0].score - scored[1].score >= 15)) {
      used.add(scored[0].index);
      matches.push({ mediaId: entry.mediaId, entry, file: scored[0].file, score: scored[0].score, reasons: scored[0].reasons });
    } else ambiguous.push({ entry, candidates: scored.slice(0, 3) });
  }
  return { matches, ambiguous, unmatched };
}
function missingMedia(project, availableIds) {
  const avail = new Set(availableIds || []);
  const manifest = (project && project.mediaManifest) || buildMediaManifest(project, []);
  const missing = [];
  for (const e of manifest) { const mid = e.mediaId || e.id; if (mid && !avail.has(mid)) missing.push(Object.assign({}, e, { mediaId: mid })); }
  for (const c of (project && project.clips) || [])
    if (c.mediaId && c.kind !== 'card' && !avail.has(c.mediaId) &&
        !missing.some(m => m.mediaId === c.mediaId))
      missing.push({ mediaId: c.mediaId, name: c.source || c.name || c.mediaId, kind: c.kind });
  const mu = (project && project.music) || {};
  if (mu.name && !(mu.mediaId && avail.has(mu.mediaId)) && !avail.has('music') &&
      !missing.some(m => m.role === 'music'))
    missing.push({ mediaId: mu.mediaId || 'music', name: mu.name, kind: 'audio', role: 'music' });
  return missing;
}
/* --- subtitle binding per source --- */
function suggestSubBinding(subName, mediaList) {
  const base = String(subName || '').toLowerCase().replace(/\.(srt|vtt|ass|ssa)$/, '');
  let best = null, bestScore = 0;
  for (const m of mediaList || []) {
    const mb = String(m.name || '').toLowerCase().replace(/\.[^.]+$/, '');
    let score = 0;
    if (base === mb) score = 100;
    else if (base.startsWith(mb) || mb.startsWith(base)) score = 70;
    else if (base.includes(mb) || mb.includes(base)) score = 45;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best && bestScore >= 45 ? { mediaId: best.id || best.mediaId, name: best.name, score: bestScore } : null;
}
function buildEssenceSources(mediaList, clips, tracks) {
  const vids = (mediaList || []).filter(m => (m.type || m.kind) === 'video' || (m.type || m.kind) === 'audio');
  const spans = []; let acc = 0;
  for (const c of clips || []) { const d = clipDur(c); spans.push({ c, start: acc, end: acc + d }); acc += d; }
  return vids.map(m => {
    const id = m.id || m.mediaId; const cues = [];
    for (const tr of tracks || []) {
      if (tr.mediaId && tr.mediaId === id) { cues.push(...(tr.cues || [])); continue; }
      if (tr.mediaId) continue; // bound to another source: never steal
      if (vids.length === 1) { cues.push(...(tr.cues || [])); continue; }
      /* unbound legacy track: map by timeline overlap, labelled via sourceLocal */
      for (const cue of tr.cues || []) {
        const sp = spans.find(x => cue.start >= x.start && cue.start < x.end && x.c.mediaId === id);
        if (sp) cues.push(Object.assign({}, cue, {
          start: +(sp.c.in + (cue.start - sp.start) * (sp.c.speed || 1)).toFixed(2),
          end: +(sp.c.in + (cue.end - sp.start) * (sp.c.speed || 1)).toFixed(2), sourceLocal: true }));
      }
    }
    return { id, name: m.name, dur: m.dur || 0, w: m.w || 0, h: m.h || 0, size: m.size || 0,
      status: m.status || 'ready', quality: m.quality, cues: cues.sort((a, b) => a.start - b.start) };
  });
}
/* --- export preflight / parity --- */
const SAFE_AREAS = {
  shorts: { label: 'YouTube Shorts', top: 0.08, bottom: 0.22, left: 0.05, right: 0.14 },
  reels: { label: 'IG Reels', top: 0.10, bottom: 0.24, left: 0.05, right: 0.16 },
  tiktok: { label: 'TikTok', top: 0.08, bottom: 0.24, left: 0.05, right: 0.16 },
  youtube: { label: 'YouTube', top: 0.04, bottom: 0.08, left: 0.04, right: 0.04 },
  generic: { label: 'Generic', top: 0.06, bottom: 0.14, left: 0.05, right: 0.05 } };
function exportPreflight(project, opts) {
  opts = opts || {}; const issues = [], warnings = [];
  const clips = (project && project.clips) || [];
  if (!clips.length) issues.push({ code: 'no-clips', msg: '未有片段，唔可以輸出。' });
  const missing = missingMedia(project, opts.availableIds || []);
  const realMissing = missing.filter(m => clips.some(c => c.mediaId === m.mediaId && c.kind !== 'card'));
  if (realMissing.length) issues.push({ code: 'missing-media',
    msg: '有 ' + realMissing.length + ' 個媒體未重新連接：' + realMissing.map(m => m.name).join('、') + '。請先 relink，唔會靜靜輸出文字卡。',
    missing: realMissing });
  const musicMissing = missing.filter(m => m.role === 'music');
  if (musicMissing.length) warnings.push({ code: 'missing-music', msg: '背景音樂未重新連接：' + musicMissing[0].name + '（可繼續輸出但會冇音樂）' });
  const dims = outputDims(project.format || '9:16', project.quality || '1080p');
  const srcShort = Math.min(...clips.filter(c => c.srcW).map(c => Math.min(c.srcW, c.srcH || c.srcW)), Infinity);
  const outShort = Math.min(dims.w, dims.h);
  if (isFinite(srcShort) && outShort > srcShort * 1.05)
    warnings.push({ code: 'upscale', msg: '輸出短邊 ' + outShort + 'px 高過來源約 ' + srcShort + 'px，會升頻放大，唔會變清楚。' });
  const total = timelineDur(clips);
  const est = estimateOutput({ ratio: project.format, quality: project.quality, fps: project.fps, tier: project.tier, totalSec: total });
  const tracks = (project.subTracks || []).filter(t => t.visible && (t.cues || []).length);
  if (!tracks.length) warnings.push({ code: 'no-subtitles', msg: '未有可見字幕軌。' });
  else {
    const read = tracks.flatMap(t => checkReadability(t.cues, t.style));
    if (read.length) warnings.push({ code: 'subtitle-readability', msg: '字幕可讀性有 ' + read.length + ' 個提示（太快/太長/太細）。' });
  }
  if (clips.some(c => c.kind !== 'card' && !c.muted) === false && !(project.music && project.music.name))
    warnings.push({ code: 'no-audio', msg: '片段可能冇聲音（全部靜音或圖卡）。' });
  warnings.push({ code: 'realtime', msg: 'WebApp 即時錄製約需 ' + Math.ceil(total) + ' 秒，請保持分頁喺前景、唔好鎖機；桌面 CLI 較可靠。' });
  return { ok: !issues.length, issues, warnings, dims, totalSec: +total.toFixed(2),
    estSizeMB: est.sizeMB, estMbps: est.mbps, safeArea: SAFE_AREAS[opts.platform || project.platform] || SAFE_AREAS.generic };
}
function renderParityChecklist(project) {
  const p = project || {}; const items = [];
  const add = (name, web, desktop, note) => items.push({ name, web, desktop, note: note || '' });
  add('trim/speed/volume', true, true);
  add('audio fade in/out', true, true);
  add('title/end card', !!p.titleCard || !!p.endCard, true);
  add('watermark', !!p.watermark, true);
  add('clip title overlay', (p.clips || []).some(c => c.title), true);
  add('multi subtitle tracks burn-in', true, true, '桌面 ASS 合併多軌（位置分開）');
  add('keyword highlight', true, true);
  add('transition fade', true, true, '桌面 fade 淡入淡出；slide/zoom 桌面以 fade 近似並警告');
  add('music ducking', true, true);
  add('loudnorm/denoise', false, true, 'WebApp 只預覽設定，桌面真做');
  const omitted = [];
  if (p.transition === 'slide' || p.transition === 'zoom') omitted.push('slide/zoom 轉場桌面以 fade 近似');
  return { items, omitted, note: omitted.length ? '桌面輸出會省略/近似：' + omitted.join('；') : '預覽同桌面主要元素對齊' };
}
/* --- subtitle finishing --- */
function wrapCaptionText(text, maxChars) {
  const max = maxChars || 18; const lines = [];
  for (const para of String(text || '').split('\n')) {
    const tokens = para.match(/[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*|\s+|./g) || [];
    let line = '';
    for (const tok of tokens) {
      if (line && (line + tok).replace(/\s+$/, '').length > max && tok.trim()) { lines.push(line.trim()); line = tok.trimStart(); }
      else line += tok;
    }
    if (line.trim() || !lines.length) lines.push(line.trim());
  }
  return lines.filter((l, i) => l || i === 0);
}
function readableCues(cues, opts) {
  opts = opts || {}; const maxCps = opts.maxCps || 12, maxChars = opts.maxChars || 36;
  let out = (cues || []).filter(c => c && c.text != null).map(c => Object.assign({}, c))
    .sort((a, b) => a.start - b.start);
  /* merge tiny fragments from cut boundaries */
  const merged = [];
  for (const c of out) {
    const prev = merged[merged.length - 1];
    if (prev && c.end - c.start < 0.45 && c.start - prev.end < 0.25 && prev.text.length + c.text.length <= maxChars) {
      prev.end = c.end; prev.text = (prev.text + c.text).trim();
    } else merged.push(c);
  }
  out = [];
  for (const c of merged) {
    if (c.text.length > maxChars) {
      const parts = wrapCaptionText(c.text, Math.ceil(maxChars / 2));
      const totalLen = parts.reduce((a, x) => a + x.length, 0) || 1; let t = c.start;
      parts.forEach((part, i) => { const d = (c.end - c.start) * part.length / totalLen;
        out.push(Object.assign({}, c, { id: uid('cue'), start: +t.toFixed(2),
          end: +(i === parts.length - 1 ? c.end : t + d).toFixed(2), text: part })); t += d; });
    } else out.push(c);
  }
  out.forEach((c, i) => {
    const need = Math.max(1.2, c.text.length / maxCps);
    if (c.end - c.start < need) {
      const limit = out[i + 1] ? out[i + 1].start : c.start + need;
      c.end = +Math.min(Math.max(limit, c.start + 0.5), c.start + need).toFixed(2);
    }
    c.lines = wrapCaptionText(c.text, opts.lineChars || 18).slice(0, 2);
  });
  return out;
}
function subtitleFontPx(style, dims) {
  const short = Math.min(dims.w, dims.h);
  return Math.round(short * ((style && style.size) || 44) / 1080 * 1.1);
}
function translateChunks(cues, maxChars) {
  const chunks = []; let cur = [], len = 0;
  for (const c of cues || []) {
    if (cur.length && len + c.text.length > (maxChars || 3000)) { chunks.push(cur); cur = []; len = 0; }
    cur.push(c); len += c.text.length;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}
/* --- AI schema validation / cost --- */
function validateAiPicks(picks, opts) {
  opts = opts || {}; const errors = [], valid = [];
  const sources = new Map((opts.sources || []).map(s => [s.id, s]));
  const must = parseKeywords(opts.must);
  if (!Array.isArray(picks)) return { ok: false, valid, errors: ['AI 回覆唔係 JSON array'] };
  for (const [i, p] of picks.entries()) {
    const start = +p.start, end = +p.end;
    if (!isFinite(start) || !isFinite(end) || end <= start) { errors.push('第' + (i + 1) + '段時間無效'); continue; }
    const src = p.sourceId ? sources.get(p.sourceId) : null;
    if (p.sourceId && sources.size && !src) { errors.push('第' + (i + 1) + '段 sourceId 唔存在'); continue; }
    if (src && end > (src.dur || Infinity) + 0.5) { errors.push('第' + (i + 1) + '段超出來源時長'); continue; }
    if (valid.some(v => (v.sourceId || '') === (p.sourceId || '') && start < v.end - 0.05 && v.start < end - 0.05)) {
      errors.push('第' + (i + 1) + '段同其他段重疊'); continue; }
    valid.push({ start, end, sourceId: p.sourceId || '', text: p.text || '', reasons: p.reasons || [] });
  }
  if (opts.segCount && valid.length !== opts.segCount)
    errors.push('段數 ' + valid.length + '，要求 ' + opts.segCount);
  const total = valid.reduce((a, v) => a + v.end - v.start, 0);
  if (opts.totalSec && Math.abs(total - opts.totalSec) > Math.max(3, opts.totalSec * 0.2))
    errors.push('總時長 ' + total.toFixed(1) + 's，同目標 ' + opts.totalSec + 's 差太遠');
  const joined = valid.map(v => v.text).join(' ');
  const missingMust = must.filter(k => joined && !keywordInText(joined, k, opts.glossary));
  if (missingMust.length) errors.push('必有字未覆蓋：' + missingMust.join('、'));
  return { ok: !errors.length, valid, errors, totalSec: +total.toFixed(2), missingMust };
}
function estimateAiCost(chars, agents) {
  const tokens = Math.ceil((chars || 0) / 2.2);
  return { chars: chars || 0, estInputTokens: tokens, agents: agents || 1,
    estTotalTokens: tokens * (agents || 1),
    note: '粗估 token，實際費用視供應商模型；本地 Agent 免費，雲端費用自付' };
}
/* --- timeline helpers --- */
function timelineLayout(clips, zoom) {
  const pxPerSec = clamp(zoom || 12, 2, 120); let acc = 0;
  const items = (clips || []).map(c => { const d = clipDur(c);
    const it = { id: c.id, start: +acc.toFixed(2), end: +(acc + d).toFixed(2), dur: +d.toFixed(2),
      x: Math.round(acc * pxPerSec), width: Math.max(56, Math.round(d * pxPerSec)) }; acc += d; return it; });
  const ticks = []; const step = pxPerSec >= 40 ? 1 : pxPerSec >= 16 ? 5 : pxPerSec >= 6 ? 10 : 30;
  for (let t = 0; t <= acc; t += step) ticks.push({ t, x: Math.round(t * pxPerSec), label: fmtTime(t) });
  return { items, ticks, totalSec: +acc.toFixed(2), widthPx: Math.round(acc * pxPerSec), pxPerSec };
}
function frameStep(time, dir, fps) { return Math.max(0, +(time + dir / (fps || 30)).toFixed(3)); }
function snapTime(time, points, tolerance) {
  let best = time, bestD = tolerance || 0.35;
  for (const p of points || []) { const d = Math.abs(p - time); if (d < bestD) { bestD = d; best = p; } }
  return +best.toFixed(3);
}
function audioLevelWarnings(stats) {
  const w = []; if (!stats) return [{ code: 'not-measured', msg: '未量度音量（匯入後分析先有）' }];
  if (stats.peakDb != null && stats.peakDb > -1) w.push({ code: 'clipping', msg: '峰值 ' + stats.peakDb + 'dB，接近爆音' });
  if (stats.rmsDb != null && stats.rmsDb < -35) w.push({ code: 'quiet', msg: '平均音量偏細 ' + stats.rmsDb + 'dB' });
  if (stats.silenceRatio > 0.5) w.push({ code: 'silence', msg: '靜音比例高' });
  return w;
}
function rotationDims(w, h, rotation) {
  const r = ((rotation || 0) % 360 + 360) % 360;
  return (r === 90 || r === 270) ? { w: h, h: w, rotation: r } : { w, h, rotation: r };
}

/* ---------- v1.7: batch variants / publish bundle / Cantonese / modes /
   multicam / privacy / personal recipe / faster-export research ---------- */
function safeFileStem(name) {
  const s = String(name || 'essencecut').replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-')
    .replace(/^-|-$/g, '').slice(0, 60);
  return s || 'essencecut';
}
function variantFileName(base, v, existing) {
  v = v || {};
  const ratio = String(v.ratio || '9:16').replace(':', 'x');
  const hook = v.hook ? '-' + safeFileStem(v.hook) : '';
  const stem = safeFileStem(base) + '-' + ratio + '-' + (v.quality || '1080p') +
    (v.totalSec ? '-' + Math.round(v.totalSec) + 's' : '') + hook;
  const ext = v.ext || '.mp4'; const taken = new Set(existing || []);
  let name = stem + ext, i = 2;
  while (taken.has(name)) name = stem + '-' + (i++) + ext;
  return name;
}
function batchVariantPlan(project, axes) {
  project = project || {}; axes = axes || {};
  const ratios = (axes.ratios && axes.ratios.length ? axes.ratios : [project.format || '9:16'])
    .filter(r => OUTPUT_RATIOS.includes(r));
  const qualities = (axes.qualities && axes.qualities.length ? axes.qualities : [project.quality || '1080p'])
    .filter(q => OUTPUT_QUALITIES.includes(q));
  const totals = (axes.totalSecs && axes.totalSecs.length ? axes.totalSecs : [project.targetSec || 60])
    .map(Number).filter(x => x > 0);
  const hooks = axes.hooks && axes.hooks.length ? axes.hooks : [''];
  const jobs = [], seen = new Set(), names = [];
  for (const ratio of ratios) for (const quality of qualities)
    for (const totalSec of totals) for (const hook of hooks) {
      const key = [ratio, quality, totalSec, hook].join('|');
      if (seen.has(key) || jobs.length >= 24) continue;
      seen.add(key);
      const dims = outputDims(ratio, quality);
      const fileName = variantFileName(project.title || 'essencecut',
        { ratio, quality, totalSec, hook }, names);
      names.push(fileName);
      jobs.push({ id: 'job-' + (jobs.length + 1), ratio, quality, totalSec, hook,
        dims, fileName, status: 'queued', progress: 0, error: '',
        est: estimateOutput({ ratio, quality, totalSec, fps: project.fps || 30, tier: project.tier }) });
    }
  return { jobs, capped: jobs.length >= 24,
    note: 'WebApp 逐個即時錄製（幾耐片等幾耐）；桌面 CLI 佇列真輸出，唔覆寫同名檔。' };
}
function variantQueueOps(jobs, action, id, payload) {
  const list = (jobs || []).map(j => Object.assign({}, j));
  const job = list.find(j => j.id === id);
  if (action === 'start' && job && ['queued', 'failed'].includes(job.status)) {
    job.status = 'running'; job.progress = 0; job.error = '';
  } else if (action === 'progress' && job && job.status === 'running') {
    job.progress = clamp(+((payload || {}).progress) || 0, 0, 100);
  } else if (action === 'done' && job) { job.status = 'done'; job.progress = 100; }
  else if (action === 'fail' && job) {
    job.status = 'failed'; job.error = String((payload || {}).error || 'failed');
  } else if (action === 'retry' && job && job.status === 'failed') {
    job.status = 'queued'; job.progress = 0; job.error = '';
  } else if (action === 'cancel') {
    list.forEach(j => { if (!id || j.id === id) {
      if (['queued', 'running'].includes(j.status)) j.status = 'cancelled'; } });
  } else if (action === 'reset') {
    list.forEach(j => { j.status = 'queued'; j.progress = 0; j.error = ''; });
  }
  const count = s => list.filter(j => j.status === s).length;
  return { jobs: list, progress: { total: list.length, done: count('done'),
    failed: count('failed'), running: count('running'), queued: count('queued'),
    cancelled: count('cancelled'),
    pct: list.length ? Math.round(count('done') / list.length * 100) : 0 } };
}
function chaptersFromClips(clips) {
  let t = 0; const out = [];
  (clips || []).forEach((c, i) => {
    out.push({ start: +t.toFixed(2), label: c.chapter || c.title || c.text ||
      ('精華 ' + (i + 1)), time: fmtTime(t) });
    t += clipDur(c);
  });
  return out;
}
function coverPlan(project, opts) {
  opts = opts || {}; project = project || {};
  const dims = outputDims(opts.ratio || project.format || '9:16',
    opts.quality || project.quality || '1080p');
  const safe = SAFE_AREAS[opts.safeArea || project.safeAreaPreset || 'generic'] || SAFE_AREAS.generic;
  return { dims, fileName: safeFileStem(project.title || 'essencecut') + '-cover-' +
      dims.w + 'x' + dims.h + '.png',
    title: opts.title || project.title || '精華短片',
    safeBox: { x: Math.round(dims.w * safe.left), y: Math.round(dims.h * safe.top),
      w: Math.round(dims.w * (1 - safe.left - safe.right)),
      h: Math.round(dims.h * (1 - safe.top - safe.bottom)) },
    note: '封面用最終輸出尺寸構圖，標題放安全區內；唔自動上載。' };
}
function publishBundlePlan(project, opts) {
  project = sanitizeProject(project || {}); opts = opts || {};
  const pack = publishPackPlus(project, opts.highlights || []);
  const chapters = chaptersFromClips(project.clips || []);
  const chapterText = chapters.map(c => c.time + ' ' + c.label).join('\n');
  const cues = ((project.subTracks || []).find(t => t.visible !== false) || {}).cues || [];
  const cover = coverPlan(project, opts);
  const stem = safeFileStem(project.title || 'essencecut');
  const titles = pack.titles.concat(hookVariants(
    (opts.highlights && opts.highlights[0] && opts.highlights[0].text) || project.title || '')
    .slice(0, 2).map(h => h.hook));
  const manifest = { magic: 'ESSENCECUT-PUBLISH-1', version: VERSION,
    title: project.title || '', format: project.format, quality: project.quality,
    chapters, cover, generatedLocally: true, autoUpload: false,
    note: '本機生成發布包；唔自動上載社交，唔收集密碼。發布前逐次批准。' };
  const files = [
    { name: '01-titles.txt', kind: 'text', content: titles.join('\n') },
    { name: '02-description.txt', kind: 'text',
      content: pack.description + '\n\n' + chapterText + '\n\n' + pack.hashtags },
    { name: '03-hashtags.txt', kind: 'text', content: pack.hashtags },
    { name: '04-chapters.txt', kind: 'text', content: chapterText },
    { name: '05-subtitles.srt', kind: 'text', content: cuesToSRT(cues) },
    { name: '06-subtitles.vtt', kind: 'text', content: cuesToVTT(cues) },
    { name: '07-cutlist.csv', kind: 'text', content: essenceCutList(project) },
    { name: '08-project.json', kind: 'text', content: JSON.stringify(project, null, 2) },
    { name: '09-manifest.json', kind: 'text', content: JSON.stringify(manifest, null, 2) },
    { name: '10-desktop-render.txt', kind: 'text',
      content: 'python3 desktop/essencecut.py --project 08-project.json --media-dir . --out ' +
        stem + '.mp4\n# 批量多版：--variants 9:16,16:9 --qualities 1080p,720p --out-dir publish-variants\n' },
    { name: cover.fileName, kind: 'cover', cover },
  ];
  if (opts.videoName) files.unshift({ name: opts.videoName, kind: 'video-note',
    content: '影片檔由輸出步驟產生，放入此包；WebApp 唔假裝已渲染。' });
  return { files, titles, description: pack.description, hashtags: pack.hashtags,
    chapters, cover, manifest, zipName: stem + '-publish-pack.zip' };
}
/* Cantonese oral -> written: dictionary assist, always reviewable, never
   claimed accurate. Glossary entries win over the built-in table. */
const CANTONESE_WRITTEN = [['唔係','不是'],['唔好','不要'],['唔會','不會'],['唔知','不知道'],
  ['唔使','不用'],['唔該','謝謝'],['冇乜','沒有什麼'],['冇','沒有'],['喺度','在這裡'],
  ['喺','在'],['嘅','的'],['咗','了'],['啲','些'],['咁樣','這樣'],['咁','這麼'],
  ['點解','為什麼'],['點樣','怎樣'],['邊度','哪裡'],['邊個','哪個'],['乜嘢','什麼'],
  ['乜','什麼'],['佢哋','他們'],['佢','他'],['我哋','我們'],['你哋','你們'],
  ['而家','現在'],['今日','今天'],['聽日','明天'],['琴日','昨天'],['好耐','很久'],
  ['真係','真的'],['係咪','是不是'],['係','是'],['同埋','以及'],['跟住','接著'],
  ['然後','然後'],['所以','所以'],['因為','因為'],['但係','但是'],['不過','不過'],
  ['如果','如果'],['或者','或者'],['定係','還是'],['先至','才'],['至得','才行'],
  ['畀','給'],['俾','給'],['睇','看'],['聽','聽'],['講','說'],['諗','想'],
  ['知','知道'],['識','會'],['鍾意','喜歡'],['返嚟','回來'],['出去','出去'],
  ['入嚟','進來'],['攞','拿'],['拎','拿'],['整','做'],['搞','弄'],['搵','找'],
  ['買餸','買菜'],['食飯','吃飯'],['飲水','喝水'],['瞓覺','睡覺'],['起身','起床']];
function cantoneseWritten(text, glossary) {
  let out = String(text || ''); const changes = [];
  const table = [];
  const g = glossary || {};
  const entries = Array.isArray(g) ? g.map(x => [x.from, x.to]) : Object.entries(g);
  entries.forEach(([a, b]) => { if (a && b) table.push([a, b, 'glossary']); });
  CANTONESE_WRITTEN.forEach(([a, b]) => table.push([a, b, 'dictionary']));
  table.sort((a, b) => b[0].length - a[0].length);
  const held = [];
  for (const [from, to, src] of table) {
    if (!out.includes(from)) continue;
    const count = out.split(from).length - 1;
    const token = '\uE000' + held.length + '\uE001';
    held.push(to);
    out = out.split(from).join(token);
    changes.push({ from, to, count, source: src });
  }
  held.forEach((to, i) => { out = out.split('\uE000' + i + '\uE001').join(to); });
  return { text: out, changes, needsReview: true,
    note: '口語轉書面係字典輔助，逐句覆核先用；唔保證準確。' };
}
function dualSubtitleTracks(cues, glossary) {
  const oral = (cues || []).map(c => Object.assign({}, c));
  const written = (cues || []).map(c => {
    const r = cantoneseWritten(c.text, glossary);
    return Object.assign({}, c, { id: uid('cue'), text: r.text,
      oralText: c.text, changes: r.changes, needsReview: r.changes.length > 0 });
  });
  return { oral: { id: uid('track'), lang: 'yue-oral', label: '廣東話口語',
      visible: true, cues: oral },
    written: { id: uid('track'), lang: 'zh-Hant-written', label: '書面中文',
      visible: true, cues: written },
    reviewCount: written.filter(c => c.needsReview).length };
}
function proofChecklist(cues, glossary) {
  const items = []; const g = glossary || {};
  const terms = Array.isArray(g) ? g.map(x => x.to || x.from) : Object.values(g);
  (cues || []).forEach((c, i) => {
    detectScriptureRefs(c.text).forEach(r => items.push(
      { cue: i + 1, kind: 'scripture', text: r, action: '核對經文出處同譯本' }));
    terms.filter(Boolean).forEach(term => { if (c.text.includes(term))
      items.push({ cue: i + 1, kind: 'proper-noun', text: term,
        action: '核對專有名詞/人名寫法' }); });
    const nums = c.text.match(/\d+(?:\.\d+)?%?/g) || [];
    nums.forEach(num => items.push({ cue: i + 1, kind: 'number', text: num,
      action: '核對數字/日期' }));
  });
  return { items, note: '核對清單只提示，唔代替人工校對。' };
}
function glossaryExport(glossary) {
  const g = glossary || {};
  const entries = Array.isArray(g) ? g.map(x => ({ from: x.from, to: x.to }))
    : Object.entries(g).map(([from, to]) => ({ from, to }));
  return { json: JSON.stringify({ magic: 'ESSENCECUT-GLOSSARY-1', entries }, null, 2),
    csv: 'from,to\n' + entries.map(e =>
      '"' + String(e.from).replace(/"/g, '""') + '","' +
      String(e.to).replace(/"/g, '""') + '"').join('\n') + '\n', entries };
}
function glossaryImport(text) {
  const raw = String(text || '').trim(); const out = {};
  try { const j = JSON.parse(raw);
    (j.entries || []).forEach(e => { if (e.from && e.to) out[e.from] = e.to; });
    if (Object.keys(out).length) return { ok: true, glossary: out };
  } catch (e) { /* fall through to CSV */ }
  raw.split(/\r?\n/).slice(1).forEach(line => {
    const m = /^"((?:[^"]|"")*)","((?:[^"]|"")*)"$/.exec(line.trim()) ||
      /^([^,]+),(.+)$/.exec(line.trim());
    if (m) out[m[1].replace(/""/g, '"')] = m[2].replace(/""/g, '"');
  });
  return { ok: Object.keys(out).length > 0, glossary: out };
}
const MODE_STRATEGIES = {
  general: { label: '一般', structure: ['重點', '例子', '總結'],
    signals: [['重點', 12], ['記住', 12], ['結論', 10]] },
  sermon: { label: '講道', structure: ['金句開頭', '經文背景', '重點', '生活應用', '禱告結尾'],
    signals: [['金句', 22], ['經文', 20], ['聖經', 16], ['耶穌', 14], ['恩典', 14],
      ['信心', 12], ['應用', 14], ['禱告', 12], ['阿們', 8], ['寒暄', -30], ['報告事項', -25]] },
  teaching: { label: '教學', structure: ['問題', '概念', '步驟', '例子', '練習', '總結'],
    signals: [['第一步', 20], ['步驟', 18], ['方法', 16], ['例子', 14], ['例如', 12],
      ['重點', 14], ['練習', 12], ['總結', 12], ['點解', 10], ['離題', -25]] },
  interview: { label: '訪談', structure: ['金句', '背景', '完整問答', '結語'],
    signals: [['？', 16], ['?', 16], ['我認為', 14], ['經歷', 12], ['故事', 12],
      ['最難忘', 14], ['寒暄', -30], ['重複', -15]] },
};
function modeScore(text, mode) {
  const s = MODE_STRATEGIES[mode] || MODE_STRATEGIES.general;
  const t = String(text || ''); let score = 0; const reasons = [];
  for (const [word, pts] of s.signals) if (t.includes(word)) {
    score += pts; reasons.push(s.label + '訊號「' + word + '」' + (pts > 0 ? '+' : '') + pts);
  }
  if (mode === 'interview' && /[？?]/.test(t) && t.length > 30) {
    score += 10; reasons.push('訪談：提問後有完整回答長度 +10');
  }
  if (mode === 'sermon' && detectScriptureRefs(t).length) {
    score += 18; reasons.push('講道：含經文出處 +18');
  }
  return { mode: MODE_STRATEGIES[mode] ? mode : 'general', score, reasons,
    structure: s.structure.slice() };
}
function applyModeStrategy(opts, mode) {
  const s = MODE_STRATEGIES[mode] || MODE_STRATEGIES.general;
  return Object.assign({}, opts || {}, { mode: MODE_STRATEGIES[mode] ? mode : 'general',
    structure: s.structure.slice(),
    note: '模式策略可改；評分理由會顯示，唔用 generic virality 宣稱。' });
}
function multicamSwitchPlan(sources, opts) {
  opts = opts || {};
  const list = (sources || []).filter(s => s && s.id);
  if (list.length < 2) return { ok: false, segments: [],
    note: '訊號/來源不足：需要至少兩個已對齊來源，降級手動切換。' };
  const total = Math.max(...list.map(s => +s.dur || 0), opts.totalSec || 0);
  if (!total) return { ok: false, segments: [], note: '來源時長未知，降級手動。' };
  const step = clamp(opts.stepSec || 2, 0.5, 10);
  const minHold = clamp(opts.minHoldSec || 3, step, 15);
  const raw = [];
  for (let t = 0; t < total; t += step) {
    let best = null;
    for (const s of list) {
      const sample = (s.samples || []).find(x => t >= x.t && t < x.t + step) || {};
      const audio = clamp(+sample.audio || 0, 0, 1);
      const face = clamp(+sample.face || 0, 0, 1);
      const slides = sample.slides ? 1 : 0;
      const score = audio * 0.55 + face * 0.35 + slides * 0.45;
      if (!best || score > best.score) best = { sourceId: s.id, score,
        reason: slides ? '投影片/螢幕內容保護' : audio >= face ? '音量訊號較強' : '人臉訊號較強',
        protectSlides: !!slides, fit: slides ? 'contain' : (s.fit || 'cover') };
    }
    raw.push(Object.assign({ start: +t.toFixed(2),
      end: +Math.min(total, t + step).toFixed(2) }, best));
  }
  const merged = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.sourceId === seg.sourceId && prev.protectSlides === seg.protectSlides) {
      prev.end = seg.end;
    } else if (prev && seg.end - seg.start < minHold && !seg.protectSlides &&
        prev.end - prev.start < minHold) {
      prev.end = seg.end;
    } else merged.push(Object.assign({}, seg));
  }
  merged.forEach((s, i) => { s.manualOverride = false;
    if (i) s.start = merged[i - 1].end; });
  if (merged.length) merged[merged.length - 1].end = +total.toFixed(2);
  const hasSignal = list.some(s => (s.samples || []).length);
  return { ok: hasSignal, segments: merged, totalSec: +total.toFixed(2),
    note: hasSignal ? '自動切鏡建議可逐段手動覆寫；投影片段用 contain 唔裁走內容。'
      : '冇音量/人臉訊號：只出均分建議，降級手動確認。' };
}
function privacyScan(project, opts) {
  project = project || {}; opts = opts || {};
  const findings = [];
  const text = [project.title, project.transcript,
    ...((project.clips || []).map(c => c.text || c.title || '')),
    ...((project.subTracks || []).flatMap(t => (t.cues || []).map(c => c.text)))]
    .join('\n');
  const patterns = [
    ['email', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '疑似電郵'],
    ['phone', /(?:\+?852[-\s]?)?[569]\d{3}[-\s]?\d{4}\b/g, '疑似香港電話'],
    ['hkid', /\b[A-Z]{1,2}\d{6}\(?[0-9A]\)?\b/g, '疑似身份證號碼'],
    ['card', /\b(?:\d[ -]?){13,19}\b/g, '疑似長數字/卡號'],
  ];
  for (const [kind, re, label] of patterns) {
    const hits = text.match(re) || [];
    hits.slice(0, 5).forEach(h => findings.push({ kind, label,
      sample: h.slice(0, 3) + '***', action: '輸出前遮蔽或刪除' }));
  }
  parseKeywords(opts.sensitiveWords || project.sensitiveWords).forEach(w => {
    if (text.includes(w)) findings.push({ kind: 'sensitive-word', label: '敏感字',
      sample: w, action: '確認可公開或遮蔽' });
  });
  const faces = opts.faceCount != null ? opts.faceCount : project.faceCount;
  if (faces > 0) findings.push({ kind: 'face', label: '偵測到人臉 ×' + faces,
    action: '建議模糊或確認出鏡同意；只偵測位置，唔識別身份唔存模板' });
  if (opts.plateHint) findings.push({ kind: 'plate', label: '可能有車牌',
    action: '建議模糊車牌；本工具唔自動識別車牌' });
  const licences = [];
  if (project.music && project.music.name) licences.push(
    { item: project.music.name, licence: project.music.licence || '',
      ok: !!project.music.licence });
  (project.assets || []).forEach(a => licences.push(
    { item: a.name || '素材', licence: a.licence || '', ok: !!a.licence }));
  licences.filter(l => !l.ok).forEach(l => findings.push(
    { kind: 'licence', label: '授權未記錄：' + l.item, action: '補授權來源/鳴謝' }));
  return { findings, licences,
    credits: licences.map(l => l.item + ' — ' + (l.licence || '授權未記錄')).join('\n'),
    checklist: PRIVACY_CHECKLIST.slice(),
    note: '私隱/版權檢查只作提醒，唔係法律意見。' };
}
function personalRecipeLearn(prev, project, opts) {
  prev = prev || {}; project = project || {}; opts = opts || {};
  if (opts.clear) return { cleared: true, counts: {}, suggestion: null,
    note: '個人配方已清除；只存本機，唔上傳唔追蹤。' };
  const counts = JSON.parse(JSON.stringify(prev.counts || {}));
  const bump = (group, value) => { if (value == null || value === '') return;
    counts[group] = counts[group] || {}; const k = String(value);
    counts[group][k] = (counts[group][k] || 0) + 1; };
  bump('format', project.format); bump('quality', project.quality);
  bump('targetSec', project.targetSec); bump('styleId', project.styleId);
  bump('mode', project.mode || project.genre); bump('transition', project.transition);
  const sub = (project.subTracks || [])[0];
  if (sub && sub.style) bump('subSize', sub.style.size);
  parseKeywords(project.keep || (project.essence && project.essence.must))
    .forEach(k => bump('mustCategory', k));
  const top = group => { const e = Object.entries(counts[group] || {})
      .sort((a, b) => b[1] - a[1])[0]; return e ? e[0] : null; };
  const suggestion = {};
  ['format', 'quality', 'styleId', 'mode', 'transition'].forEach(g => {
    if (top(g)) suggestion[g] = top(g); });
  if (top('targetSec')) suggestion.targetSec = +top('targetSec');
  if (top('subSize')) suggestion.subSize = +top('subSize');
  suggestion.mustCategories = Object.entries(counts.mustCategory || {})
    .sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]);
  return { counts, suggestion,
    note: '建議套用可拒絕/清除；只存本機，匯出剔 Key。' };
}
function personalRecipeExport(recipe) {
  return JSON.stringify(sanitizeProject({ magic: 'ESSENCECUT-PERSONAL-1',
    counts: (recipe || {}).counts || {}, suggestion: (recipe || {}).suggestion || null }),
    null, 2);
}
function personalRecipeImport(text) {
  try { const j = JSON.parse(text);
    if (j.magic !== 'ESSENCECUT-PERSONAL-1') return { ok: false };
    return { ok: true, recipe: sanitizeProject(j) };
  } catch (e) { return { ok: false }; }
}
function fasterExportResearch(env) {
  env = env || {};
  return { checked: '2026-12-20',
    webcodecs: { available: !!env.videoEncoder, audio: !!env.audioEncoder,
      verdict: 'VideoEncoder 支援廣但唔包容器 muxer，音訊編碼各瀏覽器不一；' +
        '要加 muxer 依賴同逐裝置 isConfigSupported 先可承諾快過即時。' },
    ffmpegWasm: { crossOriginIsolated: !!env.crossOriginIsolated,
      verdict: 'core 約31MB、多執行緒要 COOP/COEP（GitHub Pages 設唔到），' +
        'wrapper MIT 但 core 跟 FFmpeg/外部庫授權，2GB WASM 上限。' },
    desktopQueue: { verdict: '已實作：桌面 CLI --variants 佇列真輸出，' +
      '逐個進度/失敗繼續/唔覆寫，係而家最可靠快過即時路徑。' },
    recommendation: 'desktop-queue-first',
    note: 'WebApp 保留即時錄製誠實標示；唔扮 WebCodecs/ffmpeg.wasm 已做到。' };
}

/* ===== v1.8 B-roll / music / series / feedback / comments / accessibility / brand / evaluation ===== */
function v18Keywords(text, must) {
  const words = [];
  parseKeywords(must).forEach(k => words.push(k));
  const dict = [['信心','faith hope light'],['恩典','grace light hands'],['禱告','prayer hands'],
    ['敬拜','worship music'],['學習','learning desk'],['步驟','step by step demonstration'],
    ['故事','story journey'],['家庭','family home'],['城市','hong kong city street'],
    ['自然','nature sunlight'],['工作','workplace teamwork'],['健康','healthy lifestyle'],
    ['金句','open book light'],['盼望','sunrise hope'],['愛','kindness helping hands']];
  dict.forEach(([zh,en])=>{ if(String(text||'').includes(zh)) words.push(en); });
  if(!words.length) words.push(String(text||'').replace(/[，。！？、\s]/g,' ').trim().slice(0,24)||'natural light people');
  return [...new Set(words)].slice(0,5);
}
function brollPlan(segments, cues, opts) {
  opts=opts||{}; const list=(segments&&segments.length?segments:(cues||[]).map(c=>({start:c.start,end:c.end,text:c.text})));
  let offset=0; const items=list.slice(0,opts.maxItems||12).map((s,i)=>{
    const dur=Math.max(1,(s.end||0)-(s.start||0)); const start=+(offset+Math.min(1,dur*0.2)).toFixed(2);
    const insertDur=+clamp(opts.durSec||Math.min(4,dur*0.6),1,15).toFixed(2);
    const keywords=v18Keywords(s.text||s.chapter||'',opts.must);
    const item={id:uid('broll'),segmentIndex:i,start,end:+(start+insertDur).toFixed(2),dur:insertDur,
      keyword:keywords[0],keywords,reason:'配合呢段內容「'+String(s.text||'').slice(0,36)+'」',
      position:opts.position||'pip',opacity:clamp(opts.opacity==null?0.92:opts.opacity,0.1,1),
      scale:clamp(opts.scale||0.42,0.15,1),assetName:'',source:'local-card',licence:'',
      licenceOk:false,guide:stockSearchGuide(keywords[0])};
    offset+=dur; return item;
  });
  return {items,note:'建議唔等於已取得授權；自己上載或用自己免費 Key 搜尋，逐條記錄授權。冇素材用本機圖卡。'};
}
function applyBroll(project,item,asset) {
  const p=JSON.parse(JSON.stringify(project||{})); p.broll=p.broll||[];
  const next=Object.assign({},item||{},{id:(item&&item.id)||uid('broll')});
  if(asset){ next.assetName=asset.name||''; next.mediaId=asset.mediaId||asset.id||'';
    next.source=asset.source||'user-upload'; next.licence=asset.licence||'';
    next.licenceOk=!!asset.licence; }
  next.start=+clamp(next.start||0,0,86400).toFixed(2);
  next.dur=+clamp(next.dur||3,0.5,60).toFixed(2); next.end=+(next.start+next.dur).toFixed(2);
  next.opacity=clamp(next.opacity==null?0.92:next.opacity,0.1,1);
  next.scale=clamp(next.scale||0.42,0.15,1);
  next.speed=clamp(+next.speed||1,0.25,4);
  next.sourceIn=Math.max(0,+next.sourceIn||0);
  next.muted=next.muted!==false;
  if(!['full','pip','side'].includes(next.position)) next.position='pip';
  const ix=p.broll.findIndex(x=>x.id===next.id);
  if(ix>=0)p.broll[ix]=next; else p.broll.push(next);
  p.assets=p.assets||[];
  if(next.assetName){const ex=p.assets.find(a=>a.name===next.assetName);
    if(ex){ex.source=next.source;ex.licence=next.licence;}
    else p.assets.push({name:next.assetName,source:next.source,licence:next.licence,kind:'broll'});}
  return {project:p,item:next,warning:next.assetName&&!next.licence?'素材授權未記錄，輸出前補返':'',};
}
function musicPlan(project,opts) {
  opts=opts||{}; project=project||{};
  const text=[project.title,project.transcript,project.mode].join(' ');
  const mood=opts.mood||(/講道|sermon|敬拜|禱告/.test(text)?'warm-worship':
    /教學|teaching|步驟/.test(text)?'light-focus':/訪談|interview|故事/.test(text)?'gentle-story':'bright-share');
  const bpm={ 'warm-worship':72,'light-focus':96,'gentle-story':80,'bright-share':112 }[mood]||90;
  const beats=(opts.beats||[]).map(b=>typeof b==='number'?b:b.t).filter(Number.isFinite);
  const cuts=(project.clips||[]).reduce((a,c)=>{const last=a.length?a[a.length-1]:0;a.push(+(last+clipDur(c)).toFixed(2));return a;},[]);
  const snapRows=beats.length?snapCutsToBeats(cuts.slice(0,-1),beats,{tolerance:opts.tolerance||0.35}):cuts.slice(0,-1).map(c=>({from:c,to:c,shift:0,snapped:false})); const snapped={cuts:snapRows.map(x=>x.to),shifts:snapRows};
  const sfx=[]; const cues=((project.subTracks||[])[0]||{}).cues||[];
  cues.forEach(c=>{ if(/金句|重點|記住/.test(c.text))sfx.push({t:+c.start.toFixed(2),label:'重點提示音',name:''});
    if(/[？?]/.test(c.text))sfx.push({t:+c.start.toFixed(2),label:'問題停頓',name:''}); });
  return {mood,bpmTarget:bpm,searchKeywords:[mood.replace('-',' '),bpm+' bpm','instrumental no vocals'],
    beatCuts:snapped.cuts,beatShifts:snapped.shifts||[],
    loopCrossfade:clamp(opts.loopCrossfade==null?1.5:opts.loopCrossfade,0,10),
    trimStart:Math.max(0,+(project.music&&project.music.trimStart)||0),
    duck:!(project.music&&project.music.duck===false),sfxMarks:sfx.slice(0,20),
    licence:(project.music&&project.music.licence)||'',
    note:'只建議情緒/速度，唔內置未授權音樂；用自己有權音樂並記錄授權。節拍係估計，可手動移。'};
}
function seriesPlanV18(project,opts) {
  opts=opts||{}; project=project||{};
  const clips=project.clips||[]; const total=timelineDur(clips)||opts.totalSec||0;
  const count=clamp(Math.round(opts.episodes||project.episodes||Math.max(1,Math.round(total/(opts.perSec||60)))),1,30);
  const per=total?total/count:(opts.perSec||60); let acc=0;
  const episodes=Array.from({length:count},(_,i)=>{
    const start=+(i*per).toFixed(2),end=+((i+1)*per).toFixed(2);
    const chapter=(clips.find(c=>{const d=clipDur(c);const hit=acc+d>start;acc+=d;return hit;})||{}).chapter;
    acc=0;
    return {ep:i+1,title:(project.title||'精華')+' 第'+(i+1)+'集',start,end,estSec:+(end-start).toFixed(2),
      recap:i?'上集回顧：'+(chapter||'重點重溫'):'',next:i<count-1?'下集預告：繼續睇落去':'完結感謝',
      pack:publishPackChecklist({ep:i+1})};
  });
  const schedule=schedulePlan(episodes,{startDate:opts.startDate,time:opts.time,intervalDays:opts.intervalDays});
  return {episodes,schedule,ics:scheduleICS(schedule),
    note:'分集同排程只係草稿，唔自動公開上載；逐集逐次批准。'};
}
function parsePerfFeedback(text) {
  const base=parsePerfCSV(text); if(!base.ok)return base;
  const rows=String(text||'').replace(/\r/g,'').split('\n').filter(x=>x.trim());
  const head=rows[0].toLowerCase().split(',');
  const ci=head.findIndex(h=>/完成|completion|retention/.test(h));
  const hi=head.findIndex(h=>/開頭|开头|hook|variant|版本/.test(h));
  base.records.forEach((r,i)=>{ const cells=rows[i+1].split(',');
    r.completion=ci>=0?parseFloat(String(cells[ci]).replace('%',''))||0:0;
    if(r.completion>1)r.completion/=100;
    if(hi>=0&&cells[hi])r.hook=cells[hi].trim(); });
  return base;
}
function perfFeedback(records,opts) {
  opts=opts||{}; const recs=(records||[]).filter(r=>(+r.views||0)>0);
  if(recs.length<2)return {ok:false,records:recs,note:'樣本太細：至少兩條有觀看數據先分析；本機處理，唔保證爆紅。',advice:[]};
  const groups={}; recs.forEach(r=>{const k=r.hook||'未標';(groups[k]=groups[k]||[]).push(r);});
  const hooks=Object.entries(groups).map(([k,rs])=>({hook:k,n:rs.length,
    avgViews:Math.round(rs.reduce((a,r)=>a+(+r.views||0),0)/rs.length),
    avgCompletion:+(rs.reduce((a,r)=>a+(+r.completion||0),0)/rs.length).toFixed(3),
    avgEngagement:+(rs.reduce((a,r)=>a+((+r.likes||0)+(+r.comments||0))/Math.max(1,+r.views||1),0)/rs.length).toFixed(4)}))
    .sort((a,b)=>(b.avgCompletion-a.avgCompletion)||(b.avgViews-a.avgViews));
  const best=hooks[0];
  return {ok:true,hooks,best,smallSample:recs.length<10,
    advice:['A/B 開頭「'+best.hook+'」完成率暫時最高（'+Math.round(best.avgCompletion*100)+'%）；樣本'+recs.length+'條，唔保證爆紅。'],
    recipeSuggestion:{hook:best.hook,requiresConfirm:true,note:'套用個人配方前要用戶確認。'},
    note:'只用本機手動/CSV 數據，唔上傳。'};
}
function commentOps(comments,action,payload) {
  payload=payload||{}; let list=(comments||[]).map(c=>Object.assign({},c));
  if(action==='add')list.push({id:uid('comment'),t:+clamp(payload.t||0,0,86400).toFixed(2),
    target:payload.target||'timeline',targetId:payload.targetId||'',author:String(payload.author||'我').slice(0,40),
    text:String(payload.text||'').slice(0,1000),resolved:false,at:payload.at||null});
  else if(action==='resolve')list=list.map(c=>c.id===payload.id?Object.assign({},c,{resolved:!c.resolved}):c);
  else if(action==='delete')list=list.filter(c=>c.id!==payload.id);
  return list.sort((a,b)=>a.t-b.t);
}
function commentsExport(project) {
  return JSON.stringify(sanitizeProject({magic:'ESSENCECUT-COMMENTS-1',version:VERSION,
    title:(project||{}).title||'',comments:(project||{}).comments||[],
    handover:((project||{}).comments||[]).filter(c=>!c.resolved).map(c=>fmtTime(c.t)+' '+c.text)}),null,2);
}
function commentsImport(text) {
  try{const j=JSON.parse(text); if(j.magic!=='ESSENCECUT-COMMENTS-1')return {ok:false,comments:[]};
    return {ok:true,comments:sanitizeProject(j.comments||[])};}catch(e){return {ok:false,comments:[]};}
}
function versionCompare(a,b) {
  a=a||{};b=b||{}; const changes=[];
  const clipKey=c=>[c.name||c.source||'',c.in,c.out,c.speed||1].join('|');
  const ca=(a.clips||[]).map(clipKey),cb=(b.clips||[]).map(clipKey);
  if(ca.join('\n')!==cb.join('\n'))changes.push({kind:'clips',label:'片段/次序/trim 有變',from:ca.length,to:cb.length});
  const cueText=p=>((p.subTracks||[]).flatMap(t=>(t.cues||[]).map(c=>c.start+'-'+c.end+' '+c.text))).join('\n');
  if(cueText(a)!==cueText(b))changes.push({kind:'subtitles',label:'字幕內容/時間有變'});
  ['title','format','quality','targetSec','transition','fit','mode','titleCard','endCard','watermark'].forEach(k=>{
    if(String(a[k]||'')!==String(b[k]||''))changes.push({kind:'setting',label:k+'：'+(a[k]||'—')+' → '+(b[k]||'—')});});
  if(JSON.stringify(a.broll||[])!==JSON.stringify(b.broll||[]))changes.push({kind:'broll',label:'B-roll 有變'});
  if(JSON.stringify(a.brandKit||{})!==JSON.stringify(b.brandKit||{}))changes.push({kind:'brand',label:'品牌套件有變'});
  return {changes,summary:changes.length?changes.map(c=>c.label):['無明顯分別'],
    handoverChecklist:['項目 JSON（剔 Key）','原片/音樂/B-roll 重新連接清單','未解決批註','字幕 SRT/VTT','授權紀錄','輸出規格同發布批准']};
}
function audioDescription(project,opts) {
  opts=opts||{}; project=project||{};
  const cues=((project.subTracks||[]).find(t=>t.visible!==false)||{}).cues||[];
  let acc=0; const clipCues=(project.clips||[]).map((c,i)=>{const d=clipDur(c);
    const item={id:uid('ad'),start:+acc.toFixed(2),end:+(acc+d).toFixed(2),
      text:'畫面：'+(c.title||c.chapter||c.text||c.name||('片段 '+(i+1)))+'。'};acc+=d;return item;});
  const merged=clipCues.map(c=>{const spoken=cues.filter(x=>x.start<c.end&&x.end>c.start).map(x=>x.text).join(' ');
    return Object.assign({},c,{spoken,needsReview:true});});
  return {cues:merged,srt:cuesToSRT(merged),
    note:'口述影像稿由片段標題/字幕生成草稿，要人工覆核；唔扮自動理解全部畫面。'};
}
function accessibilityPreset(id) {
  const presets={
    standard:{id:'standard',label:'標準',transition:'fade',subSize:44,contrast:false,reduceMotion:false},
    'low-stimulus':{id:'low-stimulus',label:'低刺激/減少動畫',transition:'none',subSize:52,contrast:true,reduceMotion:true},
    'large-caption':{id:'large-caption',label:'大字高對比字幕',transition:'fade',subSize:64,contrast:true,reduceMotion:false},
    elder:{id:'elder',label:'長者大字',transition:'none',subSize:68,contrast:true,reduceMotion:true}};
  return Object.assign({},presets[id]||presets.standard);
}
function applyAccessibilityPreset(project,id) {
  const p=JSON.parse(JSON.stringify(project||{})); const preset=accessibilityPreset(id);
  p.accessibility=Object.assign({},p.accessibility||{},{preset:preset.id,reduceMotion:preset.reduceMotion});
  p.transition=preset.transition;
  (p.subTracks||[]).forEach(tr=>{tr.style=Object.assign({},tr.style||{},{size:preset.subSize,
    color:'#ffffff',bg:preset.contrast?'rgba(0,0,0,.88)':'rgba(0,0,0,.55)',outline:'#000000'});});
  return {project:p,preset,signLanguage:{reserved:true,note:'手語畫面只預留位置，唔係真手語翻譯；真人手語要另外錄製/聘請。'}};
}
const BRAND_PRESETS=[
 {id:'church-warm',name:'教會暖光（原創）',kind:'church',color:'#0b5d4e',accent:'#f59e0b',fontScale:1,titleCard:'',endCard:'多謝收看',watermark:''},
 {id:'org-clear',name:'機構清晰（原創）',kind:'organisation',color:'#164e7a',accent:'#38bdf8',fontScale:1,titleCard:'',endCard:'',watermark:''},
 {id:'personal-simple',name:'個人簡潔（原創）',kind:'personal',color:'#111827',accent:'#facc15',fontScale:1,titleCard:'',endCard:'',watermark:''}];
function brandKitSanitize(kit) {
  kit=kit||{}; const color=(v,fb)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:(fb||'#0b5d4e');
  return {id:String(kit.id||uid('brand')).replace(/[^A-Za-z0-9_-]/g,''),name:String(kit.name||'我的品牌').slice(0,60),
    kind:['church','organisation','personal'].includes(kit.kind)?kit.kind:'personal',
    logoName:String(kit.logoName||'').slice(0,120),
    logoPos:['top-left','top-right','bottom-left','bottom-right'].includes(kit.logoPos)?kit.logoPos:'top-right',
    logoScale:clamp(+kit.logoScale||0.16,0.06,0.4),
    logoOpacity:clamp(kit.logoOpacity==null?0.92:+kit.logoOpacity,0.1,1),
    color:color(kit.color),accent:color(kit.accent,'#f59e0b'),
    fontScale:clamp(+kit.fontScale||1,0.7,1.6),titleCard:String(kit.titleCard||'').slice(0,120),
    endCard:String(kit.endCard||'').slice(0,120),watermark:String(kit.watermark||'').slice(0,60),
    subSize:clamp(+kit.subSize||48,28,84)};
}
function applyBrandKitV18(project,kit) {
  const p=JSON.parse(JSON.stringify(project||{})); const clean=brandKitSanitize(kit);
  p.brandKit=clean; if(clean.titleCard)p.titleCard=clean.titleCard;
  if(clean.endCard)p.endCard=clean.endCard; if(clean.watermark)p.watermark=clean.watermark;
  (p.subTracks||[]).forEach(tr=>{tr.style=Object.assign({},tr.style||{},{size:Math.round(clean.subSize*clean.fontScale)});});
  return {project:p,kit:clean};
}
function brandKitExport(kit){return JSON.stringify({magic:'ESSENCECUT-BRAND-1',kit:brandKitSanitize(kit)},null,2);}
function brandKitImport(text){try{const j=JSON.parse(text);
  if(j.magic!=='ESSENCECUT-BRAND-1')return {ok:false};return {ok:true,kit:brandKitSanitize(j.kit)};}
  catch(e){return {ok:false};}}
function evaluationReport(input) {
  input=input||{}; const hits=clamp(+input.hits||0,0,10000),total=Math.max(0,+input.total||0);
  const subErrors=Math.max(0,+input.subtitleErrors||0),cueTotal=Math.max(0,+input.cueTotal||0);
  const hitRate=total?+(hits/total).toFixed(3):0;
  const subAccuracy=cueTotal?+clamp(1-subErrors/cueTotal,0,1).toFixed(3):null;
  const suggestions=[];
  if(total&&hitRate<0.6)suggestions.push('精華命中偏低：加必有字/逐字稿，檢查模式策略。');
  if(subAccuracy!=null&&subAccuracy<0.9)suggestions.push('字幕錯誤偏多：補詞彙表同專名核對。');
  if((+input.exportSec||0)>300)suggestions.push('輸出慢：長片用桌面佇列或降解像度試片。');
  if(!suggestions.length)suggestions.push('今次樣本表現可接受，保留配方再試另一條片。');
  const report={title:input.title||'真樣本評估',hitRate,subtitleAccuracy:subAccuracy,
    exportSec:+input.exportSec||0,device:input.device||'',notes:String(input.notes||'').slice(0,2000),
    suggestions,localOnly:true};
  report.markdown='# '+report.title+'\n\n- 精華命中：'+hits+'/'+total+'（'+Math.round(hitRate*100)+'%）\n'+
    '- 字幕準確估計：'+(subAccuracy==null?'未填':Math.round(subAccuracy*100)+'%')+'\n'+
    '- 輸出時間：'+report.exportSec+' 秒\n- 裝置：'+report.device+'\n\n## 下一輪建議\n'+
    suggestions.map(s=>'- '+s).join('\n')+'\n\n備註：'+report.notes+'\n\n只存本機，唔上傳。\n';
  return report;
}

/* ===== v1.9 logo embed / true music loop / B-roll sync / subtitle review /
   audio repair / auto reframe / quote cards / platform check / snapshots / proxy ===== */
function logoOverlayPlan(kit, dims) {
  const clean = brandKitSanitize(kit || {});
  const w = Math.max(160, (dims && dims.w) || 1080), h = Math.max(160, (dims && dims.h) || 1920);
  const margin = Math.round(Math.min(w, h) * 0.04);
  const logoW = Math.round(clamp(clean.logoScale, 0.06, 0.4) * w / 2) * 2;
  const pos = clean.logoPos;
  const x = pos.endsWith('left') ? margin : w - logoW - margin;
  const y = pos.startsWith('top') ? margin : h - logoW - Math.round(h * 0.14);
  return { logoName: clean.logoName, pos, x, y: Math.max(margin, y), w: logoW,
    opacity: clean.logoOpacity, margin, safe: x >= margin && x + logoW <= w - margin,
    note: clean.logoName ? '標誌真嵌入預覽同桌面渲染；桌面要將標誌檔放喺 media-dir。'
      : '未揀標誌檔：揀咗先會嵌入，唔扮有標誌。' };
}
function findLoopPoint(energies, opts) {
  opts = opts || {};
  const pts = (energies || []).map((e, i) => typeof e === 'number'
    ? { t: i * (opts.stepSec || 0.1), rms: e } : { t: +e.t || 0, rms: +e.rms || 0 })
    .filter(p => p.t >= (opts.minSec || 4)).sort((a, b) => a.t - b.t);
  if (!pts.length) return { ok: false, loopSec: 0, note: '未有音樂能量數據：先分析音樂或手動填 loop 秒數。' };
  const bpm = +opts.bpm || 0, beat = bpm ? 60 / bpm : 0;
  let best = null;
  pts.forEach(p => {
    const beatPenalty = beat ? Math.abs(p.t / beat - Math.round(p.t / beat)) * 0.05 : 0;
    const score = p.rms + beatPenalty + (opts.preferSec ? Math.abs(p.t - opts.preferSec) * 0.002 : 0);
    if (!best || score < best.score) best = { t: p.t, rms: p.rms, score };
  });
  return { ok: true, loopSec: +best.t.toFixed(2), rms: +best.rms.toFixed(4),
    beatAligned: beat ? Math.abs(best.t / beat - Math.round(best.t / beat)) < 0.15 : false,
    note: '揀低能量' + (beat ? '兼近節拍' : '') + '位置做 loop 點；真 crossfade 喺每個 loop 點交叉淡化，唔係只淡頭尾。' };
}
function musicLoopPlan(music, totalSec, energies) {
  music = music || {};
  const xfade = clamp(music.loopCrossfade == null ? 1.5 : +music.loopCrossfade, 0, 10);
  let loopSec = +music.loopSec || 0, found = null;
  if (!loopSec && energies && energies.length) {
    found = findLoopPoint(energies, { bpm: music.bpmTarget, preferSec: music.loopPreferSec });
    if (found.ok) loopSec = found.loopSec;
  }
  const total = Math.max(0, +totalSec || 0);
  const step = loopSec > xfade ? loopSec - xfade : 0;
  const repeats = step && total > loopSec ? Math.min(24, Math.ceil((total - loopSec) / step) + 1) : 1;
  return { loopSec: +loopSec.toFixed(2), crossfade: xfade, repeats,
    boundaries: step ? Array.from({ length: repeats - 1 }, (_, i) => +(loopSec + i * step - xfade).toFixed(2)) : [],
    found, note: loopSec ? '桌面 acrossfade 真交叉；預覽喺 loop 邊界同步壓低音量。'
      : '未定 loop 點：分析音樂能量或手動填 loop 秒數，先有真交叉淡化。' };
}
function brollSyncCheck(item, asset, totalSec) {
  item = item || {}; asset = asset || {};
  const issues = [];
  const start = +item.start || 0, dur = +item.dur || 0, speed = clamp(+item.speed || 1, 0.25, 4);
  const sourceIn = Math.max(0, +item.sourceIn || 0);
  const need = sourceIn + dur * speed;
  if (dur <= 0) issues.push('B-roll 時長要大過 0');
  if (totalSec && start + dur > totalSec + 0.05) issues.push('B-roll 超出 Timeline 結尾');
  if (asset.dur && need > asset.dur + 0.05)
    issues.push('素材唔夠長：需要 ' + need.toFixed(1) + ' 秒，素材只有 ' + (+asset.dur).toFixed(1) + ' 秒（調細速度/時長或換素材）');
  if (!['full', 'pip', 'side'].includes(item.position || 'pip')) issues.push('位置要係 full/pip/side');
  if (item.opacity != null && (item.opacity < 0.1 || item.opacity > 1)) issues.push('透明度要喺 10%–100%');
  return { ok: !issues.length, issues, start: +start.toFixed(2), end: +(start + dur).toFixed(2),
    dur: +dur.toFixed(2), speed, sourceIn, sourceNeedSec: +need.toFixed(2),
    muted: item.muted !== false, position: item.position || 'pip',
    note: 'B-roll 預設靜音唔搶人聲；起止/速度/畫中畫逐段核對，桌面 trim+setpts 同步。' };
}
function subtitleReview(cues, opts) {
  opts = opts || {};
  const glossary = opts.glossary || {};
  const terms = Array.isArray(glossary) ? glossary.map(x => x.to || x.from).filter(Boolean)
    : Object.values(glossary).filter(Boolean);
  const locked = (opts.lockedTerms || terms).filter(Boolean);
  const rows = (cues || []).map((c, i) => {
    const flags = [];
    if (c.confidence != null && +c.confidence < (opts.confidenceFloor || 0.75))
      flags.push({ kind: 'low-confidence', text: Math.round(+c.confidence * 100) + '%', action: '信心低，聽返原聲覆核' });
    detectScriptureRefs(c.text).forEach(r => flags.push({ kind: 'scripture', text: r.ref || r, action: '核對經文出處同譯本，唔自動改經文原話' }));
    terms.forEach(term => { if (String(c.text).includes(term))
      flags.push({ kind: 'proper-noun', text: term, action: '核對專名/人名寫法（詞彙鎖定）' }); });
    (String(c.text).match(/\d+(?:[.,]\d+)?%?|\d{4}年|\d{1,2}月\d{1,2}日/g) || [])
      .forEach(num => flags.push({ kind: 'number', text: num, action: '核對數字/日期' }));
    if ((c.end - c.start) > 0 && String(c.text).length / (c.end - c.start) > 18)
      flags.push({ kind: 'too-fast', text: '', action: '字幕太密，考慮拆句' });
    return { index: i, start: c.start, end: c.end, text: c.text, flags,
      reviewed: !!c.reviewed, needsReview: flags.length > 0 && !c.reviewed };
  });
  const flagged = rows.filter(r => r.flags.length).length;
  const reviewed = rows.filter(r => r.reviewed).length;
  return { rows, total: rows.length, flagged, reviewed,
    completion: rows.length ? +(reviewed / rows.length).toFixed(3) : 1,
    lockedTerms: locked,
    note: '逐句標記只提示覆核；經文同鎖定詞彙唔自動改，要人手確認。' };
}
function findReplaceCues(cues, find, replace, opts) {
  opts = opts || {};
  const locked = (opts.lockedTerms || []).filter(Boolean);
  if (!find) return { cues: cues || [], changed: 0, skippedLocked: 0 };
  let changed = 0, skippedLocked = 0;
  const out = (cues || []).map(c => {
    if (!String(c.text).includes(find)) return c;
    const scripture = detectScriptureRefs(c.text).length > 0;
    if ((scripture && !opts.allowScripture) || locked.some(t => t.includes(find) || find.includes(t))) {
      skippedLocked++; return c;
    }
    changed++;
    return Object.assign({}, c, { text: String(c.text).split(find).join(replace || '') });
  });
  return { cues: out, changed, skippedLocked,
    note: skippedLocked ? '有 ' + skippedLocked + ' 句因經文/鎖定詞彙跳過，逐句人手覆核。' : '批量取代完成，覆核完成率要重新計。' };
}
function reviewCompareRows(tracks) {
  const list = (tracks || []).filter(t => t && t.cues);
  const n = Math.max(0, ...list.map(t => t.cues.length));
  return Array.from({ length: n }, (_, i) => ({
    index: i,
    cells: list.map(t => ({ lang: t.lang || t.name || '', text: (t.cues[i] || {}).text || '',
      start: (t.cues[i] || {}).start, reviewed: !!(t.cues[i] || {}).reviewed })) }));
}
const AUDIO_REPAIR_PRESETS = {
  gentle: { id: 'gentle', label: '溫和（高通+響度）', highpass: 70, denoise: 0, dereverb: false, limiter: true, loudnormI: -16 },
  noisy: { id: 'noisy', label: '底噪（降噪+壓限）', highpass: 90, denoise: -25, dereverb: false, limiter: true, loudnormI: -16 },
  room: { id: 'room', label: '回音房（去混響風格）', highpass: 90, denoise: -20, dereverb: true, limiter: true, loudnormI: -16 },
  broadcast: { id: 'broadcast', label: '廣播響度 -23 LUFS', highpass: 70, denoise: 0, dereverb: false, limiter: true, loudnormI: -23 },
  social: { id: 'social', label: '社交響度 -14 LUFS', highpass: 70, denoise: 0, dereverb: false, limiter: true, loudnormI: -14 } };
function audioRepairV19(stats, presetId) {
  stats = stats || {};
  const preset = AUDIO_REPAIR_PRESETS[presetId] || AUDIO_REPAIR_PRESETS.gentle;
  const issues = [];
  if (stats.peakDb != null && +stats.peakDb > -1) issues.push({ kind: 'clipping', text: '峰值 ' + stats.peakDb + ' dB 近爆音，壓限+降響度目標' });
  if (stats.noiseDb != null && +stats.noiseDb > -45) issues.push({ kind: 'noise', text: '底噪約 ' + stats.noiseDb + ' dB，建議降噪 preset' });
  if (stats.reverbScore != null && +stats.reverbScore > 0.6) issues.push({ kind: 'reverb', text: '回音感偏高，建議去混響風格 preset（唔係真 AI 去混響）' });
  if (stats.loudnessLufs != null && Math.abs(+stats.loudnessLufs - preset.loudnormI) > 3)
    issues.push({ kind: 'loudness', text: '響度 ' + stats.loudnessLufs + ' LUFS，目標 ' + preset.loudnormI + ' LUFS' });
  const chain = ['highpass=f=' + preset.highpass];
  if (preset.denoise) chain.push('afftdn=nf=' + preset.denoise);
  if (preset.dereverb) chain.push('acompressor=threshold=-18dB:ratio=2:attack=5:release=120');
  if (preset.limiter) chain.push('alimiter=limit=0.89');
  chain.push('loudnorm=I=' + preset.loudnormI + ':TP=-1.5:LRA=11');
  return { preset, issues, ffmpegChain: chain.join(','),
    ab: { before: '原聲', after: preset.label, note: '修復前後 A/B 要聽真片確認，數字只係建議。' },
    note: '桌面 FFmpeg 真修復鏈；WebApp 只存設定同預覽提示，唔扮 AI 修復。' };
}
function autoReframePlan(clip, opts) {
  clip = clip || {}; opts = opts || {};
  const dur = Math.max(0.5, clipDur(clip) || +opts.durSec || 5);
  const isSlides = !!(clip.slides || clip.kind === 'slides' || /投影片|slides|screen/i.test(clip.name || clip.title || ''));
  const focus = clip.focus || opts.focus || null;
  const reduce = !!(opts.reduceMotion || opts.sen);
  if (isSlides) return { mode: 'slides-protect', fit: 'contain', keyframes: [{ t: 0, zoom: 1, x: 0.5, y: 0.5 }, { t: dur, zoom: 1, x: 0.5, y: 0.5 }],
    note: '投影片/螢幕內容保護：contain 唔裁走，唔推近。' };
  if (reduce) return { mode: 'static', fit: clip.fit || 'cover',
    keyframes: [{ t: 0, zoom: 1, x: focus ? focus.x : 0.5, y: focus ? focus.y : 0.5 },
      { t: dur, zoom: 1, x: focus ? focus.x : 0.5, y: focus ? focus.y : 0.5 }],
    note: '減少動畫：靜態構圖替代推近。' };
  const from = clamp(+opts.zoomFrom || 1, 1, 1.6), to = clamp(+opts.zoomTo || 1.12, 1, 1.8);
  const fx = clamp(focus ? +focus.x : 0.5, 0.15, 0.85), fy = clamp(focus ? +focus.y : 0.42, 0.15, 0.85);
  return { mode: focus ? 'subject-push' : 'manual-focus-push', fit: clip.fit || 'cover',
    keyframes: [{ t: 0, zoom: from, x: fx, y: fy }, { t: +dur.toFixed(2), zoom: to, x: fx, y: fy }],
    detected: !!focus,
    note: focus ? '按主體/人臉焦點安全推近，逐段關鍵幀可改。' : '偵測唔到主體：用手動焦點推近，唔扮已偵測。' };
}
function reframeAt(plan, t) {
  const kfs = (plan && plan.keyframes) || [{ t: 0, zoom: 1, x: 0.5, y: 0.5 }];
  if (t <= kfs[0].t) return Object.assign({}, kfs[0]);
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return Object.assign({}, last);
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.t && t <= b.t) { const p = (t - a.t) / Math.max(0.01, b.t - a.t);
      return { t, zoom: +(a.zoom + (b.zoom - a.zoom) * p).toFixed(3),
        x: +(a.x + (b.x - a.x) * p).toFixed(3), y: +(a.y + (b.y - a.y) * p).toFixed(3) }; }
  }
  return Object.assign({}, last);
}
function quoteTextFit(text, w, h) {
  const s = String(text || '').trim();
  const maxW = w * 0.84, maxH = h * 0.62;
  let font = Math.round(Math.min(w, h) * 0.085);
  const charW = f => f * 1.02;
  while (font > 24) {
    const perLine = Math.max(4, Math.floor(maxW / charW(font)));
    const lines = Math.ceil(Math.max(1, s.length) / perLine);
    if (lines * font * 1.35 <= maxH) break;
    font -= 4;
  }
  const perLine = Math.max(4, Math.floor(maxW / charW(font)));
  const lines = wrapQuote(s, perLine);
  return { fontSize: font, perLine, lines,
    fits: lines.length * font * 1.35 <= maxH && lines.every(l => l.length * charW(font) <= maxW + font),
    note: '文字自動縮放檢查：唔溢出先出卡；太長會縮細，仍唔得要人手刪減。' };
}
function quoteCardsV19(segments, brand, opts) {
  opts = opts || {};
  const sizes = opts.sizes || [{ ratio: '9:16', w: 1080, h: 1920 },
    { ratio: '1:1', w: 1080, h: 1080 }, { ratio: '16:9', w: 1920, h: 1080 }];
  const kit = brandKitSanitize(brand || {});
  const cards = [];
  (segments || []).filter(Boolean).slice(0, opts.maxCards || 12).forEach((seg, i) => {
    const text = String(seg.text || seg.quote || seg.title || seg).trim();
    if (!text) return;
    const refs = detectScriptureRefs(text);
    const ref = seg.ref || (refs[0] && (refs[0].ref || refs[0])) || '';
    sizes.forEach(sz => {
      const fit = quoteTextFit(text, sz.w, sz.h);
      cards.push({ index: i + 1, text, ref, ratio: sz.ratio, w: sz.w, h: sz.h,
        fontSize: fit.fontSize, lines: fit.lines, fits: fit.fits,
        color: kit.color, accent: kit.accent, logoName: kit.logoName,
        filename: 'quote-' + String(i + 1).padStart(2, '0') + '-' + sz.ratio.replace(':', 'x') + '.png' });
    });
  });
  return { cards, zipName: 'essencecut-quote-cards.zip',
    note: '金句圖卡本機批量生成 ZIP，唔自動上載；經文出處逐張核對。' };
}
const PLATFORM_SPECS_V19 = {
  checkedAt: '2026-12-20',
  source: '各平台公開上載規格常識整理（2026-12-20 標記）；平台會改規格，發布前以官方頁為準。',
  platforms: [
    { id: 'tiktok', name: 'TikTok', ratios: ['9:16'], maxSec: 600, maxMB: 4096, safe: 'tiktok', note: '直片優先，右側同底部有按鈕區' },
    { id: 'reels', name: 'Instagram Reels', ratios: ['9:16'], maxSec: 180, maxMB: 4096, safe: 'reels', note: '底部說明區唔好放字幕' },
    { id: 'shorts', name: 'YouTube Shorts', ratios: ['9:16', '1:1'], maxSec: 180, maxMB: 256000, safe: 'shorts', note: '3 分鐘內直/方先入 Shorts' },
    { id: 'youtube', name: 'YouTube', ratios: ['16:9', '9:16', '1:1', '4:5'], maxSec: 0, maxMB: 256000, safe: 'youtube', note: '橫片 16:9 為主' },
    { id: 'bilibili', name: 'Bilibili', ratios: ['16:9', '9:16', '1:1', '4:3'], maxSec: 0, maxMB: 8192, safe: 'generic', note: '橫片清晰度優先，標題封面重要' },
    { id: 'xiaohongshu', name: '小紅書', ratios: ['3:4', '9:16', '1:1'], maxSec: 900, maxMB: 20480, safe: 'generic', note: '3:4/9:16 常見，封面文字要大' }] };
function platformCheck(project, platformId, fileMB) {
  project = project || {};
  const spec = PLATFORM_SPECS_V19.platforms.find(p => p.id === platformId) ||
    PLATFORM_SPECS_V19.platforms[0];
  const total = timelineDur(project.clips || []) || +project.totalSec || 0;
  const checks = [];
  const ratioOk = spec.ratios.includes(project.format || '9:16');
  checks.push({ kind: 'ratio', ok: ratioOk, text: '比例 ' + (project.format || '9:16') + (ratioOk ? ' 合適' : ' 唔啱，建議 ' + spec.ratios.join('/')) });
  checks.push({ kind: 'duration', ok: !spec.maxSec || total <= spec.maxSec,
    text: '時長 ' + total.toFixed(0) + ' 秒' + (spec.maxSec ? ' / 上限約 ' + spec.maxSec + ' 秒' : '（無固定上限）') });
  if (fileMB != null) checks.push({ kind: 'size', ok: +fileMB <= spec.maxMB,
    text: '檔案約 ' + (+fileMB).toFixed(1) + ' MB / 上限約 ' + spec.maxMB + ' MB' });
  checks.push({ kind: 'safe-area', ok: true, text: '字幕安全區 preset：' + spec.safe + '；' + spec.note });
  checks.push({ kind: 'captions', ok: (project.subTracks || []).some(t => t.cues && t.cues.length),
    text: (project.subTracks || []).some(t => t.cues && t.cues.length) ? '有字幕軌，建議同時匯出 SRT' : '未有字幕軌，建議加字幕先發布' });
  return { platform: spec, checks, ok: checks.every(c => c.ok),
    checkedAt: PLATFORM_SPECS_V19.checkedAt, source: PLATFORM_SPECS_V19.source,
    note: '只核查唔自動上載；規格以平台官方最新頁為準。' };
}
function snapshotOps(list, action, payload) {
  payload = payload || {};
  let items = (list || []).map(s => Object.assign({}, s));
  const keep = clamp(Math.round(payload.keep || 10), 1, 50);
  if (action === 'add') {
    const snap = makeSnapshot(payload.project || {}, payload.label);
    snap.diff = items.length ? versionCompare(items[items.length - 1].project, snap.project).summary : ['首次快照'];
    items.push(snap);
    while (items.length > keep) items.shift();
    return { list: items, added: snap, prunedTo: keep };
  }
  if (action === 'restore') {
    const target = items.find(s => s.id === payload.id);
    if (!target) return { list: items, ok: false, note: '搵唔到快照' };
    const backup = makeSnapshot(payload.currentProject || {}, '還原前自動備份');
    backup.diff = versionCompare(backup.project, target.project).summary;
    items.push(backup);
    while (items.length > keep) items.shift();
    return { list: items, ok: true, project: sanitizeProject(JSON.parse(JSON.stringify(target.project))),
      backup, note: '還原前已自動備份現況，可再還原返。' };
  }
  if (action === 'delete') items = items.filter(s => s.id !== payload.id);
  if (action === 'prune') while (items.length > keep) items.shift();
  const bytes = items.reduce((a, s) => a + JSON.stringify(s.project || {}).length, 0);
  return { list: items, keep, storageKB: Math.round(bytes / 102.4) / 10,
    warning: bytes > 4 * 1024 * 1024 ? '快照儲存偏大，建議減少保留數量（剔 Key，唔包原片）' : '',
    note: '快照只存項目設定（剔 Key），唔包原片；原片靠 relink。' };
}
function proxyPlanV19(media, opts) {
  opts = opts || {}; media = media || {};
  const w = +media.w || +media.width || 0, h = +media.h || +media.height || 0;
  const sizeMB = +media.sizeMB || ((+media.size || 0) / 1048576);
  const dur = +media.dur || +media.duration || 0;
  const reasons = [];
  if (Math.max(w, h) >= 3840) reasons.push('4K 或以上');
  if (sizeMB > 500) reasons.push('檔案 ' + Math.round(sizeMB) + ' MB');
  if (dur > 1800) reasons.push('長過 30 分鐘');
  const plan = proxyPlan(w, h, opts.maxLong || 854);
  return { needed: reasons.length > 0 && plan.needed, reasons, proxyW: plan.w, proxyH: plan.h,
    command: 'python3 desktop/essencecut.py --proxy "原片.mp4" --out "原片-proxy.mp4"',
    note: reasons.length ? '建議桌面生成 proxy 預覽，原片保留輸出；唔扮瀏覽器處理到所有 4K 長片。'
      : '暫時唔使 proxy；大檔/4K/長片先需要。' };
}
function thumbCacheOps(cache, action, payload) {
  payload = payload || {};
  const cap = clamp(Math.round(payload.cap || 120), 10, 1000);
  let items = (cache || []).slice();
  if (action === 'put') {
    items = items.filter(x => x.id !== payload.id);
    items.push({ id: payload.id, bytes: +payload.bytes || 0, at: payload.at || 0 });
    while (items.length > cap) items.shift();
  }
  if (action === 'get') {
    const hit = items.find(x => x.id === payload.id);
    if (hit) { items = items.filter(x => x.id !== payload.id); items.push(hit); }
    return { cache: items, hit: !!hit, cap };
  }
  return { cache: items, cap, bytes: items.reduce((a, x) => a + (+x.bytes || 0), 0) };
}
function timelineVirtualWindow(clips, opts) {
  opts = opts || {};
  const rowH = opts.rowH || 64, viewH = opts.viewH || 480, scrollTop = Math.max(0, +opts.scrollTop || 0);
  const list = clips || [];
  const start = clamp(Math.floor(scrollTop / rowH) - 2, 0, Math.max(0, list.length - 1));
  const count = Math.ceil(viewH / rowH) + 4;
  const end = Math.min(list.length, start + count);
  return { start, end, total: list.length, rendered: Math.max(0, end - start),
    topPad: start * rowH, bottomPad: Math.max(0, (list.length - end) * rowH),
    note: 'Timeline 虛擬化只渲染可見片段，長項目唔一次過畫晒。' };
}
function memoryWarning(mediaList, opts) {
  opts = opts || {};
  const totalMB = (mediaList || []).reduce((a, m) =>
    a + (+m.sizeMB || ((+m.size || 0) / 1048576)), 0);
  const level = totalMB > 2000 ? 'high' : totalMB > 800 ? 'medium' : 'ok';
  return { totalMB: Math.round(totalMB), level,
    note: level === 'ok' ? '媒體量暫時可接受。'
      : '媒體量偏大（約 ' + Math.round(totalMB) + ' MB）：建議 proxy、逐條匯入、桌面輸出，唔好同時開太多 4K 長片。' };
}



/* ---------- v2.0 desktop pack / interchange / transitions+colour / chroma+layers /
   speed+keyframes / tutorial / PWA / quality dashboard ---------- */
const TRANSITIONS_V20 = [
  { id: 'none', xfade: null, label: '硬切' },
  { id: 'fade', xfade: 'fade', label: '淡化' },
  { id: 'slide-left', xfade: 'slideleft', label: '滑動' },
  { id: 'zoom-in', xfade: 'circleopen', label: '縮放（圓形打開近似）' },
  { id: 'blur', xfade: 'dissolve', label: '模糊溶解近似' },
  { id: 'mask-circle', xfade: 'circlecrop', label: '圓形遮罩' },
  { id: 'wipe-left', xfade: 'wipeleft', label: '抹入' }];
function transitionPlan(project) {
  const clips = (project && project.clips) || [];
  const rows = clips.map((c, i) => {
    const id = i === 0 ? 'none' : (c.transition || (project && project.transition) || 'none');
    const spec = TRANSITIONS_V20.find(x => x.id === id) || TRANSITIONS_V20[0];
    const dur = clamp(+(c.transitionDur || (project && project.transitionDur) || 0.5), 0.1, 2);
    const clipSeconds = clipDur(c);
    return { index: i, id: spec.id, xfade: spec.xfade, dur: i === 0 ? 0 : Math.min(dur, Math.max(0.1, clipSeconds / 2)),
      preview: spec.id === 'fade' ? 'opacity' : spec.id.startsWith('slide') ? 'translateX'
        : spec.id === 'zoom-in' ? 'scale' : spec.id === 'blur' ? 'blur+opacity'
        : spec.id === 'mask-circle' ? 'clip-path circle' : 'cut',
      parity: spec.id === 'zoom-in' || spec.id === 'blur'
        ? '桌面 xfade 近似（唔係真 zoom/blur），預覽同桌面唔會逐幀相同'
        : '預覽近似、桌面 xfade 真做' };
  });
  const overlap = rows.reduce((a, r) => a + (r.xfade ? r.dur : 0), 0);
  return { rows, overlapSec: +overlap.toFixed(2),
    outputSec: +Math.max(0, timelineDur(clips) - overlap).toFixed(2),
    note: '原創轉場庫；轉場會重疊相鄰片段，總時長相應縮短。' };
}
const COLOR_PRESETS_V20 = [
  { id: 'natural', label: '自然', exposure: 0, contrast: 1, saturation: 1, temperature: 0, tint: 0 },
  { id: 'warm-church', label: '溫暖教會', exposure: 0.03, contrast: 1.04, saturation: 1.08, temperature: 0.25, tint: 0.02 },
  { id: 'fresh-teach', label: '清新教學', exposure: 0.05, contrast: 1.05, saturation: 1.12, temperature: -0.08, tint: 0 },
  { id: 'cinema-soft', label: '柔和電影', exposure: -0.02, contrast: 1.16, saturation: 0.86, temperature: 0.08, tint: -0.03 },
  { id: 'elder-clear', label: '長者清晰', exposure: 0.06, contrast: 1.12, saturation: 1.02, temperature: 0, tint: 0 },
  { id: 'mono', label: '黑白', exposure: 0, contrast: 1.1, saturation: 0, temperature: 0, tint: 0 }];
function colorAdjustPlan(clip) {
  const c = (clip && clip.color) || {};
  const preset = COLOR_PRESETS_V20.find(x => x.id === c.preset) || COLOR_PRESETS_V20[0];
  const pick = (k, d) => c[k] != null ? +c[k] : d;
  const exposure = clamp(pick('exposure', preset.exposure), -0.5, 0.5);
  const contrast = clamp(pick('contrast', preset.contrast), 0.5, 1.8);
  const saturation = clamp(pick('saturation', preset.saturation), 0, 2.5);
  const temperature = clamp(pick('temperature', preset.temperature), -1, 1);
  const tint = clamp(pick('tint', preset.tint), -1, 1);
  const ffmpeg = 'eq=brightness=' + exposure.toFixed(3) + ':contrast=' + contrast.toFixed(3) +
    ':saturation=' + saturation.toFixed(3) +
    ',colorbalance=rs=' + (temperature * 0.18).toFixed(3) + ':bs=' + (-temperature * 0.18).toFixed(3) +
    ':gs=' + (tint * 0.1).toFixed(3);
  return { preset: preset.id, exposure, contrast, saturation, temperature, tint,
    lutName: c.lutName || '', ffmpeg,
    css: 'brightness(' + (1 + exposure).toFixed(3) + ') contrast(' + contrast + ') saturate(' + saturation + ')',
    note: '逐段色彩；白平衡用 colorbalance 近似，唔係相機 RAW 白平衡。' };
}
function parseCubeLUT(text) {
  const lines = String(text || '').split(/\r?\n/);
  let title = '', size = 0, domainMin = [0, 0, 0], domainMax = [1, 1, 1];
  const data = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const up = line.toUpperCase();
    if (up.startsWith('TITLE')) { const m = /"([^"]*)"/.exec(line); title = m ? m[1] : line.slice(5).trim(); continue; }
    if (up.startsWith('LUT_3D_SIZE')) { size = parseInt(line.split(/\s+/)[1], 10) || 0; continue; }
    if (up.startsWith('LUT_1D_SIZE')) return { ok: false, error: '只支援 3D .cube，1D LUT 未支援' };
    if (up.startsWith('DOMAIN_MIN')) { domainMin = line.split(/\s+/).slice(1).map(Number); continue; }
    if (up.startsWith('DOMAIN_MAX')) { domainMax = line.split(/\s+/).slice(1).map(Number); continue; }
    const nums = line.split(/\s+/).map(Number);
    if (nums.length === 3 && nums.every(x => isFinite(x))) data.push(nums);
  }
  if (!size || size < 2 || size > 64) return { ok: false, error: 'LUT_3D_SIZE 缺失或超出 2–64' };
  const expected = size * size * size;
  if (data.length !== expected) return { ok: false, error: 'LUT 資料行數唔啱：要 ' + expected + '，得 ' + data.length, size, rows: data.length };
  if (data.some(r => r.some(x => x < -0.5 || x > 1.5))) return { ok: false, error: 'LUT 數值超出合理範圍' };
  return { ok: true, title, size, rows: data.length, domainMin, domainMax,
    note: 'LUT 只驗格式；授權由用戶確認，桌面 lut3d 真套用。' };
}
function chromaKeyPlan(clip) {
  const k = (clip && clip.chroma) || {};
  const hex = /^#?([0-9a-f]{6})$/i.test(k.color || '') ? (k.color.startsWith('#') ? k.color : '#' + k.color) : '#00b140';
  const similarity = clamp(k.similarity != null ? +k.similarity : 0.18, 0.01, 1);
  const blend = clamp(k.blend != null ? +k.blend : 0.08, 0, 1);
  return { enabled: !!k.enabled, color: hex.toLowerCase(), similarity, blend,
    bg: /^#[0-9a-f]{6}$/i.test(k.bg || '') ? k.bg : '#0b5d4e',
    ffmpeg: 'chromakey=0x' + hex.slice(1) + ':' + similarity.toFixed(3) + ':' + blend.toFixed(3),
    note: '色鍵質素受燈光/溢色影響；邊緣要真片檢查，唔保證髮絲級去背。' };
}
const BLEND_MODES_V20 = ['normal', 'screen', 'multiply', 'overlay', 'softlight'];
function layerPlan(project) {
  const raw = ((project && project.layers) || []).slice(0, 6);
  const layers = raw.map((l, i) => ({
    id: l.id || ('layer-' + i), name: l.name || l.assetName || ('圖層 ' + (i + 1)),
    assetName: l.assetName || '', start: Math.max(0, +(l.start || 0)),
    dur: clamp(+(l.dur || 3), 0.2, 3600), x: clamp(l.x != null ? +l.x : 0.62, 0, 0.95),
    y: clamp(l.y != null ? +l.y : 0.06, 0, 0.95), scale: clamp(+(l.scale || 0.34), 0.08, 1),
    opacity: clamp(l.opacity != null ? +l.opacity : 1, 0.05, 1),
    blend: BLEND_MODES_V20.includes(l.blend) ? l.blend : 'normal',
    order: l.order != null ? +l.order : i, licence: l.licence || '' }))
    .sort((a, b) => a.order - b.order);
  return { layers, maxLayers: 6, truncated: ((project && project.layers) || []).length > 6,
    missingLicence: layers.filter(l => !l.licence).map(l => l.name),
    note: '最多 6 層；normal 用 overlay，其他混合模式桌面 blend 真做、預覽近似。' };
}
function speedCurvePlan(clip) {
  const srcDur = Math.max(0.1, ((clip && clip.out) || 0) - ((clip && clip.in) || 0));
  let pts = ((clip && clip.speedCurve) || []).map(p => ({
    t: clamp(+(p.t || 0), 0, srcDur), speed: clamp(+(p.speed != null ? p.speed : 1), 0, 4) }))
    .sort((a, b) => a.t - b.t);
  if (!pts.length || pts[0].t > 0) pts = [{ t: 0, speed: clamp(+((clip && clip.speed) || 1), 0.1, 4) }].concat(pts);
  const segments = [];
  for (let i = 0; i < pts.length; i++) {
    const start = pts[i].t, end = i + 1 < pts.length ? pts[i + 1].t : srcDur;
    if (end - start < 0.01 && pts[i].speed > 0) continue;
    const freezeSec = pts[i].speed === 0 ? clamp(+((clip && clip.freezeSec) || 1), 0.2, 5) : 0;
    segments.push({ start: +start.toFixed(3), end: +Math.max(start, end).toFixed(3), speed: pts[i].speed,
      outDur: pts[i].speed === 0 ? freezeSec : +((end - start) / pts[i].speed).toFixed(3), freezeSec });
  }
  return { points: pts, segments, srcDur: +srcDur.toFixed(3),
    outDur: +segments.reduce((a, s) => a + s.outDur, 0).toFixed(3),
    pitchKeep: !clip || clip.pitchKeep !== false,
    note: '速度曲線以分段常速真渲染；定格用 freezeSec；音高保持用 atempo，極端速度音質會下降。' };
}
function keyframePlan(clip) {
  const dur = clipDur(clip || { in: 0, out: 1 });
  let kfs = ((clip && clip.keyframes) || []).map(k => ({
    t: clamp(+(k.t || 0), 0, dur), x: clamp(k.x != null ? +k.x : 0.5, 0, 1),
    y: clamp(k.y != null ? +k.y : 0.5, 0, 1), scale: clamp(+(k.scale || 1), 0.2, 3),
    opacity: clamp(k.opacity != null ? +k.opacity : 1, 0, 1) })).sort((a, b) => a.t - b.t);
  if (!kfs.length) kfs = [{ t: 0, x: 0.5, y: 0.5, scale: 1, opacity: 1 },
    { t: +dur.toFixed(2), x: 0.5, y: 0.5, scale: 1, opacity: 1 }];
  return { keyframes: kfs, dur: +dur.toFixed(2),
    note: '位置/大小/透明度關鍵幀線性插值；桌面以 zoompan/overlay 表達式近似。' };
}
function keyframeAt(plan, t) {
  const kfs = (plan && plan.keyframes) || [];
  if (!kfs.length) return { x: 0.5, y: 0.5, scale: 1, opacity: 1 };
  if (t <= kfs[0].t) return Object.assign({}, kfs[0]);
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t <= b.t) { const p = (t - a.t) / Math.max(0.001, b.t - a.t);
      const mix = k => +(a[k] + (b[k] - a[k]) * p).toFixed(4);
      return { t, x: mix('x'), y: mix('y'), scale: mix('scale'), opacity: mix('opacity') }; }
  }
  return Object.assign({}, kfs[kfs.length - 1]);
}
function parseTimecode(tc, fps) {
  const parts = String(tc || '').trim().split(':').map(Number);
  if (parts.some(x => !isFinite(x))) return 0;
  if (parts.length === 4) {
    const last = parts[3];
    return parts[0] * 3600 + parts[1] * 60 + parts[2] + (last >= 100 ? last / 1000 : last / (fps || 30));
  }
  return parts.reduce((a, x) => a * 60 + x, 0);
}
function parseEDL(text, fps) {
  const clips = []; let title = '';
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^TITLE:/i.test(line)) { title = line.replace(/^TITLE:\s*/i, '').trim(); continue; }
    const m = /^(\d{3,})\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d{2}:\d{2}:\d{2}:\d{2,3})\s+(\d{2}:\d{2}:\d{2}:\d{2,3})\s+(\d{2}:\d{2}:\d{2}:\d{2,3})\s+(\d{2}:\d{2}:\d{2}:\d{2,3})/.exec(line.trim());
    if (!m) continue;
    let name = m[2];
    for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
      const cm = /^\*\s*FROM CLIP NAME:\s*(.+)$/i.exec(lines[j].trim());
      if (cm) { name = cm[1].trim(); break; }
    }
    const srcIn = parseTimecode(m[5], fps), srcOut = parseTimecode(m[6], fps);
    const recIn = parseTimecode(m[7], fps), recOut = parseTimecode(m[8], fps);
    clips.push({ id: uid('edl'), name, kind: 'video', in: +srcIn.toFixed(3), out: +srcOut.toFixed(3),
      srcDur: +Math.max(srcOut, recOut - recIn + srcIn).toFixed(3), speed: 1,
      timelineStart: +recIn.toFixed(3), transition: /D/i.test(m[4]) ? 'fade' : 'none' });
  }
  return { title: title || 'EDL 匯入', clips,
    note: 'EDL 只帶片段入出點；特效/字幕/色彩唔會跟 EDL 過嚟，要另交 SRT/項目 JSON。' };
}
function buildOTIO(project) {
  const dims = formatDims(project.format, project.quality);
  let t = 0;
  const children = (project.clips || []).map((c, i) => {
    const d = clipDur(c);
    const clip = { OTIO_SCHEMA: 'Clip.2', name: c.name || ('clip-' + (i + 1)),
      source_range: { OTIO_SCHEMA: 'TimeRange.1',
        start_time: { OTIO_SCHEMA: 'RationalTime.1', value: Math.round((c.in || 0) * 30), rate: 30 },
        duration: { OTIO_SCHEMA: 'RationalTime.1', value: Math.round(((c.out || 0) - (c.in || 0)) * 30), rate: 30 } },
      media_reference: { OTIO_SCHEMA: 'ExternalReference.1', target_url: c.name || '',
        available_range: null },
      metadata: { essencecut: { timelineStartSec: +t.toFixed(3), outputDurSec: +d.toFixed(3),
        speed: c.speed || 1, transition: c.transition || 'none' } } };
    t += d; return clip;
  });
  return JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name: project.title || 'EssenceCut',
    metadata: { essencecut: { version: VERSION, width: dims.w, height: dims.h,
      note: 'OTIO subset: clips/source ranges only; effects/subtitles not carried' } },
    tracks: { OTIO_SCHEMA: 'Stack.1', children: [{ OTIO_SCHEMA: 'Track.1', kind: 'Video', children }] } },
    null, 2);
}
function interchangePack(project) {
  return { edl: buildEDL(project), fcpxml: buildFCPXML(project),
    premiereXml: buildPremiereXML(project), otio: buildOTIO(project),
    limits: ['EDL：只片段入出點', 'FCPXML/Premiere XML：spine/單軌子集，唔包特效字幕',
      'OTIO：片段同 source range 子集', '字幕請另交 SRT/VTT，完整設定交項目 JSON（剔 Key）'] };
}
function desktopPackPlan(platform) {
  const p = ['macos', 'windows', 'linux'].includes(platform) ? platform : 'linux';
  const exe = p === 'windows' ? 'essencecut.exe' : 'essencecut';
  return { platform: p, tool: 'PyInstaller --onefile',
    command: 'python -m pip install pyinstaller && pyinstaller --onefile --name essencecut desktop/essencecut.py',
    artifact: 'dist/' + exe, workflow: '.github/workflows/build.yml（workflow_dispatch / tag 觸發，artifact 唔係 Release）',
    licenceNote: 'PyInstaller 本身 GPLv2 連分發例外，容許打包專有/開源程式；FFmpeg 授權視乎 build（LGPL/GPL），唔會捆綁入安裝包，用戶自行安裝。',
    honest: '未真打包驗證前唔會宣稱有安裝檔；CI artifact 要真跑先算數，今批唔出 Release。' };
}
function installGuide(platform, detected) {
  const d = detected || {};
  const p = ['macos', 'windows', 'linux'].includes(platform) ? platform : 'linux';
  const ffmpegCmd = p === 'macos' ? 'brew install ffmpeg' : p === 'windows'
    ? 'winget install Gyan.FFmpeg' : 'sudo apt install ffmpeg';
  const rows = [
    { item: 'FFmpeg / FFprobe', ok: !!d.ffmpeg, fix: ffmpegCmd, why: '桌面真渲染/轉碼/音訊修復必需' },
    { item: 'Python 3.10+', ok: d.python !== false, fix: p === 'windows' ? 'winget install Python.Python.3.12' : 'python3 --version', why: '跑 desktop/essencecut.py（打包版唔使）' },
    { item: 'Whisper 後端（可選）', ok: !!d.whisper, fix: 'pip install faster-whisper（模型首次用先下載，唔靜靜下載）', why: '冇字幕長片自動逐字稿' },
    { item: 'Node（可選）', ok: !!d.node, fix: 'https://nodejs.org LTS', why: 'QR 生成同核心測試' }];
  return { platform: p, rows, ready: rows[0].ok,
    doctorCommand: 'python3 desktop/essencecut.py --doctor',
    note: '偵測唔到就照 fix 裝；唔會自動安裝或下載大模型。' };
}
function queueStatusOps(state, action, payload) {
  const jobs = ((state && state.jobs) || []).map(j => Object.assign({}, j));
  if (action === 'start') jobs.push({ id: (payload && payload.id) || uid('job'),
    label: (payload && payload.label) || 'render', status: 'running',
    startedAt: (payload && payload.at) || new Date().toISOString(), progress: 0 });
  if (action === 'progress' || action === 'done' || action === 'failed') {
    const j = jobs.find(x => x.id === (payload && payload.id));
    if (j) { j.status = action === 'progress' ? 'running' : action;
      if (payload && payload.progress != null) j.progress = clamp(+payload.progress, 0, 1);
      if (action !== 'progress') { j.progress = action === 'done' ? 1 : j.progress;
        j.finishedAt = (payload && payload.at) || new Date().toISOString();
        if (payload && payload.error) j.error = String(payload.error).slice(0, 300); } }
  }
  return { jobs: jobs.slice(-50),
    running: jobs.filter(j => j.status === 'running').length,
    done: jobs.filter(j => j.status === 'done').length,
    failed: jobs.filter(j => j.status === 'failed').length,
    note: '佇列狀態檔只記工作狀態，唔包 Key/原片內容。' };
}
function tutorialSteps() {
  return [
    { id: 'import', target: 'essenceCard', title: '① 放長片', body: '匯入一段或多段長片；冇字幕可匯入 SRT 或用桌面 Whisper 轉錄。' },
    { id: 'spec', target: 'essenceCard', title: '② 揀規格', body: '總時長、片段數、直片/橫片/方形、解像度同必有重點字。' },
    { id: 'pick', target: 'essenceCard', title: '③ AI 揀精華', body: '本機規則即用；自帶 Key 可多 Agent 分工，結果有評分理由。' },
    { id: 'timeline', target: 'timelineCard', title: '④ Timeline 微調', body: '拖片段、改字幕、轉場色彩、綠幕多層、速度關鍵幀。' },
    { id: 'export', target: 'v20Card', title: '⑤ 檢查同輸出', body: '先睇質素總表紅黃綠，再輸出影片/發布包/EDL 交接。' }];
}
function sampleProject() {
  return sanitizeProject({ title: '示範項目（合成內容）', format: '9:16', quality: '720p',
    transition: 'slide-left', transitionDur: 0.5,
    clips: [
      { id: 'demo-a', name: '示範講道（合成字卡）', kind: 'card', text: '記住呢句金句', in: 0, out: 6, srcDur: 6, speed: 1, hue: 160,
        color: { preset: 'warm-church' } },
      { id: 'demo-b', name: '示範教學（合成字卡）', kind: 'card', text: '三個步驟慢慢做', in: 0, out: 6, srcDur: 6, speed: 1, hue: 210,
        transition: 'mask-circle', speedCurve: [{ t: 0, speed: 1 }, { t: 3, speed: 0.5 }] }],
    subTracks: [{ id: 'demo-sub', lang: 'zh-Hant', visible: true, cues: [
      { id: 'd1', start: 0, end: 3, text: '記住呢句金句，信心同感恩' },
      { id: 'd2', start: 3, end: 6, text: '第一步，慢慢嚟，唔使急' },
      { id: 'd3', start: 6, end: 12, text: '三個步驟，逐個完成' }] }],
    layers: [], broll: [], music: {}, brandKit: null,
    note: '合成示範，冇真人私隱；換自己長片先有真精華。' });
}
const SHORTCUTS_V20 = [
  { keys: 'Space', action: '播放／暫停' }, { keys: 'J / K / L', action: '倒退／暫停／快進' },
  { keys: '← / →', action: '逐幀移動' }, { keys: 'S', action: '播放點分割' },
  { keys: 'Delete', action: '刪除選取片段' }, { keys: 'Ctrl/⌘+Z', action: '復原' },
  { keys: 'Ctrl/⌘+Shift+Z', action: '重做' }, { keys: '↑ / ↓', action: '片段上移／下移' }];
function pwaPlan(env) {
  const e = env || {};
  const platform = e.platform || 'desktop';
  return { online: e.online !== false, installed: !!e.installed, cacheVersion: 'essencecut-v' + VERSION,
    installSteps: platform === 'ios'
      ? ['Safari 開本站', '撳分享掣', '揀「加入主畫面」', '由主畫面圖示開啟']
      : platform === 'android'
      ? ['Chrome 開本站', '撳選單', '揀「安裝應用程式／加入主畫面」']
      : ['瀏覽器網址列安裝圖示（Chrome/Edge）', '或繼續用網頁版，功能一樣'],
    updateNote: '有新版時重新整理會攞新快取；離線只保證開到介面同本機項目，大檔處理/輸出仍受裝置效能限制。',
    offlineNote: e.online === false ? '而家離線：可編輯本機項目，雲端 AI/素材搜尋要等有網絡。'
      : '在線；首次開啟後介面會快取，之後離線都開到。' };
}
function qualityDashboard(project, opts) {
  const p = project || {}, o = opts || {};
  const rows = [];
  const add = (id, label, level, detail, target) => rows.push({ id, label, level, detail, target });
  const missing = o.missingMedia || (o.availableIds ? missingMedia(p, o.availableIds) : null);
  add('media', '原片連接', missing == null ? 'yellow' : missing.length ? 'red' : 'green',
    missing == null ? '未提供媒體連接狀態，輸出前確認原片已連接'
      : missing.length ? '缺 ' + missing.length + ' 個媒體，要重新連接先輸出' : '媒體齊全或字卡項目', 'essenceCard');
  const tracks = (p.subTracks || []).filter(t => (t.cues || []).length);
  const cues = tracks.flatMap(t => t.cues || []);
  const review = cues.length ? subtitleReview(cues, {}) : null;
  add('captions', '字幕覆核', !cues.length ? 'yellow' : (review.flagged ? 'yellow' : 'green'),
    !cues.length ? '未有字幕軌' : review.flagged ? review.flagged + ' 句要覆核' : '字幕覆核完成', 'v19Card');
  const priv = privacyScan(p, {});
  add('privacy', '私隱檢查', priv.findings && priv.findings.length ? 'red' : 'green',
    priv.findings && priv.findings.length ? priv.findings.length + ' 項私隱提醒' : '未發現電郵/電話/證件樣式', 'v17Card');
  const layers = layerPlan(p);
  const brollNoLicence = (p.broll || []).filter(b => b.assetName && !b.licence).length;
  add('licence', '素材授權', (layers.missingLicence.length || brollNoLicence) ? 'yellow' : 'green',
    (layers.missingLicence.length || brollNoLicence)
      ? '有素材未記授權（圖層 ' + layers.missingLicence.length + '、B-roll ' + brollNoLicence + '）'
      : '授權紀錄齊全或未用外部素材', 'v18Card');
  const plat = platformCheck(p, o.platform || 'tiktok', o.fileMB);
  add('platform', '平台規格', plat.ok ? 'green' : 'yellow',
    plat.checks.filter(c => !c.ok).map(c => c.text || c.item || c.label).join('、') || '符合所揀平台規格', 'v19Card');
  const repair = p.audioRepairV19 || p.audioRepair;
  add('loudness', '響度', repair && repair.preset ? 'green' : 'yellow',
    repair && repair.preset ? '已揀音訊修復/響度 preset：' + repair.preset : '未揀響度 preset，建議社交 -14 LUFS', 'v19Card');
  add('safe-area', '字幕安全區', p.safeArea || p.platform ? 'green' : 'yellow',
    p.safeArea || p.platform ? '已按平台安全區檢查' : '未揀平台安全區', 'v19Card');
  add('brand', '品牌套件', p.brandKit ? 'green' : 'yellow',
    p.brandKit ? '已套用品牌套件' : '未套用品牌套件（可選）', 'v18Card');
  const counts = { red: rows.filter(r => r.level === 'red').length,
    yellow: rows.filter(r => r.level === 'yellow').length,
    green: rows.filter(r => r.level === 'green').length };
  return { rows, counts, canExport: counts.red === 0,
    note: counts.red ? '有紅燈要修先好輸出。' : counts.yellow ? '可以輸出，但黃燈逐項確認。' : '全部綠燈，可以輸出。' };
}

/* ---- v2.1 cleanup / scenes / speakers / slim / help / recovery / subtitle formats / security ---- */
function cleanupSuggestionsV21(cues, silences, opts) {
  const o = opts || {}, minSilence = o.minSilenceSec == null ? 1.2 : o.minSilenceSec;
  const gaps = [];
  const sorted = [...(cues || [])].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i].start - sorted[i - 1].end;
    if (g >= minSilence) gaps.push({ start: sorted[i - 1].end, end: sorted[i].start });
  }
  const items = detectCleanup(sorted, [...(silences || []), ...gaps])
    .filter(x => x.kind !== 'silence' || (x.end - x.start) >= minSilence)
    .map(x => Object.assign({}, x, { decision: 'pending',
      reason: x.kind === 'silence' ? '長靜音可縮短，保留自然停頓'
        : x.kind === 'filler' ? '口頭禪，逐項決定，唔自動刪' : '同前面重複，逐項決定' }));
  return { items, counts: { silence: items.filter(x => x.kind === 'silence').length,
    filler: items.filter(x => x.kind === 'filler').length,
    repeat: items.filter(x => x.kind === 'repeat').length },
    note: '全部只係建議，要逐項接受先會剪；唔會自動刪內容。' };
}
function applyCleanupDecisions(items, acceptedIds, opts) {
  const o = opts || {}, keepPause = o.keepPauseSec == null ? 0.3 : o.keepPauseSec;
  const acc = new Set(acceptedIds || []);
  const ranges = (items || []).filter(x => acc.has(x.id)).map(x => {
    if (x.kind === 'silence') return { start: x.start + keepPause, end: Math.max(x.start + keepPause, x.end - keepPause / 2), kind: x.kind };
    return { start: x.start, end: x.end, kind: x.kind };
  }).filter(r => r.end > r.start).sort((a, b) => a.start - b.start);
  const merged = [];
  for (const r of ranges) { const last = merged[merged.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end); else merged.push(Object.assign({}, r)); }
  return { removeRanges: merged, savedSec: +merged.reduce((s, r) => s + r.end - r.start, 0).toFixed(2),
    jumpCut: o.jumpCut === false ? 'hard' : 'smooth',
    smoothNote: o.jumpCut === false ? '硬切 jump-cut' : '平滑 jump-cut：切點加短淡化同推近少少，減少跳格感（桌面 acrossfade/xfade，預覽近似）' };
}
function sceneCutsFromScores(samples, opts) {
  const o = opts || {}, th = o.threshold == null ? 0.4 : o.threshold, minGap = o.minGapSec == null ? 1 : o.minGapSec;
  const cuts = []; let last = -1e9;
  for (const s of [...(samples || [])].sort((a, b) => a.t - b.t)) {
    if ((s.score || 0) >= th && s.t - last >= minGap && s.t > 0.1) {
      cuts.push({ id: uid('scene'), t: +s.t.toFixed(3), score: s.score, source: s.source || 'sample' }); last = s.t; }
  }
  return { cuts, threshold: th, note: '切點只係標記，可刪誤報；可作精華邊界，唔自動剪。' };
}
function parseSceneDetectLog(text) {
  const samples = []; let pending = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const tm = /pts_time:([0-9.]+)/.exec(line); if (tm) pending = parseFloat(tm[1]);
    const sm = /lavfi\.scene_score=([0-9.]+)/.exec(line);
    if (sm && pending != null) { samples.push({ t: pending, score: parseFloat(sm[1]), source: 'ffmpeg-scene' }); pending = null; }
    const alt = /scene_score[= ]([0-9.]+).*pts_time[:= ]([0-9.]+)/.exec(line);
    if (alt) samples.push({ t: parseFloat(alt[2]), score: parseFloat(alt[1]), source: 'ffmpeg-scene' });
  }
  return samples;
}
const DIARIZE_TOOLS_V21 = [
  { id: 'pyannote', name: 'pyannote.audio', licence: 'MIT（模型條款另睇）', install: 'pip install pyannote.audio（要 Hugging Face token 同接受模型條款，唔自動下載）', size: '模型數百 MB' },
  { id: 'whisperx', name: 'WhisperX', licence: 'BSD-2-Clause', install: 'pip install whisperx（連 diarization 要 HF token）', size: '連 Whisper 模型 GB 級' },
  { id: 'sherpa', name: 'sherpa-onnx', licence: 'Apache-2.0', install: 'pip install sherpa-onnx（本機模型自己揀）', size: '模型數十至數百 MB' }];
function diarizationGuide(available) {
  const av = available || {};
  return { tools: DIARIZE_TOOLS_V21.map(t => Object.assign({}, t, { available: !!av[t.id] })),
    ready: DIARIZE_TOOLS_V21.some(t => av[t.id]),
    manualNote: '冇工具都可以用手動標講者：逐句揀講者標籤，訪談模式照樣篩選。唔會自動下載大模型。' };
}
function parseSpeakerLabels(text) {
  const raw = String(text || '').trim(); if (!raw) return [];
  try { const j = JSON.parse(raw); const arr = Array.isArray(j) ? j : (j.segments || []);
    return arr.map(s => ({ start: +s.start || 0, end: +s.end || 0, speaker: String(s.speaker || s.label || 'SPEAKER_00') }))
      .filter(s => s.end > s.start); } catch (e) { /* fall through */ }
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const p = line.trim().split(/[\s,;]+/); if (p.length < 3) continue;
    if (p[0] === 'SPEAKER' && p.length >= 8) { const st = parseFloat(p[3]), du = parseFloat(p[4]);
      if (isFinite(st) && isFinite(du)) out.push({ start: st, end: st + du, speaker: p[7] }); continue; }
    const a = parseFloat(p[0]), b = parseFloat(p[1]);
    if (isFinite(a) && isFinite(b) && b > a) out.push({ start: a, end: b, speaker: p[2] });
  }
  return out.sort((x, y) => x.start - y.start);
}
function assignSpeakers(cues, segments) {
  return (cues || []).map(c => { const mid = (c.start + c.end) / 2;
    const seg = (segments || []).find(s => mid >= s.start && mid <= s.end);
    return Object.assign({}, c, { speaker: seg ? seg.speaker : (c.speaker || '') }); });
}
function filterCuesBySpeaker(cues, speaker) {
  if (!speaker) return [...(cues || [])];
  return (cues || []).filter(c => c.speaker === speaker);
}
const FEATURE_INDEX_V21 = [
  { id: 'essence', card: 'essenceCard', group: 'general', kw: '精華 五步 剪 highlights essence' },
  { id: 'narration', card: 'v23Card', group: 'audio', kw: '旁白 錄音 TTS 配音 narration voiceover' },
  { id: 'sub-anim', card: 'v23Card', group: 'subtitle', kw: '字幕動畫 標題動畫 圖卡 新聞 範本 animation title card news template' },
  { id: 'cleanup', card: 'v21Card', group: 'edit', kw: '靜音 贅詞 口頭禪 jump cut silence filler' },
  { id: 'scene', card: 'v21Card', group: 'edit', kw: '場景 鏡頭 切點 scene detect' },
  { id: 'speaker', card: 'v21Card', group: 'edit', kw: '講者 分離 訪談 diarization speaker' },
  { id: 'help', card: 'v21Card', group: 'help', kw: '幫助 教學 疑難 help guide' },
  { id: 'subtitle-format', card: 'v21Card', group: 'subtitle', kw: '字幕 ASS TTML SBV 格式 subtitle format' },
  { id: 'batch', card: 'v17Card', group: 'export', kw: '一片多版 批量 variants batch' },
  { id: 'publish', card: 'v17Card', group: 'export', kw: '發布包 封面 hashtag publish pack' },
  { id: 'broll', card: 'v18Card', group: 'edit', kw: 'B-roll 配圖 素材' },
  { id: 'brand', card: 'v18Card', group: 'brand', kw: '品牌 標誌 brand kit' },
  { id: 'review', card: 'v19Card', group: 'subtitle', kw: '字幕覆核 經文 review proof' },
  { id: 'audio', card: 'v19Card', group: 'audio', kw: '音訊修復 響度 loudness repair' },
  { id: 'interchange', card: 'v20Card', group: 'export', kw: 'EDL FCPXML Premiere OTIO 交接' },
  { id: 'quality', card: 'v20Card', group: 'export', kw: '質素檢查 總表 quality dashboard' },
  { id: 'privacy', card: 'v17Card', group: 'safety', kw: '私隱 版權 privacy copyright' },
  { id: 'security', card: 'v21Card', group: 'safety', kw: '安全 私隱審核 CSP security audit' }];
function searchFeatures(query, recentIds) {
  const q = String(query || '').trim().toLowerCase();
  const recent = (recentIds || []).map(id => FEATURE_INDEX_V21.find(f => f.id === id)).filter(Boolean);
  if (!q) return { results: FEATURE_INDEX_V21, recent };
  return { results: FEATURE_INDEX_V21.filter(f => (f.id + ' ' + f.kw + ' ' + f.group).toLowerCase().includes(q)), recent };
}
function recentFeaturesOps(recent, id) {
  return [id, ...(recent || []).filter(x => x !== id)].slice(0, 6);
}
const HELP_TOPICS_V21 = [
  { id: 'five-steps', title: { 'zh-Hant': '五步剪精華', 'zh-Hans': '五步剪精华', en: 'Five-step highlights' },
    body: { 'zh-Hant': '1 放長片 2 揀時長比例解像度 3 入必有重點字 4 自動剪 5 Timeline 微調輸出。', 'zh-Hans': '1 放长片 2 选时长比例分辨率 3 入必有重点字 4 自动剪 5 Timeline 微调输出。', en: '1 Add long videos 2 Choose duration, ratio, resolution 3 Enter must-have keywords 4 Auto-cut 5 Fine-tune on the timeline and export.' } },
  { id: 'desktop', title: { 'zh-Hant': '桌面版同逐字稿', 'zh-Hans': '桌面版和逐字稿', en: 'Desktop app and transcripts' },
    body: { 'zh-Hant': '冇字幕長片用桌面 --transcribe（Whisper 本機轉錄）；--doctor 檢查環境。', 'zh-Hans': '没字幕长片用桌面 --transcribe（Whisper 本机转录）；--doctor 检查环境。', en: 'For videos without subtitles use desktop --transcribe (local Whisper); --doctor checks your setup.' } },
  { id: 'subtitles', title: { 'zh-Hant': '字幕點處理', 'zh-Hans': '字幕怎么处理', en: 'Working with subtitles' },
    body: { 'zh-Hant': '匯入 SRT/VTT/ASS/TTML/SBV，每份字幕綁自己條片；覆核工作台逐句檢查。', 'zh-Hans': '导入 SRT/VTT/ASS/TTML/SBV，每份字幕绑自己的片；覆核工作台逐句检查。', en: 'Import SRT/VTT/ASS/TTML/SBV; each track binds to its own video; review cues in the proofing bench.' } },
  { id: 'export', title: { 'zh-Hant': '輸出唔順點算', 'zh-Hans': '导出不顺怎么办', en: 'Export troubleshooting' },
    body: { 'zh-Hant': 'WebApp 輸出係即時錄製，要保持前景；長片用桌面版。先睇質素總表紅燈。', 'zh-Hans': 'WebApp 导出是实时录制，要保持前景；长片用桌面版。先看质素总表红灯。', en: 'WebApp export records in real time: keep it in the foreground; use desktop for long videos. Check red lights first.' } },
  { id: 'relink', title: { 'zh-Hant': '重開項目缺片', 'zh-Hans': '重开项目缺片', en: 'Missing media on reopen' },
    body: { 'zh-Hant': '重新匯入原片會自動配對；未連返之前唔會輸出假片。', 'zh-Hans': '重新导入原片会自动配对；未连回之前不会导出假片。', en: 'Re-import originals to relink automatically; export stays blocked until relinked.' } },
  { id: 'privacy', title: { 'zh-Hant': '私隱同 Key', 'zh-Hans': '隐私和 Key', en: 'Privacy and keys' },
    body: { 'zh-Hant': '原片同 Key 只存你部裝置；匯出自動剔 Key；雲端 AI 只送逐字稿並先預覽。', 'zh-Hans': '原片和 Key 只存你的设备；导出自动剔 Key；云端 AI 只送逐字稿并先预览。', en: 'Videos and keys stay on your device; exports strip keys; cloud AI only gets transcripts after preview.' } }];
function searchHelp(query, lang) {
  const q = String(query || '').trim().toLowerCase(), L = lang || 'zh-Hant';
  return HELP_TOPICS_V21.filter(t => !q || (t.id + ' ' + Object.values(t.title).join(' ') + ' ' + Object.values(t.body).join(' ')).toLowerCase().includes(q))
    .map(t => ({ id: t.id, title: t.title[L] || t.title['zh-Hant'], body: t.body[L] || t.body['zh-Hant'] }));
}
function redactDiagnostic(text) {
  return String(text || '')
    .replace(/(sk-ant-|sk-|AIza|gsk_|xai-)[A-Za-z0-9_\-]{8,}/g, '[KEY-REMOVED]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL-REMOVED]')
    .replace(/(?:\+?852[-\s]?)?[569]\d{3}[-\s]?\d{4}/g, '[PHONE-REMOVED]')
    .replace(/(\/Users\/|\/home\/|C:\\Users\\)[^\s'"]+/g, '[PATH-REMOVED]');
}
function diagnosticReport(err, context) {
  const c = context || {};
  const lines = ['CantonReel diagnostic v' + VERSION,
    'when: ' + (c.when || ''), 'stage: ' + (c.stage || 'unknown'),
    'browser: ' + redactDiagnostic(c.userAgent || ''),
    'clips: ' + (c.clipCount == null ? '?' : c.clipCount) + ' cues: ' + (c.cueCount == null ? '?' : c.cueCount),
    'error: ' + redactDiagnostic((err && err.message) || err || 'unknown')];
  return { text: lines.join('\n'), redacted: true,
    note: '已剔 Key/電郵/電話/本機路徑先複製；唔會自動傳送去任何地方。' };
}
function recoveryPlan(kind) {
  const plans = {
    import: ['確認檔案未損壞，試吓用播放器開', 'HEVC/MKV 用桌面 --transcode 轉 MP4', '大檔先做 proxy 再匯入'],
    export: ['睇質素總表紅燈先修', 'WebApp 輸出保持前景唔鎖機', '長片改用桌面版輸出'],
    project: ['先匯出而家項目做備份', '用修復建議清走損壞片段/字幕', '由自動快照還原最近版本'],
    subtitle: ['確認字幕檔編碼係 UTF-8', '檢查時間格式，試轉 SRT', '逐來源綁定返啱條片'] };
  return { kind: kind || 'import', steps: plans[kind] || plans.import,
    autoRetry: ['重新讀取媒體 metadata', '重新綁定字幕來源', '清除縮圖快取再試'],
    note: '自動重試只做安全步驟，唔會刪原片或改內容。' };
}
function repairProject(project) {
  const p = JSON.parse(JSON.stringify(project || {})), fixes = [];
  if (!Array.isArray(p.clips)) { p.clips = []; fixes.push('clips 唔係清單，已重置'); }
  const before = p.clips.length;
  p.clips = p.clips.filter(c => c && isFinite(c.in) && isFinite(c.out) && c.out > c.in);
  if (p.clips.length !== before) fixes.push('清走 ' + (before - p.clips.length) + ' 個損壞片段');
  if (!Array.isArray(p.subTracks)) { p.subTracks = []; fixes.push('subTracks 已重置'); }
  p.subTracks.forEach(t => { const b = (t.cues || []).length;
    t.cues = (t.cues || []).filter(c => c && isFinite(c.start) && isFinite(c.end) && c.end > c.start && c.text);
    if (t.cues.length !== b) fixes.push('字幕軌清走 ' + (b - t.cues.length) + ' 句損壞字幕'); });
  delete p.apiKey; delete p.apiKeys; delete p.agents;
  return { project: p, fixes, ok: true, note: fixes.length ? '修復前記得先備份原項目。' : '項目結構正常，冇要修。' };
}
function parseTTML(text) {
  const cues = [], re = /<p[^>]*\bbegin="([^"]+)"[^>]*\bend="([^"]+)"[^>]*>([\s\S]*?)<\/p>/g; let m;
  const clock = (v) => { const mm = /(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?/.exec(v || '');
    return mm ? (+(mm[1] || 0)) * 3600 + (+mm[2]) * 60 + (+mm[3]) + (+(mm[4] || 0)) / 1000 : parseFloat(v) || 0; };
  while ((m = re.exec(String(text || '')))) {
    const txt = m[3].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    if (txt) cues.push({ id: uid('cue'), start: clock(m[1]), end: clock(m[2]), text: txt });
  }
  return cues.sort((a, b) => a.start - b.start);
}
function cuesToTTML(cues, lang) {
  const escX = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = (cues || []).map(c => '    <p begin="' + srtTime(c.start).replace(',', '.') + '" end="' +
    srtTime(c.end).replace(',', '.') + '">' + escX(c.text).replace(/\n/g, '<br/>') + '</p>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="' + (lang || 'zh-Hant') +
    '">\n  <body><div>\n' + body + '\n  </div></body>\n</tt>\n';
}
function parseSBV(text) {
  const cues = [], blocks = String(text || '').trim().split(/\n\s*\n/);
  for (const b of blocks) { const lines = b.split(/\r?\n/); if (lines.length < 2) continue;
    const m = /(\d+:\d{2}:\d{2}[.,]\d+),(\d+:\d{2}:\d{2}[.,]\d+)/.exec(lines[0]); if (!m) continue;
    const txt = lines.slice(1).join('\n').replace(/\[br\]/gi, '\n').trim(); if (!txt) continue;
    cues.push({ id: uid('cue'), start: parseClock(m[1].replace(',', '.')), end: parseClock(m[2].replace(',', '.')), text: txt }); }
  return cues.sort((a, b) => a.start - b.start);
}
function cuesToSBV(cues) {
  return (cues || []).map(c => srtTime(c.start).replace(',', '.') + ',' + srtTime(c.end).replace(',', '.') +
    '\n' + c.text.replace(/\n/g, '[br]') + '\n').join('\n');
}
const SUB_FORMATS_V21 = { srt: '純文字+時間，樣式唔保留', vtt: '純文字+時間，基本樣式',
  ass: '樣式保留最齊（字體/顏色/位置）', ssa: 'ASS 舊版，基本樣式',
  ttml: '時間+文字，樣式基本（本工具匯出唔包複雜樣式）', sbv: 'YouTube 純文字+時間，樣式唔保留' };
function subtitleFormatConvert(cues, format, style) {
  const f = String(format || 'srt').toLowerCase();
  const text = f === 'vtt' ? cuesToVTT(cues) : (f === 'ass' || f === 'ssa') ? cuesToASS(cues, style || {})
    : f === 'ttml' ? cuesToTTML(cues) : f === 'sbv' ? cuesToSBV(cues) : cuesToSRT(cues);
  return { format: f, text, styleNote: SUB_FORMATS_V21[f] || SUB_FORMATS_V21.srt };
}
function translationMemoryOps(memory, action, pair) {
  const mem = Object.assign({}, memory || {});
  if (action === 'learn' && pair && pair.source && pair.target) {
    mem[pair.source] = { target: pair.target, lang: pair.lang || '', uses: ((mem[pair.source] || {}).uses || 0) + 1 };
    return { memory: mem, learned: pair.source };
  }
  if (action === 'lookup') { const hit = mem[(pair || {}).source];
    return { memory: mem, hit: hit ? hit.target : null, note: hit ? '翻譯記憶命中，仍要覆核語境' : '未有記憶，唔會填假翻譯' }; }
  if (action === 'export') return { memory: mem, text: JSON.stringify({ kind: 'essencecut-tm', entries: mem }, null, 2) };
  if (action === 'import') { try { const j = JSON.parse((pair || {}).text || '{}');
      const entries = j.entries || j; let n = 0;
      for (const k of Object.keys(entries)) if (entries[k] && entries[k].target) { mem[k] = entries[k]; n++; }
      return { memory: mem, imported: n }; } catch (e) { return { memory: mem, imported: 0, error: '格式唔啱' }; } }
  if (action === 'clear') return { memory: {}, cleared: true };
  return { memory: mem, count: Object.keys(mem).length };
}
const DEPENDENCIES_V21 = [
  { name: 'CantonReel Studio 本體', licence: 'MIT', note: '自家程式碼' },
  { name: 'FFmpeg（桌面，用戶自裝）', licence: 'LGPL/GPL（視 build）', note: '唔捆綁，用戶自己安裝' },
  { name: 'Whisper 工具（桌面，可選）', licence: 'MIT / Apache-2.0（視工具）', note: '唔自動下載模型' },
  { name: 'PyInstaller（打包，可選）', licence: 'GPLv2 連分發例外', note: '只用嚟打包桌面版' },
  { name: '瀏覽器 API（Canvas/MediaRecorder/WebAudio）', licence: '瀏覽器內置', note: '零第三方 JS 依賴' }];
function securityAuditV21(env) {
  const e = env || {}, rows = [];
  const add = (id, label, ok, detail) => rows.push({ id, label, level: ok ? 'green' : 'yellow', detail });
  add('csp', '內容安全政策 CSP', !!e.hasCsp, e.hasCsp ? '頁面有 CSP meta' : '未偵測到 CSP（GitHub Pages 唔可以自訂標頭，meta 係後備）');
  add('keys', 'Key 儲存', true, 'Key 只存裝置 session/local，匯出剔除，診斷報告剔除');
  add('upload', '原片上傳', true, '原片本機處理；雲端 AI 只送逐字稿並先預覽確認');
  add('export', '匯出剔除清單', true, '項目/批註/配方/診斷匯出剔 Key、電郵、電話、本機路徑');
  add('deps', '依賴授權', true, DEPENDENCIES_V21.length + ' 項已列明，零第三方 JS 依賴');
  add('ads', '廣告/追蹤', true, '冇廣告、冇追蹤、冇付費牆');
  if (e.project) { const s = JSON.stringify(sanitizeProject(e.project));
    add('project-secrets', '項目檔密鑰掃描', !/(sk-ant-|sk-[A-Za-z0-9]{16}|AIza)/.test(s), 'sanitize 後掃描'); }
  return { rows, dependencies: DEPENDENCIES_V21,
    note: '呢個係本機自查，唔係正式安全審計或認證。' };
}


/* ===== v2.2: name-check notes / CSP / WCAG / Jyutping search / live highlights / cover variants / perf / SEO ===== */
const CSP_POLICY_V22 = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
function selfHostHeadersV22() {
  return ['Content-Security-Policy: ' + CSP_POLICY_V22,
    'X-Content-Type-Options: nosniff',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy: same-origin',
    '# GitHub Pages 唔可以自訂標頭：頁內 meta CSP 係後備；frame-ancestors 只可以經標頭，meta 無效，所以唔寫入 meta 扮有。'];
}
function securityAuditV22(env) {
  const e = env || {}; const base = securityAuditV21(e); const rows = base.rows.slice();
  const csp = String(e.csp || '');
  const setRow = (id, ok, detail) => { const r = rows.find(x => x.id === id);
    if (r) { r.level = ok ? 'green' : 'yellow'; r.detail = detail; } };
  if (csp) setRow('csp', /object-src\s+'none'/.test(csp) && /base-uri\s+'self'/.test(csp),
    'meta CSP 已加（object-src none、base-uri self、form-action self）；內嵌 script/style 仍要 unsafe-inline，屬已知限制，唔扮嚴格 CSP');
  rows.push({ id: 'headers', label: '自架安全標頭範例', level: 'green',
    detail: 'docs/SECURITY_HEADERS.md 有標頭範例；GitHub Pages 設唔到標頭，meta CSP 後備' });
  rows.push({ id: 'connect', label: '對外連線範圍', level: 'yellow',
    detail: 'connect-src 容許 https（用戶自帶 AI/素材 Key 端點）同 localhost 本地 Agent；唔好貼唔信任端點' });
  return { rows, dependencies: base.dependencies, csp: CSP_POLICY_V22,
    headers: selfHostHeadersV22(), note: base.note };
}
function contrastRatioV22(fg, bg) {
  const lum = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null;
    const v = parseInt(m[1], 16); const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
      .map(x => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]; };
  const a = lum(fg), b = lum(bg); if (a == null || b == null) return null;
  return +(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))).toFixed(2);
}
function accessibilityAuditV22(stats) {
  const s = stats || {}; const rows = [];
  const add = (id, label, ok, detail) => rows.push({ id, label, level: ok ? 'green' : 'yellow', detail });
  const pairs = s.contrastPairs || [['#14231f', '#ffffff', '正文'], ['#5a6d66', '#ffffff', '次要文字'],
    ['#ffffff', '#0b7a5f', '主掣'], ['#14231f', '#ff7a59', '重點掣（深字橙底）']];
  pairs.forEach(p => { const r = contrastRatioV22(p[0], p[1]);
    add('contrast-' + p[2], '對比 ' + p[2], r != null && r >= 4.5, p[0] + ' / ' + p[1] + ' = ' + r + ':1（AA 正文要 ≥4.5）'); });
  add('focus', '鍵盤焦點', s.focusVisible !== false, ':focus-visible 3px 外框，唔移除 outline');
  add('touch', '觸控目標', (s.minTouchPx == null || s.minTouchPx >= 44), '主要掣 min-height 44px；細 chip/summary 已加高');
  add('aria', 'ARIA 標籤', (s.unlabelledButtons || 0) === 0,
    s.unlabelledButtons ? s.unlabelledButtons + ' 個掣未有可讀標籤' : '圖示掣有 aria-label，狀態區 role=status');
  add('motion', '減少動畫', s.reducedMotion !== false, 'body.rm 同 prefers-reduced-motion 停動畫/轉場');
  add('zoom', '放大/大字', true, 'viewport 唔鎖 maximum-scale；長者模式大字；input 16px 防 iOS 自動放大');
  return { rows, note: '呢個係程式內自查加 docs/WCAG_AUDIT.md 人手審核記錄，唔係 WCAG 認證；真螢幕閱讀器未驗。' };
}
function jyutpingSearchV22(cues, query) {
  const q = String(query || '').trim().toLowerCase(); if (!q) return { hits: [], note: '入拼音或中文搜尋' };
  const stripTone = (x) => String(x).toLowerCase().replace(/[1-6]/g, '').replace(/\s+/g, ' ').trim();
  const qNoTone = stripTone(q); const hits = [];
  (cues || []).forEach(c => { const r = jyutpingOf(c.text || '');
    const inText = String(c.text || '').includes(query);
    const inJyut = r.text.toLowerCase().includes(q) || stripTone(r.text).includes(qNoTone);
    if (inText || inJyut) hits.push({ start: c.start, end: c.end, text: c.text, jyutping: r.text,
      coverage: r.coverage, matched: inText ? 'text' : 'jyutping' }); });
  return { hits, dictSize: jyutpingDictSize(),
    note: '拼音搜尋唔分聲調都得；字典係常用字範圍，查唔到字標 ?，唔扮全準確' };
}
function jyutpingSubtitleExportV22(cues, fmt, opts) {
  const o = opts || {}; const track = jyutpingTrack({ cues: cues || [] }, { bilingual: o.bilingual !== false });
  const format = ['srt', 'vtt', 'ass', 'ttml', 'sbv'].includes(fmt) ? fmt : 'srt';
  const conv = subtitleFormatConvert(track.cues, format, o);
  return { format, text: conv.text, styleNote: conv.styleNote, coverage: track.coverage,
    unknownChars: track.unknownChars, dictSize: track.dictSize,
    note: '拼音字幕由本機字典生成，覆蓋率 ' + Math.round(track.coverage * 100) + '%；未知字標 ?，教學/發布前逐句覆核' };
}
function parseLiveMarkersV22(text) {
  const raw = String(text || '').trim(); const markers = [];
  const push = (t, label, kind, weight) => { const sec = typeof t === 'number' ? t : parseClock(String(t));
    if (isFinite(sec) && sec >= 0) markers.push({ time: +sec.toFixed(2),
      label: String(label || '').trim() || '標記', kind: kind || 'marker',
      weight: Math.max(1, Math.min(100, +weight || 1)) }); };
  if (!raw) return { markers, format: 'empty', note: '未有標記資料' };
  if (/^[\[{]/.test(raw)) { try { const j = JSON.parse(raw); const arr = Array.isArray(j) ? j : (j.markers || j.chapters || j.danmaku || []);
      arr.forEach(x => { if (typeof x === 'number') push(x, '', 'marker', 1);
        else push(x.time != null ? x.time : (x.start != null ? x.start : x.t),
          x.label || x.title || x.text || x.content, x.kind || x.type || (x.text ? 'danmaku' : 'chapter'),
          x.weight || x.count || x.likes || 1); });
      return { markers: markers.sort((a, b) => a.time - b.time), format: 'json',
        note: 'JSON 標記已匯入；彈幕內容只用時間同權重，唔顯示用戶名' }; }
    catch (e) { /* fall through to CSV */ } }
  raw.split(/\r?\n/).forEach((line, i) => { const s = line.trim(); if (!s) return;
    if (i === 0 && /time|start|時間/i.test(s) && !/^\d/.test(s)) return;
    const parts = s.split(/[,，\t;]/).map(x => x.trim());
    if (parts.length >= 2) push(parts[0], parts[1], parts[2] || 'marker', parts[3]);
    else { const m = /^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$/.exec(s); if (m) push(m[1], m[2], 'chapter', 1); } });
  return { markers: markers.sort((a, b) => a.time - b.time), format: 'csv',
    note: 'CSV/章節清單已匯入（time,label,kind,weight）；唔自動上載，唔顯示彈幕用戶名' };
}
const LIVE_PRESETS_V22 = [
  { id: 'live-short', label: '直播轉短片 60 秒', totalSec: 60, segments: 5, ratio: '9:16', windowSec: 45 },
  { id: 'live-recap', label: '直播精華回顧 3 分鐘', totalSec: 180, segments: 8, ratio: '16:9', windowSec: 60 },
  { id: 'live-chapters', label: '章節精華（跟章節走）', totalSec: 300, segments: 10, ratio: '16:9', windowSec: 90 }];
function liveHighlightPlanV22(markers, opts) {
  const o = opts || {}; const preset = LIVE_PRESETS_V22.find(p => p.id === o.preset) || LIVE_PRESETS_V22[0];
  const list = (markers || []).slice().sort((a, b) => a.time - b.time);
  const win = o.windowSec || preset.windowSec; const segsWanted = o.segments || preset.segments;
  const chapters = list.filter(m => m.kind === 'chapter');
  const scored = list.map(m => { const near = list.filter(x => Math.abs(x.time - m.time) <= win / 2);
    return { time: m.time, label: m.label, kind: m.kind,
      score: near.reduce((a, x) => a + (x.weight || 1), 0), nearCount: near.length }; })
    .sort((a, b) => b.score - a.score);
  const picked = [];
  for (const s of scored) { if (picked.length >= segsWanted) break;
    if (picked.some(p => Math.abs(p.time - s.time) < win)) continue;
    picked.push({ start: Math.max(0, +(s.time - win / 3).toFixed(2)),
      end: +(s.time + win * 2 / 3).toFixed(2), label: s.label, score: s.score,
      reason: '標記密度高（附近 ' + s.nearCount + ' 個標記，權重 ' + s.score + '）' }); }
  picked.sort((a, b) => a.start - b.start);
  return { preset, chapters, suggestions: picked,
    note: list.length ? '高潮段係按章節/彈幕密度建議，唔保證爆紅；逐段睇返先套用' : '未有標記：先匯入章節或彈幕 CSV/JSON' };
}
const COVER_LAYOUTS_V22 = [
  { id: 'big-title', label: '大標題置中', titleScale: 1, align: 'center', band: 'middle' },
  { id: 'top-title', label: '標題置頂', titleScale: 0.85, align: 'center', band: 'top' },
  { id: 'bottom-band', label: '底部色帶', titleScale: 0.8, align: 'left', band: 'bottom' },
  { id: 'side-title', label: '側邊直排感', titleScale: 0.75, align: 'left', band: 'middle' }];
function coverVariantsV22(project, titles, opts) {
  const o = opts || {}; const base = coverPlan(project || {}, o);
  const list = (titles && titles.length ? titles : [base.title]).filter(Boolean).slice(0, 6);
  const layouts = COVER_LAYOUTS_V22.filter(l => !o.layouts || o.layouts.includes(l.id));
  const variants = [];
  list.forEach((title, ti) => layouts.forEach(layout => {
    const chars = [...String(title)].length;
    const maxChars = Math.max(6, Math.floor(base.safeBox.w / (base.dims.w * 0.11 * layout.titleScale)) * 3);
    const safe = chars <= maxChars;
    variants.push({ id: 'cover-' + (ti + 1) + '-' + layout.id, title: String(title), layout: layout.id,
      layoutLabel: layout.label, dims: base.dims, safeBox: base.safeBox, titleScale: layout.titleScale,
      align: layout.align, band: layout.band, safe, maxChars,
      warning: safe ? '' : '標題可能超出安全區（約 ' + chars + '/' + maxChars + ' 字），縮短或細字',
      fileName: safeFileStem((project || {}).title || 'essencecut') + '-cover-' + (ti + 1) + '-' +
        layout.id + '-' + base.dims.w + 'x' + base.dims.h + '.png' }); }));
  const abCsv = 'variant,title,layout,file,safe,views,clicks,ctr\n' + variants.map(v =>
    [v.id, '"' + v.title.replace(/"/g, '""') + '"', v.layout, v.fileName, v.safe ? 'yes' : 'check', '', '', ''].join(',')).join('\n') + '\n';
  return { variants, abCsv, dims: base.dims,
    note: '封面變體本機生成，A/B 清單自己填表現；唔自動上載，唔保證點擊率' };
}
function perfAuditV22(sizes) {
  const s = sizes || {}; const rows = [];
  const add = (id, label, bytes, budget, detail) => rows.push({ id, label, bytes: bytes || 0,
    kb: Math.round((bytes || 0) / 1024), budgetKb: Math.round(budget / 1024),
    level: (bytes || 0) <= budget ? 'green' : 'yellow', detail });
  add('html', 'index.html（gzip 前）', s.html, 340 * 1024, '單檔 WebApp 含全部 UI；gzip 後約三分一');
  add('core', 'core.js', s.core, 340 * 1024, '純邏輯零依賴；唔拆檔保離線簡單');
  add('i18n', 'i18n.js', s.i18n, 110 * 1024, '三語字串；即時切換唔使再載入');
  add('icons', '圖示總量', s.icons, 40 * 1024, 'PNG 多尺寸合共細；唔用外部字型/圖片');
  const total = (s.html || 0) + (s.core || 0) + (s.i18n || 0) + (s.icons || 0);
  return { rows, totalBytes: total, totalKb: Math.round(total / 1024),
    note: '首屏只載入同源靜態檔，零第三方請求；PWA 快取後離線開。真機載入時間未量度，唔扮跑分。' };
}
function seoMetaV22() {
  return { title: '精剪工坊 CantonReel Studio — 長片變精華剪接台',
    description: '免費開源、冇廣告：長影片自動剪多段精華、必有重點字、多語字幕、Timeline 微調、一片多版同發布包。原片只喺裝置處理。',
    url: 'https://matthewksc1219.github.io/essencecut-studio/',
    image: 'https://matthewksc1219.github.io/essencecut-studio/icons/icon-512.png',
    type: 'website', locale: 'zh_HK', card: 'summary',
    jsonLdType: 'SoftwareApplication', price: '0', currency: 'HKD' };
}



/* ---------- v2.3 narration / animated subs & titles / data & news cards / templates ---------- */
function narrationEstimateSec(text, rate) {
  const s = String(text || ''); const r = clamp(+rate || 1, 0.5, 2);
  const cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const words = (s.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9']+/g) || []).length;
  const pauses = (s.match(/[。！？!?；;]/g) || []).length * 0.35 + (s.match(/[，、,]/g) || []).length * 0.15;
  return Math.max(0.4, +(((cjk / 4.2) + (words / 2.5) + pauses) / r).toFixed(2));
}
function waveformPeaksV23(samples, buckets) {
  const list = Array.isArray(samples) ? samples : []; const n = Math.max(4, Math.min(200, buckets || 48));
  if (!list.length) return { peaks: [], note: '未有錄音樣本，錄完先有波形' };
  const peaks = []; const per = Math.max(1, Math.floor(list.length / n));
  for (let i = 0; i < n; i++) { let m = 0;
    for (let j = i * per; j < Math.min(list.length, (i + 1) * per); j++) m = Math.max(m, Math.abs(+list[j] || 0));
    peaks.push(+clamp(m, 0, 1).toFixed(3)); }
  const rms = Math.sqrt(list.reduce((a, x) => a + (+x || 0) * (+x || 0), 0) / list.length);
  return { peaks, rms: +rms.toFixed(4), rmsDb: rms > 0 ? +(20 * Math.log10(rms)).toFixed(1) : -99,
    note: '波形本機計算，唔上傳錄音' };
}
function narrationPlanV23(lines, opts) {
  const o = opts || {}; const list = (Array.isArray(lines) ? lines : String(lines || '').split(/\n/))
    .map(x => typeof x === 'string' ? { text: x } : x).filter(x => x && String(x.text || '').trim());
  let at = Math.max(0, +o.startAt || 0); const gap = clamp(o.gap == null ? 0.25 : +o.gap, 0, 3);
  const targetDb = clamp(o.targetDb == null ? -16 : +o.targetDb, -30, -8);
  const segments = list.map((x, i) => {
    const est = narrationEstimateSec(x.text, o.rate);
    const dur = Math.max(0.4, +(x.dur || est).toFixed(2));
    const seg = { id: x.id || 'narr-' + (i + 1), index: i, text: String(x.text).trim(),
      start: +at.toFixed(2), end: +(at + dur).toFixed(2), dur, estSec: est,
      assetName: x.assetName || '', recorded: !!x.assetName,
      gainDb: x.rmsDb == null ? 0 : +clamp(targetDb - (+x.rmsDb), -12, 12).toFixed(1),
      peaks: x.samples ? waveformPeaksV23(x.samples, 48).peaks : (x.peaks || []) };
    at += dur + gap; return seg; });
  return { segments, totalSec: segments.length ? segments[segments.length - 1].end : 0,
    recorded: segments.filter(s => s.recorded).length, targetDb,
    note: '逐段錄音只存裝置，唔上傳；咪權限要用戶批准，拒絕可改用 TTS 或匯入音檔。時間係估算，錄完以實際時長為準。' };
}
const TTS_TOOLS_V23 = [
  { id: 'system', name: '系統語音（瀏覽器 speechSynthesis）', cost: '免費', local: true,
    note: '即時預覽；廣東話聲線視裝置而定，唔保證質素，輸出錄製視瀏覽器' },
  { id: 'edge-tts', name: 'Edge TTS（桌面 edge-tts）', cost: '免費', local: false,
    install: 'pip install edge-tts', note: '要網絡連微軟服務，文字會送出；廣東話聲線可用但要自己試聽核對' },
  { id: 'piper', name: 'Piper（本機）', cost: '免費開源', local: true,
    install: 'pip install piper-tts（模型自選下載）', note: '完全本機；廣東話模型供應有限，唔扮有' },
  { id: 'espeak', name: 'eSpeak NG（本機）', cost: '免費開源', local: true,
    install: '系統套件管理員安裝 espeak-ng', note: '本機但機械聲，適合草稿唔適合成品' },
  { id: 'say', name: 'macOS say / Windows SAPI', cost: '系統內置', local: true,
    note: '桌面系統語音；聲線同廣東話支援視系統' }];
function ttsGuideV23(detected) {
  const d = detected || {};
  return { tools: TTS_TOOLS_V23.map(x => Object.assign({}, x, { available: !!d[x.id] })),
    ready: TTS_TOOLS_V23.some(x => d[x.id]),
    note: '唔自動下載工具或模型；免費/本機優先。TTS 廣東話質素未驗，逐句試聽先用，唔扮真人。' };
}
const SUB_ANIM_V23 = [
  { id: 'none', label: '無動畫', ass: '', preview: 'static' },
  { id: 'pop-word', label: '逐字彈出', ass: '\\fad(60,40)\\fscx112\\fscy112\\t(0,140,\\fscx100\\fscy100)', preview: 'pop' },
  { id: 'typewriter', label: '打字機', ass: '\\fad(40,40)', preview: 'typewriter', perChar: true },
  { id: 'slide-up', label: '滑入', ass: '\\move(960,1760,960,1680,0,220)\\fad(120,60)', preview: 'slide' },
  { id: 'keyword-zoom', label: '重點放大', ass: '\\fad(80,50)\\fscx104\\fscy104\\t(0,180,\\fscx100\\fscy100)', preview: 'zoom' }];
const SPEAKER_COLORS_V23 = ['#ffffff', '#ffe600', '#7CFC9A', '#7dd3fc', '#fda4af', '#fdba74'];
function speakerColorV23(speaker, map) {
  const m = map || {}; if (speaker && m[speaker]) return m[speaker];
  if (!speaker) return SPEAKER_COLORS_V23[0];
  let h = 0; for (const ch of String(speaker)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return SPEAKER_COLORS_V23[1 + (h % (SPEAKER_COLORS_V23.length - 1))];
}
function subtitleAnimPlanV23(cues, presetId, opts) {
  const o = opts || {}; const preset = SUB_ANIM_V23.find(p => p.id === presetId) || SUB_ANIM_V23[0];
  const reduced = !!o.reduceMotion;
  const items = (cues || []).map(c => {
    const text = String(c.text || ''); const dur = Math.max(0.1, (+c.end || 0) - (+c.start || 0));
    const chars = [...text].length;
    return { start: +c.start || 0, end: +c.end || 0, text, speaker: c.speaker || '',
      color: speakerColorV23(c.speaker, o.speakerColors),
      assTag: reduced ? '\\fad(80,80)' : preset.ass,
      preview: reduced ? 'fade' : preset.preview,
      charMs: preset.perChar && !reduced ? Math.max(30, Math.floor(dur * 1000 / Math.max(1, chars))) : 0 }; });
  return { preset: preset.id, label: preset.label, reduced, items,
    note: reduced ? '減少動畫：只淡入淡出，唔彈唔滑' : '原創 preset；桌面 ASS 同預覽近似一致，逐字效果以 ASS 播放器支援為準' };
}
function cuesToASSAnimV23(cues, presetId, opts) {
  const o = opts || {}; const w = o.w || 1080, h = o.h || 1920;
  const plan = subtitleAnimPlanV23(cues, presetId, o);
  const at = s => { s = Math.max(0, +s || 0);
    return Math.floor(s / 3600) + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' +
      String(Math.floor(s % 60)).padStart(2, '0') + '.' + String(Math.round((s - Math.floor(s)) * 100)).padStart(2, '0'); };
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return '&H00FFFFFF';
    const v = m[1]; return '&H00' + v.slice(4, 6) + v.slice(2, 4) + v.slice(0, 2); };
  let out = '[Script Info]\nTitle: CantonReel animated subtitles\nScriptType: v4.00+\nPlayResX: ' + w +
    '\nPlayResY: ' + h + '\n\n[V4+ Styles]\n' +
    'Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginV, Outline, Shadow\n' +
    'Style: Default,Noto Sans TC,' + Math.max(28, Math.floor(Math.min(w, h) / 24)) + ',&H00FFFFFF,&H00000000,&H80000000,1,2,60,2,1\n\n[Events]\n' +
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  out += plan.items.map(x => 'Dialogue: 0,' + at(x.start) + ',' + at(x.end) + ',Default,' +
    String(x.speaker || '').replace(/,/g, ' ') + ',0,0,0,,{' + x.assTag + '\\c' + hex(x.color) + '}' +
    x.text.replace(/\n/g, '\\N')).join('\n') + '\n';
  return { text: out, plan, note: plan.note };
}
const TITLE_ANIM_V23 = [
  { id: 'lower-third', label: '下三分一', band: 'lower', anim: 'slide' },
  { id: 'chapter', label: '章節標題', band: 'middle', anim: 'fade' },
  { id: 'scripture', label: '經文標題', band: 'middle', anim: 'fade', scripture: true },
  { id: 'top-bar', label: '頂部標題條', band: 'top', anim: 'slide' }];
function titleAnimPlanV23(items, opts) {
  const o = opts || {}; const w = o.w || 1080, h = o.h || 1920;
  const brand = o.brand || {}; const reduced = !!o.reduceMotion;
  const list = (items || []).map((x, i) => {
    const preset = TITLE_ANIM_V23.find(p => p.id === x.preset) || TITLE_ANIM_V23[0];
    const title = String(x.title || ''); const chars = [...title].length;
    const maxChars = Math.max(6, Math.floor(w * 0.84 / (Math.min(w, h) * 0.062)));
    return { id: x.id || 'title-' + (i + 1), preset: preset.id, label: preset.label,
      title, subtitle: String(x.subtitle || ''), start: Math.max(0, +x.start || 0),
      dur: clamp(+x.dur || 3, 0.8, 15), band: preset.band,
      anim: reduced ? 'fade' : preset.anim, color: brand.color || '#0b5d4e',
      accent: brand.accent || '#f59e0b', safe: chars <= maxChars, maxChars,
      warning: chars <= maxChars ? '' : '標題可能超出安全區（約 ' + chars + '/' + maxChars + ' 字）' }; });
  return { items: list, note: '原創標題動畫，配合品牌套件顏色；減少動畫只淡入。經文標題要核對出處，唔改經文原話。' };
}
function textFitV23(text, boxW, fontPx) {
  const s = String(text || ''); const est = [...s].reduce((a, ch) =>
    a + (/[\u3400-\u9fff\uf900-\ufaff]/.test(ch) ? fontPx : fontPx * 0.55), 0);
  const lines = Math.max(1, Math.ceil(est / Math.max(1, boxW)));
  return { fits: lines <= 3, lines, estWidth: Math.round(est),
    suggestedPx: lines > 3 ? Math.max(16, Math.floor(fontPx * 3 / lines)) : fontPx };
}
function dataCardPlanV23(input, opts) {
  const o = opts || {}; const w = o.w || 1080, h = o.h || 1920; const x = input || {};
  const kind = ['number', 'bar', 'list', 'qr'].includes(x.kind) ? x.kind : 'number';
  const title = String(x.title || '重點數字'); const fit = textFitV23(title, w * 0.82, Math.min(w, h) * 0.07);
  const rows = (x.rows || []).slice(0, 8).map(r => ({ label: String(r.label || ''),
    value: +r.value || 0, display: String(r.display == null ? r.value : r.display) }));
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value)));
  rows.forEach(r => r.barPct = Math.round(Math.abs(r.value) / max * 100));
  const qr = kind === 'qr' ? qrSvg(String(x.qrText || x.url || ''), 8) : null;
  return { kind, title, value: String(x.value == null ? '' : x.value), unit: String(x.unit || ''),
    rows, items: (x.items || []).slice(0, 8).map(String), qrOk: qr ? qr.ok : null,
    qrSvg: qr && qr.ok ? qr.svg : '', fit, start: Math.max(0, +x.start || 0),
    dur: clamp(+x.dur || 4, 1, 20),
    note: kind === 'qr' && qr && !qr.ok ? 'QR 內容太長或空白，縮短再試' :
      '圖卡本機生成入 Timeline；數字來源要自己核實，唔扮統計權威' };
}
function newsModePlanV23(input, opts) {
  const o = opts || {}; const x = input || {};
  const items = (x.items || []).slice(0, 12).map((it, i) => ({
    title: String(it.title || ('重點 ' + (i + 1))), source: String(it.source || ''),
    time: String(it.time || ''), body: String(it.body || ''),
    missingSource: !String(it.source || '').trim() }));
  const ticker = items.map(it => it.title).join('　·　');
  let at = 0; const segments = [];
  segments.push({ kind: 'headline', start: 0, dur: 3, title: String(x.headline || '資訊提要'),
    source: String(x.source || '') }); at = 3;
  items.forEach(it => { segments.push({ kind: 'news-item', start: at, dur: clamp(+o.itemSec || 6, 3, 20),
    title: it.title, source: it.source, time: it.time, body: it.body }); at += segments[segments.length - 1].dur; });
  return { headline: String(x.headline || ''), source: String(x.source || ''), items, ticker,
    segments, totalSec: at, missingSources: items.filter(i => i.missingSource).length,
    note: '借鑑資訊短片模式（標題條/來源標籤/跑馬燈/重點卡/提要先行），唔抄任何品牌畫面；來源逐項記錄，缺來源會標示，唔扮已核實。' };
}
function interactiveCardPlanV23(kind, opts) {
  const o = opts || {}; const k = ['poll', 'question', 'comment', 'subscribe'].includes(kind) ? kind : 'question';
  const defaults = { poll: '你揀邊個？留言話我知', question: '你點睇？', comment: '留言分享你嘅經歷',
    subscribe: '訂閱追看下一集' };
  const text = String(o.text || defaults[k]);
  return { kind: k, text, options: (o.options || []).slice(0, 4).map(String),
    start: Math.max(0, +o.start || 0), dur: clamp(+o.dur || 4, 1, 15),
    fit: textFitV23(text, (o.w || 1080) * 0.82, Math.min(o.w || 1080, o.h || 1920) * 0.06),
    note: '互動圖卡只係畫面引導，唔係平台真投票/訂閱功能；唔自動上載。' };
}
const SFX_SOURCES_V23 = [
  { name: 'Pixabay Sound Effects', url: 'https://pixabay.com/sound-effects/', licence: 'Pixabay 內容授權（逐條睇）' },
  { name: 'Freesound', url: 'https://freesound.org/', licence: '逐條 CC 授權，留意署名/非商業' },
  { name: 'Openverse Audio', url: 'https://openverse.org/audio', licence: '逐條 CC 授權' },
  { name: '自己錄製', url: '', licence: '自己版權最穩' }];
function sfxPlanV23(marks, opts) {
  const list = (marks || []).slice(0, 60).map((m, i) => ({
    id: m.id || 'sfx-' + (i + 1), name: String(m.name || ''), at: Math.max(0, +m.at || 0),
    label: String(m.label || m.name || '音效'), licence: String(m.licence || ''),
    source: String(m.source || ''), volume: clamp(m.volume == null ? 0.7 : +m.volume, 0, 1.5),
    warning: m.licence ? '' : '未記錄授權，出片前補返來源同授權' }));
  return { marks: list, sources: SFX_SOURCES_V23,
    unlicensed: list.filter(m => m.warning).length,
    note: '唔內置未授權音效；免費來源逐條核對授權，批量套用到標記點。' };
}
const PROJECT_TEMPLATES_V23 = [
  { id: 'sermon', label: '講道精華', mode: 'sermon', format: '9:16', targetSec: 60,
    subAnim: 'keyword-zoom', titlePreset: 'scripture', brand: 'church', purpose: 'church' },
  { id: 'teaching', label: '教學精華', mode: 'teaching', format: '16:9', targetSec: 180,
    subAnim: 'slide-up', titlePreset: 'chapter', brand: 'institution', purpose: 'teach' },
  { id: 'interview', label: '訪談精華', mode: 'interview', format: '9:16', targetSec: 90,
    subAnim: 'pop-word', titlePreset: 'lower-third', brand: 'personal', purpose: 'share' },
  { id: 'news', label: '新聞資訊', mode: 'general', format: '9:16', targetSec: 60,
    subAnim: 'typewriter', titlePreset: 'top-bar', brand: 'institution', purpose: 'news' },
  { id: 'live', label: '直播精華', mode: 'general', format: '9:16', targetSec: 60,
    subAnim: 'pop-word', titlePreset: 'lower-third', brand: 'personal', purpose: 'share' }];
function applyProjectTemplateV23(project, templateId) {
  const tpl = PROJECT_TEMPLATES_V23.find(x => x.id === templateId) || PROJECT_TEMPLATES_V23[0];
  const p = JSON.parse(JSON.stringify(project || {}));
  p.templateV23 = tpl.id; p.format = tpl.format; p.targetSec = tpl.targetSec;
  p.purpose = tpl.purpose; p.subAnim = tpl.subAnim; p.titlePreset = tpl.titlePreset;
  p.modeStrategy = tpl.mode;
  const brand = (typeof BRAND_PRESETS !== 'undefined' ? BRAND_PRESETS : []).find(b => b.id === tpl.brand);
  if (brand) p.brandKit = brandKitSanitize(Object.assign({}, brand));
  return { project: p, template: tpl,
    note: '範本只套設定/字幕動畫/標題/品牌，唔郁你嘅片段同字幕內容' };
}
function templateExportV23(project) {
  const p = sanitizeProject(JSON.parse(JSON.stringify(project || {})));
  const tpl = { kind: 'cantonreel-template-v23', version: VERSION, templateV23: p.templateV23 || '',
    format: p.format, targetSec: p.targetSec, purpose: p.purpose, subAnim: p.subAnim || 'none',
    titlePreset: p.titlePreset || 'lower-third', brandKit: p.brandKit || null,
    graphicsV23: p.graphicsV23 || [], subTracksStyle: (p.subTracks || []).map(t => ({ lang: t.lang, style: t.style })) };
  return { text: JSON.stringify(tpl, null, 2), template: tpl, note: '範本匯出剔除 Key 同媒體，唔包原片' };
}
function templateImportV23(text, project) {
  let tpl; try { tpl = JSON.parse(text); } catch (e) { return { ok: false, note: '範本檔唔係有效 JSON' }; }
  if (!tpl || tpl.kind !== 'cantonreel-template-v23') return { ok: false, note: '唔係 CantonReel 範本檔' };
  const p = JSON.parse(JSON.stringify(project || {}));
  ['templateV23', 'format', 'targetSec', 'purpose', 'subAnim', 'titlePreset', 'brandKit', 'graphicsV23']
    .forEach(k => { if (tpl[k] !== undefined) p[k] = tpl[k]; });
  return { ok: true, project: sanitizeProject(p), note: '範本已套用設定，片段同字幕內容保留' };
}
function graphicsPlanV23(project) {
  const p = project || {}; const items = [];
  (p.graphicsV23 || []).forEach((g, i) => items.push(Object.assign({ id: g.id || 'gfx-' + (i + 1) }, g)));
  (p.titleAnimsV23 || []).forEach((g, i) => items.push(Object.assign({ id: g.id || 'title-' + (i + 1), kind: 'title' }, g)));
  if (p.newsV23 && p.newsV23.headline) items.push({ id: 'news-headline', kind: 'news', start: 0,
    dur: Math.min(8, p.newsV23.totalSec || 8), title: p.newsV23.headline,
    source: p.newsV23.source || '', ticker: p.newsV23.ticker || '' });
  return items.filter(g => g && (g.title || g.text || g.value))
    .map(g => Object.assign({}, g, { start: Math.max(0, +g.start || 0), dur: clamp(+g.dur || 4, 0.8, 30) }))
    .sort((a, b) => a.start - b.start);
}
function graphicsAtV23(project, time, w, h) {
  return graphicsPlanV23(project).filter(g => time >= g.start && time < g.start + g.dur)
    .map(g => Object.assign({}, g, { progress: clamp((time - g.start) / g.dur, 0, 1),
      enter: clamp((time - g.start) / 0.45, 0, 1) }));
}

/* ---------- v2.4 QC / media library / batch / schedule / multilang / covers / learning / import ---------- */
function qcReportV24(input) {
  const x = input || {}; const frames = x.frames || []; const audio = x.audio || {};
  const file = x.file || {}; const cues = x.cues || []; const checks = [];
  const add = (id, level, detail, fix) => checks.push({ id, level, detail, fix });
  const black = frames.filter(f => (+f.luma || 0) < 8);
  add('black', black.length ? 'red' : 'green',
    black.length ? black.length + ' 個抽幀近乎全黑（' + black.map(f => (+f.t || 0).toFixed(1) + 's').join(', ') + '）' : '抽幀未見黑幀',
    black.length ? '檢查該時間素材/轉場，換鏡或加圖卡' : '');
  let freeze = 0;
  for (let i = 1; i < frames.length; i++)
    if (frames[i].hash && frames[i].hash === frames[i-1].hash) freeze++;
  add('freeze', freeze >= 2 ? 'yellow' : 'green',
    freeze ? freeze + ' 組相鄰抽幀相同（可能凍結幀或靜態圖卡）' : '未見凍結幀',
    freeze >= 2 ? '確認係咪圖卡定格；唔係就檢查素材同輸出' : '');
  const unsafe = cues.filter(c => (c.yRatio != null && +c.yRatio > 0.92) ||
    String(c.text || '').split(/\n/).length > 2 || [...String(c.text || '')].length > 42);
  add('subtitle-safe', unsafe.length ? 'yellow' : 'green',
    unsafe.length ? unsafe.length + ' 句字幕可能出安全區或太長' : '字幕安全區檢查通過',
    unsafe.length ? '縮短字幕/拆句，避開平台底部介面' : '');
  const sync = audio.syncOffsetSec == null ? null : +audio.syncOffsetSec;
  add('sync', sync == null ? 'yellow' : Math.abs(sync) <= 0.12 ? 'green' : 'red',
    sync == null ? '未量度音畫同步（估算要桌面 QC 或人手核對）' : '音畫偏移估算 ' + sync.toFixed(2) + ' 秒',
    sync != null && Math.abs(sync) > 0.12 ? '用字幕偏移批量修正或重新對齊音軌' : '');
  const lufs = audio.lufs == null ? null : +audio.lufs;
  add('loudness', lufs == null ? 'yellow' : (lufs >= -19 && lufs <= -13) ? 'green' : 'yellow',
    lufs == null ? '未量度響度' : '響度 ' + lufs.toFixed(1) + ' LUFS（社交目標約 -16）',
    lufs != null && (lufs < -19 || lufs > -13) ? '用音訊修復響度 preset 重新輸出' : '');
  const peak = audio.peakDb == null ? null : +audio.peakDb;
  add('peak', peak == null ? 'yellow' : peak <= -1 ? 'green' : 'red',
    peak == null ? '未量度峰值' : '峰值 ' + peak.toFixed(1) + ' dB',
    peak != null && peak > -1 ? '加壓限/降低音量避免爆音' : '');
  const durDiff = (file.duration != null && file.expectedDuration != null)
    ? Math.abs(+file.duration - +file.expectedDuration) : null;
  const intact = (+file.size || 0) > 0 && (durDiff == null || durDiff <= 1.5);
  add('integrity', intact ? 'green' : 'red',
    intact ? '檔案完整（' + Math.round((+file.size || 0) / 1024) + ' KB' +
      (durDiff != null ? '，時長差 ' + durDiff.toFixed(1) + ' 秒' : '') + '）'
      : '檔案可能損壞或時長唔符（差 ' + (durDiff == null ? '?' : durDiff.toFixed(1)) + ' 秒）',
    intact ? '' : '重新輸出，唔好用損壞檔發布');
  const score = Math.max(0, 100 - checks.reduce((a, c) =>
    a + (c.level === 'red' ? 25 : c.level === 'yellow' ? 8 : 0), 0));
  return { checks, score, grade: score >= 90 ? 'pass' : score >= 70 ? 'review' : 'fail',
    framesChecked: frames.length,
    note: 'QC 係抽幀+量度估算，唔代替逐幀人手檢查；音畫同步係估算。' };
}
function mediaLibraryV24(items, opts) {
  const o = opts || {}; const used = new Set(o.usedIds || []);
  const list = (items || []).map((m, i) => ({ id: m.id || 'media-' + (i + 1),
    name: m.name || '', kind: m.kind || m.type || '', size: +m.size || 0,
    dur: +m.dur || +m.duration || 0, hash: m.hash || '',
    tags: m.tags || [], favourite: !!m.favourite, used: used.has(m.id) }));
  const groups = {};
  list.forEach(m => { const key = m.hash ? 'h:' + m.hash
    : 's:' + m.size + ':' + Math.round(m.dur * 10) + ':' +
      m.name.toLowerCase().replace(/\s*\(\d+\)(?=\.)/, '');
    (groups[key] = groups[key] || []).push(m.id); });
  const duplicates = Object.entries(groups).filter(([, v]) => v.length > 1)
    .map(([key, ids]) => ({ key, ids }));
  const q = String(o.query || '').toLowerCase();
  const filtered = list.filter(m => (!q || m.name.toLowerCase().includes(q) ||
      m.tags.join(' ').toLowerCase().includes(q)) &&
    (!o.tag || m.tags.includes(o.tag)) && (!o.favouritesOnly || m.favourite));
  return { items: filtered, total: list.length, duplicates,
    unused: list.filter(m => !m.used).map(m => m.id),
    totalSize: list.reduce((a, m) => a + m.size, 0),
    note: '只存索引（檔名/大小/時長/標籤），原片唔上傳；重複偵測用 hash 或大小+時長+檔名，刪檔前人手確認。' };
}
function batchProjectsV24(projects) {
  const items = (projects || []).map((p, i) => {
    const missing = (p.missingMedia || []).length;
    const status = p.error ? 'failed' : missing ? 'blocked' : (p.status || 'queued');
    return { id: p.id || 'project-' + (i + 1), title: p.title || '項目 ' + (i + 1),
      status, missingMedia: missing, error: p.error || '',
      publishPack: ['影片', '封面', '標題簡介', 'hashtag', '章節', '字幕 SRT/VTT', '剪接清單']
        .map(name => ({ name, ready: status !== 'failed' && status !== 'blocked' })) }; });
  return { items, queued: items.filter(x => x.status === 'queued').length,
    blocked: items.filter(x => x.status === 'blocked').length,
    failed: items.filter(x => x.status === 'failed').length,
    note: '逐項隔離：一個項目失敗/缺片唔停其他項目；唔自動上載。' };
}
function renderScheduleV24(jobs, opts) {
  const o = opts || {}; const startAt = o.startAt ? new Date(o.startAt).getTime() : Date.now();
  let at = startAt;
  const items = (jobs || []).map((j, i) => {
    const est = Math.max(1, +j.estSec || 60);
    const item = { id: j.id || 'job-' + (i + 1), title: j.title || '渲染 ' + (i + 1),
      status: o.paused ? 'paused' : (j.status || 'scheduled'),
      scheduledAt: new Date(at).toISOString(), estSec: est };
    at += est * 1000; return item; });
  const done = items.filter(x => x.status === 'done').length;
  return { items, paused: !!o.paused, totalEstSec: items.reduce((a, x) => a + x.estSec, 0),
    notification: { fileName: 'cantonreel-render-done.txt',
      text: 'CantonReel 渲染佇列：' + done + '/' + items.length + ' 完成。' +
        items.map(x => '\n- ' + x.title + '｜' + x.status + '｜' + x.scheduledAt).join('') },
    note: '排程係桌面佇列計劃；WebApp 唔扮背景渲染，關頁唔會繼續出片。' };
}
function multilangAlignV24(tracks, opts) {
  const o = opts || {}; const list = tracks || [];
  const base = list[0] ? (list[0].cues || []) : [];
  const rows = list.map(tr => {
    const cues = tr.cues || [];
    let maxDrift = 0, missing = 0;
    cues.forEach((c, i) => { if (!String(c.text || '').trim()) missing++;
      if (base[i]) maxDrift = Math.max(maxDrift, Math.abs((+c.start || 0) - (+base[i].start || 0))); });
    return { lang: tr.lang || '?', cues: cues.length, missing,
      countDiff: cues.length - base.length, maxDriftSec: +maxDrift.toFixed(2),
      aligned: cues.length === base.length && maxDrift <= 0.5 && missing === 0 }; });
  const narration = ['zh-Hant', 'zh-CN', 'en'].map(lang => ({ lang,
    ready: (o.narrationLangs || []).includes(lang) }));
  return { rows, narration, allAligned: rows.every(r => r.aligned),
    note: '對齊檢查比較句數/起點漂移/空譯；缺譯要補，唔自動亂譯。' };
}
function chapterCoversV24(chapters, opts) {
  const o = opts || {}; const w = o.w || 1080, h = o.h || 1920;
  const items = (chapters || []).map((c, i) => {
    const start = +c.start || 0; const dur = Math.max(1, (+c.end || start + 30) - start);
    const candidates = [0.15, 0.4, 0.65].map(f => +(start + dur * f).toFixed(2));
    const fit = textFitV23(c.title || '', w * 0.82, Math.min(w, h) * 0.07);
    return { index: i, title: c.title || '章節 ' + (i + 1), start, candidates,
      pick: candidates[1], titleSafe: fit.fits, suggestedPx: fit.suggestedPx,
      fileName: 'chapter-' + String(i + 1).padStart(2, '0') + '-cover.png' }; });
  return { items, note: '每章三個抽幀候選時間，揀唔眨眼/唔黑幀嗰張；標題安全區已檢查。' };
}
const LEARN_FEATURES_V24 = ['keyword', 'emotion', 'info', 'structure', 'brevity'];
function learnWeightsV24(feedback, base) {
  const weights = {}; LEARN_FEATURES_V24.forEach(k =>
    weights[k] = clamp(base && base[k] != null ? +base[k] : 1, 0.3, 2));
  const counts = { accept: 0, reject: 0 };
  (feedback || []).forEach(f => {
    const delta = f.accepted ? 0.12 : -0.12;
    if (f.accepted) counts.accept++; else counts.reject++;
    (f.features || []).forEach(k => { if (k in weights)
      weights[k] = +clamp(weights[k] + delta, 0.3, 2).toFixed(2); }); });
  const reasons = LEARN_FEATURES_V24.map(k => ({ feature: k, weight: weights[k],
    label: weights[k] > 1.05 ? '你較常接受呢類段，已加重' :
      weights[k] < 0.95 ? '你較常拒絕呢類段，已減輕' : '中性' }));
  return { weights, counts, reasons,
    note: '學習只存本機權重，唔上傳；可一鍵重置返 1.0。' };
}
function parseYouTubeChaptersV24(text) {
  const chapters = [];
  String(text || '').split(/\n/).forEach(line => {
    const m = line.trim().match(/^(?:[-•]\s*)?(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—:：]?\s+(.+)$/);
    if (!m) return;
    const parts = m[1].split(':').map(Number);
    const start = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2]
      : parts[0] * 60 + parts[1];
    chapters.push({ start, title: m[2].trim() }); });
  chapters.sort((a, b) => a.start - b.start);
  chapters.forEach((c, i) => c.end = chapters[i + 1] ? chapters[i + 1].start : null);
  return { chapters, note: '只解析你貼上嘅章節文字，唔下載影片、唔繞過平台限制。' };
}
function podcastRssV24(xml) {
  const items = []; const s = String(xml || '');
  const re = /<item>([\s\S]*?)<\/item>/g; let m;
  while ((m = re.exec(s)) && items.length < 100) {
    const body = m[1];
    const pick = tag => { const r = body.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>'));
      return r ? r[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
    const enc = body.match(/<enclosure[^>]*url="([^"]+)"/);
    items.push({ title: pick('title'), pubDate: pick('pubDate'),
      audioUrl: enc ? enc[1] : '', duration: pick('itunes:duration') }); }
  return { items, note: '只解析本機貼上/匯入嘅 RSS 清單，唔自動下載音檔；下載前確認你有權使用。' };
}
function shiftCuesV24(cues, offsetMs) {
  const off = (+offsetMs || 0) / 1000;
  return (cues || []).map(c => Object.assign({}, c, {
    start: +Math.max(0, (+c.start || 0) + off).toFixed(3),
    end: +Math.max(0.1, (+c.end || 0) + off).toFixed(3) }));
}

/* ---------- v2.5 text edit / mixer / animated image / quote wall / chapters / style wall / audio edition / command palette ---------- */
function textEditV25(cues, opts) {
  const o = opts || {};
  const list = (cues || []).map((c, i) => ({ id: c.id || 'cue-' + (i + 1), index: i,
    start: +c.start || 0, end: +c.end || (+c.start || 0) + 2, text: String(c.text || ''),
    speaker: c.speaker || '' }));
  const del = new Set(o.deleteIds || []); const keepOnly = o.keepIds && o.keepIds.length ? new Set(o.keepIds) : null;
  const q = String(o.search || '').trim();
  const marked = q ? list.filter(c => c.text.includes(q)).map(c => c.id) : [];
  if (o.markAction === 'delete') marked.forEach(id => del.add(id));
  let kept = list.filter(c => !del.has(c.id) && (!keepOnly || keepOnly.has(c.id)));
  if (Array.isArray(o.order) && o.order.length) {
    const rank = {}; o.order.forEach((id, i) => rank[id] = i);
    kept = kept.slice().sort((a, b) => (rank[a.id] == null ? 999 + a.index : rank[a.id]) -
      (rank[b.id] == null ? 999 + b.index : rank[b.id])); }
  let at = 0;
  const segments = kept.map(c => { const dur = Math.max(0.1, c.end - c.start);
    const seg = { id: c.id, sourceStart: c.start, sourceEnd: c.end, text: c.text,
      speaker: c.speaker, previewStart: +at.toFixed(2), previewEnd: +(at + dur).toFixed(2) };
    at += dur; return seg; });
  return { segments, deleted: list.filter(c => del.has(c.id)).map(c => c.id), marked,
    totalSec: +at.toFixed(2), original: list,
    undo: { deleteIds: [], order: list.map(c => c.id) },
    note: '選字/選句只生成剪切清單，唔改逐字稿原話；刪除可還原，排序只改預覽次序。' };
}
const MIXER_TRACKS_V25 = ['voice', 'music', 'narration', 'sfx'];
const EQ_PRESETS_V25 = {
  flat: { label: '平直', bass: 0, mid: 0, treble: 0 },
  voice: { label: '人聲清晰', bass: -2, mid: 3, treble: 2 },
  warm: { label: '溫暖', bass: 3, mid: 0, treble: -2 },
  bright: { label: '明亮', bass: -1, mid: 1, treble: 4 },
  podcast: { label: '播客', bass: 1, mid: 2, treble: 1 } };
function mixerV25(tracks, opts) {
  const o = opts || {}; const src = tracks || {};
  const anySolo = MIXER_TRACKS_V25.some(k => src[k] && src[k].solo);
  const rows = MIXER_TRACKS_V25.map(k => { const t = src[k] || {};
    const eq = EQ_PRESETS_V25[t.eq] || EQ_PRESETS_V25.flat;
    const muted = !!t.mute || (anySolo && !t.solo);
    const volumeDb = clamp(t.volumeDb == null ? (k === 'music' ? -12 : 0) : +t.volumeDb, -60, 12);
    const pan = clamp(+t.pan || 0, -1, 1);
    const gain = muted ? 0 : Math.pow(10, volumeDb / 20);
    const left = +(gain * Math.cos((pan + 1) * Math.PI / 4)).toFixed(3);
    const right = +(gain * Math.sin((pan + 1) * Math.PI / 4)).toFixed(3);
    const filters = ['volume=' + volumeDb.toFixed(1) + 'dB',
      'pan=stereo|c0=' + left + '*c0|c1=' + right + '*c1'];
    if (eq.bass) filters.push('bass=g=' + eq.bass);
    if (eq.treble) filters.push('treble=g=' + eq.treble);
    if (eq.mid) filters.push('equalizer=f=1200:width_type=o:width=1:g=' + eq.mid);
    return { id: k, volumeDb, pan, mute: !!t.mute, solo: !!t.solo, muted,
      eq: t.eq || 'flat', gain: +gain.toFixed(3), left, right,
      ffmpeg: muted ? 'anullsrc' : filters.join(',') }; });
  const duckDb = clamp(o.duckDb == null ? -10 : +o.duckDb, -24, 0);
  const curve = (o.voiceRanges || [{ start: 0, end: 10 }]).flatMap(r => [
    { t: Math.max(0, (+r.start || 0) - 0.3), musicDb: rows[1].volumeDb },
    { t: +r.start || 0, musicDb: rows[1].volumeDb + duckDb },
    { t: +r.end || 0, musicDb: rows[1].volumeDb + duckDb },
    { t: (+r.end || 0) + 0.5, musicDb: rows[1].volumeDb }]);
  return { tracks: rows, duckDb, duckCurve: curve,
    ffmpegMix: 'amix=inputs=' + rows.filter(r => !r.muted).length + ':duration=longest:normalize=0',
    note: '獨奏時其他軌自動靜音；聲像用等功率 pan；桌面用同一組 FFmpeg filter 真混音。' };
}
function animatedImagePlanV25(opts) {
  const o = opts || {}; const format = o.format === 'webp' ? 'webp' : 'gif';
  const dur = clamp(+o.durSec || 3, 0.5, 30); const w = Math.round(clamp(+o.width || 480, 120, 1080));
  const ratio = o.ratio || '9:16'; const parts = ratio.split(':').map(Number);
  const h = Math.round(w * (parts[1] || 16) / (parts[0] || 9) / 2) * 2;
  const fps = Math.round(clamp(+o.fps || 12, 4, 30));
  const frames = Math.round(dur * fps);
  const bytesPerFrame = w * h * (format === 'gif' ? 0.11 : 0.045);
  const estBytes = Math.round(frames * bytesPerFrame);
  const warnings = [];
  if (estBytes > 8 * 1024 * 1024) warnings.push('預計超過 8MB，建議減闊度/fps/時長或用 WebP');
  if (dur > 10) warnings.push('超過 10 秒動圖好大，考慮短片');
  return { format, durSec: dur, width: w, height: h, fps, frames, estBytes,
    estMB: +(estBytes / 1048576).toFixed(2), warnings,
    fileName: 'cantonreel-clip.' + format,
    desktop: 'python3 desktop/essencecut.py --animated-image 片.mp4 --out cantonreel-clip.' + format +
      ' --anim-format ' + format + ' --anim-width ' + w + ' --anim-fps ' + fps,
    note: '大小係估算，實際視畫面複雜度；GIF 256 色，WebP 細啲但舊平台支援較弱。' };
}
function quoteWallV25(items, brand, opts) {
  const o = opts || {}; const kit = brandKitSanitize(brand || {});
  const selected = o.selected && o.selected.length ? new Set(o.selected) : null;
  const cards = (items || []).map((x, i) => {
    const text = String(x.text || x.quote || x.title || x).trim();
    const fit = quoteTextFit(text, 1080, 1080);
    return { id: x.id || 'quote-' + (i + 1), index: i, text,
      ref: x.ref || ((detectScriptureRefs(text)[0] || {}).ref || ''),
      start: +x.start || 0, fits: fit.fits, fontSize: fit.fontSize, lines: fit.lines,
      color: kit.color, accent: kit.accent, logoName: kit.logoName,
      selected: !selected || selected.has(x.id || 'quote-' + (i + 1)),
      fileName: 'quote-wall-' + String(i + 1).padStart(2, '0') + '.png' }; })
    .filter(c => c.text);
  const chosen = cards.filter(c => c.selected);
  return { cards, chosen: chosen.length, zipName: 'cantonreel-quote-wall.zip',
    zipEntries: chosen.map(c => c.fileName),
    note: '金句牆揀選後批量下載 ZIP，品牌套件顏色/標誌跟隨；經文出處逐張核對。' };
}
function autoChapterTitlesV25(cues, opts) {
  const o = opts || {}; const list = (cues || []).filter(c => String(c.text || '').trim());
  if (!list.length) return { chapters: [], timecodes: '', note: '未有逐字稿，唔亂作章節。' };
  const total = Math.max(...list.map(c => +c.end || +c.start || 0));
  const wanted = Math.round(clamp(+o.count || Math.max(2, Math.round(total / 300)), 1, 30));
  const bounds = [0];
  for (let i = 1; i < wanted; i++) {
    const target = total * i / wanted; let best = null, bestScore = -1;
    list.forEach((c, j) => { if (j === 0) return;
      const gap = (+c.start || 0) - (+list[j - 1].end || 0);
      const score = gap * 10 - Math.abs((+c.start || 0) - target) / 60;
      if (Math.abs((+c.start || 0) - target) < total / wanted * 0.6 && score > bestScore) {
        bestScore = score; best = +c.start || 0; } });
    bounds.push(best == null ? target : best); }
  const chapters = bounds.map((start, i) => {
    const end = i + 1 < bounds.length ? bounds[i + 1] : total;
    const inside = list.filter(c => (+c.start || 0) >= start && (+c.start || 0) < end);
    const words = {};
    inside.forEach(c => String(c.text).replace(/[，。！？、；：,.!?;:\s]/g, ' ')
      .split(' ').filter(w => w.length >= 2).forEach(w => words[w] = (words[w] || 0) + 1));
    const top = Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
    const first = inside[0] ? String(inside[0].text).slice(0, 18) : '';
    return { start: +start.toFixed(1), end: +end.toFixed(1),
      title: top.length ? top.join('・') : (first || '章節 ' + (i + 1)),
      editable: true, cueCount: inside.length }; });
  const tc = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    return (h ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); };
  return { chapters, timecodes: chapters.map(c => tc(c.start) + ' ' + c.title).join('\n'),
    note: '章節按停頓同主題詞建議，標題可改；唔保證分段啱你心水。' };
}
function subtitleStyleWallV25(opts) {
  const o = opts || {}; const sample = o.sample || '金句字幕預覽 Subtitle';
  const bgHex = o.bgHex || '#22303a';
  const rows = SUB_STYLE_PRESETS.map(p => {
    const ratio = contrastRatioV22(p.color, bgHex);
    return { id: p.id, label: p.label, sample, color: p.color, bg: p.bg,
      size: p.size, contrast: ratio, contrastOk: ratio != null && ratio >= 4.5,
      safe: p.size >= 0.95, note: ratio != null && ratio >= 4.5 ? '對比達 AA' : '對比偏低，建議加底/描邊' }; });
  return { rows, recommended: (rows.find(r => r.contrastOk && r.size >= 1.1) || rows[0]).id,
    note: '並排預覽一撳套用；對比以樣本背景計，實際畫面唔同要再睇。' };
}
function audioEditionPlanV25(opts) {
  const o = opts || {}; const format = o.format === 'm4a' ? 'm4a' : 'mp3';
  const bitrate = Math.round(clamp(+o.bitrateKbps || 128, 64, 320));
  const dur = Math.max(0, +o.durSec || 0);
  const chapters = (o.chapters || []).map((c, i) => ({ start: +c.start || 0,
    title: c.title || '章節 ' + (i + 1) }));
  const meta = [';FFMETADATA1', 'title=' + (o.title || 'CantonReel 播客版')].concat(
    chapters.flatMap((c, i) => ['[CHAPTER]', 'TIMEBASE=1/1000',
      'START=' + Math.round(c.start * 1000),
      'END=' + Math.round(((chapters[i + 1] || {}).start || dur || c.start + 60) * 1000),
      'title=' + c.title])).join('\n');
  return { format, bitrateKbps: bitrate, estMB: +(dur * bitrate * 1000 / 8 / 1048576).toFixed(2),
    cover: { w: 1400, h: 1400, fileName: 'podcast-cover.png', waveform: true },
    chapters, metadata: meta,
    desktop: 'python3 desktop/essencecut.py --audio-edition 片.mp4 --out podcast.' + format,
    note: '桌面真輸出 MP3/M4A＋波形封面＋章節標記；WebApp 只做計劃同封面預覽。' };
}
const COMMANDS_V25 = [
  { id: 'text-edit', card: 'v25Card', kw: '文字剪片 逐字稿 刪句 text edit transcript', label: '文字剪片' },
  { id: 'mixer', card: 'v25Card', kw: '混音 音量 聲像 EQ ducking mixer', label: '多軌混音器' },
  { id: 'gif', card: 'v25Card', kw: 'GIF WebP 動圖 animated', label: '動圖匯出' },
  { id: 'quote-wall', card: 'v25Card', kw: '金句牆 圖卡 quote wall', label: '金句牆' },
  { id: 'chapters', card: 'v25Card', kw: '章節 標題 時間碼 chapters', label: '自動章節' },
  { id: 'style-wall', card: 'v25Card', kw: '字幕樣式 預覽牆 subtitle style', label: '字幕樣式牆' },
  { id: 'audio-edition', card: 'v25Card', kw: '播客 音訊 MP3 M4A podcast audio', label: '音訊封面' },
  { id: 'palette', card: 'v25Card', kw: '命令面板 快捷鍵 最近項目 command palette shortcut', label: '命令面板' }];
function commandPaletteV25(query, opts) {
  const o = opts || {}; const q = String(query || '').trim().toLowerCase();
  const all = COMMANDS_V25.concat(FEATURE_INDEX_V21.map(f =>
    ({ id: f.id, card: f.card, kw: f.kw, label: f.id })));
  const hits = all.filter(c => !q || c.kw.toLowerCase().includes(q) || c.label.includes(q));
  const recent = (o.recentProjects || []).slice(0, 8).map(p =>
    ({ title: p.title || '未命名項目', updatedAt: p.updatedAt || '' }));
  const custom = o.customShortcuts || {};
  const seen = {}; const conflicts = [];
  Object.entries(custom).forEach(([action, keys]) => {
    const k = String(keys).toLowerCase().replace(/\s/g, '');
    if (seen[k]) conflicts.push({ keys, actions: [seen[k], action] }); else seen[k] = action; });
  return { hits, recent, conflicts,
    shortcuts: SHORTCUTS_V20.concat(Object.entries(custom).map(([action, keys]) => ({ keys, action }))),
    note: '命令面板搜尋全部功能；自訂快捷鍵只存本機，衝突會標示。' };
}


/* ---------- v2.6 proxy / health / encrypted backup / naming / format / comment link / cover layout / first screen ---------- */
function proxyMediaV26(mediaList, opts) {
  const o = opts || {}; const maxLong = clamp(+o.maxLong || 854, 320, 1920);
  const rows = (mediaList || []).map((m, i) => {
    const name = String(m.name || m.source || ('media-' + (i + 1) + '.mp4'));
    const stem = name.replace(/\.[a-z0-9]{2,5}$/i, '');
    const proxyName = m.proxyName || (stem + '_proxy.mp4');
    const plan = proxyPlan(+m.w || +m.width || 0, +m.h || +m.height || 0, maxLong);
    const dur = +m.dur || +m.duration || 0; const proxyDur = +m.proxyDur || 0;
    let status = 'missing';
    if (m.proxyReady || proxyDur > 0) status = (dur && Math.abs(proxyDur - dur) > 0.5) ? 'stale' : 'ready';
    if (!plan.needed && status === 'missing') status = 'not-needed';
    return { mediaId: m.mediaId || m.id || '', name, proxyName, proxyW: plan.w, proxyH: plan.h,
      needed: plan.needed, status,
      previewSource: status === 'ready' ? proxyName : name, exportSource: name,
      command: 'python3 desktop/essencecut.py --proxy "' + name + '" --out "' + proxyName + '"' }; });
  return { rows, ready: rows.filter(r => r.status === 'ready').length,
    missing: rows.filter(r => r.status === 'missing').length,
    stale: rows.filter(r => r.status === 'stale').length,
    batchCommand: 'python3 desktop/essencecut.py --proxy-batch . --out-dir proxies',
    note: '預覽用低解像代理剪接暢順啲，輸出永遠自動用原片；代理過期（時長對唔上）要重生，唔會攞代理當原片出。' }; }
function projectHealthV26(project, opts) {
  const p = project || {}; const o = opts || {}; const issues = [];
  const add = (kind, severity, label, fix, fixable) => issues.push(
    { id: kind + '-' + (issues.length + 1), kind, severity, label, fix, fixable: !!fixable });
  const avail = o.availableIds ? new Set(o.availableIds) : null;
  if (avail) missingMedia(p, [...avail]).forEach(m =>
    add('missing-media', 'red', '缺片：' + (m.name || m.mediaId), '重新連接原片（relink），唔會用文字卡扮片', false));
  (p.clips || []).forEach((c, i) => { if (c.kind !== 'card' && (+c.out || 0) <= (+c.in || 0))
    add('time-inverted', 'red', '片段 ' + (i + 1) + ' 時間倒置（in ' + c.in + ' ≥ out ' + c.out + '）', '交換 in/out', true); });
  (p.subTracks || []).forEach((tr, ti) => { const cues = tr.cues || [];
    cues.forEach((c, i) => { if ((+c.end || 0) <= (+c.start || 0))
        add('cue-inverted', 'yellow', '字幕軌 ' + (ti + 1) + ' 第 ' + (i + 1) + ' 句完結 ≤ 開始', '完結改為開始+0.8 秒', true);
      const nx = cues[i + 1];
      if (nx && (+nx.start || 0) < (+c.end || 0))
        add('cue-overlap', 'yellow', '字幕軌 ' + (ti + 1) + ' 第 ' + (i + 1) + '/' + (i + 2) + ' 句重疊', '下一句開始推到上一句完結', true); }); });
  const licItems = [].concat(p.broll || [], p.sfxMarkers || [],
    p.music && p.music.name ? [p.music] : []);
  licItems.forEach((x, i) => { if (!(x.licence || x.license || x.licenceNote))
    add('licence-missing', 'yellow', '素材未記授權：' + (x.name || x.title || ('第 ' + (i + 1) + ' 項')),
      '補填授權來源（唔會幫你作授權）', false); });
  if (p.fps != null && ![24, 25, 30, 50, 60].includes(+p.fps))
    add('export-conflict', 'yellow', 'fps ' + p.fps + ' 唔係常用值', '改為最接近嘅 30fps', true);
  if (p.quality && !['480p', '720p', '1080p', '1440p', '4K'].includes(p.quality))
    add('export-conflict', 'yellow', '解像度設定異常：' + p.quality, '改為 1080p', true);
  if (p.format && !['9:16', '16:9', '1:1', '4:5'].includes(p.format))
    add('export-conflict', 'yellow', '比例設定異常：' + p.format, '改為 9:16', true);
  const total = (p.clips || []).length ? timelineDur(p.clips.filter(c => (+c.out || 0) > (+c.in || 0))) : 0;
  if (p.targetSec && total && Math.abs(total - p.targetSec) / p.targetSec > 0.5)
    add('export-conflict', 'yellow', '片段總長 ' + Math.round(total) + ' 秒同目標 ' + p.targetSec + ' 秒差好遠',
      '人手檢查目標或片段（唔自動刪片）', false);
  return { issues, red: issues.filter(x => x.severity === 'red').length,
    yellow: issues.filter(x => x.severity === 'yellow').length,
    healthy: issues.length === 0,
    note: issues.length ? '逐項睇修復建議；一鍵修復只修可安全自動修嘅，修前自動備份。'
      : '項目健康：未發現缺片/重疊/倒置/授權/輸出衝突。' }; }
function applyHealthFixV26(project, issueIds) {
  const backup = sanitizeProject(JSON.parse(JSON.stringify(project || {})));
  const p = JSON.parse(JSON.stringify(project || {})); const want = issueIds && issueIds.length ? new Set(issueIds) : null;
  const before = projectHealthV26(p, {}); const applied = [], skipped = [];
  before.issues.forEach(it => { if (want && !want.has(it.id)) return;
    if (!it.fixable) { skipped.push(it.id + '：' + it.fix); return; } applied.push(it.id); });
  (p.clips || []).forEach(c => { if (c.kind !== 'card' && (+c.out || 0) <= (+c.in || 0)) {
    const t = c.in; c.in = c.out; c.out = (+t || 0) > (+c.in || 0) ? t : (+c.in || 0) + 1; } });
  (p.subTracks || []).forEach(tr => { const cues = (tr.cues || []).slice().sort((a, b) => (+a.start || 0) - (+b.start || 0));
    cues.forEach((c, i) => { c.start = Math.max(0, +c.start || 0);
      if ((+c.end || 0) <= c.start) c.end = +(c.start + 0.8).toFixed(2);
      const nx = cues[i + 1]; if (nx && (+nx.start || 0) < c.end) nx.start = +c.end.toFixed(2); });
    tr.cues = cues; });
  if (p.fps != null && ![24, 25, 30, 50, 60].includes(+p.fps)) p.fps = 30;
  if (p.quality && !['480p', '720p', '1080p', '1440p', '4K'].includes(p.quality)) p.quality = '1080p';
  if (p.format && !['9:16', '16:9', '1:1', '4:5'].includes(p.format)) p.format = '9:16';
  return { project: p, backup, applied, skipped, after: projectHealthV26(p, {}),
    note: '修復前備份已保留（剔 Key）；缺片同授權唔會自動作，要人手補。' }; }
function backupEnvelopeCheckV26(envelope) {
  const e = envelope || {}; const problems = [];
  if (e.magic !== 'ESSENCECUT-BACKUP-1') problems.push('唔係精剪工坊加密備份檔');
  if (e.cipher !== 'AES-GCM-256') problems.push('加密方式唔啱：' + (e.cipher || '缺'));
  if (!/^PBKDF2-SHA256-\d+k$/.test(e.kdf || '')) problems.push('KDF 資料缺失');
  try { if (b64dec(e.salt || '').length !== 16) problems.push('salt 長度異常'); } catch (x) { problems.push('salt 損壞'); }
  try { if (b64dec(e.iv || '').length !== 12) problems.push('iv 長度異常'); } catch (x) { problems.push('iv 損壞'); }
  if (!e.data || String(e.data).length < 24) problems.push('加密內容太短/缺失');
  const raw = JSON.stringify(e);
  return { ok: problems.length === 0, problems, containsKeyLike: /sk-ant-|sk-[A-Za-z0-9]{20}|AIza/.test(raw),
    note: '密碼唔儲存、唔包 API Key；密碼錯會誠實提示，冇後門還原。' }; }
function namingTemplateV26(template, vars, existing) {
  const v = vars || {}; const tpl = String(template || '{date}_{project}_{platform}_{ratio}');
  const vals = { date: v.date || new Date().toISOString().slice(0, 10),
    project: safeFileStem(v.project || v.title || 'essencecut'), title: safeFileStem(v.title || v.project || 'essencecut'),
    version: 'v' + String(v.version || VERSION).replace(/^v/, ''),
    platform: safeFileStem(v.platform || 'shorts'), ratio: String(v.ratio || '9:16').replace(':', 'x'),
    quality: v.quality || '1080p', index: String(v.index == null ? 1 : v.index).padStart(2, '0'),
    total: v.totalSec ? Math.round(v.totalSec) + 's' : '' };
  let stem = tpl.replace(/\{(\w+)\}/g, (m, k) => vals[k] == null ? '' : vals[k]);
  stem = safeFileStem(stem.replace(/_/g, '-')).replace(/-/g, '_');
  const ext = v.ext || '.mp4'; const taken = new Set((existing || []).map(x => String(x).toLowerCase()));
  let name = stem + ext; let n = 2;
  while (taken.has(name.toLowerCase())) { name = stem + '-' + n + ext; n++; }
  return { name, stem, collided: n > 2, variables: Object.keys(vals),
    note: '重名自動加 -2/-3 防撞，唔覆寫舊檔。' }; }
function namingBatchV26(template, list, existing) {
  const taken = (existing || []).slice(); const names = [];
  (list || []).forEach((vars, i) => { const r = namingTemplateV26(template,
    Object.assign({}, vars, { index: vars.index == null ? i + 1 : vars.index }), taken);
    names.push(r.name); taken.push(r.name); });
  return { names, note: '批量預覽：逐個防撞，確認先輸出。' }; }
const FORMAT_GUIDE_V26 = {
  mov: { label: 'MOV', risk: '容器常見但編碼可能係 HEVC/ProRes，瀏覽器未必播到' },
  hevc: { label: 'HEVC/H.265', risk: 'Safari 較大機會支援，Chrome/Firefox 唔保證' },
  h265: { label: 'HEVC/H.265', risk: 'Safari 較大機會支援，Chrome/Firefox 唔保證' },
  prores: { label: 'ProRes', risk: '專業編碼，瀏覽器一般唔支援，要轉碼' },
  av1: { label: 'AV1', risk: '新瀏覽器多數支援，舊裝置可能好慢或唔支援' },
  mkv: { label: 'MKV', risk: '瀏覽器一般唔直接播，要轉 MP4' },
  mp4: { label: 'MP4/H.264', risk: '最穩陣嘅瀏覽器格式' },
  webm: { label: 'WebM', risk: 'Chrome/Firefox 好，Safari 支援有限' } };
function formatGuideV26(fileName, codec, caps) {
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  const key = String(codec || '').toLowerCase().replace(/[^a-z0-9]/g, '') || ext;
  const info = FORMAT_GUIDE_V26[key] || FORMAT_GUIDE_V26[ext] ||
    { label: (codec || ext || '未知').toUpperCase(), risk: '未知格式，唔扮支援；先桌面轉 MP4 最穩' };
  const cap = caps || {}; const probed = cap.canPlay != null;
  const likely = probed ? !!cap.canPlay : (key === 'mp4' || key === 'h264');
  return { ext, codec: codec || '', label: info.label, risk: info.risk,
    browser: probed ? (cap.canPlay ? '呢部裝置探測：可播' : '呢部裝置探測：唔可播/唔肯定')
      : '未探測（唔扮支援，以裝置實測為準）',
    likelyPlayable: likely,
    transcodeCommand: 'python3 desktop/essencecut.py --transcode "' + (fileName || '原片.mov') + '" --out "原片.mp4"',
    proxyCommand: 'python3 desktop/essencecut.py --proxy "' + (fileName || '原片.mov') + '" --out "原片_proxy.mp4"',
    note: '播唔到唔好硬入：桌面轉 H.264 MP4 或生成代理，原片保留。' }; }
function commentLinkV26(comment, baseUrl) {
  const c = comment || {}; const t = Math.max(0, +c.t || 0);
  const params = new URLSearchParams({ t: t.toFixed(2), comment: String(c.id || ''),
    target: String(c.target || 'timeline') });
  if (c.targetId) params.set('targetId', String(c.targetId));
  const base = String(baseUrl || 'https://matthewksc1219.github.io/essencecut-studio/').split('#')[0];
  const url = base + '#' + params.toString();
  return { url, t, shareText: '📌 ' + fmtTime(t) + ' ' + String(c.text || '').slice(0, 120) + '\n' + url,
    note: '深連結只帶時間碼同註解 ID，唔帶原片同 Key；對方要有項目先定位到內容。' }; }
function parseCommentLinkV26(url) {
  const s = String(url || ''); const hash = s.includes('#') ? s.split('#').slice(1).join('#') : s;
  try { const q = new URLSearchParams(hash.replace(/^\?/, ''));
    const t = parseFloat(q.get('t'));
    return { ok: isFinite(t), t: isFinite(t) ? Math.max(0, t) : 0,
      commentId: q.get('comment') || '', target: q.get('target') || 'timeline',
      targetId: q.get('targetId') || '',
      note: isFinite(t) ? '匯入後跳去 ' + fmtTime(Math.max(0, t)) + ' 定位註解' : '連結冇有效時間碼' }; }
  catch (e) { return { ok: false, t: 0, commentId: '', note: '連結格式唔啱' }; } }
function coverLayoutV26(titles, opts) {
  const o = opts || {}; const dims = outputDims(o.ratio || '9:16', o.quality || '1080p');
  const safeW = Math.round(dims.w * 0.84), safeH = Math.round(dims.h * 0.34);
  const fg = o.fg || '#ffffff', bg = o.bg || '#0b5d4e';
  const contrast = contrastRatioV22(fg, bg);
  const wrap = (text, perLine) => { const chars = [...String(text || '')]; const lines = [];
    let cur = '';
    chars.forEach(ch => { const w = /[\u3400-\u9fff\uf900-\ufaff]/.test(ch) ? 1 : 0.55;
      if (cur && [...cur].reduce((a, x) => a + (/[\u3400-\u9fff\uf900-\ufaff]/.test(x) ? 1 : 0.55), 0) + w > perLine) {
        lines.push(cur.trim()); cur = ch; } else cur += ch; });
    if (cur.trim()) lines.push(cur.trim()); return lines.length ? lines : ['']; };
  const fitOne = title => { let fontPx = Math.round(dims.w * 0.11);
    for (; fontPx >= 28; fontPx -= 4) { const perLine = Math.max(4, Math.floor(safeW / fontPx));
      const lines = wrap(title, perLine);
      if (lines.length <= 3 && lines.length * fontPx * 1.25 <= safeH)
        return { title: String(title || ''), lines, fontPx, perLine, fits: true }; }
    const lines = wrap(title, Math.max(4, Math.floor(safeW / 28))).slice(0, 3);
    return { title: String(title || ''), lines, fontPx: 28, fits: false,
      warning: '標題太長：縮短標題或分兩張封面' }; };
  const rows = (titles && titles.length ? titles : ['精華短片']).slice(0, 12).map(fitOne);
  const batchFontPx = Math.min(...rows.map(r => r.fontPx));
  rows.forEach(r => { r.batchFontPx = batchFontPx; r.contrast = contrast;
    r.contrastOk = contrast != null && contrast >= 4.5;
    r.fileName = safeFileStem(r.title) + '-cover-' + dims.w + 'x' + dims.h + '.png'; });
  return { rows, dims, safeBox: { w: safeW, h: safeH }, batchFontPx, contrast,
    note: '批量封面統一用最細字級保持一致；文字自動換行縮放，超出安全區會警告唔硬塞。' }; }
function firstScreenAuditV26(stats) {
  const s = stats || {}; const rows = [];
  const add = (id, label, ok, detail) => rows.push({ id, label, level: ok ? 'green' : 'yellow', detail });
  add('steps', '首屏五步入口', (s.stepChips || 0) >= 5, '五步 chip 數：' + (s.stepChips || 0));
  add('collapsed', '進階功能分組收起（一般模式自動收起進階卡）', (s.openDetails || 0) <= 10,
    '展開中 details：' + (s.openDetails || 0) + ' / 總數 ' + (s.totalDetails || 0));
  add('overflow', '無橫向溢出', !s.overflow, s.overflow ? 'scrollWidth 大過視窗，要修' : 'scrollWidth ≤ 視窗闊');
  add('search', '搜尋直達功能', !!s.hasSearch, s.hasSearch ? '命令面板/功能搜尋可用' : '未搵到搜尋入口');
  add('dom', 'DOM 規模', (s.domNodes || 0) < 6000, 'DOM 節點：' + (s.domNodes || 0));
  add('cards', '功能卡數量', (s.cards || 0) <= 40, '卡片數：' + (s.cards || 0) + '（一般模式靠收起唔靠刪功能）');
  return { rows, green: rows.filter(r => r.level === 'green').length, total: rows.length,
    note: '一般模式首屏只突出五步，進階卡全部收起分組；量度係即時 DOM，唔扮真機感受。' }; }

/* ---------- v2.7 trial pack / perf modes / history / presets / search / proof / read-aloud / tutorial ---------- */
const TRIAL_ITEMS_V27 = [
  { id: 'import', label: '匯入真長片（睇時長/解像度啱唔啱）' },
  { id: 'essence', label: '五步精華（總時長/段數/必有重點字入選）' },
  { id: 'subtitles', label: '字幕覆核（錯字/專名/經文/同步）' },
  { id: 'timeline', label: 'Timeline 微調（trim/排序/轉場）' },
  { id: 'export', label: '輸出（直橫/解像度/檔案大小）' },
  { id: 'qc', label: '輸出 QC 報告（黑幀/響度/安全區）' },
  { id: 'reopen', label: '重開項目 relink 原片（唔變字卡）' },
  { id: 'device', label: 'iPhone/iPad 真機（匯入/輸出/版面）' }];
function trialChecklistV27(state) {
  const s = state || {}; const done = s.done || {};
  const items = TRIAL_ITEMS_V27.map(x => ({ id: x.id, label: x.label,
    done: !!done[x.id], note: (s.notes || {})[x.id] || '' }));
  const n = items.filter(x => x.done).length;
  return { items, doneCount: n, total: items.length,
    percent: Math.round(n / items.length * 100), complete: n === items.length,
    note: '真片試用清單只存呢部裝置；未打勾唔等於失敗，係未驗。' }; }
function trialToggleV27(state, id, note) {
  const s = JSON.parse(JSON.stringify(state || {})); s.done = s.done || {}; s.notes = s.notes || {};
  if (!TRIAL_ITEMS_V27.some(x => x.id === id)) return { state: s, ok: false };
  s.done[id] = !s.done[id]; if (note != null) s.notes[id] = String(note).slice(0, 300);
  s.updatedAt = new Date().toISOString();
  return { state: s, ok: true, checklist: trialChecklistV27(s) }; }
function trialSampleV27() {
  const project = sampleProject();
  return { project, checklist: trialChecklistV27({}),
    note: '合成範例項目一鍵載入：冇真人私隱；試完換自己真長片逐項打勾。' }; }
function issueReportV27(info) {
  const i = info || {}; const chk = trialChecklistV27(i.trial || {});
  const lines = ['精剪工坊 CantonReel Studio 問題回報 v' + VERSION,
    '裝置/瀏覽器：' + redactDiagnostic(i.device || '（未填）'),
    '片源：' + redactDiagnostic(i.source || '（未填：時長/格式/解像度）'),
    '發生喺邊步：' + redactDiagnostic(i.stage || '（未填）'),
    '預期：' + redactDiagnostic(i.expected || ''), '實際：' + redactDiagnostic(i.actual || ''),
    '試用清單：' + chk.doneCount + '/' + chk.total + '（' + chk.percent + '%）',
    ...chk.items.map(x => (x.done ? '☑ ' : '☐ ') + x.label +
      (x.note ? ' — ' + redactDiagnostic(x.note) : '')),
    '（範本已自動剔除電郵/電話/Key/本機路徑；唔好貼原片同密碼。）'];
  return { text: lines.join('\n'), checklist: chk,
    note: '問題回報範本唔包私隱；貼出前自己再望一次。' }; }
const PERF_MODES_V27 = {
  low: { id: 'low', label: '低耗', previewScale: 0.5, thumbPx: 96, waveform: 'coarse',
    animation: 'off', note: '舊機/大檔：預覽半解像、縮圖細、波形粗、動畫關' },
  balanced: { id: 'balanced', label: '平衡', previewScale: 0.75, thumbPx: 160,
    waveform: 'normal', animation: 'reduced', note: '一般裝置預設' },
  high: { id: 'high', label: '高效', previewScale: 1, thumbPx: 240, waveform: 'fine',
    animation: 'full', note: '新機/桌面：全解像預覽同細波形' } };
function perfModeV27(caps, chosen) {
  const c = caps || {};
  const cores = c.hardwareConcurrency || 0, mem = c.deviceMemory || 0;
  let recommended = 'balanced'; const reasons = [];
  if (c.reducedMotion) { recommended = 'low'; reasons.push('系統減少動畫'); }
  if (mem && mem <= 2) { recommended = 'low'; reasons.push('裝置記憶體約 ' + mem + 'GB'); }
  else if (cores && cores <= 4 && c.mobile) { recommended = 'low'; reasons.push('手機核心數 ' + cores); }
  else if (cores >= 8 && (!mem || mem >= 8) && !c.mobile) {
    recommended = 'high'; reasons.push('桌面 ' + cores + ' 核' + (mem ? '、' + mem + 'GB' : '')); }
  else reasons.push('裝置能力一般，平衡最穩');
  const id = PERF_MODES_V27[chosen] ? chosen : recommended;
  const warn = memoryWarning(c.media || (c.usedMB ? [{ sizeMB: c.usedMB }] : []), {});
  return { mode: PERF_MODES_V27[id], recommended, reasons, memory: warn,
    modes: Object.values(PERF_MODES_V27),
    note: '效能模式只影響預覽/縮圖/波形/動畫，唔影響輸出質素；能力偵測係估算。' }; }
function historySummaryV27(state) {
  const p = state || {};
  const cues = (p.subTracks || []).reduce((a, t) => a + ((t.cues || []).length), 0);
  return { title: p.title || '（未命名）', clips: (p.clips || []).length, cues,
    format: p.format || '', quality: p.quality || '',
    durSec: Math.round(timelineDur(p.clips || []) * 10) / 10 }; }
function historyOpsV27(entries, action, payload) {
  const list = (entries || []).slice(); const p = payload || {};
  if (action === 'push') {
    list.push({ id: p.id || uid('hist'), label: String(p.label || '操作').slice(0, 60),
      at: p.at || new Date().toISOString(), state: sanitizeProject(p.state || {}) });
    while (list.length > 40) list.shift();
    return { entries: list, ok: true }; }
  if (action === 'list') return { entries: list.map((e, i) => ({ index: i, id: e.id,
    label: e.label, at: e.at, summary: historySummaryV27(e.state) })), ok: true };
  if (action === 'preview' || action === 'jump') {
    const e = list[p.index]; if (!e) return { entries: list, ok: false, note: '歷史位置唔存在' };
    const cur = historySummaryV27(p.current || {}), tgt = historySummaryV27(e.state);
    return { entries: list, ok: true, index: p.index, label: e.label,
      preview: { current: cur, target: tgt,
        clipDelta: tgt.clips - cur.clips, cueDelta: tgt.cues - cur.cues },
      state: action === 'jump' ? sanitizeProject(e.state) : undefined,
      note: action === 'jump' ? '已跳去「' + e.label + '」；跳之前狀態已另存可復原'
        : '還原前預覽：確認先跳，唔會即刻改項目' }; }
  if (action === 'clear') return { entries: [], ok: true };
  return { entries: list, ok: false }; }
const PLATFORM_PRESETS_V27 = [
  { id: 'preset-shorts', name: 'YouTube Shorts 直片', platform: 'shorts', format: '9:16',
    quality: '1080p', fps: 30, pinned: true, builtin: true },
  { id: 'preset-reels', name: 'IG Reels 直片', platform: 'reels', format: '9:16',
    quality: '1080p', fps: 30, pinned: true, builtin: true },
  { id: 'preset-youtube', name: 'YouTube 橫片', platform: 'youtube', format: '16:9',
    quality: '1080p', fps: 30, pinned: true, builtin: true },
  { id: 'preset-square', name: '方形帖文', platform: 'square', format: '1:1',
    quality: '1080p', fps: 30, pinned: false, builtin: true }];
function sanitizePresetV27(p) {
  const x = p || {};
  return { id: String(x.id || uid('preset')).slice(0, 64),
    name: String(x.name || '自訂預設').slice(0, 60),
    platform: String(x.platform || 'shorts').slice(0, 30),
    format: ['9:16', '16:9', '1:1', '4:5'].includes(x.format) ? x.format : '9:16',
    quality: ['720p', '1080p', '4k'].includes(x.quality) ? x.quality : '1080p',
    fps: [24, 25, 30, 50, 60].includes(+x.fps) ? +x.fps : 30,
    subMode: ['both', 'burn', 'soft', 'none'].includes(x.subMode) ? x.subMode : 'both',
    pinned: !!x.pinned, builtin: !!x.builtin }; }
function presetOpsV27(list, action, payload) {
  let rows = (list && list.length ? list : PLATFORM_PRESETS_V27).map(sanitizePresetV27);
  const p = payload || {};
  if (action === 'add') { const r = sanitizePresetV27(p.preset);
    rows = rows.filter(x => x.id !== r.id); rows.push(r); }
  else if (action === 'remove') rows = rows.filter(x => x.id !== p.id || x.builtin);
  else if (action === 'pin') rows = rows.map(x => x.id === p.id
    ? Object.assign({}, x, { pinned: !x.pinned }) : x);
  else if (action === 'apply') { const r = rows.find(x => x.id === p.id);
    return { presets: sortPresetsV27(rows), ok: !!r,
      applied: r ? { platform: r.platform, format: r.format, quality: r.quality,
        fps: r.fps, subMode: r.subMode } : null,
      note: r ? '一撳套用「' + r.name + '」' : '預設唔存在' }; }
  else if (action === 'export') return { presets: sortPresetsV27(rows), ok: true,
    json: JSON.stringify({ app: 'CantonReel', kind: 'export-presets', version: VERSION,
      presets: rows.filter(x => !x.builtin) }, null, 2),
    note: '匯出只包自訂預設，唔包 Key' };
  else if (action === 'import') { try { const data = JSON.parse(p.json || '{}');
      const incoming = (data.presets || []).map(sanitizePresetV27)
        .map(x => Object.assign({}, x, { builtin: false }));
      const ids = new Set(incoming.map(x => x.id));
      rows = rows.filter(x => !ids.has(x.id)).concat(incoming);
    } catch (e) { return { presets: sortPresetsV27(rows), ok: false, note: '匯入檔唔係有效 JSON' }; } }
  return { presets: sortPresetsV27(rows), ok: true }; }
function sortPresetsV27(rows) {
  return rows.slice().sort((a, b) => (b.pinned - a.pinned) ||
    String(a.name).localeCompare(String(b.name))); }
function projectSearchV27(projects, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { hits: [], note: '入關鍵字搜尋標題/標籤/逐字稿/金句' };
  const hits = [];
  (projects || []).forEach((pr, pi) => { const p = pr || {};
    const pid = p.id || ('project-' + pi), ptitle = p.title || '（未命名）';
    const add = (field, text, t) => { const s = String(text || '');
      const at = s.toLowerCase().indexOf(q); if (at < 0) return;
      hits.push({ projectId: pid, projectTitle: ptitle, field, t: t || 0,
        time: fmtTime(t || 0),
        snippet: s.slice(Math.max(0, at - 18), at + q.length + 30) }); };
    add('title', p.title, 0);
    (p.tags || []).forEach(tag => add('tag', tag, 0));
    add('transcript', p.transcript, 0);
    (p.clips || []).forEach(c => { add('clip', c.name, c.timelineStart || 0);
      add('quote', c.text || c.quote, c.timelineStart || 0); });
    (p.subTracks || []).forEach(tr => (tr.cues || []).forEach(cue =>
      add('subtitle', cue.text, cue.start || 0)));
    (p.quotes || []).forEach(x => add('quote',
      typeof x === 'string' ? x : x.text, (x && x.t) || 0)); });
  return { hits: hits.slice(0, 60), total: hits.length,
    note: '跨項目搜尋只查本機已載入項目/快照；撳結果跳去時間碼。' }; }
const PROOF_RULES_V27 = [
  { id: 'double-punct', label: '重複標點', re: /([，。！？、；：])\1+/g, fix: '$1' },
  { id: 'space-before-punct', label: '標點前多餘空格', re: /\s+([，。！？、；：])/g, fix: '$1' },
  { id: 'repeat-word', label: '重複字詞', re: /([\u3400-\u9fff]{2})\1/g, fix: '$1' },
  { id: 'fullwidth-digit', label: '全形數字轉半形', re: /[０-９]/g,
    fix: m => String('０１２３４５６７８９'.indexOf(m)) },
  { id: 'number-space', label: '數字與單位空格', re: /(\d)\s+(%|秒|分鐘|元|蚊)/g, fix: '$1$2' },
  { id: 'common-typo', label: '常見錯字', re: /嘅嘅|唔唔|係係/g,
    fix: m => m[0] }];
function batchProofV27(tracks) {
  const suggestions = []; let locked = 0;
  (tracks || []).forEach((tr, ti) => (tr.cues || []).forEach((cue, ci) => {
    const text = String(cue.text || '');
    if (cue.locked || detectScriptureRefs(text).length) { locked++; return; }
    PROOF_RULES_V27.forEach(rule => { rule.re.lastIndex = 0;
      if (!rule.re.test(text)) return; rule.re.lastIndex = 0;
      const after = text.replace(rule.re, rule.fix);
      if (after !== text) suggestions.push({ id: 'proof-' + ti + '-' + ci + '-' + rule.id,
        trackIndex: ti, cueIndex: ci, cueId: cue.id || '', rule: rule.id,
        label: rule.label, before: text, after, start: cue.start || 0 }); }); }));
  return { suggestions, lockedSkipped: locked,
    note: '批量校對逐項接受先改；經文同鎖定句跳過，唔自動改原話。' }; }
function applyProofV27(tracks, acceptedIds) {
  const accept = new Set(acceptedIds || []);
  const plan = batchProofV27(tracks);
  const next = JSON.parse(JSON.stringify(tracks || [])); let applied = 0;
  plan.suggestions.forEach(s => { if (!accept.has(s.id)) return;
    const cue = next[s.trackIndex] && next[s.trackIndex].cues[s.cueIndex];
    if (cue && cue.text === s.before) { cue.text = s.after; applied++; } });
  return { tracks: next, applied, skipped: plan.suggestions.length - applied,
    lockedSkipped: plan.lockedSkipped }; }
function readAloudQueueV27(items, opts) {
  const o = opts || {};
  const rate = clamp(+o.rate || 1, 0.5, 2), volume = clamp(o.volume == null ? 1 : +o.volume, 0, 1);
  const lang = o.lang || 'yue-Hant-HK';
  const queue = (items || []).map((x, i) => { const text = String(
      typeof x === 'string' ? x : (x.text || '')).trim();
    return { index: i, text, t: (x && x.t) || 0, lang, rate, volume,
      estSec: Math.round(text.length / (4.2 * rate) * 10) / 10 }; })
    .filter(x => x.text);
  return { queue, rate, volume, lang,
    totalEstSec: Math.round(queue.reduce((a, x) => a + x.estSec, 0) * 10) / 10,
    note: '朗讀用系統語音（唔係真人錄音，廣東話質素以裝置為準）；可隨時停止。' }; }
const TUTORIAL_STEPS_V27 = [
  { id: 'import', label: '第 1 步：放一段或多段長片' },
  { id: 'settings', label: '第 2 步：揀時長/段數/直橫/解像度' },
  { id: 'keywords', label: '第 3 步：入必有重點字' },
  { id: 'essence', label: '第 4 步：自動剪精華＋Timeline 微調' },
  { id: 'export', label: '第 5 步：輸出＋QC 檢查' }];
function tutorialProgressV27(state, action, stepId) {
  const s = JSON.parse(JSON.stringify(state || {})); s.done = s.done || {};
  if (action === 'done' && TUTORIAL_STEPS_V27.some(x => x.id === stepId)) s.done[stepId] = true;
  else if (action === 'skip') s.skipped = true;
  else if (action === 'reset') { s.done = {}; s.skipped = false; }
  const steps = TUTORIAL_STEPS_V27.map(x => ({ id: x.id, label: x.label, done: !!s.done[x.id] }));
  const n = steps.filter(x => x.done).length;
  return { state: s, steps, doneCount: n, total: steps.length,
    percent: Math.round(n / steps.length * 100), complete: n === steps.length,
    badge: n === steps.length ? '🏅 五步導覽完成' : '',
    note: '導覽進度只存本機；可跳過，隨時重看。' }; }

/* ---------- v2.8 archive / export history / privacy audit / offline / glossary / speaker colours / clip preview / shortcut practice ---------- */
function stripMediaBlobsV28(obj) {
  if (Array.isArray(obj)) return obj.map(stripMediaBlobsV28);
  if (obj && typeof obj === 'object') { const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (/^(dataUrl|blob|objectUrl|file|arrayBuffer|base64)$/i.test(k)) continue;
      if (typeof v === 'string' && /^data:(video|audio|image)\//.test(v)) continue;
      out[k] = stripMediaBlobsV28(v); }
    return out; }
  return obj; }
function archiveEntryV28(project, opts) {
  const o = opts || {}; const clean = stripMediaBlobsV28(sanitizeProject(project || {}));
  return { id: o.id || uid('arch'), title: String((project || {}).title || '（未命名）').slice(0, 80),
    tags: ((project || {}).tags || []).map(x => String(x).slice(0, 30)).slice(0, 12),
    archivedAt: o.at || new Date().toISOString(), archived: true,
    clips: ((project || {}).clips || []).length,
    cues: ((project || {}).subTracks || []).reduce((a, t) => a + ((t.cues || []).length), 0),
    project: clean }; }
function archiveOpsV28(list, action, payload) {
  let rows = (list || []).slice(); const p = payload || {};
  if (action === 'archive') { const e = archiveEntryV28(p.project, p);
    rows = rows.filter(x => x.id !== e.id); rows.unshift(e);
    return { entries: rows.slice(0, 60), ok: true, entry: e,
      note: '已封存「' + e.title + '」；封存包唔包原片同 Key，解封後要 relink 原片。' }; }
  if (action === 'unarchive') { const e = rows.find(x => x.id === p.id);
    if (!e) return { entries: rows, ok: false, note: '封存項目唔存在' };
    rows = rows.map(x => x.id === p.id ? Object.assign({}, x, { archived: false }) : x);
    return { entries: rows, ok: true, project: sanitizeProject(e.project),
      note: '已解封「' + e.title + '」；原片唔喺封存包，要重新連接先輸出。' }; }
  if (action === 'remove') rows = rows.filter(x => x.id !== p.id);
  if (action === 'export') { const picked = p.id ? rows.filter(x => x.id === p.id) : rows;
    const pack = { app: 'CantonReel', kind: 'project-archive', version: VERSION,
      exportedAt: p.at || new Date().toISOString(),
      entries: picked.map(e => ({ id: e.id, title: e.title, tags: e.tags,
        archivedAt: e.archivedAt, project: stripMediaBlobsV28(sanitizeProject(e.project || {})) })) };
    const check = verifyNoSecrets(pack);
    return { entries: rows, ok: check.clean, verifiedClean: check.clean, hits: check.hits,
      json: JSON.stringify(pack, null, 2),
      note: '封存包只包項目設定/字幕/剪接清單，唔包原片、唔包 Key；已驗證剔除。' }; }
  const q = String(p.query || '').trim().toLowerCase();
  const found = q ? rows.filter(e => (e.title + ' ' + (e.tags || []).join(' '))
    .toLowerCase().includes(q)) : rows;
  return { entries: rows, ok: true, results: found.map(e => ({ id: e.id, title: e.title,
      tags: e.tags || [], archivedAt: e.archivedAt, archived: e.archived !== false,
      clips: e.clips || 0, cues: e.cues || 0 })),
    archivedCount: rows.filter(e => e.archived !== false).length,
    note: '封存清單只存本機；搜尋標題/標籤。' }; }
function exportHistoryV28(list, action, payload) {
  let rows = (list || []).slice(); const p = payload || {};
  const cleanSettings = x => { const o = {};
    ['platform','format','quality','fps','subMode','targetSec','segmentCount','tier']
      .forEach(k => { if (x && x[k] != null) o[k] = x[k]; }); return o; };
  if (action === 'add') { const r = { id: p.id || uid('exp'),
      at: p.at || new Date().toISOString(),
      fileName: String(p.fileName || 'cantonreel-export.mp4').slice(0, 120),
      format: String(p.format || '9:16'), quality: String(p.quality || '1080p'),
      platform: String(p.platform || ''), fps: +p.fps || 30,
      durSec: Math.round((+p.durSec || 0) * 10) / 10,
      sizeMB: p.sizeMB == null ? null : Math.round(+p.sizeMB * 100) / 100,
      qcScore: p.qcScore == null ? null : clamp(Math.round(+p.qcScore), 0, 100),
      settings: cleanSettings(p.settings || p) };
    rows.unshift(r); rows = rows.slice(0, 100);
    return { entries: rows, ok: true, entry: r, note: '輸出紀錄只存本機，唔包原片同 Key。' }; }
  if (action === 'reuse') { const r = rows.find(x => x.id === p.id);
    return { entries: rows, ok: !!r, settings: r ? cleanSettings(r.settings) : null,
      note: r ? '重用「' + r.fileName + '」輸出設定' : '紀錄唔存在' }; }
  if (action === 'clear') return { entries: [], ok: true };
  const escCsv = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = 'time,fileName,platform,format,quality,fps,durSec,sizeMB,qcScore\n' +
    rows.map(r => [r.at, r.fileName, r.platform, r.format, r.quality, r.fps,
      r.durSec, r.sizeMB, r.qcScore].map(escCsv).join(',')).join('\n') + '\n';
  const scored = rows.filter(r => r.qcScore != null);
  return { entries: rows, ok: true, csv,
    stats: { total: rows.length,
      avgQc: scored.length ? Math.round(scored.reduce((a, r) => a + r.qcScore, 0) / scored.length) : null,
      lastAt: rows.length ? rows[0].at : null },
    note: '輸出歷史 CSV 只喺本機生成下載，唔上傳。' }; }
function privacyAuditV28(env) {
  const e = env || {}; const rows = [];
  const add = (id, label, level, detail) => rows.push({ id, label, level, detail });
  add('keys', 'AI Key 儲存', 'green',
    'Key 只存用戶裝置 localStorage，唔上傳後端；匯出/封存/預設/範本自動剔除' +
    (e.agentCount != null ? '（目前 Agent 槽：' + e.agentCount + '，唔顯示內容）' : ''));
  add('originals', '原片上傳', 'green',
    '原片只喺裝置處理；封存包/發布包/診斷報告唔包原片 blob。用戶自選雲端 AI 時先會傳送預覽內容');
  const sample = e.exportSample || { title: 'sample', agents: [{ name: 'a' }] };
  const check = verifyNoSecrets(sanitizeProject(sample));
  add('export-strip', '匯出剔除驗證', check.clean ? 'green' : 'red',
    check.clean ? '抽樣匯出經 sanitize + verifyNoSecrets：冇 Key/密碼欄位'
      : '發現敏感欄位：' + check.hits.join(', '));
  const third = e.thirdPartyRequests;
  add('third-party', '第三方請求', third == null ? 'yellow' : third === 0 ? 'green' : 'yellow',
    third == null ? '未量度；程式本身零第三方請求，用戶自帶 AI/素材端點除外'
      : '量度到第三方請求 ' + third + ' 個（用戶自帶端點要自己核對）');
  add('analytics', '追蹤/廣告', 'green', '冇廣告、冇廣告位、冇付費牆、冇分析追蹤 SDK');
  add('csp', 'CSP', e.csp && /object-src/.test(e.csp) ? 'green' : 'yellow',
    e.csp ? 'meta CSP 已設；內嵌 script 仍要 unsafe-inline，誠實標示'
      : '未提供 CSP 資訊（GitHub Pages 設唔到標頭）');
  const lines = ['精剪工坊 CantonReel Studio 私隱審計報告 v' + VERSION,
    '生成時間：' + (e.at || new Date().toISOString()), '',
    ...rows.map(r => (r.level === 'green' ? '🟢 ' : r.level === 'red' ? '🔴 ' : '🟡 ') +
      r.label + '：' + r.detail), '',
    '聲明：呢個係程式內自查報告，唔係正式私隱/安全審計，唔代替專業評估。'];
  return { rows, green: rows.filter(r => r.level === 'green').length, total: rows.length,
    text: lines.join('\n'),
    json: JSON.stringify({ app: 'CantonReel', kind: 'privacy-audit', version: VERSION,
      rows, formalAudit: false }, null, 2),
    note: '私隱審計匯出唔包 Key 內容同原片；唔係正式審計。' }; }
const OFFLINE_SHELL_V28 = ['./', './index.html', './core.js', './i18n.js', './manifest.webmanifest'];
function offlineCheckV28(env) {
  const e = env || {}; const cached = e.cachedUrls || null;
  const norm = u => String(u).replace(/^\.\//, '').replace(/^\//, '') || 'index.html';
  const cachedSet = cached ? new Set(cached.map(norm)) : null;
  const shell = OFFLINE_SHELL_V28.map(u => ({ url: u,
    cached: cachedSet ? (cachedSet.has(norm(u)) || (u === './' && cachedSet.has('index.html'))) : null }));
  const missing = shell.filter(x => x.cached === false).map(x => x.url);
  const expectedCache = 'essencecut-v' + VERSION;
  const stale = e.cacheName && e.cacheName !== expectedCache;
  const features = [
    { id: 'edit', label: '編輯本機項目/Timeline/字幕', offline: true },
    { id: 'essence-local', label: '本機規則精華（無 Key）', offline: true },
    { id: 'export-web', label: 'WebApp 即時輸出（受裝置效能）', offline: true },
    { id: 'cloud-ai', label: '雲端 AI Agent', offline: false },
    { id: 'stock', label: '素材庫搜尋', offline: false },
    { id: 'update', label: '檢查新版本', offline: false }];
  return { shell, missing, expectedCache, cacheName: e.cacheName || '',
    stale: !!stale, online: e.online !== false, features,
    ready: cached ? missing.length === 0 && !stale : null,
    updateNote: stale ? '快取係舊版（' + e.cacheName + '），有網絡時重新整理攞 ' + expectedCache
      : '有網絡時重新整理會檢查新版；離線唔會彈更新騷擾',
    note: cached ? (missing.length ? '缺離線資源：' + missing.join(', ') + '，有網絡時開一次補齊'
        : '離線殼資源齊全；大檔處理仍受裝置效能限制')
      : '未量度快取清單（瀏覽器未支援或未註冊 SW），唔扮離線就緒' }; }
function normalizeGlossaryV28(input) {
  let entries = [];
  if (typeof input === 'string') { const r = glossaryImport(input);
    entries = Object.entries(r.glossary || {}).map(([from, to]) => ({ from, to })); }
  else if (Array.isArray(input)) entries = input.map(x => ({ from: x.from, to: x.to,
    locked: !!x.locked, kind: x.kind || 'term' }));
  else if (input && typeof input === 'object')
    entries = Object.entries(input).map(([from, to]) => ({ from, to }));
  const seen = new Map();
  entries.forEach(e => { const from = String(e.from || '').trim(), to = String(e.to || '').trim();
    if (from && to && from !== to) seen.set(from, { from, to, locked: !!e.locked,
      kind: e.kind || 'term' }); });
  return [...seen.values()].slice(0, 500); }
function glossaryV28(input, tracks, opts) {
  const o = opts || {}; const entries = normalizeGlossaryV28(input);
  const issues = []; let lockedCues = 0;
  (tracks || []).forEach((tr, ti) => (tr.cues || []).forEach((cue, ci) => {
    const text = String(cue.text || '');
    entries.forEach(e => { if (text.includes(e.from))
      issues.push({ trackIndex: ti, cueIndex: ci, start: cue.start || 0,
        from: e.from, to: e.to, locked: e.locked,
        suggestion: text.split(e.from).join(e.to),
        label: '術語不一致：「' + e.from + '」應統一做「' + e.to + '」' }); });
    if (cue.locked) lockedCues++; }));
  const exp = glossaryExport(entries);
  return { entries, issues, lockedCues, json: exp.json, csv: exp.csv,
    lockedTerms: entries.filter(e => e.locked).map(e => e.to),
    note: '詞彙表匯入匯出 JSON/CSV；一致檢查逐項提示，唔自動改字幕；專名鎖定後校對會跳過。' }; }
function lockProperNamesV28(tracks, names) {
  const list = (names || []).map(x => String(x).trim()).filter(Boolean);
  let locked = 0;
  const next = (tracks || []).map(tr => Object.assign({}, tr, {
    cues: (tr.cues || []).map(cue => { const text = String(cue.text || '');
      const hit = list.some(n => text.includes(n)) || detectScriptureRefs(text).length > 0;
      if (hit && !cue.locked) locked++;
      return hit ? Object.assign({}, cue, { locked: true }) : Object.assign({}, cue); }) }));
  return { tracks: next, locked, names: list,
    note: '含專名/經文出處嘅字幕句已批量鎖定，批量校對同查找取代會跳過。' }; }
const SPEAKER_PALETTE_V28 = ['#ffffff', '#f0e442', '#56b4e9', '#3ddc97',
  '#ffb347', '#f2a7c3', '#7dd3fc', '#ffd166'];
function speakerColorsV28(speakers, opts) {
  const o = opts || {}; const bg = o.bg || '#14231f';
  const names = [...new Set((speakers || []).map(x =>
    String(typeof x === 'string' ? x : (x.speaker || x.name || '')).trim()).filter(Boolean))];
  const list = names.length ? names : ['講者 A', '講者 B'];
  const rows = list.map((name, i) => { const color = SPEAKER_PALETTE_V28[i % SPEAKER_PALETTE_V28.length];
    const contrast = contrastRatioV22(color, bg);
    return { speaker: name, color, contrast, contrastOk: contrast != null && contrast >= 4.5,
      reused: i >= SPEAKER_PALETTE_V28.length,
      preview: name + '：呢句係字幕預覽', tag: '【' + name + '】' }; });
  return { rows, bg, palette: SPEAKER_PALETTE_V28.slice(),
    warnings: rows.filter(r => !r.contrastOk).map(r => r.speaker + ' 對比不足 4.5:1')
      .concat(rows.some(r => r.reused) ? ['講者多過調色板顏色，有重用；靠名字標籤分辨，唔淨靠顏色'] : []),
    note: '色盲友善調色板（Okabe-Ito 啟發、深底調亮）；字幕同時有講者名字標籤，唔淨靠顏色分辨。' }; }
function clipPreviewPlanV28(clips, opts) {
  const o = opts || {}; const format = o.format === 'webp' ? 'webp' : 'gif';
  const items = (clips || []).slice(0, 24).map((c, i) => {
    const start = +c.start || +c.timelineStart || 0;
    const dur = clamp((+c.end || start + (+c.dur || 3)) - start, 0.5, 10);
    const plan = animatedImagePlanV25({ format, durSec: Math.min(dur, o.durSec || 3),
      width: o.width || 360, fps: o.fps || 12, ratio: o.ratio || '9:16' });
    const cover = chapterCoversV24([{ title: c.name || c.text || '片段 ' + (i + 1),
      start, end: start + dur }], {}).items[0];
    return { index: i, name: String(c.name || c.text || '片段 ' + (i + 1)).slice(0, 60),
      start, durSec: Math.round(dur * 10) / 10, format, width: plan.width, height: plan.height,
      fps: plan.fps, estMB: plan.estMB, warnings: plan.warnings,
      coverCandidates: cover.candidates, coverPick: cover.pick,
      fileName: 'clip-' + String(i + 1).padStart(2, '0') + '-preview.' + format,
      coverFileName: 'clip-' + String(i + 1).padStart(2, '0') + '-cover.png',
      desktop: plan.desktop }; });
  return { items, format, totalEstMB: Math.round(items.reduce((a, x) => a + x.estMB, 0) * 100) / 100,
    note: '精華段動態預覽同封面候選連動：同一片段出動圖預覽+封面抽幀時間；大小係估算，桌面真輸出。' }; }
function shortcutPracticeV28(custom, opts) {
  const o = opts || {};
  const rows = SHORTCUTS_V20.map(x => ({ keys: x.keys, action: x.action, custom: false }))
    .concat(Object.entries(custom || {}).map(([action, keys]) =>
      ({ keys: String(keys), action, custom: true })));
  const byKeys = {};
  rows.forEach(r => { const k = r.keys.trim().toLowerCase();
    (byKeys[k] = byKeys[k] || []).push(r.action); });
  const conflicts = Object.entries(byKeys).filter(([, v]) => v.length > 1)
    .map(([keys, actions]) => ({ keys, actions }));
  const seed = Math.abs(Math.round(+o.seed || 0)) % rows.length;
  const quiz = rows.map((_, i) => rows[(seed + i) % rows.length])
    .slice(0, Math.min(8, rows.length))
    .map((r, i) => ({ index: i, question: '「' + r.action + '」用邊個快捷鍵？',
      answer: r.keys, action: r.action }));
  const check = (given, answer) => String(given || '').trim().toLowerCase()
    .replace(/\s+/g, '') === String(answer || '').trim().toLowerCase().replace(/\s+/g, '');
  const cheatSheet = ['精剪工坊 CantonReel Studio 快捷鍵小抄 v' + VERSION, '']
    .concat(rows.map(r => r.keys + '\t' + r.action + (r.custom ? '（自訂）' : '')))
    .concat(conflicts.length ? ['', '⚠ 衝突：' + conflicts.map(c =>
      c.keys + ' 同時係 ' + c.actions.join(' / ')).join('；')] : [])
    .join('\n');
  return { rows, conflicts, quiz, cheatSheet,
    checkAnswer: check,
    note: '互動練習逐題打答案核對；小抄可列印貼枱邊；自訂快捷鍵衝突會提示。' }; }

/* ---------- v2.9 translation memory / cover series / template library / waveform edit / subtitle rhythm / version compare / export verify / a11y audit ---------- */
function tmEntriesV29(memory) {
  let list = [];
  if (Array.isArray(memory)) list = memory;
  else if (memory && typeof memory === 'object')
    list = Object.entries(memory).map(([source, v]) => ({ source,
      target: typeof v === 'string' ? v : (v && v.target), lang: v && v.lang, uses: v && v.uses }));
  const seen = new Map();
  list.forEach(e => { const source = String((e && e.source) || '').trim();
    const target = String((e && e.target) || '').trim();
    if (source && target) seen.set(source + '|' + (e.lang || ''),
      { source, target, lang: String(e.lang || ''), uses: Math.max(0, +e.uses || 0) }); });
  return [...seen.values()].slice(0, 2000); }
function tmV29(memory, action, payload) {
  const p = payload || {}; let entries = tmEntriesV29(memory);
  if (action === 'learn') { (p.pairs || []).forEach(pair => {
      const source = String(pair.source || '').trim(), target = String(pair.target || '').trim();
      if (!source || !target) return;
      const hit = entries.find(e => e.source === source && e.lang === String(pair.lang || ''));
      if (hit) { hit.target = target; hit.uses++; }
      else entries.push({ source, target, lang: String(pair.lang || ''), uses: 1 }); });
    return { entries: tmEntriesV29(entries), ok: true, note: '翻譯記憶只存本機句對，唔包 Key。' }; }
  if (action === 'suggest') { const minSim = p.minSim == null ? 0.5 : +p.minSim;
    const suggestions = (p.sentences || []).map((s, i) => {
      const text = String(typeof s === 'string' ? s : (s.text || '')).trim();
      let best = null;
      entries.forEach(e => { if (p.lang && e.lang && e.lang !== p.lang) return;
        const sim = e.source === text ? 1 : bigramSim(text, e.source);
        if (!best || sim > best.similarity) best = { source: e.source, target: e.target,
          similarity: Math.round(sim * 100) / 100, exact: e.source === text, uses: e.uses }; });
      return { index: i, text, suggestion: best && best.similarity >= minSim ? best : null }; });
    return { entries, suggestions, matched: suggestions.filter(x => x.suggestion).length,
      note: '相似句建議要逐項確認先套用；相似唔等於語境啱，唔自動改譯文。' }; }
  if (action === 'apply') { const sug = tmV29(entries, 'suggest', p).suggestions;
    const accepted = new Set(p.accepted || []);
    const sentences = sug.map(x => accepted.has(x.index) && x.suggestion
      ? x.suggestion.target : x.text);
    return { entries, sentences, applied: sug.filter(x =>
      accepted.has(x.index) && x.suggestion).length,
      note: '只套用你逐項確認嘅建議，其餘保留原文。' }; }
  if (action === 'export') return { entries, ok: true,
    text: JSON.stringify({ kind: 'cantonreel-tm-v29', version: VERSION, entries }, null, 2),
    note: '匯出只含句對同語言，剔除 Key 同私隱欄位。' };
  if (action === 'import') { let j; try { j = JSON.parse(p.text || ''); }
      catch (e) { return { entries, ok: false, imported: 0, note: '唔係有效 JSON' }; }
    const incoming = tmEntriesV29(j.entries || j);
    const merged = tmV29(entries, 'learn', { pairs: incoming }).entries;
    return { entries: merged, ok: true, imported: incoming.length,
      note: '匯入 ' + incoming.length + ' 句對；同源句以匯入版為準。' }; }
  if (action === 'clear') return { entries: [], ok: true };
  return { entries, count: entries.length }; }
function coverSeriesV29(titles, opts) {
  const o = opts || {}; const list = (titles && titles.length ? titles : ['精華短片'])
    .map(t => String(typeof t === 'string' ? t : (t.title || '')).trim()).filter(Boolean).slice(0, 24);
  const layout = o.layout || 'bottom-band'; const fg = o.fg || '#ffffff', bg = o.bg || '#0b5d4e';
  const accent = o.accent || '#ff7a59';
  const base = coverLayoutV26(list, { ratio: o.ratio || '9:16', quality: o.quality || '1080p', fg, bg });
  const rows = base.rows.map((r, i) => ({ index: i, title: r.title, lines: r.lines,
    fontPx: base.batchFontPx, layout, fg, bg, accent, contrast: r.contrast,
    contrastOk: r.contrastOk, fits: r.fits, warning: r.warning || '',
    safe: r.fits && r.contrastOk,
    fileName: 'cover-' + String(i + 1).padStart(2, '0') + '-' + r.fileName }));
  return { rows, layout, fontPx: base.batchFontPx, dims: base.dims,
    consistent: rows.every(r => r.fontPx === base.batchFontPx && r.layout === layout),
    safeCount: rows.filter(r => r.safe).length,
    list: rows.map(r => r.fileName + '\t' + r.title + (r.safe ? '' : '\t⚠ ' + (r.warning || '對比不足'))).join('\n'),
    note: '系列封面統一版式/字級/顏色；逐張標題安全檢查，太長或對比不足會標示唔硬塞。' }; }
function sanitizeTemplateV29(t) {
  if (!t || typeof t !== 'object') return null;
  const o = {}; ['id','label','category','mode','format','purpose','subAnim','titlePreset','brand']
    .forEach(k => { if (t[k] != null) o[k] = String(t[k]).slice(0, 60); });
  o.targetSec = clamp(+t.targetSec || 60, 5, 3600); o.favourite = !!t.favourite;
  o.id = o.id || uid('tpl'); o.label = o.label || '自訂範本';
  o.category = o.category || o.mode || 'custom'; return o; }
function templateLibraryV29(userTemplates, action, payload) {
  const p = payload || {};
  let user = (userTemplates || []).map(sanitizeTemplateV29).filter(Boolean).slice(0, 100);
  const builtin = PROJECT_TEMPLATES_V23.map(t => Object.assign(sanitizeTemplateV29(t),
    { builtin: true, category: t.mode }));
  if (action === 'add') { const t = sanitizeTemplateV29(p.template);
    if (t) { user = user.filter(x => x.id !== t.id); user.unshift(t); }
    return { user, ok: !!t, note: '範本只存本機，唔上傳。' }; }
  if (action === 'fav') { user.forEach(t => { if (t.id === p.id) t.favourite = !t.favourite; });
    return { user, ok: true }; }
  if (action === 'remove') return { user: user.filter(t => t.id !== p.id), ok: true };
  if (action === 'export') return { user, ok: true,
    text: JSON.stringify({ kind: 'cantonreel-template-library-v29', version: VERSION,
      templates: user }, null, 2), note: '範本庫匯出剔除 Key 同媒體，只含設定。' };
  if (action === 'import') { let j; try { j = JSON.parse(p.text || ''); }
      catch (e) { return { user, ok: false, imported: 0, note: '唔係有效 JSON' }; }
    const incoming = (j.templates || []).map(sanitizeTemplateV29).filter(Boolean);
    incoming.forEach(t => { user = user.filter(x => x.id !== t.id); user.push(t); });
    return { user: user.slice(0, 100), ok: true, imported: incoming.length,
      note: '匯入 ' + incoming.length + ' 個範本（未知欄位已剔除）。' }; }
  const q = String(p.query || '').trim().toLowerCase();
  const all = builtin.concat(user.map(t => Object.assign({}, t, { builtin: false })));
  const results = all.filter(t => (!p.category || t.category === p.category) &&
    (!p.favouritesOnly || t.favourite) &&
    (!q || (t.label + ' ' + t.category + ' ' + t.format).toLowerCase().includes(q)))
    .sort((a, b) => (b.favourite ? 1 : 0) - (a.favourite ? 1 : 0))
    .map(t => Object.assign({}, t, { preview: t.label + '｜' + t.format + '｜約 ' +
      t.targetSec + ' 秒｜字幕動畫 ' + (t.subAnim || 'none') + '｜標題 ' + (t.titlePreset || '-') }));
  return { user, results, categories: [...new Set(all.map(t => t.category))],
    note: '範本庫本機搜尋/分類/收藏；預覽只係設定摘要，套用唔郁片段字幕。' }; }
function waveformEditV29(ops, opts) {
  const o = opts || {}; const dur = Math.max(0, +o.duration || 0);
  const valid = ['cut', 'mute', 'fade-in', 'fade-out', 'marker'];
  let rows = (ops || []).map((x, i) => ({ index: i, type: valid.includes(x.type) ? x.type : 'marker',
    start: Math.max(0, +x.start || 0), end: Math.max(0, +x.end || 0),
    label: String(x.label || '').slice(0, 60) }))
    .filter(x => x.end > x.start && (!dur || x.start < dur))
    .map(x => Object.assign(x, { end: dur ? Math.min(x.end, dur) : x.end }))
    .sort((a, b) => a.start - b.start);
  const mergeRanges = type => { const rs = rows.filter(r => r.type === type)
      .map(r => [r.start, r.end]); const out = [];
    rs.forEach(r => { const last = out[out.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push(r.slice()); });
    return out; };
  const cuts = mergeRanges('cut'), mutes = mergeRanges('mute');
  const cutSec = cuts.reduce((a, r) => a + r[1] - r[0], 0);
  const filters = [];
  mutes.forEach(r => filters.push("volume=0:enable='between(t," + r[0].toFixed(2) + ',' + r[1].toFixed(2) + ")'"));
  rows.filter(r => r.type === 'fade-in').forEach(r =>
    filters.push('afade=t=in:st=' + r.start.toFixed(2) + ':d=' + (r.end - r.start).toFixed(2)));
  rows.filter(r => r.type === 'fade-out').forEach(r =>
    filters.push('afade=t=out:st=' + r.start.toFixed(2) + ':d=' + (r.end - r.start).toFixed(2)));
  return { ops: rows, cuts, mutes, markers: rows.filter(r => r.type === 'marker'),
    cutSec: Math.round(cutSec * 10) / 10,
    keptSec: dur ? Math.round((dur - cutSec) * 10) / 10 : null,
    ffmpegAudioFilters: filters,
    desktop: '桌面版用同一組選區參數真處理（cut 用 trim/concat、mute/fade 用 ' +
      (filters.join(',') || '無音訊 filter') + '）',
    note: '波形選區剪切/靜音/淡化/標記；重疊選區自動合併，唔會重複剪。' }; }
const RHYTHM_PRESETS_V29 = { elder: { label: '長者慢讀', maxCps: 8 },
  child: { label: '兒童', maxCps: 10 }, standard: { label: '一般', maxCps: 14 },
  fast: { label: '快節奏社交', maxCps: 18 } };
function subtitleRhythmV29(cues, opts) {
  const o = opts || {}; const preset = RHYTHM_PRESETS_V29[o.preset] || RHYTHM_PRESETS_V29.standard;
  const maxCps = +o.maxCps || preset.maxCps;
  const rows = (cues || []).map((c, i) => { const text = String(c.text || '');
    const chars = [...text.replace(/\s/g, '')].length;
    const dur = Math.max(0.1, (+c.end || 0) - (+c.start || 0));
    const cps = Math.round(chars / dur * 10) / 10;
    const heat = cps <= maxCps * 0.7 ? 'cool' : cps <= maxCps ? 'warm' : 'hot';
    let splitSuggestion = '';
    if (heat === 'hot') { const mid = Math.floor(text.length / 2);
      const punct = [...text].findIndex((ch, j) => j >= mid - 6 && '，。！？；、,.!?;'.includes(ch));
      splitSuggestion = punct > 0 ? text.slice(0, punct + 1) + ' ⏎ ' + text.slice(punct + 1)
        : '建議拆成兩句或延長顯示時間至約 ' + Math.ceil(chars / maxCps * 10) / 10 + ' 秒'; }
    return { index: i, start: +c.start || 0, end: +c.end || 0, text, chars,
      durSec: Math.round(dur * 10) / 10, cps, heat, splitSuggestion }; });
  const hot = rows.filter(r => r.heat === 'hot');
  return { rows, preset: o.preset || 'standard', maxCps,
    heatmap: rows.map(r => r.heat === 'hot' ? '🔴' : r.heat === 'warm' ? '🟡' : '🟢').join(''),
    hotCount: hot.length,
    avgCps: rows.length ? Math.round(rows.reduce((a, r) => a + r.cps, 0) / rows.length * 10) / 10 : 0,
    note: preset.label + '閱讀速度上限 ' + maxCps + ' 字/秒；過密句俾拆句建議，唔自動改字幕。' }; }
function versionCompareV29(versions, opts) {
  const o = opts || {}; const must = parseKeywords(o.mustHave || '');
  const rows = (versions || []).slice(0, 6).map((v, i) => {
    const clips = v.clips || v.segments || [];
    const dur = clips.reduce((a, c) => a + Math.max(0, (+c.end || 0) - (+c.start || 0)), 0);
    const text = clips.map(c => String(c.text || c.name || '')).join(' ');
    const hit = must.filter(k => keywordInText(text, k));
    const scores = clips.map(c => +c.score).filter(x => !isNaN(x));
    return { index: i, name: String(v.name || '版本 ' + (i + 1)).slice(0, 60),
      clipCount: clips.length, durSec: Math.round(dur * 10) / 10,
      avgScore: scores.length ? Math.round(scores.reduce((a, x) => a + x, 0) / scores.length * 10) / 10 : null,
      keywordHits: hit, keywordMissing: must.filter(k => !hit.includes(k)),
      keywordCoverage: must.length ? Math.round(hit.length / must.length * 100) : null,
      clipKeys: clips.map(c => (c.mediaId || '') + ':' + (+c.start || 0) + '-' + (+c.end || 0)) }; });
  const best = key => rows.length ? rows.slice().sort((a, b) =>
    ((b[key] == null ? -1 : b[key]) - (a[key] == null ? -1 : a[key])))[0].name : null;
  let merged = null;
  if (Array.isArray(o.mergeIndexes)) { const seen = new Set(); const clips = [];
    o.mergeIndexes.forEach(vi => { const v = (versions || [])[vi]; if (!v) return;
      (v.clips || v.segments || []).forEach(c => {
        const key = (c.mediaId || '') + ':' + (+c.start || 0) + '-' + (+c.end || 0);
        if (!seen.has(key)) { seen.add(key); clips.push(c); } }); });
    clips.sort((a, b) => (+a.start || 0) - (+b.start || 0));
    merged = { clips, clipCount: clips.length,
      durSec: Math.round(clips.reduce((a, c) => a + Math.max(0, (+c.end || 0) - (+c.start || 0)), 0) * 10) / 10 }; }
  return { rows, bestScore: best('avgScore'), bestKeywords: best('keywordCoverage'), merged,
    note: '多版本並排比較時長/平均分/必有字覆蓋；合併自動去重，揀邊版由你決定。' }; }
function exportVerifyV29(result, history) {
  const r = result || {}; const est = +r.estMB || 0, actual = +r.actualMB || 0;
  const deviationPct = est > 0 && actual > 0 ? Math.round((actual - est) / est * 100) : null;
  const qc = r.qc || qcReportV24(r.qcInput || {});
  const advice = [];
  if (!r.ok) advice.push('輸出失敗：先睇錯誤訊息，缺片先 relink、空間唔夠先清封存，再用同一設定重試');
  if (deviationPct != null && Math.abs(deviationPct) > 30)
    advice.push('檔案大小同估算差 ' + deviationPct + '%：檢查碼率/解像度/時長設定，估算只係參考');
  (qc.checks || []).filter(c => c.level !== 'green' && c.fix)
    .forEach(c => advice.push(c.detail + ' → ' + c.fix));
  if (!advice.length) advice.push('驗證通過，可以入發布包；發布前仍建議人手睇一次頭尾');
  const hist = exportHistoryV28(history || [], 'add', { fileName: r.fileName,
    format: r.format, quality: r.quality, platform: r.platform, fps: r.fps,
    durSec: r.durSec, sizeMB: actual || null, qcScore: qc.score, settings: r.settings || r });
  return { ok: !!r.ok && qc.grade !== 'fail', qc, deviationPct, advice,
    history: hist.entries, entry: hist.entry,
    note: '輸出後自動 QC 入歷史；失敗俾重試建議，唔自動重輸出燒電。' }; }
function a11yAuditV29(stats) {
  const s = stats || {}; const rows = [];
  const add = (id, label, level, detail, jump) => rows.push({ id, label, level, detail, jump: jump || '' });
  const posTab = +s.positiveTabindex || 0;
  add('focus-order', '焦點順序', posTab ? 'yellow' : 'green',
    posTab ? posTab + ' 個元素用正 tabindex，會打亂鍵盤順序' : '冇正 tabindex，焦點跟 DOM 順序',
    'v29A11yOut');
  const unlabelled = s.unlabelled || [];
  add('labels', '標籤缺失', unlabelled.length ? 'yellow' : 'green',
    unlabelled.length ? unlabelled.length + ' 個控件未有可讀標籤：' +
      unlabelled.slice(0, 5).join('、') : '控件都有文字或 aria-label', unlabelled[0] || '');
  (s.contrastPairs || [['#14231f', '#ffffff', '正文']]).forEach(p => {
    const ratio = contrastRatioV22(p[0], p[1]);
    add('contrast-' + p[2], '對比 ' + p[2], ratio != null && ratio >= 4.5 ? 'green' : 'yellow',
      p[0] + ' / ' + p[1] + ' = ' + ratio + ':1（AA ≥4.5）', ''); });
  const small = (s.touchTargets || []).filter(t => (+t.h || 0) < 44 || (+t.w || 0) < 44);
  add('touch', '觸控目標', small.length ? 'yellow' : 'green',
    small.length ? small.length + ' 個目標細過 44px：' +
      small.slice(0, 5).map(t => t.id || t.label).join('、') : '量度到嘅目標都 ≥44px',
    (small[0] && small[0].id) || '');
  add('focus-visible', '焦點可見', s.focusVisible === false ? 'yellow' : 'green',
    s.focusVisible === false ? '未偵測到 :focus-visible 樣式' : ':focus-visible 外框保留', '');
  add('motion', '減少動畫', s.reducedMotion === false ? 'yellow' : 'green',
    'prefers-reduced-motion 同程式內減少動畫開關', '');
  const green = rows.filter(r => r.level === 'green').length;
  return { rows, green, total: rows.length,
    score: Math.round(green / rows.length * 100),
    note: '無障礙審計係程式內量度（焦點/標籤/對比/觸控），唔係 WCAG 認證；真螢幕閱讀器未驗。修復掣會跳去相關位置。' }; }



/* ---------- v3.0 dashboard / publish check / navigation / parity / budget /
   docs / learning paths / milestone (big integration) ---------- */
function dashboardV30(project, opts) {
  const p = project || {}, o = opts || {};
  const clips = p.clips || [], dur = timelineDur(clips) || clips.reduce((a,c)=>a+Math.max(0,(+c.end||0)-(+c.start||0)),0);
  const tracks = (p.subTracks || []).filter(t => (t.cues || []).length);
  const cues = tracks.flatMap(t => t.cues || []);
  const must = parseKeywords(p.keep || o.mustHave || '');
  const clipText = clips.map(c => (c.text || '') + ' ' + (c.title || '')).join(' ') +
    ' ' + cues.map(c => c.text).join(' ');
  const mustHit = must.filter(k => keywordInText(clipText, k));
  const review = cues.length ? subtitleReview(cues, {}) : null;
  const history = o.exportHistory || [], archives = o.archives || [];
  const latestQc = o.qcScore != null ? +o.qcScore
    : (history.find(h => h.qcScore != null) || {}).qcScore;
  const missing = o.missingMedia == null ? null : o.missingMedia;
  const sections = [
    { id: 'highlights', label: '精華片段', target: 'essenceCard',
      done: clips.length > 0, level: clips.length ? 'green' : 'red',
      detail: clips.length ? clips.length + ' 段 · ' + dur.toFixed(1) + ' 秒' +
        (must.length ? ' · 必有字 ' + mustHit.length + '/' + must.length : '')
        : '未有精華段，先行五步自動剪' },
    { id: 'subtitles', label: '字幕', target: 'v19Card',
      done: cues.length > 0 && !(review && review.flagged),
      level: !cues.length ? 'yellow' : (review.flagged ? 'yellow' : 'green'),
      detail: !cues.length ? '未有字幕軌' : tracks.length + ' 軌 ' + cues.length +
        ' 句' + (review.flagged ? ' · ' + review.flagged + ' 句要覆核' : ' · 覆核完成') },
    { id: 'media', label: '原片連接', target: 'essenceCard',
      done: missing != null && !missing.length,
      level: missing == null ? 'yellow' : missing.length ? 'red' : 'green',
      detail: missing == null ? '未提供連接狀態，輸出前確認'
        : missing.length ? '缺 ' + missing.length + ' 個媒體，要 relink'
        : '媒體齊全或字卡項目' },
    { id: 'qc', label: '輸出 QC', target: 'v24Card',
      done: latestQc != null && latestQc >= 80,
      level: latestQc == null ? 'yellow' : latestQc >= 80 ? 'green' : 'yellow',
      detail: latestQc == null ? '未跑 QC，輸出後抽幀檢查'
        : '最近 QC ' + latestQc + ' 分' },
    { id: 'exports', label: '輸出紀錄', target: 'v28Card',
      done: history.length > 0, level: history.length ? 'green' : 'yellow',
      detail: history.length ? history.length + ' 次輸出 · 最近 ' +
        (history[0].fileName || '') : '未有輸出紀錄' },
    { id: 'archive', label: '項目封存', target: 'v28Card',
      done: archives.length > 0 || !!o.archived,
      level: (archives.length || o.archived) ? 'green' : 'yellow',
      detail: o.archived ? '目前項目已封存' : archives.length
        ? archives.length + ' 個封存項目' : '未封存（可選，唔包原片）' }];
  const weights = { highlights: 30, subtitles: 25, media: 15, qc: 15, exports: 10, archive: 5 };
  const completion = sections.reduce((a, s) => a + (s.done ? weights[s.id] : 0), 0);
  const nextSteps = sections.filter(s => !s.done)
    .sort((a, b) => (a.level === 'red' ? 0 : 1) - (b.level === 'red' ? 0 : 1) ||
      weights[b.id] - weights[a.id])
    .map(s => ({ id: s.id, target: s.target,
      text: (s.level === 'red' ? '先修：' : '下一步：') + s.label + ' — ' + s.detail }));
  return { sections, completion, nextSteps,
    counts: { red: sections.filter(s => s.level === 'red').length,
      yellow: sections.filter(s => s.level === 'yellow').length,
      green: sections.filter(s => s.level === 'green').length },
    note: completion >= 95 ? '項目接近完成，跑一鍵發布檢查先發布。'
      : '完成度按精華/字幕/原片/QC/輸出/封存加權；封存係可選。' };
}
function publishCheckV30(project, opts) {
  const p = project || {}, o = opts || {};
  const bundle = publishBundlePlan(p, o);
  const quality = qualityDashboard(p, o);
  const platform = platformCheck(p, o.platform || p.platform || 'tiktok', o.fileMB);
  const priv = privacyScan(p, o);
  const cues = ((p.subTracks || []).find(t => (t.cues || []).length) || {}).cues || [];
  const rhythm = cues.length ? subtitleRhythmV29(cues, { preset: o.rhythmPreset }) : null;
  const cover = bundle.cover || coverPlan(p, o);
  const rows = [];
  const add = (id, label, level, detail, target) =>
    rows.push({ id, label, level, detail, target });
  const needFiles = ['01-titles.txt', '02-description.txt', '04-chapters.txt',
    '05-subtitles.srt', '08-project.json', '09-manifest.json'];
  const haveFiles = bundle.files.map(f => f.name);
  const missingFiles = needFiles.filter(f => !haveFiles.includes(f));
  add('bundle', '發布包完整性', missingFiles.length ? 'red' : 'green',
    missingFiles.length ? '缺 ' + missingFiles.join('、')
      : bundle.files.length + ' 個檔案齊全（標題/簡介/章節/字幕/項目/manifest）', 'v17Card');
  add('platform', '平台規格', platform.ok ? 'green' : 'yellow',
    platform.checks.filter(c => !c.ok).map(c => c.text).join('、') ||
      '符合 ' + platform.platform.id + ' 規格（' + platform.checkedAt + ' 核查）', 'v19Card');
  const licenceFindings = priv.findings.filter(f => f.kind === 'licence');
  const privacyFindings = priv.findings.filter(f => f.kind !== 'licence');
  add('privacy', '私隱檢查', privacyFindings.length ? 'red' : 'green',
    privacyFindings.length ? privacyFindings.length + ' 項提醒：' +
      privacyFindings.slice(0, 3).map(f => f.label).join('、')
      : '未發現電郵/電話/證件樣式', 'v17Card');
  add('licence', '素材授權', licenceFindings.length ? 'yellow' : 'green',
    licenceFindings.length ? licenceFindings.map(f => f.label).join('、')
      : '授權紀錄齊全或未用外部素材', 'v18Card');
  add('subtitles', '字幕', !cues.length ? 'yellow'
      : (rhythm && rhythm.hotCount ? 'yellow' : 'green'),
    !cues.length ? '未有字幕，建議加字幕先發布'
      : cues.length + ' 句' + (rhythm && rhythm.hotCount
        ? ' · ' + rhythm.hotCount + ' 句太密要拆' : ' · 節奏可讀'), 'v29Card');
  add('cover', '封面', cover.title && cover.title.length <= 40 ? 'green' : 'yellow',
    '封面 ' + cover.dims.w + '×' + cover.dims.h + ' · 標題「' +
      String(cover.title || '').slice(0, 24) + '」放安全區', 'v29Card');
  const qcScore = o.qcScore != null ? +o.qcScore
    : ((o.exportHistory || []).find(h => h.qcScore != null) || {}).qcScore;
  add('qc', '輸出 QC', qcScore == null ? 'yellow' : qcScore >= 80 ? 'green' : 'yellow',
    qcScore == null ? '未有 QC 分，輸出後跑 QC' : '最近 QC ' + qcScore + ' 分', 'v24Card');
  add('quality', '質素總表', quality.counts.red ? 'red'
      : quality.counts.yellow ? 'yellow' : 'green',
    '紅 ' + quality.counts.red + ' · 黃 ' + quality.counts.yellow +
      ' · 綠 ' + quality.counts.green + '；' + quality.note, 'v20Card');
  const counts = { red: rows.filter(r => r.level === 'red').length,
    yellow: rows.filter(r => r.level === 'yellow').length,
    green: rows.filter(r => r.level === 'green').length };
  const score = Math.round(rows.reduce((a, r) =>
    a + (r.level === 'green' ? 100 : r.level === 'yellow' ? 60 : 0), 0) / rows.length);
  return { rows, counts, score, canPublish: counts.red === 0, bundleFiles: haveFiles,
    note: counts.red ? '有紅燈，修好先發布；唔自動上載，發布逐次批准。'
      : counts.yellow ? '可以發布，但黃燈逐項確認；唔自動上載。'
      : '全部綠燈，可以發布；仍要人手批准先上載。' };
}
const FEATURE_CATALOG_V30 = [
  { id: 'essence', card: 'essenceCard', group: 'general', common: true, kw: '精華 五步 剪 highlights essence dashboard 儀表板' },
  { id: 'dashboard', card: 'v30Card', group: 'general', common: true, kw: '儀表板 完成度 下一步 dashboard progress' },
  { id: 'publish-check', card: 'v30Card', group: 'export', common: true, kw: '發布檢查 一鍵 publish check' },
  { id: 'publish', card: 'v17Card', group: 'export', common: true, kw: '發布包 封面 hashtag publish pack' },
  { id: 'batch', card: 'v17Card', group: 'export', kw: '一片多版 批量 variants batch' },
  { id: 'cleanup', card: 'v21Card', group: 'edit', kw: '靜音 贅詞 jump cut silence filler' },
  { id: 'scene', card: 'v21Card', group: 'edit', kw: '場景 鏡頭 scene detect' },
  { id: 'broll', card: 'v18Card', group: 'edit', kw: 'B-roll 配圖 素材' },
  { id: 'text-edit', card: 'v25Card', group: 'edit', kw: '文字剪片 逐字稿 text edit' },
  { id: 'waveform', card: 'v29Card', group: 'audio', kw: '波形 選區 waveform' },
  { id: 'narration', card: 'v23Card', group: 'audio', kw: '旁白 錄音 TTS 配音 narration' },
  { id: 'mixer', card: 'v25Card', group: 'audio', kw: '混音 EQ ducking mixer' },
  { id: 'review', card: 'v19Card', group: 'subtitle', common: true, kw: '字幕覆核 經文 review proof' },
  { id: 'rhythm', card: 'v29Card', group: 'subtitle', kw: '字幕節奏 閱讀速度 rhythm' },
  { id: 'tm', card: 'v29Card', group: 'subtitle', kw: '翻譯記憶 translation memory' },
  { id: 'subtitle-format', card: 'v21Card', group: 'subtitle', kw: '字幕 ASS TTML SBV 格式' },
  { id: 'brand', card: 'v18Card', group: 'brand', kw: '品牌 標誌 brand kit' },
  { id: 'cover', card: 'v29Card', group: 'brand', kw: '封面 系列 cover series' },
  { id: 'qc', card: 'v24Card', group: 'export', common: true, kw: 'QC 抽幀 響度 quality check' },
  { id: 'archive', card: 'v28Card', group: 'project', kw: '封存 備份 archive backup' },
  { id: 'privacy', card: 'v28Card', group: 'safety', kw: '私隱 審計 privacy audit' },
  { id: 'a11y', card: 'v29Card', group: 'safety', kw: '無障礙 accessibility WCAG' },
  { id: 'docs', card: 'v30Card', group: 'help', common: true, kw: '文件 說明 故障 docs faq help' },
  { id: 'learning', card: 'v30Card', group: 'help', kw: '教學路徑 新手 教會 learning path' },
  { id: 'parity', card: 'v30Card', group: 'project', kw: '桌面 一致性 交接 desktop parity' },
  { id: 'trial-wizard', card: 'v31Card', group: 'general', common: true, kw: '真片試用精靈 wizard trial 逐步' },
  { id: 'error-rescue', card: 'v31Card', group: 'help', common: true, kw: '錯誤自救 診斷 error rescue diagnostic' },
  { id: 'handover', card: 'v31Card', group: 'project', kw: '桌面交接包 校驗碼 handover checksum' },
  { id: 'clip-tags', card: 'v31Card', group: 'edit', kw: '精華段標籤 分類 tags' },
  { id: 'watermark', card: 'v31Card', group: 'brand', kw: '水印 透明度 watermark' }];
function featureNavV30(query, opts) {
  const o = opts || {}, q = String(query || '').trim().toLowerCase();
  const favorites = (o.favorites || []).filter(id =>
    FEATURE_CATALOG_V30.some(f => f.id === id));
  const recent = (o.recent || []).filter(id =>
    FEATURE_CATALOG_V30.some(f => f.id === id)).slice(0, 8);
  const mode = o.mode === 'advanced' ? 'advanced' : 'general';
  const visible = FEATURE_CATALOG_V30.filter(f =>
    mode === 'advanced' || f.common || favorites.includes(f.id));
  const matched = visible.filter(f => !q ||
    (f.id + ' ' + f.group + ' ' + f.kw).toLowerCase().includes(q));
  const groups = {};
  matched.forEach(f => { (groups[f.group] = groups[f.group] || []).push(
    Object.assign({}, f, { favourite: favorites.includes(f.id),
      recent: recent.includes(f.id) })); });
  return { mode, groups, results: matched.map(f => Object.assign({}, f,
      { favourite: favorites.includes(f.id), recent: recent.includes(f.id) })),
    favorites, recent, visibleCount: visible.length,
    totalCount: FEATURE_CATALOG_V30.length,
    note: mode === 'general'
      ? '一般模式只留五步精華+常用+收藏；進階模式全開。'
      : '進階模式全部功能可搜尋；收藏同最近只存本機。' };
}
function featureNavOpsV30(state, action, id) {
  const s = { favorites: ((state || {}).favorites || []).slice(),
    recent: ((state || {}).recent || []).slice() };
  if (!FEATURE_CATALOG_V30.some(f => f.id === id)) return { state: s, ok: false };
  if (action === 'fav') s.favorites = s.favorites.includes(id)
    ? s.favorites.filter(x => x !== id) : [id, ...s.favorites].slice(0, 20);
  if (action === 'use') s.recent = [id, ...s.recent.filter(x => x !== id)].slice(0, 8);
  return { state: s, ok: true };
}
function parityReportV30(opts) {
  const o = opts || {};
  const rows = [
    { id: 'essence', feature: '長片精華五步', web: 'full', desktop: 'full', detail: '兩邊都用必有重點字+評分；桌面 --essence 真渲染' },
    { id: 'transcribe', feature: '逐字稿轉錄', web: 'partial', desktop: 'full', detail: 'WebApp 咪高峰聽寫唔係影片轉錄；桌面 Whisper 本機轉錄' },
    { id: 'export-speed', feature: '輸出速度', web: 'partial', desktop: 'full', detail: 'WebApp 即時錄製（前景）；桌面 FFmpeg 快過實時+佇列' },
    { id: 'subtitles', feature: '字幕燒入/軟字幕', web: 'full', desktop: 'full', detail: '兩邊重點字高亮；桌面 ASS 動畫更完整' },
    { id: 'qc', feature: '輸出 QC', web: 'partial', desktop: 'full', detail: 'WebApp 計劃檢查；桌面 blackdetect/freezedetect/loudnorm 真量度' },
    { id: 'proxy', feature: '代理媒體', web: 'partial', desktop: 'full', detail: 'WebApp 對應狀態；桌面 --proxy-batch 真生成' },
    { id: 'archive', feature: '封存/加密備份', web: 'full', desktop: 'partial', detail: 'WebApp AES-GCM 加密備份；桌面項目 JSON 交接' },
    { id: 'offline', feature: '離線使用', web: 'full', desktop: 'full', detail: 'WebApp PWA 快取；桌面本機檔案，唔上傳原片' }];
  const stem = safeFileStem(o.projectTitle || 'cantonreel');
  const handover = [
    'python3 desktop/essencecut.py --doctor',
    'python3 desktop/essencecut.py --project ' + stem + '-project.json --media-dir . --out ' + stem + '.mp4',
    'python3 desktop/essencecut.py --qc ' + stem + '.mp4'].join('\n');
  return { rows, handover,
    counts: { same: rows.filter(r => r.web === r.desktop).length,
      different: rows.filter(r => r.web !== r.desktop).length },
    note: '差異誠實標示：WebApp 即時錄製同轉錄有限制，長片/批量用桌面；唔扮兩邊完全一樣。' };
}
function perfBudgetV30(stats) {
  const s = stats || {}, rows = [];
  const add = (id, label, value, budget, unit, advice) => {
    const v = +value || 0, ratio = budget ? v / budget : (v > 0 ? 999 : 0);
    rows.push({ id, label, value: v, budget, unit,
      level: ratio <= 1 ? 'green' : ratio <= 1.2 ? 'yellow' : 'red',
      advice: ratio <= 1 ? '喺預算內' : advice }); };
  add('html', 'index.html', s.html, 450 * 1024, 'bytes', '收起進階卡、唔加第三方資源');
  add('core', 'core.js', s.core, 500 * 1024, 'bytes', '純邏輯保持零依賴');
  add('i18n', 'i18n.js', s.i18n, 150 * 1024, 'bytes', '三語字串唔重複大段文字');
  add('total', '首屏資源總量', (+s.html || 0) + (+s.core || 0) + (+s.i18n || 0) + (+s.icons || 0),
    1100 * 1024, 'bytes', '零第三方請求、PWA 快取');
  add('dom', 'DOM 節點', s.dom, 5000, 'nodes', '一般模式收起進階、清單虛擬化');
  add('resources', '載入資源數', s.resources, 12, 'files', '同源靜態檔為主');
  add('third-party', '第三方請求', s.thirdParty, 0, 'requests', '唔加追蹤/廣告/外部字型');
  const counts = { red: rows.filter(r => r.level === 'red').length,
    yellow: rows.filter(r => r.level === 'yellow').length,
    green: rows.filter(r => r.level === 'green').length };
  return { rows, counts, ok: counts.red === 0,
    note: '預算係守門線唔係跑分；真機載入時間未量度，唔扮分數。' };
}
const DOCS_V30 = HELP_TOPICS_V21.concat([
  { id: 'dashboard', title: { 'zh-Hant': '項目儀表板同發布檢查', 'zh-Hans': '项目仪表板和发布检查', en: 'Dashboard and publish check' },
    body: { 'zh-Hant': '儀表板睇精華/字幕/QC/輸出完成度同下一步；一鍵發布檢查紅燈修好先發布，唔自動上載。', 'zh-Hans': '仪表板看精华/字幕/QC/导出完成度和下一步；一键发布检查红灯修好才发布，不自动上传。', en: 'The dashboard shows highlights/subtitles/QC/export completion and next steps; fix publish-check red lights first. Nothing auto-uploads.' } },
  { id: 'parity', title: { 'zh-Hant': 'WebApp 同桌面版差異', 'zh-Hans': 'WebApp 与桌面版差异', en: 'WebApp vs desktop differences' },
    body: { 'zh-Hant': 'WebApp 輸出即時錄製、轉錄有限；桌面 FFmpeg 快過實時、Whisper 本機轉錄、QC 真量度。長片用桌面交接指令。', 'zh-Hans': 'WebApp 导出实时录制、转录有限；桌面 FFmpeg 快过实时、Whisper 本机转录、QC 真量度。长片用桌面交接命令。', en: 'WebApp export is real-time with limited transcription; desktop uses FFmpeg faster than real time, local Whisper and measured QC. Use the handover commands for long videos.' } },
  { id: 'troubleshoot', title: { 'zh-Hant': '故障排除流程', 'zh-Hans': '故障排除流程', en: 'Troubleshooting flow' },
    body: { 'zh-Hant': '1 睇儀表板紅燈 2 跑項目健康修復 3 缺片先 relink 4 字幕太密拆句 5 輸出失敗改桌面版 6 匯出問題回報（自動剔 Key/電郵/電話）。', 'zh-Hans': '1 看仪表板红灯 2 跑项目健康修复 3 缺片先 relink 4 字幕太密拆句 5 导出失败改桌面版 6 汇出问题回报（自动剔 Key/邮箱/电话）。', en: '1 Check dashboard red lights 2 Run project health fix 3 Relink missing media 4 Split dense captions 5 Use desktop if export fails 6 Export an issue report (keys/email/phone stripped).' } },
  { id: 'faq-keys', title: { 'zh-Hant': '常見問題：要唔要 AI Key？', 'zh-Hans': '常见问题：要不要 AI Key？', en: 'FAQ: do I need an AI key?' },
    body: { 'zh-Hant': '唔使。本機規則即用；自帶 Key（最多 5 個）可多 Agent 分工，先揀免費唔綁卡或本地 Ollama/LM Studio，Key 只存裝置。', 'zh-Hans': '不用。本机规则即用；自带 Key（最多 5 个）可多 Agent 分工，先选免费不绑卡或本地 Ollama/LM Studio，Key 只存设备。', en: 'No. Local rules work immediately; bring up to 5 of your own keys for multi-agent help. Prefer free no-card or local Ollama/LM Studio; keys stay on your device.' } }]);
function docsSearchV30(query, lang) {
  const q = String(query || '').trim().toLowerCase(), L = lang || 'zh-Hant';
  const results = DOCS_V30.filter(t => !q ||
    (t.id + ' ' + Object.values(t.title).join(' ') + ' ' +
     Object.values(t.body).join(' ')).toLowerCase().includes(q))
    .map(t => ({ id: t.id, title: t.title[L] || t.title['zh-Hant'],
      body: t.body[L] || t.body['zh-Hant'] }));
  return { results, total: DOCS_V30.length,
    note: results.length ? '文件中心三語搜尋；故障排除先睇儀表板紅燈。'
      : '搵唔到，試下「字幕」「輸出」「桌面」「Key」。' };
}
const LEARNING_PATHS_V30 = [
  { id: 'beginner', label: { 'zh-Hant': '新手入門', 'zh-Hans': '新手入门', en: 'Beginner' },
    steps: [
      { id: 'import', target: 'essenceCard', label: '放一段長片' },
      { id: 'spec', target: 'essenceCard', label: '揀時長比例必有字' },
      { id: 'pick', target: 'essenceCard', label: '自動剪精華' },
      { id: 'export', target: 'essenceCard', label: '輸出同 QC' }] },
  { id: 'church', label: { 'zh-Hant': '教會講道', 'zh-Hans': '教会讲道', en: 'Church sermon' },
    steps: [
      { id: 'sermon-mode', target: 'v17Card', label: '講道結構模式' },
      { id: 'scripture', target: 'v19Card', label: '經文出處覆核' },
      { id: 'quote', target: 'v25Card', label: '金句牆圖卡' },
      { id: 'publish', target: 'v30Card', label: '發布檢查' }] },
  { id: 'teaching', label: { 'zh-Hant': '教學影片', 'zh-Hans': '教学影片', en: 'Teaching' },
    steps: [
      { id: 'chapters', target: 'v25Card', label: '自動章節標題' },
      { id: 'rhythm', target: 'v29Card', label: '字幕節奏' },
      { id: 'cards', target: 'v23Card', label: '數據圖卡' },
      { id: 'series', target: 'v18Card', label: '系列分集' }] },
  { id: 'news', label: { 'zh-Hant': '新聞資訊', 'zh-Hans': '新闻资讯', en: 'News' },
    steps: [
      { id: 'news-mode', target: 'v23Card', label: '新聞模式來源標籤' },
      { id: 'ticker', target: 'v23Card', label: '標題條跑馬燈' },
      { id: 'privacy', target: 'v28Card', label: '私隱檢查' },
      { id: 'publish', target: 'v30Card', label: '發布檢查' }] }];
function learningPathV30(state, action, pathId, stepId) {
  const s = JSON.parse(JSON.stringify(state || {}));
  s.done = s.done || {};
  const path = LEARNING_PATHS_V30.find(x => x.id === pathId);
  if (action === 'toggle' && path && path.steps.some(x => x.id === stepId)) {
    const key = pathId + ':' + stepId;
    s.done[key] = !s.done[key];
    if (!s.done[key]) delete s.done[key];
  }
  if (action === 'reset' && path)
    path.steps.forEach(x => delete s.done[pathId + ':' + x.id]);
  const paths = LEARNING_PATHS_V30.map(x => {
    const doneCount = x.steps.filter(st => s.done[x.id + ':' + st.id]).length;
    return { id: x.id, label: x.label, steps: x.steps.map(st =>
        Object.assign({}, st, { done: !!s.done[x.id + ':' + st.id] })),
      doneCount, total: x.steps.length,
      percent: Math.round(doneCount / x.steps.length * 100),
      complete: doneCount === x.steps.length };
  });
  return { state: s, paths, note: '學習路徑進度只存本機；完成唔等於真片已驗。' };
}
const UNVERIFIED_V30 = ['真長片/真講道教學片完整流程', '真 AI/素材 Key 連線',
  'iPhone/iPad 真機匯入輸出', 'Safari MP4 同背景鎖屏輸出', '4K 效能',
  '官方商標查冊', 'GitHub CI 結果', '真 Whisper 廣東話質素',
  '真咪錄音同 TTS 廣東話質素'];
function milestoneReportV30(project, opts) {
  const p = sanitizeProject(project || {}), o = opts || {};
  const dash = dashboardV30(p, o), pub = publishCheckV30(p, o);
  const trial = trialChecklistV27(o.trialState || {});
  const features = FEATURE_CATALOG_V30.length;
  const lines = ['精剪工坊 CantonReel Studio v' + VERSION + ' 里程碑報告', '',
    '項目：' + (p.title || '未命名'),
    '儀表板完成度：' + dash.completion + '%（紅 ' + dash.counts.red +
      ' 黃 ' + dash.counts.yellow + ' 綠 ' + dash.counts.green + '）',
    '發布檢查：' + pub.score + ' 分（' + (pub.canPublish ? '可發布，黃燈確認' : '有紅燈未修') + '）',
    '功能目錄：' + features + ' 項分類導航（一般模式五步+常用，進階全開）',
    '三語、冇廣告、MIT、只上 GitHub、唔自動上載社交。', '',
    '未驗清單：', ...UNVERIFIED_V30.map(x => '- ' + x), '',
    '真片試用下一步（' + trial.doneCount + '/' + trial.total + '）：',
    ...trial.items.map(x => (x.done ? '☑ ' : '☐ ') + x.label), '',
    '下一步建議：', ...(dash.nextSteps.length
      ? dash.nextSteps.map(x => '- ' + x.text) : ['- 跑一鍵發布檢查，人手批准先發布'])];
  const text = redactDiagnostic(lines.join('\n'));
  return { text, dashboard: dash, publish: pub, trial,
    unverified: UNVERIFIED_V30.slice(), featureCount: features,
    json: JSON.stringify({ app: 'CantonReel', kind: 'milestone-v30',
      version: VERSION, completion: dash.completion, publishScore: pub.score,
      canPublish: pub.canPublish, unverified: UNVERIFIED_V30,
      trial: trial.items }, null, 2),
    note: '里程碑報告唔包 Key/原片；未驗項目誠實列明，唔扮定版。' };
}

/* ---------- v3.1 trial wizard / error rescue / desktop handover / batch subtitle
   match / clip tags / watermark / backup reminder / update prompt ---------- */
const TRIAL_WIZARD_V31 = [
  { id: 'import', label: '① 匯入真長片', target: 'essenceCard',
    pass: '至少一段真片入到，時長/解像度顯示正確',
    rescue: '格式唔支援先睇格式引導（v2.6）或桌面轉 MP4；大檔先做 proxy' },
  { id: 'essence', label: '② 五步自動剪精華', target: 'essenceCard',
    pass: '精華段數同總時長合乎設定，必有重點字入選或缺失有列明',
    rescue: '必有字搵唔到先檢查逐字稿/字幕係咪對應返條片' },
  { id: 'subtitles', label: '③ 字幕覆核', target: 'v19Card',
    pass: '字幕軌有內容，錯字/專名/經文/同步逐句望過',
    rescue: '冇字幕用桌面 Whisper 轉錄或匯入 SRT；太密用字幕節奏拆句' },
  { id: 'timeline', label: '④ Timeline 微調', target: 'essenceCard',
    pass: 'trim/排序/轉場改完預覽順暢，唔切句',
    rescue: '預覽窒用效能低耗模式或代理媒體，輸出仍用原片' },
  { id: 'export', label: '⑤ 輸出', target: 'v30Card',
    pass: '直橫/解像度正確出到檔，檔案大小合理',
    rescue: 'WebApp 輸出保持前景唔鎖機；長片改桌面交接包輸出' },
  { id: 'qc', label: '⑥ 輸出 QC', target: 'v24Card',
    pass: 'QC 報告冇紅燈，黃燈逐項確認接受',
    rescue: '黑幀/凍結/響度跟 QC 修復建議改，唔好直接發布' },
  { id: 'report', label: '⑦ 試用報告', target: 'v31Card',
    pass: '匯出試用報告，問題逐項記錄（唔包私隱）',
    rescue: '卡住先去錯誤自救中心搜尋錯誤訊息' }];
function trialWizardV31(project, state, opts) {
  const p = project || {}, o = opts || {}, s = state || {};
  const manual = s.done || {};
  const clips = p.clips || [];
  const tracks = (p.subTracks || []).filter(t => (t.cues || []).length);
  const history = o.exportHistory || [];
  const latestQc = o.qcScore != null ? +o.qcScore
    : (history.find(h => h.qcScore != null) || {}).qcScore;
  const auto = {
    import: clips.some(c => c.mediaId && c.kind !== 'card') ||
      (p.mediaManifest || []).some(m => m.status === 'ready'),
    essence: clips.length > 0,
    subtitles: tracks.length > 0,
    timeline: clips.length >= 2,
    export: history.length > 0,
    qc: latestQc != null && latestQc >= 60,
    report: false };
  const steps = TRIAL_WIZARD_V31.map(x => Object.assign({}, x, {
    autoPassed: !!auto[x.id], manualDone: !!manual[x.id],
    passed: !!auto[x.id] || !!manual[x.id],
    note: (s.notes || {})[x.id] || '' }));
  const doneCount = steps.filter(x => x.passed).length;
  const current = steps.find(x => !x.passed) || null;
  const lines = ['精剪工坊 CantonReel Studio 真片試用報告 v' + VERSION,
    '項目：' + redactDiagnostic(p.title || '未命名'),
    '進度：' + doneCount + '/' + steps.length +
      (current ? '（下一步：' + current.label + '）' : '（全部完成）'), '',
    ...steps.map(x => (x.passed ? '☑ ' : '☐ ') + x.label +
      '｜通過條件：' + x.pass +
      (x.autoPassed ? '｜程式偵測已通過' : x.manualDone ? '｜人手確認' : '') +
      (x.note ? '｜備註：' + redactDiagnostic(x.note) : '')),
    '', '（報告自動剔 Key/電郵/電話/本機路徑；唔包原片。）'];
  return { steps, doneCount, total: steps.length,
    percent: Math.round(doneCount / steps.length * 100),
    currentStep: current ? current.id : null,
    complete: doneCount === steps.length,
    report: redactDiagnostic(lines.join('\n')),
    note: '程式偵測通過唔等於真機感受好；每步都要人手望一次先打勾。' };
}
function trialWizardOpsV31(state, action, id, note) {
  const s = JSON.parse(JSON.stringify(state || {}));
  s.done = s.done || {}; s.notes = s.notes || {};
  if (action === 'reset') { s.done = {}; s.notes = {}; }
  else if (TRIAL_WIZARD_V31.some(x => x.id === id)) {
    if (action === 'toggle') { s.done[id] = !s.done[id]; if (!s.done[id]) delete s.done[id]; }
    if (note != null) s.notes[id] = String(note).slice(0, 300);
  } else return { state: s, ok: false };
  s.updatedAt = new Date().toISOString();
  return { state: s, ok: true };
}
const ERROR_CATALOG_V31 = [
  { code: 'MEDIA-MISSING', kw: 'missing relink 缺片 搵唔到原片 not found',
    title: '原片唔見咗／未 relink',
    steps: ['唔好刪項目，片段資料仲喺度', '用 relink 重新揀返原片檔案', '檔名改過都可以用大小/時長配對'] },
  { code: 'EXPORT-FAILED', kw: 'export failed 輸出失敗 mediarecorder 錄製',
    title: 'WebApp 輸出失敗',
    steps: ['保持前景唔鎖機再試', '降一級解像度重試', '長片改用桌面交接包輸出 MP4'] },
  { code: 'SUB-ENCODING', kw: 'subtitle garbled 字幕亂碼 encoding utf-8',
    title: '字幕亂碼／讀唔到',
    steps: ['確認字幕檔係 UTF-8 編碼', '試轉 SRT 再匯入', '檢查時間格式係咪 00:00:01,000'] },
  { code: 'CODEC-UNSUPPORTED', kw: 'codec hevc mkv prores 格式唔支援 cannot play',
    title: '格式／編碼唔支援',
    steps: ['睇格式引導偵測結果', '桌面版轉 MP4（H.264）再匯入', '4K 大檔先做 proxy 預覽'] },
  { code: 'STORAGE-FULL', kw: 'quota storage 儲存空間 localstorage full',
    title: '裝置儲存空間不足',
    steps: ['匯出項目備份先', '減少快照保留數量', '清走舊封存項目'] },
  { code: 'AI-KEY', kw: 'api key unauthorized 401 403 連線失敗',
    title: 'AI Key 連線失敗',
    steps: ['檢查 Key 係咪貼啱供應商', '免費額度用完會降級本機，唔使付費', '改用本地 Ollama/LM Studio'] },
  { code: 'MIC-DENIED', kw: 'microphone permission 咪權限 錄音',
    title: '咪高峰權限被拒',
    steps: ['喺瀏覽器網站設定允許咪高峰', '重新整理再錄', '或者用手機錄音 App 錄完匯入'] },
  { code: 'QC-RED', kw: 'qc black freeze loudness 黑幀 凍結 響度',
    title: '輸出 QC 紅燈',
    steps: ['跟 QC 報告逐項修復建議', '黑幀檢查片段入出點', '響度用音訊修復 preset'] }];
function errorRescueV31(query) {
  const q = String(query || '').trim().toLowerCase();
  const results = ERROR_CATALOG_V31.filter(e => !q ||
    (e.code + ' ' + e.kw + ' ' + e.title + ' ' + e.steps.join(' '))
      .toLowerCase().includes(q));
  return { results, total: ERROR_CATALOG_V31.length,
    note: results.length ? '跟步驟逐項試；唔好貼 Key/密碼去任何地方求助。'
      : '搵唔到呢個錯誤，試下搜尋「輸出」「字幕」「缺片」，或匯出診斷包。' };
}
function diagnosticPackV31(info) {
  const i = info || {};
  const pack = { app: 'CantonReel Studio', kind: 'diagnostic-v31', version: VERSION,
    stage: redactDiagnostic(i.stage || 'unknown'),
    device: redactDiagnostic(i.device || ''),
    error: redactDiagnostic(i.error || ''),
    counts: { clips: i.clipCount == null ? null : +i.clipCount,
      cues: i.cueCount == null ? null : +i.cueCount,
      media: i.mediaCount == null ? null : +i.mediaCount },
    wizard: i.wizard ? { done: i.wizard.doneCount, total: i.wizard.total,
      currentStep: i.wizard.currentStep } : null,
    unverified: UNVERIFIED_V30.slice() };
  const json = redactDiagnostic(JSON.stringify(pack, null, 2));
  return { pack: JSON.parse(json), json,
    text: redactDiagnostic(['CantonReel 診斷包 v' + VERSION,
      '階段：' + pack.stage, '裝置：' + (pack.device || '（未填）'),
      '錯誤：' + (pack.error || '（未填）'),
      '片段/字幕/媒體：' + pack.counts.clips + '/' + pack.counts.cues + '/' + pack.counts.media,
      '（已剔 Key/電郵/電話/本機路徑；唔包原片，唔會自動傳送。）'].join('\n')),
    note: '診斷包只存本機下載，唔會自動傳送；貼出前自己再望一次。' };
}
function fnv1aV31(text) {
  let h = 0x811c9dc5; const s = String(text || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
function desktopHandoverV31(project, opts) {
  const p = sanitizeProject(project || {}), o = opts || {};
  const stem = safeFileStem(p.title || 'cantonreel-project');
  const media = (p.mediaManifest || []).map(m => m.name).filter(Boolean);
  const clipMedia = (p.clips || []).map(c => c.name).filter(Boolean);
  const mediaNames = [...new Set(media.concat(clipMedia))];
  const tracks = (p.subTracks || []).filter(t => (t.cues || []).length);
  const files = [{ name: stem + '-project.json', kind: 'project',
      content: JSON.stringify(p, null, 2) }];
  tracks.forEach((t, i) => files.push({
    name: stem + '-subtitles-' + (t.lang || ('track' + (i + 1))) + '.srt',
    kind: 'subtitles', content: cuesToSRT(t.cues) }));
  const commands = [
    'python3 desktop/essencecut.py --doctor',
    'python3 desktop/essencecut.py --project "' + stem + '-project.json" --media-dir . --out "' + stem + '.mp4"',
    'python3 desktop/essencecut.py --qc "' + stem + '.mp4"'];
  const manifest = { app: 'CantonReel Studio', kind: 'desktop-handover-v31',
    version: VERSION, project: p.title || '未命名',
    files: files.map(f => ({ name: f.name, kind: f.kind,
      bytes: f.content.length, checksum: fnv1aV31(f.content) })),
    mediaNeeded: mediaNames, commands,
    note: '校驗碼係 FNV-1a 快速核對（唔係加密簽名）；原片唔包喺交接包，要自己抄埋 mediaNeeded 啲檔。' };
  manifest.checksum = fnv1aV31(JSON.stringify(manifest.files) + mediaNames.join('|'));
  files.push({ name: stem + '-handover-manifest.json', kind: 'manifest',
    content: JSON.stringify(manifest, null, 2) });
  const listText = redactDiagnostic(['桌面交接包清單 v' + VERSION,
    '項目：' + manifest.project, '交接校驗碼：' + manifest.checksum, '',
    '包內檔案（自己壓 ZIP）：',
    ...manifest.files.map(f => '- ' + f.name + '（' + f.bytes + ' bytes，校驗 ' + f.checksum + '）'),
    '', '要自己抄埋嘅原片/素材（唔包喺包內）：',
    ...(mediaNames.length ? mediaNames.map(n => '- ' + n) : ['- （冇記錄原片檔名，先 relink 再交接）']),
    '', '桌面指令：', ...commands, '', manifest.note].join('\n'));
  return { files, manifest, commands, mediaNeeded: mediaNames,
    checksum: manifest.checksum, listText,
    note: '交接包唔包原片同 Key；壓 ZIP 前核對 mediaNeeded 齊唔齊。' };
}
function handoverRestoreCheckV31(manifest, availableFiles) {
  const m = manifest || {};
  const have = new Set((availableFiles || []).map(x => String(x).split(/[\\/]/).pop()));
  const needFiles = (m.files || []).map(f => f.name);
  const needMedia = m.mediaNeeded || [];
  const missingFiles = needFiles.filter(n => !have.has(n));
  const missingMedia = needMedia.filter(n => !have.has(String(n).split(/[\\/]/).pop()));
  return { ok: missingFiles.length === 0 && missingMedia.length === 0,
    missingFiles, missingMedia,
    present: needFiles.length + needMedia.length - missingFiles.length - missingMedia.length,
    total: needFiles.length + needMedia.length,
    note: missingFiles.length || missingMedia.length
      ? '仲欠檔案，補齊先好開桌面渲染，唔好扮齊。'
      : '檔案齊全，可以跑桌面指令輸出。' };
}
function subtitleStemV31(name) {
  return String(name || '').split(/[\\/]/).pop()
    .replace(/\.(srt|vtt|ass|ssa|ttml|sbv|mp4|mov|mkv|webm|m4v|mp3|m4a|wav)$/i, '')
    .replace(/[._-](zh[-_]?(hant|hans|hk|tw|cn)?|en|eng|yue|cht|chs|sc|tc)$/i, '')
    .toLowerCase().replace(/[\s_-]+/g, '');
}
function subtitleBatchMatchV31(mediaFiles, subFiles) {
  const media = (mediaFiles || []).map(x => typeof x === 'string' ? { name: x } : x);
  const subs = (subFiles || []).map(x => typeof x === 'string' ? { name: x } : x);
  const pairs = [], conflicts = [], usedSubs = new Set(), matchedMedia = new Set();
  media.forEach(m => {
    const stem = subtitleStemV31(m.name);
    const cands = subs.map((s, i) => ({ s, i, stem: subtitleStemV31(s.name) }))
      .filter(c => c.stem && stem && (c.stem === stem ||
        c.stem.startsWith(stem) || stem.startsWith(c.stem)))
      .map(c => Object.assign(c, { score: c.stem === stem ? 100
        : Math.round(70 * Math.min(c.stem.length, stem.length) /
            Math.max(c.stem.length, stem.length)) }))
      .sort((a, b) => b.score - a.score);
    if (!cands.length) return;
    const best = cands[0];
    if (cands.length > 1 && cands[1].score >= best.score - 5)
      conflicts.push({ media: m.name, candidates: cands.map(c => c.s.name),
        reason: '多個字幕檔同名相近，要人手揀邊個啱' });
    if (usedSubs.has(best.i)) {
      conflicts.push({ media: m.name, candidates: [best.s.name],
        reason: '呢個字幕檔已配咗另一條片，唔好重複用' });
      return;
    }
    usedSubs.add(best.i); matchedMedia.add(m.name);
    pairs.push({ media: m.name, subtitle: best.s.name, score: best.score,
      lang: (String(best.s.name).match(/[._-](zh[-_]?(?:hant|hans|hk|tw|cn)?|en|yue|cht|chs)[._-]/i) || [])[1] || '' });
  });
  return { pairs, conflicts,
    unmatchedMedia: media.filter(m => !matchedMedia.has(m.name)).map(m => m.name),
    unmatchedSubs: subs.filter((s, i) => !usedSubs.has(i)).map(s => s.name),
    note: '配對係檔名建議，套用前逐對望一次內容係咪對應返條片。' };
}
function normalizeTagsV31(tags) {
  const list = Array.isArray(tags) ? tags
    : String(tags || '').split(/[,，、\s]+/);
  return [...new Set(list.map(x => String(x).trim().replace(/^#/, ''))
    .filter(Boolean).map(x => x.slice(0, 30)))].slice(0, 12);
}
function clipTagsV31(clips, action, payload) {
  const p = payload || {};
  let items = (clips || []).map(c => Object.assign({}, c,
    { tags: normalizeTagsV31(c.tags) }));
  const ids = new Set(p.ids || []);
  if (action === 'add' || action === 'remove' || action === 'set') {
    const tags = normalizeTagsV31(p.tags);
    items = items.map(c => {
      if (ids.size && !ids.has(c.id)) return c;
      if (action === 'add') return Object.assign({}, c,
        { tags: normalizeTagsV31(c.tags.concat(tags)) });
      if (action === 'remove') return Object.assign({}, c,
        { tags: c.tags.filter(t => !tags.includes(t)) });
      return Object.assign({}, c, { tags });
    });
  }
  if (action === 'rename' && p.from && p.to)
    items = items.map(c => Object.assign({}, c, { tags: normalizeTagsV31(
      c.tags.map(t => t === p.from ? p.to : t)) }));
  const statsMap = {};
  items.forEach(c => c.tags.forEach(t => {
    statsMap[t] = statsMap[t] || { tag: t, count: 0, sec: 0 };
    statsMap[t].count++;
    statsMap[t].sec += Math.max(0, (+c.out || 0) - (+c.in || 0)) / (+c.speed || 1);
  }));
  const stats = Object.values(statsMap)
    .map(x => Object.assign(x, { sec: Math.round(x.sec * 10) / 10 }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  const filterTag = p.filterTag || '';
  return { clips: items, stats,
    filtered: filterTag ? items.filter(c => c.tags.includes(filterTag)) : items,
    untagged: items.filter(c => !c.tags.length).length,
    note: '標籤只係分類管理，唔會改片段內容同次序。' };
}
const WATERMARK_POS_V31 = ['top-left', 'top-center', 'top-right', 'middle-left',
  'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];
function watermarkPlanV31(settings, dims, variants) {
  const s = settings || {}, d = dims || {};
  const W = +d.w || 720, H = +d.h || 1280;
  const enabled = !!s.enabled;
  const kind = s.kind === 'image' ? 'image' : 'text';
  const text = String(s.text || '').slice(0, 60);
  const position = WATERMARK_POS_V31.includes(s.position) ? s.position : 'bottom-right';
  const opacity = clamp(s.opacity == null ? 0.75 : +s.opacity, 0.05, 1);
  const sizePct = clamp(s.sizePct == null ? 4 : +s.sizePct, 1.5, 15);
  const marginPct = clamp(s.marginPct == null ? 4 : +s.marginPct, 0, 15);
  const boxW = kind === 'image' ? W * sizePct / 100 * 2.2
    : Math.max(40, text.length * W * sizePct / 100 * 0.62);
  const boxH = H * sizePct / 100 * 1.4;
  const mx = W * marginPct / 100, my = H * marginPct / 100;
  const x = position.endsWith('left') ? mx
    : position.endsWith('right') ? W - mx - boxW : (W - boxW) / 2;
  const y = position.startsWith('top') ? my
    : position.startsWith('bottom') ? H - my - boxH : (H - boxH) / 2;
  const warnings = [];
  if (enabled && kind === 'text' && !text) warnings.push('水印文字係空，唔會顯示');
  if (enabled && kind === 'image' && !s.imageName) warnings.push('未揀水印圖片檔');
  if (boxW > W * 0.9) warnings.push('水印太闊，縮細 sizePct');
  if (position.startsWith('bottom')) warnings.push('底部水印可能撞字幕/平台按鈕，留意安全區');
  const batch = (variants || []).map(v => {
    const vd = outputDims(v.ratio || '9:16', v.quality || '720p');
    const sub = watermarkPlanV31(s, vd, []);
    return { ratio: v.ratio || '9:16', quality: v.quality || '720p',
      w: vd.w, h: vd.h, box: sub.box, opacity };
  });
  return { enabled, kind, text, imageName: s.imageName || '', position,
    opacity, sizePct, marginPct,
    box: { x: Math.round(x), y: Math.round(y),
      w: Math.round(boxW), h: Math.round(boxH) },
    fontPx: Math.round(W * sizePct / 100), batch, warnings,
    note: enabled ? '水印係用戶自選，唔強制；唔開就完全冇水印。'
      : '水印預設關閉，唔強制加任何水印。' };
}
function backupReminderV31(state, nowMs, project) {
  const s = state || {}, now = nowMs || Date.now();
  const policy = { keep: clamp(Math.round((s.policy || {}).keep || 10), 1, 50),
    everyDays: clamp(+(s.policy || {}).everyDays || 7, 1, 90),
    autoSnapshot: (s.policy || {}).autoSnapshot !== false };
  const last = s.lastBackupAt ? Date.parse(s.lastBackupAt) : 0;
  const ageDays = last ? Math.max(0, (now - last) / 86400000) : null;
  const level = ageDays == null ? 'red'
    : ageDays > policy.everyDays * 2 ? 'red'
    : ageDays > policy.everyDays ? 'yellow' : 'green';
  const projectKB = Math.max(0.01, Math.round(JSON.stringify(sanitizeProject(project || {})).length / 10.24) / 100);
  const snapshotKB = Math.round(projectKB * policy.keep * 10) / 10;
  return { level, ageDays: ageDays == null ? null : Math.round(ageDays * 10) / 10,
    lastBackupAt: s.lastBackupAt || null, policy,
    due: level !== 'green',
    nextDueAt: last ? new Date(last + policy.everyDays * 86400000).toISOString() : null,
    storageEstimateKB: snapshotKB, projectKB,
    warning: snapshotKB > 4096 ? '快照估算超過 4MB，減少保留數量' : '',
    note: ageDays == null ? '未有備份紀錄，建議即刻匯出加密備份。'
      : level === 'green' ? '備份仲新鮮。' : '備份開始舊，建議匯出新備份。' };
}
const RELEASE_NOTES_V31 = ['真片試用精靈（匯入到 QC 逐步通過條件）',
  '錯誤自救中心（錯誤搜尋+診斷包剔私隱）', '桌面交接包（指令+清單+校驗碼）',
  '批量字幕自動配對', '精華段標籤分類', '水印位置透明度預覽（唔強制）',
  '項目備份提醒', '更新提示可跳過/稍後'];
function compareVersionV31(a, b) {
  const pa = String(a || '0').split('.').map(x => +x || 0);
  const pb = String(b || '0').split('.').map(x => +x || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0))
    return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  return 0;
}
function updatePromptV31(current, latest, state, nowMs, online) {
  const s = state || {}, now = nowMs || Date.now();
  const hasUpdate = !!latest && compareVersionV31(current, latest) < 0;
  let show = hasUpdate, reason = hasUpdate ? '有新版本' : '已係最新';
  if (!online) { show = false; reason = '離線靜默，唔彈更新提示'; }
  else if (hasUpdate && s.skippedVersion === latest) { show = false; reason = '已跳過呢個版本'; }
  else if (hasUpdate && s.snoozeUntil && Date.parse(s.snoozeUntil) > now) {
    show = false; reason = '稍後再提（' + s.snoozeUntil.slice(0, 10) + '）'; }
  return { show, hasUpdate, current: current || VERSION, latest: latest || null,
    reason, summary: hasUpdate ? (compareVersionV31(latest,'3.2.0')>=0?RELEASE_NOTES_V32:RELEASE_NOTES_V31).slice() : [],
    actions: ['update', 'snooze-7d', 'skip-version'],
    note: '更新提示溫和唔遮內容；離線/查唔到新版靜默，唔彈窗騷擾。' };
}
function updatePromptOpsV31(state, action, latest, nowMs) {
  const s = Object.assign({}, state || {}), now = nowMs || Date.now();
  if (action === 'skip') s.skippedVersion = latest || '';
  if (action === 'snooze') s.snoozeUntil = new Date(now + 7 * 86400000).toISOString();
  if (action === 'reset') { delete s.skippedVersion; delete s.snoozeUntil; }
  s.lastCheckedAt = new Date(now).toISOString();
  return { state: s, ok: true };
}

/* v3.2 mobile WebApp tabs / import queue / export checklist */
const MOBILE_TABS_V32 = [
  { id: 'edit', icon: '✂️', labelKey: 'v32TabEdit' },
  { id: 'sub', icon: '💬', labelKey: 'v32TabSub' },
  { id: 'timeline', icon: '🎬', labelKey: 'v32TabTimeline' },
  { id: 'export', icon: '📤', labelKey: 'v32TabExport' },
  { id: 'more', icon: '🧰', labelKey: 'v32TabMore' }];
const TAB_CARD_MAP_V32 = {
  essenceCard: 'edit', rescueCard: 'edit', step1: 'edit', step2: 'edit',
  seriesCard: 'edit', v11Card: 'edit', v12Card: 'edit', v14Card: 'edit',
  insertCard: 'edit', accessCard: 'edit',
  subCard: 'sub', v12bCard: 'sub',
  timelineCard: 'timeline', step3: 'export' };
function mobileTabForCardV32(id, title) {
  if (TAB_CARD_MAP_V32[id]) return TAB_CARD_MAP_V32[id];
  const s = String(id || '') + ' ' + String(title || '');
  if (/sub|字幕|逐字稿|transcript|glossary|詞彙|翻譯|translation|jyut|拼音/i.test(s)) return 'sub';
  if (/timeline|時間軸|波形|waveform/i.test(s)) return 'timeline';
  if (/export|輸出|發布|publish|qc|封面|cover|水印|watermark/i.test(s)) return 'export';
  return 'more';
}
function mobileNavPlanV32(opts) {
  const o = opts || {}, w = +o.width || 390;
  const active = MOBILE_TABS_V32.some(t => t.id === o.active) ? o.active : 'edit';
  const bottomBar = w <= 1024;
  return { tabs: MOBILE_TABS_V32.map(t => Object.assign({}, t, { active: t.id === active })),
    active, bottomBar, compactHeader: w <= 820, stepPager: w <= 820,
    safeBottomPx: bottomBar ? 84 : 0, thumbMinPx: 56,
    note: bottomBar ? '底部固定分頁，內容底部留安全空白唔遮掣。'
      : '桌面版顯示全部卡片，唔用底部導航。' };
}
function importQueueV32(files, opts) {
  const o = opts || {}, largeMB = o.largeMB || 500;
  const items = (files || []).map((f, i) => {
    const size = +f.size || 0, cls = classifyImport(f.name || '', f.type || '');
    return { index: i, name: f.name || ('file-' + (i + 1)), size,
      sizeMB: Math.round(size / 104857.6) / 10, kind: cls.kind,
      supported: !!cls.supported, large: size > largeMB * 1048576,
      status: cls.supported ? 'queued' : 'quarantined',
      note: cls.supported ? (size > largeMB * 1048576
        ? '大檔逐條處理，建議桌面代理預覽、輸出用原片。' : '')
        : '唔支援格式已隔離，唔入 Timeline，其他檔案繼續。' };
  });
  return { items, total: items.length,
    queued: items.filter(x => x.status === 'queued').length,
    quarantined: items.filter(x => x.status === 'quarantined').length,
    large: items.filter(x => x.large).length,
    totalMB: Math.round(items.reduce((a, x) => a + x.sizeMB, 0) * 10) / 10,
    cancellable: items.some(x => x.status === 'queued'),
    note: '逐檔隔離：單檔失敗唔影響其他檔案；取消只停未開始嘅匯入。' };
}
function importQueueOpsV32(state, action, payload) {
  const s = JSON.parse(JSON.stringify(state || { items: [] }));
  const p = payload || {};
  if (action === 'cancel') s.items.forEach(x => {
    if (x.status === 'queued') x.status = 'cancelled'; });
  if (action === 'start') { const x = s.items[p.index]; if (x && x.status === 'queued') x.status = 'loading'; }
  if (action === 'done') { const x = s.items[p.index]; if (x) x.status = 'ready'; }
  if (action === 'fail') { const x = s.items[p.index];
    if (x) { x.status = 'failed'; x.note = p.note || '解碼失敗已隔離，唔假造時長。'; } }
  if (action === 'retry') { const x = s.items[p.index];
    if (x && (x.status === 'failed' || x.status === 'cancelled')) x.status = 'queued'; }
  const done = s.items.filter(x => ['ready','failed','quarantined','cancelled'].includes(x.status)).length;
  s.progress = { done, total: s.items.length,
    pct: s.items.length ? Math.round(done / s.items.length * 100) : 100 };
  s.cancellable = s.items.some(x => x.status === 'queued');
  return s;
}
function exportChecklistV32(input) {
  const o = input || {};
  const items = [];
  const add = (id, level, label, fixTab) => items.push({ id, level, label, fixTab });
  add('media', o.clipCount > 0 ? 'green' : 'red',
    o.clipCount > 0 ? '已有 ' + o.clipCount + ' 段片段' : '未有片段，先匯入或生成精華', 'edit');
  add('missing', o.missingCount > 0 ? 'red' : 'green',
    o.missingCount > 0 ? o.missingCount + ' 段原片未連結，輸出會缺畫面' : '原片連結齊全', 'edit');
  add('quarantine', o.quarantineCount > 0 ? 'yellow' : 'green',
    o.quarantineCount > 0 ? o.quarantineCount + ' 檔已隔離（唔入輸出）' : '冇隔離檔案', 'edit');
  add('subtitles', o.cueCount > 0 ? 'green' : 'yellow',
    o.cueCount > 0 ? '字幕 ' + o.cueCount + ' 句' : '未有字幕，輸出會冇字幕', 'sub');
  add('must', (o.mustMissing || []).length ? 'red' : 'green',
    (o.mustMissing || []).length ? '必有字未入選：' + o.mustMissing.join('、')
      : '必有重點字已覆蓋（或未設定）', 'edit');
  add('format', o.format ? 'green' : 'yellow',
    o.format ? '輸出 ' + o.format + ' ' + (o.quality || '') : '未揀輸出格式', 'export');
  add('duration', o.totalSec > 0 ? 'green' : 'yellow',
    o.totalSec > 0 ? '總長約 ' + Math.round(o.totalSec) + ' 秒' : '總長未定', 'timeline');
  const reds = items.filter(x => x.level === 'red').length;
  const yellows = items.filter(x => x.level === 'yellow').length;
  return { items, reds, yellows, ready: reds === 0,
    score: Math.max(0, 100 - reds * 25 - yellows * 8),
    note: reds ? '有紅燈先修，唔好硬出。' : '冇紅燈，可以輸出；黃燈係提醒。' };
}
const RELEASE_NOTES_V32 = ['移動 WebApp 式底部五分頁（剪輯/字幕/Timeline/輸出/更多）',
  '頂部精簡、首屏五步進度一屏睇晒', '大檔匯入進度同取消未開始匯入',
  '輸出前檢查清單一屏睇晒', '加到主畫面全屏開、基本版面離線'];

return { VERSION, MOBILE_TABS_V32, mobileTabForCardV32, mobileNavPlanV32, importQueueV32, importQueueOpsV32, exportChecklistV32, RELEASE_NOTES_V32, TRIAL_WIZARD_V31, trialWizardV31, trialWizardOpsV31, ERROR_CATALOG_V31, errorRescueV31, diagnosticPackV31, fnv1aV31, desktopHandoverV31, handoverRestoreCheckV31, subtitleStemV31, subtitleBatchMatchV31, normalizeTagsV31, clipTagsV31, WATERMARK_POS_V31, watermarkPlanV31, backupReminderV31, RELEASE_NOTES_V31, compareVersionV31, updatePromptV31, updatePromptOpsV31, dashboardV30, publishCheckV30, FEATURE_CATALOG_V30, featureNavV30, featureNavOpsV30, parityReportV30, perfBudgetV30, DOCS_V30, docsSearchV30, LEARNING_PATHS_V30, learningPathV30, UNVERIFIED_V30, milestoneReportV30, tmEntriesV29, tmV29, coverSeriesV29, sanitizeTemplateV29, templateLibraryV29, waveformEditV29, RHYTHM_PRESETS_V29, subtitleRhythmV29, versionCompareV29, exportVerifyV29, a11yAuditV29, archiveEntryV28, archiveOpsV28, exportHistoryV28, privacyAuditV28, OFFLINE_SHELL_V28, offlineCheckV28, normalizeGlossaryV28, glossaryV28, lockProperNamesV28, SPEAKER_PALETTE_V28, speakerColorsV28, clipPreviewPlanV28, shortcutPracticeV28, TRIAL_ITEMS_V27, trialChecklistV27, trialToggleV27, trialSampleV27, issueReportV27, PERF_MODES_V27, perfModeV27, historySummaryV27, historyOpsV27, PLATFORM_PRESETS_V27, sanitizePresetV27, presetOpsV27, sortPresetsV27, projectSearchV27, PROOF_RULES_V27, batchProofV27, applyProofV27, readAloudQueueV27, TUTORIAL_STEPS_V27, tutorialProgressV27, proxyMediaV26, projectHealthV26, applyHealthFixV26, backupEnvelopeCheckV26, namingTemplateV26, namingBatchV26, FORMAT_GUIDE_V26, formatGuideV26, commentLinkV26, parseCommentLinkV26, coverLayoutV26, firstScreenAuditV26, textEditV25, MIXER_TRACKS_V25, EQ_PRESETS_V25, mixerV25, animatedImagePlanV25, quoteWallV25, autoChapterTitlesV25, subtitleStyleWallV25, audioEditionPlanV25, COMMANDS_V25, commandPaletteV25, qcReportV24, mediaLibraryV24, batchProjectsV24, renderScheduleV24, multilangAlignV24, chapterCoversV24, LEARN_FEATURES_V24, learnWeightsV24, parseYouTubeChaptersV24, podcastRssV24, shiftCuesV24, narrationEstimateSec, waveformPeaksV23, narrationPlanV23, TTS_TOOLS_V23, ttsGuideV23, SUB_ANIM_V23, SPEAKER_COLORS_V23, speakerColorV23, subtitleAnimPlanV23, cuesToASSAnimV23, TITLE_ANIM_V23, titleAnimPlanV23, textFitV23, dataCardPlanV23, newsModePlanV23, interactiveCardPlanV23, SFX_SOURCES_V23, sfxPlanV23, PROJECT_TEMPLATES_V23, applyProjectTemplateV23, templateExportV23, templateImportV23, graphicsPlanV23, graphicsAtV23, CSP_POLICY_V22, selfHostHeadersV22, securityAuditV22, contrastRatioV22, accessibilityAuditV22, jyutpingSearchV22, jyutpingSubtitleExportV22, parseLiveMarkersV22, LIVE_PRESETS_V22, liveHighlightPlanV22, COVER_LAYOUTS_V22, coverVariantsV22, perfAuditV22, seoMetaV22, cleanupSuggestionsV21, applyCleanupDecisions, sceneCutsFromScores, parseSceneDetectLog, DIARIZE_TOOLS_V21, diarizationGuide, parseSpeakerLabels, assignSpeakers, filterCuesBySpeaker, FEATURE_INDEX_V21, searchFeatures, recentFeaturesOps, HELP_TOPICS_V21, searchHelp, redactDiagnostic, diagnosticReport, recoveryPlan, repairProject, parseTTML, cuesToTTML, parseSBV, cuesToSBV, SUB_FORMATS_V21, subtitleFormatConvert, translationMemoryOps, DEPENDENCIES_V21, securityAuditV21, TRANSITIONS_V20, transitionPlan, COLOR_PRESETS_V20, colorAdjustPlan, parseCubeLUT, chromaKeyPlan, BLEND_MODES_V20, layerPlan, speedCurvePlan, keyframePlan, keyframeAt, parseTimecode, parseEDL, buildOTIO, interchangePack, desktopPackPlan, installGuide, queueStatusOps, tutorialSteps, sampleProject, SHORTCUTS_V20, pwaPlan, qualityDashboard, logoOverlayPlan, findLoopPoint, musicLoopPlan, brollSyncCheck, subtitleReview, findReplaceCues, reviewCompareRows, AUDIO_REPAIR_PRESETS, audioRepairV19, autoReframePlan, reframeAt, quoteTextFit, quoteCardsV19, PLATFORM_SPECS_V19, platformCheck, snapshotOps, proxyPlanV19, thumbCacheOps, timelineVirtualWindow, memoryWarning, brollPlan, applyBroll, musicPlan, seriesPlanV18, parsePerfFeedback, perfFeedback, commentOps, commentsExport, commentsImport, versionCompare, audioDescription, accessibilityPreset, applyAccessibilityPreset, BRAND_PRESETS, brandKitSanitize, applyBrandKitV18, brandKitExport, brandKitImport, evaluationReport, safeFileStem, variantFileName, batchVariantPlan, variantQueueOps, chaptersFromClips, coverPlan, publishBundlePlan, CANTONESE_WRITTEN, cantoneseWritten, dualSubtitleTracks, proofChecklist, glossaryExport, glossaryImport, MODE_STRATEGIES, modeScore, applyModeStrategy, multicamSwitchPlan, privacyScan, personalRecipeLearn, personalRecipeExport, personalRecipeImport, fasterExportResearch, keywordVariants, keywordInText, fuzzyKeywordSuggestions, mediaManifestEntry, buildMediaManifest, relinkScore, matchRelink, missingMedia, suggestSubBinding, buildEssenceSources, SAFE_AREAS, exportPreflight, renderParityChecklist, wrapCaptionText, readableCues, subtitleFontPx, translateChunks, validateAiPicks, estimateAiCost, timelineLayout, frameStep, snapTime, audioLevelWarnings, rotationDims, OUTPUT_RATIOS, OUTPUT_QUALITIES, outputDims, parseKeywords, planOutput, estimateOutput, scoreBreakdown, essenceCandidates, pickEssence, swapSegment, reorderClips, highlightParts, cuesToASSHighlight, retimeCues, AGENT_ROLES, assignAgentRoles, cloudSendPreview, agentConsensus, essenceCutList, VOICE_OPTIONS, voicePlan, TOPIC_HOOKS, topicScriptPlan, stockSearchGuide, matchStockSegments, JOB_STAGES, variantBatchPlan, jobQueueOps, settingsExport, settingsImport, configToml, parseConfigToml, taskHistoryOps, SUB_STYLE_PRESETS, applySubStyle, musicDuckPreviewPlan, proxyGuide, portablePlan, parsePromptRequirement, promptApplyPlan, JYUT_DICT, JYUT_WORDS, jyutpingDictSize, jyutpingOf, jyutpingTrack, jyutpingLearningRows, publishPackChecklist, schedulePlan, scheduleICS, parsePerfCSV, lengthBucket, perfAnalysis, QUOTE_SIZES, quoteCardsPlan, postCopy, imageTextPack, toSimplified, GENRE_PRESETS, genrePreset, applyGenrePreset, linkImportGuide, DUB_PROVIDERS, voiceDubGuide, dubMockPlan, longVideoPlan, analysisStateOps, EMOJI_KEYWORDS, emojiCaptionPlan, applyEmojiCaptions, verifyNoSecrets, handoverPack, importHandoverPack, recorderPlan, exportLadder, exportRetryPlan, chunkPlan, classifyImport, dedupeMedia, sortMedia, mediaTotals, multiUsePlan, glossaryPreview, cycleSpeaker, verifyChecklist, translatePlan, parseTranslateReply, estimateOffset, proxyPlan, switchPlan, buildFCPXML, buildPremiereXML, qrMatrix, qrSvg, encryptBackup, decryptBackup, imageGenPlan, parseImageReply, duckCurve, audioRepairPlan, TEMPLATES_V12, applyTemplateToSeries, performanceAdvice, removeTimelineRanges, transcriptDeletePlan, viralityBreakdown, makeRecipe, applyRecipe, autoZoomPlan, teleprompterPlan, SUB_TEMPLATES, applySubTemplate, badTakeCheck, normalizeForAlign, bigramSim, parseManuscript, alignManuscript, manuscriptModePlan, manuscriptToCues, MANUSCRIPT_TEMPLATES, takeScore, bestTakes, coverageReport, cleanupRanges, scriptRescuePlan, uid, smoothFocusKfs, pickMainFace, faceSamplesToKfs, detectBeats, beatCutPoints, snapCutsToBeats, asrCuesFromResults, asrFallbackPlan, episodeChoicePlan, splitEpisodes, episodeFileName, moveSegmentToEpisode, seriesPlaylist, bilingualRows, parseSpeakers, summarizeChapters, batchQueue, batchRun, learnGlossary, parseDurationInput, suggestSegmentCount, allocateSegments, mediaHealthCheck, threeLengths, rhythmCheck, emotionCurve, audiencePreview, brollSuggestions, repurposePack, handoverCSV, vocabCards, renderEstimate, multiVersionCandidates, hookVariants, batchCombos, applyGlossary, detectScriptureRefs, SCENES, detectCleanup, checkReadability, fixReadability, applyBrandKit, publishPackPlus, PRIVACY_CHECKLIST, focusAt, makeSnapshot, diffSummary, IDEA_ANGLES, ideaAnglesFromCues, INSPIRATION, drawInspiration, COACH_QUESTIONS, dailyPrompt, STRUCTURES, seriesCalendar, ideaLibraryOps, clamp, fmtTime, srtTime, vttTime, assTime, parseClock, parseSRT, parseVTT, parseASS, parseSubtitles,
  cuesToSRT, cuesToVTT, cuesToASS, transcriptToCues, scoreCue, pickHighlights, detectSilence,
  clipDur, timelineDur, splitClip, moveClip, duplicateClip, trimClip, splitCue, mergeCues, shiftCues,
  FORMATS, formatDims, PLATFORMS, STYLES, karaokeWords, duckGain, buildEDL, publishPack, sanitizeProject, estimateProvider };
});
