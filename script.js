  /* ===========================
             Setup / DOM references
             =========================== */
        const boardEl = document.getElementById("board");
        const cells = Array.from(document.querySelectorAll(".cell"));
        const status = document.getElementById("status");
        const resetBtn = document.getElementById("reset");
        const playPause = document.getElementById("playPause");
        const audioFile = document.getElementById("audioFile");
        const videoFile = document.getElementById("videoFile");
        const bgAudio = document.getElementById("bgAudio");
        const bgVideo = document.getElementById("bgVideo");
        const videoPlayOverlay = document.getElementById("videoPlayOverlay");
        const audioLabel = document.getElementById("audioLabel");
        const demoMusicBtn = document.getElementById("demoMusic");
        const muteMusic = document.getElementById("muteMusic");
        const appContainer = document.getElementById("appContainer");
        const confettiCanvas = document.getElementById("confettiCanvas");

        let currentPlayer = "X";
        let gameOver = false;
        const winPatterns = [
            [0, 1, 2],
            [3, 4, 5],
            [6, 7, 8],
            [0, 3, 6],
            [1, 4, 7],
            [2, 5, 8],
            [0, 4, 8],
            [2, 4, 6],
        ];

        /* ===========================
             AudioContext management
             - create/resume on first gesture to avoid blocked playback
             =========================== */
        let mainAudioCtx = null;
        function ensureAudioContext() {
            if (mainAudioCtx && mainAudioCtx.state !== "closed")
                return mainAudioCtx;
            try {
                mainAudioCtx = new (
                    window.AudioContext || window.webkitAudioContext
                )();
            } catch (e) {
                mainAudioCtx = null;
            }
            return mainAudioCtx;
        }
        function resumeAudioContextIfNeeded() {
            if (mainAudioCtx && mainAudioCtx.state === "suspended") {
                mainAudioCtx.resume().catch(() => { });
            }
        }

        /* Listen for first user gesture to resume audio context globally (helps autoplay after file load) */
        ["click", "keydown", "pointerdown", "touchstart"].forEach((evt) => {
            window.addEventListener(
                evt,
                function initOnce() {
                    ensureAudioContext();
                    resumeAudioContextIfNeeded();
                    // remove after first use
                    window.removeEventListener(evt, initOnce);
                },
                { once: true },
            );
        });

        /* ===========================
             Game logic
             =========================== */
        function updateStatus(text) {
            status.textContent = text;
        }
        function resetGame() {
            cells.forEach((c) => {
                c.textContent = "";
                c.className = "cell";
            });
            currentPlayer = "X";
            gameOver = false;
            updateStatus("Turn: X");
        }
        resetBtn.addEventListener("click", resetGame);

        cells.forEach((cell) => {
            cell.addEventListener("click", () => {
                if (cell.textContent || gameOver) return;
                cell.textContent = currentPlayer;
                cell.classList.add(currentPlayer.toLowerCase());
                playClickTone();
                if (checkWin()) return;
                if (cells.every((c) => c.textContent)) {
                    gameOver = true;
                    updateStatus("Draw!");
                    return;
                }
                currentPlayer = currentPlayer === "X" ? "O" : "X";
                updateStatus("Turn: " + currentPlayer);
            });
        });

        function checkWin() {
            for (const p of winPatterns) {
                const [a, b, c] = p;
                if (
                    cells[a].textContent &&
                    cells[a].textContent === cells[b].textContent &&
                    cells[a].textContent === cells[c].textContent
                ) {
                    p.forEach((i) => {
                        cells[i].classList.add("win");
                        // tiny pop for winners
                        cells[i].style.transform = "scale(1.05)";
                        setTimeout(() => (cells[i].style.transform = ""), 400);
                    });
                    gameOver = true;
                    updateStatus(cells[a].textContent + " Wins!");
                    // improved celebration:
                    triggerCelebration(cells[a].textContent);
                    return true;
                }
            }
            return false;
        }

        /* ===========================
             Small sound effects (WebAudio)
             =========================== */
        function playTone(freq, duration = 0.08, type = "sine", vol = 0.07) {
            const ctx = ensureAudioContext();
            if (!ctx) return;
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = type;
            o.frequency.value = freq;
            g.gain.value = vol;
            o.connect(g);
            g.connect(ctx.destination);
            o.start();
            setTimeout(() => {
                o.stop();
                o.disconnect();
                g.disconnect();
            }, duration * 1000);
        }
        function playClickTone() {
            playTone(880, 0.05, "square", 0.04);
        }
        function playCelebrationArp() {
            const ctx = ensureAudioContext();
            if (!ctx) return;
            const g = ctx.createGain();
            g.gain.value = 0.12;
            g.connect(ctx.destination);
            const o = ctx.createOscillator();
            o.type = "triangle";
            o.connect(g);
            const now = ctx.currentTime;
            o.frequency.setValueAtTime(440, now);
            o.start(now);
            o.frequency.linearRampToValueAtTime(880, now + 0.26);
            setTimeout(() => {
                o.stop();
                g.disconnect();
            }, 400);
        }

        /* ===========================
             Background audio (load & controls)
             =========================== */
        let audioURL = null;
        audioFile.addEventListener("change", (e) => {
            const f = e.target.files[0];
            if (!f) return;
            if (audioURL) URL.revokeObjectURL(audioURL);
            audioURL = URL.createObjectURL(f);
            bgAudio.src = audioURL;
            audioLabel.textContent = f.name;
            // attempt to play (user provided file = user gesture so should be allowed)
            bgAudio
                .play()
                .then(() => {
                    playPause.textContent = "Pause";
                })
                .catch(() => {
                    playPause.textContent = "Play";
                });
            // stop demo if running
            stopDemoMusic();
        });

        playPause.addEventListener("click", () => {
            resumeAudioContextIfNeeded();
            if (!bgAudio.src && !demoPlaying) {
                startDemoMusic();
                playPause.textContent = "Pause";
                return;
            }
            if (demoPlaying) {
                stopDemoMusic();
                playPause.textContent = "Play";
                return;
            }
            if (bgAudio.paused) {
                bgAudio
                    .play()
                    .then(() => (playPause.textContent = "Pause"))
                    .catch(() => (playPause.textContent = "Play"));
            } else {
                bgAudio.pause();
                playPause.textContent = "Play";
            }
        });

        /* Mute toggle */
        muteMusic.addEventListener("click", () => {
            bgAudio.muted = !bgAudio.muted;
            muteMusic.textContent = bgAudio.muted ? "Unmute" : "Mute";
        });

        /* demo music (simple arpeggio using WebAudio) */
        let demoPlaying = false;
        let demoOsc = null,
            demoGain = null,
            demoInterval = null;
        demoMusicBtn.addEventListener("click", () => {
            if (demoPlaying) {
                stopDemoMusic();
                demoMusicBtn.textContent = "Demo Music";
                playPause.textContent = "Play";
            } else {
                startDemoMusic();
                demoMusicBtn.textContent = "Stop Demo";
                playPause.textContent = "Pause";
            }
        });

        function startDemoMusic() {
            const ctx = ensureAudioContext();
            if (!ctx) return;
            demoGain = ctx.createGain();
            demoGain.gain.value = 0.06;
            demoGain.connect(ctx.destination);
            demoOsc = ctx.createOscillator();
            demoOsc.type = "sawtooth";
            demoOsc.connect(demoGain);
            demoOsc.frequency.value = 220;
            demoOsc.start();
            let i = 0;
            const notes = [220, 277.18, 329.63, 392, 493.88, 659.25];
            demoInterval = setInterval(() => {
                demoOsc.frequency.setTargetAtTime(
                    notes[i % notes.length],
                    ctx.currentTime,
                    0.02,
                );
                i++;
            }, 220);
            demoPlaying = true;
            audioLabel.textContent = "Demo music playing";
        }
        function stopDemoMusic() {
            if (!demoPlaying) return;
            clearInterval(demoInterval);
            try {
                demoOsc.stop();
                demoOsc.disconnect();
                demoGain.disconnect();
            } catch (e) { }
            demoPlaying = false;
            audioLabel.textContent = bgAudio.src
                ? bgAudio.src.split("/").pop()
                : "No audio loaded";
        }

        /* ===========================
             Video loading & autoplay handling
             =========================== */
        videoFile.addEventListener("change", (e) => {
            const f = e.target.files[0];
            if (!f) return;
            const vURL = URL.createObjectURL(f);
            bgVideo.src = vURL;
            bgVideo.muted = false;
            // try to play (file load is user gesture so it usually works)
            bgVideo
                .play()
                .then(() => {
                    videoPlayOverlay.style.display = "none";
                })
                .catch((err) => {
                    // autoplay blocked for some reason — show overlay Play button
                    videoPlayOverlay.style.display = "block";
                });
            // If audio is playing loud you might want to mute background audio automatically — optional:
            // bgAudio.pause();
        });
        videoPlayOverlay.addEventListener("click", () => {
            bgVideo
                .play()
                .then(() => (videoPlayOverlay.style.display = "none"))
                .catch(() => { });
        });

        /* If video started playing but hidden controls? ensure visibility */
        bgVideo.addEventListener("play", () => {
            videoPlayOverlay.style.display = "none";
        });
        bgVideo.addEventListener("pause", () => {
            /* keep overlay hidden; user controls exist */
        });

        /* ===========================
             Celebration: confetti canvas + emoji burst + screen shake
             =========================== */
        const C = confettiCanvas;
        const ctx = C.getContext ? C.getContext("2d") : null;
        let confettiParticles = [];
        let confettiAnimId = null;

        function resizeCanvas() {
            C.width = window.innerWidth;
            C.height = window.innerHeight;
        }
        window.addEventListener("resize", resizeCanvas);
        resizeCanvas();

        function spawnConfetti(x, y, count = 80) {
            const colors = [
                "#ff3b30",
                "#ff9f1c",
                "#ffd60a",
                "#2cb67d",
                "#38bdf8",
                "#7f5af0",
                "#f472b6",
            ];
            for (let i = 0; i < count; i++) {
                confettiParticles.push({
                    x: x,
                    y: y,
                    vx: (Math.random() - 0.5) * 8,
                    vy: Math.random() * -10 - 2,
                    size: 6 + Math.random() * 10,
                    angle: Math.random() * 360,
                    angVel: (Math.random() - 0.5) * 0.2,
                    color: colors[Math.floor(Math.random() * colors.length)],
                    life: 0,
                    ttl: 80 + Math.random() * 60,
                });
            }
            if (!confettiAnimId) confettiLoop();
        }

        function confettiLoop() {
            confettiAnimId = requestAnimationFrame(confettiLoop);
            ctx.clearRect(0, 0, C.width, C.height);
            for (let i = confettiParticles.length - 1; i >= 0; i--) {
                const p = confettiParticles[i];
                p.vy += 0.35; // gravity
                p.x += p.vx;
                p.y += p.vy;
                p.angle += p.angVel;
                p.life++;
                // draw rectangle rotated
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
                ctx.restore();
                if (p.life > p.ttl || p.y > C.height + 40)
                    confettiParticles.splice(i, 1);
            }
            if (confettiParticles.length === 0) {
                cancelAnimationFrame(confettiAnimId);
                confettiAnimId = null;
                ctx.clearRect(0, 0, C.width, C.height);
            }
        }

        /* emoji burst fallback (DOM) - small number */
        function spawnEmojiBurst(xPercent = 50) {
            const emojis = ["🎉", "✨", "🎆", "🔥", "🎊", "💥", "👏", "🍾"];
            for (let i = 0; i < 20; i++) {
                const e = document.createElement("div");
                e.className = "particle";
                e.textContent = emojis[Math.floor(Math.random() * emojis.length)];
                const dx = Math.random() * 600 - 300 + "px";
                const dy = 120 + Math.random() * 420 + "px";
                const rot = Math.random() * 720 - 360 + "deg";
                e.style.setProperty("--dx", dx);
                e.style.setProperty("--dy", dy);
                e.style.setProperty("--rot", rot);
                e.style.left = xPercent + (Math.random() * 12 - 6) + "%";
                e.style.top = 18 + Math.random() * 8 + "%";
                e.style.fontSize = 18 + Math.random() * 30 + "px";
                document.body.appendChild(e);
                setTimeout(() => e.remove(), 1600 + Math.random() * 600);
            }
        }

        /* Screen shake */
        function screenShake(duration = 700, magnitude = 10) {
            const start = Date.now();
            const original = appContainer.style.transform || "";
            (function shakeFrame() {
                const elapsed = Date.now() - start;
                if (elapsed < duration) {
                    const x =
                        (Math.random() * 2 - 1) * magnitude * (1 - elapsed / duration);
                    const y =
                        (Math.random() * 2 - 1) * magnitude * (1 - elapsed / duration);
                    appContainer.style.transform = `translate(${x}px, ${y}px)`;
                    requestAnimationFrame(shakeFrame);
                } else {
                    appContainer.style.transform = original;
                }
            })();
        }

        /* Trigger complete celebration */
        function triggerCelebration(winner) {
            // center of board approximate
            const rect = boardEl.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            spawnConfetti(cx, cy, 140);
            spawnEmojiBurst(50);
            screenShake(700, 10);
            playCelebrationArp();
            playFireworkSounds();
        }

        /* small firework-ish sound sequence */
        function playFireworkSounds() {
            const ctx = ensureAudioContext();
            if (!ctx) return;
            const now = ctx.currentTime;
            for (let i = 0; i < 6; i++) {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                g.gain.value = 0.08;
                o.type = "sine";
                o.frequency.value = 500 + Math.random() * 800;
                o.connect(g);
                g.connect(ctx.destination);
                o.start(now + i * 0.06);
                o.frequency.exponentialRampToValueAtTime(
                    120 + Math.random() * 220,
                    now + i * 0.06 + 0.14,
                );
                setTimeout(
                    () => {
                        try {
                            o.stop();
                            o.disconnect();
                            g.disconnect();
                        } catch (e) { }
                    },
                    i * 60 + 180,
                );
            }
        }

        /* fallback small celebrate function for simple usage */
        function triggerSmallCelebrate() {
            spawnConfetti(window.innerWidth / 2, window.innerHeight / 3, 60);
            spawnEmojiBurst(50);
            playCelebrationArp();
        }

        /* ===========================
             Key shortcuts
             =========================== */
        document.addEventListener("keydown", (e) => {
            if (e.key.toLowerCase() === "r") resetGame();
            if (e.code === "Space") {
                e.preventDefault();
                playPause.click();
            }
        });

        /* ===========================
             Initial labels
             =========================== */
        audioLabel.textContent = "No audio loaded";

        /* ===========================
             Final safety: ensure canvas is sized for high DPI
             =========================== */
        function resizeConfettiForDPI() {
            const dpr = window.devicePixelRatio || 1;
            C.width = Math.floor(window.innerWidth * dpr);
            C.height = Math.floor(window.innerHeight * dpr);
            C.style.width = window.innerWidth + "px";
            C.style.height = window.innerHeight + "px";
            if (ctx) ctx.scale(dpr, dpr);
        }
        window.addEventListener("resize", () => {
            resizeConfettiForDPI();
        });
        resizeConfettiForDPI();