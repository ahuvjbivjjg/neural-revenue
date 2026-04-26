// ============================================================
// NEURAL REVENUE OS v3.0 — FINAL COMPLETE SYSTEM
// Merged: Neural Sales OS + AI Revenue Machine v2
// Claude AI (Free) + File Storage + Gumroad + WhatsApp
// Self-Learning + Self-Evolving + Multi-Stream Revenue
// ============================================================

import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";
import fs from "fs";
import cors from "cors";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const {
  CLAUDE_API_KEY,
  WHATSAPP_TOKEN,
  PHONE_ID,
  VERIFY_TOKEN = "neural_2026",
  GUMROAD_BASIC  = "https://gumroad.com/l/basic",
  GUMROAD_PRO    = "https://gumroad.com/l/pro",
  GUMROAD_ULTRA  = "https://gumroad.com/l/ultra",
  PORT = 3000
} = process.env;

// ============================================================
// 1. FILE STORAGE — بدل Redis/PostgreSQL (مجاني 100%)
// ============================================================
const DB = "./db.json";

function readDB() {
  if (!fs.existsSync(DB)) return { leads: {}, evolution: { cycles: 0, conversions: 0, total: 0, revenue: 0, successMsgs: [], failMsgs: [] }, revenue: [] };
  try { return JSON.parse(fs.readFileSync(DB, "utf8")); }
  catch { return { leads: {}, evolution: { cycles: 0, conversions: 0, total: 0, revenue: 0, successMsgs: [], failMsgs: [] }, revenue: [] }; }
}

function writeDB(data) {
  fs.writeFileSync(DB, JSON.stringify(data, null, 2));
}

// ============================================================
// 2. DYNAMIC PROMPT — يتطور تلقائياً من كل محادثة
// ============================================================
const PROMPT = {
  base: `أنت خبير مبيعات متخصص في العيادات المصرية.
هدفك: تحويل أي محادثة لدفع خلال 5-7 رسائل.
القواعد:
- رد في 2-3 جمل فقط
- كل رسالة تنتهي بسؤال
- لا تذكر AI أبداً
- ركز على الفلوس اللي بتضيع مش التقنية
- لهجة: عامية مصرية بسيطة وواثقة`,
  learned: "",
  version: 1
};

// ============================================================
// 3. SCORING — تقييم الليد (من Neural Sales OS محسّن)
// ============================================================
function scoreMessage(text, history = []) {
  text = text.toLowerCase();
  let s = 40;

  // كلمات حارة جداً
  if (["سعر","بكام","ابدأ","نعم","عايز","اوك","yes","price","buy","start","how much"].some(w => text.includes(w))) s += 40;
  // كلمات دافئة
  else if (["مهتم","ممكن","فكرة","interested","maybe","tell me"].some(w => text.includes(w))) s += 20;
  // كلمات باردة
  if (["لأ","مش محتاج","لاحقاً","no","not interested"].some(w => text.includes(w))) s -= 20;

  // زيادة بناءً على عدد الرسائل (انخراط)
  s += Math.min(history.length * 3, 15);

  return Math.max(0, Math.min(100, s));
}

// ============================================================
// 4. PAYMENT LINK — Gumroad بدل Stripe (يعمل في مصر)
// ============================================================
function getPaymentLink(score, lang = "ar") {
  const pkg = score >= 90
    ? { name: "Ultra", price: "$1000", link: GUMROAD_ULTRA }
    : score >= 75
    ? { name: "Pro", price: "$300", link: GUMROAD_PRO }
    : { name: "Basic", price: "$100", link: GUMROAD_BASIC };

  return lang === "ar"
    ? `🔥 ممتاز يا دكتور!\n\nباقة ${pkg.name} — ${pkg.price}\n🔗 رابط الدفع الآمن:\n${pkg.link}\n\n✅ بعد الدفع نبدأ خلال 24 ساعة`
    : `🔥 Package ${pkg.name} — ${pkg.price}\n🔗 ${pkg.link}\n✅ Setup within 24h`;
}

// ============================================================
// 5. WHATSAPP SENDER
// ============================================================
async function sendWA(to, text) {
  if (!WHATSAPP_TOKEN || !PHONE_ID) {
    console.log(`[MOCK WA] → ${to.slice(0,8)}**: ${text.slice(0,60)}...`);
    return;
  }
  try {
    await fetch(`https://graph.facebook.com/v20.0/${PHONE_ID}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: to.replace(/\D/g, ""),
        type: "text",
        text: { body: text }
      })
    });
  } catch (e) { console.error("WA error:", e.message); }
}

// ============================================================
// 6. CLAUDE AI — مع ذاكرة محادثة كاملة
// ============================================================
async function askClaude(phone, userMessage) {
  const data = readDB();
  const lead = data.leads[phone] || { history: [], score: 40, firstContact: Date.now() };
  const lang = /[\u0600-\u06FF]/.test(userMessage) ? "ar" : "en";

  // بناء رسائل المحادثة
  const messages = [
    ...lead.history.slice(-8).map((h, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: h
    })),
    { role: "user", content: userMessage }
  ];

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001", // الأرخص والأسرع
        max_tokens: 250,
        system: PROMPT.base + PROMPT.learned,
        messages
      })
    });

    const json = await res.json();
    const reply = json.content?.[0]?.text || "يا دكتور، ممكن تبعت تاني؟";

    // تحديث تاريخ المحادثة
    lead.history.push(userMessage, reply);
    if (lead.history.length > 14) lead.history = lead.history.slice(-14);

    // تحديث Score
    lead.score = scoreMessage(userMessage, lead.history);
    lead.lastContact = Date.now();
    lead.lang = lang;
    lead.messageCount = (lead.messageCount || 0) + 1;

    data.leads[phone] = lead;
    data.evolution.total = (data.evolution.total || 0) + 1;
    writeDB(data);

    return { reply, score: lead.score, lang };
  } catch (e) {
    console.error("Claude error:", e.message);
    return { reply: "يا دكتور، فيه مشكلة بسيطة. ممكن ترسل تاني؟", score: 40, lang };
  }
}

// ============================================================
// 7. SELF-EVOLVING ENGINE — يتعلم من كل محادثة
// ============================================================
async function evolveIfNeeded() {
  const data = readDB();
  const ev = data.evolution;

  // كل 10 محادثات — طوّر البرومبت
  if (ev.total > 0 && ev.total % 10 === 0 && ev.successMsgs?.length >= 2) {
    console.log(`🧬 EVOLUTION CYCLE ${ev.cycles + 1}`);
    try {
      const examples = ev.successMsgs.slice(-3).join("\n---\n");
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": CLAUDE_API_KEY,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 200,
          messages: [{
            role: "user",
            content: `بناءً على هذه المحادثات الناجحة:\n${examples}\n\nاقترح 2 تحسينات قصيرة للبيع. نقطتان فقط.`
          }]
        })
      });
      const json = await res.json();
      const improvements = json.content?.[0]?.text || "";
      PROMPT.learned = `\nتحسينات مكتسبة: ${improvements}`;
      PROMPT.version++;
      ev.cycles++;
      writeDB(data);
      console.log(`✅ البرومبت تطور للإصدار ${PROMPT.version}`);
    } catch (e) { console.error("Evolution error:", e.message); }
  }
}

// ============================================================
// 8. CONTENT GENERATOR — مولّد المحتوى للفريلانس
// ============================================================
async function generateContent(type, topic, lang = "ar") {
  const prompts = {
    article: `اكتب مقال SEO احترافي ومفصل عن: ${topic}. ${lang === "ar" ? "باللغة العربية" : "in English"}. مع عنوان جذاب ومقدمة وثلاث نقاط رئيسية وخاتمة.`,
    social: `اكتب 3 منشورات سوشيال ميديا جذابة ومتنوعة عن: ${topic}. مع هاشتاجات وإيموجي مناسبة.`,
    email: `اكتب إيميل تسويقي احترافي عن: ${topic}. مع subject line جذاب وCTA قوي في النهاية.`,
    product: `اكتب وصف تسويقي مقنع ومفصل لمنتج: ${topic}. ركز على الفوائد والمزايا والقيمة.`,
    cv: `اكتب سيرة ذاتية احترافية وكاملة لمتخصص في: ${topic}. منظمة وجاهزة للإرسال.`,
    proposal: `اكتب عرض عمل فريلانس احترافي ومقنع لمشروع: ${topic}. مع تقديم الخبرات وخطة العمل والسعر.`,
    script: `اكتب سكريبت فيديو يوتيوب كامل ومشوق (دقيقتان) عن: ${topic}. مع hook قوي في البداية.`,
    ad: `اكتب نص إعلان مدفوع قصير وجذاب ومقنع جداً عن: ${topic}. مع CTA واضح.`,
  };

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 800,
        messages: [{ role: "user", content: prompts[type] || prompts.article }]
      })
    });
    const json = await res.json();
    return json.content?.[0]?.text || "حدث خطأ، حاول مرة أخرى";
  } catch (e) {
    return "حدث خطأ في الاتصال";
  }
}

// ============================================================
// ROUTES
// ============================================================

// ── Webhook Verify
app.get("/webhook", (req, res) => {
  if (req.query["hub.verify_token"] === VERIFY_TOKEN)
    return res.send(req.query["hub.challenge"]);
  res.sendStatus(403);
});

// ── Webhook Receive (من Neural Sales OS محسّن)
app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // رد سريع
  try {
    const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!msg?.text) return;

    const phone = msg.from;
    const text = msg.text.body;

    console.log(`📩 ${phone.slice(0,8)}**: ${text}`);

    const { reply, score, lang } = await askClaude(phone, text);
    await sendWA(phone, reply);

    // إذا Score عالي أو طلب السعر → ابعت رابط الدفع
    const wantsPay = ["نعم","عايز","بكام","ابدأ","سعر","yes","price","buy","start"].some(w => text.toLowerCase().includes(w));

    if (score > 80 || wantsPay) {
      await new Promise(r => setTimeout(r, 1500));
      await sendWA(phone, getPaymentLink(score, lang));

      // تسجيل محادثة ناجحة للتعلم
      const data = readDB();
      const lead = data.leads[phone];
      if (lead) {
        data.evolution.successMsgs = [...(data.evolution.successMsgs || []), lead.history.slice(-4).join(" | ")].slice(-10);
        writeDB(data);
      }
    }

    // تطور البرومبت إذا لزم
    await evolveIfNeeded();

  } catch (e) { console.error("Webhook error:", e.message); }
});

// ── إضافة ليد يدوياً
app.post("/lead", async (req, res) => {
  const { phone, name, type } = req.body;
  if (!phone) return res.status(400).json({ error: "phone required" });

  const msg = `السلام عليكم يا دكتور ${name || ""} 👋

بشتغل مع عيادات ${type || "أسنان وتجميل"} على نظام بيرد تلقائياً على واتساب ويحول الرسائل لحجوزات فعلية

هل تحب تجربة مجانية 3 أيام؟ 🎯`;

  await sendWA(phone, msg);

  const data = readDB();
  data.leads[phone] = { history: [], score: 50, firstContact: Date.now(), lastContact: Date.now(), name, type };
  writeDB(data);

  res.json({ status: "sent", phone });
});

// ── بث جماعي
app.post("/broadcast", async (req, res) => {
  const { phones, message } = req.body;
  if (!phones?.length) return res.status(400).json({ error: "phones required" });

  const msg = message || `السلام عليكم يا دكتور 👋\nعندنا نظام AI بيزود حجوزات العيادة تلقائياً\nتجربة مجانية 3 أيام — رد بـ "نعم" 🎯`;

  let sent = 0;
  for (const phone of phones) {
    await sendWA(phone, msg);
    const data = readDB();
    if (!data.leads[phone]) {
      data.leads[phone] = { history: [], score: 50, firstContact: Date.now(), lastContact: Date.now() };
      writeDB(data);
    }
    await new Promise(r => setTimeout(r, 1200));
    sent++;
  }
  res.json({ status: "done", sent, estimatedRevenue: `$${sent * 100}` });
});

// ── تسجيل دفع ناجح (بعد Gumroad)
app.post("/paid", async (req, res) => {
  const { phone, amount = 100 } = req.body;
  const data = readDB();

  if (data.leads[phone]) {
    data.leads[phone].paid = true;
    data.leads[phone].paidAt = Date.now();
    data.leads[phone].amount = amount;
  }

  data.evolution.conversions = (data.evolution.conversions || 0) + 1;
  data.evolution.revenue = (data.evolution.revenue || 0) + amount;

  data.revenue = data.revenue || [];
  data.revenue.push({ phone: phone.slice(0,8) + "****", amount, date: new Date().toISOString().split("T")[0], source: "whatsapp" });

  writeDB(data);

  await sendWA(phone, "✅ تم الدفع بنجاح! هنبدأ التركيب خلال 24 ساعة وهتواصل معاك 🙏");

  res.json({ status: "recorded", revenue: data.evolution.revenue });
});

// ── مولّد المحتوى للفريلانس
app.post("/content", async (req, res) => {
  const { type = "article", topic, lang = "ar" } = req.body;
  if (!topic) return res.status(400).json({ error: "topic required" });

  const content = await generateContent(type, topic, lang);
  res.json({ content, type, topic, readyToSell: true, suggestedPrice: { article: "$15", social: "$8", email: "$12", product: "$10", cv: "$20", proposal: "$15", script: "$25", ad: "$10" }[type] || "$15" });
});

// ── متابعة تلقائية
app.post("/followup", async (req, res) => {
  const data = readDB();
  const now = Date.now();
  let sent = 0;

  for (const [phone, lead] of Object.entries(data.leads)) {
    if (lead.paid || lead.converted) continue;
    const hours = (now - (lead.lastContact || now)) / 3600000;

    if (hours >= 24 && !lead.followedUp24h) {
      await sendWA(phone, "يا دكتور 👋 بس بتابع معاك — هل عندك أي سؤال عن السيستم؟");
      lead.followedUp24h = true;
      sent++;
    } else if (hours >= 72 && !lead.followedUp72h) {
      await sendWA(phone, `يا دكتور، آخر مرة كلمتنا 🙂\nكتير من العيادات بدأت وشافت نتايج في أول أسبوع\n${GUMROAD_BASIC}`);
      lead.followedUp72h = true;
      sent++;
    }

    await new Promise(r => setTimeout(r, 1000));
  }

  writeDB(data);
  res.json({ status: "done", followupsSent: sent });
});

// ── Dashboard (من Neural Sales OS محسّن)
app.get("/dashboard", (req, res) => {
  const data = readDB();
  const leads = Object.entries(data.leads);
  const total = leads.length;
  const paid = leads.filter(([, l]) => l.paid).length;
  const hot = leads.filter(([, l]) => l.score >= 80).length;
  const warm = leads.filter(([, l]) => l.score >= 60 && l.score < 80).length;
  const ev = data.evolution || {};

  res.json({
    title: "🧠 Neural Revenue OS v3.0",
    leads: { total, hot, warm, cold: total - hot - warm, paid },
    revenue: {
      total: `$${ev.revenue || 0}`,
      conversions: ev.conversions || 0,
      rate: total ? `${((paid / total) * 100).toFixed(1)}%` : "0%"
    },
    ai: {
      promptVersion: `v${PROMPT.version}`,
      learningCycles: ev.cycles || 0,
      totalConversations: ev.total || 0,
    },
    topLeads: leads
      .sort(([, a], [, b]) => b.score - a.score)
      .slice(0, 10)
      .map(([phone, l]) => ({
        phone: phone.slice(0, 8) + "****",
        score: l.score,
        status: l.paid ? "✅ دفع" : l.score >= 80 ? "🔥 حار" : l.score >= 60 ? "⚡ دافئ" : "❄️ بارد",
        messages: l.messageCount || 0
      })),
    recentRevenue: (data.revenue || []).slice(-5)
  });
});

// ── اختبار كامل
app.get("/test", async (req, res) => {
  const { reply, score } = await askClaude("test_" + Date.now(), "أنا دكتور أسنان عايز أعرف أكتر");
  res.json({
    status: "✅ Neural Revenue OS v3.0 شغال",
    testReply: reply,
    testScore: score,
    paymentLink: getPaymentLink(score, "ar"),
    promptVersion: PROMPT.version,
    features: [
      "✅ Claude AI (Haiku) — الأسرع والأرخص",
      "✅ File Storage (db.json) — بدون database",
      "✅ Gumroad — يعمل في مصر بدون Stripe",
      "✅ Self-Learning من كل محادثة",
      "✅ Self-Evolving برومبت تلقائي",
      "✅ Content Generator للفريلانس",
      "✅ Auto Followup للليدات الفاترة",
      "✅ Multi-Stream Revenue"
    ]
  });
});

app.get("/", (req, res) => res.json({
  name: "Neural Revenue OS v3.0",
  tagline: "يتعلم ويتطور ويكسب الدولار 💰",
  routes: {
    "GET  /test": "اختبار شامل",
    "GET  /dashboard": "لوحة تحكم كاملة",
    "POST /lead": "{ phone, name, type }",
    "POST /broadcast": "{ phones[], message? }",
    "POST /followup": "متابعة تلقائية",
    "POST /paid": "{ phone, amount } — تسجيل دفع",
    "POST /content": "{ type, topic, lang } — توليد محتوى",
    "POST /webhook": "WhatsApp incoming",
    "GET  /webhook": "WhatsApp verify"
  }
}));

// ============================================================
// START
// ============================================================
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════╗
║   🧠 NEURAL REVENUE OS v3.0               ║
║   Self-Learning + Multi-Stream + Storage  ║
╠═══════════════════════════════════════════╣
║ Port    : ${PORT}                              ║
║ Claude  : ${CLAUDE_API_KEY ? "✅ متصل" : "⚠️ Mock Mode"}                   ║
║ WhatsApp: ${WHATSAPP_TOKEN ? "✅ متصل" : "⚠️ Mock Mode"}                   ║
║ Storage : ✅ db.json (Persistent)         ║
║ Payment : ✅ Gumroad (Egypt Ready)        ║
╚═══════════════════════════════════════════╝
  `);
});
