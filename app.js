/* SHC Tools calculators. Pure math functions are exported for testing in Node. */
(function(){
"use strict";
function round2(n){return Math.round((n+Number.EPSILON)*100)/100;}
function calcTimeCard(entries,rate,threshold,multiplier){
  var total=0, days=[];
  entries.forEach(function(e){
    var hours=0;
    if(e.inMin!=null && e.outMin!=null){
      var diff=e.outMin-e.inMin;
      if(diff<=0) diff+=24*60; /* overnight shift */
      hours=Math.max(0,(diff-(e.breakMin||0))/60);
    }
    days.push(round2(hours)); total+=hours;
  });
  total=round2(total);
  var regular=Math.min(total,threshold), overtime=Math.max(0,round2(total-threshold));
  var regularPay=round2(regular*rate), overtimeRate=round2(rate*multiplier);
  var overtimePay=round2(overtime*rate*multiplier);
  return {days:days,totalHours:total,regularHours:round2(regular),overtimeHours:overtime,
    regularPay:regularPay,overtimeRate:overtimeRate,overtimePay:overtimePay,
    grossPay:round2(regularPay+overtimePay)};
}
function calcOvertime(rate,regularHours,overtimeHours,multiplier,periodWeeks){
  var overtimeRate=rate*multiplier;
  var regularPay=regularHours*rate, overtimePay=overtimeHours*overtimeRate;
  var weekly=regularPay+overtimePay, weeks=periodWeeks||1;
  return {overtimeRate:round2(overtimeRate),regularPay:round2(regularPay*weeks),
    overtimePay:round2(overtimePay*weeks),weeklyGross:round2(weekly),
    grossPay:round2(weekly*weeks),totalHours:round2((regularHours+overtimeHours)*weeks)};
}
function calcHourlyToSalary(rate,hoursPerWeek,weeksPerYear,otHoursPerWeek,otMultiplier){
  var regularWeekly=rate*hoursPerWeek;
  var overtimeWeekly=(otHoursPerWeek||0)*rate*(otMultiplier||1.5);
  var weekly=regularWeekly+overtimeWeekly, annual=weekly*weeksPerYear;
  return {regularWeekly:round2(regularWeekly),overtimeWeekly:round2(overtimeWeekly),
    weekly:round2(weekly),biweekly:round2(weekly*2),monthly:round2(annual/12),
    annual:round2(annual),annualHours:round2((hoursPerWeek+(otHoursPerWeek||0))*weeksPerYear)};
}
function calcSalaryToHourly(salary,hoursPerWeek,weeksPerYear){
  var annualHours=hoursPerWeek*weeksPerYear;
  var hourly=annualHours>0?salary/annualHours:0;
  return {hourly:round2(hourly),weekly:round2(weeksPerYear>0?salary/weeksPerYear:0),
    biweekly:round2(weeksPerYear>0?salary/weeksPerYear*2:0),
    monthly:round2(salary/12),annual:round2(salary),annualHours:round2(annualHours)};
}
function calcPto(hours,rate,withholdingPct){
  var gross=hours*rate, withheld=gross*(withholdingPct||0)/100;
  return {gross:round2(gross),withheld:round2(withheld),netEstimate:round2(gross-withheld)};
}

function calcCalifornia(days,rate){
  var straight=0,ot=0,dt=0,total=0;
  var allSeven=days.length>=7 && days.slice(0,7).every(function(h){return h>0;});
  days.forEach(function(h,i){
    total+=h;
    if(i===6 && allSeven){ ot+=Math.min(h,8); dt+=Math.max(0,h-8); }
    else { straight+=Math.min(h,8); ot+=Math.min(Math.max(h-8,0),4); dt+=Math.max(0,h-12); }
  });
  if(straight>40){ var excess=straight-40; straight=40; ot+=excess; }
  var sp=straight*rate, op=ot*rate*1.5, dp=dt*rate*2;
  return {totalHours:round2(total),straightHours:round2(straight),overtimeHours:round2(ot),
    doubleHours:round2(dt),straightPay:round2(sp),overtimePay:round2(op),doublePay:round2(dp),
    grossPay:round2(sp+op+dp),overtimeRate:round2(rate*1.5),doubleRate:round2(rate*2)};
}
function calcHoursWorked(inMin,outMin,breakMin,rate){
  var diff=(inMin==null||outMin==null)?0:outMin-inMin;
  if(diff<=0 && inMin!=null && outMin!=null) diff+=24*60;
  var paidMin=Math.max(0,diff-(breakMin||0));
  var hours=paidMin/60;
  return {paidMinutes:paidMin,hours:round2(hours),decimalHours:round2(hours),
    grossPay:round2(hours*(rate||0))};
}
function calcBiweekly(rate,hoursPerWeek,otHoursPerWeek,firstPayISO){
  var weekly=rate*hoursPerWeek+(otHoursPerWeek||0)*rate*1.5;
  var biweekly=weekly*2, annual=biweekly*26;
  var three=[];
  if(firstPayISO){
    var parts=firstPayISO.split("-");
    var d=new Date(Date.UTC(+parts[0],+parts[1]-1,+parts[2]));
    var counts={},order=[];
    for(var i=0;i<26;i++){
      var key=d.getUTCFullYear()+"-"+d.getUTCMonth();
      if(!counts[key]){counts[key]=0;order.push(key);}
      counts[key]++;
      d=new Date(d.getTime()+14*24*3600*1000);
    }
    var names=["January","February","March","April","May","June","July","August","September","October","November","December"];
    order.forEach(function(k){ if(counts[k]>=3){var p=k.split("-"); three.push(names[+p[1]]+" "+p[0]);} });
  }
  return {weekly:round2(weekly),biweekly:round2(biweekly),monthlyEquivalent:round2(annual/12),
    annual:round2(annual),semiMonthly:round2(annual/24),threePaycheckMonths:three};
}
function calcPtoAccrual(annualHours,payPeriods,hoursPerWeek){
  var perPeriod=payPeriods>0?annualHours/payPeriods:0;
  var workedYear=(hoursPerWeek||40)*52;
  return {annualHours:round2(annualHours),perPaycheck:round2(perPeriod),
    perMonth:round2(annualHours/12),perHourWorked:workedYear>0?Math.round(annualHours/workedYear*10000)/10000:0,
    days:round2(annualHours/8)};
}
var CANADA_TAX={
 "Alberta":{parts:[["GST",5]]},"British Columbia":{parts:[["GST",5],["PST",7]]},
 "Manitoba":{parts:[["GST",5],["RST",7]]},"New Brunswick":{parts:[["HST",15]]},
 "Newfoundland and Labrador":{parts:[["HST",15]]},"Northwest Territories":{parts:[["GST",5]]},
 "Nova Scotia":{parts:[["HST",14]]},"Nunavut":{parts:[["GST",5]]},
 "Ontario":{parts:[["HST",13]]},"Prince Edward Island":{parts:[["HST",15]]},
 "Quebec":{parts:[["GST",5],["QST",9.975]]},"Saskatchewan":{parts:[["GST",5],["PST",6]]},
 "Yukon":{parts:[["GST",5]]}};
function calcCanadaTax(amount,province,mode){
  var info=CANADA_TAX[province]||CANADA_TAX["Ontario"];
  var rate=info.parts.reduce(function(s,p){return s+p[1];},0);
  var base,total;
  if(mode==="remove"){ total=amount; base=amount/(1+rate/100); }
  else { base=amount; total=amount*(1+rate/100); }
  var parts=info.parts.map(function(p){return [p[0]+" ("+p[1]+"%)",round2(base*p[1]/100)];});
  return {province:province,rate:rate,base:round2(base),tax:round2(total-base),
    total:round2(total),parts:parts};
}
function calcShiftDiff(rate,hours,diffValue,mode){
  var diffPerHour=mode==="percent"?rate*diffValue/100:diffValue;
  var effective=rate+diffPerHour;
  return {diffPerHour:round2(diffPerHour),effectiveRate:round2(effective),
    basePay:round2(rate*hours),extraPay:round2(diffPerHour*hours),
    totalPay:round2(effective*hours)};
}
function calcRaise(oldVal,newVal,hoursPerWeek,weeksPerYear,type){
  var annualHours=hoursPerWeek*weeksPerYear;
  var oldHourly=type==="salary"?(annualHours>0?oldVal/annualHours:0):oldVal;
  var newHourly=type==="salary"?(annualHours>0?newVal/annualHours:0):newVal;
  var diff=newHourly-oldHourly;
  return {oldHourly:round2(oldHourly),newHourly:round2(newHourly),diffHourly:round2(diff),
    percent:oldHourly>0?round2(diff/oldHourly*100):0,
    weeklyDiff:round2(diff*hoursPerWeek),biweeklyDiff:round2(diff*hoursPerWeek*2),
    monthlyDiff:round2(diff*annualHours/12),annualDiff:round2(diff*annualHours),
    oldAnnual:round2(oldHourly*annualHours),newAnnual:round2(newHourly*annualHours)};
}

var api={calcTimeCard:calcTimeCard,calcOvertime:calcOvertime,
  calcHourlyToSalary:calcHourlyToSalary,calcSalaryToHourly:calcSalaryToHourly,calcPto:calcPto,calcCalifornia:calcCalifornia,calcHoursWorked:calcHoursWorked,calcBiweekly:calcBiweekly,calcPtoAccrual:calcPtoAccrual,calcCanadaTax:calcCanadaTax,calcShiftDiff:calcShiftDiff,calcRaise:calcRaise,CANADA_TAX:CANADA_TAX};
if(typeof module!=="undefined" && module.exports){module.exports=api;}
if(typeof document==="undefined") return;

function num(id){var el=document.getElementById(id);var v=el?parseFloat(el.value):0;return isNaN(v)||v<0?0:v;}
function money(amount,currency){
  try{return new Intl.NumberFormat(currency==="CAD"?"en-CA":"en-US",
    {style:"currency",currency:currency||"USD"}).format(amount);}
  catch(e){return "$"+amount.toFixed(2);}
}
function hrs(n){return (Math.round(n*100)/100).toString()+" hrs";}
function rows(pairs,currency){
  return "<table>"+pairs.map(function(p){
    return "<tr><td>"+p[0]+"</td><td>"+(p[2]==="h"?hrs(p[1]):money(p[1],currency))+"</td></tr>";
  }).join("")+"</table>";
}
function timeToMin(v){if(!v)return null;var p=v.split(":");return parseInt(p[0],10)*60+parseInt(p[1],10);}

function initTimeCard(root){
  var out=root.querySelector(".result-body");
  function update(){
    var entries=[],rowEls=root.querySelectorAll(".tc-row");
    rowEls.forEach(function(r){
      entries.push({inMin:timeToMin(r.querySelector(".tc-in").value),
        outMin:timeToMin(r.querySelector(".tc-out").value),
        breakMin:parseFloat(r.querySelector(".tc-break").value)||0});
    });
    var rate=num("tc-rate"),threshold=num("tc-threshold"),
        mult=parseFloat(document.getElementById("tc-multiplier").value),
        cur=document.getElementById("currency").value;
    var r=calcTimeCard(entries,rate,threshold,mult);
    rowEls.forEach(function(row,i){
      row.querySelector(".tc-day-hours").textContent=entries[i].inMin==null||entries[i].outMin==null?"—":hrs(r.days[i]);
    });
    out.innerHTML='<p class="big">'+money(r.grossPay,cur)+'</p><p>Estimated gross pay for the period</p>'
      +rows([["Total paid hours",r.totalHours,"h"],["Regular hours",r.regularHours,"h"],
             ["Overtime hours",r.overtimeHours,"h"],["Regular pay",r.regularPay],
             ["Overtime rate",r.overtimeRate],["Overtime pay",r.overtimePay]],cur)
      +'<p class="math"><strong>Show the math:</strong> ('+r.regularHours+' × '+money(rate,cur)+') + ('
      +r.overtimeHours+' × '+money(r.overtimeRate,cur)+') = '+money(r.grossPay,cur)+' gross pay.</p>';
  }
  var add=document.getElementById("tc-add"),count=7;
  if(add)add.addEventListener("click",function(){
    count++;
    var tr=document.createElement("tr");tr.className="tc-row";
    tr.innerHTML='<th scope="row">Extra entry '+(count-7)+'</th>'
      +'<td><label class="sr-only">Extra entry clock in</label><input class="tc-in" type="time"></td>'
      +'<td><label class="sr-only">Extra entry clock out</label><input class="tc-out" type="time"></td>'
      +'<td><label class="sr-only">Extra entry unpaid break in minutes</label><input class="tc-break" type="number" min="0" step="1" value="0"></td>'
      +'<td class="tc-day-hours">—</td>';
    document.getElementById("tc-rows").appendChild(tr);
    tr.addEventListener("input",update);tr.addEventListener("change",update);
  });
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initOvertime(root){
  var out=root.querySelector(".result-body");
  function update(){
    var sel=document.getElementById("ot-multiplier").value;
    var mult=sel==="custom"?Math.max(1,num("ot-custom")):parseFloat(sel);
    var cur=document.getElementById("currency").value;
    var r=calcOvertime(num("ot-rate"),num("ot-regular"),num("ot-hours"),mult,
      parseFloat(document.getElementById("ot-period").value));
    out.innerHTML='<p class="big">'+money(r.grossPay,cur)+'</p><p>Estimated gross pay for the selected period</p>'
      +rows([["Overtime rate",r.overtimeRate],["Regular pay",r.regularPay],
             ["Overtime pay",r.overtimePay],["Total hours",r.totalHours,"h"],
             ["Weekly gross pay",r.weeklyGross]],cur)
      +'<p class="math"><strong>Show the math:</strong> overtime rate = '+money(num("ot-rate"),cur)
      +' × '+mult+' = '+money(r.overtimeRate,cur)+'. Weekly gross = regular pay + overtime pay = '
      +money(r.weeklyGross,cur)+'.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initHourlySalary(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcHourlyToSalary(num("hs-rate"),num("hs-hours"),num("hs-weeks"),
      num("hs-ot-hours"),parseFloat(document.getElementById("hs-ot-multiplier").value));
    out.innerHTML='<p class="big">'+money(r.annual,cur)+'</p><p>Estimated yearly gross pay</p>'
      +rows([["Weekly pay",r.weekly],["Biweekly pay (2 weeks)",r.biweekly],
             ["Monthly pay (yearly ÷ 12)",r.monthly],["Yearly pay",r.annual],
             ["Paid hours per year",r.annualHours,"h"]],cur)
      +'<p class="math"><strong>Show the math:</strong> weekly pay '+money(r.weekly,cur)+' × '
      +num("hs-weeks")+' weeks = '+money(r.annual,cur)+' per year, before tax.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initSalaryHourly(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcSalaryToHourly(num("sh-salary"),num("sh-hours"),num("sh-weeks"));
    out.innerHTML='<p class="big">'+money(r.hourly,cur)+' / hour</p><p>Estimated hourly rate before tax</p>'
      +rows([["Weekly pay",r.weekly],["Biweekly pay (2 weeks)",r.biweekly],
             ["Monthly pay (yearly ÷ 12)",r.monthly],["Yearly salary",r.annual],
             ["Paid hours per year",r.annualHours,"h"]],cur)
      +'<p class="math"><strong>Show the math:</strong> '+money(r.annual,cur)+' ÷ ('+num("sh-hours")
      +' hours × '+num("sh-weeks")+' weeks = '+r.annualHours+' hours) = '+money(r.hourly,cur)+' per hour.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initPto(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var pct=Math.min(100,num("pto-withholding"));
    var r=calcPto(num("pto-hours"),num("pto-rate"),pct);
    out.innerHTML='<p class="big">'+money(r.gross,cur)+'</p><p>Estimated gross PTO payout</p>'
      +rows([["Gross payout",r.gross],["Estimated withholding ("+pct+"%)",r.withheld],
             ["Estimated payout after withholding",r.netEstimate]],cur)
      +'<p class="math"><strong>Show the math:</strong> '+num("pto-hours")+' hours × '
      +money(num("pto-rate"),cur)+' = '+money(r.gross,cur)
      +' gross. Withholding is an estimate only; actual tax and deductions vary.</p>';
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

function resultBox(out,big,label,pairs,cur,math){
  out.innerHTML='<p class="big">'+big+'</p><p>'+label+'</p>'+rows(pairs,cur)
    +'<p class="math"><strong>Show the math:</strong> '+math+'</p>';
}
function initCalifornia(root){
  var out=root.querySelector(".result-body");
  function update(){
    var days=[];for(var i=1;i<=7;i++)days.push(num("ca-day-"+i));
    var rate=num("ca-rate"),cur=document.getElementById("currency").value;
    var r=calcCalifornia(days,rate);
    resultBox(out,money(r.grossPay,cur),"Estimated gross pay for the workweek",
      [["Total hours",r.totalHours,"h"],["Straight-time hours",r.straightHours,"h"],
       ["Overtime hours (1.5×)",r.overtimeHours,"h"],["Double-time hours (2×)",r.doubleHours,"h"],
       ["Straight-time pay",r.straightPay],["Overtime pay at "+money(r.overtimeRate,cur),r.overtimePay],
       ["Double-time pay at "+money(r.doubleRate,cur),r.doublePay]],cur,
      "("+r.straightHours+" × "+money(rate,cur)+") + ("+r.overtimeHours+" × "+money(r.overtimeRate,cur)
      +") + ("+r.doubleHours+" × "+money(r.doubleRate,cur)+") = "+money(r.grossPay,cur)
      +". Each hour is paid once, at the highest rate that applies — California does not pyramid daily and weekly overtime.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initHoursWorked(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcHoursWorked(timeToMin(document.getElementById("hw-in").value),
      timeToMin(document.getElementById("hw-out").value),num("hw-break"),num("hw-rate"));
    resultBox(out,r.hours+" hours","Paid hours for this shift (decimal hours)",
      [["Paid minutes",r.paidMinutes,"h"],["Decimal hours",r.decimalHours,"h"],
       ["Gross pay at "+money(num("hw-rate"),cur)+"/hour",r.grossPay]],cur,
      "clock-out minus clock-in, minus "+num("hw-break")+" unpaid break minutes = "+r.paidMinutes
      +" paid minutes ÷ 60 = "+r.hours+" hours. Overnight shifts roll into the next day automatically.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initBiweekly(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcBiweekly(num("bw-rate"),num("bw-hours"),num("bw-ot"),
      document.getElementById("bw-first-pay").value);
    var three=r.threePaycheckMonths.length?r.threePaycheckMonths.join(", "):"none in the next 12 months from that date";
    resultBox(out,money(r.biweekly,cur),"Estimated gross pay per biweekly paycheck (before tax)",
      [["Weekly gross pay",r.weekly],["Biweekly gross pay (26 paychecks/year)",r.biweekly],
       ["Semi-monthly equivalent (24 paychecks/year)",r.semiMonthly],
       ["Monthly equivalent (yearly ÷ 12)",r.monthlyEquivalent],["Yearly gross pay",r.annual]],cur,
      "weekly pay "+money(r.weekly,cur)+" × 2 = "+money(r.biweekly,cur)+" per paycheck; × 26 paychecks = "
      +money(r.annual,cur)+" per year. <strong>3-paycheck months</strong> in the 12 months from your first pay date: "+three+".");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initPtoAccrual(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcPtoAccrual(num("pa-annual"),parseFloat(document.getElementById("pa-periods").value),num("pa-hours"));
    resultBox(out,r.perPaycheck+" hours","PTO earned per paycheck",
      [["PTO per year",r.annualHours,"h"],["PTO days per year (8-hour days)",r.days,"h"],
       ["PTO earned per paycheck",r.perPaycheck,"h"],["PTO earned per month",r.perMonth,"h"],
       ["Accrual per hour worked",r.perHourWorked,"h"]],cur,
      r.annualHours+" hours per year ÷ "+document.getElementById("pa-periods").value
      +" pay periods = "+r.perPaycheck+" hours earned each paycheck.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initCanadaTax(root){
  var out=root.querySelector(".result-body");
  function update(){
    var prov=document.getElementById("ct-province").value;
    var mode=document.getElementById("ct-mode").value;
    var r=calcCanadaTax(num("ct-amount"),prov,mode);
    var pairs=[["Price before tax",r.base]].concat(r.parts)
      .concat([["Total tax ("+r.rate+"%)",r.tax],["Total including tax",r.total]]);
    resultBox(out,money(r.total,"CAD"),"Total including tax in "+prov,pairs,"CAD",
      money(r.base,"CAD")+" × "+r.rate+"% = "+money(r.tax,"CAD")+" tax; "+money(r.base,"CAD")
      +" + "+money(r.tax,"CAD")+" = "+money(r.total,"CAD")+".");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initShiftDiff(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcShiftDiff(num("sd-rate"),num("sd-hours"),num("sd-diff"),
      document.getElementById("sd-mode").value);
    resultBox(out,money(r.effectiveRate,cur)+" / hour","Effective hourly rate with the shift differential",
      [["Base rate",num("sd-rate")],["Differential per hour",r.diffPerHour],
       ["Base pay for "+num("sd-hours")+" hours",r.basePay],
       ["Extra pay from differential",r.extraPay],["Total pay for the shift(s)",r.totalPay]],cur,
      money(num("sd-rate"),cur)+" + "+money(r.diffPerHour,cur)+" differential = "
      +money(r.effectiveRate,cur)+" per hour × "+num("sd-hours")+" hours = "+money(r.totalPay,cur)+".");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initRaise(root){
  var out=root.querySelector(".result-body");
  function update(){
    var cur=document.getElementById("currency").value;
    var r=calcRaise(num("rc-old"),num("rc-new"),num("rc-hours"),num("rc-weeks"),
      document.getElementById("rc-type").value);
    resultBox(out,(r.diffHourly>=0?"+":"")+money(r.diffHourly,cur)+" / hour",
      "Change in hourly pay ("+(r.percent>=0?"+":"")+r.percent+"%)",
      [["Old hourly rate",r.oldHourly],["New hourly rate",r.newHourly],
       ["Extra per week",r.weeklyDiff],["Extra per biweekly paycheck",r.biweeklyDiff],
       ["Extra per month",r.monthlyDiff],["Extra per year",r.annualDiff],
       ["Old yearly pay",r.oldAnnual],["New yearly pay",r.newAnnual]],cur,
      money(r.newHourly,cur)+" − "+money(r.oldHourly,cur)+" = "+money(r.diffHourly,cur)
      +" per hour, which is "+money(r.annualDiff,cur)+" more per year before tax at "
      +num("rc-hours")+" hours a week for "+num("rc-weeks")+" weeks.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function addResultActions(root){
  var result=root.querySelector(".result"); if(!result)return;
  var bar=document.createElement("div");bar.className="result-actions";
  bar.innerHTML='<button type="button" class="button secondary" data-copy>Copy result</button>'
    +'<button type="button" class="button secondary" data-print>Print / save PDF</button>'
    +'<span class="muted" role="status" aria-live="polite"></span>';
  result.appendChild(bar);
  bar.querySelector("[data-print]").addEventListener("click",function(){window.print();});
  bar.querySelector("[data-copy]").addEventListener("click",function(){
    var text=result.querySelector(".result-body").innerText+"\nCalculated with SHC Tools — "+location.href;
    var status=bar.querySelector("[role=status]");
    function done(){status.textContent="Copied.";}
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done,function(){status.textContent="Copy failed — select the result text manually.";});
    } else { status.textContent="Copy is not available in this browser."; }
  });
}
document.querySelectorAll("[data-calc]").forEach(function(root){
  var kind=root.getAttribute("data-calc");
  if(kind==="timecard")initTimeCard(root);
  else if(kind==="overtime")initOvertime(root);
  else if(kind==="hourly-salary")initHourlySalary(root);
  else if(kind==="salary-hourly")initSalaryHourly(root);
  else if(kind==="pto")initPto(root);
  else if(kind==="california")initCalifornia(root);
  else if(kind==="hours-worked")initHoursWorked(root);
  else if(kind==="biweekly")initBiweekly(root);
  else if(kind==="pto-accrual")initPtoAccrual(root);
  else if(kind==="canada-tax")initCanadaTax(root);
  else if(kind==="shift-diff")initShiftDiff(root);
  else if(kind==="raise")initRaise(root);
  addResultActions(root);
});
})();
