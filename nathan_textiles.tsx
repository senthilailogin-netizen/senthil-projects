import { useState, useEffect } from "react";

const COMPANIES = ["Nathan Textiles", "NV Tex", "NB Tex"];
const COMPANY_COLORS = {
  "Nathan Textiles": { sidebar: "linear-gradient(160deg,#0f6e56 0%,#185fa5 60%,#534AB7 100%)", accent: "#1D9E75" },
  "NV Tex":          { sidebar: "linear-gradient(160deg,#7B2FF7 0%,#A855F7 50%,#EC4899 100%)", accent: "#A855F7" },
  "NB Tex":          { sidebar: "linear-gradient(160deg,#B45309 0%,#D97706 50%,#F59E0B 100%)", accent: "#D97706" },
};
const MACHINES = [
  { id:"D1",  name:"Doubling M/C 1", type:"doubling" },
  { id:"D2",  name:"Doubling M/C 2", type:"doubling" },
  { id:"D3",  name:"Doubling M/C 3", type:"doubling" },
  { id:"D4",  name:"Doubling M/C 4", type:"doubling" },
  { id:"D5",  name:"Doubling M/C 5", type:"doubling" },
  { id:"D6",  name:"Doubling M/C 6", type:"doubling" },
  { id:"CW1", name:"Cheese Winding", type:"cheese"   },
  { id:"CO1", name:"Cone Winding",   type:"cone"     },
];
const SETTINGS_PASSWORD = "1234";
const SHIFT_HRS = 12;

const C = {
  teal:   { bg:"#1D9E75", light:"#E1F5EE", dark:"#085041" },
  blue:   { bg:"#378ADD", light:"#E6F1FB", dark:"#0C447C" },
  amber:  { bg:"#EF9F27", light:"#FAEEDA", dark:"#854F0B" },
  coral:  { bg:"#D85A30", light:"#FAECE7", dark:"#993C1D" },
  purple: { bg:"#7F77DD", light:"#EEEDFE", dark:"#3C3489" },
  pink:   { bg:"#D4537E", light:"#FBEAF0", dark:"#993556" },
  green:  { bg:"#639922", light:"#EAF3DE", dark:"#3B6D11" },
  red:    { bg:"#E24B4A", light:"#FCEBEB", dark:"#A32D2D" },
  orange: { bg:"#F97316", light:"#FEF0E7", dark:"#9A3412" },
};

const NAV = [
  { id:"dashboard",   icon:"ti-layout-dashboard", label:"Dashboard",   color:C.teal   },
  { id:"production",  icon:"ti-device-floppy",    label:"Production",  color:C.blue   },
  { id:"stock",       icon:"ti-package",           label:"Stock",       color:C.purple },
  { id:"labour",      icon:"ti-users",             label:"Labour",      color:C.coral  },
  { id:"eb",          icon:"ti-bolt",              label:"EB Units",    color:C.amber  },
  { id:"maintenance", icon:"ti-tool",              label:"Maintenance", color:C.orange },
  { id:"reports",     icon:"ti-chart-bar",         label:"Reports",     color:C.pink   },
  { id:"settings",    icon:"ti-settings",          label:"Settings",    color:C.red    },
];

const REPORT_TABS = [
  { id:"summary",      label:"Summary Overview",             color:"teal"   },
  { id:"machine",      label:"Machine-wise Production",      color:"blue"   },
  { id:"client",       label:"Client-wise Report",           color:"purple" },
  { id:"countblend",   label:"Count & Blend Productivity",   color:"pink"   },
  { id:"pl",           label:"Profit & Loss",                color:"green"  },
  { id:"expense",      label:"Expense Breakdown",            color:"amber"  },
  { id:"labour",       label:"Labour Attendance",            color:"coral"  },
  { id:"stock",        label:"Stock Ledger",                 color:"purple" },
  { id:"eb",           label:"EB Units Trend",               color:"amber"  },
  { id:"maintenance",  label:"Maintenance / Breakdown",      color:"orange" },
  { id:"consolidated", label:"Consolidated (All Companies)", color:"blue"   },
];

const initData = () => ({
  machineSettings: MACHINES.reduce((acc, m) => {
    acc[m.id] = { rpm:10000, count:"2/40s", blend:"Cotton", tpi:6, spindles:120 };
    return acc;
  }, {}),
  rates: [{ count:"2/40s", blend:"Cotton", rate:12, effectiveFrom:"2024-01-01", type:"doubling" }],
  windingRates: { cheese:0, cone:0 },
  clients: ["Client A","Client B","Client C"],
  production: [],
  stock: { [COMPANIES[0]]:[], [COMPANIES[1]]:[], [COMPANIES[2]]:[] },
  labour: Array.from({length:10}, (_,i) => ({ id:i+1, name:`Labour ${i+1}`, dailyWage:500 })),
  attendance: [],
  ebReadings: [],
  ebRate: 8,
  maintenance: [],
});

function loadData() {
  try {
    const s = localStorage.getItem("nathanTextilesV4");
    const d = s ? JSON.parse(s) : initData();
    if (!d.maintenance)  d.maintenance  = [];
    if (!d.windingRates) d.windingRates = { cheese:0, cone:0 };
    return d;
  } catch { return initData(); }
}

/**
 * Hank Meter Production Formula (Textile Industry Standard)
 *
 * Hank Meter reading gives total HANKS delivered per spindle.
 * 1 Hank = 840 yards = 768.1 metres
 *
 * Steps:
 *  1. Hanks per spindle  = (End Reading − Start Reading)
 *  2. Total hanks        = Hanks per spindle × No. of Spindles
 *  3. Length (yards)     = Total hanks × 840
 *  4. Weight (lbs)       = Length (yards) / (Ne × 840)
 *     [because Ne = Hanks / Weight(lbs) → Weight(lbs) = Hanks / Ne]
 *  5. Weight (kg)        = Weight (lbs) × 0.4536
 *
 * Combined:
 *   Production (kg) = (End−Start) × Spindles × 0.4536 / Ne
 *
 * Example: End=520, Start=480, Spindles=120, Ne=40
 *   = (520−480) × 120 × 0.4536 / 40
 *   = 40 × 120 × 0.4536 / 40
 *   = 120 × 0.4536 = 54.43 kg
 */
function calcProduction(start, end, spindles, countNe) {
  if (!countNe || countNe <= 0) return 0;
  const hanksPerSpindle = end - start;
  const totalHanks      = hanksPerSpindle * spindles;
  const weightLbs       = totalHanks / countNe;
  const weightKg        = weightLbs * 0.4536;
  return +weightKg.toFixed(3);
}

/**
 * Parse yarn count Ne from strings like "2/40s", "30s", "40"
 * For doubled yarn "2/40s" → Ne_effective = 40/2 = 20
 */
function parseCount(str) {
  if (!str) return 40;
  // Handle doubled yarn like "2/40s"
  const doubled = str.match(/(\d+)\/(\d+\.?\d*)[sS]?/);
  if (doubled) return parseFloat(doubled[2]) / parseFloat(doubled[1]);
  const single = str.match(/(\d+\.?\d*)[sS]?$/);
  return single ? parseFloat(single[1]) : 40;
}

const today = () => new Date().toISOString().split("T")[0];

// Inject realistic dummy data for demonstration
function loadData() {
  try {
    const s = localStorage.getItem("nathanTextilesV4");
    const d = s ? JSON.parse(s) : null;
    if (d && d.production && d.production.length > 0) return d;
    // First load: seed with dummy data
    const base = initData();
    const yr = new Date().getFullYear();
    const m  = String(new Date().getMonth()+1).padStart(2,"0");
    const mkd = (day) => `${yr}-${m}-${String(day).padStart(2,"0")}`;

    // Rates
    base.rates = [
      { count:"2/40s", blend:"Cotton",   rate:18, effectiveFrom:`${yr}-01-01`, type:"doubling" },
      { count:"2/30s", blend:"Cotton",   rate:16, effectiveFrom:`${yr}-01-01`, type:"doubling" },
      { count:"2/20s", blend:"P/C Blend",rate:14, effectiveFrom:`${yr}-03-01`, type:"doubling" },
      { count:"2/60s", blend:"Cotton",   rate:22, effectiveFrom:`${yr}-04-01`, type:"doubling" },
    ];
    base.windingRates = { cheese:8, cone:10 };
    base.ebRate = 9;

    // Clients
    base.clients = ["Arvind Mills","Vardhman Textiles","Welspun India","Raymond Ltd","Trident Group"];

    // Labour names
    base.labour = [
      { id:1, name:"Rajan Kumar",   dailyWage:600 },
      { id:2, name:"Suresh Pillai", dailyWage:580 },
      { id:3, name:"Mohan Das",     dailyWage:560 },
      { id:4, name:"Krishnan T.",   dailyWage:620 },
      { id:5, name:"Babu Rao",      dailyWage:550 },
      { id:6, name:"Selvam R.",     dailyWage:590 },
      { id:7, name:"Venkat S.",     dailyWage:570 },
      { id:8, name:"Arjun Nair",    dailyWage:600 },
      { id:9, name:"Dinesh M.",     dailyWage:540 },
      { id:10,name:"Prabhu K.",     dailyWage:610 },
    ];

    // Production entries — 6 machines × last 5 days
    const prodData = [
      // Day 1
      { date:mkd(1), machine:"D1", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:4800, hmEnd:5240 },
      { date:mkd(1), machine:"D2", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:3200, hmEnd:3660 },
      { date:mkd(1), machine:"D3", count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", hmStart:2900, hmEnd:3310 },
      { date:mkd(1), machine:"D4", count:"2/20s", blend:"P/C Blend", client:"Welspun India",     hmStart:5100, hmEnd:5480 },
      { date:mkd(1), machine:"D5", count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       hmStart:6200, hmEnd:6580 },
      { date:mkd(1), machine:"D6", count:"2/30s", blend:"Cotton",    client:"Trident Group",     hmStart:3800, hmEnd:4200 },
      { date:mkd(1), machine:"CW1",count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      cones:120, directKg:94.8  },
      { date:mkd(1), machine:"CO1",count:"2/40s", blend:"Cotton",    client:"Vardhman Textiles", cones:96,  directKg:76.2  },
      // Day 2
      { date:mkd(2), machine:"D1", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:5240, hmEnd:5680 },
      { date:mkd(2), machine:"D2", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:3660, hmEnd:4110 },
      { date:mkd(2), machine:"D3", count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", hmStart:3310, hmEnd:3740 },
      { date:mkd(2), machine:"D4", count:"2/20s", blend:"P/C Blend", client:"Welspun India",     hmStart:5480, hmEnd:5870 },
      { date:mkd(2), machine:"D5", count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       hmStart:6580, hmEnd:6950 },
      { date:mkd(2), machine:"D6", count:"2/30s", blend:"Cotton",    client:"Trident Group",     hmStart:4200, hmEnd:4610 },
      { date:mkd(2), machine:"CW1",count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      cones:120, directKg:96.0  },
      { date:mkd(2), machine:"CO1",count:"2/40s", blend:"Cotton",    client:"Vardhman Textiles", cones:108, directKg:85.5  },
      // Day 3
      { date:mkd(3), machine:"D1", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:5680, hmEnd:6110 },
      { date:mkd(3), machine:"D2", count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", hmStart:4110, hmEnd:4520 },
      { date:mkd(3), machine:"D3", count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       hmStart:3740, hmEnd:4090 },
      { date:mkd(3), machine:"D4", count:"2/20s", blend:"P/C Blend", client:"Welspun India",     hmStart:5870, hmEnd:6260 },
      { date:mkd(3), machine:"D5", count:"2/40s", blend:"Cotton",    client:"Trident Group",     hmStart:6950, hmEnd:7380 },
      { date:mkd(3), machine:"D6", count:"2/30s", blend:"Cotton",    client:"Trident Group",     hmStart:4610, hmEnd:5020 },
      { date:mkd(3), machine:"CW1",count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", cones:120, directKg:102.4 },
      { date:mkd(3), machine:"CO1",count:"2/30s", blend:"Cotton",    client:"Raymond Ltd",       cones:96,  directKg:82.1  },
      // Day 4
      { date:mkd(4), machine:"D1", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:6110, hmEnd:6540 },
      { date:mkd(4), machine:"D2", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:4520, hmEnd:4960 },
      { date:mkd(4), machine:"D3", count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", hmStart:4090, hmEnd:4510 },
      { date:mkd(4), machine:"D4", count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       hmStart:6260, hmEnd:6640 },
      { date:mkd(4), machine:"D5", count:"2/20s", blend:"P/C Blend", client:"Welspun India",     hmStart:7380, hmEnd:7760 },
      { date:mkd(4), machine:"D6", count:"2/40s", blend:"Cotton",    client:"Trident Group",     hmStart:5020, hmEnd:5460 },
      { date:mkd(4), machine:"CW1",count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      cones:120, directKg:95.5  },
      { date:mkd(4), machine:"CO1",count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       cones:84,  directKg:65.3  },
      // Day 5
      { date:mkd(5), machine:"D1", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:6540, hmEnd:6970 },
      { date:mkd(5), machine:"D2", count:"2/30s", blend:"Cotton",    client:"Vardhman Textiles", hmStart:4960, hmEnd:5380 },
      { date:mkd(5), machine:"D3", count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      hmStart:4510, hmEnd:4940 },
      { date:mkd(5), machine:"D4", count:"2/20s", blend:"P/C Blend", client:"Welspun India",     hmStart:6640, hmEnd:7020 },
      { date:mkd(5), machine:"D5", count:"2/60s", blend:"Cotton",    client:"Raymond Ltd",       hmStart:7760, hmEnd:8130 },
      { date:mkd(5), machine:"D6", count:"2/30s", blend:"Cotton",    client:"Trident Group",     hmStart:5460, hmEnd:5870 },
      { date:mkd(5), machine:"CW1",count:"2/40s", blend:"Cotton",    client:"Arvind Mills",      cones:132, directKg:104.2 },
      { date:mkd(5), machine:"CO1",count:"2/40s", blend:"Cotton",    client:"Vardhman Textiles", cones:96,  directKg:76.8  },
    ];

    // Calculate production kg for each entry
    prodData.forEach(p => {
      const mc  = base.machineSettings[p.machine]||{};
      const isW = p.machine==="CW1"||p.machine==="CO1";
      const ne  = parseCount(p.count);
      const sp  = mc.spindles||120;
      p.productionKg = isW ? (p.directKg||0) : calcProduction(p.hmStart, p.hmEnd, sp, ne);
      p.shift = "Day Shift";
      p.company = COMPANIES[0];
      p.id = Date.now() + Math.random();
    });
    base.production = prodData;

    // Stock entries
    base.stock[COMPANIES[0]] = [
      { date:mkd(1), type:"inward",  billNo:"INV-001", client:"Arvind Mills",      count:"2/40s", blend:"Cotton",    qty:1200, id:1 },
      { date:mkd(1), type:"inward",  billNo:"INV-002", client:"Vardhman Textiles", count:"2/30s", blend:"Cotton",    qty:800,  id:2 },
      { date:mkd(2), type:"outward", billNo:"DLV-001", client:"Arvind Mills",      count:"2/40s", blend:"Cotton",    qty:480,  id:3 },
      { date:mkd(3), type:"inward",  billNo:"INV-003", client:"Welspun India",     count:"2/20s", blend:"P/C Blend", qty:600,  id:4 },
      { date:mkd(3), type:"outward", billNo:"DLV-002", client:"Vardhman Textiles", count:"2/30s", blend:"Cotton",    qty:350,  id:5 },
      { date:mkd(4), type:"inward",  billNo:"INV-004", client:"Raymond Ltd",       count:"2/60s", blend:"Cotton",    qty:400,  id:6 },
      { date:mkd(5), type:"outward", billNo:"DLV-003", client:"Welspun India",     count:"2/20s", blend:"P/C Blend", qty:280,  id:7 },
      { date:mkd(5), type:"outward", billNo:"DLV-004", client:"Raymond Ltd",       count:"2/60s", blend:"Cotton",    qty:160,  id:8 },
    ];

    // EB readings
    base.ebReadings = [1,2,3,4,5].map((day,i) => ({
      date: mkd(day), startUnit: 12000+i*420, endUnit: 12000+(i+1)*420,
      units: 420, cost: 420*9, id: i+1
    }));

    // Attendance — all 10 present for 5 days
    const att = [];
    [1,2,3,4,5].forEach(day => {
      base.labour.forEach(l => {
        att.push({ date:mkd(day), labId:l.id, present: Math.random()>0.1, company:COMPANIES[0] });
      });
    });
    base.attendance = att;

    // Maintenance entry
    base.maintenance = [
      { date:mkd(2), machine:"D3", shift:"Day Shift", startTime:"10:30", endTime:"11:45", reason:"Spindle bearing failure", actionTaken:"Bearing replaced", durationMins:75, lossKg:8.2, company:COMPANIES[0], id:1 },
      { date:mkd(4), machine:"D6", shift:"Day Shift", startTime:"14:00", endTime:"14:40", reason:"Belt slippage",           actionTaken:"Belt tightened",   durationMins:40, lossKg:4.1, company:COMPANIES[0], id:2 },
    ];

    localStorage.setItem("nathanTextilesV4", JSON.stringify(base));
    return base;
  } catch { return initData(); }
}

/* ── shared styles ── */
const lbl      = { display:"flex", flexDirection:"column", gap:4, fontSize:12, color:"#64748b" };
const colorBtn = c => ({ padding:"8px 20px", borderRadius:8, border:`1.5px solid ${c.bg}`, background:c.bg, color:"#fff", cursor:"pointer", fontSize:13, fontWeight:500 });
const th       = { textAlign:"left", padding:"6px 10px", color:"#64748b", fontWeight:500, borderBottom:"1px solid #e2e8f0", fontSize:12, background:"#f8fafc" };
const td       = { padding:"6px 10px", borderBottom:"0.5px solid #f1f5f9", fontSize:12 };

/* ── shared UI ── */
function StatCard({ label, value, sub, color, icon }) {
  const c = C[color] || C.teal;
  return (
    <div style={{ background:"#fff", border:`0.5px solid ${c.light}`, borderRadius:12, padding:"1rem 1.25rem", borderTop:`3px solid ${c.bg}` }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
        <div style={{ fontSize:12, color:"#64748b" }}>{label}</div>
        {icon && <span style={{ width:28, height:28, borderRadius:6, background:c.light, display:"flex", alignItems:"center", justifyContent:"center" }}><i className={`ti ${icon}`} style={{ fontSize:14, color:c.bg }} /></span>}
      </div>
      <div style={{ fontSize:22, fontWeight:500, color:c.dark }}>{value}</div>
      {sub && <div style={{ fontSize:11, color:"#94a3b8", marginTop:4 }}>{sub}</div>}
    </div>
  );
}

function SectionCard({ title, children, color }) {
  const c = C[color || "blue"];
  return (
    <div style={{ background:"#fff", borderRadius:12, border:"0.5px solid #e2e8f0", overflow:"hidden", marginBottom:"1.25rem" }}>
      <div style={{ background:c.light, padding:"10px 16px", borderBottom:`2px solid ${c.bg}`, display:"flex", alignItems:"center", gap:8 }}>
        <span style={{ width:6, height:6, borderRadius:"50%", background:c.bg, display:"inline-block" }} />
        <span style={{ fontWeight:500, fontSize:13, color:c.dark }}>{title}</span>
      </div>
      <div style={{ padding:"1rem 1.25rem" }}>{children}</div>
    </div>
  );
}

/* ── App ── */
export default function App() {
  const [data, setData]     = useState(loadData);
  const [page, setPage]     = useState("dashboard");
  const [company, setCompany] = useState(COMPANIES[0]);
  const [unlocked, setUnlocked] = useState(false);
  const [pwInput, setPwInput]   = useState("");
  const [pwError, setPwError]   = useState("");
  const [toast, setToast]   = useState(null);
  const cc = COMPANY_COLORS[company];

  useEffect(() => { try { localStorage.setItem("nathanTextilesV4", JSON.stringify(data)); } catch {} }, [data]);

  const upd = fn => setData(d => { const nd = JSON.parse(JSON.stringify(d)); fn(nd); return nd; });
  const showToast = (msg, type="success") => { setToast({msg,type}); setTimeout(()=>setToast(null), 2500); };
  const activePage = NAV.find(n => n.id === page);

  return (
    <div style={{ display:"flex", minHeight:"100vh", fontFamily:"var(--font-sans)", background:"#f4f6fb" }}>
      <style>{`
        .nt-sidebar { display:flex; }
        .nt-bottomnav { display:none; }
        @media(max-width:700px){
          .nt-sidebar { display:none !important; }
          .nt-bottomnav { display:flex !important; }
          .nt-content { padding:0.75rem !important; padding-bottom:90px !important; }
        }
        * { box-sizing:border-box; }
        input,select { max-width:100%; }
        table { overflow-x:auto; display:block; }
        thead,tbody,tfoot,tr { display:table; width:100%; table-layout:fixed; }
      `}</style>

      {/* Sidebar — desktop */}
      <aside className="nt-sidebar" style={{ width:76, background:cc.sidebar, flexDirection:"column", alignItems:"center", padding:"0 0 1rem", transition:"background 0.4s", zIndex:10, flexShrink:0 }}>
        <div style={{ padding:"1rem 0 0.75rem", borderBottom:"1px solid rgba(255,255,255,0.15)", marginBottom:"0.5rem", width:"100%", textAlign:"center" }}>
          <div style={{ fontSize:22 }}>🧵</div>
          <div style={{ fontSize:9, color:"rgba(255,255,255,0.7)", marginTop:2 }}>NATHAN</div>
        </div>
        <div style={{ padding:"0 6px 6px", width:"100%" }}>
          <select value={company} onChange={e=>setCompany(e.target.value)} style={{ width:"100%", fontSize:9, padding:"4px 2px", borderRadius:6, border:"1px solid rgba(255,255,255,0.3)", background:"rgba(255,255,255,0.15)", color:"#fff" }}>
            {COMPANIES.map(co=><option key={co} style={{ color:"#000" }}>{co}</option>)}
          </select>
        </div>
        {NAV.map(n=>(
          <button key={n.id} onClick={()=>setPage(n.id)} title={n.label} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:3, padding:"10px 0", background:page===n.id?"rgba(255,255,255,0.22)":"transparent", border:"none", borderLeft:page===n.id?`3px solid ${n.color.bg}`:"3px solid transparent", cursor:"pointer", width:"100%", transition:"all 0.15s" }}>
            <span style={{ width:36, height:36, borderRadius:9, background:page===n.id?n.color.bg:"rgba(255,255,255,0.12)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <i className={`ti ${n.icon}`} style={{ fontSize:18, color:"#fff" }} />
            </span>
            <span style={{ fontSize:9, color:page===n.id?"#fff":"rgba(255,255,255,0.65)", textAlign:"center", lineHeight:1.2 }}>{n.label}</span>
          </button>
        ))}
      </aside>

      {/* Main */}
      <main style={{ flex:1, overflowY:"auto", minWidth:0 }}>
        {/* Header */}
        <div style={{ background:"#fff", borderBottom:"0.5px solid #e2e8f0", padding:"0.65rem 1rem", display:"flex", alignItems:"center", gap:8, position:"sticky", top:0, zIndex:5 }}>
          <span style={{ width:30, height:30, borderRadius:8, background:activePage?.color.bg, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
            <i className={`ti ${activePage?.icon}`} style={{ fontSize:15, color:"#fff" }} />
          </span>
          <span style={{ fontWeight:500, fontSize:15 }}>{activePage?.label}</span>
          <span style={{ marginLeft:"auto", fontSize:11, color:"#fff", background:cc.accent, borderRadius:6, padding:"3px 10px", fontWeight:500 }}>{company}</span>
          <span style={{ fontSize:11, color:"#64748b", background:"#f1f5f9", borderRadius:6, padding:"3px 8px" }}>{today()}</span>
        </div>

        <div className="nt-content" style={{ padding:"1.25rem" }}>
          {page==="dashboard"   && <Dashboard   data={data} company={company} />}
          {page==="production"  && <Production  data={data} upd={upd} company={company} showToast={showToast} />}
          {page==="stock"       && <Stock        data={data} upd={upd} company={company} showToast={showToast} />}
          {page==="labour"      && <Labour       data={data} upd={upd} company={company} />}
          {page==="eb"          && <EB           data={data} upd={upd} showToast={showToast} />}
          {page==="maintenance" && <Maintenance  data={data} upd={upd} company={company} showToast={showToast} />}
          {page==="reports"     && <Reports      data={data} company={company} />}
          {page==="settings"    && <Settings     data={data} upd={upd} unlocked={unlocked} setUnlocked={setUnlocked} pwInput={pwInput} setPwInput={setPwInput} pwError={pwError} setPwError={setPwError} showToast={showToast} />}
        </div>
      </main>

      {/* Bottom nav — mobile */}
      <nav className="nt-bottomnav" style={{ position:"fixed", bottom:0, left:0, right:0, background:cc.sidebar, zIndex:50, alignItems:"center", justifyContent:"space-around", padding:"4px 0 6px", boxShadow:"0 -2px 12px rgba(0,0,0,0.18)", transition:"background 0.4s" }}>
        {NAV.map(n=>(
          <button key={n.id} onClick={()=>setPage(n.id)} title={n.label} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:2, background:"transparent", border:"none", cursor:"pointer", flex:1, padding:"2px 0" }}>
            <span style={{ width:38, height:38, borderRadius:10, background:page===n.id?n.color.bg:"rgba(255,255,255,0.13)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <i className={`ti ${n.icon}`} style={{ fontSize:19, color:"#fff" }} />
            </span>
            <span style={{ fontSize:8.5, color:page===n.id?"#fff":"rgba(255,255,255,0.6)", textAlign:"center", lineHeight:1.2 }}>{n.label}</span>
          </button>
        ))}
      </nav>

      {toast && <div style={{ position:"fixed", bottom:80, right:16, background:toast.type==="success"?C.teal.bg:C.red.bg, color:"#fff", padding:"10px 18px", borderRadius:8, fontSize:13, zIndex:9999, boxShadow:"0 4px 12px rgba(0,0,0,0.15)" }}>{toast.type==="success"?"✓ ":"✕ "}{toast.msg}</div>}
    </div>
  );
}

/* ── Dashboard ── */
function Dashboard({ data, company }) {
  const prod = data.production.filter(p=>p.company===company);
  const todayProd = prod.filter(p=>p.date===today());
  const totalKgToday = todayProd.reduce((s,p)=>s+(p.productionKg||0),0);
  const stock = data.stock[company]||[];
  const balance = stock.filter(s=>s.type==="inward").reduce((s,r)=>s+r.qty,0) - stock.filter(s=>s.type==="outward").reduce((s,r)=>s+r.qty,0);
  const todayUnits = (data.ebReadings||[]).filter(e=>e.date===today()).reduce((s,e)=>s+(e.units||0),0);
  const att = (data.attendance||[]).filter(a=>a.date===today()&&a.company===company);
  const present = att.filter(a=>a.present).length;
  const getRate = e => { const m=data.rates.filter(r=>r.count===e.count&&r.effectiveFrom<=e.date); if(!m.length) return 0; return m.sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0].rate; };
  const tillRev = prod.reduce((s,p)=>{
    if(p.machine==="CW1") return s+(p.productionKg||0)*(data.windingRates?.cheese||0);
    if(p.machine==="CO1") return s+(p.productionKg||0)*(data.windingRates?.cone||0);
    return s+(p.productionKg||0)*getRate(p);
  },0);
  const todayBreakMins = (data.maintenance||[]).filter(m=>m.date===today()&&m.company===company).reduce((s,m)=>s+(m.durationMins||0),0);
  const recent = [...prod].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:10, marginBottom:"1.25rem" }}>
        <StatCard label="Today's Production" value={`${totalKgToday.toFixed(2)} kg`} sub="All machines" color="teal" icon="ti-device-floppy" />
        <StatCard label="Till Date Revenue"  value={`₹${tillRev.toLocaleString("en-IN",{maximumFractionDigits:0})}`} sub="All time" color="green" icon="ti-currency-rupee" />
        <StatCard label="Balance Stock"      value={`${balance.toFixed(1)} kg`} sub="Inward − Outward" color="purple" icon="ti-package" />
        <StatCard label="EB Cost Today"      value={`₹${(todayUnits*data.ebRate).toFixed(0)}`} sub={`${todayUnits} units`} color="amber" icon="ti-bolt" />
        <StatCard label="Labour Present"     value={`${present}/${data.labour.length}`} sub="Today" color="coral" icon="ti-users" />
        <StatCard label="Breakdown Time"     value={`${todayBreakMins} min`} sub="Today all machines" color="orange" icon="ti-tool" />
      </div>
      <SectionCard title="Recent Production Entries" color="blue">
        {recent.length===0 ? <div style={{ fontSize:13,color:"#94a3b8" }}>No entries yet.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Date","Machine","Count","Blend","Kg","Client"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{recent.map((r,i)=><tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>{[r.date,r.machine,r.count,r.blend,(r.productionKg||0).toFixed(2),r.client||"—"].map((v,j)=><td key={j} style={td}>{v}</td>)}</tr>)}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Production ── */
function Production({ data, upd, company, showToast }) {
  const [form, setForm] = useState({ date:today(), shift:"Day Shift", machine:"D1", count:"2/40s", blend:"Cotton", client:"", hmStart:"", hmEnd:"", directKg:"", cones:"" });
  const mc = data.machineSettings[form.machine]||{};
  const isWinding = form.machine==="CW1"||form.machine==="CO1";
  const countNe = parseCount(form.count||mc.count);
  const spindles = mc.spindles||120;
  const production = isWinding ? (+form.directKg||0) : (form.hmStart&&form.hmEnd&&+form.hmEnd>+form.hmStart ? calcProduction(+form.hmStart,+form.hmEnd,spindles,countNe) : 0);
  const windingRate = form.machine==="CW1" ? (data.windingRates?.cheese||0) : (data.windingRates?.cone||0);

  const submit = () => {
    if (isWinding) { if(!form.directKg||!form.cones){showToast("Enter no. of cones and kg","error");return;} }
    else { if(!form.hmStart||!form.hmEnd||+form.hmEnd<=+form.hmStart){showToast("Check hank meter readings","error");return;} }
    upd(d=>d.production.push({...form,productionKg:production,company,id:Date.now()}));
    showToast("Production entry saved");
    setForm(f=>({...f,hmStart:"",hmEnd:"",directKg:"",cones:""}));
  };

  const entries = data.production.filter(p=>p.company===company&&p.date===form.date);
  const total   = entries.reduce((s,e)=>s+(e.productionKg||0),0);

  return (
    <div>
      <SectionCard title="New Production Entry" color="blue">
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:12, marginBottom:12 }}>
          <label style={lbl}>Date<input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} /></label>
          <label style={lbl}>Machine<select value={form.machine} onChange={e=>setForm(f=>({...f,machine:e.target.value}))}>{MACHINES.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <label style={lbl}>Client<select value={form.client} onChange={e=>setForm(f=>({...f,client:e.target.value}))}><option value="">Select</option>{data.clients.map(co=><option key={co}>{co}</option>)}</select></label>
          <label style={lbl}>Count<input value={form.count} onChange={e=>setForm(f=>({...f,count:e.target.value}))} placeholder="e.g. 2/40s" /></label>
          <label style={lbl}>Blend<input value={form.blend} onChange={e=>setForm(f=>({...f,blend:e.target.value}))} /></label>
          <label style={lbl}>Shift<select value={form.shift} onChange={e=>setForm(f=>({...f,shift:e.target.value}))}><option>Day Shift</option></select></label>
          {isWinding ? <>
            <label style={lbl}>No. of Cones<input type="number" value={form.cones||""} onChange={e=>setForm(f=>({...f,cones:e.target.value}))} /></label>
            <label style={lbl}>Total Weight (kg)<input type="number" value={form.directKg||""} onChange={e=>setForm(f=>({...f,directKg:e.target.value}))} /></label>
          </> : <>
            <label style={lbl}>HM Start<input type="number" value={form.hmStart} onChange={e=>setForm(f=>({...f,hmStart:e.target.value}))} /></label>
            <label style={lbl}>HM End<input type="number" value={form.hmEnd} onChange={e=>setForm(f=>({...f,hmEnd:e.target.value}))} /></label>
          </>}
          <div style={{ display:"flex", flexDirection:"column", justifyContent:"flex-end", gap:4 }}>
            <div style={{ background:C.teal.light, border:`1px solid ${C.teal.bg}`, borderRadius:8, padding:"7px 12px" }}>
              <span style={{ color:C.teal.dark, fontSize:11 }}>Production: </span>
              <span style={{ fontWeight:500, color:C.teal.bg, fontSize:15 }}>{production.toFixed(3)} kg</span>
              {isWinding&&form.cones&&+form.cones>0&&+form.directKg>0&&<span style={{ fontSize:11, color:C.teal.dark, marginLeft:6 }}>({(+form.directKg/+form.cones).toFixed(3)} kg/cone)</span>}
            </div>
            {isWinding&&windingRate>0&&<div style={{ background:C.green.light, border:`1px solid ${C.green.bg}`, borderRadius:8, padding:"5px 12px", fontSize:12, color:C.green.dark }}>Revenue: <b style={{ color:C.green.bg }}>₹{(production*windingRate).toFixed(2)}</b> @ ₹{windingRate}/kg</div>}
          </div>
        </div>
        {!isWinding&&<div style={{ fontSize:11,color:"#94a3b8",marginBottom:10 }}>Formula: (End−Start) × {spindles} spindles ÷ (Ne × 840) × 0.4536 | Ne={countNe}</div>}
        <button onClick={submit} style={colorBtn(C.blue)}>Save Entry</button>
      </SectionCard>
      <SectionCard title={`Entries for ${form.date} — Total: ${total.toFixed(3)} kg`} color="teal">
        {entries.length===0 ? <div style={{ fontSize:13,color:"#94a3b8" }}>No entries for this date.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Machine","Count","Blend","Client","Detail","Kg"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{entries.map((r,i)=>{
              const isW=r.machine==="CW1"||r.machine==="CO1";
              const detail=isW?`${r.cones||"—"} cones`:`HM:${r.hmStart}→${r.hmEnd}`;
              return <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>{[r.machine,r.count,r.blend,r.client||"—",detail,(r.productionKg||0).toFixed(3)].map((v,j)=><td key={j} style={{ ...td,color:j===5?C.teal.bg:"inherit",fontWeight:j===5?500:400 }}>{v}</td>)}</tr>;
            })}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Stock ── */
function Stock({ data, upd, company, showToast }) {
  const [form, setForm] = useState({ date:today(), type:"inward", billNo:"", client:"", count:"", blend:"", qty:"" });
  const submit = () => {
    if(!form.billNo||!form.qty){showToast("Fill bill no and qty","error");return;}
    upd(d=>{ if(!d.stock[company]) d.stock[company]=[]; d.stock[company].push({...form,qty:+form.qty,id:Date.now()}); });
    showToast("Stock entry saved");
    setForm(f=>({...f,billNo:"",qty:""}));
  };
  const stock  = data.stock[company]||[];
  const counts = [...new Set(stock.map(s=>s.count))];
  return (
    <div>
      <SectionCard title="New Stock Entry" color="purple">
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:12, marginBottom:12 }}>
          <label style={lbl}>Date<input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} /></label>
          <label style={lbl}>Type<select value={form.type} onChange={e=>setForm(f=>({...f,type:e.target.value}))}><option value="inward">Inward</option><option value="outward">Outward</option></select></label>
          <label style={lbl}>Bill No<input value={form.billNo} onChange={e=>setForm(f=>({...f,billNo:e.target.value}))} /></label>
          <label style={lbl}>Client<select value={form.client} onChange={e=>setForm(f=>({...f,client:e.target.value}))}><option value="">Select</option>{data.clients.map(co=><option key={co}>{co}</option>)}</select></label>
          <label style={lbl}>Count<input value={form.count} onChange={e=>setForm(f=>({...f,count:e.target.value}))} placeholder="e.g. 2/40s" /></label>
          <label style={lbl}>Blend<input value={form.blend} onChange={e=>setForm(f=>({...f,blend:e.target.value}))} /></label>
          <label style={lbl}>Qty (kg)<input type="number" value={form.qty} onChange={e=>setForm(f=>({...f,qty:e.target.value}))} /></label>
        </div>
        <button onClick={submit} style={colorBtn(C.purple)}>Save Stock Entry</button>
      </SectionCard>
      <SectionCard title="Balance Stock — Count & Blend Wise" color="teal">
        {counts.length===0 ? <div style={{ fontSize:13,color:"#94a3b8" }}>No stock entries yet.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Count","Blend","Inward","Outward","Balance"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{counts.flatMap(co=>{
              const blends=[...new Set(stock.filter(s=>s.count===co).map(s=>s.blend))];
              return blends.map(bl=>{
                const rows=stock.filter(s=>s.count===co&&s.blend===bl);
                const inw=rows.filter(s=>s.type==="inward").reduce((a,s)=>a+s.qty,0);
                const outw=rows.filter(s=>s.type==="outward").reduce((a,s)=>a+s.qty,0);
                const bal=inw-outw;
                return <tr key={co+bl}><td style={td}>{co}</td><td style={td}>{bl}</td><td style={{ ...td,color:C.teal.bg }}>{inw.toFixed(1)}</td><td style={{ ...td,color:C.coral.bg }}>{outw.toFixed(1)}</td><td style={{ ...td,fontWeight:500,color:bal>=0?C.teal.bg:C.red.bg }}>{bal.toFixed(1)}</td></tr>;
              });
            })}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Labour ── */
function Labour({ data, upd, company }) {
  const [selDate, setSelDate] = useState(today());
  const saveAtt = (labId, present) => upd(d=>{
    if(!d.attendance) d.attendance=[];
    const idx=d.attendance.findIndex(a=>a.date===selDate&&a.labId===labId&&a.company===company);
    if(idx>=0) d.attendance[idx].present=present;
    else d.attendance.push({date:selDate,labId,present,company});
  });
  const getAtt = labId => (data.attendance||[]).find(a=>a.date===selDate&&a.labId===labId&&a.company===company)?.present||false;
  const presentCount = data.labour.filter(l=>getAtt(l.id)).length;
  const labourCost   = data.labour.filter(l=>getAtt(l.id)).reduce((s,l)=>s+l.dailyWage,0);
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Present Today" value={`${presentCount}/${data.labour.length}`} color="coral" icon="ti-users" />
        <StatCard label="Labour Cost"   value={`₹${labourCost.toLocaleString()}`}       sub={selDate} color="amber" icon="ti-currency-rupee" />
      </div>
      <SectionCard title="Attendance" color="coral">
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:"1rem" }}>
          <span style={{ fontSize:13, fontWeight:500 }}>Date:</span>
          <input type="date" value={selDate} onChange={e=>setSelDate(e.target.value)} style={{ fontSize:12 }} />
        </div>
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["#","Name","Daily Wage","Present"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{data.labour.map((l,i)=>(
            <tr key={l.id} style={{ background:getAtt(l.id)?C.teal.light:i%2===0?"#f8fafc":"#fff" }}>
              <td style={td}>{l.id}</td><td style={td}>{l.name}</td><td style={td}>₹{l.dailyWage}</td>
              <td style={td}><input type="checkbox" checked={getAtt(l.id)} onChange={e=>saveAtt(l.id,e.target.checked)} /></td>
            </tr>
          ))}</tbody>
        </table>
      </SectionCard>
    </div>
  );
}

/* ── EB ── */
function EB({ data, upd, showToast }) {
  const [form, setForm] = useState({ date:today(), startUnit:"", endUnit:"" });
  const units = form.startUnit&&form.endUnit ? Math.max(0,+form.endUnit-+form.startUnit) : 0;
  const cost  = units*data.ebRate;
  const submit = () => {
    if(!form.startUnit||!form.endUnit){showToast("Enter readings","error");return;}
    upd(d=>{ if(!d.ebReadings) d.ebReadings=[]; d.ebReadings.push({...form,units,cost,id:Date.now()}); });
    showToast("EB reading saved");
    setForm(f=>({...f,startUnit:"",endUnit:""}));
  };
  const readings = (data.ebReadings||[]).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  return (
    <div>
      <div style={{ background:C.amber.light, border:`1px solid ${C.amber.bg}`, borderRadius:10, padding:"10px 16px", marginBottom:"1.25rem", fontSize:12, color:C.amber.dark }}>
        ⚡ EB readings are <b>shared across all companies</b> (single meter for the unit)
      </div>
      <SectionCard title="New EB Reading" color="amber">
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:12, marginBottom:12 }}>
          <label style={lbl}>Date<input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} /></label>
          <label style={lbl}>Start Reading<input type="number" value={form.startUnit} onChange={e=>setForm(f=>({...f,startUnit:e.target.value}))} /></label>
          <label style={lbl}>End Reading<input type="number" value={form.endUnit} onChange={e=>setForm(f=>({...f,endUnit:e.target.value}))} /></label>
        </div>
        <div style={{ background:C.amber.light, border:`1px solid ${C.amber.bg}`, borderRadius:8, padding:"8px 14px", fontSize:13, marginBottom:10 }}>
          Units: <b style={{ color:C.amber.dark }}>{units}</b> · Cost: <b style={{ color:C.red.bg }}>₹{cost.toFixed(2)}</b> · Rate: ₹{data.ebRate}/unit
        </div>
        <button onClick={submit} style={colorBtn(C.amber)}>Save EB Reading</button>
      </SectionCard>
      <SectionCard title="Recent EB Readings" color="blue">
        {readings.length===0 ? <div style={{ fontSize:13,color:"#94a3b8" }}>No readings yet.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Date","Start","End","Units","Cost (₹)"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{readings.map((r,i)=><tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}><td style={td}>{r.date}</td><td style={td}>{r.startUnit}</td><td style={td}>{r.endUnit}</td><td style={{ ...td,color:C.amber.bg,fontWeight:500 }}>{r.units}</td><td style={{ ...td,color:C.red.bg,fontWeight:500 }}>₹{r.cost.toFixed(2)}</td></tr>)}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Maintenance ── */
function Maintenance({ data, upd, company, showToast }) {
  const [form, setForm] = useState({ date:today(), machine:"D1", shift:"Day Shift", startTime:"", endTime:"", reason:"", actionTaken:"" });
  const calcMins = () => {
    if(!form.startTime||!form.endTime) return 0;
    const [sh,sm]=form.startTime.split(":").map(Number);
    const [eh,em]=form.endTime.split(":").map(Number);
    return Math.max(0,(eh*60+em)-(sh*60+sm));
  };
  const durationMins = calcMins();
  const estLossKg = () => {
    const mc=data.machineSettings[form.machine]||{};
    const ne=parseCount(mc.count||"40s");
    const sp=mc.spindles||120;
    return calcProduction(0, (mc.rpm||10000)*(durationMins/60), sp, ne);
  };
  const efficiency = durationMins>0 ? ((SHIFT_HRS*60-durationMins)/(SHIFT_HRS*60)*100).toFixed(1) : "100.0";

  const submit = () => {
    if(!form.startTime||!form.endTime||!form.reason){showToast("Fill time and reason","error");return;}
    upd(d=>{ if(!d.maintenance) d.maintenance=[]; d.maintenance.push({...form,durationMins,lossKg:estLossKg(),company,id:Date.now()}); });
    showToast("Breakdown entry saved");
    setForm(f=>({...f,startTime:"",endTime:"",reason:"",actionTaken:""}));
  };

  const entries      = (data.maintenance||[]).filter(m=>m.company===company).sort((a,b)=>b.date.localeCompare(a.date));
  const todayEntries = entries.filter(m=>m.date===today());
  const totalMins    = todayEntries.reduce((s,m)=>s+(m.durationMins||0),0);
  const totalLoss    = todayEntries.reduce((s,m)=>s+(m.lossKg||0),0);

  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Breakdowns Today" value={todayEntries.length}            color="orange" icon="ti-tool" />
        <StatCard label="Total Downtime"   value={`${totalMins} min`}             sub={`${(totalMins/60).toFixed(1)} hrs`} color="red" icon="ti-clock" />
        <StatCard label="Estimated Loss"   value={`${totalLoss.toFixed(2)} kg`}   sub="Production lost" color="amber" icon="ti-trending-down" />
      </div>
      <SectionCard title="Log Machine Breakdown" color="orange">
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:12, marginBottom:12 }}>
          <label style={lbl}>Date<input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} /></label>
          <label style={lbl}>Machine<select value={form.machine} onChange={e=>setForm(f=>({...f,machine:e.target.value}))}>{MACHINES.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <label style={lbl}>Shift<select value={form.shift} onChange={e=>setForm(f=>({...f,shift:e.target.value}))}><option>Day Shift</option></select></label>
          <label style={lbl}>Start Time<input type="time" value={form.startTime} onChange={e=>setForm(f=>({...f,startTime:e.target.value}))} /></label>
          <label style={lbl}>End Time<input type="time" value={form.endTime} onChange={e=>setForm(f=>({...f,endTime:e.target.value}))} /></label>
          <div style={{ display:"flex", flexDirection:"column", justifyContent:"flex-end" }}>
            <div style={{ background:C.orange.light, border:`1px solid ${C.orange.bg}`, borderRadius:8, padding:"8px 12px" }}>
              <div style={{ fontSize:11, color:C.orange.dark }}>Duration: <b>{durationMins} min</b></div>
              <div style={{ fontSize:11, color:C.red.dark, marginTop:2 }}>Est. Loss: <b>{estLossKg().toFixed(3)} kg</b></div>
              <div style={{ fontSize:11, color:C.teal.dark, marginTop:2 }}>Efficiency: <b>{efficiency}%</b></div>
            </div>
          </div>
          <label style={{ ...lbl, gridColumn:"span 2" }}>Reason / Fault<input value={form.reason} onChange={e=>setForm(f=>({...f,reason:e.target.value}))} placeholder="e.g. Spindle bearing failure" /></label>
          <label style={lbl}>Action Taken<input value={form.actionTaken} onChange={e=>setForm(f=>({...f,actionTaken:e.target.value}))} placeholder="e.g. Bearing replaced" /></label>
        </div>
        <button onClick={submit} style={colorBtn(C.orange)}>Save Breakdown Entry</button>
      </SectionCard>
      <SectionCard title="Breakdown Log" color="red">
        {entries.length===0 ? <div style={{ fontSize:13,color:"#94a3b8" }}>No entries yet.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Date","Machine","Start","End","Dur.","Loss kg","Eff.","Reason","Action"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{entries.map((r,i)=>(
              <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
                <td style={td}>{r.date}</td>
                <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.machine}</td>
                <td style={td}>{r.startTime}</td><td style={td}>{r.endTime}</td>
                <td style={{ ...td,color:C.red.bg,fontWeight:500 }}>{r.durationMins}m</td>
                <td style={{ ...td,color:C.amber.bg }}>{(r.lossKg||0).toFixed(2)}</td>
                <td style={td}><span style={{ padding:"2px 6px",borderRadius:10,fontSize:10,background:r.durationMins<60?C.teal.light:C.red.light,color:r.durationMins<60?C.teal.dark:C.red.dark }}>{((SHIFT_HRS*60-r.durationMins)/(SHIFT_HRS*60)*100).toFixed(0)}%</span></td>
                <td style={td}>{r.reason}</td>
                <td style={td}>{r.actionTaken||"—"}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ── DoublingRates (shared) ── */
function DoublingRates({ data, upd, showToast }) {
  const [form, setForm] = useState({ count:"", blend:"", rate:"", effectiveFrom:today() });
  const submit = () => {
    if(!form.count||!form.rate){showToast("Fill count and rate","error");return;}
    upd(d=>d.rates.push({...form,rate:+form.rate,type:"doubling"}));
    showToast("Rate saved");
    setForm(f=>({...f,count:"",blend:"",rate:""}));
  };
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:12 }}>
        <label style={lbl}>Count<input value={form.count} onChange={e=>setForm(f=>({...f,count:e.target.value}))} placeholder="e.g. 2/40s" /></label>
        <label style={lbl}>Blend<input value={form.blend} onChange={e=>setForm(f=>({...f,blend:e.target.value}))} /></label>
        <label style={lbl}>Rate (₹/kg)<input type="number" value={form.rate} onChange={e=>setForm(f=>({...f,rate:e.target.value}))} /></label>
        <label style={lbl}>Effective From<input type="date" value={form.effectiveFrom} onChange={e=>setForm(f=>({...f,effectiveFrom:e.target.value}))} /></label>
      </div>
      <button onClick={submit} style={{ ...colorBtn(C.green), marginBottom:16 }}>Add Rate</button>
      <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
        <thead><tr>{["Count","Blend","Rate (₹/kg)","Effective From",""].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{[...data.rates].reverse().map((r,i,arr)=>(
          <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
            <td style={td}>{r.count}</td>
            <td style={td}>{r.blend}</td>
            <td style={{ ...td,color:C.green.bg,fontWeight:500 }}>₹{r.rate}</td>
            <td style={td}>{r.effectiveFrom}</td>
            <td style={td}><button onClick={()=>upd(d=>d.rates.splice(arr.length-1-i,1))} style={{ border:"none",background:C.red.light,color:C.red.bg,borderRadius:6,padding:"2px 8px",cursor:"pointer",fontSize:11 }}>Remove</button></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/* ── Reports ── */
function PeriodFilter({ period, setPeriod, date, setDate, month, setMonth, quarter, setQuarter, year, setYear }) {
  const pc = { daily:C.teal, monthly:C.blue, quarterly:C.purple, annual:C.coral };
  return (
    <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:"1rem", alignItems:"center" }}>
      {["daily","monthly","quarterly","annual"].map(p=>{
        const col=pc[p];
        return <button key={p} onClick={()=>setPeriod(p)} style={{ padding:"5px 14px",borderRadius:20,border:`1.5px solid ${col.bg}`,background:period===p?col.bg:col.light,color:period===p?"#fff":col.dark,cursor:"pointer",fontSize:12,fontWeight:500 }}>{p}</button>;
      })}
      {period==="daily"     && <input type="date"   value={date}    onChange={e=>setDate(e.target.value)}    style={{ fontSize:12 }} />}
      {period==="monthly"   && <input type="month"  value={month}   onChange={e=>setMonth(e.target.value)}   style={{ fontSize:12 }} />}
      {period==="quarterly" && <><select value={quarter} onChange={e=>setQuarter(e.target.value)} style={{ fontSize:12 }}><option>Q1</option><option>Q2</option><option>Q3</option><option>Q4</option></select><input type="number" value={year} onChange={e=>setYear(e.target.value)} style={{ fontSize:12,width:70 }} /></>}
      {period==="annual"    && <input type="number" value={year}    onChange={e=>setYear(e.target.value)}    style={{ fontSize:12,width:70 }} />}
    </div>
  );
}

function useReportData(data, company, period, date, month, quarter, year) {
  const fp = arr => {
    if(!arr) return [];
    if(period==="daily")   return arr.filter(p=>p.date===date);
    if(period==="monthly") return arr.filter(p=>p.date?.startsWith(month));
    if(period==="quarterly") {
      const qm={Q1:["01","02","03"],Q2:["04","05","06"],Q3:["07","08","09"],Q4:["10","11","12"]};
      return arr.filter(p=>p.date?.startsWith(year)&&qm[quarter]?.includes(p.date?.slice(5,7)));
    }
    return arr.filter(p=>p.date?.startsWith(year));
  };
  const getRate = e => {
    const m=data.rates.filter(r=>r.count===e.count&&r.effectiveFrom<=e.date);
    if(!m.length) return 0;
    return m.sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0].rate;
  };
  const getRevenue = p => {
    if(p.machine==="CW1") return (p.productionKg||0)*(data.windingRates?.cheese||0);
    if(p.machine==="CO1") return (p.productionKg||0)*(data.windingRates?.cone||0);
    return (p.productionKg||0)*getRate(p);
  };
  const prod      = fp(data.production.filter(p=>p.company===company));
  const filtEB    = fp(data.ebReadings||[]);
  const filtAtt   = fp((data.attendance||[]).filter(a=>a.company===company));
  const filtStock = fp(data.stock[company]||[]);
  const filtMaint = fp((data.maintenance||[]).filter(m=>m.company===company));
  const totalKg      = prod.reduce((s,p)=>s+(p.productionKg||0),0);
  const totalRevenue = prod.reduce((s,p)=>s+getRevenue(p),0);
  const totalEB      = filtEB.reduce((s,e)=>s+e.cost,0);
  const labourCost   = data.labour.reduce((s,l)=>s+l.dailyWage*filtAtt.filter(a=>a.present&&a.labId===l.id).length,0);
  const totalExp = totalEB+labourCost;
  const perKg    = totalKg>0?totalExp/totalKg:0;
  const profit   = totalRevenue-totalExp;
  return { prod, filtEB, filtAtt, filtStock, filtMaint, totalKg, totalRevenue, totalEB, labourCost, totalExp, perKg, profit, getRate, getRevenue };
}

function DownloadPDFBtn({ targetId, filename }) {
  const handle = () => {
    const el=document.getElementById(targetId);
    if(!el) return;
    const w=window.open("","_blank");
    w.document.write(`<html><head><title>${filename}</title><style>body{font-family:Arial,sans-serif;font-size:12px;padding:20px}table{width:100%;border-collapse:collapse;margin-bottom:16px}th{background:#f1f5f9;padding:6px 10px;text-align:left;font-weight:600;border:1px solid #e2e8f0}td{padding:5px 10px;border:1px solid #e2e8f0}h2{color:#0f6e56}@media print{button{display:none}}</style></head><body>`);
    w.document.write(`<h2>${filename}</h2><p style="color:#64748b;font-size:11px">Printed: ${new Date().toLocaleString("en-IN")}</p>`);
    w.document.write(el.innerHTML);
    w.document.write(`</body></html>`);
    w.document.close(); w.focus();
    setTimeout(()=>{w.print();w.close();},400);
  };
  return <button onClick={handle} style={{ ...colorBtn(C.green), display:"flex", alignItems:"center", gap:6, fontSize:12, padding:"6px 14px" }}><i className="ti ti-download" style={{ fontSize:14 }} /> PDF</button>;
}

function Reports({ data, company }) {
  const [tab, setTab]       = useState("summary");
  const [open, setOpen]     = useState(false);
  const [period, setPeriod] = useState("monthly");
  const [date, setDate]     = useState(today());
  const [month, setMonth]   = useState(today().slice(0,7));
  const [quarter, setQuarter] = useState("Q1");
  const [year, setYear]     = useState(new Date().getFullYear().toString());
  const pf  = { period, setPeriod, date, setDate, month, setMonth, quarter, setQuarter, year, setYear };
  const rd  = useReportData(data, company, period, date, month, quarter, year);
  const activeTab = REPORT_TABS.find(t=>t.id===tab);
  const col = C[activeTab?.color||"teal"];
  const pid = "report-print-area";
  const pname = `${company} — ${activeTab?.label} — ${period==="daily"?date:period==="monthly"?month:period==="quarterly"?`${quarter} ${year}`:year}`;

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:"1.25rem", flexWrap:"wrap" }}>
        <div style={{ position:"relative" }}>
          <button onClick={()=>setOpen(o=>!o)} style={{ ...colorBtn(col), display:"flex", alignItems:"center", gap:8, padding:"8px 16px", minWidth:220 }}>
            <i className="ti ti-chart-bar" style={{ fontSize:14 }} />
            {activeTab?.label}
            <i className={`ti ti-chevron-${open?"up":"down"}`} style={{ fontSize:12, marginLeft:"auto" }} />
          </button>
          {open && (
            <div style={{ position:"absolute", top:"calc(100% + 4px)", left:0, background:"#fff", border:"1px solid #e2e8f0", borderRadius:10, boxShadow:"0 8px 24px rgba(0,0,0,0.12)", zIndex:100, minWidth:260, overflow:"hidden" }}>
              {REPORT_TABS.map(t=>{ const tc=C[t.color]; return (
                <button key={t.id} onClick={()=>{setTab(t.id);setOpen(false);}} style={{ display:"flex", alignItems:"center", gap:10, width:"100%", padding:"9px 14px", border:"none", background:tab===t.id?tc.light:"transparent", cursor:"pointer", fontSize:13, color:tab===t.id?tc.dark:"#334155", textAlign:"left", borderLeft:tab===t.id?`3px solid ${tc.bg}`:"3px solid transparent" }}>
                  <span style={{ width:8, height:8, borderRadius:"50%", background:tc.bg, flexShrink:0 }} />
                  {t.label}
                  {tab===t.id && <i className="ti ti-check" style={{ marginLeft:"auto", color:tc.bg, fontSize:13 }} />}
                </button>
              );})}
            </div>
          )}
        </div>
        <DownloadPDFBtn targetId={pid} filename={pname} />
      </div>
      {tab!=="consolidated" && <PeriodFilter {...pf} />}
      <div id={pid}>
        <div style={{ marginBottom:12, padding:"8px 14px", background:col.light, borderRadius:8, display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ width:10, height:10, borderRadius:"50%", background:col.bg }} />
          <span style={{ fontWeight:500, color:col.dark, fontSize:13 }}>{activeTab?.label} — {company}</span>
          <span style={{ marginLeft:"auto", fontSize:11, color:"#94a3b8" }}>{period==="daily"?date:period==="monthly"?month:period==="quarterly"?`${quarter} ${year}`:year}</span>
        </div>
        {tab==="summary"     && <ReportSummary rd={rd} />}
        {tab==="machine"     && <ReportMachine rd={rd} />}
        {tab==="client"      && <ReportClient rd={rd} />}
        {tab==="countblend"  && <ReportCountBlend rd={rd} />}
        {tab==="pl"          && <ReportPL rd={rd} company={company} />}
        {tab==="expense"     && <ReportExpense rd={rd} data={data} />}
        {tab==="labour"      && <ReportLabour rd={rd} data={data} />}
        {tab==="stock"       && <ReportStock rd={rd} />}
        {tab==="eb"          && <ReportEB rd={rd} />}
        {tab==="maintenance" && <ReportMaintenance rd={rd} />}
        {tab==="consolidated"&& <ReportConsolidated data={data} />}
      </div>
    </div>
  );
}

function ReportSummary({ rd }) {
  const { totalKg, totalRevenue, totalEB, labourCost, totalExp, perKg, profit } = rd;
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Production"    value={`${totalKg.toFixed(2)} kg`}  color="blue"  icon="ti-device-floppy" />
        <StatCard label="Revenue"       value={`₹${totalRevenue.toLocaleString("en-IN",{maximumFractionDigits:0})}`} color="teal" icon="ti-currency-rupee" />
        <StatCard label="Total Expense" value={`₹${totalExp.toFixed(0)}`}   color="red"   icon="ti-trending-down" />
        <StatCard label="Profit"        value={`₹${profit.toFixed(0)}`}     sub={profit>=0?"Profit":"Loss"} color={profit>=0?"green":"red"} icon="ti-trending-up" />
        <StatCard label="Per Kg Cost"   value={`₹${perKg.toFixed(2)}`}      sub="(EB+Labour)/kg" color="purple" icon="ti-calculator" />
      </div>
      <SectionCard title="Quick Financials" color="teal">
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <tbody>{[["Total Production",`${totalKg.toFixed(3)} kg`,"blue"],["Gross Revenue",`₹${totalRevenue.toFixed(2)}`,"teal"],["EB Expense",`₹${totalEB.toFixed(2)}`,"amber"],["Labour Cost",`₹${labourCost.toFixed(2)}`,"coral"],["Total Expense",`₹${totalExp.toFixed(2)}`,"red"],["Net Profit / Loss",`₹${profit.toFixed(2)}`,profit>=0?"green":"red"],["Cost per Kg",`₹${perKg.toFixed(3)}`,"purple"]].map(([k,v,c],i)=>(
            <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:"#475569" }}>{k}</td>
              <td style={{ ...td,color:C[c]?.bg,fontWeight:500,textAlign:"right" }}>{v}</td>
            </tr>
          ))}</tbody>
        </table>
      </SectionCard>
    </div>
  );
}

function ReportMachine({ rd }) {
  const mw={};
  rd.prod.forEach(p=>{ if(!mw[p.machine]) mw[p.machine]={machine:p.machine,kg:0,revenue:0,entries:0}; mw[p.machine].kg+=p.productionKg||0; mw[p.machine].revenue+=rd.getRevenue(p); mw[p.machine].entries++; });
  const totalKg=rd.totalKg;
  return (
    <SectionCard title="Machine-wise Production" color="blue">
      {!Object.keys(mw).length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No data.</div> : (
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["Machine","Entries","Kg","Revenue (₹)","% Share"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{Object.values(mw).sort((a,b)=>b.kg-a.kg).map((r,i)=>(
            <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.machine}</td>
              <td style={td}>{r.entries}</td>
              <td style={{ ...td,color:C.teal.bg,fontWeight:500 }}>{r.kg.toFixed(3)}</td>
              <td style={{ ...td,color:C.green.bg,fontWeight:500 }}>₹{r.revenue.toFixed(0)}</td>
              <td style={td}>
                <div style={{ display:"flex",alignItems:"center",gap:6 }}>
                  <div style={{ flex:1,height:8,background:"#e2e8f0",borderRadius:4,overflow:"hidden" }}><div style={{ width:`${totalKg>0?(r.kg/totalKg*100):0}%`,height:"100%",background:C.blue.bg,borderRadius:4 }} /></div>
                  <span>{totalKg>0?(r.kg/totalKg*100).toFixed(1):0}%</span>
                </div>
              </td>
            </tr>
          ))}</tbody>
          <tfoot><tr><td style={{ ...td,fontWeight:500 }} colSpan={2}>Total</td><td style={{ ...td,fontWeight:500,color:C.teal.bg }}>{totalKg.toFixed(3)}</td><td style={{ ...td,fontWeight:500,color:C.green.bg }}>₹{rd.totalRevenue.toFixed(0)}</td><td style={td}>100%</td></tr></tfoot>
        </table>
      )}
    </SectionCard>
  );
}

function ReportClient({ rd }) {
  const cw={};
  rd.prod.forEach(p=>{ const k=p.client||"Unassigned"; if(!cw[k]) cw[k]={client:k,kg:0,revenue:0}; cw[k].kg+=p.productionKg||0; cw[k].revenue+=rd.getRevenue(p); });
  return (
    <SectionCard title="Client-wise Production & Revenue" color="purple">
      {!Object.keys(cw).length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No data.</div> : (
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["Client","Kg","Revenue (₹)","₹/kg"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{Object.values(cw).sort((a,b)=>b.revenue-a.revenue).map((r,i)=>(
            <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:C.purple.dark }}>{r.client}</td>
              <td style={{ ...td,color:C.blue.bg,fontWeight:500 }}>{r.kg.toFixed(3)}</td>
              <td style={{ ...td,color:C.teal.bg,fontWeight:500 }}>₹{r.revenue.toFixed(0)}</td>
              <td style={td}>₹{r.kg>0?(r.revenue/r.kg).toFixed(2):"—"}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </SectionCard>
  );
}

function ReportCountBlend({ rd }) {
  const cw={};
  rd.prod.forEach(p=>{ const k=`${p.count}||${p.blend}`; if(!cw[k]) cw[k]={count:p.count,blend:p.blend,kg:0,revenue:0,entries:0}; cw[k].kg+=p.productionKg||0; cw[k].revenue+=rd.getRevenue(p); cw[k].entries++; });
  const totalKg=rd.totalKg;
  return (
    <SectionCard title="Count & Blend-wise Productivity" color="pink">
      {!Object.keys(cw).length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No data.</div> : (
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["Count","Blend","Entries","Kg","Revenue","% Total","₹/kg"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{Object.values(cw).sort((a,b)=>b.kg-a.kg).map((r,i)=>(
            <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:C.pink.dark }}>{r.count}</td>
              <td style={td}>{r.blend}</td><td style={td}>{r.entries}</td>
              <td style={{ ...td,color:C.blue.bg,fontWeight:500 }}>{r.kg.toFixed(3)}</td>
              <td style={{ ...td,color:C.teal.bg,fontWeight:500 }}>₹{r.revenue.toFixed(0)}</td>
              <td style={td}>{totalKg>0?(r.kg/totalKg*100).toFixed(1):0}%</td>
              <td style={td}>₹{r.kg>0?(r.revenue/r.kg).toFixed(2):"—"}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </SectionCard>
  );
}

function ReportPL({ rd, company }) {
  const { totalRevenue, totalEB, labourCost, totalExp, profit } = rd;
  const margin = totalRevenue>0?(profit/totalRevenue*100):0;
  const rows=[
    { label:"INCOME", value:"", bold:true, bg:"#f1f5f9" },
    { label:"Job Work Revenue", value:`₹${totalRevenue.toFixed(2)}`, color:C.teal.bg },
    { label:"EXPENSES", value:"", bold:true, bg:"#f1f5f9" },
    { label:"EB Electricity", value:`₹${totalEB.toFixed(2)}`, color:C.amber.bg },
    { label:"Labour Wages", value:`₹${labourCost.toFixed(2)}`, color:C.coral.bg },
    { label:"Total Expenses", value:`₹${totalExp.toFixed(2)}`, bold:true, color:C.red.bg },
    { label:"NET PROFIT / LOSS", value:`₹${profit.toFixed(2)}`, bold:true, color:profit>=0?C.green.bg:C.red.bg, bg:profit>=0?C.green.light:C.red.light },
    { label:"Profit Margin", value:`${margin.toFixed(2)}%`, color:profit>=0?C.green.bg:C.red.bg },
    { label:"Cost per Kg", value:`₹${rd.perKg.toFixed(3)}`, color:C.purple.bg },
  ];
  return (
    <SectionCard title={`Profit & Loss — ${company}`} color="green">
      <table style={{ width:"100%",fontSize:13,borderCollapse:"collapse" }}>
        <tbody>{rows.map((r,i)=>(
          <tr key={i} style={{ background:r.bg||(i%2===0?"#f8fafc":"#fff") }}>
            <td style={{ ...td,fontWeight:r.bold?600:400,color:r.bold?"#1e293b":"#475569" }}>{r.label}</td>
            <td style={{ ...td,textAlign:"right",fontWeight:r.bold?600:500,color:r.color,fontSize:r.bold?14:12 }}>{r.value}</td>
          </tr>
        ))}</tbody>
      </table>
    </SectionCard>
  );
}

function ReportExpense({ rd, data }) {
  const { totalEB, labourCost, totalExp } = rd;
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="EB Cost"       value={`₹${totalEB.toFixed(0)}`}    sub={`${totalExp>0?(totalEB/totalExp*100).toFixed(1):0}%`} color="amber" icon="ti-bolt" />
        <StatCard label="Labour Cost"   value={`₹${labourCost.toFixed(0)}`} sub={`${totalExp>0?(labourCost/totalExp*100).toFixed(1):0}%`} color="coral" icon="ti-users" />
        <StatCard label="Total Expense" value={`₹${totalExp.toFixed(0)}`}   color="red" icon="ti-calculator" />
      </div>
      <SectionCard title="Expense Breakdown" color="amber">
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["Category","Amount (₹)","% Share","Bar"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{[["⚡ EB Electricity",totalEB,C.amber],["👷 Labour Wages",labourCost,C.coral]].map(([label,amt,c],i)=>(
            <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500 }}>{label}</td>
              <td style={{ ...td,color:c.bg,fontWeight:500 }}>₹{amt.toFixed(2)}</td>
              <td style={td}>{totalExp>0?(amt/totalExp*100).toFixed(1):0}%</td>
              <td style={{ ...td,width:120 }}><div style={{ height:10,background:"#e2e8f0",borderRadius:5,overflow:"hidden" }}><div style={{ width:`${totalExp>0?(amt/totalExp*100):0}%`,height:"100%",background:c.bg,borderRadius:5 }} /></div></td>
            </tr>
          ))}
          <tr style={{ background:"#f1f5f9" }}><td style={{ ...td,fontWeight:600 }}>Total</td><td style={{ ...td,fontWeight:600,color:C.red.bg }}>₹{totalExp.toFixed(2)}</td><td style={td}>100%</td><td style={td}></td></tr>
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
}

function ReportLabour({ rd, data }) {
  const abl={};
  rd.filtAtt.forEach(a=>{ if(!abl[a.labId]) abl[a.labId]={present:0,absent:0}; if(a.present) abl[a.labId].present++; else abl[a.labId].absent++; });
  const dates=[...new Set(rd.filtAtt.map(a=>a.date))].sort();
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Days Tracked"       value={dates.length}                             color="blue"  icon="ti-calendar" />
        <StatCard label="Total Present Days" value={rd.filtAtt.filter(a=>a.present).length}  color="teal"  icon="ti-check" />
        <StatCard label="Labour Cost"        value={`₹${rd.labourCost.toFixed(0)}`}          color="coral" icon="ti-currency-rupee" />
      </div>
      <SectionCard title="Labour-wise Attendance & Wages" color="coral">
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["#","Name","Present","Absent","Wages (₹)"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{data.labour.map((l,i)=>{ const a=abl[l.id]||{present:0,absent:0}; return (
            <tr key={l.id} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={td}>{l.id}</td>
              <td style={{ ...td,fontWeight:500 }}>{l.name}</td>
              <td style={{ ...td,color:C.teal.bg,fontWeight:500 }}>{a.present}</td>
              <td style={{ ...td,color:C.red.bg }}>{a.absent}</td>
              <td style={{ ...td,color:C.coral.bg,fontWeight:500 }}>₹{(a.present*l.dailyWage).toFixed(0)}</td>
            </tr>
          );})}</tbody>
          <tfoot><tr><td colSpan={4} style={{ ...td,fontWeight:600 }}>Total</td><td style={{ ...td,fontWeight:600,color:C.coral.bg }}>₹{rd.labourCost.toFixed(0)}</td></tr></tfoot>
        </table>
      </SectionCard>
    </div>
  );
}

function ReportStock({ rd }) {
  const { filtStock } = rd;
  const totalIn  = filtStock.filter(s=>s.type==="inward").reduce((s,r)=>s+r.qty,0);
  const totalOut = filtStock.filter(s=>s.type==="outward").reduce((s,r)=>s+r.qty,0);
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Total Inward"  value={`${totalIn.toFixed(1)} kg`}            color="teal"   icon="ti-package" />
        <StatCard label="Total Outward" value={`${totalOut.toFixed(1)} kg`}           color="coral"  icon="ti-truck" />
        <StatCard label="Net Balance"   value={`${(totalIn-totalOut).toFixed(1)} kg`} color="purple" icon="ti-scale" />
      </div>
      <SectionCard title="Stock Ledger — Bill-wise" color="purple">
        {!filtStock.length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No stock in period.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Date","Bill No","Type","Count","Blend","Qty","Client"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{filtStock.map((r,i)=>(
              <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
                <td style={td}>{r.date}</td>
                <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.billNo}</td>
                <td style={td}><span style={{ padding:"2px 8px",borderRadius:10,fontSize:11,background:r.type==="inward"?C.teal.light:C.coral.light,color:r.type==="inward"?C.teal.dark:C.coral.dark }}>{r.type}</span></td>
                <td style={td}>{r.count}</td><td style={td}>{r.blend}</td>
                <td style={{ ...td,fontWeight:500,color:r.type==="inward"?C.teal.bg:C.coral.bg }}>{r.qty}</td>
                <td style={td}>{r.client||"—"}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

function ReportEB({ rd }) {
  const byDate={};
  rd.filtEB.forEach(e=>{ if(!byDate[e.date]) byDate[e.date]=0; byDate[e.date]+=e.units; });
  const dates=Object.keys(byDate).sort();
  const max=Math.max(...Object.values(byDate),1);
  return (
    <SectionCard title="EB Units Trend" color="amber">
      {!dates.length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No EB data.</div> : (
        <div>
          <div style={{ display:"flex", alignItems:"flex-end", gap:4, height:100, marginBottom:8, overflowX:"auto" }}>
            {dates.map(d=>(
              <div key={d} style={{ minWidth:24, display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
                <div style={{ fontSize:8, color:C.amber.bg, fontWeight:500 }}>{byDate[d]}</div>
                <div style={{ width:"100%", background:C.amber.bg, borderRadius:"3px 3px 0 0", height:`${(byDate[d]/max)*80}px`, minHeight:4 }} />
                <div style={{ fontSize:7, color:"#94a3b8", writingMode:"vertical-rl", transform:"rotate(180deg)", height:24 }}>{d.slice(5)}</div>
              </div>
            ))}
          </div>
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse",marginTop:8 }}>
            <thead><tr>{["Date","Units","Cost (₹)"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{dates.map((d,i)=><tr key={d} style={{ background:i%2===0?"#f8fafc":"#fff" }}><td style={td}>{d}</td><td style={{ ...td,color:C.amber.bg,fontWeight:500 }}>{byDate[d]}</td><td style={{ ...td,color:C.red.bg }}>{rd.filtEB.filter(e=>e.date===d).reduce((s,e)=>s+e.cost,0).toFixed(2)}</td></tr>)}</tbody>
            <tfoot><tr><td style={{ ...td,fontWeight:600 }}>Total</td><td style={{ ...td,fontWeight:600,color:C.amber.bg }}>{rd.filtEB.reduce((s,e)=>s+e.units,0)}</td><td style={{ ...td,fontWeight:600,color:C.red.bg }}>₹{rd.filtEB.reduce((s,e)=>s+e.cost,0).toFixed(2)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

function ReportMaintenance({ rd }) {
  const { filtMaint } = rd;
  const totalMins = filtMaint.reduce((s,m)=>s+(m.durationMins||0),0);
  const totalLoss = filtMaint.reduce((s,m)=>s+(m.lossKg||0),0);
  const byM={};
  filtMaint.forEach(m=>{ if(!byM[m.machine]) byM[m.machine]={machine:m.machine,count:0,mins:0,loss:0}; byM[m.machine].count++; byM[m.machine].mins+=m.durationMins||0; byM[m.machine].loss+=m.lossKg||0; });
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12, marginBottom:"1.25rem" }}>
        <StatCard label="Total Breakdowns" value={filtMaint.length}           color="orange" icon="ti-tool" />
        <StatCard label="Total Downtime"   value={`${totalMins} min`}         sub={`${(totalMins/60).toFixed(1)} hrs`} color="red" icon="ti-clock" />
        <StatCard label="Estimated Loss"   value={`${totalLoss.toFixed(2)} kg`} sub="Production lost" color="amber" icon="ti-trending-down" />
      </div>
      <SectionCard title="Machine-wise Breakdown Summary" color="orange">
        {!Object.keys(byM).length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No data.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Machine","Breakdowns","Downtime","Loss (kg)","Avg Dur."].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{Object.values(byM).sort((a,b)=>b.mins-a.mins).map((r,i)=>(
              <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
                <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.machine}</td>
                <td style={{ ...td,color:C.red.bg,fontWeight:500 }}>{r.count}</td>
                <td style={{ ...td,color:C.orange.bg,fontWeight:500 }}>{r.mins} min</td>
                <td style={{ ...td,color:C.amber.bg,fontWeight:500 }}>{r.loss.toFixed(3)}</td>
                <td style={td}>{(r.mins/r.count).toFixed(0)} min</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </SectionCard>
      <SectionCard title="Breakdown Log" color="red">
        {!filtMaint.length ? <div style={{ fontSize:13,color:"#94a3b8" }}>No entries.</div> : (
          <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
            <thead><tr>{["Date","Machine","Dur.","Loss kg","Eff.","Reason","Action"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{filtMaint.map((r,i)=>(
              <tr key={i} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
                <td style={td}>{r.date}</td>
                <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.machine}</td>
                <td style={{ ...td,color:C.red.bg,fontWeight:500 }}>{r.durationMins}m</td>
                <td style={{ ...td,color:C.amber.bg }}>{(r.lossKg||0).toFixed(2)}</td>
                <td style={td}><span style={{ padding:"2px 6px",borderRadius:10,fontSize:10,background:r.durationMins<60?C.teal.light:C.red.light,color:r.durationMins<60?C.teal.dark:C.red.dark }}>{((SHIFT_HRS*60-r.durationMins)/(SHIFT_HRS*60)*100).toFixed(0)}%</span></td>
                <td style={td}>{r.reason}</td>
                <td style={td}>{r.actionTaken||"—"}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* Consolidated rows — hooks called at top level of component */
function ConsolidatedRows({ data, period, date, month, quarter, year }) {
  const r0 = useReportData(data, COMPANIES[0], period, date, month, quarter, year);
  const r1 = useReportData(data, COMPANIES[1], period, date, month, quarter, year);
  const r2 = useReportData(data, COMPANIES[2], period, date, month, quarter, year);
  const rows = [
    { company:COMPANIES[0], ...r0 },
    { company:COMPANIES[1], ...r1 },
    { company:COMPANIES[2], ...r2 },
  ];
  return (
    <SectionCard title="All Companies — Consolidated" color="blue">
      <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
        <thead><tr>{["Company","Kg","Revenue (₹)","Expense (₹)","Profit (₹)","₹/kg"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r,i)=>(
            <tr key={r.company} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{r.company}</td>
              <td style={{ ...td,color:C.blue.bg }}>{r.totalKg.toFixed(2)}</td>
              <td style={{ ...td,color:C.teal.bg,fontWeight:500 }}>₹{r.totalRevenue.toFixed(0)}</td>
              <td style={{ ...td,color:C.red.bg }}>₹{r.totalExp.toFixed(0)}</td>
              <td style={{ ...td,fontWeight:500,color:r.profit>=0?C.green.bg:C.red.bg }}>₹{r.profit.toFixed(0)}</td>
              <td style={td}>₹{r.perKg.toFixed(2)}</td>
            </tr>
          ))}
          <tr style={{ background:"#f1f5f9" }}>
            <td style={{ ...td,fontWeight:600 }}>Grand Total</td>
            {[
              rows.reduce((s,r)=>s+r.totalKg,0).toFixed(2),
              "₹"+rows.reduce((s,r)=>s+r.totalRevenue,0).toFixed(0),
              "₹"+rows.reduce((s,r)=>s+r.totalExp,0).toFixed(0),
              "₹"+rows.reduce((s,r)=>s+r.profit,0).toFixed(0),
              "—",
            ].map((v,i)=><td key={i} style={{ ...td,fontWeight:600 }}>{v}</td>)}
          </tr>
        </tbody>
      </table>
    </SectionCard>
  );
}

function ReportConsolidated({ data }) {
  const [period,  setPeriod]  = useState("monthly");
  const [date,    setDate]    = useState(today());
  const [month,   setMonth]   = useState(today().slice(0,7));
  const [quarter, setQuarter] = useState("Q1");
  const [year,    setYear]    = useState(new Date().getFullYear().toString());
  const lp = { period, setPeriod, date, setDate, month, setMonth, quarter, setQuarter, year, setYear };
  return (
    <div>
      <PeriodFilter {...lp} />
      <ConsolidatedRows data={data} period={period} date={date} month={month} quarter={quarter} year={year} />
    </div>
  );
}

/* ── Settings ── */
function Settings({ data, upd, unlocked, setUnlocked, pwInput, setPwInput, pwError, setPwError, showToast }) {
  const unlock = () => { if(pwInput===SETTINGS_PASSWORD){setUnlocked(true);setPwError("");}else setPwError("Incorrect password"); };
  if(!unlocked) return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:300, gap:16 }}>
      <div style={{ width:64, height:64, borderRadius:"50%", background:C.red.light, display:"flex", alignItems:"center", justifyContent:"center" }}>
        <i className="ti ti-lock" style={{ fontSize:28, color:C.red.bg }} />
      </div>
      <div style={{ fontWeight:500, fontSize:15 }}>Settings are password protected</div>
      <input type="password" placeholder="Enter password" value={pwInput} onChange={e=>setPwInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&unlock()} style={{ textAlign:"center" }} />
      {pwError && <div style={{ fontSize:12,color:C.red.bg }}>{pwError}</div>}
      <button onClick={unlock} style={colorBtn(C.red)}>Unlock Settings</button>
    </div>
  );
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:"1rem" }}>
        <button onClick={()=>setUnlocked(false)} style={{ ...colorBtn(C.red), padding:"5px 14px", fontSize:12 }}>🔒 Lock Settings</button>
      </div>
      <SectionCard title="EB Rate" color="amber">
        <label style={lbl}>Rate per unit (₹)<input type="number" value={data.ebRate} onChange={e=>upd(d=>d.ebRate=+e.target.value)} style={{ width:120 }} /></label>
      </SectionCard>
      <SectionCard title="Winding Machine Rates" color="pink">
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:4 }}>
          <label style={lbl}>Cheese Winding Rate (₹/kg)<input type="number" value={data.windingRates?.cheese||0} onChange={e=>upd(d=>{ if(!d.windingRates) d.windingRates={cheese:0,cone:0}; d.windingRates.cheese=+e.target.value; })} style={{ width:130 }} /></label>
          <label style={lbl}>Cone Winding Rate (₹/kg)<input type="number" value={data.windingRates?.cone||0} onChange={e=>upd(d=>{ if(!d.windingRates) d.windingRates={cheese:0,cone:0}; d.windingRates.cone=+e.target.value; })} style={{ width:130 }} /></label>
        </div>
      </SectionCard>
      <SectionCard title="Doubling Machine Rates" color="green">
        <DoublingRates data={data} upd={upd} showToast={showToast} />
      </SectionCard>
      <SectionCard title="Clients" color="purple">
        <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginBottom:10 }}>
          {data.clients.map((cl,i)=>(
            <span key={i} style={{ background:C.purple.light, color:C.purple.dark, padding:"4px 12px", borderRadius:20, fontSize:12, display:"flex", alignItems:"center", gap:6 }}>
              {cl}
              <button onClick={()=>upd(d=>d.clients.splice(i,1))} style={{ border:"none", background:"none", cursor:"pointer", color:C.red.bg, fontSize:14, padding:0, lineHeight:1 }}>×</button>
            </span>
          ))}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <input id="newClient" placeholder="Add client name" style={{ fontSize:12 }} onKeyDown={e=>{ if(e.key==="Enter"&&e.target.value.trim()){upd(d=>d.clients.push(e.target.value.trim()));e.target.value="";}}} />
          <button onClick={()=>{ const el=document.getElementById("newClient"); if(el&&el.value.trim()){upd(d=>d.clients.push(el.value.trim()));el.value="";}}} style={colorBtn(C.purple)}>Add</button>
        </div>
      </SectionCard>
      <SectionCard title="Labour Wages" color="coral">
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["ID","Name","Daily Wage (₹)"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{data.labour.map((l,i)=>(
            <tr key={l.id} style={{ background:i%2===0?"#f8fafc":"#fff" }}>
              <td style={td}>{l.id}</td>
              <td style={td}><input value={l.name} onChange={e=>upd(d=>d.labour[i].name=e.target.value)} style={{ border:"none",background:"transparent",fontSize:12,width:"100%",color:"var(--color-text-primary)" }} /></td>
              <td style={td}><input type="number" value={l.dailyWage} onChange={e=>upd(d=>d.labour[i].dailyWage=+e.target.value)} style={{ width:80 }} /></td>
            </tr>
          ))}</tbody>
        </table>
      </SectionCard>
      <SectionCard title="Machine Configuration" color="blue">
        <table style={{ width:"100%",fontSize:12,borderCollapse:"collapse" }}>
          <thead><tr>{["Machine","RPM","Count","Blend","TPI","Spindles"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{MACHINES.map((m,mi)=>{ const s=data.machineSettings[m.id]||{}; return (
            <tr key={m.id} style={{ background:mi%2===0?"#f8fafc":"#fff" }}>
              <td style={{ ...td,fontWeight:500,color:C.blue.dark }}>{m.name}</td>
              {["rpm","count","blend","tpi","spindles"].map(k=>(
                <td key={k} style={td}><input value={s[k]||""} onChange={e=>upd(d=>d.machineSettings[m.id][k]=["rpm","tpi","spindles"].includes(k)?+e.target.value:e.target.value)} style={{ border:"none",background:"transparent",fontSize:12,width:"100%",color:"var(--color-text-primary)" }} /></td>
              ))}
            </tr>
          );})}
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
}
