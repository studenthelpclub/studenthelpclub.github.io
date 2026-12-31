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

/* ---- 2027 take-home pay (estimates; see each page for sources) ---- */
function bracketTax(taxable,table){
  var tax=0,prev=0;
  for(var i=0;i<table.length;i++){
    if(taxable<=prev)break;
    tax+=(Math.min(taxable,table[i][1])-prev)*table[i][0];
    prev=table[i][1];
  }
  return tax;
}
var US_2027={
  brackets:{
    single:[[0.10,12800],[0.12,52025],[0.22,109125],[0.24,208325],[0.32,264550],[0.35,661375],[0.37,Infinity]],
    mfj:[[0.10,25600],[0.12,104050],[0.22,218250],[0.24,416650],[0.32,529100],[0.35,793650],[0.37,Infinity]],
    hoh:[[0.10,18250],[0.12,69650],[0.22,109100],[0.24,208300],[0.32,264550],[0.35,661350],[0.37,Infinity]]},
  standardDeduction:{single:16600,mfj:33200,hoh:24925},
  ssWageBase:192300,ssRate:0.062,medicareRate:0.0145,addlMedicareRate:0.009,
  addlThreshold:{single:200000,mfj:250000,hoh:200000}};
function calcUsTakeHome(gross,status,state,opts){
  opts=opts||{};
  status=US_2027.brackets[status]?status:"single";
  var taxable=Math.max(0,gross-US_2027.standardDeduction[status]);
  var federal=bracketTax(taxable,US_2027.brackets[status]);
  var ss=US_2027.ssRate*Math.min(gross,US_2027.ssWageBase);
  var medicare=US_2027.medicareRate*gross
    +US_2027.addlMedicareRate*Math.max(0,gross-US_2027.addlThreshold[status]);
  var stateTax=0, waCares=0, paidLeave=0, sdi=0, cityTax=0, pfl=0, localTax=0;
  if(state==="IL"){
    var exemption=(status==="mfj"?6050:3025);
    if(gross>(status==="mfj"?500000:250000))exemption=0;
    stateTax=0.0495*Math.max(0,gross-exemption);
  } else if(state==="WA"){
    /* No income tax. WA Cares 0.58% uncapped; Paid Leave employee share
       1.20% x 70.7% = 0.8484% on wages up to the SS wage base (2027). */
    waCares=0.0058*gross;
    paidLeave=0.008484*Math.min(gross,US_2027.ssWageBase);
    stateTax=waCares+paidLeave;
  } else if(state==="NC"){
    var ncDed={single:12750,mfj:25500,hoh:19125}[status];
    stateTax=0.0349*Math.max(0,gross-ncDed);
  } else if(state==="GA"){
    var gaDed=(status==="mfj"?30000:15000);
    stateTax=0.0499*Math.max(0,gross-gaDed);
  } else if(state==="CA"){
    /* FTB 2026 schedules (latest published; 2027 not yet released), SDI 1.4% for 2027, no cap. */
    var caBrackets={
      single:[[0.01,11456],[0.02,27157],[0.04,42861],[0.06,59498],[0.08,75197],[0.093,384109],[0.103,460927],[0.113,768213],[0.123,Infinity]],
      mfj:[[0.01,22912],[0.02,54314],[0.04,85722],[0.06,118996],[0.08,150394],[0.093,768218],[0.103,921854],[0.113,1536426],[0.123,Infinity]],
      hoh:[[0.01,22927],[0.02,54316],[0.04,70018],[0.06,86654],[0.08,102356],[0.093,522385],[0.103,626864],[0.113,1044771],[0.123,Infinity]]};
    var caDed=(status==="single"?5900:11800);
    var caTaxable=Math.max(0,gross-caDed);
    var caCredit=(status==="mfj"?316:158);
    stateTax=Math.max(0,bracketTax(caTaxable,caBrackets[status])-caCredit)
      +0.01*Math.max(0,caTaxable-1000000);
    sdi=0.014*gross;
  } else if(state==="NY"){
    /* NY 2027 enacted rates; standard deduction/NYC schedule latest published (2026). */
    var nyBrackets={
      single:[[0.038,8500],[0.043,11700],[0.0505,13900],[0.053,80650],[0.058,215400],[0.0685,1077550],[0.0965,5000000],[0.103,25000000],[0.109,Infinity]],
      mfj:[[0.038,17150],[0.043,23600],[0.0505,27900],[0.053,161550],[0.058,323200],[0.0685,2155350],[0.0965,5000000],[0.103,25000000],[0.109,Infinity]],
      hoh:[[0.038,12800],[0.043,17650],[0.0505,20900],[0.053,107650],[0.058,269300],[0.0685,1616450],[0.0965,5000000],[0.103,25000000],[0.109,Infinity]]};
    var nyDed={single:8000,mfj:16050,hoh:11200}[status];
    var nyTaxable=Math.max(0,gross-nyDed);
    stateTax=bracketTax(nyTaxable,nyBrackets[status]);
    if(opts.nyc){
      var nycBrackets={
        single:[[0.03078,12000],[0.03762,25000],[0.03819,50000],[0.03876,Infinity]],
        mfj:[[0.03078,21600],[0.03762,45000],[0.03819,90000],[0.03876,Infinity]],
        hoh:[[0.03078,14400],[0.03762,30000],[0.03819,60000],[0.03876,Infinity]]};
      cityTax=bracketTax(nyTaxable,nycBrackets[status]);
    }
    if(opts.yonkersResident)cityTax+=0.1675*stateTax;
    if(opts.yonkersNonresident){
      var excl=gross<=10000?3000:(gross<=20000?2000:(gross<=30000?1000:0));
      cityTax+=0.005*Math.max(0,gross-excl);
    }
    pfl=Math.min(0.00452*gross,451.81);
    sdi=opts.nySdi?Math.min(0.005*gross,31.20):0;
  } else if(state==="PA"){
    /* Flat 3.07%, no standard deduction/exemption. Local EIT (Act 32) is
       typically 1% combined; Philadelphia wage tax replaces EIT there. */
    stateTax=0.0307*gross;
    if(opts.philly==="resident")localTax=0.03735*gross;
    else if(opts.philly==="nonresident")localTax=0.03425*gross;
    else localTax=(opts.localRate||0)*gross;
  } else if(state==="MI"){
    /* Flat 4.25%; personal exemption $6,100 per person for 2027 (indexed;
       $5,900 in 2026). City tax optional via opts.localRate. */
    var miExemption=6100*(status==="mfj"?2:1);
    stateTax=0.0425*Math.max(0,gross-miExemption);
    localTax=(opts.localRate||0)*gross;
  } else if(state==="AZ"){
    /* Flat 2.5%. AZ standard deduction tracks the federal amount by statute;
       2027 amounts estimated equal to federal ($16,600/$33,200/$24,925),
       latest ADOR-published is 2026 ($16,100/$32,200/$24,150). */
    var azDed={single:16600,mfj:33200,hoh:24925}[status];
    stateTax=0.025*Math.max(0,gross-azDed);
  } else if(state==="OH"){
    var per=gross<=40000?2400:(gross<=80000?2150:(gross<500000?1900:0));
    var ohTaxable=Math.max(0,gross-per*(status==="mfj"?2:1));
    stateTax=ohTaxable>26050?332+0.0275*(ohTaxable-26050):0;
  }
  var net=gross-federal-ss-medicare-stateTax-sdi-cityTax-pfl-localTax;
  return {gross:round2(gross),taxable:round2(taxable),federal:round2(federal),
    socialSecurity:round2(ss),medicare:round2(medicare),stateTax:round2(stateTax),
    waCares:round2(waCares),paidLeave:round2(paidLeave),sdi:round2(sdi),cityTax:round2(cityTax),pfl:round2(pfl),localTax:round2(localTax),
    totalDeductions:round2(gross-net),netAnnual:round2(net),netMonthly:round2(net/12),
    netBiweekly:round2(net/26),netWeekly:round2(net/52),
    netHourly:round2(net/2080),effectiveRate:gross>0?round2((gross-net)/gross*100):0};
}
var CA_2027={
  federalBrackets:[[0.14,60044],[0.205,120088],[0.26,186157],[0.29,265203],[0.33,Infinity]],
  bpaMax:16879,bpaMin:15214,employmentAmount:1540,
  cppBaseRate:0.0475,cppFirstRate:0.01,cppExemption:3500,ympe:76700,yampe:87400,cpp2Rate:0.04,
  eiRate:0.0164,eiMaxEarnings:70800,
  ontarioBrackets:[[0.0505,55023],[0.0915,110049],[0.1116,150000],[0.1216,220000],[0.1316,Infinity]],
  ontarioBpa:13261,surtax1:5940,surtax2:7603,ontarioTaxReduction:306};
function cppEi2027(gross){
  var contributory=Math.max(0,Math.min(gross,CA_2027.ympe)-CA_2027.cppExemption);
  var base=CA_2027.cppBaseRate*contributory, first=CA_2027.cppFirstRate*contributory;
  var cpp2=CA_2027.cpp2Rate*Math.max(0,Math.min(gross,CA_2027.yampe)-CA_2027.ympe);
  var ei=CA_2027.eiRate*Math.min(gross,CA_2027.eiMaxEarnings);
  return {base:base,first:first,cpp:base+first,cpp2:cpp2,ei:ei};
}
function federalCanada2027(gross,ce){
  var taxable=Math.max(0,gross-ce.first-ce.cpp2);
  var bpa=CA_2027.bpaMax;
  if(taxable>186157)bpa=Math.max(CA_2027.bpaMin,
    CA_2027.bpaMax-(CA_2027.bpaMax-CA_2027.bpaMin)*(taxable-186157)/(265203-186157));
  var credits=0.14*(bpa+Math.min(CA_2027.employmentAmount,gross)+ce.base+ce.ei);
  return {taxable:taxable,federal:Math.max(0,bracketTax(taxable,CA_2027.federalBrackets)-credits)};
}
function ontarioHealthPremium(ti){
  if(ti<=20000)return 0;
  if(ti<=36000)return Math.min(300,0.06*(ti-20000));
  if(ti<=48000)return Math.min(450,300+0.06*(ti-36000));
  if(ti<=72000)return Math.min(600,450+0.25*(ti-48000));
  if(ti<=200000)return Math.min(750,600+0.25*(ti-72000));
  return Math.min(900,750+0.25*(ti-200000));
}
var CA_PROV_2027={
  AB:{brackets:[[0.08,62424],[0.10,157344],[0.12,188813],[0.13,251750],[0.14,377625],[0.15,Infinity]],bpa:23225,creditRate:0.08},
  BC:{brackets:[[0.056,50363],[0.077,100728],[0.105,115648],[0.1229,140430],[0.147,190405],[0.168,265545],[0.205,Infinity]],bpa:13216,creditRate:0.056}};
function calcCanadaTakeHome(gross,prov){
  var ce=cppEi2027(gross), fed=federalCanada2027(gross,ce), info=CA_PROV_2027[prov];
  var provTax=Math.max(0,bracketTax(fed.taxable,info.brackets)
    -info.creditRate*(info.bpa+ce.base+ce.ei));
  if(prov==="BC"){
    var reduction=Math.max(0,690-0.0356*Math.max(0,fed.taxable-25570));
    provTax=Math.max(0,provTax-reduction);
  }
  var net=gross-fed.federal-provTax-ce.cpp-ce.cpp2-ce.ei;
  return {gross:round2(gross),taxable:round2(fed.taxable),federal:round2(fed.federal),
    provincial:round2(provTax),healthPremium:0,cpp:round2(ce.cpp),cpp2:round2(ce.cpp2),
    ei:round2(ce.ei),totalDeductions:round2(gross-net),netAnnual:round2(net),
    netMonthly:round2(net/12),netBiweekly:round2(net/26),netWeekly:round2(net/52),
    netHourly:round2(net/2080),effectiveRate:gross>0?round2((gross-net)/gross*100):0};
}
function calcOntarioTakeHome(gross){
  var ce=cppEi2027(gross), fed=federalCanada2027(gross,ce);
  var basic=Math.max(0,bracketTax(fed.taxable,CA_2027.ontarioBrackets)
    -0.0505*(CA_2027.ontarioBpa+ce.base+ce.ei));
  var surtax=0.20*Math.max(0,basic-CA_2027.surtax1)+0.36*Math.max(0,basic-CA_2027.surtax2);
  var prov=basic+surtax;
  prov=Math.max(0,prov-Math.max(0,2*CA_2027.ontarioTaxReduction-prov));
  var lift=Math.max(0,Math.min(875,0.0505*gross)-0.05*Math.max(0,fed.taxable-32500));
  prov=Math.max(0,prov-lift);
  var hp=ontarioHealthPremium(fed.taxable);
  var net=gross-fed.federal-prov-hp-ce.cpp-ce.cpp2-ce.ei;
  return {gross:round2(gross),taxable:round2(fed.taxable),federal:round2(fed.federal),
    provincial:round2(prov),healthPremium:round2(hp),cpp:round2(ce.cpp),cpp2:round2(ce.cpp2),
    ei:round2(ce.ei),totalDeductions:round2(gross-net),netAnnual:round2(net),
    netMonthly:round2(net/12),netBiweekly:round2(net/26),netWeekly:round2(net/52),
    netHourly:round2(net/2080),effectiveRate:gross>0?round2((gross-net)/gross*100):0};
}


/* ---- Quebec take-home 2027 (CRA T4127 + Revenu Quebec TP-1015.F-V) ---- */
function calcQuebecTakeHome(gross){
  var contributory=Math.max(0,Math.min(gross,76700)-3500);
  var qppBase=0.053*contributory, qppFirst=0.01*contributory;
  var qpp2=0.04*Math.max(0,Math.min(gross,87400)-76700);
  var ei=Math.min(0.0129*gross,913.32);
  var qpip=gross<2000?0:Math.min(0.0043*gross,455.80);
  var fedTaxable=Math.max(0,gross-qppFirst-qpp2);
  var bpa=CA_2027.bpaMax;
  if(fedTaxable>186157)bpa=Math.max(CA_2027.bpaMin,
    CA_2027.bpaMax-(CA_2027.bpaMax-CA_2027.bpaMin)*(fedTaxable-186157)/(265203-186157));
  var fedCredits=0.14*(bpa+qppBase+ei+qpip+Math.min(CA_2027.employmentAmount,gross));
  var basicFed=Math.max(0,bracketTax(fedTaxable,CA_2027.federalBrackets)-fedCredits);
  var federal=0.835*basicFed; /* after 16.5% Quebec abatement */
  var workersDed=Math.min(0.06*gross,1495);
  var qcTaxable=Math.max(0,gross-workersDed-qppFirst-qpp2);
  var qcBrackets=[[0.14,56055],[0.19,112105],[0.24,136410],[0.2575,Infinity]];
  var provincial=Math.max(0,bracketTax(qcTaxable,qcBrackets)-0.14*19549);
  var qpp=qppBase+qppFirst;
  var net=gross-federal-provincial-qpp-qpp2-ei-qpip;
  return {gross:round2(gross),taxable:round2(fedTaxable),qcTaxable:round2(qcTaxable),
    federal:round2(federal),basicFederal:round2(basicFed),abatement:round2(basicFed-federal),
    provincial:round2(provincial),healthPremium:0,cpp:round2(qpp),cpp2:round2(qpp2),
    ei:round2(ei),qpip:round2(qpip),workersDeduction:round2(workersDed),
    totalDeductions:round2(gross-net),netAnnual:round2(net),
    netMonthly:round2(net/12),netBiweekly:round2(net/26),netWeekly:round2(net/52),
    netHourly:round2(net/2080),effectiveRate:gross>0?round2((gross-net)/gross*100):0};
}
/* ---- No tax on tips / overtime deduction (IRC 224/225, 2025-2028) ---- */
function deductionAfterPhaseout(amount,cap,magi,joint){
  var threshold=joint?300000:150000;
  var reduction=Math.floor(Math.max(0,magi-threshold)/1000)*100;
  return Math.max(0,Math.min(amount,cap)-reduction);
}
function calcTipsOvertime(tips,otPremium,magi,joint,marginalRate){
  var tipsDed=deductionAfterPhaseout(tips,25000,magi,joint);
  var otDed=deductionAfterPhaseout(otPremium, joint?25000:12500, magi, joint);
  var total=tipsDed+otDed;
  return {tipsDeduction:round2(tipsDed),overtimeDeduction:round2(otDed),
    totalDeduction:round2(total),taxSaving:round2(total*(marginalRate||0.22)),
    tipsCap:25000,overtimeCap:joint?25000:12500};
}
/* ---- Bonus / commission supplemental withholding ---- */
function calcBonus(amount,ytdWages,stateRate,grossUpTarget){
  var ssRoom=Math.max(0,192300-ytdWages);
  function netOf(g){
    var over1m=Math.max(0,(ytdWages+g)-1000000);
    var flatPart=Math.min(g,Math.max(0,1000000-ytdWages));
    var fed=0.22*flatPart+0.37*Math.min(g,over1m);
    var ss=0.062*Math.min(g,ssRoom);
    var med=0.0145*g+0.009*Math.max(0,(ytdWages+g)-200000)-0.009*Math.max(0,ytdWages-200000);
    var st=(stateRate||0)*g;
    return {gross:g,federal:fed,socialSecurity:ss,medicare:Math.max(0,med),state:st,
      net:g-fed-ss-Math.max(0,med)-st};
  }
  var gross=amount;
  if(grossUpTarget>0){
    var lo=grossUpTarget,hi=grossUpTarget*3;
    for(var i=0;i<60;i++){var mid=(lo+hi)/2; if(netOf(mid).net<grossUpTarget)lo=mid; else hi=mid;}
    gross=(lo+hi)/2;
  }
  var r=netOf(gross);
  return {gross:round2(r.gross),federal:round2(r.federal),
    socialSecurity:round2(r.socialSecurity),medicare:round2(r.medicare),
    state:round2(r.state),totalWithheld:round2(r.gross-r.net),net:round2(r.net),
    effectiveRate:r.gross>0?round2((r.gross-r.net)/r.gross*100):0};
}
/* ---- Two jobs W-4 Step 2(b) Multiple Jobs Worksheet tables (2027) ---- */
var W4_COLS=[10000,20000,30000,40000,50000,60000,70000,80000,90000,100000,110000,120001];
var W4_TABLES={
mfj:{rows:[10000,20000,30000,40000,50000,60000,70000,80000,100000,150000,240000,320000,365000,525000,Infinity],
 vals:[[0,0,380,850,850,1010,1020,1020,1020,1020,1020,1020],
[0,380,1380,1850,2010,2210,2220,2220,2220,2220,2220,2220],
[380,1380,2380,3010,3210,3410,3420,3420,3420,3420,3420,4390],
[850,1850,3010,3680,3880,4080,4090,4090,4090,4090,5060,6060],
[850,2010,3210,3880,4080,4280,4290,4290,4290,5260,6260,7260],
[1010,2210,3410,4080,4280,4480,4490,4490,5460,6460,7460,8460],
[1020,2220,3420,4090,4290,4490,4500,5470,6470,7470,8470,9470],
[1020,2220,3420,4090,4290,4490,5470,6470,7470,8470,9470,10470],
[1020,2220,3420,4090,5110,6310,7320,8320,9320,10320,11320,12320],
[1870,4070,6270,7940,9140,10340,11350,12350,13350,14350,15350,16540],
[1870,4070,6340,8210,9610,11010,12220,13420,14620,15820,17020,18220],
[2040,4440,6840,8710,10110,11510,12720,13920,15120,16320,17520,18720],
[2040,4440,6840,8710,10110,11510,12720,13920,15120,16870,18870,20870],
[2720,5920,9120,11830,14330,16830,19130,21430,23730,26030,28330,30630],
[3140,6840,10540,13710,16410,19110,21620,24120,26620,29120,31620,34120]]},
single:{rows:[10000,20000,30000,40000,60000,80000,100000,125000,150000,175000,200000,250000,450000,Infinity],
 vals:[[40,850,1000,1020,1020,1020,1860,1870,1870,1870,1870,1900],
[850,1810,2010,2030,2030,2870,3870,3880,3880,3880,3910,4110],
[1000,2010,2210,2230,3070,4070,5070,5080,5080,5110,5310,5510],
[1020,2030,2230,3090,4090,5090,6090,6100,6120,6320,6520,6720],
[1020,2720,3920,4940,5940,6940,7940,8140,8340,8540,8740,8940],
[1870,3880,5080,6100,7100,8290,9490,9710,9910,10110,10310,10510],
[1870,3880,5080,6290,7490,8690,9890,10110,10310,10510,10710,10910],
[1950,4160,5560,6780,7980,9180,10380,10590,10790,10990,11580,12580],
[2040,4250,5650,6870,8070,9270,10470,10680,11670,12670,13670,14670],
[2040,4250,5650,6870,8070,9650,11650,12670,13670,14670,15670,16920],
[2040,4250,5650,7650,9650,11650,13650,14670,15770,17070,18370,19670],
[2720,5730,7930,9950,12240,14540,16840,18160,19460,20760,22060,23360],
[2970,6280,8780,11100,13400,15700,18000,19320,20620,21920,23220,24520],
[3140,6650,9350,11870,14370,16870,19370,20890,22390,23890,25390,26890]]},
hoh:{rows:[10000,20000,30000,40000,60000,80000,100000,125000,150000,175000,200000,250000,450000,Infinity],
 vals:[[0,210,850,930,1020,1020,1020,1020,1260,1870,1870,1870],
[210,1210,1930,2130,2220,2220,2220,2460,3460,4070,4070,4130],
[850,1930,2770,2970,3060,3060,3300,4300,5300,5910,5970,6170],
[930,2130,2970,3170,3260,3500,4500,5500,6500,7170,7370,7570],
[1020,2220,3060,3350,4450,5450,6450,7480,8680,9490,9690,9890],
[1020,2310,4150,5350,6450,7480,8680,9880,11080,11890,12090,12290],
[1870,4070,5910,7140,8440,9640,10840,12040,13240,14040,14240,14440],
[1870,4180,6230,7630,8920,10120,11320,12520,13720,14530,14730,15450],
[2040,4440,6480,7880,9180,10380,11580,12780,14100,15710,16710,17710],
[2040,4440,6480,7880,9180,10380,12100,14100,16100,17710,18710,19710],
[2040,4440,6480,8000,10100,12100,14100,16100,18100,19860,21160,22460],
[2720,5920,8760,10960,13100,15400,17700,20000,22300,24210,25510,26810],
[2970,6470,9620,12120,14510,16810,19110,21410,23710,25620,26920,28220],
[3140,6840,10190,12890,15480,17980,20480,22980,25480,27590,29090,30590]]}};
function calcTwoJobs(job1,job2,status,periods){
  var high=Math.max(job1,job2),low=Math.min(job1,job2);
  var t=W4_TABLES[status]||W4_TABLES.single;
  var ri=0,ci=0,i;
  for(i=0;i<t.rows.length;i++){if(high<t.rows[i]){ri=i;break;} ri=i;}
  for(i=0;i<W4_COLS.length;i++){if(low<W4_COLS[i]){ci=i;break;} ci=i;}
  var annual=t.vals[ri][ci];
  return {higherJob:round2(high),lowerJob:round2(low),annualExtra:annual,
    perPaycheck:periods>0?round2(annual/periods):0,periods:periods};
}

var api={calcTimeCard:calcTimeCard,calcOvertime:calcOvertime,
  calcHourlyToSalary:calcHourlyToSalary,calcSalaryToHourly:calcSalaryToHourly,calcPto:calcPto,calcCalifornia:calcCalifornia,calcHoursWorked:calcHoursWorked,calcBiweekly:calcBiweekly,calcPtoAccrual:calcPtoAccrual,calcCanadaTax:calcCanadaTax,calcShiftDiff:calcShiftDiff,calcRaise:calcRaise,CANADA_TAX:CANADA_TAX,calcUsTakeHome:calcUsTakeHome,calcOntarioTakeHome:calcOntarioTakeHome,calcCanadaTakeHome:calcCanadaTakeHome,calcQuebecTakeHome:calcQuebecTakeHome,calcTipsOvertime:calcTipsOvertime,calcBonus:calcBonus,calcTwoJobs:calcTwoJobs};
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

function initTakeHome(root){
  var out=root.querySelector(".result-body");
  var state=root.getAttribute("data-state");
  function update(){
    var mode=document.getElementById("th-mode").value;
    var gross=mode==="hourly"?num("th-amount")*num("th-hours")*num("th-weeks"):num("th-amount");
    var r,cur,pairs,math;
    if(state==="ON"||state==="AB"||state==="BC"||state==="QC"){
      cur="CAD"; r=state==="ON"?calcOntarioTakeHome(gross):(state==="QC"?calcQuebecTakeHome(gross):calcCanadaTakeHome(gross,state));
      var provName={ON:"Ontario",AB:"Alberta",BC:"British Columbia",QC:"Quebec"}[state];
      pairs=[["Gross pay per year",r.gross],["Federal income tax",r.federal],
        [provName+" income tax (after credits)",r.provincial],
        [provName+" health premium",r.healthPremium],
        [state==="QC"?"QPP contributions":"CPP contributions",r.cpp],
        [state==="QC"?"QPP2 contributions":"CPP2 contributions",r.cpp2],["EI premiums",r.ei]]
        .concat(state==="QC"?[["QPIP premiums",r.qpip]]:[]).concat([
        ["Total deductions ("+r.effectiveRate+"% of gross)",r.totalDeductions],
        ["Take-home per year",r.netAnnual],["Take-home per month",r.netMonthly],
        ["Take-home biweekly (26 pays)",r.netBiweekly],["Take-home per week",r.netWeekly],
        ["Take-home per hour (2,080 hrs)",r.netHourly]]);
      math=money(r.gross,cur)+" gross − "+money(r.federal,cur)+" federal − "+money(r.provincial,cur)
        +" "+provName+" − "+money(r.healthPremium,cur)+" health premium − "+money(r.cpp+r.cpp2,cur)
        +" CPP/CPP2 − "+money(r.ei,cur)+" EI = "+money(r.netAnnual,cur)
        +" per year. 2027 estimate for a single employee with employment income only; not tax advice.";
    } else {
      cur="USD";
      var opts={};
      var nycEl=document.getElementById("th-nyc"); if(nycEl)opts.nyc=nycEl.checked;
      var yrEl=document.getElementById("th-yonkers-resident"); if(yrEl)opts.yonkersResident=yrEl.checked;
      var ynEl=document.getElementById("th-yonkers-nonresident"); if(ynEl)opts.yonkersNonresident=ynEl.checked;
      var sdiEl=document.getElementById("th-ny-sdi"); if(sdiEl)opts.nySdi=sdiEl.checked;
      var lrEl=document.getElementById("th-local-rate"); if(lrEl)opts.localRate=(parseFloat(lrEl.value)||0)/100;
      var phEl=document.getElementById("th-philly"); if(phEl)opts.philly=phEl.value;
      r=calcUsTakeHome(gross,document.getElementById("th-status").value,state,opts);
      var stateLabel={IL:"Illinois income tax (4.95%)",NC:"North Carolina income tax (3.49%)",
        GA:"Georgia income tax (4.99%)",OH:"Ohio income tax (state only, local taxes excluded)",
        WA:"Washington premiums (WA Cares + Paid Leave)",
        CA:"California income tax",NY:"New York State income tax",
        PA:"Pennsylvania income tax (3.07%)",MI:"Michigan income tax (4.25%)",
        AZ:"Arizona income tax (2.5%)"}[state]||"State income tax";
      pairs=[["Gross pay per year",r.gross],["Federal income tax",r.federal],
        [stateLabel,r.stateTax]]
        .concat(state==="CA"?[["California SDI (1.4%, no cap)",r.sdi]]:[])
        .concat((state==="PA"||state==="MI")?[["Local tax (EIT / city / Philadelphia)",r.localTax]]:[])
        .concat(state==="NY"?[["NYC / Yonkers tax",r.cityTax],
          ["NY Paid Family Leave (0.452%, capped)",r.pfl],
          ["NY SDI (optional, max $0.60/week)",r.sdi]]:[])
        .concat([
        ["Social Security (6.2%)",r.socialSecurity],["Medicare (1.45%+)",r.medicare],
        ["Total deductions ("+r.effectiveRate+"% of gross)",r.totalDeductions],
        ["Take-home per year",r.netAnnual],["Take-home per month",r.netMonthly],
        ["Take-home biweekly (26 pays)",r.netBiweekly],["Take-home per week",r.netWeekly],
        ["Take-home per hour (2,080 hrs)",r.netHourly]]);
      math=money(r.gross,cur)+" gross − "+money(r.federal,cur)+" federal − "+money(r.stateTax,cur)
        +" state − "+money(r.socialSecurity,cur)+" Social Security − "+money(r.medicare,cur)
        +" Medicare = "+money(r.netAnnual,cur)
        +" per year. 2027 estimate, standard deduction, no pre-tax deductions or credits; not tax advice.";
    }
    resultBox(out,money(r.netAnnual,cur),"Estimated take-home pay per year ("+money(r.netBiweekly,cur)+" biweekly)",pairs,cur,math);
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}

function initTipsOvertime(root){
  var out=root.querySelector(".result-body");
  function update(){
    var joint=document.getElementById("to-status").value==="mfj";
    var otPremium=num("to-ot-premium");
    var otHours=num("to-ot-hours"),rate=num("to-rate");
    if(otHours>0&&rate>0)otPremium=otHours*0.5*rate;
    var r=calcTipsOvertime(num("to-tips"),otPremium,num("to-magi"),joint,
      parseFloat(document.getElementById("to-marginal").value));
    resultBox(out,money(r.totalDeduction,"USD"),"Estimated deduction (tips + overtime premium)",
      [["Qualified tips deduction (cap $25,000)",r.tipsDeduction],
       ["Qualified overtime premium deduction (cap "+money(r.overtimeCap,"USD")+")",r.overtimeDeduction],
       ["Total deduction",r.totalDeduction],
       ["Estimated federal tax saving at your marginal rate",r.taxSaving]],"USD",
      "Deduction is capped, then reduced by $100 for each full $1,000 of MAGI over "
      +(joint?"$300,000":"$150,000")+". It lowers taxable income for 2025–2028; "
      +"Social Security and Medicare tax still apply. Estimate only, not tax advice.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initBonus(root){
  var out=root.querySelector(".result-body");
  function update(){
    var mode=document.getElementById("bn-mode").value;
    var amount=num("bn-bonus")+num("bn-commission");
    var target=mode==="grossup"?num("bn-target"):0;
    var r=calcBonus(amount,num("bn-ytd"),num("bn-state-rate")/100,target);
    resultBox(out,money(r.net,"USD"),mode==="grossup"?"Net bonus after withholding (gross-up)":"Estimated net bonus / commission",
      [["Gross supplemental pay",r.gross],
       ["Federal withholding (22% flat, 37% over $1M)",r.federal],
       ["Social Security (6.2% to wage base)",r.socialSecurity],
       ["Medicare (1.45% + 0.9% over $200k)",r.medicare],
       ["State withholding (your rate)",r.state],
       ["Total withheld ("+r.effectiveRate+"%)",r.totalWithheld],
       ["Net amount",r.net]],"USD",
      "The 22% is withholding, not a special bonus tax — final tax is at your normal "
      +"rates on your tax return. Estimate only, not tax advice.");
  }
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
function initTwoJobs(root){
  var out=root.querySelector(".result-body");
  function update(){
    var periods=parseInt(document.getElementById("tj-periods").value,10);
    var r=calcTwoJobs(num("tj-job1"),num("tj-job2"),
      document.getElementById("tj-status").value,periods);
    resultBox(out,money(r.perPaycheck,"USD"),"Extra withholding per paycheck (W-4 Step 4(c))",
      [["Higher-paying job (annual taxable wages)",r.higherJob],
       ["Lower-paying job (annual taxable wages)",r.lowerJob],
       ["Annual extra tax (Multiple Jobs Worksheet)",r.annualExtra],
       ["Extra per paycheck (Step 4(c))",r.perPaycheck]],"USD",
      "From the 2027 Form W-4 Multiple Jobs Worksheet table. Enter the per-paycheck "
      +"amount in Step 4(c) of the highest-paying job's W-4. Estimate only; the IRS "
      +"Tax Withholding Estimator is more precise. Not tax advice.");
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
  else if(kind==="take-home")initTakeHome(root);
  else if(kind==="tips-overtime")initTipsOvertime(root);
  else if(kind==="bonus")initBonus(root);
  else if(kind==="two-jobs")initTwoJobs(root);
  addResultActions(root);
});
})();
