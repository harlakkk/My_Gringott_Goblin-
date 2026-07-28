import { useState, useEffect, useRef, useMemo } from "react";

/* ===========================================================
   YOUR GRINGOTT'S GOBLIN — full app (onboarding + homepage)
   Tokens: vault black #0b0a06, stone-900/800 panels,
   amber-600/700 brass, amber-300/yellow-300 torch glow,
   parchment amber-50/stone-200 text.
   Fonts: Cinzel Decorative (headings), EB Garamond (body),
   Special Elite (stamped ledger numerals).
=========================================================== */

const STORAGE_KEYS = {
  profile: "gringotts:profile",
  log: "gringotts:log",
  envelopes: "gringotts:envelopes",
  goals: "gringotts:goals",
  savedSoFar: "gringotts:savedSoFar",
  rolloverMonth: "gringotts:rolloverMonth",
  bankedMonth: "gringotts:bankedMonth",
  bankedAmount: "gringotts:bankedAmount",
};

const CATEGORIES = [
  { key: "food", label: "Food & Drink", color: "#c9962f", keywords: ["food", "eat", "meal", "butterbeer", "pub", "feast", "snack", "dinner", "lunch", "breakfast", "cauldron cake", "honeydukes", "groceries", "coffee", "tea", "restaurant", "takeaway", "sweets", "candy"] },
  { key: "transport", label: "Transport & Travel", color: "#4a7a9e", keywords: ["floo", "portkey", "broom", "travel", "apparition", "train", "knight bus", "bus", "taxi", "cab", "carriage", "flight", "fuel", "petrol", "parking", "toll", "uber", "commute"] },
  { key: "health", label: "Health & Potions", color: "#5a8a4a", keywords: ["potion", "healer", "medicine", "mungo", "remedy", "elixir", "doctor", "dentist", "pharmacy", "clinic", "gym"] },
  { key: "shopping", label: "Shopping & Attire", color: "#9e4a7a", keywords: ["robe", "wand", "shop", "diagon", "clothes", "clothing", "equipment", "cauldron", "quill", "shoes", "accessory"] },
  { key: "gadgets", label: "Gadgets & Devices", color: "#3a8a9e", keywords: ["gadget", "device", "phone", "laptop", "computer", "camera", "headphones", "charger", "enchanted mirror", "sneakoscope", "remembrall", "extendable ear", "two-way mirror", "omnioculars", "tech"] },
  { key: "entertainment", label: "Entertainment", color: "#a34a2a", keywords: ["quidditch", "game", "show", "movie", "cinema", "music", "concert", "entertainment", "bet", "gamble", "three broomsticks", "streaming", "book ticket"] },
  { key: "utilities", label: "Utilities & Post", color: "#7a6a4a", keywords: ["floo powder", "candle", "owl treat", "utility", "utilities", "electricity", "water bill", "gas bill", "firewood", "torch oil", "internet bill", "phone bill"] },
  { key: "education", label: "Education & Books", color: "#4a6a9e", keywords: ["book", "tuition", "class", "lesson", "textbook", "school", "course", "library fine", "owlery", "n.e.w.t", "o.w.l"] },
  { key: "gifts", label: "Gifts & Charity", color: "#9e6a4a", keywords: ["gift", "present", "donation", "charity", "wedding", "birthday", "christmas", "yule"] },
  { key: "other", label: "Miscellaneous", color: "#6b6355", keywords: [] },
];

function categoryOf(key) {
  return CATEGORIES.find((c) => c.key === key) || CATEGORIES[CATEGORIES.length - 1];
}
function autoCategorize(desc) {
  const d = (desc || "").toLowerCase();
  for (const c of CATEGORIES) {
    if (c.key === "other") continue;
    if (c.keywords.some((k) => d.includes(k))) return c.key;
  }
  return "other";
}
function uid() {
  return Math.random().toString(36).slice(2, 9);
}
function ymKey(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${dt.getMonth()}`;
}
function additionalTotalForMonth(log, ym) {
  return log.filter((e) => ymKey(e.date) === ym).reduce((a, e) => a + e.amount, 0);
}
function monthlyRemaining(profile, log, ym) {
  const income = profile.monthlyIncome || 0;
  const fixed = (profile.expenses || []).reduce((a, e) => a + e.amount, 0);
  const subs = (profile.subscriptions || []).reduce((a, s) => a + s.amount, 0);
  const additional = additionalTotalForMonth(log, ym);
  return income - fixed - subs - additional;
}
function spentByCategoryForMonth(log, ym) {
  const map = {};
  for (const c of CATEGORIES) map[c.key] = 0;
  for (const e of log || []) {
    if (ymKey(e.date) === ym) map[e.category] = (map[e.category] || 0) + e.amount;
  }
  return map;
}
function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((d - now) / 86400000);
}
function addOneMonth(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}
function fmtG(n) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
}
async function safeSet(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value), false);
    return true;
  } catch (e) {
    return false;
  }
}
async function safeGet(key) {
  try {
    const r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : null;
  } catch (e) {
    return null;
  }
}

/* ---------------- shared visual atoms ---------------- */
const inputStyle = {
  fontFamily: "'EB Garamond', serif",
  background: "rgba(10,8,4,0.55)",
  border: "1px solid #5c4a26",
  color: "#f3e6c2",
};

function BrassButton({ children, onClick, disabled, full, small }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${full ? "w-full" : ""} px-6 ${small ? "py-2" : "py-3"} rounded-sm font-semibold tracking-wide transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed`}
      style={{
        fontFamily: "'Cinzel Decorative', serif",
        fontSize: small ? "0.72rem" : "0.85rem",
        color: "#2a1c07",
        background: "linear-gradient(180deg, #f3d488 0%, #c9962f 45%, #a2731f 100%)",
        border: "1px solid #6b4c17",
        boxShadow: disabled ? "none" : "0 0 0 1px rgba(0,0,0,0.3), 0 3px 0 #6b4c17, 0 6px 14px rgba(251,191,36,0.25)",
      }}
    >
      {children}
    </button>
  );
}
function GhostButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="px-4 py-2 rounded-sm text-amber-200/80 hover:text-amber-100 border border-amber-800/50 hover:border-amber-600 transition-colors text-sm"
      style={{ fontFamily: "'EB Garamond', serif" }}
    >
      {children}
    </button>
  );
}
function CoinChip({ label, onClick, selected }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1.5 rounded-full text-xs border transition-colors"
      style={{
        fontFamily: "'EB Garamond', serif",
        background: selected ? "rgba(251,191,36,0.18)" : "rgba(0,0,0,0.25)",
        borderColor: selected ? "#d4a63a" : "#5c4a26",
        color: "#e9d9a8",
      }}
    >
      {label}
    </button>
  );
}
function FieldLabel({ children }) {
  return (
    <label className="block text-amber-300/80 text-xs uppercase tracking-widest mb-1.5" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
      {children}
    </label>
  );
}
function CategoryBadge({ catKey }) {
  const c = categoryOf(catKey);
  return (
    <span
      className="px-2 py-0.5 rounded-full text-[0.65rem] uppercase tracking-wide border"
      style={{ color: c.color, borderColor: c.color + "80", background: c.color + "18", fontFamily: "'EB Garamond', serif" }}
    >
      {c.label}
    </span>
  );
}
function ChamberHeading({ eyebrow, title }) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-800/60" />
      <div className="text-center px-2">
        <div className="text-amber-500/70 text-[0.65rem] uppercase tracking-[0.3em] mb-1" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
          {eyebrow}
        </div>
        <h2 className="text-2xl text-amber-200" style={{ fontFamily: "'Cinzel Decorative', serif", textShadow: "0 0 14px rgba(251,191,36,0.25)" }}>
          {title}
        </h2>
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-800/60" />
    </div>
  );
}
function Panel({ children, className = "" }) {
  return (
    <div
      className={`rounded-lg border p-6 sm:p-8 ${className}`}
      style={{
        background: "linear-gradient(180deg, rgba(30,26,18,0.9), rgba(18,15,10,0.92))",
        borderColor: "#4a3a1c",
        boxShadow: "0 0 0 1px rgba(0,0,0,0.4), 0 20px 50px rgba(0,0,0,0.5), inset 0 0 40px rgba(0,0,0,0.5)",
      }}
    >
      {children}
    </div>
  );
}
function GoblinPortrait() {
  return (
    <svg viewBox="0 0 220 220" className="w-full h-full">
      <defs>
        <radialGradient id="lg2" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sg2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7a8f52" />
          <stop offset="100%" stopColor="#57693a" />
        </linearGradient>
      </defs>
      <circle cx="110" cy="105" r="100" fill="url(#lg2)" />
      <circle cx="110" cy="110" r="98" fill="none" stroke="#92672c" strokeWidth="4" opacity="0.6" />
      <path d="M40 110 Q10 90 22 55 Q45 65 55 100 Z" fill="url(#sg2)" />
      <path d="M180 110 Q210 90 198 55 Q175 65 165 100 Z" fill="url(#sg2)" />
      <path d="M110 40 C150 40 168 75 165 112 C163 145 150 178 110 186 C70 178 57 145 55 112 C52 75 70 40 110 40 Z" fill="url(#sg2)" stroke="#3f4d28" strokeWidth="1.5" />
      <path d="M72 80 Q90 70 104 80" stroke="#2c351a" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M148 80 Q130 70 116 80" stroke="#2c351a" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="88" cy="98" rx="9" ry="6.5" fill="#1c2210" />
      <ellipse cx="132" cy="98" rx="9" ry="6.5" fill="#1c2210" />
      <circle cx="89" cy="98" r="3.4" fill="#f6cf5b" />
      <circle cx="131" cy="98" r="3.4" fill="#f6cf5b" />
      <circle cx="88" cy="98" r="13" fill="none" stroke="#c99a3f" strokeWidth="2.2" />
      <circle cx="132" cy="98" r="13" fill="none" stroke="#c99a3f" strokeWidth="2.2" />
      <path d="M101 98 L119 98" stroke="#c99a3f" strokeWidth="2.2" />
      <path d="M110 100 Q118 122 108 136 Q104 140 98 136" fill="none" stroke="#2c351a" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M86 156 Q110 165 134 156" fill="none" stroke="#2c351a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ===========================================================
   ONBOARDING
=========================================================== */
const STEPS = ["welcome", "name", "income", "expenses", "subscriptions", "summary"];
const EXPENSE_PRESETS = ["Vault Lodging (Rent)", "Owl Post & Deliveries", "Potion Ingredients", "Broom Maintenance", "Robes & Attire", "Floo Network Fees", "Familiar Upkeep"];
const SUB_PRESETS = [
  { name: "Daily Prophet Subscription", amount: 2 },
  { name: "Quidditch League Pass", amount: 5 },
  { name: "Broom Polish Club", amount: 3 },
  { name: "Potions Monthly", amount: 4 },
];

function VaultRail({ stepIndex }) {
  const pct = (stepIndex / (STEPS.length - 1)) * 100;
  return (
    <div className="w-full px-2 select-none">
      <div className="relative h-10">
        <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-stone-800 border border-amber-900/50" />
        <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-amber-700 to-amber-400 transition-all duration-700 ease-out" style={{ width: `${pct}%` }} />
        {STEPS.map((s, i) => (
          <div key={s} className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-all duration-500" style={{ left: `${(i / (STEPS.length - 1)) * 100}%`, width: 10, height: 10, backgroundColor: i <= stepIndex ? "#fbbf24" : "#3f3527", boxShadow: i <= stepIndex ? "0 0 8px 2px rgba(251,191,36,0.7)" : "none" }} />
        ))}
        <div className="absolute -top-3 -translate-x-1/2 transition-all duration-700 ease-out" style={{ left: `${pct}%` }}>
          <svg width="34" height="26" viewBox="0 0 34 26">
            <rect x="4" y="6" width="26" height="12" rx="2" fill="#8a5a22" stroke="#3d2b10" strokeWidth="1.5" />
            <rect x="6" y="8" width="22" height="7" rx="1" fill="#5c3c17" />
            <circle cx="10" cy="20" r="4" fill="#2b2416" stroke="#c99a3f" strokeWidth="1.2" />
            <circle cx="24" cy="20" r="4" fill="#2b2416" stroke="#c99a3f" strokeWidth="1.2" />
            <circle cx="10" cy="20" r="1.2" fill="#f6cf5b" />
            <circle cx="24" cy="20" r="1.2" fill="#f6cf5b" />
          </svg>
        </div>
      </div>
    </div>
  );
}
function GoblinSpeech({ children }) {
  return (
    <div
      className="relative rounded-md px-5 py-4 border"
      style={{ background: "linear-gradient(180deg, #efe0b8 0%, #e4d19f 100%)", borderColor: "#8a6a2c", boxShadow: "0 4px 18px rgba(0,0,0,0.45)", clipPath: "polygon(0% 4%, 2% 0%, 98% 1%, 100% 5%, 99% 96%, 96% 100%, 3% 99%, 1% 94%)" }}
    >
      <p className="text-stone-900 leading-snug" style={{ fontFamily: "'EB Garamond', serif", fontSize: "1.15rem" }}>
        {children}
      </p>
    </div>
  );
}

function ConfirmModal({ message, confirmLabel = "Confirm", cancelLabel = "Never mind", onConfirm, onCancel }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center px-4"
      style={{ background: "rgba(5,4,2,0.72)" }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-lg border p-6 rise-in"
        style={{
          background: "linear-gradient(180deg, rgba(30,26,18,0.98), rgba(15,12,8,0.98))",
          borderColor: "#8a6a2c",
          boxShadow: "0 0 0 1px rgba(0,0,0,0.4), 0 25px 60px rgba(0,0,0,0.7)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-4 items-start mb-5">
          <div className="w-14 h-14 shrink-0">
            <GoblinPortrait />
          </div>
          <GoblinSpeech>{message}</GoblinSpeech>
        </div>
        <div className="flex justify-end gap-3">
          <GhostButton onClick={onCancel}>{cancelLabel}</GhostButton>
          <BrassButton onClick={onConfirm} small>{confirmLabel}</BrassButton>
        </div>
      </div>
    </div>
  );
}

function OnboardingFlow({ onComplete }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [income, setIncome] = useState("");
  const [expenses, setExpenses] = useState([]);
  const [expName, setExpName] = useState("");
  const [expAmt, setExpAmt] = useState("");
  const [subs, setSubs] = useState([]);
  const [subName, setSubName] = useState("");
  const [subAmt, setSubAmt] = useState("");
  const [subDate, setSubDate] = useState("");
  const [saveState, setSaveState] = useState("idle");
  const nameInputRef = useRef(null);
  const stepKey = STEPS[step];

  useEffect(() => {
    if (stepKey === "name" && nameInputRef.current) nameInputRef.current.focus();
  }, [stepKey]);

  function goNext() {
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }
  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }
  function addExpense(n, a) {
    const amt = parseFloat(a);
    if (!n || !n.trim() || isNaN(amt) || amt <= 0) return;
    setExpenses((e) => [...e, { id: uid(), name: n.trim(), amount: amt }]);
    setExpName("");
    setExpAmt("");
  }
  function removeExpense(id) {
    setExpenses((e) => e.filter((x) => x.id !== id));
  }
  function addSub(n, a, d) {
    const amt = parseFloat(a);
    if (!n || !n.trim() || isNaN(amt) || amt <= 0) return;
    setSubs((s) => [...s, { id: uid(), name: n.trim(), amount: amt, renewal: d || "" }]);
    setSubName("");
    setSubAmt("");
    setSubDate("");
  }
  function removeSub(id) {
    setSubs((s) => s.filter((x) => x.id !== id));
  }

  const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
  const totalSubs = subs.reduce((a, s) => a + s.amount, 0);
  const netRemaining = (parseFloat(income) || 0) - totalExpenses - totalSubs;

  useEffect(() => {
    if (stepKey !== "summary") return;
    let cancelled = false;
    (async () => {
      setSaveState("saving");
      const profile = { name, monthlyIncome: parseFloat(income) || 0, expenses, subscriptions: subs, createdAt: new Date().toISOString() };
      const ok = await safeSet(STORAGE_KEYS.profile, profile);
      if (!cancelled) setSaveState(ok ? "saved" : "error");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey]);

  const canProceed = {
    welcome: true,
    name: name.trim().length > 0,
    income: parseFloat(income) > 0,
    expenses: true,
    subscriptions: true,
    summary: true,
  }[stepKey];

  function finish() {
    onComplete({ name, monthlyIncome: parseFloat(income) || 0, expenses, subscriptions: subs, createdAt: new Date().toISOString() });
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center relative overflow-hidden" style={{ background: "#0b0a06" }}>
      <GlobalStyle />
      <AmbientGlow />
      <div className="relative z-10 w-full max-w-2xl px-6 pt-8 pb-4 text-center rise-in">
        <div className="text-amber-400 text-xs tracking-[0.35em] uppercase mb-2" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
          Established below London · Vault Access Terminal
        </div>
        <h1 className="text-3xl sm:text-4xl text-amber-200" style={{ fontFamily: "'Cinzel Decorative', serif", textShadow: "0 0 18px rgba(251,191,36,0.35)" }}>
          Your Gringott's Goblin
        </h1>
      </div>

      {step > 0 && (
        <div className="relative z-10 w-full max-w-xl px-6 mb-2 rise-in">
          <VaultRail stepIndex={step} />
        </div>
      )}

      <div className="relative z-10 w-full max-w-2xl px-6 pb-16 flex-1 flex flex-col justify-center">
        <div key={stepKey} className="rise-in">
          <Panel>
            {stepKey === "welcome" && (
              <div className="flex flex-col items-center text-center gap-6 py-4">
                <div className="w-40 h-40">
                  <GoblinPortrait />
                </div>
                <p className="text-amber-100 text-lg max-w-md" style={{ fontFamily: "'EB Garamond', serif" }}>
                  "State your business. We open ledgers, weigh Galleons, and mind every Knut you owe — for the modern witch or wizard who'd rather not."
                </p>
                <p className="text-stone-400 text-sm max-w-sm" style={{ fontFamily: "'EB Garamond', serif" }}>
                  Two minutes below ground. Income, outgoings, and standing contracts — then your vault opens.
                </p>
                <BrassButton onClick={goNext}>Descend Into The Vault</BrassButton>
              </div>
            )}

            {stepKey === "name" && (
              <div className="flex flex-col gap-6">
                <div className="flex gap-4 items-start">
                  <div className="w-16 h-16 shrink-0">
                    <GoblinPortrait />
                  </div>
                  <GoblinSpeech>"Every ledger needs a name at the top. Who stands before the counter?"</GoblinSpeech>
                </div>
                <div>
                  <FieldLabel>Your name, witch or wizard</FieldLabel>
                  <input ref={nameInputRef} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && canProceed && goNext()} placeholder="e.g. Newt Scamander" className="w-full px-4 py-3 rounded-sm outline-none text-lg" style={inputStyle} />
                </div>
                <div className="flex justify-between pt-2">
                  <GhostButton onClick={goBack}>Back</GhostButton>
                  <BrassButton onClick={goNext} disabled={!canProceed}>Next</BrassButton>
                </div>
              </div>
            )}

            {stepKey === "income" && (
              <div className="flex flex-col gap-6">
                <div className="flex gap-4 items-start">
                  <div className="w-16 h-16 shrink-0">
                    <GoblinPortrait />
                  </div>
                  <GoblinSpeech>
                    {name ? `"Well then, ${name}, "` : '"Well then, "'}how many Galleons cross your palm each month? Count only what's certain to arrive.
                  </GoblinSpeech>
                </div>
                <div>
                  <FieldLabel>Monthly income (Galleons)</FieldLabel>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-400 text-lg" style={{ fontFamily: "'Special Elite', monospace" }}>⚜ G</span>
                    <input type="number" min="0" value={income} onChange={(e) => setIncome(e.target.value)} onKeyDown={(e) => e.key === "Enter" && canProceed && goNext()} placeholder="0" className="w-full pl-11 pr-4 py-3 rounded-sm outline-none text-lg" style={inputStyle} />
                  </div>
                  <p className="text-stone-500 text-xs mt-2" style={{ fontFamily: "'EB Garamond', serif" }}>1 Galleon = 17 Sickles = 493 Knuts — but we deal only in whole Galleons here.</p>
                </div>
                <div className="flex justify-between pt-2">
                  <GhostButton onClick={goBack}>Back</GhostButton>
                  <BrassButton onClick={goNext} disabled={!canProceed}>Next</BrassButton>
                </div>
              </div>
            )}

            {stepKey === "expenses" && (
              <div className="flex flex-col gap-5">
                <div className="flex gap-4 items-start">
                  <div className="w-16 h-16 shrink-0">
                    <GoblinPortrait />
                  </div>
                  <GoblinSpeech>"Now — what leaves your vault every month, like clockwork? Rent, robes, the lot. Name it, weigh it."</GoblinSpeech>
                </div>
                <div className="flex flex-wrap gap-2">
                  {EXPENSE_PRESETS.map((p) => (
                    <CoinChip key={p} label={p} onClick={() => setExpName(p)} selected={expName === p} />
                  ))}
                </div>
                <div className="flex gap-2 flex-col sm:flex-row">
                  <input value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="Expense name" className="flex-1 px-4 py-2.5 rounded-sm outline-none" style={inputStyle} />
                  <input type="number" min="0" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addExpense(expName, expAmt)} placeholder="Galleons" className="sm:w-32 px-4 py-2.5 rounded-sm outline-none" style={inputStyle} />
                  <button onClick={() => addExpense(expName, expAmt)} className="px-4 py-2.5 rounded-sm text-amber-200 border border-amber-700/60 hover:bg-amber-900/20 transition-colors" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.8rem" }}>+ Add</button>
                </div>
                {expenses.length > 0 && (
                  <div className="rounded-sm border border-stone-700 divide-y divide-stone-800 overflow-hidden">
                    {expenses.map((e) => (
                      <div key={e.id} className="flex justify-between items-center px-4 py-2.5 bg-black/20" style={{ fontFamily: "'EB Garamond', serif" }}>
                        <span className="text-amber-100">{e.name}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-amber-400" style={{ fontFamily: "'Special Elite', monospace" }}>{fmtG(e.amount)} G</span>
                          <button onClick={() => removeExpense(e.id)} className="text-stone-500 hover:text-red-400 text-sm" aria-label={`Remove ${e.name}`}>✕</button>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between items-center px-4 py-2.5 bg-amber-900/10" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.8rem" }}>
                      <span className="text-amber-300 uppercase tracking-wide">Total outflow</span>
                      <span className="text-amber-300">{fmtG(totalExpenses)} G / month</span>
                    </div>
                  </div>
                )}
                <div className="flex justify-between pt-2">
                  <GhostButton onClick={goBack}>Back</GhostButton>
                  <BrassButton onClick={goNext}>Next</BrassButton>
                </div>
              </div>
            )}

            {stepKey === "subscriptions" && (
              <div className="flex flex-col gap-5">
                <div className="flex gap-4 items-start">
                  <div className="w-16 h-16 shrink-0">
                    <GoblinPortrait />
                  </div>
                  <GoblinSpeech>"Standing contracts bind wizards too. Name them, weigh them, and mark when they come due — we'll watch the date for you."</GoblinSpeech>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUB_PRESETS.map((p) => (
                    <CoinChip key={p.name} label={`${p.name} · ${p.amount}G`} onClick={() => { setSubName(p.name); setSubAmt(String(p.amount)); }} selected={subName === p.name} />
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_150px_auto] gap-2">
                  <input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subscription name" className="px-4 py-2.5 rounded-sm outline-none" style={inputStyle} />
                  <input type="number" min="0" value={subAmt} onChange={(e) => setSubAmt(e.target.value)} placeholder="Galleons" className="px-4 py-2.5 rounded-sm outline-none" style={inputStyle} />
                  <input type="date" value={subDate} onChange={(e) => setSubDate(e.target.value)} className="px-3 py-2.5 rounded-sm outline-none" style={inputStyle} />
                  <button onClick={() => addSub(subName, subAmt, subDate)} className="px-4 py-2.5 rounded-sm text-amber-200 border border-amber-700/60 hover:bg-amber-900/20 transition-colors whitespace-nowrap" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.8rem" }}>+ Add</button>
                </div>
                {subs.length > 0 && (
                  <div className="rounded-sm border border-stone-700 divide-y divide-stone-800 overflow-hidden">
                    {subs.map((s) => (
                      <div key={s.id} className="flex justify-between items-center px-4 py-2.5 bg-black/20" style={{ fontFamily: "'EB Garamond', serif" }}>
                        <div className="flex flex-col">
                          <span className="text-amber-100">{s.name}</span>
                          {s.renewal && <span className="text-stone-500 text-xs">renews {new Date(s.renewal + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-amber-400" style={{ fontFamily: "'Special Elite', monospace" }}>{fmtG(s.amount)} G</span>
                          <button onClick={() => removeSub(s.id)} className="text-stone-500 hover:text-red-400 text-sm" aria-label={`Remove ${s.name}`}>✕</button>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between items-center px-4 py-2.5 bg-amber-900/10" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.8rem" }}>
                      <span className="text-amber-300 uppercase tracking-wide">Total contracts</span>
                      <span className="text-amber-300">{fmtG(totalSubs)} G / month</span>
                    </div>
                  </div>
                )}
                <div className="flex justify-between pt-2">
                  <GhostButton onClick={goBack}>Back</GhostButton>
                  <BrassButton onClick={goNext}>Seal The Ledger</BrassButton>
                </div>
              </div>
            )}

            {stepKey === "summary" && (
              <div className="flex flex-col gap-6">
                <div className="flex gap-4 items-start">
                  <div className="w-16 h-16 shrink-0">
                    <GoblinPortrait />
                  </div>
                  <GoblinSpeech>
                    {name ? `"Very good, ${name}. "` : '"Very good. "'}Your ledger is weighed and sealed. Mind your balance — the vault remembers everything.
                  </GoblinSpeech>
                </div>
                <div className="rounded-sm border p-5" style={{ borderColor: "#4a3a1c", background: "repeating-linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.15) 1px, transparent 1px, transparent 34px), linear-gradient(180deg, #efe0b8, #e4d19f)" }}>
                  <div className="text-stone-800 text-center text-xs uppercase tracking-[0.3em] mb-4 pb-3 border-b border-stone-500/40" style={{ fontFamily: "'Cinzel Decorative', serif" }}>Gringotts Ledger Receipt</div>
                  <div className="space-y-2" style={{ fontFamily: "'EB Garamond', serif" }}>
                    <div className="flex justify-between text-stone-800"><span>Vault holder</span><span className="font-semibold">{name || "—"}</span></div>
                    <div className="flex justify-between text-stone-800"><span>Monthly income</span><span style={{ fontFamily: "'Special Elite', monospace" }}>{fmtG(income)} G</span></div>
                    <div className="flex justify-between text-stone-800"><span>Fixed expenses ({expenses.length})</span><span style={{ fontFamily: "'Special Elite', monospace" }}>-{fmtG(totalExpenses)} G</span></div>
                    <div className="flex justify-between text-stone-800"><span>Subscriptions ({subs.length})</span><span style={{ fontFamily: "'Special Elite', monospace" }}>-{fmtG(totalSubs)} G</span></div>
                    <div className="border-t border-stone-500/40 pt-2 mt-2 flex justify-between text-stone-900 font-semibold text-lg">
                      <span>Remaining each month</span>
                      <span style={{ fontFamily: "'Special Elite', monospace", color: netRemaining < 0 ? "#7a1f1f" : "#3f5a2a" }}>{netRemaining < 0 ? "-" : ""}{fmtG(Math.abs(netRemaining))} G</span>
                    </div>
                  </div>
                </div>
                <div className="text-center text-xs" style={{ fontFamily: "'EB Garamond', serif" }}>
                  {saveState === "saving" && <span className="text-stone-500">Sealing your ledger into the vault…</span>}
                  {saveState === "saved" && <span className="text-amber-400">✓ Ledger sealed — your details are stored for the chambers ahead.</span>}
                  {saveState === "error" && <span className="text-red-400">The vault door jammed — your details are held only for this visit.</span>}
                </div>
                <div className="flex flex-col sm:flex-row justify-center gap-3 pt-1">
                  <GhostButton onClick={goBack}>Amend Details</GhostButton>
                  <BrassButton onClick={finish}>Enter Your Vault →</BrassButton>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>
      <div className="relative z-10 pb-6 text-stone-600 text-xs text-center" style={{ fontFamily: "'EB Garamond', serif" }}>
        Your Gringott's Goblin — Fortius Quo Fidelius
      </div>
    </div>
  );
}

/* ===========================================================
   HOMEPAGE — coin-pile dashboard + module chambers
=========================================================== */
const SECTIONS = [
  { id: "dashboard", label: "The Vault", icon: "◆" },
  { id: "logger", label: "Expense Logger", icon: "✎" },
  { id: "envelopes", label: "Budget Envelopes", icon: "▤" },
  { id: "goals", label: "Savings Goals", icon: "★" },
  { id: "subscriptions", label: "Subscriptions", icon: "⟲" },
  { id: "weekly", label: "Weekly Summary", icon: "✦" },
];

function LeftMenu() {
  function scrollTo(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  return (
    <div className="fixed left-0 top-0 h-full z-50 group">
      {/* invisible hover trigger strip */}
      <div className="w-6 h-full" />
      {/* peeking brass tab */}
      <div
        className="absolute left-0 top-1/2 -translate-y-1/2 w-2 h-24 rounded-r-full group-hover:opacity-0 transition-opacity duration-300"
        style={{ background: "linear-gradient(180deg,#c9962f,#7a5a1f)", boxShadow: "0 0 12px rgba(251,191,36,0.5)" }}
      />
      {/* menu panel */}
      <div
        className="absolute left-0 top-0 h-full w-64 -translate-x-[calc(100%-10px)] group-hover:translate-x-0 transition-transform duration-300 ease-out flex flex-col justify-center px-5 py-8"
        style={{
          background: "linear-gradient(180deg, rgba(20,17,11,0.97), rgba(11,10,6,0.98))",
          borderRight: "1px solid #4a3a1c",
          boxShadow: "8px 0 30px rgba(0,0,0,0.6)",
        }}
      >
        <div className="mb-6 pl-2">
          <div className="text-amber-500 text-[0.6rem] uppercase tracking-[0.3em]" style={{ fontFamily: "'Cinzel Decorative', serif" }}>Chambers</div>
          <div className="h-px w-full bg-amber-800/40 mt-2" />
        </div>
        <nav className="flex flex-col gap-1.5">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => scrollTo(s.id)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-sm text-left text-amber-100/80 hover:text-amber-200 hover:bg-amber-900/20 border border-transparent hover:border-amber-800/50 transition-colors"
              style={{ fontFamily: "'EB Garamond', serif", fontSize: "0.95rem" }}
            >
              <span className="text-amber-500 w-4 text-center">{s.icon}</span>
              {s.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

/* ---- coin pile visualization ---- */
function CoinPile({ remaining, income }) {
  const { coins, scale, isNegative } = useMemo(() => {
    const ratio = income > 0 ? remaining / income : remaining > 0 ? 1 : 0;
    const clamped = Math.max(-1, Math.min(2, ratio));
    const neg = remaining < 0;
    const sc = 0.8 + Math.max(0, clamped) * 0.35;
    const tierCount = neg ? 1 : Math.max(2, Math.min(6, Math.round(2 + clamped * 2)));
    const baseRow = tierCount + 2;
    const list = [];
    for (let i = 0; i < tierCount; i++) {
      const coinsInRow = Math.max(1, baseRow - i);
      const typeRoll = i / tierCount;
      const type = typeRoll > 0.7 ? "knut" : typeRoll > 0.4 ? "sickle" : "galleon";
      for (let j = 0; j < coinsInRow; j++) {
        const jitter = Math.sin(i * 12.9 + j * 7.7) * 3;
        list.push({ x: (j - (coinsInRow - 1) / 2) * 26 + jitter, y: -i * 15, type, key: `${i}-${j}` });
      }
    }
    return { coins: list, scale: sc, isNegative: neg };
  }, [remaining, income]);

  const coinFill = { galleon: "#e8b84b", sickle: "#c7cdd6", knut: "#a8703f" };
  const coinStroke = { galleon: "#8a651f", sickle: "#7c8492", knut: "#5f3d20" };
  const coinR = { galleon: 14, sickle: 11, knut: 8 };

  if (isNegative) {
    return (
      <div className="relative w-full flex flex-col items-center justify-center py-6">
        <svg viewBox="-100 -80 200 120" className="w-56 h-40 opacity-80">
          <ellipse cx="0" cy="30" rx="70" ry="14" fill="#1a1408" opacity="0.6" />
          <path d="M-55 20 L-45 -25 L-25 -15 L-10 -35 L10 -15 L25 -30 L45 -15 L55 20 Z" fill="#241d12" stroke="#5c1f1f" strokeWidth="2" />
          <path d="M-45 -25 L-38 -10 M25 -30 L18 -12" stroke="#7a1f1f" strokeWidth="1.5" opacity="0.7" />
          <circle cx="0" cy="-5" r="30" fill="none" stroke="#7a1f1f" strokeWidth="1" opacity="0.4" />
        </svg>
        <div className="pointer-events-none absolute w-40 h-40 rounded-full" style={{ background: "radial-gradient(circle, rgba(122,31,31,0.25) 0%, transparent 70%)" }} />
      </div>
    );
  }

  return (
    <div className="relative w-full flex items-center justify-center py-4" style={{ transform: `scale(${scale})` }}>
      <svg viewBox="-160 -110 320 150" className="w-72 h-44 sm:w-80 sm:h-48">
        <ellipse cx="0" cy="18" rx="105" ry="16" fill="#000" opacity="0.35" />
        {coins.map((c) => (
          <g key={c.key} transform={`translate(${c.x},${c.y})`}>
            <ellipse cx="0" cy="3" rx={coinR[c.type]} ry={coinR[c.type] * 0.72} fill="#000" opacity="0.25" />
            <ellipse cx="0" cy="0" rx={coinR[c.type]} ry={coinR[c.type] * 0.72} fill={coinFill[c.type]} stroke={coinStroke[c.type]} strokeWidth="1" />
            <ellipse cx={-coinR[c.type] * 0.25} cy={-coinR[c.type] * 0.2} rx={coinR[c.type] * 0.35} ry={coinR[c.type] * 0.18} fill="#fff" opacity="0.35" />
          </g>
        ))}
      </svg>
      <div className="pointer-events-none absolute w-72 h-44 rounded-full" style={{ background: "radial-gradient(circle, rgba(251,191,36,0.22) 0%, transparent 70%)" }} />
    </div>
  );
}

function MinecartBar({ ratio }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className="relative w-full select-none" style={{ height: 28 }}>
      <div className="absolute left-0 right-0 top-1/2 h-3 -translate-y-1/2 rounded-full bg-stone-800 border border-amber-900/50 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-amber-700 to-amber-400 transition-all duration-700 ease-out"
          style={{ width: `${pct}%`, boxShadow: "0 0 10px rgba(251,191,36,0.5)" }}
        />
      </div>
      <div className="absolute -top-2 -translate-x-1/2 transition-all duration-700 ease-out" style={{ left: `${pct}%` }}>
        <svg width="30" height="24" viewBox="0 0 34 26">
          <rect x="4" y="6" width="26" height="12" rx="2" fill="#8a5a22" stroke="#3d2b10" strokeWidth="1.5" />
          <rect x="6" y="8" width="22" height="7" rx="1" fill="#5c3c17" />
          <circle cx="10" cy="20" r="4" fill="#2b2416" stroke="#c99a3f" strokeWidth="1.2" />
          <circle cx="24" cy="20" r="4" fill="#2b2416" stroke="#c99a3f" strokeWidth="1.2" />
          <circle cx="10" cy="20" r="1.2" fill="#f6cf5b" />
          <circle cx="24" cy="20" r="1.2" fill="#f6cf5b" />
        </svg>
      </div>
    </div>
  );
}
function GlowNumber({ value, isNegative }) {
  return (
    <div
      className="text-6xl sm:text-7xl font-bold text-center glow-pulse"
      style={{
        fontFamily: "'Cinzel Decorative', serif",
        color: isNegative ? "#f87171" : "#fde68a",
        textShadow: isNegative ? "0 0 24px rgba(248,113,113,0.6), 0 0 60px rgba(248,113,113,0.3)" : "0 0 24px rgba(253,230,138,0.7), 0 0 60px rgba(251,191,36,0.35)",
      }}
    >
      {isNegative ? "-" : ""}{fmtG(Math.abs(value))}
    </div>
  );
}

/* ---- Goblin financial advisor ---- */
function GoblinAdvisor({ profile, log, envelopes, goals, remaining }) {
  const currentYm = ymKey(new Date());
  const spent = useMemo(() => spentByCategoryForMonth(log, currentYm), [log, currentYm]);

  const messages = useMemo(() => {
    const msgs = [];

    // Envelope limit warnings
    for (const c of CATEGORIES) {
      const allocated = (envelopes || {})[c.key] || 0;
      if (allocated <= 0) continue;
      const s = spent[c.key] || 0;
      const ratio = s / allocated;
      if (ratio >= 1) {
        msgs.push({
          id: `env-over-${c.key}`,
          tone: "urgent",
          text: `Your "${c.label}" box is overdrawn by ${fmtG(s - allocated)} G this month. Gringotts does not extend credit — best tighten up there.`,
        });
      } else if (ratio >= 0.8) {
        msgs.push({
          id: `env-warn-${c.key}`,
          tone: "warn",
          text: `A word of caution — "${c.label}" has ${fmtG(Math.max(0, allocated - s))} G left before the box runs dry this month. Spend it gently.`,
        });
      }
    }

    // Savings pledge warning
    const monthlyPledge = (goals || []).reduce((a, g) => a + (Number(g.monthly) || 0), 0);
    if (monthlyPledge > 0) {
      if (remaining < monthlyPledge) {
        msgs.push({
          id: "savings-under",
          tone: "urgent",
          text: `Your remaining ${fmtG(remaining)} G has already dipped below the ${fmtG(monthlyPledge)} G you've pledged to savings this month. Ease off spending, or those goals will slip further out.`,
        });
      } else if (remaining < monthlyPledge * 1.25) {
        msgs.push({
          id: "savings-close",
          tone: "warn",
          text: `Keep an eye on it — your ${fmtG(remaining)} G remaining is creeping close to the ${fmtG(monthlyPledge)} G owed to your savings goals this month.`,
        });
      }
    }

    if (msgs.length === 0) {
      msgs.push({
        id: "all-good",
        tone: "calm",
        text: `Steady as she goes, ${profile.name || "friend"}. No concerns from this ledger today — carry on.`,
      });
    }
    return msgs;
  }, [envelopes, spent, goals, remaining, profile.name]);

  const [idx, setIdx] = useState(0);
  useEffect(() => {
    setIdx(0);
  }, [messages.length]);
  useEffect(() => {
    if (messages.length <= 1) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % messages.length), 6500);
    return () => clearInterval(t);
  }, [messages.length]);

  const current = messages[idx];
  const dotColor = current.tone === "urgent" ? "#e05a5a" : current.tone === "warn" ? "#e0b84a" : "#6fae5a";

  return (
    <div className="w-full max-w-xl mt-12 flex gap-4 items-start text-left">
      <div className="w-14 h-14 shrink-0">
        <GoblinPortrait />
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-2 h-2 rounded-full glow-pulse" style={{ background: dotColor, boxShadow: `0 0 8px ${dotColor}` }} />
          <span className="text-amber-500/70 text-[0.65rem] uppercase tracking-[0.2em]" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
            Goblin Advisory
          </span>
        </div>
        <GoblinSpeech>{current.text}</GoblinSpeech>
        {messages.length > 1 && (
          <div className="flex gap-1.5 mt-2 justify-center">
            {messages.map((m, i) => (
              <span key={m.id} className="w-1.5 h-1.5 rounded-full transition-colors" style={{ background: i === idx ? "#fbbf24" : "#3f3527" }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardSection({ profile, log, bankedMonth, bankedAmount, envelopes, goals }) {
  const income = profile.monthlyIncome || 0;
  const totalExpenses = (profile.expenses || []).reduce((a, e) => a + e.amount, 0);
  const totalSubs = (profile.subscriptions || []).reduce((a, s) => a + s.amount, 0);
  const currentYm = ymKey(new Date());
  const totalAdditional = useMemo(() => additionalTotalForMonth(log || [], currentYm), [log, currentYm]);
  let remaining = income - totalExpenses - totalSubs - totalAdditional;
  const isBanked = bankedMonth === currentYm;
  if (isBanked) remaining -= bankedAmount || 0;
  const isNegative = remaining < 0;

  const whole = Math.floor(Math.abs(remaining));
  const frac = Math.abs(remaining) - whole;
  const sickles = Math.floor(frac * 17);
  const knuts = Math.round((frac * 17 - sickles) * 29);

  return (
    <section id="dashboard" className="min-h-screen w-full flex flex-col items-center justify-center px-6 pt-24 pb-16 relative">
      <div className="text-amber-500 text-xs uppercase tracking-[0.35em] mb-2" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
        {profile.name ? `${profile.name}'s Vault` : "Your Vault"}
      </div>
      <h1 className="text-2xl sm:text-3xl text-amber-100 mb-2" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
        {isNegative ? "The vault runs dry" : "Remaining This Month"}
      </h1>
      {isBanked && (
        <div className="text-amber-500/70 text-xs mb-2 -mt-1 text-center max-w-sm" style={{ fontFamily: "'EB Garamond', serif" }}>
          This month's remainder was sealed into the savings pool — the counter now tracks only what's happened since.
        </div>
      )}

      <CoinPile remaining={remaining} income={income} />

      <GlowNumber value={remaining} isNegative={isNegative} />
      <div className="text-amber-300/70 text-sm mb-2 -mt-1" style={{ fontFamily: "'EB Garamond', serif" }}>
        Galleons {!isNegative && `· ${sickles} Sickles · ${knuts} Knuts`}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-8 w-full max-w-2xl">
        {[
          { label: "Income", value: income, color: "#fde68a" },
          { label: "Expenses", value: -totalExpenses, color: "#f0a860" },
          { label: "Subscriptions", value: -totalSubs, color: "#e08a8a" },
          { label: "Additional Expenses", value: -totalAdditional, color: "#c97ad1", live: true },
        ].map((s) => (
          <div key={s.label} className="rounded-sm border border-stone-700 bg-black/25 px-3 py-3 text-center relative">
            {s.live && (
              <span className="absolute -top-2 -right-2 w-2.5 h-2.5 rounded-full glow-pulse" style={{ background: "#fbbf24", boxShadow: "0 0 8px rgba(251,191,36,0.9)" }} title="Updates live from the logger" />
            )}
            <div className="text-stone-500 text-[0.65rem] uppercase tracking-widest mb-1" style={{ fontFamily: "'Cinzel Decorative', serif" }}>{s.label}</div>
            <div style={{ fontFamily: "'Special Elite', monospace", color: s.color }}>{s.value < 0 ? "-" : ""}{fmtG(Math.abs(s.value))} G</div>
          </div>
        ))}
      </div>
      <div className="text-stone-600 text-[0.65rem] mt-3" style={{ fontFamily: "'EB Garamond', serif" }}>
        Additional Expenses reflects this month's ledger entries and updates the moment you log one.
      </div>

      <GoblinAdvisor profile={profile} log={log || []} envelopes={envelopes || {}} goals={goals || []} remaining={remaining} />

      <div className="mt-14 text-stone-600 text-xs flex flex-col items-center gap-1 animate-bounce-slow">
        <span style={{ fontFamily: "'EB Garamond', serif" }}>Hover the left edge for the chamber map, or scroll to descend</span>
        <span>▾</span>
      </div>
    </section>
  );
}

/* ---- Expense Logger ---- */
function LoggerSection({ log, setLog }) {
  const [desc, setDesc] = useState("");
  const [amt, setAmt] = useState("");
  const [category, setCategory] = useState("");
  const [categoryTouched, setCategoryTouched] = useState(false);

  // Offer a sensible suggestion as the wizard types, but never overrule
  // a category they've deliberately picked themselves.
  useEffect(() => {
    if (!categoryTouched) {
      setCategory(desc.trim() ? autoCategorize(desc) : "");
    }
  }, [desc, categoryTouched]);

  function selectCategory(key) {
    setCategory(key);
    setCategoryTouched(true);
  }

  function addEntry() {
    const amount = parseFloat(amt);
    if (!desc.trim() || isNaN(amount) || amount <= 0 || !category) return;
    const entry = { id: uid(), desc: desc.trim(), amount, category, date: new Date().toISOString() };
    const next = [entry, ...log];
    setLog(next);
    safeSet(STORAGE_KEYS.log, next);
    setDesc("");
    setAmt("");
    setCategory("");
    setCategoryTouched(false);
  }
  function removeEntry(id) {
    const next = log.filter((e) => e.id !== id);
    setLog(next);
    safeSet(STORAGE_KEYS.log, next);
  }

  const canLog = desc.trim().length > 0 && parseFloat(amt) > 0 && !!category;

  return (
    <section id="logger" className="min-h-screen w-full flex flex-col items-center px-6 py-20">
      <div className="w-full max-w-2xl">
        <ChamberHeading eyebrow="Chamber Two" title="Daily Expense Logger" />
        <Panel>
          <p className="text-stone-400 text-sm mb-4" style={{ fontFamily: "'EB Garamond', serif" }}>
            Speak the purchase, name its Galleons, and choose which deposit box it belongs to — the goblins keep their guesses to themselves now.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 mb-2">
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What did you buy? e.g. Butterbeer at the Three Broomsticks" className="flex-1 px-4 py-2.5 rounded-sm outline-none" style={inputStyle} onKeyDown={(e) => e.key === "Enter" && canLog && addEntry()} />
            <input type="number" min="0" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Galleons" className="sm:w-28 px-4 py-2.5 rounded-sm outline-none" style={inputStyle} onKeyDown={(e) => e.key === "Enter" && canLog && addEntry()} />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <select
              value={category}
              onChange={(e) => selectCategory(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-sm outline-none"
              style={{ ...inputStyle, color: category ? "#f3e6c2" : "#7a6d52" }}
            >
              <option value="" disabled>Choose a category…</option>
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key} style={{ background: "#1a1610", color: "#f3e6c2" }}>
                  {c.label}
                </option>
              ))}
            </select>
            <BrassButton onClick={addEntry} disabled={!canLog} small>Log It</BrassButton>
          </div>
          {category && (
            <div className="mb-4 -mt-2">
              <span className="text-stone-500 text-xs mr-2" style={{ fontFamily: "'EB Garamond', serif" }}>
                {categoryTouched ? "Filed under:" : "Suggested (tap to change):"}
              </span>
              <CategoryBadge catKey={category} />
            </div>
          )}
          {log.length === 0 ? (
            <p className="text-stone-600 text-sm italic" style={{ fontFamily: "'EB Garamond', serif" }}>No expenses logged yet. The ledger page is blank.</p>
          ) : (
            <div className="rounded-sm border border-stone-700 divide-y divide-stone-800 overflow-hidden max-h-96 overflow-y-auto">
              {log.map((e) => (
                <div key={e.id} className="flex justify-between items-center px-4 py-2.5 bg-black/20">
                  <div className="flex flex-col gap-1">
                    <span className="text-amber-100" style={{ fontFamily: "'EB Garamond', serif" }}>{e.desc}</span>
                    <div className="flex items-center gap-2">
                      <CategoryBadge catKey={e.category} />
                      <span className="text-stone-600 text-[0.65rem]">{new Date(e.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-amber-400" style={{ fontFamily: "'Special Elite', monospace" }}>{fmtG(e.amount)} G</span>
                    <button onClick={() => removeEntry(e.id)} className="text-stone-500 hover:text-red-400 text-sm">✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </section>
  );
}

/* ---- Budget Envelopes ---- */
function EnvelopesSection({ log, envelopes, setEnvelopes }) {
  const now = new Date();
  const spentByCategory = useMemo(() => {
    const map = {};
    for (const c of CATEGORIES) map[c.key] = 0;
    for (const e of log) {
      const d = new Date(e.date);
      if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
        map[e.category] = (map[e.category] || 0) + e.amount;
      }
    }
    return map;
  }, [log]);

  function updateAllocation(key, value) {
    const amt = parseFloat(value);
    const next = { ...envelopes, [key]: isNaN(amt) ? 0 : amt };
    setEnvelopes(next);
    safeSet(STORAGE_KEYS.envelopes, next);
  }

  return (
    <section id="envelopes" className="min-h-screen w-full flex flex-col items-center px-6 py-20">
      <div className="w-full max-w-3xl">
        <ChamberHeading eyebrow="Chamber Three" title="Budget Envelope Deposit Boxes" />
        <p className="text-stone-400 text-sm mb-6 text-center" style={{ fontFamily: "'EB Garamond', serif" }}>
          Set what each deposit box may hold this month. Watch the brass gauge as it drains.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          {CATEGORIES.map((c) => {
            const allocated = envelopes[c.key] || 0;
            const spent = spentByCategory[c.key] || 0;
            const ratio = allocated > 0 ? Math.min(1, spent / allocated) : 0;
            const over = allocated > 0 && spent > allocated;
            const gaugeColor = over ? "#c0504d" : ratio > 0.75 ? "#d1a13a" : "#5a8a4a";
            return (
              <Panel key={c.key} className="!p-5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-amber-100" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.9rem", color: c.color }}>{c.label}</span>
                  <input
                    type="number"
                    min="0"
                    value={envelopes[c.key] ?? ""}
                    onChange={(ev) => updateAllocation(c.key, ev.target.value)}
                    placeholder="Allocate"
                    className="w-24 px-2 py-1 rounded-sm text-right outline-none text-sm"
                    style={inputStyle}
                  />
                </div>
                <div className="h-4 rounded-full overflow-hidden border border-stone-700 bg-black/40">
                  <div className="h-full transition-all duration-500" style={{ width: `${ratio * 100}%`, background: gaugeColor, boxShadow: `0 0 10px ${gaugeColor}` }} />
                </div>
                <div className="flex justify-between mt-1.5 text-xs" style={{ fontFamily: "'EB Garamond', serif" }}>
                  <span className={over ? "text-red-400" : "text-stone-400"}>{fmtG(spent)} G spent</span>
                  <span className="text-stone-500">{allocated > 0 ? `${fmtG(Math.max(0, allocated - spent))} G left` : "no limit set"}</span>
                </div>
              </Panel>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---- Savings Goals ---- */
function GoalsSection({ goals, setGoals, savedSoFar, onBankNow }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("");
  const [monthly, setMonthly] = useState("");
  const [banking, setBanking] = useState(false);
  const [bankMsg, setBankMsg] = useState("");
  const [showBankConfirm, setShowBankConfirm] = useState(false);

  const totalTarget = goals.reduce((a, g) => a + g.target, 0);
  const poolRatio = totalTarget > 0 ? savedSoFar / totalTarget : 0;

  function requestBankNow() {
    setShowBankConfirm(true);
  }

  async function handleBankNow() {
    setShowBankConfirm(false);
    setBanking(true);
    const amount = await onBankNow();
    setBankMsg(amount >= 0 ? `Deposited ${fmtG(amount)} G to the pool. The vault reads zero for the rest of the month.` : `Ledger ran short by ${fmtG(Math.abs(amount))} G — nothing banked, but the counter is cleared.`);
    setBanking(false);
    setTimeout(() => setBankMsg(""), 4000);
  }

  function addGoal() {
    const t = parseFloat(target);
    const c = parseFloat(current) || 0;
    const m = parseFloat(monthly);
    if (!name.trim() || isNaN(t) || t <= 0 || isNaN(m) || m <= 0) return;
    const next = [...goals, { id: uid(), name: name.trim(), target: t, current: c, monthly: m }];
    setGoals(next);
    safeSet(STORAGE_KEYS.goals, next);
    setName(""); setTarget(""); setCurrent(""); setMonthly("");
  }
  function removeGoal(id) {
    const next = goals.filter((g) => g.id !== id);
    setGoals(next);
    safeSet(STORAGE_KEYS.goals, next);
  }
  function projectedDate(g) {
    if (g.current >= g.target) return "Reached!";
    const months = Math.ceil((g.target - g.current) / g.monthly);
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  return (
    <section id="goals" className="min-h-screen w-full flex flex-col items-center px-6 py-20">
      <div className="w-full max-w-2xl">
        <ChamberHeading eyebrow="Chamber Four" title="Savings Goal Tracker" />

        <Panel className="!p-5 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <div className="text-amber-500/80 text-[0.65rem] uppercase tracking-widest mb-1" style={{ fontFamily: "'Cinzel Decorative', serif" }}>Vault Savings Pool</div>
              <div className="text-3xl" style={{ fontFamily: "'Special Elite', monospace", color: "#fde68a" }}>{fmtG(savedSoFar || 0)} G</div>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-1">
              <BrassButton onClick={requestBankNow} disabled={banking} small>Bank This Month's Remainder</BrassButton>
              <span className="text-stone-600 text-[0.65rem]" style={{ fontFamily: "'EB Garamond', serif" }}>Happens automatically each month's end</span>
            </div>
          </div>
          <MinecartBar ratio={poolRatio} />
          <div className="flex justify-between mt-2 text-xs" style={{ fontFamily: "'EB Garamond', serif" }}>
            <span className="text-stone-400">{fmtG(savedSoFar || 0)} G saved</span>
            <span className="text-stone-500">{totalTarget > 0 ? `of ${fmtG(totalTarget)} G across all goals` : "set a goal below to track progress"}</span>
          </div>
          {bankMsg && (
            <div className="mt-3 text-amber-300 text-xs text-center" style={{ fontFamily: "'EB Garamond', serif" }}>{bankMsg}</div>
          )}
        </Panel>

        <Panel>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Goal (e.g. Firebolt)" className="col-span-2 sm:col-span-1 px-3 py-2.5 rounded-sm outline-none text-sm" style={inputStyle} />
            <input type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Target G" className="px-3 py-2.5 rounded-sm outline-none text-sm" style={inputStyle} />
            <input type="number" min="0" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Starting amount" className="px-3 py-2.5 rounded-sm outline-none text-sm" style={inputStyle} />
            <input type="number" min="0" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="Per month" className="px-3 py-2.5 rounded-sm outline-none text-sm" style={inputStyle} />
          </div>
          <div className="flex justify-end mb-6">
            <BrassButton onClick={addGoal} small>Add Goal</BrassButton>
          </div>

          {goals.length === 0 ? (
            <p className="text-stone-600 text-sm italic text-center" style={{ fontFamily: "'EB Garamond', serif" }}>No goals set. Name your ambition above.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {goals.map((g) => {
                const ratio = Math.min(1, g.current / g.target);
                return (
                  <div key={g.id} className="rounded-sm border border-stone-700 p-4 bg-black/20">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-amber-100" style={{ fontFamily: "'Cinzel Decorative', serif", fontSize: "0.9rem" }}>{g.name}</span>
                      <button onClick={() => removeGoal(g.id)} className="text-stone-500 hover:text-red-400 text-sm">✕</button>
                    </div>
                    <div className="h-3 rounded-full overflow-hidden border border-stone-700 bg-black/40 mb-2">
                      <div className="h-full bg-gradient-to-r from-amber-700 to-amber-400" style={{ width: `${ratio * 100}%`, boxShadow: "0 0 10px rgba(251,191,36,0.5)" }} />
                    </div>
                    <div className="flex justify-between text-xs" style={{ fontFamily: "'EB Garamond', serif" }}>
                      <span className="text-stone-400">{fmtG(g.current)} / {fmtG(g.target)} G</span>
                      <span className="text-amber-400">Projected: {projectedDate(g)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
      {showBankConfirm && (
        <ConfirmModal
          message={`"Certain, are we? Once the ledger is sealed, this month's remainder marches straight into the vault pool, and the counter above the door reads zero until you spend or earn again."`}
          confirmLabel="Seal It"
          cancelLabel="Wait, not yet"
          onConfirm={handleBankNow}
          onCancel={() => setShowBankConfirm(false)}
        />
      )}
    </section>
  );
}
function SubscriptionsSection({ profile }) {
  const subs = profile.subscriptions || [];

  return (
    <section id="subscriptions" className="min-h-screen w-full flex flex-col items-center px-6 py-20">
      <div className="w-full max-w-2xl">
        <ChamberHeading eyebrow="Chamber Five" title="Subscription Watch" />
        <Panel>
          {subs.length === 0 ? (
            <p className="text-stone-600 text-sm italic text-center" style={{ fontFamily: "'EB Garamond', serif" }}>No standing contracts on file. Add them during onboarding.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {subs.map((s) => {
                const days = daysUntil(s.renewal);
                const soon = days !== null && days >= 0 && days <= 7;
                return (
                  <div key={s.id} className={`flex justify-between items-center px-4 py-3 rounded-sm border ${soon ? "border-amber-500" : "border-stone-700"}`} style={{ background: soon ? "rgba(251,191,36,0.08)" : "rgba(0,0,0,0.2)" }}>
                    <div>
                      <div className="text-amber-100" style={{ fontFamily: "'EB Garamond', serif" }}>{s.name}</div>
                      {s.renewal && <div className="text-stone-500 text-xs">renews {new Date(s.renewal + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>}
                    </div>
                    <div className="flex items-center gap-3">
                      {soon && (
                        <span className="px-2 py-1 rounded-full text-[0.65rem] uppercase tracking-wide border border-amber-500 text-amber-300 glow-pulse" style={{ fontFamily: "'Cinzel Decorative', serif" }}>
                          Renews in {days}d
                        </span>
                      )}
                      <span className="text-amber-400" style={{ fontFamily: "'Special Elite', monospace" }}>{fmtG(s.amount)} G</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </section>
  );
}

/* ---- Howler renewal reminders ---- */
function Howler({ sub, isOpen, onToggle, onAction }) {
  return (
    <div className="relative">
      {isOpen && (
        <div
          className="absolute bottom-full right-0 mb-3 w-64 rounded-sm border p-4 rise-in"
          style={{ background: "linear-gradient(180deg, #efe0b8 0%, #e4d19f 100%)", borderColor: "#8a6a2c", boxShadow: "0 10px 30px rgba(0,0,0,0.55)" }}
        >
          <p className="text-stone-800 text-sm mb-3 leading-snug" style={{ fontFamily: "'EB Garamond', serif" }}>
            Has <span className="font-semibold">"{sub.name}"</span> been renewed, or shall the goblins cancel the contract?
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => onAction(sub, "cancel")}
              className="flex-1 px-2 py-2 rounded-sm text-xs uppercase tracking-wide border border-red-800/70 text-red-800 hover:bg-red-800/10 transition-colors"
              style={{ fontFamily: "'Cinzel Decorative', serif" }}
            >
              Cancel it
            </button>
            <button
              onClick={() => onAction(sub, "renew")}
              className="flex-1 px-2 py-2 rounded-sm text-xs uppercase tracking-wide border border-green-800/70 text-green-900 hover:bg-green-800/10 transition-colors"
              style={{ fontFamily: "'Cinzel Decorative', serif" }}
            >
              Renewed
            </button>
          </div>
        </div>
      )}
      <button
        onClick={onToggle}
        className="howler-shake w-44 sm:w-52 rounded-sm border-2 px-4 py-3 text-left"
        style={{
          background: "linear-gradient(160deg, #8a2323 0%, #4a0f0f 100%)",
          borderColor: "#2a0808",
          boxShadow: "0 0 22px rgba(200,40,40,0.55), 0 8px 20px rgba(0,0,0,0.5)",
        }}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-amber-200 text-[0.6rem] uppercase tracking-[0.2em]" style={{ fontFamily: "'Cinzel Decorative', serif" }}>Howler!</span>
        </div>
        <div className="text-red-50 text-sm leading-snug" style={{ fontFamily: "'EB Garamond', serif" }}>
          {sub.name} {sub.renewalDaysLabel}
        </div>
      </button>
    </div>
  );
}

function HowlerStack({ profile, onUpdateProfile }) {
  const [openId, setOpenId] = useState(null);

  const dueSubs = useMemo(() => {
    return (profile.subscriptions || [])
      .map((s) => ({ ...s, _days: daysUntil(s.renewal) }))
      .filter((s) => s._days !== null && s._days <= 2)
      .map((s) => ({
        ...s,
        renewalDaysLabel:
          s._days < 0 ? `renewal is ${Math.abs(s._days)}d overdue!` : s._days === 0 ? "renews today!" : `renews in ${s._days}d!`,
      }));
  }, [profile.subscriptions]);

  function handleAction(sub, action) {
    const subs = profile.subscriptions || [];
    let nextSubs;
    if (action === "renew") {
      nextSubs = subs.map((s) => (s.id === sub.id ? { ...s, renewal: addOneMonth(s.renewal) } : s));
    } else {
      nextSubs = subs.filter((s) => s.id !== sub.id);
    }
    onUpdateProfile({ ...profile, subscriptions: nextSubs });
    setOpenId(null);
  }

  if (dueSubs.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[90] flex flex-col-reverse gap-3 items-end">
      {dueSubs.map((s) => (
        <Howler
          key={s.id}
          sub={s}
          isOpen={openId === s.id}
          onToggle={() => setOpenId(openId === s.id ? null : s.id)}
          onAction={handleAction}
        />
      ))}
    </div>
  );
}


function WeeklySection({ log }) {
  const [copied, setCopied] = useState(false);
  const weekData = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const entries = log.filter((e) => new Date(e.date) >= start);
    const total = entries.reduce((a, e) => a + e.amount, 0);
    const byCat = {};
    for (const e of entries) byCat[e.category] = (byCat[e.category] || 0) + e.amount;
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    return { entries, total, topCategory: top ? top[0] : null, start, now };
  }, [log]);

  function copySummary() {
    const text = `Gringotts Weekly Summary\n${weekData.start.toLocaleDateString()} – ${weekData.now.toLocaleDateString()}\nSpent: ${fmtG(weekData.total)} Galleons\nTop category: ${weekData.topCategory ? categoryOf(weekData.topCategory).label : "—"}`;
    try {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      /* clipboard unavailable */
    }
  }

  return (
    <section id="weekly" className="min-h-screen w-full flex flex-col items-center justify-center px-6 py-20">
      <div className="w-full max-w-md">
        <ChamberHeading eyebrow="Chamber Six" title="Weekly Spending Card" />
        <div
          className="rounded-lg border p-6 relative"
          style={{ borderColor: "#8a6a2c", background: "linear-gradient(180deg, #efe0b8 0%, #e4d19f 100%)", boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }}
        >
          <div className="absolute -top-3 -right-3 w-10 h-10 rounded-full flex items-center justify-center text-[0.6rem]" style={{ background: "radial-gradient(circle,#c0504d,#7a1f1f)", color: "#f3e6c2", fontFamily: "'Cinzel Decorative', serif", boxShadow: "0 3px 8px rgba(0,0,0,0.4)" }}>
            GG
          </div>
          <div className="text-center text-stone-700 text-[0.65rem] uppercase tracking-[0.3em] mb-1" style={{ fontFamily: "'Cinzel Decorative', serif" }}>This Week's Ledger</div>
          <div className="text-center text-stone-500 text-xs mb-4" style={{ fontFamily: "'EB Garamond', serif" }}>
            {weekData.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – {weekData.now.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </div>
          <div className="text-center text-5xl font-bold mb-1" style={{ fontFamily: "'Cinzel Decorative', serif", color: "#5c3c17" }}>
            {fmtG(weekData.total)} G
          </div>
          <div className="text-center text-stone-600 text-sm mb-5" style={{ fontFamily: "'EB Garamond', serif" }}>spent across {weekData.entries.length} purchases</div>
          {weekData.topCategory && (
            <div className="text-center mb-5">
              <span className="text-stone-500 text-xs mr-2" style={{ fontFamily: "'EB Garamond', serif" }}>Top category:</span>
              <CategoryBadge catKey={weekData.topCategory} />
            </div>
          )}
          <div className="border-t border-stone-500/30 pt-4 flex justify-center">
            <BrassButton onClick={copySummary} small>{copied ? "Copied!" : "Copy Summary"}</BrassButton>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- shared style/glow bits ---------------- */
function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@400;700;900&family=EB+Garamond:ital,wght@0,400;0,600;1,400&family=Special+Elite&display=swap');
      @keyframes flicker { 0%,100%{opacity:1;} 8%{opacity:0.85;} 20%{opacity:1;} 35%{opacity:0.75;} 45%{opacity:1;} 60%{opacity:0.9;} 75%{opacity:1;} }
      .torch-flicker { animation: flicker 4.5s infinite ease-in-out; }
      .torch-flicker-delay { animation: flicker 5.5s infinite ease-in-out 1.2s; }
      @keyframes riseIn { from{opacity:0; transform:translateY(14px);} to{opacity:1; transform:translateY(0);} }
      .rise-in { animation: riseIn 0.5s ease-out; }
      @keyframes glowPulse { 0%,100%{ filter:brightness(1); } 50%{ filter:brightness(1.18); } }
      .glow-pulse { animation: glowPulse 2.4s infinite ease-in-out; }
      @keyframes bounceSlow { 0%,100%{ transform:translateY(0);} 50%{ transform:translateY(6px);} }
      .animate-bounce-slow { animation: bounceSlow 2.2s infinite ease-in-out; }
      @keyframes howlerShake { 0%,100%{ transform:rotate(-2deg); } 25%{ transform:rotate(2deg); } 50%{ transform:rotate(-1.5deg); } 75%{ transform:rotate(1.5deg); } }
      .howler-shake { animation: howlerShake 0.32s infinite; transform-origin: center; }
      .stone-texture {
        background-image:
          radial-gradient(circle at 20% 20%, rgba(255,255,255,0.02) 0, transparent 40%),
          radial-gradient(circle at 80% 60%, rgba(255,255,255,0.02) 0, transparent 40%),
          repeating-linear-gradient(0deg, rgba(0,0,0,0.25) 0px, rgba(0,0,0,0.25) 1px, transparent 1px, transparent 42px),
          repeating-linear-gradient(90deg, rgba(0,0,0,0.2) 0px, rgba(0,0,0,0.2) 1px, transparent 1px, transparent 64px);
      }
      ::-webkit-scrollbar { width: 10px; }
      ::-webkit-scrollbar-track { background: #0b0a06; }
      ::-webkit-scrollbar-thumb { background: #4a3a1c; border-radius: 6px; }
    `}</style>
  );
}
function AmbientGlow() {
  return (
    <>
      <div className="pointer-events-none fixed -top-10 left-8 w-72 h-72 rounded-full torch-flicker z-0" style={{ background: "radial-gradient(circle, rgba(251,191,36,0.18) 0%, transparent 70%)" }} />
      <div className="pointer-events-none fixed top-1/3 -right-16 w-96 h-96 rounded-full torch-flicker-delay z-0" style={{ background: "radial-gradient(circle, rgba(251,191,36,0.12) 0%, transparent 70%)" }} />
      <div className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-64 rounded-full torch-flicker z-0" style={{ background: "radial-gradient(circle, rgba(251,191,36,0.10) 0%, transparent 70%)" }} />
      <div className="pointer-events-none fixed inset-0 stone-texture opacity-60 z-0" />
    </>
  );
}

function HomePage({ profile, onUpdateProfile }) {
  const [log, setLog] = useState([]);
  const [envelopes, setEnvelopes] = useState({});
  const [goals, setGoals] = useState([]);
  const [savedSoFar, setSavedSoFar] = useState(0);
  const [bankedMonth, setBankedMonth] = useState(null);
  const [bankedAmount, setBankedAmount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const logRef = useRef(log);
  const savedRef = useRef(savedSoFar);
  logRef.current = log;
  savedRef.current = savedSoFar;

  useEffect(() => {
    (async () => {
      const [l, e, g, s, bm, ba] = await Promise.all([
        safeGet(STORAGE_KEYS.log),
        safeGet(STORAGE_KEYS.envelopes),
        safeGet(STORAGE_KEYS.goals),
        safeGet(STORAGE_KEYS.savedSoFar),
        safeGet(STORAGE_KEYS.bankedMonth),
        safeGet(STORAGE_KEYS.bankedAmount),
      ]);
      if (l) setLog(l);
      if (e) setEnvelopes(e);
      if (g) setGoals(g);
      if (typeof s === "number") setSavedSoFar(s);
      if (bm) setBankedMonth(bm);
      if (typeof ba === "number") setBankedAmount(ba);
      logRef.current = l || [];
      setLoaded(true);
    })();
  }, []);

  // Auto-bank the previous month's remainder into the savings pool the first
  // time the goblin notices the calendar has turned to a new month.
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      const currentYm = ymKey(new Date());
      const storedMonth = await safeGet(STORAGE_KEYS.rolloverMonth);
      if (!storedMonth) {
        await safeSet(STORAGE_KEYS.rolloverMonth, currentYm);
        return;
      }
      if (storedMonth !== currentYm) {
        const remainder = monthlyRemaining(profile, logRef.current, storedMonth);
        if (remainder > 0) {
          const next = (savedRef.current || 0) + remainder;
          setSavedSoFar(next);
          await safeSet(STORAGE_KEYS.savedSoFar, next);
        }
        await safeSet(STORAGE_KEYS.rolloverMonth, currentYm);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  async function bankRemainderNow() {
    const currentYm = ymKey(new Date());
    const remainder = monthlyRemaining(profile, logRef.current, currentYm);
    if (remainder > 0) {
      const next = (savedRef.current || 0) + remainder;
      setSavedSoFar(next);
      await safeSet(STORAGE_KEYS.savedSoFar, next);
    }
    // Sealing the ledger zeroes the top-of-homescreen balance: whatever was
    // remaining just moved into the vault pool, so the counter starts fresh.
    setBankedMonth(currentYm);
    setBankedAmount(remainder);
    await safeSet(STORAGE_KEYS.bankedMonth, currentYm);
    await safeSet(STORAGE_KEYS.bankedAmount, remainder);
    await safeSet(STORAGE_KEYS.rolloverMonth, currentYm);
    return remainder;
  }

  return (
    <div className="min-h-screen w-full relative" style={{ background: "#0b0a06" }}>
      <GlobalStyle />
      <AmbientGlow />
      <LeftMenu />
      <div className="relative z-10">
        <DashboardSection profile={profile} log={log} bankedMonth={bankedMonth} bankedAmount={bankedAmount} envelopes={envelopes} goals={goals} />
        {loaded && (
          <>
            <LoggerSection log={log} setLog={setLog} />
            <EnvelopesSection log={log} envelopes={envelopes} setEnvelopes={setEnvelopes} />
            <GoalsSection goals={goals} setGoals={setGoals} savedSoFar={savedSoFar} onBankNow={bankRemainderNow} />
            <SubscriptionsSection profile={profile} />
            <WeeklySection log={log} />
          </>
        )}
      </div>
      <div className="relative z-10 text-stone-600 text-xs text-center pb-8" style={{ fontFamily: "'EB Garamond', serif" }}>
        Your Gringott's Goblin — Fortius Quo Fidelius
      </div>
      <HowlerStack profile={profile} onUpdateProfile={onUpdateProfile} />
    </div>
  );
}

/* ===========================================================
   APP ROOT
=========================================================== */
export default function App() {
  const [view, setView] = useState("loading"); // loading | onboarding | home
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    (async () => {
      const saved = await safeGet(STORAGE_KEYS.profile);
      if (saved) {
        setProfile(saved);
        setView("home");
      } else {
        setView("onboarding");
      }
    })();
  }, []);

  function handleOnboardingComplete(newProfile) {
    setProfile(newProfile);
    setView("home");
  }

  function updateProfile(nextProfile) {
    setProfile(nextProfile);
    safeSet(STORAGE_KEYS.profile, nextProfile);
  }

  if (view === "loading") {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ background: "#0b0a06" }}>
        <GlobalStyle />
        <div className="text-amber-400 text-sm" style={{ fontFamily: "'Cinzel Decorative', serif" }}>Unlocking the vault door…</div>
      </div>
    );
  }
  if (view === "onboarding") return <OnboardingFlow onComplete={handleOnboardingComplete} />;
  return <HomePage profile={profile} onUpdateProfile={updateProfile} />;
}
