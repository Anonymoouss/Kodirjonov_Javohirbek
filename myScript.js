const BOX = 32;
const MIN_X = 1;
const MAX_X = 17;
const MIN_Y = 3;
const MAX_Y = 17;
const MODES = ["Classic", "Obstacle", "Speedrun"];
const THEMES = [
    { name: "Garden", grass: "#83bd47", dark: "#4c7c34", snake: "#6d10d8", accent: "#ffe14a" },
    { name: "Candy", grass: "#f6a6d7", dark: "#a83f91", snake: "#2648c7", accent: "#fff176" },
    { name: "Ocean", grass: "#59c3d8", dark: "#17657d", snake: "#f15b5b", accent: "#fff1a8" },
    { name: "Moon", grass: "#7777a8", dark: "#35355f", snake: "#54e2b3", accent: "#fff" }
];
const POWERUPS = [
    { id: "shield", label: "S", color: "#4dd0e1", name: "Bubble shield!" },
    { id: "slow", label: "T", color: "#8bc34a", name: "Slow-mo!" },
    { id: "speed", label: "F", color: "#ff7043", name: "Turbo noodle!" },
    { id: "shrink", label: "s", color: "#ba68c8", name: "Tiny tail!" },
    { id: "ghost", label: "G", color: "#b0bec5", name: "Ghost mode!" }
];

const myCanvas = document.getElementById("myCanvas");
const ctx = myCanvas.getContext("2d");

const myBackground = new Image();
myBackground.src = "ground.png";

const foodPictures = ["carrot.png", "apple.svg", "orange.svg", "strawberry.svg", "grapes.svg"].map((src) => {
    const image = new Image();
    image.src = src;
    return image;
});

const snakeHead = new Image();
snakeHead.src = "snake-head.svg";

let snake_coord = [{
    x: 9 * BOX,
    y: 10 * BOX
}, {
    x: 8 * BOX,
    y: 10 * BOX
}, {
    x: 7 * BOX,
    y: 10 * BOX
}];
let dir = "right";
let score = 0;
let gameOver = false;
let gameWon = false;
let paused = false;
let myFood = foodPictures[0];
let food_coord;
let bonusFood = null;
let bonusExpiresAt = 0;
let particles = [];
let message = "Ready, hungry noodle?";
let messageUntil = Date.now() + 2200;
let game;
let gameSpeed = 100;
let bestScore = 0;
let modeIndex = 0;
let themeIndex = 0;
let soundEnabled = true;
let obstacles = [];
let powerup = null;
let powerupExpiresAt = 0;
let powerupTimers = {};
let combo = 0;
let comboExpiresAt = 0;
let lastFoodAt = 0;
let startedAt = Date.now();
let pausedAt = 0;
let totalFoods = 0;
let highCombo = 0;
let achievements = [];
let helpVisible = false;
let swipeStart = null;
let audioContext;

try {
    const savedSettings = JSON.parse(localStorage.getItem("snakeSettings") || "{}");
    modeIndex = Number.isInteger(savedSettings.modeIndex) ? savedSettings.modeIndex % MODES.length : 0;
    themeIndex = Number.isInteger(savedSettings.themeIndex) ? savedSettings.themeIndex % THEMES.length : 0;
    soundEnabled = savedSettings.soundEnabled !== false;
    achievements = JSON.parse(localStorage.getItem("snakeAchievements") || "[]");
    if (!Array.isArray(achievements)) achievements = [];
} catch (error) {
    console.warn("Game settings could not be loaded from browser storage.", error);
}

function saveSettings() {
    try {
        localStorage.setItem("snakeSettings", JSON.stringify({ modeIndex, themeIndex, soundEnabled }));
    } catch (error) {
        console.warn("Game settings could not be saved to browser storage.", error);
    }
}

function playSound(frequency = 440, duration = 0.08, type = "sine") {
    if (!soundEnabled) return;
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioContext = audioContext || new AudioContextClass();
        if (audioContext.state === "suspended") audioContext.resume();
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.08, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
        console.warn("Game sound could not be played.", error);
    }
}

function updateToolbar() {
    document.getElementById("difficultyButton").textContent = "Mode: " + MODES[modeIndex];
    document.getElementById("themeButton").textContent = "Theme: " + THEMES[themeIndex].name;
    document.getElementById("soundButton").textContent = "Sound: " + (soundEnabled ? "On" : "Off");
    document.getElementById("pauseButton").textContent = paused ? "Resume" : "Pause";
    document.body.style.backgroundColor = THEMES[themeIndex].dark;
}

function unlockAchievement(id, text) {
    if (achievements.includes(id)) return;
    achievements.push(id);
    try {
        localStorage.setItem("snakeAchievements", JSON.stringify(achievements));
    } catch (error) {
        console.warn("Achievement could not be saved.", error);
    }
    showMessage("Badge unlocked: " + text, 2400);
    playSound(880, 0.16, "triangle");
}

try {
    bestScore = Number(localStorage.getItem("snakeBestScore")) || 0;
} catch (error) {
    console.warn("Best score could not be loaded from browser storage.", error);
}

const sillyMessages = [
    "Nom nom, delicious!",
    "Five-second rule!",
    "That snack never stood a chance!",
    "A very sophisticated noodle.",
    "Carrot? I hardly know it!",
    "Snack attack!",
    "You are on a roll... a dinner roll!",
    "The tummy has spoken!"
];

function randomFoodCoord(excludedCoord) {
    const availableSpots = [];
    for (let x = MIN_X; x <= MAX_X; x++) {
        for (let y = MIN_Y; y <= MAX_Y; y++) {
            const spot = { x: x * BOX, y: y * BOX };
            const occupiedBySnake = snake_coord.some((segment) => segment.x === spot.x && segment.y === spot.y);
            const occupiedByFood = excludedCoord && excludedCoord.x === spot.x && excludedCoord.y === spot.y;
            const occupiedByPowerup = powerup && powerup.x === spot.x && powerup.y === spot.y;
            const occupiedByObstacle = obstacles.some((obstacle) => obstacle.x === spot.x && obstacle.y === spot.y);
            if (!occupiedBySnake && !occupiedByFood && !occupiedByPowerup && !occupiedByObstacle) {
                availableSpots.push(spot);
            }
        }
    }

    return availableSpots.length
        ? availableSpots[Math.floor(Math.random() * availableSpots.length)]
        : null;
}

function createObstacles() {
    obstacles = [];
    if (MODES[modeIndex] !== "Obstacle") return;
    const availableSpots = [];
    for (let x = MIN_X; x <= MAX_X; x++) {
        for (let y = MIN_Y; y <= MAX_Y; y++) {
            const spot = { x: x * BOX, y: y * BOX };
            if (!snake_coord.some((segment) => segment.x === spot.x && segment.y === spot.y)) {
                availableSpots.push(spot);
            }
        }
    }
    for (let i = availableSpots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [availableSpots[i], availableSpots[j]] = [availableSpots[j], availableSpots[i]];
    }
    obstacles = availableSpots.slice(0, 10);
}

function chooseMode() {
    modeIndex = (modeIndex + 1) % MODES.length;
    saveSettings();
    restartGame();
    showMessage(MODES[modeIndex] + " mode! Good luck!", 2200);
    updateToolbar();
}

function chooseTheme() {
    themeIndex = (themeIndex + 1) % THEMES.length;
    saveSettings();
    updateToolbar();
    drawGame();
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    saveSettings();
    updateToolbar();
    if (soundEnabled) playSound(660, 0.1);
}

function changeDirection(key) {
    key = key.length === 1 ? key.toLowerCase() : key;
    const directions = {
        ArrowUp: "up",
        w: "up",
        up: "up",
        ArrowDown: "down",
        s: "down",
        down: "down",
        ArrowLeft: "left",
        a: "left",
        left: "left",
        ArrowRight: "right",
        d: "right",
        right: "right"
    };
    const nextDirection = directions[key];
    const opposites = {
        up: "down",
        down: "up",
        left: "right",
        right: "left"
    };

    if (nextDirection && nextDirection !== opposites[dir]) {
        dir = nextDirection;
    }
}

function showMessage(text, duration = 1500) {
    message = text;
    messageUntil = Date.now() + duration;
}

function getElapsedTime() {
    const now = paused ? pausedAt : Date.now();
    return now - startedAt;
}

function saveBestScore() {
    if (score <= bestScore) return;
    bestScore = score;
    try {
        localStorage.setItem("snakeBestScore", String(bestScore));
    } catch (error) {
        console.warn("Best score could not be saved to browser storage.", error);
    }
}

function restartGame() {
    snake_coord = [
        { x: 9 * BOX, y: 10 * BOX },
        { x: 8 * BOX, y: 10 * BOX },
        { x: 7 * BOX, y: 10 * BOX }
    ];
    dir = "right";
    score = 0;
    gameOver = false;
    gameWon = false;
    paused = false;
    bonusFood = null;
    powerup = null;
    powerupTimers = {};
    combo = 0;
    totalFoods = 0;
    highCombo = 0;
    startedAt = Date.now();
    pausedAt = 0;
    particles = [];
    gameSpeed = modeIndex === 2 ? 80 : 100;
    createObstacles();
    food_coord = randomFoodCoord();
    myFood = foodPictures[Math.floor(Math.random() * foodPictures.length)];
    showMessage("New game! Go, hungry noodle!", 2000);
    clearInterval(game);
    game = setInterval(myGame, gameSpeed);
    updateToolbar();
    drawGame();
}

function togglePause() {
    if (gameOver) return;
    paused = !paused;
    if (paused) {
        pausedAt = Date.now();
    } else if (pausedAt) {
        startedAt += Date.now() - pausedAt;
        pausedAt = 0;
    }
    showMessage(paused ? "Snack break! Press Space to go." : "Back to the buffet!", 1800);
    updateToolbar();
    playSound(paused ? 260 : 520, 0.08);
    drawGame();
}

function makeConfetti(x, y) {
    const colors = ["#ff4f81", "#ffdf4d", "#58e5d1", "#ffffff", "#a96bff"];
    for (let i = 0; i < 18; i++) {
        particles.push({
            x: x + BOX / 2,
            y: y + BOX / 2,
            vx: (Math.random() - 0.5) * 5,
            vy: (Math.random() - 0.8) * 5,
            life: 22,
            color: colors[Math.floor(Math.random() * colors.length)]
        });
    }
}

document.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
    }
    if (event.key.toLowerCase() === "r") {
        restartGame();
        return;
    }
    if (event.code === "Space" && !gameOver) {
        event.preventDefault();
        togglePause();
        return;
    }
    if (event.key.toLowerCase() === "m") {
        toggleSound();
        return;
    }
    if (event.key.toLowerCase() === "t") {
        chooseTheme();
        return;
    }
    if (event.key.toLowerCase() === "h") {
        helpVisible = !helpVisible;
        drawGame();
        return;
    }
    if (event.key === "1" || event.key === "2" || event.key === "3") {
        modeIndex = Number(event.key) - 1;
        saveSettings();
        restartGame();
        return;
    }
    changeDirection(event.key);
});

document.getElementById("pauseButton").addEventListener("click", () => {
    togglePause();
});
document.getElementById("restartButton").addEventListener("click", restartGame);
document.getElementById("difficultyButton").addEventListener("click", chooseMode);
document.getElementById("themeButton").addEventListener("click", chooseTheme);
document.getElementById("soundButton").addEventListener("click", toggleSound);
document.querySelectorAll("[data-direction]").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        changeDirection(button.dataset.direction);
    });
});
myCanvas.addEventListener("pointerdown", (event) => {
    swipeStart = { x: event.clientX, y: event.clientY };
});
myCanvas.addEventListener("pointerup", (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) {
        changeDirection(Math.abs(dx) > Math.abs(dy)
            ? (dx > 0 ? "right" : "left")
            : (dy > 0 ? "down" : "up"));
    }
    swipeStart = null;
});

function drawSnake() {
    const theme = THEMES[themeIndex];
    for (let i = 1; i < snake_coord.length; i++) {
        ctx.fillStyle = i % 2 ? theme.snake : shadeColor(theme.snake, -18);
        ctx.beginPath();
        ctx.roundRect(snake_coord[i].x + 2, snake_coord[i].y + 2, BOX - 4, BOX - 4, 8);
        ctx.fill();
        if (snake_coord.length < 12 && i < snake_coord.length - 1) {
            ctx.fillStyle = "rgba(255,255,255,.55)";
            ctx.beginPath();
            ctx.arc(snake_coord[i].x + BOX / 2, snake_coord[i].y + BOX / 2, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const head = snake_coord[0];
    const rotations = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
    ctx.save();
    ctx.translate(head.x + BOX / 2, head.y + BOX / 2);
    ctx.rotate(rotations[dir]);
    if (snakeHead.complete && snakeHead.naturalWidth > 0) {
        ctx.drawImage(snakeHead, -BOX / 2, -BOX / 2, BOX, BOX);
    } else {
        ctx.fillStyle = theme.snake;
        ctx.fillRect(-BOX / 2, -BOX / 2, BOX, BOX);
    }
    ctx.restore();
}

function shadeColor(color, percent) {
    const number = parseInt(color.slice(1), 16);
    const amount = Math.round(2.55 * percent);
    const red = Math.max(0, Math.min(255, (number >> 16) + amount));
    const green = Math.max(0, Math.min(255, ((number >> 8) & 0xff) + amount));
    const blue = Math.max(0, Math.min(255, (number & 0xff) + amount));
    return "#" + (0x1000000 + (red << 16) + (green << 8) + blue).toString(16).slice(1);
}

function drawGame() {
    const theme = THEMES[themeIndex];
    if (myBackground.complete && myBackground.naturalWidth > 0) {
        ctx.drawImage(myBackground, 0, 0, myCanvas.width, myCanvas.height);
        ctx.fillStyle = theme.grass + "22";
        ctx.fillRect(0, 0, myCanvas.width, myCanvas.height);
    } else {
        ctx.fillStyle = theme.grass;
        ctx.fillRect(0, 0, myCanvas.width, myCanvas.height);
    }
    for (const obstacle of obstacles) {
        ctx.fillStyle = "#60452f";
        ctx.beginPath();
        ctx.roundRect(obstacle.x + 2, obstacle.y + 2, BOX - 4, BOX - 4, 7);
        ctx.fill();
        ctx.fillStyle = "#92704b";
        ctx.fillRect(obstacle.x + 9, obstacle.y + 8, 5, 5);
        ctx.fillRect(obstacle.x + 20, obstacle.y + 19, 6, 5);
    }
    if (food_coord && myFood.complete && myFood.naturalWidth > 0) {
        ctx.drawImage(myFood, food_coord.x, food_coord.y, BOX, BOX);
    }
    if (powerup) {
        ctx.save();
        ctx.shadowColor = powerup.type.color;
        ctx.shadowBlur = 14 + Math.sin(Date.now() / 100) * 5;
        ctx.fillStyle = powerup.type.color;
        ctx.beginPath();
        ctx.arc(powerup.x + BOX / 2, powerup.y + BOX / 2, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#fff";
        ctx.font = "bold 15px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(powerup.type.label, powerup.x + BOX / 2, powerup.y + BOX / 2 + 1);
        ctx.restore();
        ctx.textAlign = "start";
        ctx.textBaseline = "alphabetic";
    }
    if (bonusFood) {
        const pulse = 1 + Math.sin(Date.now() / 90) * 0.12;
        ctx.save();
        ctx.translate(bonusFood.x + BOX / 2, bonusFood.y + BOX / 2);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = "#ffcf33";
        ctx.strokeStyle = "#fff3a6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const radius = i % 2 === 0 ? 13 : 6;
            const angle = -Math.PI / 2 + i * Math.PI / 5;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    ctx.font = "bold 21px Georgia, serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("YUMS", 2 * BOX, 2 * BOX);
    ctx.fillStyle = theme.accent;
    ctx.fillText(String(score), 2 * BOX + ctx.measureText("YUMS ").width, 2 * BOX);
    ctx.fillStyle = "#d9f6b0";
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText("BEST " + bestScore, 13 * BOX, 2 * BOX);
    ctx.fillText("BADGES " + achievements.length, 13 * BOX, 2.6 * BOX);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText("LV " + (1 + Math.floor(score / 5)), 10 * BOX, 2 * BOX);
    ctx.fillText(MODES[modeIndex].toUpperCase(), 10 * BOX, 2.6 * BOX);
    if (MODES[modeIndex] === "Speedrun") {
        const remaining = Math.max(0, Math.ceil((90000 - getElapsedTime()) / 1000));
        ctx.fillStyle = remaining <= 15 ? "#ff7070" : "#fff";
        ctx.fillText("TIME " + remaining + "s", 14 * BOX, 2.6 * BOX);
    }
    if (combo > 1) {
        ctx.fillStyle = theme.accent;
        ctx.font = "bold 17px Georgia, serif";
        ctx.fillText("COMBO " + combo + "x", 2 * BOX, 2.7 * BOX);
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.fillRect(2 * BOX, 2.9 * BOX, 3 * BOX, 4);
        ctx.fillStyle = theme.accent;
        ctx.fillRect(2 * BOX, 2.9 * BOX, 3 * BOX * Math.max(0, comboExpiresAt - Date.now()) / 2600, 4);
    }
    const activePowerups = Object.keys(powerupTimers).filter((id) => powerupTimers[id] > Date.now());
    if (activePowerups.length) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 13px Georgia, serif";
        ctx.fillText("ACTIVE: " + activePowerups.map((id) => POWERUPS.find((item) => item.id === id)?.name || id).join(", "), 2 * BOX, 3.2 * BOX);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4ffd7";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText("ARROWS / WASD  |  SPACE: PAUSE  |  R: RESTART  |  T: THEME  M: SOUND", myCanvas.width / 2, myCanvas.height - 9);
    ctx.textAlign = "start";

    drawSnake();

    particles = particles.filter((particle) => particle.life > 0);
    for (const particle of particles) {
        ctx.globalAlpha = particle.life / 22;
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, 5, 5);
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.12;
        particle.life--;
    }
    ctx.globalAlpha = 1;

    if (message && Date.now() < messageUntil && !gameOver && !paused) {
        ctx.font = "bold 18px Georgia, serif";
        const bubbleWidth = Math.min(ctx.measureText(message).width + 28, myCanvas.width - 24);
        ctx.fillStyle = "rgba(42, 48, 34, 0.8)";
        ctx.beginPath();
        ctx.roundRect((myCanvas.width - bubbleWidth) / 2, 75, bubbleWidth, 34, 14);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff4a8";
        ctx.fillText(message, myCanvas.width / 2, 98, bubbleWidth - 16);
        ctx.textAlign = "start";
    }

    if (helpVisible && !gameOver && !paused) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
        ctx.fillRect(50, 140, myCanvas.width - 100, 340);
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff4a8";
        ctx.font = "bold 28px Georgia, serif";
        ctx.fillText("Noodle School", myCanvas.width / 2, 182);
        ctx.fillStyle = "#fff";
        ctx.font = "17px Georgia, serif";
        [
            "Eat snacks to grow and earn points.",
            "Gold stars are worth 3 points.",
            "Glowing letters are temporary power-ups.",
            "Obstacle mode adds garden rocks.",
            "Speedrun mode gives you 90 seconds.",
            "Grab food quickly to build a combo.",
            "Press 1, 2, or 3 to switch game modes.",
            "Press T for themes, M for sound, H to close."
        ].forEach((line, index) => ctx.fillText(line, myCanvas.width / 2, 220 + index * 31));
        ctx.textAlign = "start";
    }

    if (gameOver || paused) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(0, 0, myCanvas.width, myCanvas.height);
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 42px Georgia, serif";
        ctx.fillText(paused ? "PAUSED" : (gameWon ? "You Win!" : "Game Over"), myCanvas.width / 2, myCanvas.height / 2);
        ctx.font = "bold 20px Georgia, serif";
        ctx.fillText(paused ? "Press Space to resume" : (gameWon ? "You ate the whole garden!" : "The noodle tangled itself!"), myCanvas.width / 2, myCanvas.height / 2 + 38);
        ctx.font = "17px Georgia, serif";
        ctx.fillText("Press R to play again", myCanvas.width / 2, myCanvas.height / 2 + 70);
        if (gameOver) {
            ctx.font = "15px Georgia, serif";
            ctx.fillText("Snacks: " + totalFoods + "  ·  Best combo: " + highCombo + "x  ·  Time: " + Math.floor(getElapsedTime() / 1000) + "s", myCanvas.width / 2, myCanvas.height / 2 + 102);
        }
        ctx.textAlign = "start";
    }
    if (gameOver && score > 0) unlockAchievement("game-finished", "Noodle Survivor");
    document.getElementById("gameStatus").textContent =
        "Score " + score + ". Level " + (1 + Math.floor(score / 5)) + ". " + MODES[modeIndex] +
        " mode. " + (paused ? "Paused." : gameOver ? (gameWon ? "You won!" : "Game over.") : "Playing.");
}

function myGame() {
    if (!gameOver && !paused) {
        const now = Date.now();
        for (const id of Object.keys(powerupTimers)) {
            if (powerupTimers[id] <= now) delete powerupTimers[id];
        }
        if (bonusFood && Date.now() >= bonusExpiresAt) {
            bonusFood = null;
            showMessage("The golden snack got away!", 1300);
        }
        if (powerup && now >= powerupExpiresAt) {
            powerup = null;
            showMessage("Power-up faded away!", 1100);
        }
        if (!powerup && Math.random() < 0.002) {
            const spot = randomFoodCoord(food_coord);
            if (spot) {
                powerup = { ...spot, type: POWERUPS[Math.floor(Math.random() * POWERUPS.length)] };
                powerupExpiresAt = now + 6500;
            }
        }
        if (MODES[modeIndex] === "Speedrun" && getElapsedTime() >= 90000) {
            gameOver = true;
            gameWon = true;
            showMessage("Time's up! What a speedy noodle!", 5000);
            playSound(660, 0.3, "triangle");
        }
        const head = snake_coord[0];
        const nextHead = { x: head.x, y: head.y };
        if (dir === "right") nextHead.x += BOX;
        if (dir === "left") nextHead.x -= BOX;
        if (dir === "up") nextHead.y -= BOX;
        if (dir === "down") nextHead.y += BOX;

        if (nextHead.x > MAX_X * BOX) nextHead.x = MIN_X * BOX;
        if (nextHead.x < MIN_X * BOX) nextHead.x = MAX_X * BOX;
        if (nextHead.y > MAX_Y * BOX) nextHead.y = MIN_Y * BOX;
        if (nextHead.y < MIN_Y * BOX) nextHead.y = MAX_Y * BOX;

        const ateBonus = bonusFood && nextHead.x === bonusFood.x && nextHead.y === bonusFood.y;
        const ateFood = nextHead.x === food_coord.x && nextHead.y === food_coord.y;
        const atePowerup = powerup && nextHead.x === powerup.x && nextHead.y === powerup.y;
        const obstacleIndex = obstacles.findIndex((item) => item.x === nextHead.x && item.y === nextHead.y);
        const bodyToCheck = ateFood || ateBonus || atePowerup ? snake_coord : snake_coord.slice(0, -1);
        const hitSelf = !powerupTimers.ghost && bodyToCheck.some((segment) => segment.x === nextHead.x && segment.y === nextHead.y);
        if (hitSelf || obstacleIndex >= 0) {
            if (powerupTimers.shield) {
                delete powerupTimers.shield;
                powerupTimers.ghost = now + 1300;
                if (obstacleIndex >= 0) obstacles.splice(obstacleIndex, 1);
                showMessage("Shield saved your noodle!", 1800);
                playSound(520, 0.2, "sine");
            } else {
                gameOver = true;
                showMessage("Oof! A noodle knot!", 3500);
                playSound(150, 0.35, "sawtooth");
            }
        }
        if (!gameOver) {
            snake_coord.unshift(nextHead);
            if (atePowerup) {
                const picked = powerup.type;
                powerup = null;
                if (picked.id === "shrink") snake_coord.splice(Math.max(2, snake_coord.length - 4), 4);
                else powerupTimers[picked.id] = now + (picked.id === "shield" ? 15000 : 8000);
                showMessage(picked.name, 1800);
                makeConfetti(nextHead.x, nextHead.y);
                playSound(740, 0.14, "triangle");
            }
            if (ateFood || ateBonus) {
                if (now - lastFoodAt < 2600) combo++;
                else combo = 1;
                lastFoodAt = now;
                comboExpiresAt = now + 2600;
                highCombo = Math.max(highCombo, combo);
                totalFoods++;
                const points = ateBonus ? 3 : 1 + Math.floor(combo / 3);
                score += points;
                saveBestScore();
                makeConfetti(nextHead.x, nextHead.y);
                showMessage(ateBonus ? "JACKPOT! Three whole yums!" : (combo > 1 ? combo + "x snack combo! +" + points : sillyMessages[Math.floor(Math.random() * sillyMessages.length)]));
                playSound(ateBonus ? 900 : 520 + Math.min(combo, 8) * 55, 0.1, "triangle");
                if (ateBonus) bonusFood = null;
                if (ateFood) {
                    food_coord = randomFoodCoord(bonusFood);
                    myFood = foodPictures[Math.floor(Math.random() * foodPictures.length)];
                    if (Math.random() < 0.3 && food_coord) {
                        bonusFood = randomFoodCoord(food_coord);
                        bonusExpiresAt = Date.now() + 5000;
                    }
                }
                if (totalFoods === 1) unlockAchievement("first-snack", "First Snack");
                if (totalFoods === 10) unlockAchievement("snack-pro", "Snack Pro");
                if (highCombo >= 5) unlockAchievement("combo-master", "Combo Master");
            }
            if (!ateFood && !ateBonus && !atePowerup) snake_coord.pop();
            if (!food_coord) {
                gameOver = true;
                gameWon = true;
            }
        }
        if (combo && now > comboExpiresAt) combo = 0;
        const baseSpeed = (modeIndex === 2 ? 80 : 100) - Math.floor(score / 5) * 5;
        const nextSpeed = Math.max(45, Math.round(baseSpeed * (powerupTimers.slow ? 1.7 : 1) * (powerupTimers.speed ? 0.6 : 1)));
        if (nextSpeed !== gameSpeed && !gameOver) {
            gameSpeed = nextSpeed;
            clearInterval(game);
            game = setInterval(myGame, gameSpeed);
        }
    }

    drawGame();
}

createObstacles();
food_coord = randomFoodCoord();
myFood = foodPictures[Math.floor(Math.random() * foodPictures.length)];
gameSpeed = modeIndex === 2 ? 80 : 100;
updateToolbar();
drawGame();
game = setInterval(myGame, gameSpeed);
