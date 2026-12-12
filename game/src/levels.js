// levels.js — the five twilight gardens. Each level grows the maze, adds
// relics and wardens, tightens the oil, and shifts the dusk palette so the
// exit gate stays the brightest thing on screen at every depth.

export const LEVELS = [
  {
    name: "Garden of First Embers", cols: 15, rows: 11, relics: 2, wardens: 1,
    oilSeconds: 150, loopChance: 0.10, wardenSpeed: 1.55,
    sky: ["#3a2358", "#7a3b5e"], wall: "#4a2c5e", wallTop: "#8a5a7a",
    floor: "#3d2a5c", floorAlt: "#463366", accent: "#ffb35c",
  },
  {
    name: "Hedge of Amber Moths", cols: 19, rows: 13, relics: 3, wardens: 2,
    oilSeconds: 165, loopChance: 0.09, wardenSpeed: 1.75,
    sky: ["#2c2154", "#8a4a52"], wall: "#42305e", wallTop: "#9a6a72",
    floor: "#261c42", floorAlt: "#2d214c", accent: "#ffc46b",
  },
  {
    name: "Court of the Drowned Bell", cols: 23, rows: 15, relics: 3, wardens: 3,
    oilSeconds: 180, loopChance: 0.08, wardenSpeed: 1.95,
    sky: ["#1e2a54", "#6e4468"], wall: "#333a66", wallTop: "#7a7aa8",
    floor: "#1e2444", floorAlt: "#242b52", accent: "#ffd27a",
  },
  {
    name: "Vault of Violet Rain", cols: 27, rows: 17, relics: 4, wardens: 4,
    oilSeconds: 195, loopChance: 0.07, wardenSpeed: 2.15,
    sky: ["#241a4e", "#5e3a72"], wall: "#3a2a66", wallTop: "#8a6ab8",
    floor: "#211840", floorAlt: "#281e4c", accent: "#ffe08a",
  },
  {
    name: "The Last Lantern", cols: 31, rows: 19, relics: 5, wardens: 5,
    oilSeconds: 210, loopChance: 0.06, wardenSpeed: 2.35,
    sky: ["#180f3c", "#7a3450"], wall: "#2e2054", wallTop: "#a86a8a",
    floor: "#1a1236", floorAlt: "#201842", accent: "#fff0a0",
  },
];

export function levelConfig(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

export const RELIC_NAMES = ["Sun Relic", "Ember Sigil", "Dawn Shard", "Amber Heart", "First Light"];

export function parStepsFor(cols, rows, relics) {
  return Math.round((cols + rows) * (1.6 + relics * 0.55));
}

export function scoreForRun({ relics, steps, seconds, oilLeft, caught }) {
  const relicPoints = relics * 400;
  const speedPoints = Math.max(0, 900 - Math.round(seconds) * 3);
  const stepPoints = Math.max(0, 600 - steps * 2);
  const oilPoints = Math.round(Math.max(0, oilLeft) * 4);
  const penalty = caught * 250;
  return Math.max(0, relicPoints + speedPoints + stepPoints + oilPoints - penalty);
}
