/* 3R office boards. One still screen per office, drawn entirely from one tab of a Google Sheet.
   Open boards.html?b=field, ?b=phones, ?b=office or ?b=owner.

   The tab is a list of rows. Column A says what the row is:
     title | Title | Kicker
     hero  | Label | Value | Sub text | status | bar % | mark %     one large number, top left
     tile  | Label | Value | Sub text | status | bar % | mark %     right-hand column
     table | Heading | Col 1 | Col 2 | ...                           starts a table, then:
     row   | Cell 1 | Cell 2 | ...                                   first cell is the row name
     list  | Heading                                                 starts a list, then:
     item  | Text | Tag | status
     bars  | Heading                                                 starts a bar chart, then:
     bar   | Label | Number | Shown as | status
     foot  | Footer text
   status is good, warn, bad or blank. A cell written {warn}Call today draws as a coloured tag.

     calc  | anything                                                helper cells for formulas, never drawn
   Rows with every cell blank are skipped, so a formula can fill fewer rows than it has room for.

   The owner board holds bank and margin figures, so its sheet id is never written in this file.
   Open the board once with ?sheet=<id>; the browser remembers it. */
(function(){
  "use strict";
  var SETTINGS = window.BOARD_SETTINGS || {};
  var BOARDS = {
    field:  {tab:"Board_Field",  name:"Field manager", ownSheet:false},
    phones: {tab:"Board_Phones", name:"Phones",        ownSheet:false},
    office: {tab:"Board_Office", name:"Office manager", ownSheet:false},
    owner:  {tab:"Board_Owner",  name:"Owner",         ownSheet:true}
  };
  var REFRESH_MS = 5*60*1000, STALE_MS = 4*60*60*1000;
  var $ = function(id){ return document.getElementById(id); };
  var esc = function(v){ return String(v == null ? "" : v).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var get = function(k){ try{ return localStorage.getItem(k)||""; }catch(e){ return ""; } };
  var put = function(k,v){ try{ localStorage.setItem(k,v); }catch(e){} };
  var STATUS = {good:1, warn:1, bad:1};
  var st = function(v){ v=String(v||"").trim().toLowerCase(); return STATUS[v] ? v : ""; };
  var pct = function(v){ var n=parseFloat(String(v==null?"":v).replace(/[^0-9.\-]/g,"")); return isFinite(n) ? Math.max(0, Math.min(100, n)) : null; };

  var q = new URLSearchParams(location.search);
  var bKey = String(q.get("b")||"").trim().toLowerCase();
  var board = BOARDS[bKey];
  if (q.get("key")) put("3r-sheet-key", q.get("key"));
  if (board && q.get("sheet")) put("3r-board-sheet-"+bKey, q.get("sheet"));
  if (q.get("key") || (board && board.ownSheet && q.get("sheet"))){
    q.delete("key"); if (board && board.ownSheet) q.delete("sheet");
    try{ history.replaceState(null, "", location.pathname+"?"+q.toString()); }catch(e){}
  }
  var apiKey = get("3r-sheet-key") || SETTINGS.SHEET_KEY_FALLBACK || "";
  var sheetId = board ? (get("3r-board-sheet-"+bKey) || (board.ownSheet ? "" : SETTINGS.DEFAULT_SHEET || "")) : "";
  var cacheKey = "3r-board-rows-"+bKey;
  var lastGood = 0;

  function cell(v){
    var s = String(v == null ? "" : v);
    var m = /^\{(good|warn|bad|blue|mute)\}\s*(.*)$/i.exec(s);
    if (!m) return esc(s);
    var c = m[1].toLowerCase();
    return '<span class="pill '+(STATUS[c]?c:"")+'"'+(c==="blue"?' style="color:var(--blue)"':"")+'>'+esc(m[2])+'</span>';
  }
  function barHTML(p, status, mark){
    if (p == null) return "";
    return '<div class="bar"><i class="'+status+'" style="width:'+p+'%"></i>'+(mark==null?"":'<b style="left:'+mark+'%"></b>')+'</div>';
  }
  function tileHTML(r, hero){
    var status = st(r[4]);
    return '<div class="card '+(hero?"hero grow":"grow")+'" style="justify-content:center"><div class="lbl">'+esc(r[1])+'</div>'
      +'<div class="val '+status+'">'+esc(r[2])+'</div>'+barHTML(pct(r[5]), status, r[6]===""||r[6]==null?null:pct(r[6]))
      +(r[3]?'<div class="sub">'+esc(r[3])+'</div>':"")+'</div>';
  }
  function parse(rows){
    var out = {title:"", kicker:"", foot:"", heroes:[], tiles:[], sections:[]}; var cur = null;
    (rows||[]).forEach(function(raw){
      var r = (raw||[]).map(function(c){ return c == null ? "" : c; });
      var t = String(r[0]||"").trim().toLowerCase(); if (!t) return;
      if (t==="title"){ out.title=r[1]||""; out.kicker=r[2]||""; }
      else if (t==="foot"){ out.foot=r[1]||""; }
      else if (t==="hero"){ out.heroes.push(r); }
      else if (t==="tile"){ out.tiles.push(r); }
      else if (t==="table"||t==="list"||t==="bars"){ cur={kind:t, head:r[1]||"", cols:r.slice(2).filter(function(c){ return String(c).trim()!==""; }), rows:[]}; out.sections.push(cur); }
      else if ((t==="row"||t==="item"||t==="bar") && cur){ var cells=r.slice(1); if (cells.some(function(c){ return String(c).trim()!==""; })) cur.rows.push(cells); }
    });
    return out;
  }
  function sectionHTML(s){
    var h = '<div class="card '+(s.kind==="list"?"fit":"grow")+'"><div class="lbl">'+esc(s.head)+'</div>';
    if (!s.rows.length) return h+'<div class="sub">Nothing to show right now.</div></div>';
    if (s.kind==="table"){
      var n = s.cols.length || Math.max.apply(null, s.rows.map(function(r){ return r.length; }));
      h += '<table><thead><tr>'+s.cols.map(function(c){ return '<th scope="col">'+esc(c)+'</th>'; }).join("")+'</tr></thead><tbody>';
      s.rows.forEach(function(r){
        h += '<tr>'; for (var i=0;i<n;i++) h += i===0 ? '<th scope="row">'+cell(r[i])+'</th>' : '<td>'+cell(r[i])+'</td>'; h += '</tr>';
      });
      return h+'</tbody></table></div>';
    }
    if (s.kind==="list"){
      s.rows.forEach(function(r){
        var c = st(r[2]);
        h += '<div class="item"><span>'+esc(r[0])+'</span>'+(r[1]?'<span class="pill '+c+'">'+esc(r[1])+'</span>':"")+'</div>';
      });
      return h+'</div>';
    }
    var nums = s.rows.map(function(r){ var n=parseFloat(String(r[1]).replace(/[^0-9.\-]/g,"")); return isFinite(n)?n:0; });
    var max = Math.max.apply(null, nums.map(Math.abs)) || 1;
    h += '<div class="bars">';
    s.rows.forEach(function(r,i){
      h += '<div><i class="'+st(r[3])+'" style="height:'+Math.max(4, Math.round(Math.abs(nums[i])/max*70))+'%"></i><b>'+esc(r[2]||r[1])+'</b><span>'+esc(r[0])+'</span></div>';
    });
    return h+'</div></div>';
  }
  function draw(rows){
    var d = parse(rows);
    $("title").textContent = d.title || (board.name+" board");
    $("kicker").textContent = d.kicker || "3R Plumbing & Mechanical";
    $("foot").textContent = d.foot || "";
    document.title = "3R · "+(d.title || board.name);
    var main = d.heroes.map(function(r){ return tileHTML(r, true); }).join("") + d.sections.map(sectionHTML).join("");
    var side = d.tiles.map(function(r){ return tileHTML(r, false); }).join("");
    if (!main && !side){ message("The <b>"+esc(board.tab)+"</b> tab is empty."); return; }
    $("body").innerHTML = (main?'<div class="rb-col rb-main">'+main+'</div>':"") + (side?'<div class="rb-col rb-side">'+side+'</div>':"");
  }
  function message(html){ $("body").innerHTML = '<div class="msg">'+html+'</div>'; }
  function syncNote(){
    var el = $("sync"); if (!el) return;
    if (!lastGood){ el.textContent = ""; return; }
    var age = Date.now()-lastGood;
    el.textContent = age > STALE_MS ? "Numbers may be old. Last read "+new Date(lastGood).toLocaleString("en-US") : "Updated "+new Date(lastGood).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    el.className = age > STALE_MS ? "warn" : "";
  }
  function pull(){
    var u = "https://sheets.googleapis.com/v4/spreadsheets/"+encodeURIComponent(sheetId)+"/values/"+encodeURIComponent("'"+board.tab+"'")+"?valueRenderOption=FORMATTED_VALUE&key="+encodeURIComponent(apiKey);
    var ctl = new AbortController(); var timer = setTimeout(function(){ ctl.abort(); }, 25000);
    return fetch(u, {cache:"no-store", signal:ctl.signal}).then(function(r){
      if (!r.ok) throw new Error(r.status===403 ? "share" : r.status===400 ? "tab" : "net");
      return r.json();
    }).then(function(j){
      var rows = j.values || [];
      lastGood = Date.now(); put(cacheKey, JSON.stringify({at:lastGood, rows:rows}));
      draw(rows); syncNote();
    }).catch(function(e){
      if (lastGood){ syncNote(); return; }
      var why = e && e.message;
      message(why==="share" ? "This board's sheet is not shared for viewing by link yet, so the screen can't read it."
        : why==="tab" ? "The sheet has no tab named <b>"+esc(board.tab)+"</b>."
        : "Couldn't reach the sheet. Trying again in a few minutes.");
    }).finally(function(){ clearTimeout(timer); });
  }
  function clock(){ var el=$("clock"); if (el) el.textContent = new Date().toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit", timeZone:SETTINGS.TIMEZONE||"America/New_York"}); }

  clock(); setInterval(clock, 20000);
  if (!board){
    message("Add which board to the link: <b>?b=field</b>, <b>?b=phones</b>, <b>?b=office</b> or <b>?b=owner</b>.");
    return;
  }
  if (!sheetId){
    $("title").textContent = board.name+" board";
    message("This screen hasn't been told which sheet to read. Open it once with <b>&amp;sheet=</b> and the sheet's id on the end of the link.");
    return;
  }
  if (!apiKey){ message("This screen has no Google API key. Open it once with <b>&amp;key=</b> on the end of the link."); return; }
  try{ var c = JSON.parse(get(cacheKey)||"null"); if (c && c.rows){ lastGood = c.at||0; draw(c.rows); syncNote(); } }catch(e){}
  pull(); setInterval(pull, REFRESH_MS); setInterval(syncNote, 60000);
  // Reload once a night so a TV left on picks up new code.
  setInterval(function(){ var n=new Date(); if (n.getHours()===3 && n.getMinutes()===30) location.reload(); }, 60000);
})();
