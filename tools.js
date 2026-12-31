(function(){
"use strict";
var DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function money(n,cur){try{return new Intl.NumberFormat(cur==="CAD"?"en-CA":"en-US",{style:"currency",currency:cur||"USD"}).format(n);}catch(e){return "$"+n.toFixed(2);}}
function fmtH(h){return (Math.round(h*100)/100).toString();}
function timeToMin(t){if(!t)return null;var p=t.split(":");return (+p[0])*60+(+p[1]||0);}
function paidHours(inT,outT,breakMin){
  var a=timeToMin(inT),b=timeToMin(outT);
  if(a===null||b===null)return 0;
  var mins=b-a; if(mins<=0)mins+=1440;
  mins-=Math.max(0,+breakMin||0);
  return Math.max(0,mins)/60;
}
function timesheetTotals(rows){
  var total=0;rows.forEach(function(r){total+=paidHours(r.inT,r.outT,r.breakMin);});
  var ot=Math.max(0,total-40);
  return {total:total,regular:total-ot,overtime:ot};
}
function parseShift(s){
  if(!s)return 0; s=String(s).trim().toLowerCase();
  if(!s||s==="off"||s==="-")return 0;
  var m=s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if(!m)return 0;
  function toMin(h,min,ap){
    h=+h;min=+(min||0);
    if(ap==="pm"&&h<12)h+=12;
    if(ap==="am"&&h===12)h=0;
    return h*60+min;
  }
  var start=toMin(m[1],m[2],m[3]),end=toMin(m[4],m[5],m[6]);
  if(!m[3]&&!m[6]&&end<=start&&end+720>start&&start<720)end+=720; /* 9-5 => 9am-5pm */
  if(end<=start)end+=1440; /* overnight */
  return (end-start)/60;
}
function addDays(d,n){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x;}
function payDates(first,freq,count){
  var out=[],d=new Date(first.getFullYear(),first.getMonth(),first.getDate());
  if(freq==="weekly"||freq==="biweekly"){
    var step=freq==="weekly"?7:14;
    for(var i=0;i<count;i++)out.push(addDays(d,step*i));
  }else if(freq==="monthly"){
    var day=d.getDate();
    for(var j=0;j<count;j++){
      var y=d.getFullYear(),mo=d.getMonth()+j;
      var last=new Date(y,mo+1,0).getDate();
      out.push(new Date(y,mo,Math.min(day,last)));
    }
  }else{ /* semimonthly */
    var pair=d.getDate()<=15?[1,15]:[15,0]; /* 0 = last day */
    var cur=new Date(d.getFullYear(),d.getMonth(),1),guard=0;
    while(out.length<count&&guard++<60){
      pair.forEach(function(dd){
        var last=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
        var date=new Date(cur.getFullYear(),cur.getMonth(),dd===0?last:dd);
        if(date>=d&&out.length<count)out.push(date);
      });
      cur=new Date(cur.getFullYear(),cur.getMonth()+1,1);
    }
  }
  return out;
}
function threePaycheckMonths(first){
  var dates=payDates(first,"biweekly",27),counts={},order=[];
  dates.forEach(function(d){
    var k=d.getFullYear()+"-"+d.getMonth();
    if(!counts[k]){counts[k]={date:d,count:0};order.push(k);}
    counts[k].count++;
  });
  return order.filter(function(k){return counts[k].count>=3;}).map(function(k){return counts[k].date;});
}
function entryHours(e){
  if(!e.out)return 0;
  return Math.max(0,(e.out-e.in)/3600000-Math.max(0,+e.breakMin||0)/60);
}
function weekStart(ts){
  var d=new Date(ts);d.setHours(0,0,0,0);
  var shift=(d.getDay()+6)%7; d.setDate(d.getDate()-shift); return d.getTime();
}
function trackerTotals(entries,now){
  var ws=weekStart(now),we=ws+7*86400000,today=new Date(now);today.setHours(0,0,0,0);
  var week=0,day=0;
  entries.forEach(function(e){
    var h=entryHours(e);
    if(e.in>=ws&&e.in<we)week+=h;
    if(e.in>=today.getTime()&&e.in<today.getTime()+86400000)day+=h;
  });
  return {today:day,week:week};
}
function copyText(text,statusEl){
  function done(){if(statusEl)statusEl.textContent="Copied.";}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done,function(){if(statusEl)statusEl.textContent="Copy failed — select the text manually.";});
  }else if(statusEl){statusEl.textContent="Copy is not available in this browser.";}
}
function fmtDate(d){return d.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",year:"numeric"});}
function mondayOf(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}

/* ---------- Timesheet ---------- */
function initTimesheet(root){
  var tbody=root.querySelector("#ts-rows"),summary=root.querySelector("#ts-summary");
  var defaults=[["09:00","17:30",30],["09:00","17:30",30],["09:00","17:30",30],["09:00","17:30",30],["09:00","17:30",30],["","",0],["","",0]];
  DAYS.forEach(function(day,i){
    var tr=document.createElement("tr");
    tr.innerHTML='<th scope="row">'+day+'</th>'
      +'<td><label class="sr-only" for="ts-in-'+i+'">'+day+' clock in</label><input id="ts-in-'+i+'" class="ts-in" type="time" value="'+defaults[i][0]+'"></td>'
      +'<td><label class="sr-only" for="ts-out-'+i+'">'+day+' clock out</label><input id="ts-out-'+i+'" class="ts-out" type="time" value="'+defaults[i][1]+'"></td>'
      +'<td><label class="sr-only" for="ts-break-'+i+'">'+day+' unpaid break minutes</label><input id="ts-break-'+i+'" class="ts-break" type="number" inputmode="numeric" min="0" step="1" value="'+defaults[i][2]+'"></td>'
      +'<td class="ts-day">—</td>';
    tbody.appendChild(tr);
  });
  var weekInput=root.querySelector("#ts-week");
  weekInput.value=iso(mondayOf(new Date()));
  function rows(){
    return DAYS.map(function(day,i){
      return {day:day,inT:root.querySelector("#ts-in-"+i).value,outT:root.querySelector("#ts-out-"+i).value,breakMin:root.querySelector("#ts-break-"+i).value};
    });
  }
  function update(){
    var r=rows(),t=timesheetTotals(r);
    r.forEach(function(row,i){
      var h=paidHours(row.inT,row.outT,row.breakMin);
      root.querySelectorAll(".ts-day")[i].textContent=(row.inT&&row.outT)?fmtH(h):"—";
    });
    var name=root.querySelector("#ts-name").value.trim();
    var rate=parseFloat(root.querySelector("#ts-rate").value)||0;
    var cur=root.querySelector("#ts-currency").value;
    var week=weekInput.value?fmtDate(new Date(weekInput.value+"T12:00:00")):"";
    var html="<p><strong>Employee:</strong> "+(name||"—")+(week?" &nbsp; <strong>Week starting:</strong> "+week:"")+"</p>";
    html+='<div class="table-wrap"><table><thead><tr><th>Day</th><th>In</th><th>Out</th><th>Break</th><th>Paid hours</th></tr></thead><tbody>';
    r.forEach(function(row){
      html+="<tr><td>"+row.day+"</td><td>"+(row.inT||"—")+"</td><td>"+(row.outT||"—")+"</td><td>"+((+row.breakMin||0)+" min")+"</td><td>"+((row.inT&&row.outT)?fmtH(paidHours(row.inT,row.outT,row.breakMin)):"—")+"</td></tr>";
    });
    html+="</tbody></table></div>";
    html+="<table><tr><td>Total hours</td><td>"+fmtH(t.total)+"</td></tr>"
      +"<tr><td>Regular hours (first 40)</td><td>"+fmtH(t.regular)+"</td></tr>"
      +"<tr><td>Overtime hours (over 40)</td><td>"+fmtH(t.overtime)+"</td></tr>";
    if(rate>0){
      var gross=t.regular*rate+t.overtime*rate*1.5;
      html+="<tr><td>Estimated gross pay</td><td>"+money(gross,cur)+"</td></tr>";
    }
    html+="</table><p class=\"muted\">Made with SHC Tools — shctools.in/timesheet-generator</p>";
    summary.innerHTML=html;
    return {r:r,t:t,name:name,week:week,rate:rate,cur:cur};
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
  root.querySelector("#ts-print").addEventListener("click",function(){window.print();});
  root.querySelector("#ts-copy").addEventListener("click",function(){
    var u=update(),lines=["Weekly timesheet"+(u.name?" — "+u.name:"")+(u.week?" (week starting "+u.week+")":"")];
    u.r.forEach(function(row){lines.push(row.day+": "+(row.inT||"—")+" to "+(row.outT||"—")+", break "+(+row.breakMin||0)+" min, "+fmtH(paidHours(row.inT,row.outT,row.breakMin))+" paid hours");});
    lines.push("Total: "+fmtH(u.t.total)+" hours ("+fmtH(u.t.regular)+" regular + "+fmtH(u.t.overtime)+" overtime)");
    if(u.rate>0)lines.push("Estimated gross pay: "+money(u.t.regular*u.rate+u.t.overtime*u.rate*1.5,u.cur));
    copyText(lines.join("\n"),root.querySelector("#ts-status"));
  });
}

/* ---------- Schedule ---------- */
function initSchedule(root){
  var tbody=root.querySelector("#sc-rows"),summary=root.querySelector("#sc-summary");
  var weekInput=root.querySelector("#sc-week");weekInput.value=iso(mondayOf(new Date()));
  function addRow(name,shifts){
    var tr=document.createElement("tr");tr.className="sc-row";
    var cells='<td><label class="sr-only">Employee name</label><input class="sc-name" type="text" placeholder="Name" value="'+(name||"")+'"></td>';
    for(var i=0;i<7;i++){
      cells+='<td><label class="sr-only">'+DAYS[i]+' shift</label><input class="sc-shift" type="text" placeholder="9-5" value="'+((shifts&&shifts[i])||"")+'"></td>';
    }
    cells+='<td class="sc-total">0</td><td><button type="button" class="button secondary sc-remove" aria-label="Remove employee">×</button></td>';
    tr.innerHTML=cells;tbody.appendChild(tr);
    tr.querySelector(".sc-remove").addEventListener("click",function(){tr.remove();update();});
  }
  addRow("Alex",["9-5","9-5","9-5","9-5","9-5","OFF","OFF"]);
  addRow("Sam",["OFF","10-6","10-6","OFF","10-6","10-2","OFF"]);
  function data(){
    return Array.prototype.map.call(tbody.querySelectorAll(".sc-row"),function(tr){
      var shifts=Array.prototype.map.call(tr.querySelectorAll(".sc-shift"),function(i){return i.value.trim();});
      var total=shifts.reduce(function(a,s){return a+parseShift(s);},0);
      return {name:tr.querySelector(".sc-name").value.trim(),shifts:shifts,total:total,tr:tr};
    });
  }
  function update(){
    var rows=data();
    rows.forEach(function(r){r.tr.querySelector(".sc-total").textContent=fmtH(r.total);});
    var week=weekInput.value?fmtDate(new Date(weekInput.value+"T12:00:00")):"";
    var html=(week?"<p><strong>Week starting:</strong> "+week+"</p>":"");
    html+='<div class="table-wrap"><table><thead><tr><th>Employee</th>'+DAYS.map(function(d){return "<th>"+d.slice(0,3)+"</th>";}).join("")+"<th>Total hrs</th></tr></thead><tbody>";
    rows.forEach(function(r){
      html+="<tr><td>"+(r.name||"—")+"</td>"+r.shifts.map(function(s){return "<td>"+(s||"—")+"</td>";}).join("")+"<td><strong>"+fmtH(r.total)+"</strong></td></tr>";
    });
    html+="</tbody></table></div><p class=\"muted\">Made with SHC Tools — shctools.in/shift-schedule-maker</p>";
    summary.innerHTML=html;
    return rows;
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
  root.querySelector("#sc-add").addEventListener("click",function(){addRow("",null);update();});
  root.querySelector("#sc-print").addEventListener("click",function(){window.print();});
  root.querySelector("#sc-copy").addEventListener("click",function(){
    var rows=update(),week=weekInput.value?fmtDate(new Date(weekInput.value+"T12:00:00")):"";
    var lines=["Weekly shift schedule"+(week?" — week starting "+week:"")];
    rows.forEach(function(r){
      lines.push((r.name||"Employee")+": "+DAYS.map(function(d,i){return d.slice(0,3)+" "+(r.shifts[i]||"—");}).join(", ")+" | Total "+fmtH(r.total)+" hrs");
    });
    copyText(lines.join("\n"),root.querySelector("#sc-status"));
  });
}

/* ---------- Paycheck calendar ---------- */
function initPaycal(root){
  var first=root.querySelector("#pc-first"),freq=root.querySelector("#pc-freq"),summary=root.querySelector("#pc-summary");
  first.value=iso(new Date());
  function update(){
    if(!first.value){summary.innerHTML="<p>Enter your first payday.</p>";return [];}
    var start=new Date(first.value+"T12:00:00");
    var dates=payDates(start,freq.value,12);
    var counts={};
    dates.forEach(function(d){var k=d.getFullYear()+"-"+d.getMonth();counts[k]=(counts[k]||0)+1;});
    var html="<ol class=\"pay-list\">";
    dates.forEach(function(d){
      var three=freq.value==="biweekly"&&counts[d.getFullYear()+"-"+d.getMonth()]>=3;
      html+="<li"+(three?' class="three-pay"':"")+">"+fmtDate(d)+(three?' <strong>· 3-paycheck month</strong>':"")+"</li>";
    });
    html+="</ol>";
    if(freq.value==="biweekly"){
      var months=threePaycheckMonths(start);
      if(months.length){
        html+="<p><strong>Your upcoming 3-paycheck months:</strong> "+months.map(function(d){return d.toLocaleDateString("en-US",{month:"long",year:"numeric"});}).join(", ")+".</p>";
      }
    }
    summary.innerHTML=html;
    return dates;
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
  root.querySelector("#pc-print").addEventListener("click",function(){window.print();});
  root.querySelector("#pc-copy").addEventListener("click",function(){
    var dates=update();
    copyText("My next paydays:\n"+dates.map(fmtDate).join("\n"),root.querySelector("#pc-status"));
  });
}

/* ---------- Minimum wage ---------- */
function initMinWage(root){
  var place=root.querySelector("#mw-place"),hours=root.querySelector("#mw-hours"),summary=root.querySelector("#mw-summary");
  place.value="US|California|17.4|Jan 1, 2027";
  function update(){
    var p=place.value.split("|"),country=p[0],name=p[1],rate=parseFloat(p[2]),note=p[3];
    var cur=country==="CA"?"CAD":"USD",h=parseFloat(hours.value)||0;
    var html='<p class="big">'+money(rate,cur)+' / hour</p>';
    html+="<p><strong>"+name+"</strong> — "+(country==="CA"?"current general rate, in effect since ":"general rate from January 1, 2027. ")+note+".</p>";
    html+="<table><tr><td>Per week ("+fmtH(h)+" hrs)</td><td>"+money(rate*h,cur)+"</td></tr>"
      +"<tr><td>Every two weeks</td><td>"+money(rate*h*2,cur)+"</td></tr>"
      +"<tr><td>Per year ("+fmtH(h)+" hrs × 52 weeks)</td><td>"+money(rate*h*52,cur)+"</td></tr></table>";
    html+='<p class="muted">Before tax. Tipped, youth, and city rates can differ. See the full tables below.</p>';
    summary.innerHTML=html;
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

/* ---------- Tracker ---------- */
function initTracker(root){
  var KEY="shc-work-hours-v1";
  var status=root.querySelector("#tr-status"),summary=root.querySelector("#tr-summary");
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||{entries:[],open:null,rate:"",cur:"USD"};}catch(e){return {entries:[],open:null,rate:"",cur:"USD"};}}
  function save(s){try{localStorage.setItem(KEY,JSON.stringify(s));}catch(e){}}
  var state=load();
  root.querySelector("#tr-rate").value=state.rate||"";
  root.querySelector("#tr-currency").value=state.cur||"USD";
  function fmtTime(ts){return new Date(ts).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});}
  function update(){
    var rate=parseFloat(root.querySelector("#tr-rate").value)||0;
    var cur=root.querySelector("#tr-currency").value;
    state.rate=root.querySelector("#tr-rate").value;state.cur=cur;save(state);
    status.textContent=state.open?("Clocked in since "+fmtTime(state.open)+" ("+fmtDate(new Date(state.open))+")."):"You are clocked out.";
    root.querySelector("#tr-in").disabled=!!state.open;
    root.querySelector("#tr-out").disabled=!state.open;
    var t=trackerTotals(state.entries,Date.now());
    var todayStart=new Date();todayStart.setHours(0,0,0,0);
    var html="<table><tr><td>Today</td><td>"+fmtH(t.today)+" hrs</td></tr>"
      +"<tr><td>This week (Mon–Sun)</td><td>"+fmtH(t.week)+" hrs</td></tr>";
    if(rate>0){
      var ot=Math.max(0,t.week-40);
      html+="<tr><td>Estimated gross this week</td><td>"+money((t.week-ot)*rate+ot*rate*1.5,cur)+"</td></tr>";
    }
    html+="</table>";
    var recent=state.entries.slice(-10).reverse();
    if(recent.length){
      html+='<div class="table-wrap"><table><thead><tr><th>Date</th><th>In</th><th>Out</th><th>Break</th><th>Paid hrs</th></tr></thead><tbody>';
      recent.forEach(function(e){
        html+="<tr><td>"+fmtDate(new Date(e.in))+"</td><td>"+fmtTime(e.in)+"</td><td>"+fmtTime(e.out)+"</td><td>"+(+e.breakMin||0)+" min</td><td>"+fmtH(entryHours(e))+"</td></tr>";
      });
      html+="</tbody></table></div>";
    }else{
      html+='<p class="muted">No entries yet. Tap Clock in to start.</p>';
    }
    summary.innerHTML=html;
    return t;
  }
  root.querySelector("#tr-in").addEventListener("click",function(){
    if(state.open)return;state.open=Date.now();save(state);update();
  });
  root.querySelector("#tr-out").addEventListener("click",function(){
    if(!state.open)return;
    state.entries.push({in:state.open,out:Date.now(),breakMin:parseFloat(root.querySelector("#tr-break").value)||0});
    state.open=null;save(state);update();
  });
  root.querySelector("#tr-clear").addEventListener("click",function(){
    if(window.confirm("Delete all tracked hours saved in this browser?")){
      state={entries:[],open:null,rate:"",cur:"USD"};save(state);
      root.querySelector("#tr-rate").value="";update();
    }
  });
  root.querySelector("#tr-copy").addEventListener("click",function(){
    var t=update(),rate=parseFloat(root.querySelector("#tr-rate").value)||0,cur=root.querySelector("#tr-currency").value;
    var lines=["Work hours summary","Today: "+fmtH(t.today)+" hrs","This week (Mon-Sun): "+fmtH(t.week)+" hrs"];
    if(rate>0){var ot=Math.max(0,t.week-40);lines.push("Estimated gross this week: "+money((t.week-ot)*rate+ot*rate*1.5,cur));}
    copyText(lines.join("\n"),status);
  });
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}


/* ---------- Law lookup (meal/rest, final pay, overtime, pay frequency) ---------- */
function escHtml(t){return String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function initLookup(root){
  var select=root.querySelector(".law-select"),result=root.querySelector(".law-result");
  var table=document.querySelector(".law-table");
  if(!select||!result||!table)return;
  var heads=[].map.call(table.querySelectorAll("thead th"),function(th){return th.textContent.trim();});
  function update(){
    var state=select.value,row=null;
    table.querySelectorAll("tbody tr").forEach(function(tr){
      if(tr.getAttribute("data-state")===state)row=tr;
    });
    if(!row){result.innerHTML="<p>Pick a state to see the rule.</p>";return;}
    var cells=[].map.call(row.querySelectorAll("td"),function(td){return td.textContent.trim();});
    var html='<p class="big">'+escHtml(state)+'</p><table>';
    for(var i=1;i<heads.length&&i-1<cells.length;i++){
      html+="<tr><td>"+escHtml(heads[i])+"</td><td>"+escHtml(cells[i-1])+"</td></tr>";
    }
    html+="</table>";
    result.innerHTML=html;
  }
  select.addEventListener("change",update);select.addEventListener("input",update);update();
}

/* ---------- PTO request email generator ---------- */
function niceDate(isoDate){
  if(!isoDate)return "";
  var p=isoDate.split("-");if(p.length!==3)return isoDate;
  var d=new Date(+p[0],+p[1]-1,+p[2]);
  return d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"});
}
function buildPtoEmail(f){
  var name=(f.name||"").trim()||"[Your name]";
  var manager=(f.manager||"").trim()||"[Manager's name]";
  var start=niceDate(f.start)||"[start date]",end=niceDate(f.end)||"[end date]";
  var sameDay=f.start&&f.start===f.end;
  var range=sameDay?("on "+start):("from "+start+" to "+end);
  var subject="PTO Request: "+(sameDay?start:(start+" to "+end))+" - "+name;
  var lines=["Subject: "+subject,"","Hi "+manager+",","",
    "I would like to request paid time off "+range+"."];
  if((f.reason||"").trim())lines.push("","Reason: "+f.reason.trim());
  if((f.coverage||"").trim())lines.push("",f.coverage.trim());
  else lines.push("","I will make sure my work is covered before I leave and will hand over anything urgent to the team.");
  lines.push("","Please let me know if these dates work or if you need anything else from me. Thank you for considering my request.","","Best regards,",name);
  var short="Hi "+manager+", I would like to request PTO "+range+". Please let me know if that works. Thanks, "+name;
  return {subject:subject,full:lines.join("\n"),short:short};
}
function initPtoEmail(root){
  var out=root.querySelector("#pto-output"),shortOut=root.querySelector("#pto-short"),status=root.querySelector("#pto-status");
  function fields(){return {name:root.querySelector("#pto-name").value,manager:root.querySelector("#pto-manager").value,
    start:root.querySelector("#pto-start").value,end:root.querySelector("#pto-end").value,
    reason:root.querySelector("#pto-reason").value,coverage:root.querySelector("#pto-coverage").value};}
  function update(){var r=buildPtoEmail(fields());out.value=r.full;shortOut.value=r.short;}
  root.querySelector("#pto-copy").addEventListener("click",function(){copyText(out.value,status);});
  root.querySelector("#pto-copy-short").addEventListener("click",function(){copyText(shortOut.value,status);});
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

/* ---------- Shift swap request generator ---------- */
function buildShiftSwap(f){
  var name=(f.name||"").trim()||"[Your name]";
  var coworker=(f.coworker||"").trim()||"[Coworker's name]";
  var orig=(f.original||"").trim()||"[your shift, e.g. Friday, Jan 9, 9am-5pm]";
  var prop=(f.proposed||"").trim()||"[their shift, e.g. Sunday, Jan 11, 9am-5pm]";
  var subject="Shift Swap Request: "+orig+" for "+prop;
  var lines=["Subject: "+subject,"","Hi "+coworker+",","",
    "Would you be able to swap shifts with me? I am scheduled for "+orig+", and I can take your shift on "+prop+" in return."];
  if((f.reason||"").trim())lines.push("","Reason: "+f.reason.trim());
  lines.push("","If that works for you, I will let our manager know so the schedule can be updated. If not, no worries at all - thanks for considering it.","","Thanks,",name);
  var short="Hi "+coworker+", could we swap shifts? I can take your "+prop+" shift if you can cover my "+orig+" shift. Let me know - thanks! "+name;
  return {subject:subject,full:lines.join("\n"),short:short};
}
function initShiftSwap(root){
  var out=root.querySelector("#swap-output"),shortOut=root.querySelector("#swap-short"),status=root.querySelector("#swap-status");
  function fields(){return {name:root.querySelector("#swap-name").value,coworker:root.querySelector("#swap-coworker").value,
    original:root.querySelector("#swap-original").value,proposed:root.querySelector("#swap-proposed").value,
    reason:root.querySelector("#swap-reason").value};}
  function update(){var r=buildShiftSwap(fields());out.value=r.full;shortOut.value=r.short;}
  root.querySelector("#swap-copy").addEventListener("click",function(){copyText(out.value,status);});
  root.querySelector("#swap-copy-short").addEventListener("click",function(){copyText(shortOut.value,status);});
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}


/* ---------- Tipped minimum wage lookup + make-up pay + tip tracker ---------- */
function initTipped(root){
  var select=root.querySelector(".law-select"),result=root.querySelector(".law-result");
  var table=document.querySelector(".law-table");
  function rowFor(state){
    var found=null;
    table.querySelectorAll("tbody tr").forEach(function(tr){
      if(tr.getAttribute("data-state")===state)found=tr;
    });
    return found;
  }
  function update(){
    var row=rowFor(select.value); if(!row)return;
    var minW=parseFloat(row.getAttribute("data-min")),cash=parseFloat(row.getAttribute("data-cash"));
    var hours=parseFloat(root.querySelector("#tw-hours").value)||0;
    var tips=parseFloat(root.querySelector("#tw-tips").value)||0;
    var cashPay=cash*hours, floor=minW*hours;
    var makeup=Math.max(0,floor-cashPay-tips);
    var total=cashPay+tips+makeup;
    var cells=[].map.call(row.querySelectorAll("td"),function(td){return td.textContent.trim();});
    result.innerHTML='<p class="big">'+escHtml(select.value)+'</p><table>'
      +'<tr><td>Regular minimum wage</td><td>'+escHtml(cells[0])+'</td></tr>'
      +'<tr><td>Tipped cash wage</td><td>'+escHtml(cells[1])+'</td></tr>'
      +'<tr><td>Maximum tip credit</td><td>'+escHtml(cells[2])+'</td></tr>'
      +'<tr><td>Cash wages ('+fmtH(hours)+' hrs)</td><td>'+money(cashPay)+'</td></tr>'
      +'<tr><td>Tips you entered</td><td>'+money(tips)+'</td></tr>'
      +'<tr><td>Employer make-up pay owed</td><td>'+money(makeup)+'</td></tr>'
      +'<tr><td>Total for the period</td><td>'+money(total)+'</td></tr></table>'
      +'<p class="muted">If cash wage + tips is below the regular minimum wage for the hours worked, the employer must make up the difference. Estimate only, not legal advice.</p>';
  }
  /* tip tracker (localStorage only) */
  var KEY="shc-tip-tracker-v1";
  var status=root.querySelector("#tt-status"),summary=root.querySelector("#tt-summary");
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||[];}catch(e){return [];}}
  function save(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
  var entries=load();
  function renderTracker(){
    var now=Date.now(),ws=weekStart(now);
    var weekTips=0,weekHours=0,monthTips=0;
    var d=new Date(now);
    entries.forEach(function(e){
      if(e.ts>=ws&&e.ts<ws+7*86400000){weekTips+=e.tips;weekHours+=e.hours;}
      var ed=new Date(e.ts);
      if(ed.getFullYear()===d.getFullYear()&&ed.getMonth()===d.getMonth())monthTips+=e.tips;
    });
    var html='<table><tr><td>Tips this week (Mon–Sun)</td><td>'+money(weekTips)+'</td></tr>'
      +'<tr><td>Hours this week</td><td>'+fmtH(weekHours)+' hrs</td></tr>'
      +'<tr><td>Tips per hour this week</td><td>'+(weekHours>0?money(weekTips/weekHours):"—")+'</td></tr>'
      +'<tr><td>Tips this month</td><td>'+money(monthTips)+'</td></tr></table>';
    if(entries.length){
      html+='<div class="table-wrap"><table><thead><tr><th>Date</th><th>Tips</th><th>Hours</th></tr></thead><tbody>';
      entries.slice(-10).reverse().forEach(function(e){
        html+='<tr><td>'+fmtDate(new Date(e.ts))+'</td><td>'+money(e.tips)+'</td><td>'+fmtH(e.hours)+'</td></tr>';
      });
      html+='</tbody></table></div>';
    }else{html+='<p class="muted">No tip entries yet. Add today\'s tips above.</p>';}
    summary.innerHTML=html;
  }
  root.querySelector("#tt-add").addEventListener("click",function(){
    var tips=parseFloat(root.querySelector("#tt-tips").value)||0;
    var hours=parseFloat(root.querySelector("#tt-hours").value)||0;
    if(tips<=0){status.textContent="Enter a tip amount first.";return;}
    entries.push({ts:Date.now(),tips:tips,hours:hours});save(entries);
    status.textContent="Saved in this browser only.";renderTracker();
  });
  root.querySelector("#tt-clear").addEventListener("click",function(){
    if(window.confirm("Delete all tip entries saved in this browser?")){
      entries=[];save(entries);status.textContent="Cleared.";renderTracker();
    }
  });
  root.addEventListener("input",update);root.addEventListener("change",update);
  update();renderTracker();
}

/* ---------- Paid sick leave lookup + accrual calculator ---------- */
function initSickLeave(root){
  var select=root.querySelector(".law-select"),result=root.querySelector(".law-result");
  var table=document.querySelector(".law-table");
  function update(){
    var row=null;
    table.querySelectorAll("tbody tr").forEach(function(tr){
      if(tr.getAttribute("data-state")===select.value)row=tr;
    });
    if(!row)return;
    var cells=[].map.call(row.querySelectorAll("td"),function(td){return td.textContent.trim();});
    var divisor=parseFloat(row.getAttribute("data-divisor"))||0;
    var cap=parseFloat(row.getAttribute("data-cap"))||0;
    var hoursWeek=parseFloat(root.querySelector("#sl-hours").value)||0;
    var weeks=parseFloat(root.querySelector("#sl-weeks").value)||52;
    var accrued=divisor>0?(hoursWeek*weeks)/divisor:0;
    var capped=cap>0?Math.min(accrued,cap):accrued;
    var html='<p class="big">'+escHtml(select.value)+'</p><table>'
      +'<tr><td>Accrual rate</td><td>'+escHtml(cells[0])+'</td></tr>'
      +'<tr><td>Annual cap</td><td>'+escHtml(cells[1])+'</td></tr>'
      +'<tr><td>Waiting period</td><td>'+escHtml(cells[2])+'</td></tr>'
      +'<tr><td>Employer size / notes</td><td>'+escHtml(cells[3])+'</td></tr>';
    if(divisor>0){
      html+='<tr><td>You earn per week</td><td>'+fmtH(hoursWeek/divisor)+' hrs</td></tr>'
        +'<tr><td>Earned in '+fmtH(weeks)+' weeks</td><td>'+fmtH(capped)+' hrs'
        +(cap>0&&accrued>cap?" (capped)":"")+'</td></tr>';
    }
    html+='</table><p class="muted">Estimate based on the state accrual rate. Frontloading, carryover and local ordinances can change your balance. Not legal advice.</p>';
    result.innerHTML=html;
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}


/* ---------- Resignation letter generator ---------- */
function buildResignation(f){
  var name=(f.name||"").trim()||"[Your name]";
  var manager=(f.manager||"").trim()||"[Manager's name]";
  var company=(f.company||"").trim();
  var position=(f.position||"").trim()||"[your position]";
  var last=niceDate(f.lastDay)||"[your last day]";
  var notice=f.notice||"two-weeks";
  var lines=["Subject: Resignation - "+name,"","Dear "+manager+",",""];
  if(notice==="immediate"){
    lines.push("I am writing to resign from my position as "+position+(company?" at "+company:"")+", effective immediately. My last day will be "+last+".");
  }else if(notice==="one-week"){
    lines.push("I am writing to resign from my position as "+position+(company?" at "+company:"")+". My last day will be "+last+", one week from today.");
  }else{
    lines.push("I am writing to resign from my position as "+position+(company?" at "+company:"")+". My last day will be "+last+", two weeks from today.");
  }
  if((f.reason||"").trim())lines.push("",f.reason.trim());
  lines.push("","Thank you for the opportunity to work with the team and for everything I have learned here. I will do my best to hand over my shifts and duties before I leave, and I am happy to help train whoever takes over my schedule.",
    "","Please let me know what you need from me for the final schedule and my final paycheck.","",
    "Sincerely,",name);
  var short="Hi "+manager+", I am resigning from my position as "+position+". My last day will be "+last+". Thank you for the opportunity - I will help hand over my shifts before I leave. - "+name;
  return {full:lines.join("\n"),short:short};
}
function initResignation(root){
  var out=root.querySelector("#rs-output"),shortOut=root.querySelector("#rs-short"),status=root.querySelector("#rs-status");
  function fields(){return {name:root.querySelector("#rs-name").value,manager:root.querySelector("#rs-manager").value,
    company:root.querySelector("#rs-company").value,position:root.querySelector("#rs-position").value,
    lastDay:root.querySelector("#rs-lastday").value,notice:root.querySelector("#rs-notice").value,
    reason:root.querySelector("#rs-reason").value};}
  function update(){var r=buildResignation(fields());out.value=r.full;shortOut.value=r.short;}
  root.querySelector("#rs-copy").addEventListener("click",function(){copyText(out.value,status);});
  root.querySelector("#rs-copy-short").addEventListener("click",function(){copyText(shortOut.value,status);});
  var printBtn=root.querySelector("#rs-print");
  if(printBtn)printBtn.addEventListener("click",function(){window.print();});
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

/* ---------- Availability form generator ---------- */
function buildAvailability(f){
  var name=(f.name||"").trim()||"[Your name]";
  var manager=(f.manager||"").trim()||"[Manager's name]";
  var position=(f.position||"").trim();
  var start=niceDate(f.start)||"";
  var lines=["Subject: Availability Update - "+name,"","Hi "+manager+",","",
    "Here is my availability"+(position?" for "+position+" shifts":"")+(start?", starting "+start:"")+":",""];
  DAYS.forEach(function(d,i){
    var v=(f.days&&f.days[i]||"").trim();
    lines.push(d+": "+(v||"Not available"));
  });
  if((f.notes||"").trim())lines.push("",f.notes.trim());
  lines.push("","Please let me know if you need anything else. Thank you!","","Best regards,",name);
  var avail=DAYS.map(function(d,i){var v=(f.days&&f.days[i]||"").trim();return v?d.slice(0,3)+" "+v:null;})
    .filter(Boolean).join(", ");
  var short="Hi "+manager+", my availability"+(start?" from "+start:"")+": "+(avail||"[add your days]")+". Thanks, "+name;
  return {full:lines.join("\n"),short:short};
}
function initAvailability(root){
  var out=root.querySelector("#av-output"),shortOut=root.querySelector("#av-short"),status=root.querySelector("#av-status");
  var ids=["#av-mon","#av-tue","#av-wed","#av-thu","#av-fri","#av-sat","#av-sun"];
  function fields(){return {name:root.querySelector("#av-name").value,manager:root.querySelector("#av-manager").value,
    position:root.querySelector("#av-position").value,start:root.querySelector("#av-start").value,
    notes:root.querySelector("#av-notes").value,
    days:ids.map(function(id){return root.querySelector(id).value;})};}
  function update(){var r=buildAvailability(fields());out.value=r.full;shortOut.value=r.short;}
  root.querySelector("#av-copy").addEventListener("click",function(){copyText(out.value,status);});
  root.querySelector("#av-copy-short").addEventListener("click",function(){copyText(shortOut.value,status);});
  var printBtn=root.querySelector("#av-print");
  if(printBtn)printBtn.addEventListener("click",function(){window.print();});
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

/* ---------- Unpaid wages demand letter generator ---------- */
function buildDemandLetter(f){
  var name=(f.name||"").trim()||"[Your name]";
  var employer=(f.employer||"").trim()||"[Employer / manager name]";
  var amount=parseFloat(f.amount)||0;
  var period=(f.period||"").trim()||"[pay period / dates worked]";
  var due=niceDate(f.due)||"[date payment was due]";
  var lines=["Subject: Request for Payment of Unpaid Wages - "+name,"","Dear "+employer+",","",
    "I am writing to request payment of unpaid wages of "+money(amount)+" for work during "+period+". This payment was due on "+due+" and I have not received it.",
    "","Please pay the full amount owed, or contact me in writing with an explanation and a payment date. I have kept records of my hours and pay, and I hope we can resolve this quickly and directly.",
    "","If I do not hear back, I may file a wage claim with the state labor agency or the U.S. Department of Labor Wage and Hour Division.",
    "","Thank you for your prompt attention to this matter.","","Sincerely,",name];
  var short="Hi "+employer+", I am still owed "+money(amount)+" in unpaid wages for "+period+", due "+due+". Please let me know when this will be paid. Thank you, "+name;
  return {full:lines.join("\n"),short:short};
}
function initDemandLetter(root){
  var out=root.querySelector("#wc-output"),shortOut=root.querySelector("#wc-short"),status=root.querySelector("#wc-status");
  function fields(){return {name:root.querySelector("#wc-name").value,employer:root.querySelector("#wc-employer").value,
    amount:root.querySelector("#wc-amount").value,period:root.querySelector("#wc-period").value,
    due:root.querySelector("#wc-due").value};}
  function update(){var r=buildDemandLetter(fields());out.value=r.full;shortOut.value=r.short;}
  root.querySelector("#wc-copy").addEventListener("click",function(){copyText(out.value,status);});
  root.querySelector("#wc-copy-short").addEventListener("click",function(){copyText(shortOut.value,status);});
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}


/* ---------- Canada statutory holiday + vacation pay ---------- */
function statHolidayPay(type,wages,vacationPay,daysWorked,rate,avgHours){
  wages=Math.max(0,+wages||0); vacationPay=Math.max(0,+vacationPay||0);
  daysWorked=Math.max(0,+daysWorked||0); rate=Math.max(0,+rate||0); avgHours=Math.max(0,+avgHours||0);
  if(type==="divide20")return (wages+vacationPay)/20;
  if(type==="percent5")return 0.05*(wages+vacationPay);
  if(type==="avgday")return daysWorked>0?(wages+vacationPay)/daysWorked:0;
  if(type==="nl")return rate*avgHours;
  return 0;
}
function vacationPayCalc(annualGross,years,rate1,rate2,thresholdYears,rate3,threshold3){
  var rate=rate1;
  if(threshold3&&years>=threshold3)rate=rate3;
  else if(years>=thresholdYears)rate=rate2;
  return {rate:rate,amount:Math.max(0,+annualGross||0)*rate/100};
}
function initStatHoliday(root){
  var select=root.querySelector(".law-select"),result=root.querySelector(".law-result");
  var table=document.querySelector(".law-table");
  function num(id){var el=root.querySelector(id);var v=el?parseFloat(el.value):0;return isNaN(v)||v<0?0:v;}
  function update(){
    var row=null;
    table.querySelectorAll("tbody tr").forEach(function(tr){
      if(tr.getAttribute("data-state")===select.value)row=tr;
    });
    if(!row)return;
    var cells=[].map.call(row.querySelectorAll("td"),function(td){return td.textContent.trim();});
    var type=row.getAttribute("data-type");
    var pay=statHolidayPay(type,num("#sh-wages"),num("#sh-vacation"),num("#sh-days"),num("#sh-rate"),num("#sh-avghours"));
    var vac=vacationPayCalc(num("#sh-annual"),num("#sh-years"),
      parseFloat(row.getAttribute("data-vac1")),parseFloat(row.getAttribute("data-vac2")),
      parseFloat(row.getAttribute("data-vac-years")),
      parseFloat(row.getAttribute("data-vac3")||"0"),parseFloat(row.getAttribute("data-vac-years3")||"0"));
    result.innerHTML='<p class="big">'+escHtml(select.value)+'</p><table>'
      +'<tr><td>Statutory holiday pay formula</td><td>'+escHtml(cells[0])+'</td></tr>'
      +'<tr><td>Eligibility</td><td>'+escHtml(cells[1])+'</td></tr>'
      +'<tr><td>Vacation pay</td><td>'+escHtml(cells[2])+'</td></tr>'
      +'<tr><td><strong>Estimated holiday pay for one day</strong></td><td><strong>'+money(pay,"CAD")+'</strong></td></tr>'
      +'<tr><td>Vacation pay rate at your years of service</td><td>'+vac.rate+'%</td></tr>'
      +'<tr><td><strong>Estimated vacation pay on annual gross</strong></td><td><strong>'+money(vac.amount,"CAD")+'</strong></td></tr></table>'
      +'<p class="muted">Estimate for most employees. Sector exemptions, commission rules and collective agreements can change the amount. If you work on the holiday, premium pay rules also apply. Not legal advice.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

/* ---------- Canada EI benefit estimator ---------- */
function calcEI(weeklyInsurable){
  var cappedWeekly=Math.min(Math.max(0,+weeklyInsurable||0),70800/52);
  var benefit=Math.min(749,Math.round(0.55*cappedWeekly));
  return {weeklyInsurable:Math.round(cappedWeekly*100)/100,weeklyBenefit:benefit,
    biweekly:benefit*2,maxWeekly:749,atMax:benefit>=749};
}
function initEI(root){
  var result=root.querySelector(".law-result");
  function num(id){var el=root.querySelector(id);var v=el?parseFloat(el.value):0;return isNaN(v)||v<0?0:v;}
  function update(){
    var mode=root.querySelector("#ei-mode").value;
    var weekly=mode==="annual"?num("#ei-amount")/52:num("#ei-amount");
    var r=calcEI(weekly);
    result.innerHTML='<table>'
      +'<tr><td>Average insurable weekly earnings used</td><td>'+money(r.weeklyInsurable,"CAD")+'</td></tr>'
      +'<tr><td><strong>Estimated weekly EI benefit (55%)</strong></td><td><strong>'+money(r.weeklyBenefit,"CAD")+'</strong></td></tr>'
      +'<tr><td>Estimated biweekly payment</td><td>'+money(r.biweekly,"CAD")+'</td></tr>'
      +'<tr><td>2027 maximum weekly benefit</td><td>'+money(r.maxWeekly,"CAD")+(r.atMax?" (you are at the maximum)":"")+'</td></tr></table>'
      +'<p class="muted">Estimate only. Service Canada uses your best weeks of earnings, your regional unemployment rate, and your insurable hours to set the amount and duration (14–45 weeks). EI is taxable. The one-week waiting period is waived for new claims starting March 30, 2025 to October 9, 2027.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

if(typeof document!=="undefined"){
  document.querySelectorAll("[data-tool]").forEach(function(root){
    var kind=root.getAttribute("data-tool");
    if(kind==="timesheet")initTimesheet(root);
    else if(kind==="schedule")initSchedule(root);
    else if(kind==="paycal")initPaycal(root);
    else if(kind==="minwage")initMinWage(root);
    else if(kind==="tracker")initTracker(root);
    else if(kind==="lookup")initLookup(root);
    else if(kind==="pto-email")initPtoEmail(root);
    else if(kind==="shift-swap")initShiftSwap(root);
    else if(kind==="tipped")initTipped(root);
    else if(kind==="sickleave")initSickLeave(root);
    else if(kind==="resignation")initResignation(root);
    else if(kind==="availability")initAvailability(root);
    else if(kind==="wageclaim")initDemandLetter(root);
    else if(kind==="statholiday")initStatHoliday(root);
    else if(kind==="ei")initEI(root);
  });
}
if(typeof module!=="undefined"&&module.exports){
  module.exports={paidHours:paidHours,timesheetTotals:timesheetTotals,parseShift:parseShift,payDates:payDates,threePaycheckMonths:threePaycheckMonths,entryHours:entryHours,trackerTotals:trackerTotals,buildPtoEmail:buildPtoEmail,buildShiftSwap:buildShiftSwap,buildResignation:buildResignation,buildAvailability:buildAvailability,buildDemandLetter:buildDemandLetter,statHolidayPay:statHolidayPay,vacationPayCalc:vacationPayCalc,calcEI:calcEI,niceDate:niceDate};
}
})();
