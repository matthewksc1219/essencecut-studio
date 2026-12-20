# 桌面伴隨版 Desktop companion（v2.0）

桌面 CLI 負責 WebApp 做唔到／做得慢嘅真渲染：FFmpeg xfade 轉場、逐段色彩＋`.cube` LUT、綠幕色鍵、多層混合、速度曲線、Whisper 逐字稿、批量佇列。

## 一鍵檢查（唔自動安裝）

```bash
python3 desktop/essencecut.py --doctor
```

偵測 FFmpeg／FFprobe／Python／Whisper 後端／Node，缺乜俾安裝指令：
macOS `brew install ffmpeg`、Windows `winget install Gyan.FFmpeg`、Linux `sudo apt install ffmpeg`。
Whisper 可選：`pip install faster-whisper`（模型首次明確使用先下載，唔靜靜下載大模型）。

## 打包（Mac／Windows／Linux）

```bash
python3 scripts/package_desktop.py --plan    # 只睇計劃
python3 scripts/package_desktop.py --build   # 真跑 PyInstaller --onefile
```

- CI：`.github/workflows/build.yml`（手動 `workflow_dispatch` 或 tag 觸發）四平台打包做 **artifact**，附 SHA-256，**唔係 Release**。
- 授權：PyInstaller 本身 GPLv2 連分發例外，容許打包開源／專有程式；FFmpeg 授權視乎 build（LGPL／GPL），**唔捆綁**入安裝包，用戶自行安裝，`--doctor` 會提示。
- 誠實界線：未真打包＋真機驗證前，唔宣稱有現成安裝檔；今批唔出 Release。

## 佇列狀態

批量（`--variants`／`--batch`）會喺輸出資料夾寫 `essencecut-queue.json`（只記工作狀態，唔包 Key／原片）：

```bash
python3 desktop/essencecut.py --queue-status 輸出資料夾/essencecut-queue.json
```

## 專業交接格式

```bash
python3 desktop/essencecut.py --project project.json --export-format edl --out edit.edl
python3 desktop/essencecut.py --project project.json --export-format otio --out edit.otio
python3 desktop/essencecut.py --project project.json --export-format fcpxml --out edit.fcpxml
python3 desktop/essencecut.py --project project.json --export-format premiere --out edit.xml
python3 desktop/essencecut.py --import-edl edit.edl --out project.json
python3 desktop/essencecut.py --lut-check look.cube
```

限制老實講：EDL 只帶片段入出點；FCPXML／Premiere XML 係 spine／單軌子集；OTIO 係片段＋source range 子集；特效、字幕、色彩唔會跟交接格式過，字幕另交 SRT／VTT，完整設定交項目 JSON（剔 Key）。

## v2.0 渲染欄位（項目 JSON）

- 轉場：片段 `transition` = `fade`／`slide-left`／`zoom-in`／`blur`／`mask-circle`／`wipe-left`，`transitionDur` 秒；桌面 xfade＋acrossfade 真做，總時長因重疊縮短。`zoom-in`／`blur` 係 xfade 近似（circleopen／dissolve），唔係真 zoom／blur。
- 色彩：片段 `color` = `{preset, exposure, contrast, saturation, temperature, tint, lutName}`；LUT 檔放 `--media-dir`，桌面 `lut3d` 真套用。
- 綠幕：片段 `chroma` = `{enabled, color, similarity, blend, bg}`；邊緣質素受燈光／溢色影響，要真片檢查。
- 多層：項目 `layers`（最多 6）`{name, assetName, start, dur, x, y, scale, opacity, blend, order, licence}`；`blend` = normal／screen／multiply／overlay／softlight。
- 速度曲線：片段 `speedCurve` = `[{t, speed}]`（speed 0 = 定格，`freezeSec` 秒）；分段常速真渲染，音高保持用 atempo，極端速度音質會下降。
