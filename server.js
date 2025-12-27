const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ===== deterministic random by date seed =====
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seedStr) {
  const seed = xmur3(seedStr)();
  return mulberry32(seed);
}

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// KST date string (Asia/Seoul) => mỗi ngày theo giờ Hàn đổi 1 lần
function getKSTDateString() {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date()); // "YYYY-MM-DD"
}

function generateDaily(dateStr) {
  const rng = makeRng("RIDER_UI_" + dateStr);

  const baseRegion = { latitude: 37.285, longitude: 127.045 };
  const onlineBonus = randInt(rng, 700, 1200);

  const levels = ["보통", "많음", "매우 많음"];
  const areaNames = ["팔달구1", "팔달구2", "팔달구3", "영통구1", "영통구2", "장안구2", "수원시"];

  const markers = areaNames.slice(0, 6).map((name, i) => ({
    id: `m${dateStr}-${i + 1}`,
    title: name,
    sub: pick(rng, levels),
    bonus: `+${onlineBonus}원 추가`,
    lat: baseRegion.latitude + randInt(rng, -40, 40) / 1000,
    lng: baseRegion.longitude + randInt(rng, -40, 40) / 1000,
  }));

  const foodMarkers = Array.from({ length: 10 }).map((_, i) => ({
    id: `f${dateStr}-${i + 1}`,
    lat: baseRegion.latitude + randInt(rng, -35, 35) / 1000,
    lng: baseRegion.longitude + randInt(rng, -35, 35) / 1000,
  }));

  const missions = [
    { id: `1-${dateStr}`, left: `${randInt(rng, 50, 300)}\n남음`, tag: "협력사 미션", title: "200건 배달", time: "06:00~23:59 동안", reward: "3만원" },
    { id: `2-${dateStr}`, left: `${randInt(rng, 50, 300)}\n남음`, tag: "협력사 미션", title: "300건 배달", time: "06:00~23:59 동안", reward: "5만원" },
    { id: `3-${dateStr}`, left: `${randInt(rng, 50, 300)}\n남음`, tag: "협력사 미션", title: "400건 배달", time: "06:00~23:59 동안", reward: "6만원" },
    { id: `4-${dateStr}`, left: "곧\n시작", tag: "협력사 미션", title: `${randInt(rng, 10, 50)}건 배달`, time: "16:55~19:59 / 20:00~23:59 / 00:00~...", reward: "1만5천원" },
  ];

  const indices = {
    acceptanceRate: randInt(rng, 70, 99),
    completionRate: randInt(rng, 70, 99),
    customerScore: randInt(rng, 70, 99),
    totalDeliveries: randInt(rng, 0, 200),
  };

  return {
    date: dateStr,
    onlineBonus,
    region: { ...baseRegion, latitudeDelta: 0.08, longitudeDelta: 0.08 },
    markers,
    foodMarkers,
    missions,
    indices,
  };
}

// health check
app.get("/", (req, res) => res.send("OK"));

// GET /api/daily  (auto KST)
// GET /api/daily?date=YYYY-MM-DD (test)
app.get("/api/daily", (req, res) => {
  const date = req.query.date || getKSTDateString();
  res.json(generateDaily(date));
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`API running: http://localhost:${PORT}/api/daily`));

