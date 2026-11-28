require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === "production";
const secret = process.env.SESSION_SECRET || "";
const adminUser = process.env.ADMIN_USERNAME || "Nadim";
const adminHash = process.env.ADMIN_PASSWORD_HASH || "";

if (production && secret.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters in production.");
}
if (!adminHash.startsWith("$2")) {
  console.warn("WARNING: Set ADMIN_PASSWORD_HASH in .env before enabling admin login.");
}
fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });
const db = new Database(path.join(__dirname, "data", "tournament.db"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS players (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL, phone TEXT NOT NULL, age INTEGER NOT NULL,
 area TEXT NOT NULL, team TEXT NOT NULL, jersey TEXT,
 position TEXT NOT NULL, payment_method TEXT NOT NULL,
 transaction_id TEXT NOT NULL UNIQUE, payment_status TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

app.use(helmet({ contentSecurityPolicy: {
  directives: {
    defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'"], imgSrc: ["'self'", "data:"], connectSrc: ["'self'"]
  }
}}));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
if (production) app.set("trust proxy", 1);
app.use(session({
  store: new SQLiteStore({ db: "sessions.db", dir: path.join(__dirname, "data") }),
  name: "ft26.sid",
  secret: secret || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: production, maxAge: 2 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const registrationLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const isAdmin = (req, res, next) => req.session && req.session.admin === true ? next() : res.status(401).json({ error: "অনুমতি নেই। আগে Admin Login করুন।" });
const clean = v => String(v ?? "").trim();

app.get("/api/config", (req, res) => res.json({
  fee: Number(process.env.REGISTRATION_FEE || 500),
  bkash: process.env.BKASH_NUMBER || "01816757246",
  nagad: process.env.NAGAD_NUMBER || "01816757246"
}));

app.post("/api/register", registrationLimiter, (req, res) => {
  const name=clean(req.body.name), phone=clean(req.body.phone), age=Number(req.body.age);
  const area=clean(req.body.area), team=clean(req.body.team), jersey=clean(req.body.jersey);
  const position=clean(req.body.position), method=clean(req.body.payment_method);
  const trx=clean(req.body.transaction_id).toUpperCase();
  if (!name || !/^[0-9+\-\s]{8,16}$/.test(phone) || !Number.isInteger(age) || age < 5 || age > 100 ||
      !area || !team || !["Goalkeeper","Defender","Midfielder","Forward"].includes(position) ||
      !["bKash","Nagad"].includes(method) || !/^[A-Z0-9-]{6,30}$/.test(trx)) {
    return res.status(400).json({ error: "তথ্যগুলো ঠিকভাবে পূরণ করুন। Transaction ID ৬-৩০ অক্ষরের হতে হবে।" });
  }
  try {
    const result = db.prepare(`INSERT INTO players
      (name,phone,age,area,team,jersey,position,payment_method,transaction_id)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(name,phone,age,area,team,jersey,position,method,trx);
    res.status(201).json({ ok: true, id: result.lastInsertRowid, message: "রেজিস্ট্রেশন জমা হয়েছে। পেমেন্ট যাচাই Pending আছে।" });
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return res.status(409).json({ error: "এই Transaction ID আগেই জমা হয়েছে।" });
    console.error(e); res.status(500).json({ error: "সার্ভারে সমস্যা হয়েছে। পরে চেষ্টা করুন।" });
  }
});

app.post("/api/admin/login", loginLimiter, async (req,res) => {
  const username=clean(req.body.username), password=String(req.body.password || "");
  if (!adminHash.startsWith("$2") || username !== adminUser || !(await bcrypt.compare(password, adminHash))) {
    return res.status(401).json({ error: "Username অথবা Password সঠিক নয়।" });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Login করা যায়নি।" });
    req.session.admin = true;
    res.json({ ok: true });
  });
});
app.post("/api/admin/logout", isAdmin, (req,res) => req.session.destroy(() => res.json({ok:true})));
app.get("/api/admin/me", (req,res) => res.json({ authenticated: req.session?.admin === true }));
app.get("/api/admin/players", isAdmin, (req,res) => {
  const rows = db.prepare("SELECT id,name,phone,age,area,team,jersey,position,payment_method,transaction_id,payment_status,created_at FROM players ORDER BY id DESC").all();
  const counts = db.prepare(`SELECT COUNT(*) total,
    SUM(payment_status='pending') pending,
    SUM(payment_status='approved') approved,
    SUM(payment_status='rejected') rejected FROM players`).get();
  res.json({ players: rows, counts });
});
app.patch("/api/admin/players/:id/status", isAdmin, (req,res) => {
  const status=clean(req.body.status);
  if (!["pending","approved","rejected"].includes(status)) return res.status(400).json({error:"অবৈধ status"});
  const result=db.prepare("UPDATE players SET payment_status=? WHERE id=?").run(status, Number(req.params.id));
  if (!result.changes) return res.status(404).json({error:"খেলোয়াড় পাওয়া যায়নি"});
  res.json({ok:true});
});
app.get("*", (req,res) => res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT, () => console.log(`Football Tournament 2026 running on port ${PORT}`));
