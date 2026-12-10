import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.resolve(__dirname, "..", "live_feed.json");

const ALLOWED_BRANDS = [
  "Orange",
  "Blue Stella",
  "Kilo",
  "GreenTech",
  "RedTech",
  "Nova",
  "Vortex",
];

const ALLOWED_CATEGORIES = ["laptop", "desktop", "gpu"];

// Strict blocklist against real-world hardware brands & trademarks (EN + KO)
const FORBIDDEN_TRADEMARK_REGEX =
  /\b(apple|macbook|ipad|iphone|imac|samsung|galaxy|lg\s*gram|nvidia|geforce|rtx|gtx|amd|radeon|ryzen|intel|core\s*i[3579]|lenovo|thinkpad|ideapad|asus|rog|zenbook|vivobook|msi|dell|alienware|xps|hp|omen|pavilion|spectre|acer|predator|nitro|gigabyte|aorus|razer|sony|vaio|microsoft|surface|qualcomm|snapdragon|apple\s*silicon|m[1-4]\s*(pro|max|ultra))\b|(애플|맥북|아이패드|아이폰|아이맥|삼성|갤럭시|엘지\s*그램|엔비디아|지포스|인텔|코어\s*i[3579]|라이젠|라데온|레노버|씽크패드|아수스|에이수스|델|에일리언웨어|에이서|기가바이트|레이저|소니|바이오|마이크로소프트|서피스)/i;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function normalizeBrand(rawBrand) {
  if (typeof rawBrand !== "string") return null;
  const trimmed = rawBrand.trim().toLowerCase();
  return ALLOWED_BRANDS.find((b) => b.toLowerCase() === trimmed) ?? null;
}

function containsForbiddenTrademark(value) {
  if (typeof value === "string") {
    return FORBIDDEN_TRADEMARK_REGEX.test(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsForbiddenTrademark(item));
  }
  if (value && typeof value === "object") {
    return Object.values(value).some((v) => containsForbiddenTrademark(v));
  }
  return false;
}

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function sanitizeId(rawId, prefix, index) {
  const base =
    typeof rawId === "string"
      ? rawId
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]+/g, "_")
          .replace(/^_+|_+$/g, "")
      : "";
  if (!base) return `${prefix}_${index + 1}`;
  return base.startsWith(prefix) ? base : `${prefix}_${base}`;
}

function validateAndNormalizePayload(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Response JSON is not an object.");
  }
  if (containsForbiddenTrademark(raw)) {
    throw new Error("Real-world trademark detected in generated payload.");
  }
  if (!Array.isArray(raw.marketNews) || raw.marketNews.length < 3) {
    throw new Error("marketNews must contain 3 items.");
  }
  if (!Array.isArray(raw.specialEvents) || raw.specialEvents.length < 2) {
    throw new Error("specialEvents must contain 2 items.");
  }

  const marketNews = raw.marketNews.slice(0, 3).map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`marketNews[${idx}] is invalid.`);
    }
    const brand = normalizeBrand(item.brand);
    if (!brand) {
      throw new Error(`marketNews[${idx}] has unsupported brand: ${item.brand}`);
    }
    const category =
      typeof item.category === "string" &&
      ALLOWED_CATEGORIES.includes(item.category.trim().toLowerCase())
        ? item.category.trim().toLowerCase()
        : null;
    if (!category) {
      throw new Error(`marketNews[${idx}] has invalid category: ${item.category}`);
    }
    const requiredFields = ["titleKo", "titleEn", "descKo", "descEn"];
    for (const key of requiredFields) {
      if (!isNonEmptyString(item[key])) {
        throw new Error(`marketNews[${idx}] missing field: ${key}`);
      }
    }
    const multNum = Number(item.priceMultiplier);
    if (!Number.isFinite(multNum)) {
      throw new Error(`marketNews[${idx}] invalid priceMultiplier`);
    }
    const priceMultiplier = Number(clamp(multNum, 0.85, 1.2).toFixed(2));

    return {
      id: sanitizeId(item.id, "live_news", idx),
      brand,
      category,
      titleKo: item.titleKo.trim(),
      titleEn: item.titleEn.trim(),
      descKo: item.descKo.trim(),
      descEn: item.descEn.trim(),
      priceMultiplier,
    };
  });

  const specialEvents = raw.specialEvents.slice(0, 2).map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`specialEvents[${idx}] is invalid.`);
    }
    const brand = normalizeBrand(item.brand);
    if (!brand) {
      throw new Error(`specialEvents[${idx}] has unsupported brand: ${item.brand}`);
    }
    const requiredFields = [
      "tagKo",
      "tagEn",
      "titleKo",
      "titleEn",
      "bodyKo",
      "bodyEn",
      "choiceALabelKo",
      "choiceALabelEn",
      "choiceADescKo",
      "choiceADescEn",
      "choiceBLabelKo",
      "choiceBLabelEn",
      "choiceBDescKo",
      "choiceBDescEn",
    ];
    for (const key of requiredFields) {
      if (!isNonEmptyString(item[key])) {
        throw new Error(`specialEvents[${idx}] missing field: ${key}`);
      }
    }
    const multNum = Number(item.priceMultiplier);
    if (!Number.isFinite(multNum)) {
      throw new Error(`specialEvents[${idx}] invalid priceMultiplier`);
    }
    const priceMultiplier = Number(clamp(multNum, 0.85, 1.2).toFixed(2));
    const rawCash = Number(item.rewardCashKRW);
    const rewardCashKRW = Number.isFinite(rawCash)
      ? Math.round(clamp(rawCash, 15000, 90000) / 5000) * 5000
      : 40000;
    const rawRep = Number(item.rewardRepDelta);
    const rewardRepDelta = Number.isFinite(rawRep)
      ? Math.round(clamp(rawRep, 1, 4))
      : 2;

    return {
      id: sanitizeId(item.id, "live_event", idx),
      brand,
      tagKo: item.tagKo.trim(),
      tagEn: item.tagEn.trim(),
      titleKo: item.titleKo.trim(),
      titleEn: item.titleEn.trim(),
      bodyKo: item.bodyKo.trim(),
      bodyEn: item.bodyEn.trim(),
      priceMultiplier,
      choiceALabelKo: item.choiceALabelKo.trim(),
      choiceALabelEn: item.choiceALabelEn.trim(),
      choiceADescKo: item.choiceADescKo.trim(),
      choiceADescEn: item.choiceADescEn.trim(),
      choiceBLabelKo: item.choiceBLabelKo.trim(),
      choiceBLabelEn: item.choiceBLabelEn.trim(),
      choiceBDescKo: item.choiceBDescKo.trim(),
      choiceBDescEn: item.choiceBDescEn.trim(),
      rewardCashKRW,
      rewardRepDelta,
    };
  });

  return { marketNews, specialEvents };
}

function buildPrompt() {
  return `You are generating live daily market news and special events for a retro used-PC shop management game called "PC Dealer".
Generate fresh, creative, grounded bilingual (Korean "ko" and English "en") content in pure JSON.

STRICT RULES:
1. Allowed brands ONLY (exact spelling): "Orange", "Blue Stella", "Kilo", "GreenTech", "RedTech", "Nova", "Vortex".
2. NEVER mention any real-world company, product, chip, or trademark (NO Apple, MacBook, iPad, Samsung, Galaxy, LG, Nvidia, GeForce, RTX, AMD, Radeon, Ryzen, Intel, Core, Lenovo, ThinkPad, Asus, ROG, MSI, Dell, HP, Acer, Razer, Sony, Microsoft, Surface, or Korean equivalents).
3. "marketNews" must contain exactly 3 items with distinct parody brands. "category" must be one of "laptop", "desktop", "gpu". "priceMultiplier" must be a number between 0.85 and 1.20.
4. "specialEvents" must contain exactly 2 items. "priceMultiplier" must be between 0.85 and 1.20. "rewardCashKRW" must be between 20000 and 70000 (multiple of 5000). "rewardRepDelta" must be integer 1, 2, or 3.
5. Keep titles concise (under 36 chars) and descriptions/bodies concise (1-2 sentences).

Output JSON schema:
{
  "marketNews": [
    {
      "id": "live_news_slug",
      "brand": "Orange",
      "category": "laptop",
      "titleKo": "...",
      "titleEn": "...",
      "descKo": "...",
      "descEn": "...",
      "priceMultiplier": 1.08
    }
  ],
  "specialEvents": [
    {
      "id": "live_event_slug",
      "brand": "GreenTech",
      "tagKo": "라이브 특보 · 그린테크",
      "tagEn": "LIVE WIRE · GREENTECH",
      "titleKo": "...",
      "titleEn": "...",
      "bodyKo": "...",
      "bodyEn": "...",
      "priceMultiplier": 1.10,
      "choiceALabelKo": "...",
      "choiceALabelEn": "...",
      "choiceADescKo": "...",
      "choiceADescEn": "...",
      "choiceBLabelKo": "...",
      "choiceBLabelEn": "...",
      "choiceBDescKo": "...",
      "choiceBDescEn": "...",
      "rewardCashKRW": 45000,
      "rewardRepDelta": 2
    }
  ]
}`;
}

async function callGeminiModel(model, apiKey) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: buildPrompt() }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} from ${model}: ${errText.slice(0, 220)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!isNonEmptyString(text)) {
    throw new Error(`Empty candidate text from ${model}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const cleaned = text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    parsed = JSON.parse(cleaned);
  }

  return validateAndNormalizePayload(parsed);
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error("[generateLiveFeed] Error: GEMINI_API_KEY is not set. Existing live_feed.json preserved.");
    process.exit(1);
  }

  const rawChain = [
    process.env.GEMINI_MODEL?.trim(),
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
  ].filter(Boolean);
  const modelChain = [...new Set(rawChain)];

  let lastError = null;
  for (const model of modelChain) {
    try {
      console.log(`[generateLiveFeed] Requesting model: ${model}`);
      const validated = await callGeminiModel(model, apiKey);
      const output = {
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        generatorModel: model,
        marketNews: validated.marketNews,
        specialEvents: validated.specialEvents,
      };
      fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, "utf8");
      console.log(
        `[generateLiveFeed] Success via ${model}: wrote ${OUTPUT_PATH} (${validated.marketNews.length} news, ${validated.specialEvents.length} events)`
      );
      return;
    } catch (err) {
      lastError = err;
      console.warn(
        `[generateLiveFeed] Model ${model} failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  console.error(
    `[generateLiveFeed] All models failed. Existing live_feed.json preserved. Last error: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
  process.exit(1);
}

main();
