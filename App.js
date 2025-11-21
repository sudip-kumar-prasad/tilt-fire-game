import React, { useState, useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import {
  View,
  StyleSheet,
  Dimensions,
  Text,
  TouchableWithoutFeedback,
  TouchableOpacity,
} from "react-native";
import { Accelerometer } from "expo-sensors";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");

const PLAYER_WIDTH = 50;
const PLAYER_HEIGHT = 50;
const BULLET_WIDTH = 10;
const BULLET_HEIGHT = 20;
const BLOCK_WIDTH = 48;
const BLOCK_HEIGHT = 64; // a bit taller for balloon shape
const STRING_EXTRA = 30; // extra container height for string

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const generateId = () => Date.now() + Math.random();

const BALLOON_COLORS = ["#FF4D4F", "#FF7A7A", "#FFB86B", "#FFD166", "#7BD389", "#7EC8E3", "#B39CFF"];

export default function App() {
  const [playerX, setPlayerX] = useState((screenWidth - PLAYER_WIDTH) / 2);


  const [gameState, setGameState] = useState({
    bullets: [],
    blocks: [],
    score: 0,
    gameOver: false,
  });

  const [showInstruction, setShowInstruction] = useState(true);
  const [instructionTimerId, setInstructionTimerId] = useState(null);

  const [spawnIntervalId, setSpawnIntervalId] = useState(null);

  useEffect(() => {
    Accelerometer.setUpdateInterval(100);
    const subscription = Accelerometer.addListener((data) => {
      setPlayerX((prevX) => {
        const sensitivity = -20;
        const next = prevX + data.x * sensitivity;
        return clamp(next, 0, screenWidth - PLAYER_WIDTH);
      });
    });

    return () => subscription && subscription.remove();
  }, []);

  // start spawning function uses setGameState functional update so it always sees latest state
  const startSpawning = () => {
    if (spawnIntervalId) {
      clearInterval(spawnIntervalId);
      setSpawnIntervalId(null);
    }
    const spawnIntervalMs = 1200;
    const id = setInterval(() => {
      setGameState((prev) => {
        if (prev.gameOver) return prev;
        const x = Math.random() * (screenWidth - BLOCK_WIDTH);
        const color = BALLOON_COLORS[Math.floor(Math.random() * BALLOON_COLORS.length)];
        const block = { id: generateId(), x, y: -BLOCK_HEIGHT, color };
        return { ...prev, blocks: [...prev.blocks, block] };
      });
    }, spawnIntervalMs);
    setSpawnIntervalId(id);
  };

  useEffect(() => {
    // initial spawn
    startSpawning();
    return () => {
      if (spawnIntervalId) {
        clearInterval(spawnIntervalId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount

  // instruction timer on mount
  useEffect(() => {
    if (instructionTimerId) clearTimeout(instructionTimerId);
    const id = setTimeout(() => {
      setShowInstruction(false);
      setInstructionTimerId(null);
    }, 2000);
    setInstructionTimerId(id);

    return () => {
      if (id) clearTimeout(id);
    };
  }, []); // run once

  // animation loop: compute next gameState from prev using functional updater
  useEffect(() => {
    const BULLET_SPEED = 3;
    const BLOCK_SPEED = 3;

    let animId = null;

    const isColliding = (bullet, block) => {
      const buLeft = bullet.x;
      const buRight = bullet.x + BULLET_WIDTH;
      const buTop = bullet.y;
      const buBottom = bullet.y + BULLET_HEIGHT;

      const blLeft = block.x;
      const blRight = block.x + BLOCK_WIDTH;
      const blTop = block.y;
      const blBottom = block.y + BLOCK_HEIGHT;

      return (
        buLeft < blRight &&
        buRight > blLeft &&
        buTop < blBottom &&
        buBottom > blTop
      );
    };

    const step = () => {
      setGameState((prev) => {
        // if game over, keep state as-is
        if (prev.gameOver) {
          return prev;
        }

        const movedBullets = prev.bullets.map((b) => ({ ...b, y: b.y - BULLET_SPEED }));
        const movedBlocks = prev.blocks.map((bl) => ({ ...bl, y: bl.y + BLOCK_SPEED }));

        const removeBulletIds = new Set();
        const removeBlockIds = new Set();

        for (let block of movedBlocks) {
          for (let bullet of movedBullets) {
            if (isColliding(bullet, block)) {
              removeBulletIds.add(bullet.id);
              removeBlockIds.add(block.id);
            }
          }
        }

        const poppedCount = removeBlockIds.size;
        const nextScore = prev.score + poppedCount;

        const nextBullets = movedBullets.filter(
          (b) => !removeBulletIds.has(b.id) && b.y + BULLET_HEIGHT > 0
        );

        const nextBlocks = movedBlocks.filter(
          (bl) => !removeBlockIds.has(bl.id) && bl.y < screenHeight + BLOCK_HEIGHT
        );

        // check bottom collision
        let nextGameOver = prev.gameOver;
        for (let bl of nextBlocks) {
          if (bl.y + BLOCK_HEIGHT + STRING_EXTRA >= screenHeight) {
            nextGameOver = true;
            break;
          }
        }

        return {
          bullets: nextBullets,
          blocks: nextBlocks,
          score: nextScore,
          gameOver: nextGameOver,
        };
      });

      // schedule next frame
      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, []);

  const handleBullet = () => {
    if (gameState.gameOver) return;
    const startX = playerX + (PLAYER_WIDTH - BULLET_WIDTH) / 2;
    const startY = screenHeight - PLAYER_HEIGHT - 20 - BULLET_HEIGHT;
    const bullet = { id: generateId(), x: startX, y: startY };
    setGameState((prev) => ({ ...prev, bullets: [...prev.bullets, bullet] }));
  };

  const handleRestart = () => {
    // reset game state
    setGameState({
      bullets: [],
      blocks: [],
      score: 0,
      gameOver: false,
    });

    // restart spawning
    startSpawning();

    // show instruction again for 2s
    setShowInstruction(true);
    if (instructionTimerId) clearTimeout(instructionTimerId);
    const id = setTimeout(() => {
      setShowInstruction(false);
      setInstructionTimerId(null);
    }, 2000);
    setInstructionTimerId(id);
  };

  return (
    <TouchableWithoutFeedback onPress={() => { if (!gameState.gameOver) handleBullet(); }}>
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={[styles.player, { left: playerX }]} />

        {/* score display */}
        <Text style={styles.score}>Score: {gameState.score}</Text>

        {gameState.blocks.map((bl) => (
          <View
            key={bl.id}
            style={[
              styles.balloonContainer,
              { left: bl.x, top: bl.y }
            ]}
          >
            <View style={[styles.balloonBody, { backgroundColor: bl.color }]}>
              <View style={styles.balloonHighlight} />
            </View>
            <View style={[styles.balloonKnot, { backgroundColor: bl.color }]} />
            <View style={styles.balloonString} />
          </View>
        ))}

        {gameState.bullets.map((b) => (
          <View key={b.id} style={[styles.bullet, { left: b.x, top: b.y }]} />
        ))}

        {showInstruction && (
          <Text style={styles.instruction}>Tilt your phone to move — tap to shoot</Text>
        )}

        {gameState.gameOver && (
          <View style={styles.overlay}>
            <Text style={styles.gameOverText}>Game Over</Text>
            <Text style={styles.gameOverSub}>Score: {gameState.score}</Text>
            <TouchableOpacity onPress={handleRestart} style={styles.restartButton}>
              <Text style={styles.restartText}>Restart</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 60,
  },
  player: {
    position: "absolute",
    bottom: 20,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    backgroundColor: "#FFF",
    borderWidth: 2,
    borderColor: "#000",
  },
  instruction: {
    position: "absolute",
    top: screenHeight / 2 - 20,
    left: 0,
    right: 0,
    textAlign: "center",
    color: "#fff",
    fontFamily: "Courier",
    fontSize: 16,
  },
  score: {
    position: "absolute",
    left: 12,
    top: 30,
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "Courier",
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    overflow: "hidden",
    // subtle drop shadow for legibility
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 4,
  },
  bullet: {
    position: "absolute",
    width: BULLET_WIDTH,
    height: BULLET_HEIGHT,
    backgroundColor: "#FFD700",
    borderWidth: 1,
    borderColor: "#B8860B",
    borderRadius: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 5,
  },

  // balloon container (absolute positioned)
  balloonContainer: {
    position: "absolute",
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT + STRING_EXTRA, // extra for string
    alignItems: "center",
  },

  // main balloon oval
  balloonBody: {
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
    borderRadius: BLOCK_WIDTH,
    borderWidth: 2,
    borderColor: "rgba(0,0,0,0.15)",
    justifyContent: "flex-start",
    alignItems: "flex-start",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 6,
  },

  // small shiny highlight to make it look glossy
  balloonHighlight: {
    position: "absolute",
    left: 8,
    top: 6,
    width: BLOCK_WIDTH * 0.36,
    height: BLOCK_HEIGHT * 0.2,
    backgroundColor: "rgba(255,255,255,0.6)",
    borderRadius: 20,
    transform: [{ rotate: "-20deg" }],
    opacity: 0.9,
  },

  // knot under the balloon
  balloonKnot: {
    position: "absolute",
    top: BLOCK_HEIGHT - 6,
    width: 12,
    height: 10,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    transform: [{ translateY: 2 }],
    zIndex: 2,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },

  // string hanging down
  balloonString: {
    position: "absolute",
    top: BLOCK_HEIGHT + 6,
    width: 2,
    height: 28,
    backgroundColor: "#ddd",
    opacity: 0.9,
    borderRadius: 1,
  },

  overlay: {
    position: "absolute",
    top: screenHeight / 2 - 80,
    left: 40,
    right: 40,
    backgroundColor: "rgba(0,0,0,0.85)",
    padding: 20,
    alignItems: "center",
    borderRadius: 8,
  },
  gameOverText: {
    color: "#FFF",
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 8,
  },
  gameOverSub: {
    color: "#FFF",
    fontSize: 18,
    marginBottom: 16,
  },
  restartButton: {
    backgroundColor: "#FFF",
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 6,
  },
  restartText: {
    color: "#000",
    fontWeight: "bold",
  },
});