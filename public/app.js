// Check if opened via file:// protocol directly
if (window.location.protocol === 'file:') {
    document.addEventListener('DOMContentLoaded', () => {
        const banner = document.createElement('div');
        banner.style.position = 'fixed';
        banner.style.top = '20px';
        banner.style.left = '50%';
        banner.style.transform = 'translateX(-50%)';
        banner.style.background = 'rgba(255, 8, 68, 0.95)';
        banner.style.border = '1px solid #ff0844';
        banner.style.borderRadius = '16px';
        banner.style.padding = '1.25rem 2rem';
        banner.style.color = '#fff';
        banner.style.zIndex = '99999';
        banner.style.textAlign = 'center';
        banner.style.boxShadow = '0 12px 35px rgba(0,0,0,0.6)';
        banner.style.width = '90%';
        banner.style.maxWidth = '640px';
        banner.style.backdropFilter = 'blur(12px)';
        banner.style.webkitBackdropFilter = 'blur(12px)';
        banner.style.fontFamily = "'Outfit', sans-serif";
        
        banner.innerHTML = `
            <h3 style="margin-bottom: 0.5rem; font-weight: 700; font-size: 1.2rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
                ⚠️ Local Server Required
            </h3>
            <p style="font-size: 0.95rem; line-height: 1.5; opacity: 0.9; margin-bottom: 0.75rem;">
                It looks like you opened the index.html file directly. AetherMusic requires the backend Node.js server to run searches and downloads.
            </p>
            <div style="font-size: 0.85rem; background: rgba(0,0,0,0.35); padding: 0.75rem; border-radius: 8px; font-family: monospace; border: 1px solid rgba(255,255,255,0.1); word-break: break-all;">
                Run: <strong>node server.js</strong> in your project folder, then open <strong>http://localhost:3000</strong>
            </div>
        `;
        document.body.appendChild(banner);
    });
}

// Select DOM Elements
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchLoader = document.getElementById('search-loader');
const errorMessage = document.getElementById('error-message');
const errorText = document.getElementById('error-text');
const resultsContainer = document.getElementById('results-container');
const resultsCount = document.getElementById('results-count');
const resultsGrid = document.getElementById('results-grid');
const historyContainer = document.getElementById('history-container');
const historyList = document.getElementById('history-list');
const emptyHistory = document.getElementById('empty-history');
const clearHistoryBtn = document.getElementById('clear-history-btn');

// Player Bar Elements
const playerBar = document.getElementById('player-bar');
const playerProgressBarContainer = document.getElementById('player-progress-container');
const playerProgressBar = document.getElementById('player-progress-bar');
const playerThumbnail = document.getElementById('player-thumbnail');
const playerSongTitle = document.getElementById('player-song-title');
const playerSongArtist = document.getElementById('player-song-artist');
const playerPlayBtn = document.getElementById('player-play-btn');
const playerPrevBtn = document.getElementById('player-prev-btn');
const playerDownloadBtn = document.getElementById('player-download-btn');
const playerTime = document.getElementById('player-time');
const playerVolumeBtn = document.getElementById('player-volume-btn');
const volumeSlider = document.getElementById('volume-slider');
const audioElement = document.getElementById('audio-element');
const mainPlayIcon = document.getElementById('main-play-icon');
const mainPauseIcon = document.getElementById('main-pause-icon');
const volumeIconHigh = document.getElementById('volume-icon-high');
const volumeIconMuted = document.getElementById('volume-icon-muted');
const vinylRecord = document.getElementById('vinyl-record');
const playerThumbnailContainer = document.querySelector('.player-thumbnail-container');

// App States
let currentTrack = null; // { id, title, artist, thumbnail, durationFormatted }
let isPlaying = false;
let previousVolume = 0.8;
let tracksList = []; // Array of current search results

// Initialize LocalStorage for History
let downloadHistory = JSON.parse(localStorage.getItem('download_history')) || [];

// Startup configurations
document.addEventListener('DOMContentLoaded', () => {
    renderHistory();
    audioElement.volume = volumeSlider.value;
});

// Format duration from seconds (e.g. 200 -> "3:20")
function formatTime(seconds) {
    if (isNaN(seconds)) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}

// -------------------------------------------------------------
// SEARCH LOGIC
// -------------------------------------------------------------
searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;

    // UI Updates
    searchLoader.classList.remove('hidden');
    errorMessage.classList.add('hidden');
    resultsContainer.classList.add('hidden');
    searchBtn.disabled = true;

    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) {
            throw new Error('Failed to fetch search results from server.');
        }
        
        const results = await response.json();
        tracksList = results;
        
        renderResults(results);
    } catch (err) {
        console.error(err);
        if (err.message === 'Failed to fetch') {
            errorText.innerHTML = `Unable to connect to the backend.<br><br>Please make sure you started the local server by running <strong>node server.js</strong> in your terminal, and opened <strong>http://localhost:3000</strong> instead of opening the file directly.`;
        } else {
            errorText.textContent = err.message || 'Error connecting to search endpoint.';
        }
        errorMessage.classList.remove('hidden');
    } finally {
        searchLoader.classList.add('hidden');
        searchBtn.disabled = false;
    }
});

// Render Search Results
function renderResults(tracks) {
    resultsGrid.innerHTML = '';
    
    if (tracks.length === 0) {
        resultsCount.textContent = '0 tracks found';
        resultsGrid.innerHTML = `
            <div class="empty-history" style="grid-column: 1 / -1;">
                <p>No results found. Try matching the exact song name or spelling.</p>
            </div>
        `;
    } else {
        resultsCount.textContent = `${tracks.length} tracks found`;
        
        tracks.forEach(track => {
            const isCurrent = currentTrack && currentTrack.id === track.id;
            const isPlayingThis = isCurrent && isPlaying;
            
            const card = document.createElement('div');
            card.className = `song-card ${isCurrent ? 'playing' : ''}`;
            card.dataset.id = track.id;
            
            card.innerHTML = `
                <div class="thumbnail-wrapper">
                    <img src="${track.thumbnail || 'https://images.unsplash.com/photo-1614680376593-902f74fa0d41?w=400&q=80'}" alt="${track.title}" class="song-thumbnail" loading="lazy">
                    <div class="song-duration">${track.durationFormatted || '0:00'}</div>
                    <div class="thumbnail-overlay">
                        <button class="overlay-play-btn" data-action="play" aria-label="Play preview">
                            ${isPlayingThis ? `
                                <svg viewBox="0 0 24 24" fill="currentColor">
                                    <rect x="6" y="4" width="4" height="16"></rect>
                                    <rect x="14" y="4" width="4" height="16"></rect>
                                </svg>
                            ` : `
                                <svg viewBox="0 0 24 24" fill="currentColor">
                                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                </svg>
                            `}
                        </button>
                    </div>
                </div>
                <div class="song-details">
                    <div>
                        <h3 class="song-title" title="${track.title}">${track.title}</h3>
                        <p class="song-artist">${track.channelName}</p>
                    </div>
                    <div class="card-actions">
                        <button class="card-btn btn-preview" data-action="play">
                            ${isPlayingThis ? 'Pause' : 'Preview'}
                        </button>
                        <button class="card-btn btn-download" data-action="download">
                            <svg class="dl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px;">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                <polyline points="7 10 12 15 17 10"></polyline>
                                <line x1="12" y1="15" x2="12" y2="3"></line>
                            </svg>
                            <span>Download</span>
                        </button>
                    </div>
                </div>
            `;
            
            // Add click handlers on buttons
            card.querySelectorAll('[data-action="play"]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    togglePlayTrack(track);
                });
            });
            
            card.querySelector('.btn-download').addEventListener('click', (e) => {
                e.stopPropagation();
                downloadTrack(track, card.querySelector('.btn-download'));
            });
            
            resultsGrid.appendChild(card);
        });
    }
    
    resultsContainer.classList.remove('hidden');
}

// -------------------------------------------------------------
// DOWNLOAD LOGIC
// -------------------------------------------------------------
async function downloadTrack(track, btnElement) {
    if (!track) return;
    
    // Save previous button markup
    const prevContent = btnElement.innerHTML;
    
    // Set button loading state
    btnElement.classList.add('loading-btn');
    btnElement.disabled = true;
    btnElement.innerHTML = `
        <svg class="spinner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.2)"></circle>
            <path d="M12 2a10 10 0 0 1 10 10"></path>
        </svg>
        <span>Converting...</span>
    `;

    try {
        const downloadUrl = `/api/download?id=${track.id}&title=${encodeURIComponent(track.title)}`;
        
        // Fetch the file as blob to show exact progress/wait till server completes transcode
        const response = await fetch(downloadUrl);
        if (!response.ok) {
            throw new Error('Download request failed.');
        }
        
        const blob = await response.blob();
        
        // Trigger browser file download
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        // Clean title for final filename
        const safeTitle = track.title.replace(/[/\\?%*:|"<>\s]+/g, '_');
        a.download = `${safeTitle}.mp3`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        
        // Add to history
        addToHistory(track);
        
        // Success feedback
        btnElement.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px; color: #00ff7f;">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span>Ready!</span>
        `;
        
        setTimeout(() => {
            btnElement.classList.remove('loading-btn');
            btnElement.disabled = false;
            btnElement.innerHTML = prevContent;
        }, 3000);
        
    } catch (err) {
        console.error('Download error:', err);
        btnElement.innerHTML = `<span>Error</span>`;
        btnElement.style.background = 'rgba(255, 8, 68, 0.2)';
        btnElement.style.color = '#ff0844';
        
        setTimeout(() => {
            btnElement.classList.remove('loading-btn');
            btnElement.disabled = false;
            btnElement.innerHTML = prevContent;
            btnElement.style.background = '';
            btnElement.style.color = '';
        }, 3000);
    }
}

// -------------------------------------------------------------
// AUDIO PLAYER LOGIC
// -------------------------------------------------------------
function togglePlayTrack(track) {
    if (currentTrack && currentTrack.id === track.id) {
        // Same track: toggle play/pause state
        if (isPlaying) {
            pauseAudio();
        } else {
            playAudio();
        }
    } else {
        // Different track: load and play
        loadTrack(track);
    }
}

function loadTrack(track) {
    currentTrack = track;
    
    // Update player bar info
    playerSongTitle.textContent = track.title;
    playerSongArtist.textContent = track.channelName;
    playerThumbnail.src = track.thumbnail || 'https://images.unsplash.com/photo-1614680376593-902f74fa0d41?w=400&q=80';
    playerBar.classList.remove('hidden');
    
    // Set audio source to streaming endpoint
    audioElement.src = `/api/stream?id=${track.id}`;
    
    // Render standard initial states
    playAudio();
    
    // Refresh the search result cards display to highlight playing song
    updateCardsUI();
}

function playAudio() {
    isPlaying = true;
    audioElement.play().catch(e => {
        console.log("Audio playback user gesture blocker/error: ", e);
        isPlaying = false;
        updatePlayerUI();
    });
    updatePlayerUI();
}

function pauseAudio() {
    isPlaying = false;
    audioElement.pause();
    updatePlayerUI();
}

function updatePlayerUI() {
    if (isPlaying) {
        mainPlayIcon.classList.add('hidden');
        mainPauseIcon.classList.remove('hidden');
        playerThumbnailContainer.classList.add('playing-vinyl');
    } else {
        mainPlayIcon.classList.remove('hidden');
        mainPauseIcon.classList.add('hidden');
        playerThumbnailContainer.classList.remove('playing-vinyl');
    }
    updateCardsUI();
}

// Update the search results cards play/pause overlays
function updateCardsUI() {
    document.querySelectorAll('.song-card').forEach(card => {
        const id = card.dataset.id;
        const isCurrent = currentTrack && currentTrack.id === id;
        
        if (isCurrent) {
            card.classList.add('playing');
            // Update preview button text
            const previewBtn = card.querySelector('.btn-preview');
            if (previewBtn) previewBtn.textContent = isPlaying ? 'Pause' : 'Preview';
            
            // Update overlay play icon
            const overlayPlayBtn = card.querySelector('.overlay-play-btn');
            if (overlayPlayBtn) {
                overlayPlayBtn.innerHTML = isPlaying ? `
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="4" width="4" height="16"></rect>
                        <rect x="14" y="4" width="4" height="16"></rect>
                    </svg>
                ` : `
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                `;
            }
        } else {
            card.classList.remove('playing');
            const previewBtn = card.querySelector('.btn-preview');
            if (previewBtn) previewBtn.textContent = 'Preview';
            
            const overlayPlayBtn = card.querySelector('.overlay-play-btn');
            if (overlayPlayBtn) {
                overlayPlayBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                `;
            }
        }
    });
}

// -------------------------------------------------------------
// EVENT LISTENERS FOR CONTROLS
// -------------------------------------------------------------
playerPlayBtn.addEventListener('click', () => {
    if (!currentTrack) return;
    if (isPlaying) {
        pauseAudio();
    } else {
        playAudio();
    }
});

playerPrevBtn.addEventListener('click', () => {
    if (!currentTrack) return;
    audioElement.currentTime = 0;
    playAudio();
});

playerDownloadBtn.addEventListener('click', () => {
    if (!currentTrack) return;
    downloadTrack(currentTrack, playerDownloadBtn);
});

// Audio Progress scrubbing logic
audioElement.addEventListener('timeupdate', () => {
    const curTime = audioElement.currentTime;
    const duration = audioElement.duration || 0;
    
    // Update progress bar length
    if (duration > 0) {
        const percentage = (curTime / duration) * 100;
        playerProgressBar.style.width = `${percentage}%`;
    }
    
    // Update duration label
    playerTime.textContent = `${formatTime(curTime)} / ${formatTime(duration)}`;
});

audioElement.addEventListener('ended', () => {
    pauseAudio();
    audioElement.currentTime = 0;
});

// Click on progress bar to seek
playerProgressBarContainer.addEventListener('click', (e) => {
    if (!currentTrack || !audioElement.duration) return;
    
    const rect = playerProgressBarContainer.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const percentage = clickX / width;
    
    audioElement.currentTime = percentage * audioElement.duration;
    
    if (!isPlaying) {
        playAudio();
    }
});

// Volume control logic
volumeSlider.addEventListener('input', (e) => {
    const volume = parseFloat(e.target.value);
    audioElement.volume = volume;
    updateVolumeIcon(volume);
});

playerVolumeBtn.addEventListener('click', () => {
    if (audioElement.volume > 0) {
        previousVolume = audioElement.volume;
        audioElement.volume = 0;
        volumeSlider.value = 0;
        updateVolumeIcon(0);
    } else {
        audioElement.volume = previousVolume;
        volumeSlider.value = previousVolume;
        updateVolumeIcon(previousVolume);
    }
});

function updateVolumeIcon(volume) {
    if (volume === 0) {
        volumeIconHigh.classList.add('hidden');
        volumeIconMuted.classList.remove('hidden');
    } else {
        volumeIconHigh.classList.remove('hidden');
        volumeIconMuted.classList.add('hidden');
    }
}

// -------------------------------------------------------------
// RECENT HISTORY STORAGE LOGIC
// -------------------------------------------------------------
function addToHistory(track) {
    // Remove if already in history to move it to top
    downloadHistory = downloadHistory.filter(item => item.id !== track.id);
    
    // Add to front of array
    downloadHistory.unshift({
        id: track.id,
        title: track.title,
        channelName: track.channelName,
        thumbnail: track.thumbnail,
        timestamp: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
    });
    
    // Keep max 20 items
    if (downloadHistory.length > 20) {
        downloadHistory.pop();
    }
    
    localStorage.setItem('download_history', JSON.stringify(downloadHistory));
    renderHistory();
}

function renderHistory() {
    historyList.innerHTML = '';
    
    if (downloadHistory.length === 0) {
        emptyHistory.classList.remove('hidden');
        clearHistoryBtn.style.display = 'none';
    } else {
        emptyHistory.classList.add('hidden');
        clearHistoryBtn.style.display = 'block';
        
        downloadHistory.forEach(item => {
            const row = document.createElement('div');
            row.className = 'history-row';
            
            row.innerHTML = `
                <div class="history-song-details">
                    <img src="${item.thumbnail || 'https://images.unsplash.com/photo-1614680376593-902f74fa0d41?w=400&q=80'}" alt="${item.title}" class="history-thumbnail">
                    <div class="history-info">
                        <h4 class="history-title" title="${item.title}">${item.title}</h4>
                        <p class="history-artist">${item.channelName}</p>
                    </div>
                </div>
                <div class="history-actions">
                    <span class="download-timestamp">${item.timestamp}</span>
                    <button class="history-download-again-btn" title="Download Again">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                            <polyline points="7 10 12 15 17 10"></polyline>
                            <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                    </button>
                </div>
            `;
            
            // Add play-click handler to row (allows playing from history too!)
            row.querySelector('.history-song-details').addEventListener('click', () => {
                // Fetch full details from search results or construct fake one
                const track = tracksList.find(t => t.id === item.id) || {
                    id: item.id,
                    title: item.title,
                    channelName: item.channelName,
                    thumbnail: item.thumbnail
                };
                togglePlayTrack(track);
            });
            
            // Add redownload click handler
            row.querySelector('.history-download-again-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                downloadTrack(item, row.querySelector('.history-download-again-btn'));
            });
            
            historyList.appendChild(row);
        });
    }
}

clearHistoryBtn.addEventListener('click', () => {
    downloadHistory = [];
    localStorage.removeItem('download_history');
    renderHistory();
});
