# Faster export research (v1.7, checked 2026-12-20)

## Conclusion
Desktop queue first. WebApp keeps honest real-time MediaRecorder export.
We do **not** claim WebCodecs or ffmpeg.wasm faster-than-real-time export.

## WebCodecs
- `VideoEncoder`/`VideoFrame` are broadly available (Chrome/Edge 94+,
  Firefox desktop 130+, Safari 16.4+ video), but codec support varies by
  device and must be checked with `VideoEncoder.isConfigSupported()`.
- Audio encoders are uneven (Safari much later than video; AAC availability
  varies), and WebCodecs does not provide a container muxer. A playable MP4
  needs an extra muxer dependency plus frame-accurate decode/seek of source
  media, which is a large, device-sensitive pipeline.
- v1.7 therefore ships a capability probe in the UI (exact H.264 config +
  AudioEncoder + crossOriginIsolated), not a fake fast path.

## ffmpeg.wasm
- The core is roughly 31 MB. The multi-thread build needs
  SharedArrayBuffer, which needs cross-origin isolation headers
  (`Cross-Origin-Opener-Policy: same-origin`,
  `Cross-Origin-Embedder-Policy: require-corp`). GitHub Pages cannot set
  these headers, so the fast build would not run on our hosting.
- The JS wrapper is MIT, but the core follows FFmpeg and its external
  libraries' licences (LGPL/GPL depending on build), which conflicts with
  keeping this repo cleanly MIT without a licence review.
- WASM memory limits (~2 GB) are risky for long videos on phones/tablets.

## Implemented instead: desktop queue
`python3 desktop/essencecut.py --project project.json --media-dir . \
  --variants 9:16,16:9,1:1 --qualities 1080p,720p --variant-totals 60,30 \
  --out-dir publish-variants`

- Real FFmpeg renders, faster than real time on most desktops.
- Per-job progress lines, one failure does not stop the queue,
  existing files are never overwritten (`-2`, `-3`, ... suffixes).
- WebApp batch queue runs the same plan with honest real-time recording,
  cancel and retry-failed.

## Future
Revisit WebCodecs when a small MIT muxer + decode path passes real-device
tests (iPhone/iPad Safari, Android Chrome) with audio. Until then, no
speed claims.
