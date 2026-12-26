# AGENTS.md

Guide for AI agents (and new contributors) working on **CamLink** — an
Android app that turns a phone into a USB video monitor and streaming
encoder: UVC webcam / HDMI capture card → OpenGL preview → hardware
H.264 → UDP (MPEG-TS) + RTSP + web dashboard + MP4 recording.

## Build & verify

```bash
./gradlew assembleDebug            # APK → app/build/outputs/apk/debug/
./gradlew testDebugUnitTest        # JVM unit tests (RTSP/RTP/SDP live here)
./gradlew lintDebug                # must be 0 errors (CI runs all three)
```

JDK 17, Android SDK API 35. CI (`.github/workflows/ci.yml`) runs
test + lint + assemble on every push. Keep lint at **0 errors**; warnings
about Compose-invisible resources (unused `colors.xml` tokens) are known
false positives — the tokens are consumed by `ui/theme/Color.kt`.

## On-device testing

```bash
adb install --user 0 -r app/build/outputs/apk/debug/app-debug.apk   # --user 0 = PERSONAL profile
adb shell am start -n com.camlink.app/.ui.MainActivity
adb logcat -s StreamService UsbDeviceWatcher AppViewModel H264Encoder   # our breadcrumbs
curl http://<phone-ip>:8080/api/status      # full pipeline state as JSON
curl "http://<phone-ip>:8080/api/control?action=start"   # also: stop, keyframe,
# bitrate&value=, resolution&value=1920x1080, udp_destination&ip=&port=,
# mjpeg_quality&value=, mjpeg_resolution&value=, record&value=1|0, snapshot
```

Wireless debugging (for cable-free testing): Developer options →
Wireless debugging → pair with `adb pair <ip>:<port> <code>`, then
`adb mdns services` discovers the connect port.

## Architecture

```
app/src/main/java/com/camlink/app/
├── uvc/          UvcSource interface (backend-swappable), UsbDeviceWatcher
│                 (discovery + permission dance), KotlinUvcBackend
│                 (wraps vendored kotlin-uvc-camera → Bitmap frames)
├── preview/      GlPipeline/GlRenderer (EGL: preview surface + encoder
│                 input surface, letterboxed, frame-conflated),
│                 MjpegBroadcaster (dashboard), PreviewBridge (UI↔GL singleton)
├── encoder/      H264Encoder (MediaCodec surface-input), NalUnitParser
├── stream/       MpegTsMuxer (H.264→TS), UdpStreamer (7×188B datagrams),
│                 rtsp/ (RtspServer, RtpPacketizer, SdpBuilder, RtspSession)
├── server/       HttpServer (dashboard + /api/*), DashboardHtml (single
│                 self-contained HTML string), PipelineControl, ControlHandler
├── record/       Mp4Recorder (MediaMuxer), SnapshotSaver (MediaStore)
├── service/      StreamService — foreground service owning the pipeline
├── model/        AppSettings (DataStore), StreamState (single source of
│                 truth: written by service, read by UI + dashboard)
└── ui/           Compose: MainActivity, AppViewModel, screens/, components/, theme/
```

Data flow: `UVC device → Bitmaps → GlPipeline ─┬→ preview (UI SurfaceView)`
`                                   └→ encoder surface → H264Encoder`
`                                        ├→ MpegTsMuxer → UdpStreamer (default udp:5001)`
`                                        ├→ RtspServer (rtsp:8554/live)`
`                                        ├→ Mp4Recorder (on demand)`
`                                        └→ HttpServer MJPEG (dash:8080)`

### Key contracts (do not break signatures — multiple modules depend on them)

- **`StreamState.stats: StateFlow<LiveStats>`** — the single status source.
  Service writes; UI and `GET /api/status` read. JSON keys are snake_case
  mirrors of the fields (`HttpServer.buildStatusJson`).
- **`ControlHandler`** (implemented by StreamService, called by both
  `PipelineControl` for the in-process UI and `HttpServer` for remote
  clients). Every method must be safe from HTTP worker threads (non-blocking).
- **`UvcSource`** — capture backend interface; `KotlinUvcBackend` is the
  shipped implementation (saki4510t UVCCamera is the planned fallback —
  keep the interface stable so the swap stays cheap).
- **`PreviewBridge.gl`** — process-wide GlPipeline handle; the UI attaches
  its SurfaceView, StreamService feeds frames and the encoder surface.
- **`RtspServer(port, streamInfo)` / `onAccessUnit(annexB, ptsUs, key)`** —
  `stream/rtsp/` is **pure JVM: zero `android.*` imports** so it runs as
  plain JUnit tests. Keep it that way.

## Gotchas (learned the hard way — don't regress these)

1. **Android 13+ CAMERA gate**: the OS auto-denies
   `UsbManager.requestPermission()` for UVC devices (~40 ms, no dialog)
   unless the app holds the CAMERA runtime permission. Manifest declares
   it + `uses-feature camera required=false`; MainActivity requests it on
   launch. Never remove either.
2. **USB permission receiver must be `RECEIVER_EXPORTED`** (API 33+): the
   result broadcast comes from the system (uid 1000); NOT_EXPORTED
   silently swallows it.
3. **Default UDP port is 5001** (5000 collides with stale OBS sockets).
   CamIP-style receivers take the port as a parameter. The value in
   DataStore wins over the default once the user (or API) sets it.
4. **Duplicate-start guard**: USB attach + permission grant can both fire
   `StreamService.start` — `StreamService.opening`/`pipelineUp`/`streamUp`
   AtomicBooleans serialize open/close. Keep them.
5. **Bitmap lifetime**: kotlin-uvc-camera may reuse decoded bitmaps
   (`inBitmap`). Snapshot compresses synchronously with an `isRecycled`
   guard; GL uploads immediately. Don't hold frame references.
6. **Encoder API**: `H264Encoder.start()` *returns* the input Surface;
   `stop()` releases everything (no separate `release()`); Listener has
   `onCodecConfig / onOutputFormatChanged / onAccessUnit / onEncoderError`.
7. **Unstable OTG cables re-enumerate the device** (deviceId changes
   2002↔2003). The app recovers: detach ends the preview, reattach
   relaunches, late permission grants auto-start via the
   `AppViewModel` transition watcher.

## Design identity (locked — deslopify audit rules)

Broadcast/video-gear dark. Tokens in `ui/theme/Color.kt` (Compose) and
`app/src/main/res/values/colors.xml` (XML), mirrored as CSS vars in
`DashboardHtml.kt`:

```
--bg:#0E1117  --surface:#161B22  --surface-alt:#1C2430  --border:#262C36
--text:#E6EDF3  --muted:#8B949E  --accent:#00E5A0  --rec:#FF3B30  --danger:#FF6B6B
```

- **One accent** (signal green) = live/active/primary. Red only as a
  state color (REC/stop/error). Never blue/purple, never a second accent.
- **No gradients, no glassmorphism/backdrop-blur, no decorative orbs.**
  Scrims are solid `#CC000000` rectangles.
- One typeface used well: system sans for UI, **mono for every number,
  status and URL** (`MonoStyle` in Compose, `ui-monospace` in the dashboard).
- Icon-only buttons need a tooltip + contentDescription.
- No spinners: static skeleton/placeholder rows.
- Banned copy: revolutionize, empower, innovative, disruptive,
  game-changer, seamless, powerful, next-generation, cutting-edge.

## Repository notes

- `third_party/kotlin-uvc-camera` and `third_party/android-usb-iso` are
  **vendored** (nested `.git` stripped). The UVC module's dependency line
  was edited to `api(project(":usb-iso"))`. Their licenses (MIT/Apache-2.0)
  ship alongside.
- `third_party/android-usb-iso/android/lib/src/main/jniLibs/*/libusb_iso.so`
  are **committed prebuilt** (16 KB page-aligned, arm64/armv7/x86_64) so
  clones build without a Rust toolchain. Rebuild per their
  `.github/workflows/build-and-verify.yml` if the Rust source changes.
- `local.properties`, `rust/target/`, build outputs: gitignored — never
  commit them.
- Ported code originates from the author's **CamIP** project (package
  renamed `com.camip.app` → `com.camlink.app`); keep behavior compatible
  with CamIP receivers (H.264 → MPEG-TS → 1316-byte UDP datagrams).
