/**
 * ==============================================================================
 * MODULE LECTEUR VIDÉO PERSONNALISÉ (HTML5 TOUCH-FRIENDLY)
 * Conciergerie Carré d'Hôtes - Portail Voyageurs
 * ==============================================================================
 * Conçu pour offrir des contrôles tactiles larges et une barre de progression
 * surélevée au-dessus des zones de gestes système iOS / Android (multitâche).
 */

import { I18n } from './i18n.js';
import { Utils } from './utils.js';

export const VideoPlayer = {
    _initialized: false,
    _activeUrl: '',
    _isSeeking: false,
    _wasPlayingBeforeSeek: false,
    _lastSeekCommit: 0,
    _pendingSeekTime: null,
    _seekRafId: null,
    _activePointerId: null,

    init() {
        if (this._initialized) return;

        const video = document.getElementById('custom-video-player');
        const stage = document.getElementById('video-stage');
        const seekBar = document.getElementById('video-seek-bar');
        const btnPlay = document.getElementById('video-btn-play');
        const btnRewind = document.getElementById('video-btn-rewind');
        const btnForward = document.getElementById('video-btn-forward');
        const btnMute = document.getElementById('video-btn-mute');
        const btnFullscreen = document.getElementById('video-btn-fullscreen');

        if (!video || !stage || !seekBar) return;
        this._initialized = true;

        // Clic / tap sur la scène vidéo => Lecture / Pause
        stage.addEventListener('click', (e) => {
            if (e.target && e.target.closest('a, button')) return;
            if (!this._activeUrl) return;
            this.togglePlay();
        });

        // Boutons de contrôle
        if (btnPlay) {
            btnPlay.addEventListener('click', (e) => {
                e.stopPropagation();
                this.togglePlay();
            });
        }
        if (btnRewind) {
            btnRewind.addEventListener('click', (e) => {
                e.stopPropagation();
                this.skip(-10);
            });
        }
        if (btnForward) {
            btnForward.addEventListener('click', (e) => {
                e.stopPropagation();
                this.skip(10);
            });
        }
        if (btnMute) {
            btnMute.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleMute();
            });
        }
        if (btnFullscreen) {
            btnFullscreen.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleFullscreen();
            });
        }

        // Barre de progression tactile (Pointer Events avec touch-action: none)
        this._bindSeekEvents(seekBar, video);

        // Événements natifs du média HTML5
        video.addEventListener('loadstart', () => {
            if (this._activeUrl) this._setLoading(true);
        });
        video.addEventListener('waiting', () => {
            if (this._activeUrl) this._setLoading(true);
        });
        video.addEventListener('canplay', () => {
            this._setLoading(false);
            this._syncDuration();
        });
        video.addEventListener('playing', () => {
            this._setLoading(false);
            this._setError(false);
            this._syncPlayState();
        });
        video.addEventListener('play', () => this._syncPlayState());
        video.addEventListener('pause', () => this._syncPlayState());
        video.addEventListener('ended', () => {
            this._syncPlayState();
            this._updateProgressUI(video.duration || 0, video.duration || 0);
        });
        video.addEventListener('loadedmetadata', () => {
            this._syncDuration();
            this._updateProgressUI(video.currentTime, video.duration);
        });
        video.addEventListener('durationchange', () => this._syncDuration());
        video.addEventListener('timeupdate', () => {
            if (!this._isSeeking) {
                this._updateProgressUI(video.currentTime, video.duration);
            }
        });
        video.addEventListener('progress', () => this._updateBufferedUI());
        video.addEventListener('volumechange', () => this._syncMuteState());
        video.addEventListener('error', () => {
            if (!this._activeUrl) return;
            this._setLoading(false);
            this._setError(true);
        });

        // Synchronisation état plein écran (standard + Safari iOS)
        document.addEventListener('fullscreenchange', () => this._syncFullscreenState());
        document.addEventListener('webkitfullscreenchange', () => this._syncFullscreenState());
        video.addEventListener('webkitbeginfullscreen', () => this._syncFullscreenState(true));
        video.addEventListener('webkitendfullscreen', () => this._syncFullscreenState(false));

        this.updateLabels();
        this._syncPlayState();
        this._syncMuteState();
        this._syncFullscreenState();
    },

    _bindSeekEvents(seekBar, video) {
        const computeRatio = (clientX) => {
            const rect = seekBar.getBoundingClientRect();
            if (!rect.width) return 0;
            return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        };

        const applyPreviewRatio = (ratio) => {
            const duration = video.duration;
            if (!duration || !isFinite(duration)) return;

            const targetTime = ratio * duration;
            this._pendingSeekTime = targetTime;
            this._updateProgressUI(targetTime, duration);

            const now = performance.now();
            if (now - this._lastSeekCommit >= 85) {
                this._lastSeekCommit = now;
                video.currentTime = targetTime;
            }
        };

        const startSeek = (clientX, pointerId = null) => {
            const duration = video.duration;
            if (!duration || !isFinite(duration)) return;

            this._isSeeking = true;
            this._activePointerId = pointerId;
            this._wasPlayingBeforeSeek = !video.paused && !video.ended;
            if (this._wasPlayingBeforeSeek) {
                video.pause();
            }

            seekBar.classList.add('is-seeking');
            try {
                if (pointerId !== null && seekBar.setPointerCapture) {
                    seekBar.setPointerCapture(pointerId);
                }
            } catch (err) {}

            applyPreviewRatio(computeRatio(clientX));
        };

        const moveSeek = (clientX) => {
            if (!this._isSeeking) return;
            if (this._seekRafId) cancelAnimationFrame(this._seekRafId);
            this._seekRafId = requestAnimationFrame(() => {
                applyPreviewRatio(computeRatio(clientX));
            });
        };

        const endSeek = (clientX = null) => {
            if (!this._isSeeking) return;

            if (this._seekRafId) {
                cancelAnimationFrame(this._seekRafId);
                this._seekRafId = null;
            }

            if (clientX !== null && video.duration && isFinite(video.duration)) {
                this._pendingSeekTime = computeRatio(clientX) * video.duration;
            }

            if (this._pendingSeekTime !== null && isFinite(this._pendingSeekTime)) {
                video.currentTime = this._pendingSeekTime;
                this._updateProgressUI(this._pendingSeekTime, video.duration);
            }

            try {
                if (this._activePointerId !== null && seekBar.releasePointerCapture) {
                    seekBar.releasePointerCapture(this._activePointerId);
                }
            } catch (err) {}

            this._isSeeking = false;
            this._activePointerId = null;
            this._pendingSeekTime = null;
            seekBar.classList.remove('is-seeking');

            if (this._wasPlayingBeforeSeek) {
                this._wasPlayingBeforeSeek = false;
                video.play().catch(() => {});
            }
        };

        seekBar.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            e.stopPropagation();
            if (e.cancelable) e.preventDefault();
            startSeek(e.clientX, e.pointerId);
        }, { passive: false });

        window.addEventListener('pointermove', (e) => {
            if (!this._isSeeking) return;
            if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;
            e.stopPropagation();
            if (e.cancelable) e.preventDefault();
            moveSeek(e.clientX);
        }, { passive: false });

        window.addEventListener('pointerup', (e) => {
            if (!this._isSeeking) return;
            if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;
            endSeek(e.clientX);
        });

        window.addEventListener('pointercancel', (e) => {
            if (!this._isSeeking) return;
            if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;
            endSeek(null);
        });

        // Accessibilité clavier sur la barre de progression
        seekBar.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                this.skip(-5);
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                this.skip(5);
            } else if (e.key === 'Home') {
                e.preventDefault();
                this.seekTo(0);
            } else if (e.key === 'End' && isFinite(video.duration)) {
                e.preventDefault();
                this.seekTo(video.duration);
            }
        });
    },

    load(url) {
        this.init();

        const wrapper = document.getElementById('custom-video-wrapper');
        const video = document.getElementById('custom-video-player');
        const source = document.getElementById('custom-video-source');
        const errorLink = document.getElementById('video-error-direct-link');
        if (!wrapper || !video || !source) return;

        const safeUrl = Utils.safeUrl(url);
        this._activeUrl = safeUrl !== '#' ? safeUrl : '';
        this._isSeeking = false;
        this._wasPlayingBeforeSeek = false;
        this._pendingSeekTime = null;

        if (errorLink) errorLink.href = safeUrl;
        this._setError(false);
        this._setLoading(Boolean(this._activeUrl));
        this._updateProgressUI(0, 0);
        this._resetBufferedUI();

        source.src = this._activeUrl;
        if (/\.webm(\?|$)/i.test(this._activeUrl)) {
            source.type = 'video/webm';
        } else if (/\.mov(\?|$)/i.test(this._activeUrl)) {
            source.type = 'video/quicktime';
        } else {
            source.type = 'video/mp4';
        }
        video.load();
        wrapper.classList.remove('hidden');

        this._syncPlayState();
        this._syncMuteState();
        this.updateLabels();

        if (this._activeUrl) {
            video.play().catch(() => {
                // Autoplay bloqué sans geste direct : l'overlay Play central reste visible
                this._setLoading(false);
                this._syncPlayState();
            });
        }
    },

    reset() {
        const wrapper = document.getElementById('custom-video-wrapper');
        const video = document.getElementById('custom-video-player');
        const source = document.getElementById('custom-video-source');

        this._activeUrl = '';
        this._isSeeking = false;
        this._wasPlayingBeforeSeek = false;
        this._pendingSeekTime = null;

        this._exitFullscreenIfActive();

        if (video) {
            video.pause();
            if (source) source.removeAttribute('src');
            video.removeAttribute('src');
            video.load();
        }
        if (wrapper) {
            wrapper.classList.add('hidden');
        }
        this._setLoading(false);
        this._setError(false);
        this._updateProgressUI(0, 0);
        this._resetBufferedUI();
        this._syncPlayState();
    },

    togglePlay() {
        const video = document.getElementById('custom-video-player');
        if (!video || !this._activeUrl) return;

        if (video.paused || video.ended) {
            if (video.ended) video.currentTime = 0;
            video.play().catch(() => {});
        } else {
            video.pause();
        }
    },

    skip(seconds) {
        const video = document.getElementById('custom-video-player');
        if (!video || !isFinite(video.duration) || video.duration <= 0) return;

        const nextTime = Math.min(video.duration, Math.max(0, (video.currentTime || 0) + seconds));
        video.currentTime = nextTime;
        this._updateProgressUI(nextTime, video.duration);
    },

    seekTo(seconds) {
        const video = document.getElementById('custom-video-player');
        if (!video || !isFinite(video.duration) || video.duration <= 0) return;

        const nextTime = Math.min(video.duration, Math.max(0, seconds));
        video.currentTime = nextTime;
        this._updateProgressUI(nextTime, video.duration);
    },

    toggleMute() {
        const video = document.getElementById('custom-video-player');
        if (!video) return;
        video.muted = !video.muted;
        this._syncMuteState();
    },

    toggleFullscreen() {
        const wrapper = document.getElementById('custom-video-wrapper');
        const video = document.getElementById('custom-video-player');
        if (!wrapper || !video) return;

        const fsElement = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsElement) {
            this._exitFullscreenIfActive();
            return;
        }

        if (wrapper.requestFullscreen) {
            wrapper.requestFullscreen().catch(() => {
                if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
            });
        } else if (wrapper.webkitRequestFullscreen) {
            wrapper.webkitRequestFullscreen();
        } else if (video.webkitEnterFullscreen) {
            video.webkitEnterFullscreen();
        }
    },

    _exitFullscreenIfActive() {
        const fsElement = document.fullscreenElement || document.webkitFullscreenElement;
        if (!fsElement) return;
        if (document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
    },

    _setLoading(isLoading) {
        const spinner = document.getElementById('video-loading-spinner');
        if (spinner) {
            spinner.classList.toggle('hidden', !isLoading);
        }
    },

    _setError(hasError) {
        const errorBox = document.getElementById('video-error-state');
        if (errorBox) {
            errorBox.classList.toggle('hidden', !hasError);
        }
    },

    _syncPlayState() {
        const video = document.getElementById('custom-video-player');
        const btnPlay = document.getElementById('video-btn-play');
        const iconPlay = document.getElementById('video-icon-play');
        const iconPause = document.getElementById('video-icon-pause');
        const centerPlay = document.getElementById('video-center-play-btn');

        const isPaused = !video || video.paused || video.ended;

        if (iconPlay) iconPlay.classList.toggle('hidden', !isPaused);
        if (iconPause) iconPause.classList.toggle('hidden', isPaused);
        if (centerPlay) {
            const hasError = document.getElementById('video-error-state') && !document.getElementById('video-error-state').classList.contains('hidden');
            centerPlay.classList.toggle('is-visible', isPaused && !hasError);
        }
        if (btnPlay) {
            const label = isPaused ? I18n.t('video_play') : I18n.t('video_pause');
            btnPlay.title = label;
            btnPlay.setAttribute('aria-label', label);
        }
    },

    _syncMuteState() {
        const video = document.getElementById('custom-video-player');
        const btnMute = document.getElementById('video-btn-mute');
        const iconVol = document.getElementById('video-icon-volume');
        const iconMuted = document.getElementById('video-icon-muted');

        const isMuted = Boolean(video && (video.muted || video.volume === 0));
        if (iconVol) iconVol.classList.toggle('hidden', isMuted);
        if (iconMuted) iconMuted.classList.toggle('hidden', !isMuted);
        if (btnMute) {
            const label = isMuted ? I18n.t('video_unmute') : I18n.t('video_mute');
            btnMute.title = label;
            btnMute.setAttribute('aria-label', label);
        }
    },

    _syncFullscreenState(forcedState = null) {
        const btnFs = document.getElementById('video-btn-fullscreen');
        const iconEnter = document.getElementById('video-icon-fs-enter');
        const iconExit = document.getElementById('video-icon-fs-exit');

        const isFs = forcedState !== null
            ? forcedState
            : Boolean(document.fullscreenElement || document.webkitFullscreenElement);

        if (iconEnter) iconEnter.classList.toggle('hidden', isFs);
        if (iconExit) iconExit.classList.toggle('hidden', !isFs);
        if (btnFs) {
            const label = isFs ? I18n.t('video_exit_fullscreen') : I18n.t('video_fullscreen');
            btnFs.title = label;
            btnFs.setAttribute('aria-label', label);
        }
    },

    _syncDuration() {
        const video = document.getElementById('custom-video-player');
        const durationEl = document.getElementById('video-time-duration');
        const seekBar = document.getElementById('video-seek-bar');
        if (!video) return;

        const dur = video.duration;
        if (durationEl) {
            durationEl.textContent = this.formatTime(dur);
        }
        if (seekBar && isFinite(dur) && dur > 0) {
            seekBar.setAttribute('aria-valuemax', String(Math.round(dur)));
        }
    },

    _updateProgressUI(currentTime, duration) {
        const currentEl = document.getElementById('video-time-current');
        const progressBar = document.getElementById('video-progress-bar');
        const thumb = document.getElementById('video-seek-thumb');
        const seekBar = document.getElementById('video-seek-bar');

        const safeCurrent = isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
        const safeDuration = isFinite(duration) && duration > 0 ? duration : 0;
        const pct = safeDuration > 0 ? Math.min(100, Math.max(0, (safeCurrent / safeDuration) * 100)) : 0;

        if (currentEl) currentEl.textContent = this.formatTime(safeCurrent);
        if (progressBar) progressBar.style.width = `${pct.toFixed(2)}%`;
        if (thumb) thumb.style.left = `${pct.toFixed(2)}%`;
        if (seekBar) {
            seekBar.setAttribute('aria-valuenow', String(Math.round(safeCurrent)));
            seekBar.setAttribute('aria-valuetext', `${this.formatTime(safeCurrent)} / ${this.formatTime(safeDuration)}`);
        }
    },

    _resetBufferedUI() {
        const bufferedBar = document.getElementById('video-buffered-bar');
        if (bufferedBar) bufferedBar.style.width = '0%';
    },

    _updateBufferedUI() {
        const video = document.getElementById('custom-video-player');
        const bufferedBar = document.getElementById('video-buffered-bar');
        if (!video || !bufferedBar || !video.duration || !isFinite(video.duration)) return;

        try {
            if (video.buffered && video.buffered.length > 0) {
                const end = video.buffered.end(video.buffered.length - 1);
                const pct = Math.min(100, Math.max(0, (end / video.duration) * 100));
                bufferedBar.style.width = `${pct.toFixed(2)}%`;
            }
        } catch (err) {}
    },

    updateLabels() {
        const seekBar = document.getElementById('video-seek-bar');
        const btnRewind = document.getElementById('video-btn-rewind');
        const btnForward = document.getElementById('video-btn-forward');

        if (seekBar) {
            seekBar.setAttribute('aria-label', I18n.t('video_seek_label'));
        }
        if (btnRewind) {
            const txt = I18n.t('video_rewind');
            btnRewind.title = txt;
            btnRewind.setAttribute('aria-label', txt);
        }
        if (btnForward) {
            const txt = I18n.t('video_forward');
            btnForward.title = txt;
            btnForward.setAttribute('aria-label', txt);
        }
        this._syncPlayState();
        this._syncMuteState();
        this._syncFullscreenState();
    },

    formatTime(seconds) {
        if (!isFinite(seconds) || seconds < 0) return '0:00';
        const total = Math.floor(seconds);
        const mins = Math.floor(total / 60);
        const secs = total % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
};
