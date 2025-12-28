const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ===== deterministic random =====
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

// ===== KST helpers =====
function getKSTDateString() {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date()); // YYYY-MM-DD
}

function getKSTHour() {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    hour12: false,
  });
  return Number(fmt.format(new Date()));
}

// ===== time slot rules (sáng / trưa / tối) =====
function getTimeSlotKST() {
  const h = getKSTHour();
  if (h >= 6 && h < 12) return "morning";   // 06:00-11:59
  if (h >= 12 && h < 18) return "afternoon"; // 12:00-17:59
  return "night"; // 18:00-05:59
}

function slotLabel(slot) {
  if (slot === "morning") return "아침";
  if (slot === "afternoon") return "점심";
  return "저녁";
}

// ===== zones (khu vực) =====
const ZONES = [
  { id: "paldal1", title: "팔달구1", lat: 37.265, lng: 127.015 },
  { id: "paldal2", title: "팔달구2", lat: 37.295, lng: 127.055 },
  { id: "paldal3", title: "팔달구3", lat: 37.287, lng: 127.037 },
  { id: "yeongtong2", title: "영통구2", lat: 37.271, lng: 127.055 },
  { id: "jangan2", title: "장안구2", lat: 37.245, lng: 127.035 },
  { id: "suwon", title: "수원시", lat: 37.285, lng: 127.045 },
];

function generate(slot, dateStr) {
  // seed thay đổi theo: ngày + slot
  const rng = makeRng(`RIDER_${dateStr}_${slot}`);

  const baseRegion = {
    latitude: 37.285,
    longitude: 127.045,
    latitudeDelta: 0.08,
    longitudeDelta: 0.08,
  };

  // bonus chung theo slot
  const baseBonus =
    slot === "morning" ? randInt(rng, 700, 1100) :
    slot === "afternoon" ? randInt(rng, 800, 1300) :
    randInt(rng, 900, 1500);

  // từng khu vực sẽ có bonus khác nhau + mức độ khác nhau
  const levels = ["보통", "많음", "매우 많음"];

  const markers = ZONES.map((z, i) => {
    // seed riêng cho từng zone → khác nhau theo khu vực
    const zrng = makeRng(`RIDER_${dateStr}_${slot}_${z.id}`);

    // “độ nóng” khu vực (0..100)
    const heat = randInt(zrng, 30, 100);

    const sub =
      heat >= 85 ? "매우 많음" :
      heat >= 65 ? "많음" :
      "보통";

    // bonus theo heat
    const bonus = baseBonus + Math.floor((heat - 50) * 10); // heat cao → bonus tăng

    return {
      id: `m_${dateStr}_${slot}_${z.id}`,
      title: z.title,
      sub,
      bonus: `+${Math.max(700, bonus)}원 추가`,
      lat: z.lat + randInt(zrng, -25, 25) / 1000,
      lng: z.lng + randInt(zrng, -25, 25) / 1000,
      heat,
    };
  });

  // food markers theo từng zone (đặt gần zone)
  const foodMarkers = markers.flatMap((m, idx) => {
    const frng = makeRng(`FOOD_${dateStr}_${slot}_${m.id}`);
    const count = randInt(frng, 1, 3); // mỗi khu 1-3 icon
    return Array.from({ length: count }).map((_, k) => ({
      id: `f_${dateStr}_${slot}_${idx}_${k}`,
      lat: m.lat + randInt(frng, -12, 12) / 1000,
      lng: m.lng + randInt(frng, -12, 12) / 1000,
    }));
  });

  // missions khác theo slot
  const missions = [
    {
      id: `1-${dateStr}-${slot}`,
      left: `${randInt(rng, 50, 300)}\n남음`,
      tag: "협력사 미션",
      title: slot === "night" ? "250건 배달" : "200건 배달",
      time: slot === "morning" ? "06:00~11:59 동안" : slot === "afternoon" ? "12:00~17:59 동안" : "18:00~23:59 동안",
      reward: slot === "night" ? "4만원" : "3만원",
    },
    {
      id: `2-${dateStr}-${slot}`,
      left: `${randInt(rng, 50, 300)}\n남음`,
      tag: "협력사 미션",
      title: "300건 배달",
      time: "06:00~23:59 동안",
      reward: "5만원",
    },
  ];

  const indices = {
    acceptanceRate: randInt(rng, 70, 99),
    completionRate: randInt(rng, 70, 99),
    customerScore: randInt(rng, 70, 99),
    totalDeliveries: randInt(rng, 0, 200),
  };

  return {
    date: dateStr,
    slot, // morning/afternoon/night
    slotLabel: slotLabel(slot),
    baseBonus,
    region: baseRegion,
    markers,
    foodMarkers,
    missions,
    indices,
    changeRule: "KST 기준: 06:00 / 12:00 / 18:00 에 값이 변경됩니다.",
  };
}

// routes
app.get("/", (req, res) => res.send("OK"));

/**
 * GET /api/daily
 * - 자동: 오늘(KST) + 현재 slot
 * GET /api/daily?slot=morning|afternoon|night
 * GET /api/daily?date=YYYY-MM-DD
 */
app.get("/api/daily", (req, res) => {
  const date = req.query.date || getKSTDateString();
  const slot = req.query.slot || getTimeSlotKST();
  res.json(generate(slot, date));
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`API running: http://localhost:${PORT}/api/daily`);
});
