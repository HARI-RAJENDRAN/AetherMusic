const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { spawn } = require('child_process');
const YTDlpWrap = require('yt-dlp-wrap').default;
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Ensure bin folder exists
const binDir = path.join(__dirname, 'bin');
if (!fs.existsSync(binDir)) {
    fs.mkdirSync(binDir);
}

// Check yt-dlp binary path based on OS
const isWindows = process.platform === 'win32';
const ytDlpFilename = isWindows ? 'yt-dlp.exe' : 'yt-dlp';
const ytDlpPath = path.join(binDir, ytDlpFilename);

let ytDlpWrap = null;

async function initYtDlp() {
    if (!fs.existsSync(ytDlpPath)) {
        console.log(`yt-dlp binary not found. Downloading for platform: ${process.platform}...`);
        try {
            await YTDlpWrap.downloadFromGithub(ytDlpPath);
            console.log('yt-dlp binary downloaded successfully to:', ytDlpPath);
            if (!isWindows) {
                fs.chmodSync(ytDlpPath, '755'); // Make executable on Unix/macOS
            }
        } catch (error) {
            console.error('Failed to download yt-dlp binary from GitHub:', error);
            process.exit(1);
        }
    } else {
        console.log('yt-dlp binary found at:', ytDlpPath);
    }
    ytDlpWrap = new YTDlpWrap(ytDlpPath);
}

// Helper: Download thumbnail image locally
function downloadThumbnail(url, destPath) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(destPath);
        https.get(url, (response) => {
            if (response.statusCode !== 200) {
                file.close();
                fs.unlink(destPath, () => {});
                reject(new Error(`Failed to download cover: ${response.statusCode}`));
                return;
            }
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                resolve();
            });
        }).on('error', (err) => {
            file.close();
            fs.unlink(destPath, () => {});
            reject(err);
        });
    });
}

// Helper: Format duration in seconds to M:SS
function formatDuration(sec) {
    if (!sec) return '0:00';
    const minutes = Math.floor(sec / 60);
    const seconds = Math.floor(sec % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

// Endpoint: Search YouTube (using yt-dlp flat-playlist metadata dump)
app.get('/api/search', async (req, res) => {
    const query = req.query.q;
    if (!query) {
        return res.status(400).json({ error: 'Search query is required' });
    }
    try {
        console.log(`Searching YouTube via yt-dlp for: "${query}"`);
        const stdout = await ytDlpWrap.execPromise([
            `ytsearch12:${query}`,
            '--flat-playlist',
            '-J'
        ]);
        
        const searchResult = JSON.parse(stdout);
        const entries = searchResult.entries || [];
        
        const formatted = entries.map(entry => {
            let thumbnail = '';
            if (entry.thumbnails && entry.thumbnails.length > 0) {
                // Get the last thumbnail (usually highest resolution) or first
                thumbnail = entry.thumbnails[entry.thumbnails.length - 1].url || entry.thumbnails[0].url;
            }
            
            return {
                id: entry.id,
                title: entry.title,
                duration: entry.duration,
                durationFormatted: formatDuration(entry.duration),
                thumbnail: thumbnail,
                channelName: entry.uploader || entry.channel || 'Unknown Artist',
                views: entry.view_count || 0,
                uploadedAt: entry.upload_date || '',
                url: entry.url || `https://www.youtube.com/watch?v=${entry.id}`
            };
        });
        
        res.json(formatted);
    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({ error: 'Failed to search videos. yt-dlp was unable to retrieve search metadata.' });
    }
});

// Endpoint: Stream audio for browser player preview (transcoded to MP3 on-the-fly)
app.get('/api/stream', async (req, res) => {
    const id = req.query.id;
    if (!id) {
        return res.status(400).send('Video ID is required');
    }
    const url = `https://www.youtube.com/watch?v=${id}`;
    console.log(`Streaming audio preview for: ${id}`);
    
    // Set headers for MP3 audio streaming
    res.setHeader('Content-Type', 'audio/mpeg');
    
    let ffmpegProcess = null;
    
    try {
        // Resolve direct audio CDN URL using yt-dlp
        const stdout = await ytDlpWrap.execPromise([
            url,
            '-g',
            '-f', 'bestaudio'
        ]);
        
        const lines = stdout.split('\n');
        const directUrl = lines.find(line => line.trim().startsWith('http')).trim();
        
        // Spawn ffmpeg to transcode live audio stream to MP3
        ffmpegProcess = spawn(ffmpegPath, [
            '-i', directUrl,          // Input URL
            '-vn',                    // No video
            '-acodec', 'libmp3lame',  // transcode to MP3
            '-ab', '192k',            // Higher quality 192kbps for stream preview
            '-ar', '44100',           // 44.1kHz sample rate
            '-f', 'mp3',              // output format
            'pipe:1'                  // pipe to stdout
        ]);
        
        ffmpegProcess.stdout.pipe(res);
        
        ffmpegProcess.on('error', (err) => {
            console.error('Streaming ffmpeg spawn error:', err);
            if (!res.headersSent) {
                res.status(500).send('Streaming failed');
            }
        });

        req.on('close', () => {
            // Kill process on client disconnect to avoid process leak
            try {
                if (ffmpegProcess) ffmpegProcess.kill();
            } catch (e) {}
        });
    } catch (error) {
        console.error('Stream processing error:', error);
        if (!res.headersSent) {
            res.status(500).send('Streaming server error');
        }
    }
});

// Endpoint: Download audio converted to MP3 (uses FFmpeg on disk for seekable ID3v2 tags/cover art)
app.get('/api/download', async (req, res) => {
    const id = req.query.id;
    const title = req.query.title || 'audio';
    if (!id) {
        return res.status(400).send('Video ID is required');
    }
    const url = `https://www.youtube.com/watch?v=${id}`;
    console.log(`Downloading and converting video ${id} to MP3...`);
    
    let ffmpegProcess = null;
    const tempCoverPath = path.join(binDir, `cover_${id}.jpg`);
    const tempMp3Path = path.join(binDir, `temp_${id}.mp3`);
    let isCleanedUp = false;
    
    const cleanUp = () => {
        if (isCleanedUp) return;
        isCleanedUp = true;
        try {
            if (ffmpegProcess) ffmpegProcess.kill();
        } catch (e) {}
        // Delayed unlinking to ensure file handles are released on Windows
        setTimeout(() => {
            fs.unlink(tempCoverPath, () => {});
            fs.unlink(tempMp3Path, () => {});
        }, 1000);
    };

    req.on('close', cleanUp);
    
    try {
        // Resolve direct audio CDN URL, thumbnail, and title using yt-dlp
        const stdout = await ytDlpWrap.execPromise([
            url,
            '--print', 'url',
            '--print', 'thumbnail',
            '--print', 'title',
            '-f', 'bestaudio'
        ]);
        
        const lines = stdout.split('\n').map(l => l.trim()).filter(Boolean);
        const directUrl = lines[0];
        const thumbnailUrl = lines[1];
        const videoTitle = lines.slice(2).join(' ') || title;
        
        // Safe filename replacement
        const cleanTitle = videoTitle.replace(/[/\\?%*:|"<>\s]+/g, '_');
        const filename = `${cleanTitle || 'song'}.mp3`;
        
        // Attempt to download cover art locally
        let hasCover = false;
        try {
            await downloadThumbnail(thumbnailUrl, tempCoverPath);
            hasCover = true;
            console.log(`Successfully downloaded cover art for video: ${id}`);
        } catch (imgError) {
            console.error(`Failed to download cover art for video ${id}, downloading audio-only:`, imgError.message);
        }
        
        // Build FFmpeg command arguments dynamically
        const ffmpegArgs = [
            '-y',                     // Overwrite output files
            '-i', directUrl          // Input 0: Audio stream URL
        ];
        
        if (hasCover) {
            ffmpegArgs.push('-i', tempCoverPath); // Input 1: Local cover art image
            ffmpegArgs.push('-map', '0:0');       // Map audio stream from Input 0
            ffmpegArgs.push('-map', '1:0');       // Map image stream from Input 1
        }
        
        ffmpegArgs.push(
            '-acodec', 'libmp3lame',  // transcode to MP3
            '-ab', '320k',            // Maximum quality 320kbps
            '-ar', '44100'            // 44.1kHz
        );
        
        if (hasCover) {
            ffmpegArgs.push(
                '-c:v', 'copy',           // Copy cover JPEG as-is
                '-id3v2_version', '3',    // Write ID3v2.3 tags for Windows File Explorer compatibility
                '-metadata:s:v', 'title="Album cover"',
                '-metadata:s:v', 'comment="Cover (front)"'
            );
        }
        
        ffmpegArgs.push(tempMp3Path); // Output to local seekable file
        
        // Spawn FFmpeg and transcode to disk
        await new Promise((resolve, reject) => {
            ffmpegProcess = spawn(ffmpegPath, ffmpegArgs);
            
            ffmpegProcess.on('error', (err) => {
                reject(err);
            });
            
            ffmpegProcess.on('close', (code) => {
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`FFmpeg exited with code ${code}`));
                }
            });
        });
        
        console.log(`Transcoding finished for: ${id}. Sending file to browser...`);
        
        // Stream completed seekable file to client
        res.download(tempMp3Path, filename, (err) => {
            cleanUp();
            if (err && !res.headersSent) {
                console.error('File send error:', err);
            }
        });
        
    } catch (error) {
        console.error('Download processing error:', error);
        cleanUp();
        if (!res.headersSent) {
            res.status(500).send('Download server error');
        }
    }
});

// Start initialization & server
initYtDlp().then(() => {
    app.listen(PORT, () => {
        console.log(`\n======================================================`);
        console.log(`  Music Search and Downloader app is live!`);
        console.log(`  Access URL: http://localhost:${PORT}`);
        console.log(`  FFmpeg Path: ${ffmpegPath}`);
        console.log(`  yt-dlp Path: ${ytDlpPath}`);
        console.log(`======================================================\n`);
    });
}).catch(err => {
    console.error('Server failed to start during initialization:', err);
});
