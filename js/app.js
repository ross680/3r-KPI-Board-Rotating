/* 3R KPI board app. Grading is in js/scoring.js. Settings are in js/settings.js. */
const SETTINGS = window.BOARD_SETTINGS;
const Sc = window.Scoring;
const {
  DEFAULT_SHEET, XLSX_MIME, DRIVE, DL_TOOL, MONTHS, METRICS, SALES_METRICS, APP_METRICS,
  SLIDES, INSTALL_HOURS, LOGO_FILE, LOGO_PDF, SHEET_TABS, HUB_URL, defaultCfg,
  TIMEZONE, STALE_HOURS
} = SETTINGS;
const num = Sc.num, bool = Sc.bool, toDate = Sc.toDate, key = Sc.key, money = Sc.money, pct = Sc.pct;
const fmtM = Sc.fmtM, initials = Sc.initials, firstName = Sc.firstName, hashStr = Sc.hashStr, sumTo = Sc.sumTo;
const periodLabel = Sc.periodLabel;
const monthName = () => Sc.monthName(Sc.nyNow());
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let toastT; const toast = m => { const t=$("#toast"); if(!t) return; t.textContent=m; t.classList.add("on"); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("on"),2600); };
const ago = ms => { if(!ms) return "never"; const s=(Date.now()-ms)/1000; if (s<90) return "just now"; if (s<3600) return Math.round(s/60)+" min ago"; if (s<86400) return Math.round(s/3600)+" hr ago"; return new Date(ms).toLocaleDateString("en-US",{timeZone:TIMEZONE}); };
function gradeClass(g){ return g ? "g"+g : "gNA"; }
function gradeText(g){ return g || "—"; }
function scoreText(n){ return n==null ? "—" : n; }
function stored(k){ try{ return localStorage.getItem(k)||""; }catch(_){ return ""; } }
function rememberQuery(){
  const q=new URLSearchParams(location.search);
  const hub=q.get("hub"), tok=q.get("t"), sheetKeyQ=q.get("key");
  try{
    if(hub) localStorage.setItem("3r-hub-url", hub);
    if(tok) localStorage.setItem("3r-hub-t", tok);
    if(sheetKeyQ) localStorage.setItem("3r-sheet-key", sheetKeyQ);
    if(hub && tok) localStorage.setItem("3r-data-mode", "hub");
    if(q.get("mode")==="sheet") localStorage.setItem("3r-data-mode", "sheet");
  }catch(_){}
  if(hub||tok||sheetKeyQ){
    q.delete("hub"); q.delete("t"); q.delete("key");
    const s=q.toString();
    history.replaceState(null,"", location.pathname+(s?"?"+s:"")+location.hash);
  }
}
function sheetKey(){ return stored("3r-sheet-key") || SETTINGS.SHEET_KEY_FALLBACK || ""; }
function staleNow(){ return !!(S.snap && Sc.isStale(S.snapAt, Date.now(), STALE_HOURS)); }
function startData(){
  rememberQuery();
  const storage={};
  ["3r-data-mode","3r-hub-url","3r-hub-t"].forEach(k=>{ storage[k]=stored(k); });
  if (Sc.chooseDataMode({search:location.search, storage, settings:SETTINGS})==="hub") hubMode();
  else sheetMode();
}

/* ===================== state ===================== */
const S = {
  snap:null, snapSource:"", snapAt:0,
  techs:{}, cfg:defaultCfg(),
  canEdit:false, isOwner:false,
  db:null, assets:null, mcp:null,
  sync:{state:"idle", msg:"Connecting…"},
  route: location.hash.replace("#","") || "",
  period:"mtd", sel:null, adminTab:"score",
  slide:0, cycle:0, paused:false
};
function boardCtx(){ return { snap:S.snap, techs:S.techs, cfg:S.cfg, now: Sc.nyNow() }; }
const statsFor = (t,P,m) => Sc.statsFor(t,P,m,boardCtx());
const coStats = (P,m) => Sc.coStats(P,m,boardCtx());
const roleOf = t => Sc.roleOf(t, boardCtx());
const roster = (forBoard, which) => Sc.roster(forBoard, which, boardCtx(), S.period);
const salesRoster = forBoard => Sc.salesRoster(forBoard, boardCtx(), S.period);
const buildSnapshot = (wb, now) => Sc.buildSnapshot(wb, now||Sc.nyNow());


/* ===================== rendering helpers ===================== */
const HEADSHOTS = { nick:"img/techs/nick.webp", kaio:"img/techs/kaio.webp", mitchell:"img/techs/mitch.webp", mitch:"img/techs/mitch.webp", bryan:"img/techs/bryan.webp", david:"img/techs/david.webp", nolan:"img/techs/nolan.webp", jack:"img/techs/jack.webp", justin:"img/techs/justin.webp" };
function headshotFor(k, name){
  const t=(S.snap&&S.snap.techs&&S.snap.techs[k])||{};
  const meta=(S.techs&&S.techs[k])||{};
  const first=String(Sc.firstName(name||t.full||meta.display||k)||"").toLowerCase();
  if(HEADSHOTS[first]) return HEADSHOTS[first];
  const tokens=String([k,name,t.full,meta.display].filter(Boolean).join(" ")).toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for(let i=0;i<tokens.length;i++) if(HEADSHOTS[tokens[i]]) return HEADSHOTS[tokens[i]];
  return "";
}
const photoUrl = (k, name) => {
  const local=headshotFor(k, name);
  if(local) return local;
  const id=(S.techs[k]||{}).photo;
  if(!id || /drive\.google\.com/i.test(String(id))) return "";
  return /^(https?:\/\/|data:image\/)/.test(id)?id:"";
};
const faceImg = (url, name, cls) => `<div class="av ${cls||""}"><img src="${esc(url)}" alt="" data-i="${esc(initials(name))}" onerror="this.parentNode.textContent=this.dataset.i"></div>`;
const av = (k, name, cls) => { const u=photoUrl(k, name); return u?faceImg(u, name, cls):`<div class="av ${cls||""}">${esc(initials(name))}</div>`; };
function logoSrc(){ return S.cfg.logoId ? "/_blob/"+S.cfg.logoId : ((S.portalLogo&&S.portalLogo.mark) || S.logoData || ""); }
function logoHTML(line){
  if (!S.cfg.logoId && S.portalLogo && S.portalLogo.mark){
    const P=S.portalLogo;
    return `<span class="bmark"><img src="${esc(P.mark)}" alt="3R"></span><span class="bword">${P.word?`<span class="bwm"><img src="${esc(P.word)}" alt="Plumbing & Mechanical"></span>`:""}<span class="bnm">${esc(line||"KPI board")}</span></span>`;
  }
  const src=logoSrc(); if(!src) return `<div class="logo-txt" aria-label="3R">3<b>R</b></div>`;
  return `<span class="${S.cfg.logoPlate!==false?"logo-plate":""}"><img class="logo" src="${esc(src)}" alt="3R Plumbing & Mechanical" onerror="this.closest('.brand').classList.add('nologo')"></span>`; }
function brandHTML(){
  if (S.portalLogo && S.portalLogo.mark && !S.cfg.logoId) return logoHTML("KPI board & scorecard");
  const logo = logoHTML();
  return `${logo}<div class="brand-sub"><strong>${logoSrc()?"Tech performance":"Plumbing &amp; Mechanical"}</strong>${logoSrc()?"Scorecard and KPI board":"Tech performance"}</div>`;
}

/* ===================== BOARD ===================== */
let slideTimer=null;
const WX = c => { c=+c; if(c===0) return ["☀️","Clear"]; if(c<=2) return ["🌤️","Partly cloudy"]; if(c===3) return ["☁️","Cloudy"]; if(c===45||c===48) return ["🌫️","Fog"];
  if(c>=51&&c<=57) return ["🌦️","Drizzle"]; if((c>=61&&c<=67)||(c>=80&&c<=82)) return ["🌧️","Rain"]; if((c>=71&&c<=77)||c===85||c===86) return ["🌨️","Snow"]; if(c>=95) return ["⛈️","Thunderstorms"]; return ["🌡️","—"]; };
const dayName = iso => { const today=Sc.nyYMD(Sc.nyNow()); if(iso===today) return "Today"; if(iso===Sc.nyYMD(Sc.addNyDays(Sc.nyNow(),1))) return "Tomorrow"; const d=new Date(iso+"T12:00:00Z"); return d.toLocaleDateString("en-US",{weekday:"short", timeZone:"UTC"}); };
// Per-TV slide sets. ?tv=left or ?tv=right picks a group from TV_GROUPS in js/settings.js;
// ?slides=goal,lb picks exact slides. No parameter keeps every slide, so existing TVs do not change.
function tvSlideFilter(){
  try{
    const q=new URLSearchParams(location.search);
    const only=String(q.get("slides")||"").split(",").map(x=>x.trim()).filter(Boolean);
    if (only.length) return only;
    const g=(SETTINGS.TV_GROUPS||{})[String(q.get("tv")||"").trim().toLowerCase()];
    return (g && g.length) ? g : null;
  }catch(e){ return null; }
}
function activeSlides(){
  const all=allActiveSlides();
  const f=tvSlideFilter(); if (!f) return all;
  const out=all.filter(s=>f.indexOf(s.k)>=0);
  return out.length ? out : all;
}
function allActiveSlides(){
  const out=[]; const on=S.cfg.slides||{}; const snap=S.snap; const ok=k=>on[k]!==false;
  if (ok("goal")) out.push({k:"goal"});
  try {
    if (ok("calls") && snap && Sc.callCenterView(snap, Sc.nyNow()).show) out.push({k:"calls"});
    if (ok("calls2") && snap && snap.callCenter && ((snap.callCenter.weeks && snap.callCenter.weeks.length) || (snap.callCenter.days && snap.callCenter.days.length > 1))) out.push({k:"calls2"});
  } catch (e) {}
  if (ok("trend") && snap && snap.jobRows) out.push({k:"trend"});
  if (ok("all")) out.push({k:"all"});
  if (ok("svcboard") && snap && snap.scorecard && snap.scorecard.service && snap.scorecard.service.length) out.push({k:"svcboard"});
  if (ok("instboard") && snap && snap.scorecard && snap.scorecard.install && snap.scorecard.install.length) out.push({k:"instboard"});
  if (ok("bigticket") && snap && snap.scorecard && snap.scorecard.service && snap.scorecard.service.length) out.push({k:"bigticket"});
  if (ok("lb")) out.push({k:"lb"});
  if (ok("unpaid") && snap && snap.unpaid && snap.unpaid.totalN) out.push({k:"unpaid"});
  if (ok("flips")) out.push({k:"flips"});
  if (ok("mem") && snap && snap.techs) out.push({k:"mem"});
  try {
    if (ok("contest") && snap && Sc.raceStandings(snap, boardCtx()).active) out.push({k:"contest"});
  } catch (e) {}
  if (ok("stats") && snap) out.push({k:"stats"});
  if (ok("spot")) out.push({k:"spot"});
  try {
    if (ok("leads") && snap && snap.techs && Object.values(snap.techs).some(t=>t && t.y && sumTo(t.y.leads,11)>0)) out.push({k:"leads"});
  } catch (e) {}
  if (ok("ytd")) out.push({k:"ytd"});
  if (ok("wx") && snap && snap.weather) out.push({k:"wx"});
  if (ok("rv") && snap && ((snap.reviews && snap.reviews.length) || snap.reviewRows)) out.push({k:"rv"});
  if (ok("ann") && snap && Array.isArray(snap.anns)) snap.anns.forEach((a,i)=>{ if(a) out.push({k:"ann", i}); });
  if (snap && Array.isArray(snap.updates)) snap.updates.forEach((u,i)=>{ if(u && u.type!=="ticker") out.push({k:"upd", i}); });
  try {
    if (ok("sales") && snap && salesRoster(true).length) out.splice(Math.min(3,out.length),0,{k:"sales"});
  } catch (e) {}
  let spots=[];
  try {
    if (ok("celebrate") && snap) {
      const deck=Sc.spotlightDeck(Sc.activeSpotlight(snap.spotlight, boardCtx()));
      spots=deck.map((_,i)=>({k:"celebrate", i}));
    }
  } catch (e) {}
  try {
    const woven=Sc.weaveSpotlight(out, spots);
    return woven.length?woven:[{k:"goal"}];
  } catch (e) { return out.length?out:[{k:"goal"}]; }
}
function paceNote(){
  const P=S.cfg.boardPeriod||"mtd";
  if(!SETTINGS.RULES.prorateMtdTargets || P==="ytd" || P==="l30") return "";
  const p=Sc.nyParts(Sc.nyNow());
  const dim=Sc.daysInMonth(p.y, p.m);
  const days=Math.max(p.d, Math.min(dim, +SETTINGS.RULES.mtdMinDays||0));
  return ` · graded to day ${Math.min(dim, days)} of ${dim}`;
}
const bigSmall = (big, small) => `<b class="num">${big}</b><span class="num">${small}</span>`;
function slideHTML(sl){
  const snap=S.snap;
  if (!snap) return `<div class="empty-tv"><div><b>Loading the board</b>${esc(S.sync.msg)}</div></div>`;
  const G=snap.goals, P=S.cfg.boardPeriod, grades=S.cfg.tvGrades!==false;
  const now=Sc.nyNow(), pace=Sc.monthPace(now);
  if (sl.k==="goal"){
    const c=coStats("mtd"); const goal=(G.monthly_rev||{}).v||0, rev=c.rev, sold=c.sold;
    const ps=Sc.paceStatus(rev, goal, now); const p=ps.pct; const memG=(G.memberships||{}).v||0, mem=snap.leaderSums.mem_mtd||0; const wk=(G.weekly||{}).v||0;
    const goalZone=p==null?"":Sc.metricZone(rev, goal*(ps.pace||0), false);
    const iG=(G.install_rev||{}).v, sG=(G.service_rev||{}).v; const cm=coStats(null, snap.month);
    const split = (iG||sG) && snap.jobRows ? `<div class="split">${[["Install revenue",cm.instRev,iG],["Service revenue",cm.svcRev,sG]].filter(x=>x[2]).map(([n,v,g])=>`<div><div class="sp-top"><span>${n}</span><b class="num">${money(v,true)} <small>of ${money(g,true)}</small></b></div><div class="sp-bar"><i style="width:${Math.min(100,v/g*100)}%"></i><em style="left:${pace*100}%"></em></div></div>`).join("")}</div>` : "";
    return `<div class="kicker">${esc(monthName())} revenue goal</div>
      ${colorLegend()}
      <div class="goal-big"><div class="goal-num num${goalZone?" z-"+goalZone:""}">${money(rev,true)}</div><div class="goal-of">of <b>${money(goal,true)}</b> goal<br>${p==null?"No monthly revenue goal set":ps.ahead?"Ahead of pace":"Behind pace by "+money(ps.behindBy,true)}</div></div>
      <div class="gbar"><i style="width:${p==null?0:Math.min(100,p*100)}%"></i><div class="pace" style="left:${pace*100}%"><span>Today's pace</span></div><div class="pct num">${p==null?"—":pct(p)}</div></div>
      ${split}
      <div class="tiles">
        <div class="tile"><div class="l">Sold revenue</div><div class="v num">${money(sold,true)}</div><div class="s">this month</div></div>
        <div class="tile"><div class="l">Memberships</div><div class="v num">${mem}<span style="font-size:.5em;color:#9FB1B8"> / ${memG}</span></div><div class="mini"><i style="width:${memG?Math.min(100,mem/memG*100):0}%"></i></div></div>
        <div class="tile"><div class="l">Calls booked</div><div class="v num">${c.booked||0}</div><div class="s">this month</div></div>
        <div class="tile"><div class="l">Weekly target</div><div class="v num">${money(wk,true)}</div><div class="s">${money(Math.max(0,goal-rev),true)} left this month</div></div>
      </div>`;
  }
  if (sl.k==="trend"){
    const M=snap.month, goal=(G.monthly_rev||{}).v||0; const vals=MONTHS.map((_,m)=>m<=M?coStats(null,m).rev:null);
    const sold=MONTHS.map((_,m)=>m<=M?coStats(null,m).sold:null);
    const max=Math.max(goal, ...vals.filter(v=>v!=null), ...sold.filter(v=>v!=null), 1)*1.12; const W=1200,H=520,pl=10,pb=46,bw=W/12;
    const y=v=>H-pb-(v/max)*(H-pb-20); const ytd=vals.reduce((a,b)=>a+(b||0),0);
    const hit=vals.filter((v,m)=>v!=null&&goal&&v>=goal&&m<M).length;
    return `<div class="kicker">${Sc.nyParts(now).y} · ${money(ytd,true)} completed so far</div><div class="big-h">Revenue by month</div>
      <div class="trend"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Monthly revenue chart">
      ${MONTHS.map((mn,m)=>{ const v=vals[m], x=pl+m*bw; const s=sold[m];
        return `${v!=null?`<rect x="${x+bw*.14}" y="${y(v)}" width="${bw*.5}" height="${H-pb-y(v)}" rx="6" fill="${m===M?"#26A4CB":"#1B6F8A"}"/>
        <rect x="${x+bw*.66}" y="${y(s)}" width="${bw*.18}" height="${H-pb-y(s)}" rx="3" fill="#5E747D"/>`:`<rect x="${x+bw*.14}" y="${H-pb-4}" width="${bw*.5}" height="4" fill="#23313A"/>`}
        <text x="${x+bw*.39}" y="${H-12}" text-anchor="middle" fill="${m===M?"#fff":"#8397A0"}" font-size="22" font-weight="700">${mn}</text>
        ${v!=null?`<text x="${x+bw*.39}" y="${y(v)-10}" text-anchor="middle" fill="#fff" font-size="21" font-weight="800">${money(v,true)}</text>`:""}`; }).join("")}
      ${goal?`<line x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="#fff" stroke-width="2" stroke-dasharray="10 8"/><text x="${W-6}" y="${y(goal)-10}" text-anchor="end" fill="#fff" font-size="20" font-weight="700">Goal ${money(goal,true)}</text>`:""}
      </svg></div>
      <div class="tv-legend"><span><i style="background:#26A4CB"></i>Completed revenue</span><span><i style="background:#5E747D"></i>Sold</span>${goal?`<span>Goal hit ${hit} of ${M} full months</span>`:""}</div>`;
  }
  if (sl.k==="svcboard") return serviceBoardHTML(snap);
  if (sl.k==="instboard") return installBoardHTML(snap);
  if (sl.k==="bigticket") return bigTicketHTML(snap);
  if (sl.k==="lb"){
    const R = roster(true);
    if (!R.length) return `<div class="empty-tv"><div><b>No techs on the board yet</b>Add names to the Leaderboard tab or turn techs on in Admin.</div></div>`;
    return `<div class="kicker">${esc(periodLabel(P))}${paceNote()}</div><div class="big-h">Tech leaderboard</div>
      ${colorLegend()}
      <div class="lbh"><span></span><span></span><span style="text-align:left">Tech</span><span>Revenue</span><span>Avg ticket</span><span class="x">Close rate</span><span class="x">Callbacks</span></div>
      <div class="scrollbox"><div class="lb scrollin">${R.map((r,i)=>`<div class="lbr ${i===0?"top":""}">
        <div class="rk num">${i+1}</div>${av(r.t.k,r.name)}
        <div class="nm">${esc(r.name)}<small>${r.st.pts.toLocaleString()} pts · ${r.st.jobs} jobs</small></div>
        <div class="c${zoneClass(r.parts,"rev")}"><b class="num">${money(r.st.rev,true)}</b><span>revenue</span></div>
        <div class="c${zoneClass(r.parts,"avg")}"><b class="num">${r.st.paid?money(r.st.avg):"—"}</b><span>per paid job</span></div>
        <div class="c x${zoneClass(r.parts,"close")}"><b class="num">${r.st.opp?pct(r.st.close):"—"}</b><span>close rate</span></div>
        <div class="c x${zoneClass(r.parts,"cb")}"><b class="num">${r.st.cb}</b><span>callbacks</span></div>
      </div>`).join("")}</div></div>`;
  }
  if (sl.k==="all"){
    const R=[...roster(true), ...roster(true,"sales")].map(r=>({...r, sales:roleOf(r.t)==="sales"}));
    if(!R.length) return "";
    const sm=v=>money(v, Math.abs(v)>=10000);
    // [label, value, relative width] — widths sized to the longest value each column can show
    const cols=[["Revenue","rev",r=>money(r.st.rev,true),1.2],["Avg ticket","avg",r=>r.st.paid?sm(r.st.avg):"—",1.25],["Close rate","close",r=>r.st.opp?pct(r.st.close):"—",1.15],["Sold","sold",r=>money(r.st.sold,true),1.25],["Members","mem",r=>r.st.mem,.9],["Reviews","rv",r=>String(r.st.rv||0),1.05],["Callbacks","cb",r=>r.st.cb,1.05]];
    const gc=`minmax(0,2.5fr) ${cols.map(c=>`minmax(0,${c[3]}fr)`).join(" ")}`;
    return `<div class="kicker">${esc(periodLabel(P))}${paceNote()} · close 45% service, 50% sales · sold $25K techs, $75K sales · reviews 4 a month</div><div class="big-h" style="margin-bottom:1.4vh">Team scoreboard</div>
      ${colorLegend()}
      <div class="am-h" style="grid-template-columns:${gc}"><span style="text-align:left">Name</span>${cols.map(c=>`<span>${c[0]}</span>`).join("")}</div>
      <div class="scrollbox"><div class="scrollin am">${R.map(r=>`<div class="am-r ${r.sales?"sales":""}" style="grid-template-columns:${gc}"><div class="who">${av(r.t.k,r.name)}<b>${esc(r.name)}${r.sales?"<em>Sales</em>":""}</b></div>${cols.map(c=>scoreCell(r,c)).join("")}</div>`).join("")}</div></div>`;
  }
  if (sl.k==="stats"){
    const R = roster(true).map(r=>({...r, y:statsFor(r.t,"ytd"), m:statsFor(r.t,"mtd")}));
    if (!R.length) return "";
    const cols=[["Revenue",s=>money(s.rev,true)],["Sold",s=>money(s.sold,true)],["Avg ticket",s=>s.paid?money(s.avg):"—"],["Close rate",s=>s.opp?pct(s.close):"—"],["Leads",s=>s.leads],["Members",s=>s.mem],["Reviews",s=>s.rv],["Callbacks",s=>s.cb]];
    return `<div class="kicker">Big number = ${esc(monthName())} · small = year to date</div><div class="big-h">Stat sheet</div>
      <div class="st-t"><div class="st-h"><span></span>${cols.map(c=>`<span>${c[0]}</span>`).join("")}</div>
      <div class="scrollbox"><div class="scrollin">${R.map(r=>`<div class="st-r"><div class="who">${av(r.t.k,r.name)}<b>${esc(r.name)}</b></div>${cols.map(c=>`<div class="c">${bigSmall(c[1](r.m), c[1](r.y))}</div>`).join("")}</div>`).join("")}</div></div></div>`;
  }
  if (sl.k==="spot"){
    const R = roster(true); if(!R.length) return `<div class="empty-tv"><div><b>No spotlight yet</b>Waiting for tech data.</div></div>`;
    const idx = S.cfg.spotMode==="top" ? 0 : (S.cycle||0) % R.length; const r=R[idx];
    const m=statsFor(r.t,"mtd"), y=statsFor(r.t,"ytd");
    const cells=[["Revenue","rev",money(m.rev,true),money(y.rev,true)],["Sold","sold",money(m.sold,true),money(y.sold,true)],["Avg ticket","avg",m.paid?money(m.avg):"—",y.paid?money(y.avg):"—"],["Close rate","close",m.opp?pct(m.close):"—",y.opp?pct(y.close):"—"],["Points","",m.pts.toLocaleString(),y.pts.toLocaleString()],["Leads","leads",m.leads,y.leads],["Memberships","mem",m.mem,y.mem],["Callbacks","cb",m.cb,y.cb]];
    return `<div class="kicker">${idx===0?"#1 tech":"Tech spotlight · #"+(idx+1)} · ${esc(periodLabel(P).toLowerCase())}</div>
      ${colorLegend()}
      <div class="spot">${av(r.t.k,r.name)}
      <div style="min-width:0"><div class="nm">${esc(r.name)}</div>
        <div class="sp-grid">${cells.map(c=>`<div class="tile${zoneClass(r.parts,c[1])}"><div class="l">${c[0]}</div><div class="v num">${c[2]}</div><div class="s num">${c[3]} YTD</div></div>`).join("")}</div></div></div>`;
  }
  if (sl.k==="leads"){
    const R = roster(true,"all").map(r=>({...r, lm:statsFor(r.t,"mtd").leads, ly:statsFor(r.t,"ytd").leads, l30:statsFor(r.t,"l30").leads})).sort((a,b)=>b.l30-a.l30||b.ly-a.ly||String(a.name).localeCompare(String(b.name)));
    const max=Math.max(1,...R.map(r=>r.l30));
    return `<div class="kicker">Last 30 days · counts jobs where the tech is lead generated by</div><div class="big-h">Leads turned over</div>
      <div class="scrollbox"><div class="ld scrollin">${R.map((r,i)=>`<div class="ld-r ${i===0&&r.l30?"top":""}"><div class="rk num">${i+1}</div>${av(r.t.k,r.name)}<div class="nm">${esc(r.name)}</div><div class="ld-bar"><i style="width:${r.l30/max*100}%"></i></div><div class="c">${bigSmall(r.l30, r.ly+" YTD")}</div></div>`).join("")}</div></div>`;
  }
  if (sl.k==="ytd"){
    const Y=snap.ytdGoals, L=snap.leaderSums, yp=Sc.yearPace(now);
    const cy=coStats("ytd"); const useC = snap.jobRows && S.cfg.coSource!=="actuals";
    const rows=[["Revenue",useC?cy.rev:(L.rev_ytd||0),(Y.rev_ytd||{}).v,"$"],["Sold revenue",useC?cy.sold:(L.sold_ytd||0),(Y.sold_ytd||{}).v,"$"],["Memberships",L.mem_ytd||0,(Y.mem_ytd||{}).v,"#"],["Google reviews",L.rv_ytd||0,(Y.rv_ytd||{}).v,"#"]].filter(r=>r[2]);
    return `<div class="kicker">${Sc.nyParts(now).y} goals · white line is where we should be today</div><div class="big-h">Year to date</div><div class="ytd">${rows.map(([n,v,g,f])=>`<div class="yrow"><div class="top"><div class="nm">${n}</div><div class="val num">${f==="$"?money(v,true):v} <small>of ${f==="$"?money(g,true):g} · ${pct(v/g)}</small></div></div><div class="bar"><i style="width:${Math.min(100,v/g*100)}%"></i><div class="pace" style="left:${yp*100}%"></div></div></div>`).join("")}</div>`;
  }
  if (sl.k==="wx"){
    const w=snap.weather; const [ic,lbl]=WX(w.c); const days=w.days.slice(0,6);
    const lows=days.map(d=>d.lo).filter(n=>isFinite(n)), highs=days.map(d=>d.hi).filter(n=>isFinite(n));
    const minLo=lows.length?Math.min(...lows):null, maxHi=highs.length?Math.max(...highs):null;
    const alert = minLo==null ? "" : minLo<=20 ? `Hard freeze coming (${minLo}°). Expect frozen and burst pipe calls, no-heat calls, and check truck water lines.` :
      minLo<=32 ? `Freezing nights ahead (${minLo}°). Heating calls and frozen lines likely.` :
      maxHi>=90 ? `Heat wave (${maxHi}°). Expect no-cool calls. Push AC tune-ups and water breaks.` :
      maxHi>=85 ? `Hot stretch (${maxHi}°). AC calls will pick up.` :
      days.some(d=>d.p>=70) ? `Heavy rain likely. Sump pump and backup calls may spike.` : "";
    return `<div class="kicker">${esc(w.place)} weather</div>
      <div class="wx-now"><div class="wx-ic">${ic}</div><div><div class="wx-t num">${Math.round(w.t)}°</div><div class="wx-l">${lbl} · feels like ${Math.round(w.f)}° · wind ${Math.round(w.w)} mph</div></div></div>
      ${alert?`<div class="wx-alert">${esc(alert)}</div>`:""}
      <div class="wx-days">${days.map(d=>{const [i2,l2]=WX(d.c); return `<div class="tile"><div class="l">${esc(dayName(d.d))}</div><div class="wx-di">${i2}</div><div class="v num">${Math.round(d.hi)}°<span class="lo"> ${Math.round(d.lo)}°</span></div><div class="s">${esc(l2)} · ${Math.round(d.p)}% rain</div></div>`;}).join("")}</div>`;
  }
  if (sl.k==="unpaid") return unpaidSlideHTML(snap);
  if (sl.k==="rv") return reviewSlideHTML(snap);
  if (sl.k==="upd"){
    const u=snap.updates[sl.i]; if(!u) return "";
    if (u.type==="shoutout" && u.tech && snap.techs[u.tech] && !Sc.techIsHidden(snap.techs[u.tech], boardCtx())){ const nm=Sc.displayName(snap.techs[u.tech], snap.techs, S.techs[u.tech]||{});
      return `<div class="kicker">${esc(u.title||"Shout-out")}</div><div class="spot">${av(u.tech,nm)}<div style="min-width:0"><div class="nm">${esc(nm)}</div><div class="ann" style="flex:none"><div class="msg" style="font-size:6vh">${esc(u.m)}</div></div></div></div>`; }
    return `<div class="ann">${u.ic?`<div class="ic">${esc(u.ic)}</div>`:""}${u.title?`<div class="badge">${esc(u.title)}</div>`:""}<div class="msg">${esc(u.m)}</div></div>`;
  }
  if (sl.k==="sales"){
    const R=salesRoster(true).map(r=>({...r, m:statsFor(r.t,"mtd")}));
    const gc="5vh minmax(0,1.7fr) repeat(7,minmax(0,1fr))";
    const g=paceGoals();
    const soldCell=(r)=>{
      const target=(r.parts&&r.parts.sold&&r.parts.sold.target)||0;
      const zone=(r.parts&&r.parts.sold&&r.parts.sold.zone)||"";
      return `<div class="c${zone?" z-"+zone:""}">${bigSmall(money(r.m.sold,true), target?`of ${moneyGoal(target)}`:"this month")}</div>`;
    };
    const closeCell=(r)=>{
      const target=r.side==="sales"?g.closeSales:g.closeService;
      const zone=r.m.estN?Sc.metricZone(r.m.estClose, target, false):"";
      return `<div class="c${zone?" z-"+zone:""}">${bigSmall(r.m.estN?pct(r.m.estClose):"—", `of ${pct(target)}`)}</div>`;
    };
    return `<div class="kicker">Everyone's sales · ${esc(monthName())} big · close goal ${pct(g.closeSales)} sales, ${pct(g.closeService)} service</div><div class="big-h">Sales board</div>
      ${colorLegend()}
      <div class="st-t"><div class="st-h" style="grid-template-columns:${gc}"><span></span><span></span><span>Sold</span><span>Sold #</span><span>Close %</span><span>Avg sale</span><span>Estimates</span><span>Open pipeline</span><span>Members</span></div>
      <div class="scrollbox"><div class="scrollin">${R.map((r,i)=>`<div class="st-r ${i===0&&r.m.sold?"top":""}" style="grid-template-columns:${gc}"><div class="rk num">${i+1}</div><div class="who">${av(r.t.k,r.name)}<b>${esc(r.name)}${r.side==="sales"?"<em>Sales</em>":r.side==="apprentice"?"<em>Apprentice</em>":"<em>Tech</em>"}</b></div>
        ${soldCell(r)}<div class="c">${bigSmall(r.m.soldN,r.y.soldN)}</div>${closeCell(r)}<div class="c">${bigSmall(r.m.soldN?money(r.m.avgSale,true):"—",r.y.soldN?money(r.y.avgSale,true):"—")}</div><div class="c">${bigSmall(r.m.estN,r.y.estN)}</div><div class="c">${bigSmall(r.m.openN,money(r.m.openAmt,true))}</div><div class="c">${bigSmall(r.m.mem,r.y.mem)}</div></div>`).join("")}</div></div></div>`;
  }
  if (sl.k==="mem") return fieldSlideHTML(snap);
  if (sl.k==="calls") return callSlideHTML(snap, now);
  if (sl.k==="calls2") return callTrendHTML(snap, now);
  if (sl.k==="flips") return flipSlideHTML(snap, now);
  if (sl.k==="contest") return contestSlideHTML(snap, now);
  if (sl.k==="celebrate"){
    try {
      const deck=Sc.spotlightDeck(Sc.activeSpotlight(snap.spotlight, boardCtx()));
      return celebrateHTML(deck[sl.i]);
    } catch (e) { return ""; }
  }
  if (sl.k==="ann"){
    const a=snap.anns[sl.i]; if(!a) return "";
    if (a.welcome) return welcomeHTML(a);
    const msg=a.message||a.m||"", detail=a.detail||a.s||"", icon=a.icon||a.ic||"", badge=a.badge||a.b||(a.priority==="high"?"Priority":"");
    const badgeCls=a.example?"badge example":(a.priority==="high"?"badge high":"badge");
    return `<div class="ann">${icon?`<div class="ic">${esc(icon)}</div>`:""}${badge?`<div class="${badgeCls}">${esc(badge)}</div>`:""}<div class="msg">${esc(msg)}</div>${detail?`<div class="sub">${esc(detail)}</div>`:""}</div>`;
  }
  return "";
}
function zoneClass(parts, key){
  const z=parts&&parts[key]&&parts[key].zone;
  return z?" z-"+z:"";
}
function scoreCell(r, c){
  const key=c[1], g=paceGoals();
  const part=r.parts&&r.parts[key];
  let zone=part&&part.zone||"";
  let target=part&&isFinite(+part.target)?+part.target:null;
  if(key==="close"){
    target=r.sales?g.closeSales:g.closeService;
    zone=r.st.opp?Sc.metricZone(r.st.close, target, false):"";
  } else if(key==="rv" && !(target>0)){
    target=g.reviewsMonth*Sc.mtdFraction(Sc.nyNow());
    zone=Sc.metricZone(r.st.rv||0, target, false);
  }
  const sub=(key==="close"||key==="sold"||key==="rv")&&target>0
    ? `<small>of ${key==="close"?pct(target):key==="sold"?moneyGoal(target):countTxt(target)}</small>` : "";
  return `<div class="c num${zone?" z-"+zone:""}">${c[2](r)}${sub}</div>`;
}
function colorLegend(){
  return `<div class="zlegend"><span class="z-great">★ Crushing it (15%+ over goal)</span><span class="z-good">On goal</span><span class="z-warn">Close (within 15%)</span><span class="z-bad">Below goal</span></div>`;
}
function pct1(n){
  if(n==null||!isFinite(+n)) return "—";
  const v=Math.round(+n*1000)/10;
  return (v%1?v.toFixed(1):String(v))+"%";
}
function laborZone(kind, n){
  if(n==null||!isFinite(+n)) return "";
  const green=kind==="sales"?0.2:0.19;
  const yellow=kind==="sales"?0.3:0.25;
  if(n<=green*0.85) return "great";
  if(n<=green) return "good";
  if(n<=yellow) return "warn";
  return "bad";
}
function laborFor(snap, name){
  const lab=snap&&snap.labor;
  if(!lab||!lab.people) return null;
  const id=String(name||"").trim().toLowerCase();
  return lab.people[id]||null;
}
function laborBits(snap, name){
  const row=laborFor(snap, name);
  if(!row) return "";
  const through=row.through?nyShort(row.through):"";
  const cell=(label, kind, n)=>n==null?"":`<div class="sc-m z-${laborZone(kind,n)}"><span>${label}${through?" through "+esc(through):""}</span><b class="num">${pct1(n)}</b></div>`;
  return cell("Labor of revenue", "revenue", row.revenue)+cell("Labor of sales", "sales", row.sales);
}
function scWhen(card){
  return `${nyShort(card.yStart)}–${nyShort(card.asOf)} · last 4 weeks ${nyShort(card.l4Start)}–${nyShort(card.asOf)}`;
}
function scoreFace(name){
  const techs=(S.snap&&S.snap.techs)||{};
  const k=Sc.matchTech(techs, name)||"";
  if(k) return av(k, name, "sc-av");
  const local=headshotFor("", name);
  if(local) return faceImg(local, name, "sc-av");
  return `<div class="av sc-av">${esc(initials(name||"?"))}</div>`;
}
function teamMark(){
  const src=logoSrc();
  if(src) return `<div class="sc-logo"><img src="${esc(src)}" alt="3R"></div>`;
  return `<div class="av sc-av">3R</div>`;
}
function moneyGoal(n){
  n=+n||0;
  if(Math.abs(n)>=1e6) return "$"+(n/1e6).toFixed(2).replace(/\.?0+$/,"")+"M";
  if(Math.abs(n)>=1000){ const k=n/1000; return "$"+(Math.round(k*10)/10).toFixed(1).replace(/\.0$/,"")+"K"; }
  return money(n);
}
function countTxt(n){
  if(n==null||!isFinite(+n)) return "—";
  const r=Math.round(+n*10)/10;
  return Math.abs(r-Math.round(r))<0.05?String(Math.round(r)):String(r);
}
function paceGoals(){ return (S.cfg&&S.cfg.paceGoals)||SETTINGS.PACE_GOALS; }
function paceNoteLine(){
  return `<div class="sc-note">4-week pace = revenue in the last 4 weeks vs. goal ($29.6K service, $100K install; source: Pivotl targets). ★ = $40K+ service.</div>`;
}
function paceTile(row){
  const z=row.zones&&row.zones.pace?" z-"+row.zones.pace:"";
  let extra="";
  if(row.paceGoal){
    const superRatio=row.paceSuper>0?row.paceSuper/row.paceGoal:1.15;
    const scale=Math.max(1.6, row.pace||0, superRatio);
    const fill=row.pace==null?0:Math.max(0, Math.min(100, row.pace/scale*100));
    const math=row.pace==null?"Not 4 weeks yet":`${moneyGoal(row.l4rev)} last 4 wks · goal ${moneyGoal(row.paceGoal)} · ★ at ${moneyGoal(row.paceSuper)}`;
    extra=`<div class="math">${math}</div><i class="pbar" aria-hidden="true"><em style="width:${fill.toFixed(1)}%"></em><s class="at" style="left:${(100/scale).toFixed(1)}%"></s><s class="star" style="left:${(superRatio/scale*100).toFixed(1)}%"></s></i>`;
  }
  return `<div class="sc-m sc-pace${z}"><div class="row"><span>4-week pace</span><b class="num">${pct1(row.pace)}</b></div>${extra}</div>`;
}
function serviceBoardHTML(snap){
  const card=snap.scorecard;
  const rows=(card.service||[]).concat([card.team]);
  const metric=(row, key, label, text)=>`<div class="sc-m${row.zones&&row.zones[key]?" z-"+row.zones[key]:""}"><span>${label}</span><b class="num">${text}</b></div>`;
  const cards=rows.map(r=>{
    const fresh=r.fresh?`<div class="sc-fresh">${esc(r.fresh)}</div>`:"";
    const face=r.group==="team"?teamMark():scoreFace(r.name);
    return `<div class="sc-card"><div class="sc-head">${face}<div class="sc-id"><div class="nm">${esc(r.label)}</div>${fresh}</div></div>
      ${paceTile(r)}
      ${metric(r,"ticket","Paid ticket", r.ticket==null?"—":money(r.ticket,true))}
      ${metric(r,"conv","Conversion", pct1(r.conv))}
      ${metric(r,"mem","Memberships", `${r.mem} · ${pct1(r.memPct)}`)}
      ${metric(r,"zero","$0 jobs", pct1(r.zeroPct))}
      ${metric(r,"cb","Callbacks", pct1(r.cbPct))}
      ${laborBits(snap, r.name)}
      <div class="sc-context">${r.jobs} jobs · ${money(r.rev,true)} · last 4 weeks ${r.l4jobs} · ${money(r.l4rev,true)}</div>
    </div>`;
  }).join("");
  return `<div class="kicker">Service techs · ${esc(scWhen(card))} · Franco and Jon left out</div>
    <div class="big-h tight">Service scorecard</div>
    ${colorLegend()}
    ${paceNoteLine()}
    <div class="sc-grid cols-4">${cards}</div>`;
}
function installBoardHTML(snap){
  const card=snap.scorecard;
  const metric=(row, key, label, text)=>`<div class="sc-m${row.zones&&row.zones[key]?" z-"+row.zones[key]:""}"><span>${label}</span><b class="num">${text}</b></div>`;
  const cards=(card.install||[]).map(r=>`<div class="sc-card"><div class="sc-head">${scoreFace(r.name)}<div class="sc-id"><div class="nm">${esc(r.label)}</div></div></div>
      ${metric(r,"instTicket","Install ticket", r.instTicket==null?"—":money(r.instTicket,true))}
      ${paceTile(r)}
      ${metric(r,"cb","Service callbacks", pct1(r.cbPct))}
      ${laborBits(snap, r.name)}
      <div class="sc-context">${r.inst} installs · ${money(r.instRev,true)} · year ${r.jobs} jobs · ${money(r.rev,true)} · last 4 weeks ${r.l4jobs} · ${money(r.l4rev,true)}</div>
    </div>`).join("");
  const team=card.team||{};
  const teamCard=`<div class="sc-card"><div class="sc-head">${teamMark()}<div class="sc-id"><div class="nm">Installers</div></div></div>
      <div class="sc-m"><span>Average install ticket</span><b class="num">${team.installerTicket==null?"—":money(team.installerTicket,true)}</b></div>
      <div class="sc-context">Mitch and Bryan only. Goal $12K.</div>
      ${laborBits(snap, "Team")}
    </div>`;
  return `<div class="kicker">Install leads · ${esc(scWhen(card))} · Franco and Jon left out</div>
    <div class="big-h tight">Install scorecard</div>
    ${colorLegend()}
    ${paceNoteLine()}
    <div class="sc-grid cols-3">${cards}${teamCard}</div>`;
}
function bigTicketHTML(snap){
  const card=snap.scorecard;
  const rows=(card.service||[]).concat(card.install||[]);
  const metric=(row, key, label, text)=>`<div class="sc-m${row.zones&&row.zones[key]?" z-"+row.zones[key]:""}"><span>${label}</span><b class="num">${text}</b></div>`;
  const cards=rows.map(r=>`<div class="sc-card"><div class="nm">${esc(r.label)}${r.fresh?`<small>${esc(r.fresh)}</small>`:""}</div>
      ${metric(r,"bigRate","$5K+ quote rate", `${pct1(r.bigRate)}<small>${r.big} of ${r.svc}</small>`)}
      ${metric(r,"bigClose","$5K+ close rate", `${pct1(r.bigClose)}<small>${r.bigSold} of ${r.big}</small>`)}
      <div class="sc-m"><span>Open $5K+ quotes</span><b class="num">${r.openN}<small>${money(r.openAmt,true)}</small></b></div>
    </div>`).join("");
  const team=card.team||{};
  return `<div class="kicker">Largest option on a service call, membership options left out · ${esc(scWhen(card))}</div>
    <div class="big-h tight">Big-ticket pipeline</div>
    ${colorLegend()}
    <div class="sc-grid cols-5">${cards}</div>
    <div class="sc-context">Team quote rate ${pct1(team.bigRate)} · close rate ${pct1(team.bigClose)} · open ${team.openN} · ${money(team.openAmt,true)}. Quote rate is colored against the team. Close rate goal is 25%.</div>`;
}
function nyShort(ymd){
  const d=ymd?Sc.toDate(ymd):null;
  return d?d.toLocaleDateString("en-US",{month:"short", day:"numeric", timeZone:SETTINGS.TIMEZONE}):"";
}
function starLabel(n){
  if (n==null || !isFinite(+n)) return "—";
  return (Math.round(+n*10)/10).toFixed(1);
}
function reviewSlideHTML(snap){
  const sums=snap.leaderSums||{};
  const through=snap.reviewThrough||"";
  const throughTxt=through?nyShort(through):"";
  const mp=snap.reviewSource==="marketingpro";
  const ctx=boardCtx();
  const rows=Object.keys(snap.techs||{}).map(k=>snap.techs[k]).filter(t=>t && !Sc.techIsHidden(t, ctx)).map(t=>{
    const mtd=statsFor(t,"mtd"), l30=statsFor(t,"l30"), ytd=statsFor(t,"ytd");
    return { name:Sc.displayName(t, snap.techs, (S.techs||{})[t.k]||{}), k:t.k, m:mtd.rv||0, l30:l30.rv||0, y:ytd.rv||0, avg:ytd.rvAvg };
  }).filter(r=>r.m||r.l30||r.y).sort((a,b)=>b.y-a.y||b.l30-a.l30||b.m-a.m||a.name.localeCompare(b.name));
  const untagged=+snap.reviewUntagged||0;
  const total=+snap.reviewRows||0;
  const stale=!through;
  const head=`<div class="rv-h"><span>Tech</span><span>This month</span><span>Last 30 days</span><span>This year</span><span>Avg</span></div>`;
  const body=rows.length?rows.map(r=>{
    const hit=(snap.techs&&snap.techs[r.k]&&snap.techs[r.k].rvMatched)||{};
    const mark=n=>n?`<small>+${n} matched</small>`:"";
    const goal=paceGoals().reviewsMonth*Sc.mtdFraction(Sc.nyNow());
    const z=Sc.metricZone(r.m, goal, false);
    return `<div class="rv-r"><div class="who">${av(r.k,r.name)}<b>${esc(r.name)}</b></div><div class="c num${z?" z-"+z:""}">${r.m}<small>of ${countTxt(goal)}</small>${mark(hit.mtd)}</div><div class="c num">${r.l30}${mark(hit.l30)}</div><div class="c num">${r.y}${mark(hit.ytd)}</div><div class="c num star">${starLabel(r.avg)}</div></div>`;
  }).join(""):`<div class="empty-tv"><div><b>No techs on the board</b></div></div>`;
  const newest=(snap.reviews||[]).slice(0,3);
  const ticker=newest.length?`<div class="rv-new">${newest.map(q=>{
    const stars=q.s? "★".repeat(Math.min(5, Math.round(q.s))) : "";
    const who=q.who||"";
    const line=q.t?q.t:(q.author?q.author+" left a rating":"Rating only");
    return `<div class="rv-line"><b>${esc(stars)}</b><span>${esc([q.d, who].filter(Boolean).join(" · "))}</span><em>${esc(line)}</em></div>`;
  }).join("")}</div>`:"";
  const rm=snap.reviewMatch||{};
  const coStars=(snap.reviewStars&&snap.reviewStars.ytd)||null;
  const coAvg=coStars&&coStars.n?coStars.s/coStars.n:null;
  const found=(rm.high||0)+(rm.medium||0);
  const gap=mp
    ? `${rm.tagged||0} of ${total} name a technician. ${rm.high||0} high and ${rm.medium||0} medium matches were added from Tech (matched). ${rm.namedInText||0} were named in the review text. ${untagged} still have no technician. Hidden techs stay off these rows.`
    : (untagged
      ? (found
        ? `${untagged} of ${total} reviews have no technician. ${rm.high||0} matched a job and are marked. ${rm.medium||0} matched a last name only and are not in the grade. ${rm.namedInText||0} already name a tech in the text.`
        : `${untagged} of ${total} reviews have no technician. None could be tied to a job. ${rm.namedInText||0} already name a tech in the text and are counted. The export has no customer, phone, address, or job column.`)
      : "Tagged from the ServiceTitan review export.");
  const src=mp?"Marketing Pro":"ServiceTitan reviews";
  return `${googleLine(snap)}<div class="kicker">${src}${throughTxt?" · latest "+esc(throughTxt):""}${stale?" · no dated reviews":""} · goal ${paceGoals().reviewsMonth} a month per tech, paced to today</div>
    <div class="big-h tight">Reviews by tech</div>
    ${colorLegend()}
    <div class="rv-top">
      <div class="rv-co"><div class="l">Company</div><div class="rv-co-n"><b class="num">${sums.rv_mtd||0}</b><span>this month</span></div><div class="rv-co-n"><b class="num">${sums.rv_l30||0}</b><span>last 30 days</span></div><div class="rv-co-n"><b class="num">${sums.rv_ytd||0}</b><span>this year</span></div><div class="rv-co-n"><b class="num">${starLabel(coAvg)}</b><span>avg this year</span></div></div>
      ${ticker}
    </div>
    <div class="rv-table">${head}<div class="scrollbox"><div class="scrollin">${body}</div></div></div>
    <div class="rv-note">${esc(gap)}</div>`;
}
function unpaidSlideHTML(snap){
  const u=snap.unpaid;
  if(!u) return "";
  const ctx=boardCtx();
  const rows=(u.rows||[]).filter(r=>{
    const t=r.key&&snap.techs?snap.techs[r.key]:null;
    if(t&&Sc.techIsHidden(t, ctx)) return false;
    if(Sc.nameIsHidden(r.name, (S.cfg&&S.cfg.hiddenTechs)||SETTINGS.HIDDEN_TECHS||[])) return false;
    return true;
  });
  const max=Math.max(1, ...rows.map(r=>r.amount||0));
  const avg=rows.length?rows.reduce((a,r)=>a+(r.amount||0),0)/rows.length:0;
  const asOf=nyShort(snap.dataThrough)||nyShort(u.asOf);
  const list=rows.length?rows.map((r,i)=>{
    const z=avg>0?Sc.metricZone(r.amount, avg, true):"";
    return `<div class="pay-r ${i===0?"top":""}${z?" z-"+z:""}"><div class="rk num">${i+1}</div>${r.key?av(r.key,r.name):`<div class="av">${esc(Sc.initials(r.name))}</div>`}<div class="nm">${esc(r.name)}</div><div class="pay-bar"><i style="width:${Math.max(4, r.amount/max*100)}%"></i></div><div class="c"><b class="num">${r.count}</b><span>${r.count===1?"invoice":"invoices"}</span></div><div class="c"><b class="num">${money(r.amount)}</b><span>still due</span></div></div>`;
  }).join("")
    :`<div class="empty-tv"><div><b>No open balances for the techs on this board</b></div></div>`;
  return `<div class="kicker">Invoiced jobs with a balance still due${asOf?" · through "+esc(asOf):""} · lower than the group is better</div>
    <div class="big-h tight">Unpaid invoices</div>
    ${colorLegend()}
    <div class="goal-big pay-hero"><div class="goal-num num">${money(u.totalAmt,true)}</div><div class="goal-of"><b class="num">${u.totalN}</b> open invoice${u.totalN===1?"":"s"}<br>Company total, including techs hidden on this board</div></div>
    <div class="pay-h"><span></span><span></span><span style="text-align:left">Tech</span><span></span><span>Count</span><span>Balance</span></div>
    <div class="scrollbox"><div class="scrollin pay-list">${list}</div></div>`;
}
const CONFETTI_N = 18;
function confettiHTML(){
  let html='<div class="confetti" aria-hidden="true">';
  for (let i=0;i<CONFETTI_N;i++) html+=`<i style="--i:${i}"></i>`;
  return html+"</div>";
}
function spotlightAv(item){
  const name=item&&item.name||"";
  const local=headshotFor("", name);
  if (local) return faceImg(local, name);
  const own=item&&item.photo&&!/drive\.google\.com/i.test(item.photo)?item.photo:"";
  if (own) return faceImg(own, name);
  const techs=(S.snap&&S.snap.techs)||{};
  const full=Sc.key(name);
  if (techs[full]) return av(full, name);
  const first=String(Sc.firstName(name)||"").toLowerCase();
  const hits=Object.keys(techs).filter(id=>techs[id]&&String(Sc.firstName(techs[id].full||"")).toLowerCase()===first);
  if (first && hits.length===1) return av(hits[0], name);
  return `<div class="av">${esc(initials(name))}</div>`;
}
function celebrateHTML(slide){
  if (!slide || !Array.isArray(slide.items) || !slide.items.length) return "";
  if (slide.kind==="hires"){
    const cards=slide.items.map(it=>`<div class="welcome-card">${spotlightAv(it)}<b>${esc(it.name)}</b>${it.detail?`<small>${esc(it.detail)}</small>`:""}</div>`).join("");
    return `<div class="ann welcome celebrate"><div class="badge hire">New Hires</div><div class="msg">WELCOME TO THE TEAM</div><div class="welcome-row">${cards}</div></div>`;
  }
  const it=slide.items[0];
  if (!it) return "";
  const conf=it.confetti?confettiHTML():"";
  const sub=it.detail && it.detail!==it.line ? `<div class="celebrate-sub">${esc(it.detail)}</div>` : "";
  const lineCls=it.type==="shoutout"?"celebrate-line shout":"celebrate-line";
  return `<div class="celebrate">${conf}<div class="celebrate-body"><div class="kicker">Team spotlight</div><div class="badge ${esc(it.type)}">${esc(it.badge||"")}</div><div class="spot">${spotlightAv(it)}<div class="celebrate-copy"><div class="nm">${esc(it.name)}</div><div class="${lineCls}">${esc(it.line||"")}</div>${sub}</div></div></div></div>`;
}
function welcomeHTML(a){
  const meta=Object.assign({}, S.techs);
  if (S.snap && S.snap.photoFiles) meta.photos=S.snap.photoFiles;
  const faces=Sc.welcomeFaces(a.names||[], (S.snap&&S.snap.techs)||{}, meta);
  const cards=faces.map(f=>{
    const local=headshotFor(f.key, f.name);
    const raw=local||(f.photo&&!/drive\.google\.com/i.test(f.photo)?f.photo:"");
    if (!raw) return `<div class="welcome-card"><b>${esc(f.name)}</b></div>`;
    const src=/^(https?:\/\/|data:image\/|img\/)/.test(raw)?raw:"";
    if (!src) return `<div class="welcome-card"><b>${esc(f.name)}</b></div>`;
    return `<div class="welcome-card">${faceImg(src, f.name)}<b>${esc(f.name)}</b></div>`;
  }).join("");
  return `<div class="ann welcome">${a.icon?`<div class="ic">${esc(a.icon)}</div>`:""}<div class="badge">${esc(a.badge||"Welcome")}</div><div class="msg">${esc(a.message)}</div>${a.detail?`<div class="sub">${esc(a.detail)}</div>`:""}<div class="welcome-row">${cards}</div></div>`;
}
function callTrendHTML(snap, now){
  const cc=snap.callCenter||{};
  const weeks=(cc.weeks||[]).slice().sort((a,b)=>String(a.weekOf).localeCompare(String(b.weekOf)));
  const cur=weeks.length?weeks[weeks.length-1]:null;
  const prev=weeks.length>1?weeks[weeks.length-2]:null;
  const open=w=>{
    const start=w&&w.weekOf?Sc.toDate(w.weekOf):null;
    if(!start) return false;
    const p=Sc.nyParts(now);
    const today=Sc.nyDate(p.y, p.m, p.d, 12, 0, 0);
    return Sc.addNyDays(start, 6) >= today;
  };
  const label=w=>w?(nyShort(w.weekOf)||w.weekOf)+(open(w)?" so far":""):"";
  const rate=w=>w&&w.bookable?pct(w.booked/w.bookable):"—";
  const numCell=(v)=>v==null?"—":String(v);
  const pair=(label, a, b)=>`<div class="wk-row"><div class="l">${label}</div><b class="num">${esc(a)}</b><b class="num">${esc(b)}</b></div>`;
  const days=(cc.days||[]).slice(-8);
  const max=Math.max(1, ...days.map(d=>d.inbound||0));
  const bars=days.map(d=>{
    const when=nyShort(d.date);
    const h=Math.max(8, Math.round((d.inbound||0)/max*100));
    return `<div class="day-col"><div class="day-bar"><i style="height:${h}%"></i></div><b class="num">${d.inbound==null?"—":d.inbound}</b><span>${d.abandoned==null?"":d.abandoned}</span><em>${esc(when)}</em></div>`;
  }).join("");
  return `<div class="kicker">Call Center tab · blue bars are inbound · red number is abandoned</div>
    <div class="big-h tight">Calls, week to week</div>
    <div class="wk-head"><span></span><span>${esc(label(cur)||"Latest")}</span><span>${esc(label(prev)||"Prior")}</span></div>
    <div class="wk">
      ${pair("Inbound", numCell(cur&&cur.inbound), numCell(prev&&prev.inbound))}
      ${pair("Booked", numCell(cur&&cur.booked), numCell(prev&&prev.booked))}
      ${pair("Bookable", numCell(cur&&cur.bookable), numCell(prev&&prev.bookable))}
      ${pair("Booking rate", rate(cur), rate(prev))}
      ${pair("Abandoned", numCell(cur&&cur.abandoned), numCell(prev&&prev.abandoned))}
    </div>
    <div class="day-bars">${bars}</div>`;
}
function callSlideHTML(snap, now){
  const v=Sc.callCenterView(snap, now);
  const when=v.weekOf ? (Sc.toDate(v.weekOf)||null) : null;
  const whenTxt=when?when.toLocaleDateString("en-US",{month:"short", day:"numeric", timeZone:SETTINGS.TIMEZONE}):"";
  const kicker=v.weekOf ? (v.currentWeek?"This week · "+whenTxt:"Week of "+whenTxt)+" · booked ÷ bookable inbound calls" : "Call center · booked ÷ bookable inbound calls";
  const big=v.rate==null?"No data":pct(v.rate);
  const ofHtml=v.rate!=null ? `of <b>${pct(v.target)}</b> target<br>${v.booked} booked of ${v.bookable} bookable`
    : v.bookable===0 ? "No bookable inbound calls on this week's Call Center row."
    : `No booking numbers yet. Type Booked and Bookable on the Call Center tab.<br>Target <b>${pct(v.target)}</b>. This is not calls answered, and not the Actuals tab.`;
  const bar=v.rate==null?"":`<div class="gbar"><i style="width:${Math.min(100,(v.target?v.rate/v.target:0)*100)}%"></i><div class="pct num">${pct(v.rate)}</div></div>`;
  const jobV=v.jobsKnown?String(v.jobWeek):"No data";
  const jobBits=[];
  if (v.jobsKnown) jobBits.push("created since Monday");
  if (v.jobsKnown && v.jobMonth!=null) jobBits.push(v.jobMonth+" this month");
  if (v.jobWeekRate!=null) jobBits.push(pct(v.jobWeekRate)+" of jobs completed this week");
  else if (v.jobsKnown && v.weekCompleted===0) jobBits.push("no completed jobs this week");
  const jobS=jobBits.length?jobBits.join(" · "):"ServiceTitan callback jobs, not CSR requests";
  let reqV="No data", reqS="Customer callback requests. Not a ServiceTitan callback job.";
  if (v.owed!=null && v.completedReq!=null){ reqV=v.completedReq+" of "+v.owed; reqS=v.requestRate!=null?pct(v.requestRate)+" completed":"owed and completed"; }
  else if (v.owed!=null){ reqV=String(v.owed); reqS="owed · completed is blank"; }
  else if (v.completedReq!=null){ reqV=String(v.completedReq); reqS="completed · owed is blank"; }
  const dayWhen=v.dayOf ? (Sc.toDate(v.dayOf)||null) : null;
  const dayTxt=dayWhen?dayWhen.toLocaleDateString("en-US",{month:"short", day:"numeric", timeZone:SETTINGS.TIMEZONE}):"";
  const dayLabel=v.currentDay?"today":(dayTxt||"latest day");
  const inDayV=v.inboundDay==null?"No data":String(v.inboundDay);
  const inDayS=v.inboundDay==null?"Date and Inbound on the Call Center tab":dayLabel;
  const inWkV=v.inboundWeek==null?"No data":String(v.inboundWeek);
  const inWkS=v.inboundWeek==null?"Inbound column on the weekly row":"every call that came in";
  let abdV="No data", abdS="Abandoned on the Call Center tab, daily or weekly";
  if (v.abandoned!=null && v.abandonedDay!=null){ abdV=String(v.abandoned); abdS=v.abandonedDay+" "+dayLabel+" · this week"; }
  else if (v.abandoned!=null){ abdV=String(v.abandoned); abdS="this week"; }
  else if (v.abandonedDay!=null){ abdV=String(v.abandonedDay); abdS=v.currentDay?"today":(dayTxt||"latest day on the tab"); }
  if (v.owed!=null || v.completedReq!=null) jobBits.push(reqV+" callback requests");
  const jobS2=jobBits.length?jobBits.join(" · "):jobS;
  const tile=(l,val,s)=>`<div class="tile"><div class="l">${l}</div><div class="v num${val==="No data"?" words":""}">${esc(val)}</div><div class="s">${esc(s)}</div></div>`;
  return `<div class="kicker">${esc(kicker)}</div><div class="big-h tight">Calls</div>
    <div class="goal-big"><div class="${v.rate==null?"goal-num words":"goal-num num"}">${esc(big)}</div><div class="goal-of">${ofHtml}</div></div>
    ${bar}
    <div class="tiles">
      ${tile(v.currentDay?"Inbound today":("Inbound "+(dayTxt||"latest")), inDayV, inDayS)}
      ${tile("Inbound this week", inWkV, inWkS)}
      ${tile("Abandoned", abdV, abdS)}
      ${tile("Callback jobs", jobV, jobS2)}
    </div>`;
}
function fieldPeople(){
  const seen={}, out=[];
  roster(true,"tech").concat(roster(true,"sales")).forEach(r=>{
    if(!r||!r.t||seen[r.t.k]) return;
    seen[r.t.k]=true;
    out.push(r);
  });
  return out;
}
function fieldSlideHTML(snap){
  const sums=snap.leaderSums||{};
  const cbs=snap.callbacks||{};
  const rows=fieldPeople().map(r=>{
    const m=statsFor(r.t,"mtd"), l=statsFor(r.t,"l30"), y=statsFor(r.t,"ytd");
    return { name:r.name, k:r.t.k, m:m.mem||0, l30:l.mem||0, y:y.mem||0, cb:m.cb||0 };
  }).sort((a,b)=>b.m-a.m||b.cb-a.cb||b.y-a.y||a.name.localeCompare(b.name));
  const frac=Sc.mtdFraction(Sc.nyNow());
  const memT=3*frac, cbT=2*frac;
  const body=rows.map(r=>{
    const mz=Sc.metricZone(r.m, memT, false);
    const cz=Sc.metricZone(r.cb, cbT, true);
    return `<div class="field-r"><div class="who">${av(r.k,r.name)}<b>${esc(r.name)}</b></div><div class="c num${mz?" z-"+mz:""}">${r.m}</div><div class="c num">${r.l30}</div><div class="c num">${r.y}</div><div class="c num cb${cz?" z-"+cz:""}">${r.cb}</div></div>`;
  }).join("");
  const u=snap.memUnassigned||{};
  const ids=Object.keys(u.ids||{});
  const notes=["Company totals include techs hidden on this board."];
  if (u.ytd) notes.push(`Unassigned${ids.length?" ("+ids.join(", ")+")":""} is not on ST Techs: ${u.mtd} this month, ${u.l30} in the last 30 days, ${u.ytd} this year. Counted in the company total only.`);
  if (cbs.unassignedMonth) notes.push(`${cbs.unassignedMonth} callback${cbs.unassignedMonth===1?"":"s"} this month ${cbs.unassignedMonth===1?"is":"are"} on a job that is not in ST Jobs.`);
  return `<div class="kicker">${esc(monthName())} · memberships from ServiceTitan · callbacks joined from the original job · colored to today's pace</div>
    <div class="big-h tight">Memberships and callbacks</div>
    ${colorLegend()}
    <div class="field-co"><div><div class="l">Memberships</div><b class="num">${sums.mem_mtd||0}</b><span>this month</span></div><div><div class="l">Last 30 days</div><b class="num">${sums.mem_l30||0}</b><span>memberships</span></div><div><div class="l">This year</div><b class="num">${sums.mem_ytd||0}</b><span>memberships</span></div><div><div class="l">Callbacks</div><b class="num">${cbs.month||0}</b><span>this month</span></div></div>
    <div class="field-h"><span>Tech</span><span>This month</span><span>Last 30 days</span><span>This year</span><span>Callbacks</span></div>
    <div class="scrollbox"><div class="scrollin">${body}</div></div>
    ${notes.length?`<div class="rv-note">${esc(notes.join(" "))}</div>`:""}`;
}
function googleLine(snap){
  const live=snap&&snap.google;
  if (live&&live.live&&live.count){
    const places=(live.places||[]).map(p=>`${p.name} ${p.rating} from ${p.count}`).join(" · ");
    const when=live.asOf?nyShort(live.asOf):"";
    return `<div class="g-line"><b>Google ${live.rating} ★</b> from ${live.count} review${live.count===1?"":"s"}${when?" · through "+esc(when):""}${places?" · "+esc(places):""}</div>`;
  }
  const shot=SETTINGS.GOOGLE_SNAPSHOT;
  if (!shot||!shot.places) return "";
  const when=nyShort(shot.asOf)||shot.asOf||"";
  const places=shot.places.map(p=>`${p.name} ${p.rating} from ${p.count}`).join(" · ");
  return `<div class="g-line">Public snapshot ${esc(when)} · not a live feed · ${esc(places)}. The Google Reviews tab replaces this.</div>`;
}
function flipSlideHTML(snap, now){
  const board=Sc.flipBoard(snap, now, S.techs, boardCtx());
  const goal=S.cfg.flipGoal!=null?+S.cfg.flipGoal:(SETTINGS.FLIP_GOAL||0);
  const c=board.company;
  const auto=(snap.feed&&snap.feed.flipSource)==="servicetitan";
  const ps=goal?Sc.paceStatus(c.mtd, goal, now):null;
  const convTxt=board.convKnown?(c.mtd?pct(c.rate):"—"):"—";
  const convSub=board.convKnown?`${c.conv} converted`:"Add a Converted column to track this";
  const soldTxt=board.soldKnown?money(c.sold, true):"—";
  const head=`<div class="lbh flip-h"><span></span><span></span><span style="text-align:left">Tech</span><span>Flips</span><span>${auto?"This year":"Sold from flips"}</span></div>`;
  const second=r=>auto?String(r.ytd||0):(board.soldKnown&&r.soldKnown?money(r.sold,true):"—");
  const per=paceGoals().flipsMonth;
  const perNow=per*Sc.mtdFraction(now);
  const list=board.rows.length?`${head}<div class="scrollbox"><div class="ld scrollin flip-list">${board.rows.map((r,i)=>{
    const z=perNow?Sc.metricZone(r.flips, perNow, false):"";
    return `<div class="ld-r flip-r ${i===0?"top":""}"><div class="rk num">${i+1}</div>${r.key?av(r.key,r.name):`<div class="av">${esc(Sc.initials(r.name))}</div>`}<div class="nm">${esc(r.name)}${r.matched?"":"<small>Name did not match a tech</small>"}</div><div class="c${z?" z-"+z:""}">${bigSmall(r.flips, `${countTxt(r.flips)} of ${countTxt(perNow)}`)}</div><div class="c"><b class="num">${second(r)}</b><span>${auto?"this year":"sold"}</span></div></div>`;
  }).join("")}</div></div>`
    :`<div class="empty-tv"><div><b>No flips this month</b>${auto?"No ServiceTitan leads are dated this month.":"Add a row on the Flips tab and it shows up here."}</div></div>`;
  const kicker=auto?`${esc(monthName())} · ServiceTitan leads, one per job · each tech's goal is ${per} this month, paced to today`:`${esc(monthName())} · the office logs these by hand · each tech's goal is ${per} this month`;
  const yearTile=auto?`<div class="tile"><div class="l">This year</div><div class="v num">${c.ytd||0}</div><div class="s">lead generated by</div></div><div class="tile"><div class="l">Last 30 days</div><div class="v num">${c.l30||0}</div><div class="s">de-duplicated</div></div>`
    :`<div class="tile"><div class="l">Converted</div><div class="v num">${convTxt}</div><div class="s">${esc(convSub)}</div></div><div class="tile"><div class="l">Sold from flips</div><div class="v num">${soldTxt}</div><div class="s">${board.soldKnown?"this month":"optional"}</div></div>`;
  const companyPaced=goal&&ps?(goal*(ps.pace||0)):0;
  const flipZone=companyPaced?Sc.metricZone(c.mtd, companyPaced, false):"";
  return `<div class="kicker">${kicker}</div><div class="big-h tight">Flip tracker</div>
    ${colorLegend()}
    <div class="goal-big flip-goal"><div class="goal-num num${flipZone?" z-"+flipZone:""}">${c.mtd}</div><div class="goal-of">${goal?`of <b>${goal}</b> flips this month<br>${ps.ahead?"Ahead of pace":"Behind pace by "+Math.max(0, Math.round(ps.behindBy))}`:"Set flip_goal on Board_Config"}</div></div>
    ${goal?`<div class="gbar flip-bar"><i style="width:${Math.min(100,(ps.pct||0)*100)}%"></i><div class="pace" style="left:${ps.pace*100}%"></div><div class="pct num">${pct(ps.pct||0)}</div></div>`:""}
    <div class="tiles flip-tiles">
      <div class="tile"><div class="l">Today</div><div class="v num">${board.layout==="summary"?"—":c.today}</div><div class="s">${board.layout==="summary"?"needs a date":"flips"}</div></div>
      <div class="tile"><div class="l">This week</div><div class="v num">${board.layout==="summary"?"—":c.week}</div><div class="s">${board.layout==="summary"?"needs a date":"since Monday"}</div></div>
      ${yearTile}
    </div>
    ${list}`;
}
function contestSlideHTML(snap){
  const stand=Sc.raceStandings(snap, boardCtx());
  if (!stand || !stand.active) return "";
  const when=ymd=>{
    const d=Sc.toDate(ymd);
    return d?d.toLocaleDateString("en-US",{month:"short", day:"numeric", timeZone:SETTINGS.TIMEZONE}):(ymd||"");
  };
  const cards=(stand.races||[]).map(race=>{
    const rows=race.rows||[];
    const hint=race.metric==="memberships"?"Add a row on the Memberships tab":race.metric==="reviews"?"Add a row on the Review Tracker tab":"Add a row on the Flips tab";
    const body=rows.length?rows.map(r=>`<div class="race-row"><div class="nm">${esc(r.name)}</div><div class="race-bar"><i style="width:${race.goal?Math.min(100,r.value/race.goal*100):0}%"></i></div><div class="n num">${r.value}<small>/${race.goal}</small></div></div>`).join("")
      :`<div class="race-empty">${race.started?esc(hint):"Starts "+esc(when(race.start))}</div>`;
    const win=race.winner?`<div class="race-winner">WINNER · ${esc(race.winner.name)}</div>`:"";
    return `<section class="race-card${race.winner?" won":""}"><div class="race-prize">${esc(race.prize||"$500")}</div><h3>${esc(race.title)}</h3><div class="race-meta">Goal ${race.goal} · since ${esc(when(race.start))}</div>${win}${body}</section>`;
  }).join("");
  return `<div class="kicker">Three races · $500 each · counting from Oct 26</div><div class="big-h race">RACE TO THE TOP</div><div class="race-grid">${cards}</div>`;
}
function tickerHTML(){
  let items=[];
  try { items=Sc.tickerItems(S.snap||{}, Sc.nyNow(), boardCtx())||[]; } catch (e) { items=[]; }
  if (!Array.isArray(items) || !items.length) return "";
  const txt=items.map(u=>`<span>${u&&u.ic?esc(u.ic)+" ":""}${u&&u.title?`<b>${esc(u.title)}:</b> `:""}${esc(u&&u.m)}</span>`).join('<i>•</i>');
  return `<div class="ticker"><div class="tk-in" style="animation-duration:${Math.max(20,items.reduce((a,u)=>a+String((u&&u.m)||"").length,0)/6)}s">${txt}<i>•</i>${txt}</div></div>`; }
function wxChip(){ const w=S.snap&&S.snap.weather; if(!w) return ""; const [ic,l]=WX(w.c); const d=w.days[0]; return `<div class="wx-chip" title="${esc(l)}"><span>${ic}</span><b class="num">${Math.round(w.t)}°</b>${d?`<small class="num">H ${Math.round(d.hi)}° · L ${Math.round(d.lo)}°</small>`:""}</div>`; }
let lastShellKey="", lastTicker="";
function drawBoard(){
  document.body.classList.add("tv");
  const sl = activeSlides(); if (!Number.isFinite(+S.slide) || S.slide>=sl.length || S.slide<0) S.slide=0;
  const cur = sl[S.slide] || sl[0];
  // light path: only swap the slide + progress dots (keeps the ticker scrolling and the DOM small)
  const shellKey = [S.cfg.logoId, !!(S.portalLogo&&S.portalLogo.mark), S.canEdit].join("|");
  if (document.querySelector("#tv") && shellKey===lastShellKey){
    const stage=document.querySelector(".tv-stage"); if(!stage) throw new Error("missing stage");
    stage.innerHTML=`<section class="slide on">${slideHTML(cur)}</section>`;
    const dots=document.querySelector(".dots");
    if (dots){ dots.style.setProperty("--dur",S.cfg.rotateSec+"s"); dots.innerHTML=sl.map((_,i)=>`<i class="${i<S.slide?"done":i===S.slide?"cur":""}"></i>`).join(""); }
    const tv=document.querySelector("#tv"); if(tv) tv.classList.toggle("paused",S.paused);
    const pause=document.querySelector("#tvPause"); if(pause) pause.textContent=S.paused?"Play":"Pause";
    const wr=document.querySelector(".tv-right"); if(wr){ const w=wxChip(); const chip=wr.querySelector(".wx-chip"); if(chip) chip.outerHTML=w||""; else if(w) wr.insertAdjacentHTML("afterbegin",w); }
    const th=tickerHTML(); if (th!==lastTicker){ lastTicker=th; const slot=document.querySelector("#tkslot"); if(slot) slot.innerHTML=th; }
    try { armScroll(); } catch (e) { slideDur=0; }
    try { tick(); } catch (e) {}
    return;
  }
  lastShellKey=shellKey; lastTicker=tickerHTML();
  $("#app").innerHTML = `<div class="tv-shell ${S.paused?"paused":""}" id="tv">
    <div class="tv-top"><div class="brand">${logoHTML("Team KPI board · South Shore, MA")}</div>
      ${S.portalLogo&&S.portalLogo.mark&&!S.cfg.logoId?"":logoSrc()?`<div><div class="tv-title">Team KPI board</div><div class="tv-sub">South Shore, MA</div></div>`:`<div><div class="tv-title">Plumbing &amp; Mechanical</div><div class="tv-sub">Team KPI board · South Shore, MA</div></div>`}
      <div class="tv-right">${wxChip()}<div class="tv-clock" id="clock"></div></div>
    </div>
    <div class="tv-stage">${sl.map((s,i)=>`<section class="slide ${i===S.slide?"on":""}" aria-hidden="${i!==S.slide}">${i===S.slide?slideHTML(s):""}</section>`).join("")}</div>
    <div id="tkslot">${lastTicker}</div>
    <div class="tv-foot"><div class="dots" style="--dur:${S.cfg.rotateSec}s">${sl.map((_,i)=>`<i class="${i<S.slide?"done":i===S.slide?"cur":""}"></i>`).join("")}</div>
      <span id="upd"></span>
      <div class="tv-ctl"><button type="button" id="tvPrev" aria-label="Previous">◀</button><button type="button" id="tvPause">${S.paused?"Play":"Pause"}</button><button type="button" id="tvNext" aria-label="Next">▶</button><button type="button" id="tvFs">Full screen</button>${S.canEdit?`<button type="button" id="tvAdmin">Admin</button>`:""}</div>
    </div></div>`;
  $("#tvPrev").onclick=()=>go(-1); $("#tvNext").onclick=()=>go(1);
  $("#tvPause").onclick=()=>{S.paused=!S.paused; renderBoard();};
  $("#tvFs").onclick=()=>{ const d=document.documentElement; if(document.fullscreenElement) document.exitFullscreen(); else if(d.requestFullscreen) d.requestFullscreen().catch(()=>{}); };
  if ($("#tvAdmin")) $("#tvAdmin").onclick=()=>{location.hash="admin";};
  try { armScroll(); } catch (e) { slideDur=0; }
  try { tick(); } catch (e) {}
}
function drawFallback(){
  lastShellKey="";
  document.body.classList.add("tv");
  $("#app").innerHTML = `<div class="tv-shell" id="tv"><div class="tv-stage"><section class="slide on"><div class="empty-tv"><div><b>Skipping a bad slide</b>The board will keep rotating.</div></div></section></div></div>`;
}
function slideTotal(){
  try { const n=activeSlides().length; return n>0?n:1; } catch (e) { return 1; }
}
// Drawing one slide used to be the only place the timer was armed. A throw in the
// announcement, flip, contest, or ticker builders left the TV on the slide already up.
function renderBoard(){
  try {
    const n=slideTotal();
    if (!Number.isFinite(+S.slide) || S.slide<0 || S.slide>=n) S.slide=0;
    let painted=false;
    for (let i=0;i<n;i++){
      try { drawBoard(); painted=true; break; }
      catch (err) {
        console.warn("KPI board skipped a slide", err&&err.message);
        lastShellKey="";
        S.slide=(S.slide+1)%n;
      }
    }
    if (!painted) { try { drawFallback(); } catch (e) {} }
  } finally {
    lastAdvance=Date.now();
    try { schedule(); } catch (e) {}
  }
}
let slideDur=0;
function armScroll(){
  slideDur=0;
  document.querySelectorAll(".slide.on .scrollbox").forEach(box=>{
    const inn=box.querySelector(".scrollin"); if(!inn) return;
    const h=inn.scrollHeight; if (h <= box.clientHeight+4) return;
    const gap=parseFloat(getComputedStyle(inn).rowGap)||0;
    inn.insertAdjacentHTML("beforeend", inn.innerHTML);            // second copy = seamless loop
    const dist=h+gap, pxPerSec=Math.max(20, window.innerHeight*0.045); // ~one row every 2 s
    const secs=Math.max(8, dist/pxPerSec)/0.9;                       // first 10% holds at the top
    inn.style.setProperty("--sh", dist+"px"); inn.style.setProperty("--sd", secs+"s"); inn.classList.add("run");
    slideDur=Math.max(slideDur, secs);
  });
  if (slideDur){ const dots=document.querySelector(".dots"); if(dots) dots.style.setProperty("--dur", Math.max(S.cfg.rotateSec, slideDur)+"s"); }
}
function rotateMs(){
  let base=15;
  try { const n=+S.cfg.rotateSec; if (isFinite(n) && n>0) base=n; } catch (e) {}
  const scroll=+slideDur;
  const sec=Math.max(base, isFinite(scroll)&&scroll>0?scroll:0);
  return Math.min(Math.max(sec,5), 180)*1000;
}
function go(d){
  const step=d||1;
  try {
    const n=slideTotal();
    const cur=Number.isFinite(+S.slide)?+S.slide:0;
    const nx=((cur+step)%n+n)%n;
    if (step>0 && nx===0) S.cycle=(S.cycle||0)+1;
    S.slide=nx;
  } catch (e) {}
  renderBoard();
}
function schedule(){
  clearTimeout(slideTimer); slideTimer=null;
  if(!S.paused && route()==="board") slideTimer=setTimeout(()=>{ slideTimer=null; go(1); }, rotateMs());
}
function tick(){
  const c=$("#clock"); if(c){ const d=new Date(); const tz={timeZone:TIMEZONE}; c.innerHTML=`${d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit", ...tz})}<small>${d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric", ...tz})}</small>`; }
  const u=$("#upd"); if(!u) return;
  if(!S.snap){ u.textContent=""; u.classList.remove("stale"); return; }
  const stale=staleNow();
  const through=S.snap.dataThrough?" · data through "+new Date(S.snap.dataThrough+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric", timeZone:"UTC"}):"";
  u.classList.toggle("stale", stale);
  u.innerHTML=`${stale?'<b class="stale-flag">DATA IS STALE</b> ':""}Updated ${esc(ago(S.snapAt))}${esc(through)}`;
}

/* ===================== ADMIN ===================== */
function renderAdmin(){
  document.body.classList.remove("tv");
  $("#brand").innerHTML = brandHTML();
  if (!S.canEdit){
    $("#app").innerHTML = `<div class="wrap">${nameFlagNote()}<div class="card"><h2>Admin is for managers</h2><p class="muted">You can view the board. Ask Ross for editor access to grade techs.</p><button class="btn" type="button" onclick="location.hash='board'">Open board</button></div></div>`; return;
  }
  const tabs=[["score","Scorecard"],["techs","Techs & photos"],["scoring","Scoring rules"],["board","Board & data"]];
  $("#app").innerHTML = `<div class="wrap">
    ${syncNote()}
    ${nameFlagNote()}
    <nav class="tabs" role="tablist">${tabs.map(([k,l])=>`<button class="tab ${S.adminTab===k?"on":""}" type="button" data-tab="${k}">${l}</button>`).join("")}</nav>
    <div id="pane">${ {score:paneScore, techs:paneTechs, scoring:paneScoring, board:paneBoard}[S.adminTab]() }</div></div>`;
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{S.adminTab=b.dataset.tab; renderAdmin();});
  wireAdmin();
}
function nameFlagNote(){
  const flags=(S.snap&&S.snap.ambiguous)||[];
  if (!flags.length) return "";
  const lines=flags.map(f=>`${esc(f.source)}: “${esc(f.name)}” matches ${esc((f.matches||[]).join(" and "))}. Left unassigned so two people are not combined.`).join("<br>");
  return `<div class="note bad" style="margin-bottom:14px"><b>Names that match more than one person</b><div class="small" style="margin-top:6px">${lines}</div></div>`;
}
function syncNote(){
  const s=S.sync; const stale=staleNow();
  if (s.state==="ok" && S.adminTab!=="board" && !stale) return "";
  const cls = (stale || s.state==="error")?"bad":s.state==="ok"?"ok":"";
  const extra = stale ? ` Data is stale (last good update ${ago(S.snapAt)}).` : "";
  return `<div class="note ${cls}" style="margin-bottom:14px">${esc((s.msg||"")+extra)}</div>`;
}
function paneScore(){
  if (!S.snap) return `<div class="card"><h2>Scorecard</h2><p class="muted">No data yet. ${esc(S.sync.msg)}</p></div>`;
  const R = roster(false);
  const hidden = Object.keys(S.snap.techs).length - R.length;
  const sel = S.sel && (R.find(r=>r.t.k===S.sel) || roster(false,"apprentice").find(r=>r.t.k===S.sel) || roster(false,"sales").find(r=>r.t.k===S.sel));
  const c = coStats(S.period);
  return `<div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <div><h2>Tech scorecard</h2><div class="muted small">${esc(periodLabel(S.period))} · data through ${esc(S.snap.dataThrough||"—")} · tap a tech for month-by-month</div></div>
      <div class="seg" role="group" aria-label="Period">${["mtd","l30","ytd"].map(p=>`<button type="button" class="${S.period===p?"on":""}" data-period="${p}">${{mtd:"This month",l30:"Last 30 days",ytd:"Year to date"}[p]}</button>`).join("")}</div>
    </div>
    <div class="tscroll"><table class="sc" style="min-width:1100px"><thead><tr><th>Tech</th><th>Score</th><th>Revenue</th><th>Jobs</th><th>Avg ticket</th><th>Close rate</th><th>Sold</th><th>Open est.</th><th>Points</th><th>Leads</th><th>GM %</th><th>$/hr</th><th>Callbacks</th><th>CB %</th><th>Efficiency</th><th>Overdue f/u</th><th>Mem.</th><th>Reviews</th><th>Rating</th></tr></thead><tbody>
    ${R.map(r=>`<tr class="tr ${S.sel===r.t.k?"sel":""}" data-sel="${esc(r.t.k)}">
      <td><div class="who">${av(r.t.k,r.name,"s")}<b>${esc(r.name)}</b></div></td>
      <td class="num"><b>${scoreText(r.score)}</b></td>
      <td class="num">${money(r.st.rev)}</td><td class="num">${r.st.jobs}</td><td class="num">${r.st.paid?money(r.st.avg):"—"}</td>
      <td class="num">${r.st.opp?pct(r.st.close):"—"} <span class="muted small">(${r.st.opp})</span></td><td class="num">${money(r.st.sold)}</td>
      <td class="num">${r.st.openN} · ${money(r.st.openAmt,true)}</td><td class="num">${r.st.pts.toLocaleString()}</td><td class="num">${r.st.leads}</td><td class="num">${r.st.rev?pct(r.st.gmPct):"—"}</td><td class="num">${r.st.hrs?money(r.st.revHr):"—"}</td>
      <td class="num" style="${r.st.cb?"color:var(--bad);font-weight:800":""}">${r.st.cb}</td>
      <td class="num">${r.st.jobs?pct(r.st.cbRate):"—"}</td><td class="num">${r.st.hrs?pct(r.st.eff):"—"}</td><td class="num" style="${r.st.overdue?"color:var(--warn);font-weight:800":""}">${r.st.overdue}</td>
      <td class="num">${r.st.mem}</td><td class="num">${r.st.rv}</td>
      <td>${stars(r.t.k)}</td></tr>`).join("")}
      <tr><td><b>Company</b></td><td></td><td class="num"><b>${money(c.rev)}</b></td><td class="num">${c.jobs}</td><td class="num">${c.paid?money(c.avg):"—"}</td><td class="num">${c.opp?pct(c.close):"—"}</td><td class="num">${money(c.sold)}</td><td></td><td></td><td class="num">${c.leads}</td><td class="num">${c.rev?pct(c.gmPct):"—"}</td><td class="num">${c.hrs?money(c.revHr):"—"}</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
    </tbody></table></div>
    ${hidden?`<p class="muted small" style="margin:10px 0 0">${hidden} other name${hidden>1?"s":""} in the data (office staff, former techs) hidden. Turn them on in Techs &amp; photos.</p>`:""}
  </div>
  ${salesTable()}
  ${appTable()}
  ${flagTable()}
  ${sel?detailHTML(sel):""}`;
}
function salesTable(){
  const A = salesRoster(false); if(!A.length) return "";
  return `<div class="card"><h2>Sales</h2><div class="muted small" style="margin-bottom:10px">Everyone who sold or wrote estimates (${esc(periodLabel(S.period))}), ranked by sold.</div>
  <div class="tscroll"><table class="sc" style="min-width:900px"><thead><tr><th>Name</th><th>Side</th><th>Score</th><th>Sold</th><th>Sold #</th><th>Estimates</th><th>Close %</th><th>Avg sale</th><th>Open est.</th><th>Overdue f/u</th><th>Mem.</th><th>Rating</th></tr></thead><tbody>
  ${A.map(r=>`<tr class="tr ${S.sel===r.t.k?"sel":""}" data-sel="${esc(r.t.k)}"><td><div class="who">${av(r.t.k,r.name,"s")}<b>${esc(r.name)}</b></div></td><td class="muted small">${r.side==="sales"?"Sales":r.side==="apprentice"?"Apprentice":"Tech"}</td>
    <td class="num"><b>${scoreText(r.sc.score)}</b></td><td class="num">${money(r.st.sold)}</td><td class="num">${r.st.soldN}</td><td class="num">${r.st.estN}</td><td class="num">${r.st.estN?pct(r.st.estClose):"—"}</td><td class="num">${r.st.soldN?money(r.st.avgSale):"—"}</td><td class="num">${r.st.openN} · ${money(r.st.openAmt,true)}</td><td class="num" style="${r.st.overdue?"color:var(--bad);font-weight:800":""}">${r.st.overdue}</td><td class="num">${r.st.mem}</td><td>${stars(r.t.k)}</td></tr>`).join("")}</tbody></table></div></div>`;
}
function flagTable(){
  const F=(S.snap.flags||[]); if(!S.snap.auto||!S.snap.auto.inst) return "";
  const from = Sc.nyYMD(Sc.periodStart(S.period, Sc.nyNow()));
  const L=F.filter(f=>String(f.d)>=from);
  const byTech={}; L.forEach(f=>byTech[f.tech]=(byTech[f.tech]||0)+1);
  return `<div class="card"><h2>Install check</h2><div class="muted small" style="margin-bottom:10px">Installs count when the job type is an install and the ${S.snap.auto.instBy==="appointment"?"appointment length":"hours worked"} is over ${INSTALL_HOURS} hours (multi-day jobs add up all their appointments). These jobs ran over ${INSTALL_HOURS} hours <b>without</b> an install job type (${esc(periodLabel(S.period))}). Fix the job type in ServiceTitan, or leave it if it really was a long service call.</div>
  ${L.length?`<p class="small" style="margin:0 0 10px"><b>${L.length} flagged</b> · ${Object.entries(byTech).sort((a,b)=>b[1]-a[1]).map(([k,v])=>esc(firstName(k))+" "+v).join(" · ")}</p>
  <div class="tscroll"><table class="sc" style="min-width:760px"><thead><tr><th>Job #</th><th>Completed</th><th style="text-align:left">Tech</th><th style="text-align:left">Job type</th><th style="text-align:left">Business unit</th><th>${S.snap.auto.instBy==="appointment"?"Appt hours":"Hours"}</th><th>Revenue</th></tr></thead><tbody>
  ${L.slice(0,60).map(f=>`<tr><td><b>${esc(f.n)}</b></td><td class="num">${esc(f.d)}</td><td style="text-align:left">${esc(f.tech)}</td><td style="text-align:left">${esc(f.type)}</td><td style="text-align:left" class="muted small">${esc(f.bu)}</td><td class="num"><b>${f.hrs}</b></td><td class="num">${money(f.rev)}</td></tr>`).join("")}
  </tbody></table></div>${L.length>60?`<p class="muted small">Showing the 60 most recent.</p>`:""}`:`<div class="note ok">No long jobs missing an install job type.</div>`}</div>`;
}
function appTable(){
  const A = roster(false,"apprentice"); if(!A.length) return "";
  return `<div class="card"><h2>Apprentices</h2><div class="muted small" style="margin-bottom:10px">Graded on attendance from ServiceTitan clock-ins and time off (${esc(periodLabel(S.period))}). Holidays and PTO days don't count as missed.</div>
  <div class="tscroll"><table class="sc" style="min-width:820px"><thead><tr><th>Apprentice</th><th>Score</th><th>Attendance</th><th>On time</th><th>Missed days</th><th>Late days</th><th>PTO hrs</th><th>Days worked</th><th>Hours clocked</th><th>Rating</th></tr></thead><tbody>
  ${A.map(r=>`<tr class="tr ${S.sel===r.t.k?"sel":""}" data-sel="${esc(r.t.k)}"><td><div class="who">${av(r.t.k,r.name,"s")}<b>${esc(r.name)}</b></div></td>
    <td class="num"><b>${scoreText(r.score)}</b></td>
    ${r.st.hasAtt?`<td class="num">${r.st.sched?pct(r.st.attend):"—"}</td><td class="num">${r.st.daysW?pct(r.st.onTime):"—"}</td><td class="num" style="${r.st.missed?"color:var(--bad);font-weight:800":""}">${r.st.missed}</td><td class="num">${r.st.late}</td><td class="num">${Math.round(r.st.pto)}</td><td class="num">${r.st.daysW} / ${r.st.sched}</td><td class="num">${Math.round(r.st.clockHrs)}</td>`:`<td colspan="7" class="muted small" style="text-align:left">No clock-ins or PTO in ServiceTitan yet</td>`}
    <td>${stars(r.t.k)}</td></tr>`).join("")}</tbody></table></div></div>`;
}

function stars(k){ const v=(S.techs[k]||{}).rating||0; return `<span class="stars" role="group" aria-label="Manager rating">${[1,2,3,4,5].map(n=>`<button type="button" class="${n<=v?"on":""}" data-rate="${esc(k)}" data-n="${n}" aria-label="${n} star">★</button>`).join("")}</span>`; }
function monthTable(t){
  const M=S.snap.month; const ms=MONTHS.map((_,m)=>m<=M?statsFor(t,null,m):null); const y=statsFor(t,"ytd");
  const rows=[["Revenue",s=>money(s.rev)],["Jobs",s=>s.jobs],["Avg ticket",s=>s.paid?money(s.avg):"—"],["Close rate",s=>s.opp?pct(s.close):"—"],["Sold",s=>money(s.sold)],["Estimates",s=>s.estN],["Leads",s=>s.leads],["Flips",s=>s.flips],["GM %",s=>s.rev?pct(s.gmPct):"—"],["Hours",s=>Math.round(s.hrs)],["$/hr",s=>s.hrs?money(s.revHr):"—"],["Callbacks",s=>s.cb],["Installs",s=>s.inst],["Recall jobs run",s=>s.recall],
    ...(t.att?[["Days worked",s=>s.daysW+" / "+s.sched],["Missed days",s=>s.missed],["Late clock-ins",s=>s.late],["PTO hours",s=>Math.round(s.pto)],["Hours clocked",s=>Math.round(s.clockHrs)]]:[])];
  return `<div class="card" style="margin-top:14px"><h3>${esc(t.full)} · month by month, ${S.snap.year}</h3><div class="tscroll"><table class="mtbl"><thead><tr><th></th>${MONTHS.slice(0,M+1).map((mn,m)=>`<th class="${m===M?"cur":""}">${mn}</th>`).join("")}<th class="ytd">YTD</th></tr></thead><tbody>
    ${rows.map(([n,f])=>`<tr><td>${n}</td>${ms.slice(0,M+1).map((s,m)=>`<td class="num ${m===M?"cur":""}">${f(s)}</td>`).join("")}<td class="num ytd">${f(y)}</td></tr>`).join("")}
    <tr><td>Memberships</td>${MONTHS.slice(0,M+1).map((_,m)=>`<td class="num ${m===M?"cur":""}">${t.mem.m?t.mem.m[m]:(m===M?t.mem.mtd:"·")}</td>`).join("")}<td class="num ytd">${t.mem.ytd}</td></tr>
    <tr><td>Reviews</td>${MONTHS.slice(0,M+1).map((_,m)=>`<td class="num ${m===M?"cur":""}">${t.rv.m?t.rv.m[m]:(m===M?t.rv.mtd:"·")}</td>`).join("")}<td class="num ytd">${t.rv.ytd}</td></tr>
    </tbody></table></div><p class="muted small" style="margin-bottom:0">${S.snap.auto&&S.snap.auto.mem?"Memberships, reviews and callbacks come from ServiceTitan automatically. Review text credits a first name only when one person has that name. The technician on the row is always credited.":"Memberships and reviews only have this month and year totals because the Leaderboard tab doesn't keep monthly history."}</p></div>`;
}
function detailHTML(r){
  const t=r.t; const o=S.techs[t.k]||{}; const today=Date.now();
  return `<div class="detail">
    <div class="card"><div class="row" style="margin-bottom:10px">${av(t.k,r.name,"m")}<div><h2>${esc(t.full)}</h2><div class="muted small">Score ${scoreText(r.score)} · ${esc(periodLabel(S.period))}</div></div></div>
      ${(roleOf(t)==="apprentice"?APP_METRICS.filter(m=>((S.cfg.appMetrics||{})[m.k]||m).w>0):roleOf(t)==="sales"?SALES_METRICS.filter(m=>((S.cfg.salesMetrics||{})[m.k]||m).w>0):METRICS.filter(m=>(S.cfg.metrics[m.k]||{}).w>0)).map(m=>{const p=r.parts[m.k]||{v:0,s:null}; return `<div class="mbar"><span>${m.label}</span><div class="t"><i style="width:${p.s==null?0:Math.round(p.s*100)}%;${m.inverse&&p.v>0?"background:var(--bad)":""}"></i></div><span class="v num">${p.s==null?(m.k==="rating"?"not rated":"n/a"):fmtM(m,p.v)}</span></div>`;}).join("")}
      <p class="muted small">Bars show progress to each target in Scoring rules.</p>
      <h3 style="margin-top:14px">Manager notes</h3>
      <textarea id="notes" data-k="${esc(t.k)}" placeholder="Coaching notes, ride-along feedback, goals for next month">${esc(o.notes||"")}</textarea>
    </div>
    <div class="card"><h3>Open estimates · ${t.openN} worth ${money(t.openAmt)}</h3>
      ${t.open.length?`<table class="olist">${t.open.map(e=>{const age=e.d?Math.floor((today-new Date(e.d+"T12:00"))/864e5):0; return `<tr><td>${esc(e.n)}<div class="muted small">Created ${esc(e.d)}${e.fu?" · follow up "+esc(e.fu):""}</div></td><td class="r"><span class="age ${age>30?"old":""}">${age}d</span></td><td class="r num"><b>${money(e.a)}</b></td></tr>`;}).join("")}</table>
      ${t.openN>t.open.length?`<p class="muted small">Showing the ${t.open.length} largest.</p>`:""}`:`<p class="muted">No open estimates.</p>`}
    </div></div>${monthTable(t)}`;
}

function paneTechs(){
  if (!S.snap) return `<div class="card"><p class="muted">Waiting for data from the sheet.</p></div>`;
  const all = Object.values(S.snap.techs).sort((a,b)=>((b.onBoard||b.autoShow?1:0)-(a.onBoard||a.autoShow?1:0))||a.full.localeCompare(b.full));
  const canUp = !!S.assets;
  return `<div class="card"><h2>Techs &amp; photos</h2><p class="muted small" style="margin-top:0">Photos load automatically from the tech headshot folder in Google Drive (files named Last_First). Uploading one here replaces the Drive photo for that tech. Photos are resized to 480 px and only people in 3R can see them.${canUp?"":" Photo upload isn't available in this view."}</p>
    <div class="grid2">${all.map(t=>{const o=S.techs[t.k]||{}; const on = o.show===true || (o.show!==false && ((t.onBoard && t.status!=="inactive") || t.autoShow));
      return `<div class="tcard">${av(t.k,o.display||t.full,"m")}<div class="meta">
        <input type="text" value="${esc(o.display||Sc.displayName(t, S.snap.techs, o))}" data-disp="${esc(t.k)}" aria-label="Board name for ${esc(t.full)}">
        <div class="muted small" style="margin-top:4px">${esc(t.full)} · ${esc(t.team||(t.onBoard?t.status:"not on Leaderboard tab"))}${t.startDate?" · started "+esc(t.startDate):""}</div>
        <label class="lbl">Grade as <select class="txt" style="width:auto;padding:3px 6px" data-role="${esc(t.k)}"><option value="tech" ${roleOf(t)==="tech"?"selected":""}>Technician</option><option value="apprentice" ${roleOf(t)==="apprentice"?"selected":""}>Apprentice</option><option value="sales" ${roleOf(t)==="sales"?"selected":""}>Sales</option></select></label>
        <label class="lbl"><input type="checkbox" data-show="${esc(t.k)}" ${on?"checked":""}> Show on board and scorecard</label>
        ${canUp?`<div class="row" style="margin-top:8px"><label class="btn ghost small" style="padding:5px 10px">${o.photo?"Replace photo":"Add photo"}<input type="file" accept="image/*" data-photo="${esc(t.k)}" hidden></label>${o.photo?`<button class="btn ghost small" style="padding:5px 10px" type="button" data-unphoto="${esc(t.k)}">Remove</button>`:""}</div>`:""}
      </div></div>`;}).join("")}</div></div>`;
}
function paneScoring(){
  const c=S.cfg.metrics; const tw=METRICS.reduce((a,m)=>a+(+(c[m.k]||{}).w||0),0);
  return `<div class="card"><h2>Scoring rules</h2><p class="muted small" style="margin-top:0">Each metric scores 0–100% of its target, then the weights blend them into one score. A 90+, B 80+, C 70+, D 60+. Month to date, dollar and count targets scale to today's share of the month, with at least a week of the goal so the first days are not graded against one day. Last 30 days keeps the full month. Year to date scales by how much of the year has passed. A rate with nothing behind it is left out instead of counting as zero. Lower-is-better metrics score 100% at zero and 50% at the allowed target. Set a weight to 0 to leave a metric out. The average-ticket goal on the Goals tab replaces the number here unless Board_Config sets t_avg.</p>
    <div class="fgrid"><span class="h">Metric</span><span class="h" style="text-align:right">Weight</span><span class="h" style="text-align:right">Monthly target</span>
    ${METRICS.map(m=>`<span><b>${m.label}</b><div class="muted small">${m.hint}</div></span><input type="number" min="0" max="100" step="1" data-w="${m.k}" value="${(c[m.k]||{}).w??m.w}" aria-label="${m.label} weight"><input type="number" min="0" step="any" data-tg="${m.k}" value="${(c[m.k]||{}).target??m.target}" aria-label="${m.label} target" ${m.k==="rating"?"disabled":""}>`).join("")}
    </div><p class="small" id="twt" style="margin:12px 0">Total weight ${tw}. Weights don't need to add to 100.</p>
    <h3 style="margin-top:22px">Apprentices</h3><p class="muted small" style="margin-top:0">Apprentices are graded on attendance and time off from ServiceTitan instead of sales numbers.</p>
    <div class="fgrid"><span class="h">Metric</span><span class="h" style="text-align:right">Weight</span><span class="h" style="text-align:right">Monthly target</span>
    ${APP_METRICS.map(m=>`<span><b>${m.label}</b><div class="muted small">${m.hint}</div></span><input type="number" min="0" max="100" step="1" data-aw="${m.k}" value="${((S.cfg.appMetrics||{})[m.k]||m).w}" aria-label="${m.label} weight"><input type="number" min="0" step="any" data-atg="${m.k}" value="${((S.cfg.appMetrics||{})[m.k]||m).target}" aria-label="${m.label} target" ${m.k==="rating"||m.fmt==="%"?"disabled":""}>`).join("")}
    </div>
    <h3 style="margin-top:22px">Sales</h3><p class="muted small" style="margin-top:0">For people set to "Sales" (e.g. Ross).</p>
    <div class="fgrid"><span class="h">Metric</span><span class="h" style="text-align:right">Weight</span><span class="h" style="text-align:right">Monthly target</span>
    ${SALES_METRICS.map(m=>`<span><b>${m.label}</b><div class="muted small">${m.hint}</div></span><input type="number" min="0" max="100" step="1" data-sw="${m.k}" value="${((S.cfg.salesMetrics||{})[m.k]||m).w}"><input type="number" min="0" step="any" data-stg="${m.k}" value="${((S.cfg.salesMetrics||{})[m.k]||m).target}" ${m.k==="rating"?"disabled":""}>`).join("")}
    </div>
    <div class="row" style="margin-top:14px"><button class="btn" type="button" id="saveScoring">Save scoring rules</button><button class="btn ghost" type="button" id="resetScoring">Reset to defaults</button></div></div>`;
}
function paneBoard(){
  const on=S.cfg.slides||{}; const w=S.snap&&S.snap.weather;
  return `<div class="card"><h2>Board</h2>
    <div class="fgrid" style="grid-template-columns:1fr 190px">
      <span><b>Seconds per slide</b></span><input type="number" min="5" max="120" id="rotSec" value="${S.cfg.rotateSec}">
      <span><b>Leaderboard period</b><div class="muted small">What the TV ranks techs by</div></span>
      <select id="bPer" class="txt">${["mtd","l30","ytd"].map(p=>`<option value="${p}" ${S.cfg.boardPeriod===p?"selected":""}>${periodLabel(p)}</option>`).join("")}</select>
      <span><b>Spotlight</b></span><select id="spMode" class="txt"><option value="rotate" ${S.cfg.spotMode!=="top"?"selected":""}>Rotate through every tech</option><option value="top" ${S.cfg.spotMode==="top"?"selected":""}>Top tech only</option></select>
      <span><b>Company totals</b><div class="muted small">Goal slide revenue, sold and calls booked</div></span><select id="coSrc" class="txt"><option value="auto" ${S.cfg.coSource!=="actuals"?"selected":""}>Calculated from job data</option><option value="actuals" ${S.cfg.coSource==="actuals"?"selected":""}>Actuals tab (typed in)</option></select>
    </div>
    <label class="lbl" style="margin-top:12px"><input type="checkbox" id="tvGr" ${S.cfg.tvGrades!==false?"checked":""}> Color TV metrics against the goal</label>
    <h3 style="margin-top:16px">Slides</h3>${SLIDES.map(s=>`<label class="lbl"><input type="checkbox" data-slide="${s.k}" ${on[s.k]!==false?"checked":""}> ${s.label}</label>`).join("")}
    <div class="row" style="margin-top:14px"><button class="btn" type="button" id="saveBoard">Save board settings</button><button class="btn ghost" type="button" onclick="location.hash='board'">Open board</button></div>
  </div>
  <div class="card"><h2>Weather</h2>
    ${w?`<div class="note ok">${esc(w.place)}: ${Math.round(w.t)}°, ${esc(WX(w.c)[1].toLowerCase())}. Updated by the sheet script ${esc(ago(w.up))}.</div>`:`<div class="note">No Weather tab yet. Add the 3R sheet script (Extensions → Apps Script in the sheet) and run <b>setup</b> once. It fills a Weather tab every hour and the board picks it up.</div>`}
  </div>
  <div class="card"><h2>Logo</h2><p class="muted small" style="margin-top:0">${S.cfg.logoId?"Using the logo you uploaded.":S.logoData?"Using “3R Logo.png” from Google Drive.":"Loading “3R Logo.png” from Google Drive…"} Upload a different file to replace it.</p>
    ${logoSrc()?`<div style="background:#000;border-radius:10px;padding:14px;margin-bottom:12px;display:flex;align-items:center;gap:14px">${logoHTML()}<span style="color:#B9C6CC;font-size:13px">Preview on the black header</span></div>`:""}
    <label class="lbl" style="margin-bottom:10px"><input type="checkbox" id="logoPlate" ${S.cfg.logoPlate!==false?"checked":""}> White background behind the logo (turn off if your logo is white)</label>
    ${S.assets?`<div class="row"><label class="btn ghost">${S.cfg.logoId?"Replace logo":"Upload logo"}<input type="file" accept="image/*" id="logoUp" hidden></label>${S.cfg.logoId?`<button class="btn ghost" type="button" id="logoRm">Use the Drive logo</button>`:""}</div>`:`<p class="muted small">Upload isn't available in this view.</p>`}
  </div>
  <div class="card"><h2>Data</h2>
    <p class="small" style="margin-top:0">Source: <b>3R Rotating KPI Board</b> Google Sheet. The board re-reads it every 5 minutes while an admin has this page open, then pushes the numbers to every screen showing the board.</p>
    <div class="note ${S.sync.state==="ok"?"ok":S.sync.state==="error"?"bad":""}">${esc(S.sync.msg)}${S.snapAt?` Last pushed ${esc(ago(S.snapAt))}.`:""}${S.snap?` ${S.snap.jobRows} job rows, ${S.snap.estRows} estimate rows.`:""}</div>
    <div class="row" style="margin-top:12px"><button class="btn" type="button" id="syncNow" ${S.mcp?"":"disabled"}>Refresh from sheet now</button></div>
    <p class="muted small" style="margin-top:12px">Revenue, jobs, avg ticket, close rate, gross margin, hours and leads come from ST Jobs, or Automation Jobs if that tab is the one filled in. Sold and open estimates come from ST Estimates or Automation Estimates. Callbacks on the scorecard come from ST Callbacks when that tab has rows, otherwise Call Back Record. Those are ServiceTitan callback jobs, not CSR callback requests. Installs are install job types over 4 hours. Membership grades come from ST Memberships when that tab has rows, otherwise the Leaderboard tab. Review grades come from MP Reviews when that tab has rows, otherwise ST Reviews, otherwise the Leaderboard tab. Goals come from Goals and YTD Goals. The race counts rows typed on the Flips, Memberships, and Review Tracker tabs. A Contest or Races row can change a race goal, prize, or start date. The Reviews tab is the quote list. Weekly booking rate, weekly and daily inbound calls, and abandoned calls come from the Call Center tab. Inbound is every call that came in, not calls answered on Actuals. Leave those cells blank until Pivotl's report has the numbers.</p>
  </div>`;
}

function wireAdmin(){
  document.querySelectorAll("[data-period]").forEach(b=>b.onclick=()=>{S.period=b.dataset.period; renderAdmin();});
  document.querySelectorAll("[data-sel]").forEach(tr=>tr.onclick=e=>{ if(e.target.closest(".stars")) return; S.sel = S.sel===tr.dataset.sel?null:tr.dataset.sel; renderAdmin(); if(S.sel) setTimeout(()=>{const d=document.querySelector(".detail"); d&&d.scrollIntoView({behavior:"smooth",block:"start"});},30); });
  document.querySelectorAll("[data-rate]").forEach(b=>b.onclick=e=>{ e.stopPropagation(); const k=b.dataset.rate, n=+b.dataset.n; const cur=(S.techs[k]||{}).rating||0; saveTech(k,{rating: cur===n?0:n}); });
  const notes=$("#notes"); if(notes){ let t; notes.oninput=()=>{clearTimeout(t); t=setTimeout(()=>saveTech(notes.dataset.k,{notes:notes.value.slice(0,4000)},true),900);}; }
  document.querySelectorAll("[data-disp]").forEach(i=>i.onchange=()=>saveTech(i.dataset.disp,{display:i.value.trim().slice(0,30)}));
  document.querySelectorAll("[data-show]").forEach(i=>i.onchange=()=>saveTech(i.dataset.show,{show:i.checked}));
  document.querySelectorAll("[data-role]").forEach(i=>i.onchange=()=>saveTech(i.dataset.role,{role:i.value}));
  document.querySelectorAll("[data-photo]").forEach(i=>i.onchange=()=>i.files[0]&&uploadPhoto(i.dataset.photo,i.files[0]));
  document.querySelectorAll("[data-unphoto]").forEach(b=>b.onclick=()=>saveTech(b.dataset.unphoto,{photo:"", photoSrc:"removed"}));
  const ss=$("#saveScoring"); if(ss) ss.onclick=()=>{ const m={}; METRICS.forEach(x=>{ m[x.k]={w:Math.max(0,+document.querySelector(`[data-w="${x.k}"]`).value||0), target:Math.max(0,+document.querySelector(`[data-tg="${x.k}"]`).value||x.target)}; }); const am={}; APP_METRICS.forEach(x=>{ am[x.k]={w:Math.max(0,+document.querySelector(`[data-aw="${x.k}"]`).value||0), target:Math.max(0,+document.querySelector(`[data-atg="${x.k}"]`).value||x.target)}; }); const sm={}; SALES_METRICS.forEach(x=>{ sm[x.k]={w:Math.max(0,+document.querySelector(`[data-sw="${x.k}"]`).value||0), target:Math.max(0,+document.querySelector(`[data-stg="${x.k}"]`).value||x.target)}; }); saveCfg({metrics:m, appMetrics:am, salesMetrics:sm},"Scoring rules saved"); };
  const rs=$("#resetScoring"); if(rs) rs.onclick=()=>saveCfg({metrics:defaultCfg().metrics, appMetrics:defaultCfg().appMetrics, salesMetrics:defaultCfg().salesMetrics},"Scoring reset to defaults");
  const sb=$("#saveBoard"); if(sb) sb.onclick=()=>{ const sl={}; document.querySelectorAll("[data-slide]").forEach(c=>sl[c.dataset.slide]=c.checked); saveCfg({rotateSec:Math.min(120,Math.max(5,+$("#rotSec").value||15)), boardPeriod:$("#bPer").value, spotMode:$("#spMode").value, coSource:$("#coSrc").value, tvGrades:$("#tvGr").checked, slides:sl},"Board settings saved"); };
  const lu=$("#logoUp"); if(lu) lu.onchange=async()=>{ const f=lu.files[0]; if(!f) return; try{ const blob=f.type==="image/svg+xml"?f:await resize(f,800,false); const a=await S.assets.upload(blob); await saveCfg({logoId:a.id},"Logo updated"); }catch(e){ toast(uploadMsg(e)); } };
  const lr=$("#logoRm"); if(lr) lr.onclick=()=>saveCfg({logoId:""},"Using the Drive logo");
  const lp=$("#logoPlate"); if(lp) lp.onchange=()=>saveCfg({logoPlate:lp.checked},"Logo background updated");
  const sn=$("#syncNow"); if(sn) sn.onclick=()=>{ if(!S.mcp) return; S.sync={state:"busy",msg:"Reading the sheet…"}; renderAdmin(); try{ S.mcp.invalidate(DRIVE, DL_TOOL); }catch(e){} };
}

/* ===================== writes ===================== */
async function saveTech(k, patch, quiet){
  const next = {...(S.techs[k]||{}), ...patch}; S.techs[k]=next; if(!quiet) route()==="admin"&&renderAdmin();
  if (!S.db) { toast("Saving isn't available in this view"); return; }
  try { await S.db.doc("techs/"+k).set(next); if(quiet && patch.notes!==undefined) toast("Notes saved"); }
  catch(e){ toast(e&&e.code==="invalid_argument"?"You need editor access to change this":"Couldn't save. Try again."); }
}
async function saveCfg(patch, msg){
  S.cfg = {...S.cfg, ...patch}; render();
  if (!S.db) { toast("Saving isn't available in this view"); return; }
  try { await S.db.doc("config/settings").set(S.cfg); toast(msg); }
  catch(e){ toast(e&&e.code==="invalid_argument"?"You need editor access to change this":"Couldn't save. Try again."); }
}
function uploadMsg(e){ const c=e&&e.code; return c==="quota_exceeded"?"Photo storage is full. Remove old photos first.":c==="invalid_request"?"That file type can't be used. Try a JPG or PNG.":"Upload failed. Try again."; }
function resize(file, max, square){
  return new Promise((res,rej)=>{ const img=new Image(); img.onload=()=>{ let w=img.width,h=img.height,sx=0,sy=0,sw=w,sh=h;
    if(square){ const m=Math.min(w,h); sx=(w-m)/2; sy=(h-m)/4; sw=sh=m; w=h=Math.min(max,m);} else { const r=Math.min(1,max/Math.max(w,h)); w=Math.round(w*r); h=Math.round(h*r); }
    const c=document.createElement("canvas"); c.width=w; c.height=h; c.getContext("2d").drawImage(img,sx,sy,sw,sh,0,0,w,h);
    c.toBlob(b=>b?res(b):rej(new Error("encode")), square?"image/jpeg":"image/png", .86); URL.revokeObjectURL(img.src); };
    img.onerror=()=>rej({code:"invalid_request"}); img.src=URL.createObjectURL(file); });
}
async function uploadPhoto(k, file){
  if (!S.assets) return; toast("Uploading photo…");
  try { const blob=await resize(file,480,true); const a=await S.assets.upload(blob); await saveTech(k,{photo:a.id, photoSrc:"manual"}); toast("Photo saved"); }
  catch(e){ toast(uploadMsg(e)); }
}

/* ===================== tech photos from Drive ===================== */
// Kate's headshot folder: files named Last_First.jpeg. A single name matches only when it is unique.
let photoSyncRunning=false;
function b64ToBlob(b64, type){ const bin=atob(b64); const a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return new Blob([a],{type:type||"image/jpeg"}); }
function matchTechKey(title){
  return Sc.matchTech((S.snap&&S.snap.techs)||{}, title);
}
async function syncDrivePhotos(mcp){
  if (photoSyncRunning || !S.assets || !S.snap || !S.canEdit) return; photoSyncRunning=true;
  let done=0, failed=0;
  try{
    const files=[]; let tok="";
    for (let i=0;i<5;i++){
      const args={query:`parentId = '${PHOTO_FOLDER}'`, pageSize:50, excludeContentSnippets:true}; if(tok) args.pageToken=tok;
      const r=await mcp.callTool(DRIVE, "search_files", args, {cache:{staleTime:6*3600e3}});
      let p=r.payload; if(typeof p==="string"){ try{p=JSON.parse(p);}catch(_){p={};} }
      (p.files||[]).forEach(f=>files.push(f)); tok=p.nextPageToken||""; if(!tok) break;
    }
    for (const f of files){
      if (!/^image\//.test(f.mimeType||"")) continue;
      const k=matchTechKey(f.title); if(!k) continue;
      const cur=S.techs[k]||{}, src="drive:"+f.id+":"+(f.modifiedTime||"");
      if (cur.photoSrc==="removed") continue;                             // manager removed it on purpose
      if (cur.photo && cur.photoSrc===src) continue;                       // already have this one
      if (cur.photo && !String(cur.photoSrc||"").startsWith("drive:")) continue; // a manager uploaded one by hand — keep it
      try{
        const d=await mcp.callTool(DRIVE, DL_TOOL, {fileId:f.id}, {cache:{staleTime:864e5}});
        let p=d.payload; if(typeof p==="string"){ try{p=JSON.parse(p);}catch(_){} }
        if(!p||!p.content) throw new Error("empty");
        const small=await resize(b64ToBlob(String(p.content).replace(/\\u003d/g,"="), p.mimeType||f.mimeType), 480, true);
        const a=await S.assets.upload(small);
        await saveTech(k, {photo:a.id, photoSrc:src}, true);
        done++;
      }catch(e){ failed++; console.warn("photo", f.title, e); }
    }
    if (done) toast(`Loaded ${done} tech photo${done>1?"s":""} from Drive`);
    if (failed) toast(`${failed} photo${failed>1?"s":""} couldn't load from Drive. Upload them in Techs & photos.`);
  } catch(e){ console.warn("photo folder", e); }
  finally{ photoSyncRunning=false; if(route()==="admin") renderAdmin(); }
}

/* ===================== logo ===================== */
// Renders the logo PDF the same way the team portal did: mark + wordmark, dark ink turned white for the black header.
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=()=>rej(new Error("load "+src)); document.head.appendChild(s); }); }
async function renderPortalLogo(b64){
  if (!window.pdfjsLib){ await loadScript(PDFJS+"pdf.min.js"); await loadScript(PDFJS+"pdf.worker.min.js"); }
  const bin=Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
  const pdf=await pdfjsLib.getDocument({data:bin, isEvalSupported:false}).promise;
  const shapes=[];
  for (let n=1;n<=Math.min(pdf.numPages,8);n++){
    const page=await pdf.getPage(n); const v0=page.getViewport({scale:1}); const scale=Math.min(6, 1400/Math.max(v0.width,v0.height));
    const vp=page.getViewport({scale}); const c=document.createElement("canvas"); c.width=Math.ceil(vp.width); c.height=Math.ceil(vp.height);
    const ctx=c.getContext("2d",{willReadFrequently:true}); ctx.fillStyle="#fff"; ctx.fillRect(0,0,c.width,c.height);
    await page.render({canvasContext:ctx, viewport:vp}).promise;
    const img=ctx.getImageData(0,0,c.width,c.height), d=img.data; let x0=c.width,y0=c.height,x1=-1,y1=-1;
    for (let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2], mx=Math.max(r,g,b), mn=Math.min(r,g,b);
      let a;
      if (mx-mn < 28){ a=1-mn/255; d[i]=d[i+1]=d[i+2]=255; }                 // black/gray ink → white, anti-aliasing kept as alpha
      else { a=Math.min(1,(255-mn)/217); d[i]=38; d[i+1]=164; d[i+2]=203; }   // brand blue
      if (a<0.06) a=0;
      d[i+3]=Math.round(a*255);
      if (a>0){ const p=i/4, x=p%c.width, y=(p/c.width)|0; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
    }
    if (x1<0) continue;
    ctx.putImageData(img,0,0);
    const w=x1-x0+1, h=y1-y0+1, H=Math.min(h,360), W=Math.round(w*H/h);
    const o=document.createElement("canvas"); o.width=W; o.height=H; o.getContext("2d").drawImage(c,x0,y0,w,h,0,0,W,H);
    shapes.push({n, ratio:w/h, url:o.toDataURL("image/png")});
  }
  if (!shapes.length) throw new Error("empty logo pdf");
  // portal used page 4 as the mark and page 2 as the wordmark; fall back to shape if the file differs
  const byN=k=>shapes.find(x=>x.n===k);
  let mark=byN(4), word=byN(2);
  if (!mark || mark.ratio>2.2) mark=shapes.slice().sort((a,b)=>Math.abs(a.ratio-1)-Math.abs(b.ratio-1))[0];
  if (!word || word.ratio<2.2) word=shapes.filter(x=>x!==mark).sort((a,b)=>b.ratio-a.ratio)[0];
  return {mark:mark.url, word:word&&word.ratio>2?word.url:"" };
}
function applyPortalLogo(P){ if(!P||!P.mark) return; if (S.portalLogo && S.portalLogo.mark===P.mark) return; S.portalLogo=P; try{ localStorage.setItem("3r-portal-logo", JSON.stringify(P)); }catch(_){} render(true); }
const BUILTIN_LOGO={mark:"data:image/png;base64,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",word:"data:image/png;base64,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"};
S.portalLogo=BUILTIN_LOGO;
try{ const c=JSON.parse(localStorage.getItem("3r-portal-logo")||"null"); if(c&&c.mark) S.portalLogo=c; }catch(_){}
async function loadPortalLogo(mcp){
  try{
    const r = await mcp.callTool(DRIVE, DL_TOOL, {fileId: LOGO_PDF}, {cache:{staleTime:864e5}});
    let p=r.payload; if(typeof p==="string"){ try{p=JSON.parse(p);}catch(_){} }
    if(!p||!p.content) return;
    const P = await renderPortalLogo(String(p.content).replace(/\\u003d/g,"="));
    applyPortalLogo(P);
    if (S.db && S.canEdit && (P.mark.length+P.word.length)<240000){ const cur=await S.db.doc("board/portallogo").get().catch(()=>null); if(!cur||!cur.exists||cur.data().mark!==P.mark) await S.db.doc("board/portallogo").set({...P, at:Date.now()}); }
  }catch(e){ console.warn("portal logo", e); }
}
async function loadLogo(mcp){
  try{
    const r = await mcp.callTool(DRIVE, DL_TOOL, {fileId: LOGO_FILE}, {cache:{staleTime:864e5}});
    let p=r.payload; if(typeof p==="string"){ try{p=JSON.parse(p);}catch(_){} }
    if(!p||!p.content) return;
    const data="data:"+(p.mimeType||"image/png")+";base64,"+String(p.content).replace(/\\u003d/g,"=");
    if (data===S.logoData) return;
    S.logoData=data; render(true);
    if (S.db && S.canEdit && data.length<250000){ const cur=await S.db.doc("board/logo").get().catch(()=>null); if(!cur||!cur.exists||cur.data().data!==data) await S.db.doc("board/logo").set({data, at:Date.now()}); }
  }catch(e){ /* keep text logo */ }
}

/* ===================== sheet sync ===================== */
function onDrive(ev){
  if (ev.type==="error"){
    const c=ev.error&&ev.error.code;
    const msg = {needs_reauth:"Google Drive needs to be reconnected. Go to claude.ai Settings → Connectors → Google Drive.",
      server_not_connected:"Add the Google Drive connector in claude.ai Settings → Connectors so the board can read the sheet.",
      selection_required:"Choose which Google Drive account to use when claude.ai asks.",
      not_in_manifest:"Google Drive access was turned off for this page. The board is showing the last numbers pushed.",
      tool_error:"Google Drive couldn't open the sheet: "+((ev.error&&ev.error.message)||"").slice(0,140),
      server_unavailable:"Google Drive didn't answer. Retrying on the next refresh."}[c] || "Couldn't read the sheet right now. Showing the last numbers pushed.";
    S.sync={state:"error", msg}; if(route()==="admin") renderAdmin(); return;
  }
  try{
    let p = ev.result && ev.result.payload;
    if (typeof p==="string"){ try{ p=JSON.parse(p); }catch(_){ } }
    const b64 = p && (p.content || (p.file&&p.file.content));
    if (!b64 || typeof b64!=="string") throw new Error("The sheet came back empty.");
    if (typeof XLSX==="undefined") throw new Error("The spreadsheet reader didn't load. Reload the page.");
    const wb = XLSX.read(b64.replace(/\\u003d/g,"="), {type:"base64", cellDates:true});
    const snap = buildSnapshot(wb);
    const storedAt = (ev.result.cache&&ev.result.cache.storedAt) || Date.now();
    applySnapshot(snap, storedAt, "sheet");
    S.sync={state:"ok", msg:`Reading "${(p.title||"3R Rotating KPI Board")}" from Google Drive. ${Object.keys(snap.techs).length} names, data through ${snap.dataThrough||"—"}.`};
    pushSnapshot(snap);
    render(true);
    if (S.mcp) syncDrivePhotos(S.mcp);
  }catch(e){ S.sync={state:"error", msg:(e&&e.message)||"Couldn't read the sheet."}; if(route()==="admin") renderAdmin(); }
}
let lastPushed = "";
async function pushSnapshot(snap){
  if (!S.db || !S.canEdit) return;
  const body = {...snap}; delete body.builtAt; const h = hashStr(JSON.stringify(body));
  if (h===lastPushed) return; lastPushed=h;
  try { await S.db.doc("board/snapshot").set({...snap, hash:h, pushedAt:Date.now()}); }
  catch(e){ lastPushed=""; if (e&&e.code==="quota_exceeded") toast("Board storage is full"); }
}
function applyPeople(snap, meta){
  const bound=Sc.bindTechMeta(meta||{}, (snap&&snap.techs)||{});
  S.techs=bound.meta;
  snap.ambiguous=(snap.ambiguous||[]).concat(bound.ambiguous||[]);
}
function applySnapshot(snap, at, src){
  if (snap && Sc.attachFeed) Sc.attachFeed(snap, null, Sc.nyNow());
  S.snap=snap; S.snapAt=at; S.snapSource=src;
}

/* ===================== routing ===================== */
function route(){ const h=location.hash.replace("#",""); if (h==="admin") return "admin"; if (h==="board") return "board"; return "board"; }
function render(soft){
  const r=route();
  $("#boardBtn").textContent = r==="admin"?"Open board":"Admin";
  if (r==="board") { renderBoard(); }
  else { clearTimeout(slideTimer); renderAdmin(); }
}
window.addEventListener("hashchange", ()=>render());
let tvUiTimer=null;
function showTvControls(){
  document.body.classList.add("tv-ui");
  clearTimeout(tvUiTimer);
  tvUiTimer=setTimeout(()=>document.body.classList.remove("tv-ui"), 4000);
}
document.addEventListener("mousemove", showTvControls);
document.addEventListener("pointerdown", showTvControls);
document.addEventListener("touchstart", showTvControls, {passive:true});
document.addEventListener("keydown", e=>{ if(route()!=="board") return; showTvControls(); if(e.key==="ArrowRight") go(1); if(e.key==="ArrowLeft") go(-1); if(e.key===" "){ e.preventDefault(); S.paused=!S.paused; renderBoard(); } });
$("#boardBtn").onclick=()=>{ location.hash = route()==="admin"?"board":"admin"; };

/* theme */
(function(){ let t=null; try{t=localStorage.getItem("3r-kpi-theme");}catch(_){}
  if(t) document.documentElement.dataset.theme=t;
  const upd=()=>{ const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme==="dark" : matchMedia("(prefers-color-scheme: dark)").matches; $("#themeBtn").textContent = dark?"Light":"Dark"; };
  $("#themeBtn").onclick=()=>{ const dark=$("#themeBtn").textContent==="Light"; const n=dark?"light":"dark"; document.documentElement.dataset.theme=n; try{localStorage.setItem("3r-kpi-theme",n);}catch(_){} upd(); };
  upd(); })();

/* ===================== hub mode (GitHub Pages / any TV browser) ===================== */
// Reads the 3R Data Hub web app. Set once in the TV's URL: ?hub=<Apps Script /exec URL>&t=<HUB_TOKEN>
// The address is remembered, including after the nightly reload strips the query string.
function hubMode(){
  const url = stored("3r-hub-url") || HUB_URL, tok = stored("3r-hub-t");
  if (!url || !tok){ S.sync={state:"error",msg:"Add ?hub=<data hub URL>&t=<token> to this page's address once. The TV remembers it."}; render(); return; }
  const pull = async () => {
    try{
      const r = await fetch(url+(url.includes("?")?"&":"?")+"t="+encodeURIComponent(tok)+"&view=snapshot", {cache:"no-store"});
      const j = await r.json(); if(!j.ok) throw new Error(j.error||"hub error");
      const snap=j.snapshot, c=snap.cfg||{};
      S.logoData = snap.logo || S.logoData;
      if (snap.logoPdf && snap.logoPdfHash !== (S.portalLogo||{}).h) renderPortalLogo(snap.logoPdf).then(P=>{ P.h=snap.logoPdfHash; applyPortalLogo(P); }).catch(e=>console.warn("portal logo",e));
      S.cfg=Sc.applySheetConfig(c);
      if (Sc.applyCompanyGoals) Sc.applyCompanyGoals(S.cfg, snap.goals, c);
      if (Sc.applyPaceGoals) Sc.applyPaceGoals(S.cfg, []);
      applyPeople(snap, snap.techMeta||{}); applySnapshot(snap, snap.builtAt, "hub");
      await mergeManualTabs(snap);
      S.sync={state:"ok",msg:"Live from the 3R Data Hub"}; render(true);
    }catch(e){ S.sync={state:"error",msg:"Couldn't reach the data hub. Showing the last numbers."}; if(!S.snap) render(); }
  };
  pull(); lightLoop(pull);
}

/* ===================== sheet mode (Google Sites embed / TV) ===================== */
// Sheet mode is the default so a TV that already opens this page with no query string keeps working.
// The Google API key is the fallback in js/settings.js, unless the TV was opened once with ?key=.
function fetchT(u, ms){ const c=new AbortController(); const t=setTimeout(()=>c.abort(), ms||25000); return fetch(u,{cache:"no-store",signal:c.signal}).finally(()=>clearTimeout(t)); }
async function fetchTab(id, tab, apiKey){
  const u=`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent("'"+tab+"'")}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&key=${encodeURIComponent(apiKey)}`;
  const r=await fetchT(u); if(!r.ok) return null; const j=await r.json(); return j.values||[];
}
async function listSheetTitles(id, apiKey){
  const u=`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties.title&key=${encodeURIComponent(apiKey)}`;
  try{
    const r=await fetchT(u, 20000); if(!r.ok) return null;
    const j=await r.json();
    return (j.sheets||[]).map(s=>s.properties&&s.properties.title).filter(Boolean);
  }catch(e){ return null; }
}
function titlesToFetch(wanted, titles){
  if (titles && titles.length){
    const by={};
    titles.forEach(t=>{ by[String(t).trim().toLowerCase()]=t; });
    return wanted.map(w=>by[String(w).trim().toLowerCase()]).filter(Boolean);
  }
  // No tab list. Skip names that 400 with "Unable to parse range" on this sheet.
  const skip={races:1, contest:1, weather:1, "automation estimates":1};
  return wanted.filter(t=>!skip[String(t).trim().toLowerCase()]);
}
async function loadTabRows(id, apiKey, wanted){
  const titles=await listSheetTitles(id, apiKey);
  const names=titlesToFetch(wanted, titles);
  const tabs=await Promise.all(names.map(t=>fetchTab(id, t, apiKey).catch(()=>null)));
  const rows={};
  names.forEach((t,i)=>{ if(tabs[i]) rows[String(t).trim().toLowerCase()]=tabs[i]; });
  return rows;
}
async function loadBonusFlips(apiKey){
  const id=SETTINGS.BONUS_SHEET, tab=SETTINGS.BONUS_TAB;
  if(!id||!tab||!apiKey) return null;
  // A:B is status and date received. D is the job number. F is date closed. O is the tech.
  // Commission columns are not requested.
  const parts=["A:B","D:D","F:F","O:O"];
  const q=parts.map(p=>"ranges="+encodeURIComponent("'"+tab+"'!"+p)).join("&");
  const u=`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&key=${encodeURIComponent(apiKey)}`;
  try{
    const r=await fetchT(u, 15000);
    if(!r.ok) return null;
    const j=await r.json();
    const ranges=j.valueRanges||[];
    const col=i=> (ranges[i]&&ranges[i].values)||[];
    const received=col(0), jobs=col(1), closed=col(2), techs=col(3);
    const n=Math.max(received.length, jobs.length, closed.length, techs.length);
    const out=[["Job ID","Date","Tech"]];
    for(let i=1;i<n;i++){
      const name=techs[i]&&techs[i][0]!=null?String(techs[i][0]).trim():"";
      if(!name) continue;
      const jid=jobs[i]&&jobs[i][0]!=null?jobs[i][0]:"";
      const when=(closed[i]&&closed[i][0])||(received[i]&&received[i][1])||"";
      out.push([jid, when, name]);
    }
    return out.length>1?out:null;
  }catch(e){ return null; }
}
async function directWeather(){
  try{
    const r=await fetchT("https://api.open-meteo.com/v1/forecast?latitude=42.1615&longitude=-70.7928&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FNew_York&forecast_days=6");
    const j=await r.json(); const c=j.current,d=j.daily;
    return {place:"Norwell, MA", t:c.temperature_2m, f:c.apparent_temperature, c:c.weather_code, w:c.wind_speed_10m, up:Date.now(), days:d.time.map((x,i)=>({d:x,c:d.weather_code[i],hi:d.temperature_2m_max[i],lo:d.temperature_2m_min[i],p:d.precipitation_probability_max[i]||0}))};
  }catch(e){ return null; }
}
function sheetMode(){
  const q=new URLSearchParams(location.search); const id=q.get("sheet")||DEFAULT_SHEET;
  const apiKey=sheetKey();
  restoreCached();
  if(!apiKey){
    S.sync={state:"error", msg:"This screen has no Google API key. Open it once with ?key=... or switch it to ?hub= and ?t=."};
    if(!S.snap) render();
    return;
  }
  let busy=false;
  const pull = async () => {
    if (busy) return; busy=true;
    try{
      const rows = await loadTabRows(id, apiKey, SHEET_TABS);
      const bonus = await loadBonusFlips(apiKey);
      if (bonus) rows["bonus flips"]=bonus;
      const wb={SheetNames:[],Sheets:{}, __rows:rows};
      Object.keys(rows).forEach(k=>{ wb.SheetNames.push(k); });
      if (!wb.SheetNames.length) throw new Error("Couldn't read the KPI sheet. Check it's shared \"anyone with the link can view\".");
      const snap=buildSnapshot(wb);
      if (!snap.weather) snap.weather = await directWeather();
      const cfgRows=rows["board_config"]||[]; const c={}; cfgRows.slice(1).forEach(r=>{ if(String(r[0]||"").trim()) c[String(r[0]).trim()]=r[1]; });
      S.cfg=Sc.applySheetConfig(c);
      if (Sc.applyCompanyGoals) Sc.applyCompanyGoals(S.cfg, snap.goals, c);
      if (Sc.applyPaceGoals) Sc.applyPaceGoals(S.cfg, rows["pace goals"]||[]);
      applyPeople(snap, Sc.parseTechMeta(rows["board_techs"]||[])); applySnapshot(snap, Date.now(), "sheet");
      S.sync={state:"ok",msg:"Live from the KPI sheet"}; saveCached(); render(true);
    }catch(e){ S.sync={state:"error",msg:(e&&e.message)||"Couldn't reach the sheet. Showing the last numbers."}; if(!S.snap) render(); }
    finally{ busy=false; }
  };
  pull(); lightLoop(pull);
}
/* ---- TV reliability: light refresh schedule, offline cache, watchdog, nightly reload, screen awake ---- */
// ServiceTitan data only changes at 5 AM and 1 PM, so the TV doesn't need to re-download all day.
function nextPullMs(){ const h=Sc.nyParts(new Date()).hh; return (h>=6&&h<19) ? 15*60*1000 : 60*60*1000; }
function lightLoop(pull){
  const tick2=()=>{ setTimeout(()=>{ if(document.visibilityState!=="hidden") pull(); tick2(); }, nextPullMs()); }; tick2();
  window.addEventListener("online", ()=>setTimeout(pull, 3000));
}
function saveCached(){ try{ localStorage.setItem("3r-board-cache", JSON.stringify({snap:S.snap, cfg:S.cfg, techs:S.techs, at:S.snapAt})); }catch(_){ /* too big or blocked: fine */ } }
function restoreCached(){ try{ const c=JSON.parse(localStorage.getItem("3r-board-cache")||"null"); if(c&&c.snap){ S.snap=c.snap; if(Sc.attachFeed) Sc.attachFeed(S.snap, null, Sc.nyNow()); S.cfg=Object.assign(defaultCfg(), c.cfg||{}); S.techs=c.techs||{}; S.snapAt=c.at||0; S.snapSource="cache"; S.sync={state:"ok",msg:"Showing saved numbers while reconnecting"}; render(); } }catch(_){} }
async function mergeManualTabs(snap){
  const apiKey=sheetKey(); if(!apiKey||!snap) return;
  const id=(S.cfg&&S.cfg.sheetId)||DEFAULT_SHEET;
  const names=["Announcements","Team Spotlight","Contest","Races","Flips",SETTINGS.MEMBERSHIP_TAB,SETTINGS.REVIEW_TRACKER_TAB,"Board_Config","Call Center","ST Callbacks"];
  try{
    const wb={__rows:await loadTabRows(id, apiKey, names)};
    if(Object.keys(wb.__rows).length) Sc.attachFeed(snap, wb, Sc.nyNow());
    const cfgRows=wb.__rows.board_config;
    if(cfgRows){
      const c={};
      cfgRows.slice(1).forEach(r=>{ if(String(r[0]||"").trim()) c[String(r[0]).trim()]=r[1]; });
      if(c.flip_goal!=null && c.flip_goal!=="" && isFinite(+c.flip_goal)) S.cfg.flipGoal=+c.flip_goal;
    }
  }catch(_){}
}
let lastAdvance=Date.now();
function reliability(){
  // Resource errors (a missing photo) must not restart the countdown.
  // A script error only re-arms the timer when one is not already waiting.
  const onErr=(e)=>{
    if (e && e.target && e.target!==window) return;
    if (route()!=="board" || S.paused || slideTimer) return;
    try { schedule(); } catch (_) {}
  };
  window.addEventListener("error", onErr);
  window.addEventListener("unhandledrejection", e=>{ e.preventDefault&&e.preventDefault(); onErr(e); });
  // watchdog: if slides stop moving, restart the rotation
  setInterval(()=>{ if(route()==="board" && !S.paused && (!slideTimer || Date.now()-lastAdvance > rotateMs()*2+10000)){ try{ go(1); }catch(_){ location.reload(); } } }, 20000);
  // nightly reload at ~3:30 AM clears memory so the TV can run for weeks
  const np=Sc.nyParts(new Date()); let nextReload=Sc.nyDate(np.y, np.m, np.d, 3, 30, 0); if(nextReload<=new Date()) nextReload=Sc.addNyDays(nextReload, 1);
  setTimeout(()=>location.reload(), nextReload-Date.now());
  // keep the screen awake: Wake Lock where supported, plus a tiny silent looping video (works on most smart-TV browsers)
  const wake=async()=>{ try{ if("wakeLock" in navigator && document.visibilityState==="visible") await navigator.wakeLock.request("screen"); }catch(_){} };
  wake();
  document.body.classList.toggle("page-hidden", document.visibilityState==="hidden");
  document.addEventListener("visibilitychange", ()=>{
    document.body.classList.toggle("page-hidden", document.visibilityState==="hidden");
    wake();
    if(document.visibilityState==="visible") keep.play().catch(()=>{});
  });
  const keep=document.createElement("video"); keep.muted=true; keep.loop=true; keep.playsInline=true; keep.setAttribute("playsinline",""); keep.setAttribute("muted","");
  keep.style.cssText="position:fixed;width:1px;height:1px;opacity:.01;left:0;bottom:0;pointer-events:none";
  keep.innerHTML='<source src="data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALeEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEeTbuMU6uEHFO7a1OsggLI7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiEDDiAAAAAAAFlSua8GuAQAAAAAAADjXgQFzxYiw2HJLY9Bt4pyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhDuaygDgibCBELqBEJqBAhJUw2f8c3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDBzc9ZjwItjxYiw2HJLY9Bt4mfIoUWjh0VOQ09ERVJEh5RMYXZjNjAuMzEuMTAyIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MTAuMDAwMDAwMDAwAB9DtnVAr+eBAKOjgQAAgBACAJ0BKhAAEAAARwiFhYiZhIgCAgAMDWAA/v+rUICjmYED6ACxAQABEBAAGAAwP/QMAAAA/v+rUICjmYEH0ACxAQABEBAAGAAwP/QMAAAA/v+rUICjmYELuACxAQABEBAAGAAwP/QMAAAA/v+rUICjmYEPoACxAQABEBAAGAAwP/QMAAAA/v+rUICjmYETiACxAQABEBAAGAAwP/QMAAAA/v+rUIAfQ7Z17+eCF3CjmYEAAACxAQABEBAAGAAwP/QMAAAA/v+rUICjmIED6ACRAQABEBAUYADA/9AwAAD+/6tQgKOZgQfQALEBAAEQEAAYADA/9AwAAAD+/6tQgKOZgQu4ALEBAAEQEAAYADA/9AwAAAD+/6tQgBxTu2uRu4+zgQC3iveBAfGCAZ/wgQM=" type="video/webm"><source src="data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANLbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAJxAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAnV0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAJxAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAACcQAAAAAAABAAAAAAHtbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAACgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABmG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAVhzdGJsAAAAuHN0c2QAAAAAAAAAAQAAAKhhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALmF2Y0MBQsAK/+EAFmdCwArZHsBEAAADAAQAAAMACDxImSABAAVoy4PLIAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAAJHAAACRwAAABhzdHRzAAAAAAAAAAEAAAAKAABAAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAAKAAAAAQAAADxzdHN6AAAAAAAAAAAAAAAKAAAChgAAAAoAAAAKAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAABRzdGNvAAAAAAAAAAEAAAN7AAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2MC4xNi4xMDAAAAAIZnJlZQAAAuFtZGF0AAACcAYF//9s3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NCByMzEwOCAzMWUxOWY5IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAyMyAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTAgcmVmPTMgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MToweDExMSBtZT1oZXggc3VibWU9NyBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MSA4eDhkY3Q9MCBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tMiB0aHJlYWRzPTEgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAA5liIQF////D0UAAVefgAAAAAZBmjgL+oAAAAAGQZpUAv6gAAAABUGaYBf1AAAABUGagBf1AAAABUGaoBf1AAAABUGawBf1AAAABUGa4Bf1AAAABUGbABb1AAAABUGbIBX1" type="video/mp4">';
  document.body.appendChild(keep); keep.play().catch(()=>{});
  const kick=()=>{ keep.play().catch(()=>{}); wake(); const d=document.documentElement; if(!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(()=>{}); };
  document.addEventListener("click", kick, {once:true}); document.addEventListener("keydown", kick, {once:true});
  // extra safety: fresh reload every 6 hours (skips if paused by a person)
  setInterval(()=>{ if(!S.paused) location.reload(); }, 6*3600*1000);
}
function applyHubCfg(c){ S.cfg=Sc.applySheetConfig(c); if(S.snap && Sc.applyCompanyGoals) Sc.applyCompanyGoals(S.cfg, S.snap.goals, c); }

/* ===================== boot ===================== */
setInterval(tick, 30000);
render();
(async function boot(){
  const C = window.claude;
  if (!C || typeof C.use!=="function"){ reliability(); startData(); return; }
  const [user, db] = await Promise.all([C.use("user").catch(()=>null), C.use("db").catch(()=>null)]);
  if (user){ try{ S.canEdit = !!(await user.canEdit()); S.isOwner = !!(await user.isOwner()); }catch(_){} }
  S.db = db;
  if (db){
    db.doc("config/settings").onSnapshot(s=>{ if(s.exists){ const d=s.data(); S.cfg={...defaultCfg(), ...d, slides:{...defaultCfg().slides, ...(d.slides||{})}, metrics:{...defaultCfg().metrics, ...(d.metrics||{})}, appMetrics:{...defaultCfg().appMetrics, ...(d.appMetrics||{})}, salesMetrics:{...defaultCfg().salesMetrics, ...(d.salesMetrics||{})}}; render(true);} }, ()=>{});
    db.collection("techs").onSnapshot(q=>{ const o={}; q.docs.forEach(d=>o[d.id]=d.data()); S.techs=o; const ae=document.activeElement; if(ae && (ae.id==="notes"||ae.dataset&&ae.dataset.disp)) return; render(true); }, ()=>{});
    db.doc("board/portallogo").onSnapshot(s=>{ if(s.exists) applyPortalLogo({mark:s.data().mark, word:s.data().word}); }, ()=>{});
    db.doc("board/logo").onSnapshot(s=>{ if(s.exists){ const d=s.data().data; if(d && d!==S.logoData){ S.logoData=d; render(true);} } }, ()=>{});
    db.doc("board/snapshot").onSnapshot(s=>{ if(!s.exists) { if(!S.snap) { S.sync = S.canEdit?S.sync:{state:"idle",msg:"Waiting for a manager to open Admin and load the sheet."}; render(true);} return; }
      const d=s.data(); if (S.snapSource==="sheet" && S.snap && d.hash===lastPushed) return; // already showing it
      if (S.snapSource!=="sheet" || !S.snap || (d.builtAt||0) > (S.snap.builtAt||0)) { applySnapshot(d, d.pushedAt||d.builtAt, "db"); if(!S.canEdit) S.sync={state:"ok",msg:"Live"}; render(true); }
    }, ()=>{});
  } else if (!S.canEdit) { S.sync={state:"error",msg:"Live data isn't available in this view."}; render(); }
  if (S.canEdit){
    C.use("assets").then(a=>{ S.assets=a; if(route()==="admin") renderAdmin(); }).catch(()=>{});
    const mcp = await C.use("mcp").catch(()=>null); S.mcp=mcp;
    if (!mcp){ S.sync={state:"error",msg:"Google Drive isn't available in this view. Showing the last numbers pushed."}; render(true); return; }
    loadLogo(mcp); loadPortalLogo(mcp);
    S.sync={state:"busy",msg:"Reading the sheet from Google Drive…"}; render(true);
    mcp.watchTool(DRIVE, DL_TOOL, {fileId:S.cfg.sheetId||DEFAULT_SHEET, exportMimeType:XLSX_MIME}, onDrive, {refetchInterval:300000, cache:{staleTime:240000}});
  }
})();
