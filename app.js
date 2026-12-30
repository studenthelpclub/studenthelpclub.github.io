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
var api={calcTimeCard:calcTimeCard,calcOvertime:calcOvertime,
  calcHourlyToSalary:calcHourlyToSalary,calcSalaryToHourly:calcSalaryToHourly,calcPto:calcPto};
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
document.querySelectorAll("[data-calc]").forEach(function(root){
  var kind=root.getAttribute("data-calc");
  if(kind==="timecard")initTimeCard(root);
  else if(kind==="overtime")initOvertime(root);
  else if(kind==="hourly-salary")initHourlySalary(root);
  else if(kind==="salary-hourly")initSalaryHourly(root);
  else if(kind==="pto")initPto(root);
});
})();
