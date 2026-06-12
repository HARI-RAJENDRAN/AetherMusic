# AetherMusic - Free Music Search & Downloader

A premium, glassmorphism-themed music search and downloader web application. It searches YouTube for any track, plays direct stream previews in the browser, and downloads high-quality MP3s with a clean title on the fly using `yt-dlp` and FFmpeg.

## Features
- **Global Search:** Search any song by title, artist, or lyrics.
- **Direct Streaming Preview:** High-performance, low-latency audio stream previews directly in the browser (uses raw M4A/AAC streaming for instant playback).
- **MP3 Conversion & Download:** Transcodes audio streams on-the-fly to MP3 using local FFmpeg and downloads them locally.
- **Glassmorphic UI:** Smooth, high-fidelity dark-mode interface with sliding floating player, moving gradient mesh, and micro-animations.
- **Download History:** Tracks recent downloads in local storage for quick playback and redownloading.
- **Zero Global Requirements:** Automatically downloads its own `yt-dlp` binary on startup and installs standard OS-specific FFmpeg libraries via npm.

## How to Run

1. Open your terminal in this directory.
2. Ensure you have Node.js (v18+) and npm installed.
3. Run the following command to start the server:
   ```bash
   node server.js
   ```
4. Once the server starts, it will check for `bin/yt-dlp.exe` and download it automatically (takes ~5-15 seconds on the first run).
5. Open your web browser and navigate to:
   ```
   http://localhost:3000
   ```
6. Type a song name in the search box, hit Enter, preview, and download your favorite songs!

## Technologies Used
- **Backend:** Node.js, Express, `youtube-sr`, `yt-dlp-wrap`, `@ffmpeg-installer/ffmpeg`
- **Frontend:** Vanilla HTML5, CSS3 (Glassmorphism, custom CSS Variables), JavaScript (audio stream controller, LocalStorage history)
