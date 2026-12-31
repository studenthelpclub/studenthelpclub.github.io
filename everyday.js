/* SHC Tools — Everyday Tools. Pure functions exported for Node testing; all
   calculation runs locally in the browser. Nothing is sent or stored. */
(function () {
"use strict";
function round2(n){return Math.round((n+Number.EPSILON)*100)/100;}

/* ---------- Percentage ---------- */
function calcPercentage(pct, value, from, to){
  var percentOf = value * pct / 100;
  var change = (from !== 0) ? (to - from) / Math.abs(from) * 100 : NaN;
  var diffBase = (Math.abs(from) + Math.abs(to)) / 2;
  var difference = diffBase !== 0 ? Math.abs(to - from) / diffBase * 100 : NaN;
  var whatPercent = value !== 0 ? pct / value * 100 : NaN; /* pct field reused as part */
  return {percentOf: round2(percentOf), change: round2(change),
          difference: round2(difference), whatPercent: round2(whatPercent),
          increased: round2(value * (1 + pct/100)),
          decreased: round2(value * (1 - pct/100))};
}

/* ---------- EMI / loan ---------- */
function calcEmi(principal, annualRatePct, years){
  var n = Math.round(years * 12), r = annualRatePct / 1200;
  if (!(principal > 0) || !(n > 0)) return null;
  if (years > 100 || annualRatePct < 0 || annualRatePct > 100 || principal > 1e12) return null;
  var emi = r > 0 ? principal * r * Math.pow(1+r, n) / (Math.pow(1+r, n) - 1)
                  : principal / n;
  var balance = principal, totalInterest = 0, yearly = [], yInt = 0, yPrin = 0;
  for (var m = 1; m <= n; m++){
    var interest = balance * r;
    var prin = emi - interest;
    if (m === n){ prin = balance; }
    balance -= prin; totalInterest += interest; yInt += interest; yPrin += prin;
    if (m % 12 === 0 || m === n){
      yearly.push({year: Math.ceil(m/12), principal: round2(yPrin),
                   interest: round2(yInt), balance: round2(Math.max(balance,0))});
      yInt = 0; yPrin = 0;
    }
  }
  return {emi: round2(emi), months: n, totalPayment: round2(emi*n),
          totalInterest: round2(totalInterest), yearly: yearly};
}

/* ---------- Compound interest ---------- */
function calcCompound(principal, monthly, annualRatePct, years, compoundsPerYear){
  if (!(years >= 0) || years > 100 || annualRatePct < -50 || annualRatePct > 100 ||
      principal < 0 || monthly < 0 || principal > 1e12 || monthly > 1e10) return null;
  var r = annualRatePct / 100, k = compoundsPerYear || 12;
  var balance = principal, contributed = principal, rows = [];
  var months = Math.round(years * 12);
  for (var m = 1; m <= months; m++){
    /* monthly contribution at start of month, growth applied monthly at
       the equivalent rate for the chosen compounding frequency */
    balance += monthly; contributed += monthly;
    var monthlyRate = Math.pow(1 + r/k, k/12) - 1;
    balance *= (1 + monthlyRate);
    if (m % 12 === 0 || m === months){
      rows.push({year: Math.ceil(m/12), contributed: round2(contributed),
                 balance: round2(balance),
                 interest: round2(balance - contributed)});
    }
  }
  return {finalBalance: round2(balance), contributed: round2(contributed),
          interest: round2(balance - contributed), rows: rows};
}

/* ---------- Tip ---------- */
function calcTip(bill, tipPct, people, taxPct){
  var tax = bill * (taxPct||0) / 100;
  var tip = bill * tipPct / 100;
  var total = bill + tax + tip;
  people = Math.max(1, Math.round(people||1));
  return {tax: round2(tax), tip: round2(tip), total: round2(total),
          perPerson: round2(total/people), tipPerPerson: round2(tip/people)};
}

/* ---------- Discount ---------- */
function calcDiscount(price, discountPct, salePrice){
  var saved = price * discountPct / 100;
  var result = {salePrice: round2(price - saved), saved: round2(saved),
                originalPrice: NaN, impliedDiscount: NaN};
  if (discountPct > 0 && discountPct < 100 && salePrice > 0)
    result.originalPrice = round2(salePrice / (1 - discountPct/100));
  if (price > 0 && salePrice >= 0)
    result.impliedDiscount = round2((price - salePrice) / price * 100);
  return result;
}

/* ---------- Age ---------- */
function calcAge(birth, on){
  /* birth, on: Date objects (local). Returns exact Y/M/D and next birthday. */
  var y = on.getFullYear() - birth.getFullYear();
  var m = on.getMonth() - birth.getMonth();
  var d = on.getDate() - birth.getDate();
  if (d < 0){
    m -= 1;
    var prevMonthDays = new Date(on.getFullYear(), on.getMonth(), 0).getDate();
    d += prevMonthDays;
  }
  if (m < 0){ y -= 1; m += 12; }
  var totalDays = Math.floor((stripTime(on) - stripTime(birth)) / 86400000);
  var next = new Date(on.getFullYear(), birth.getMonth(), birth.getDate());
  if (stripTime(next) < stripTime(on))
    next = new Date(on.getFullYear()+1, birth.getMonth(), birth.getDate());
  var daysToNext = Math.round((stripTime(next) - stripTime(on)) / 86400000);
  return {years: y, months: m, days: d, totalDays: totalDays,
          totalMonths: y*12 + m, nextBirthday: next, daysToNext: daysToNext,
          turningAge: next.getFullYear() - birth.getFullYear()};
}
function stripTime(dt){ return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime(); }

/* ---------- Date difference ---------- */
function calcDateDiff(start, end, addDays){
  var ms = stripTime(end) - stripTime(start);
  var days = Math.round(ms / 86400000);
  var lo = days >= 0 ? start : end, hi = days >= 0 ? end : start;
  var total = Math.abs(days);
  var business = Math.floor(total/7)*5;
  var cur = new Date(lo.getFullYear(), lo.getMonth(), lo.getDate() + Math.floor(total/7)*7);
  for (var i = 0; i < total % 7; i++){
    cur.setDate(cur.getDate() + 1);
    var dow = cur.getDay();
    if (dow !== 0 && dow !== 6) business++;
  }
  var added = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (addDays||0));
  return {days: days, absDays: total, weeks: Math.floor(total/7),
          extraDays: total % 7, businessDays: business,
          weekendDays: total - business, addedDate: added};
}

/* ---------- Unit converter ---------- */
/* base units: metre, kilogram, litre, metre/second. Temperature special. */
var UNITS = {
  length: {label:"Length", base:"m", units:{
    mm:{name:"Millimetres (mm)", f:0.001}, cm:{name:"Centimetres (cm)", f:0.01},
    m:{name:"Metres (m)", f:1}, km:{name:"Kilometres (km)", f:1000},
    in:{name:"Inches (in)", f:0.0254}, ft:{name:"Feet (ft)", f:0.3048},
    yd:{name:"Yards (yd)", f:0.9144}, mi:{name:"Miles (mi)", f:1609.344}}},
  weight: {label:"Weight", base:"kg", units:{
    g:{name:"Grams (g)", f:0.001}, kg:{name:"Kilograms (kg)", f:1},
    t:{name:"Tonnes (t)", f:1000}, oz:{name:"Ounces (oz)", f:0.028349523125},
    lb:{name:"Pounds (lb)", f:0.45359237}, st:{name:"Stone (st)", f:6.35029318}}},
  volume: {label:"Volume", base:"l", units:{
    ml:{name:"Millilitres (ml)", f:0.001}, l:{name:"Litres (L)", f:1},
    tsp:{name:"Teaspoons (US)", f:0.00492892159375},
    tbsp:{name:"Tablespoons (US)", f:0.01478676478125},
    cup:{name:"Cups (US)", f:0.2365882365},
    floz:{name:"Fluid ounces (US)", f:0.0295735295625},
    gal:{name:"Gallons (US)", f:3.785411784},
    galuk:{name:"Gallons (UK)", f:4.54609}}},
  speed: {label:"Speed", base:"mps", units:{
    mps:{name:"Metres/second (m/s)", f:1}, kmh:{name:"Kilometres/hour (km/h)", f:1/3.6},
    mph:{name:"Miles/hour (mph)", f:0.44704}, kn:{name:"Knots (kn)", f:0.514444444}}},
  temperature: {label:"Temperature", base:"c", units:{
    c:{name:"Celsius (°C)"}, f:{name:"Fahrenheit (°F)"}, k:{name:"Kelvin (K)"}}}
};
function convertUnit(category, value, from, to){
  if (category === "temperature"){
    var c = from === "c" ? value : from === "f" ? (value-32)*5/9 : value-273.15;
    return to === "c" ? c : to === "f" ? c*9/5+32 : c+273.15;
  }
  var u = UNITS[category].units;
  return value * u[from].f / u[to].f;
}

/* ---------- Password generator ---------- */
function generatePassword(length, opts, randBytes){
  var sets = [];
  if (opts.lower) sets.push("abcdefghijkmnopqrstuvwxyz");
  if (opts.upper) sets.push("ABCDEFGHJKLMNPQRSTUVWXYZ");
  if (opts.digits) sets.push("23456789");
  if (opts.symbols) sets.push("!@#$%^&*()-_=+[]{}<>?");
  if (!sets.length) return "";
  length = Math.max(4, Math.min(128, Math.round(length)||16));
  var all = sets.join("");
  function pick(str){
    /* rejection sampling to avoid modulo bias */
    var limit = Math.floor(256 / str.length) * str.length, b;
    do { b = randBytes(1)[0]; } while (b >= limit);
    return str[b % str.length];
  }
  var chars = sets.map(pick); /* guarantee one from each chosen set */
  while (chars.length < length) chars.push(pick(all));
  for (var i = chars.length - 1; i > 0; i--){ /* Fisher–Yates shuffle */
    var j = Math.floor(randBytes(1)[0] / 256 * (i+1));
    var t = chars[i]; chars[i] = chars[j]; chars[j] = t;
  }
  return chars.slice(0, length).join("");
}
function passwordEntropyBits(length, poolSize){
  return Math.round(length * Math.log2(poolSize));
}

/* ---------- Word counter ---------- */
function countWords(text){
  var trimmed = text.trim();
  var words = trimmed ? trimmed.split(/\s+/).length : 0;
  var sentences = (text.match(/[.!?]+(?=\s|$)/g) || []).length;
  var paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter(function(p){return p.trim();}).length : 0;
  return {words: words, characters: text.length,
          charactersNoSpaces: text.replace(/\s/g,"").length,
          sentences: sentences, paragraphs: paragraphs,
          readingMinutes: words ? Math.max(1, Math.round(words/200)) : 0,
          speakingMinutes: words ? Math.max(1, Math.round(words/130)) : 0};
}

/* ---------- Time zone converter ---------- */
/* Offset (minutes east of UTC) of a zone at a given instant, via Intl. */
function zoneOffsetMinutes(timeZone, date){
  var parts = new Intl.DateTimeFormat("en-US", {timeZone: timeZone,
    year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23"})
    .formatToParts(date);
  var p = {};
  parts.forEach(function(x){ p[x.type] = parseInt(x.value, 10); });
  var asUTC = Date.UTC(p.year, p.month-1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUTC - date.getTime()) / 60000);
}
/* Interpret a wall-clock time in `timeZone` and return the UTC instant. */
function zonedTimeToUtc(y, mo, d, h, mi, timeZone){
  var guess = Date.UTC(y, mo-1, d, h, mi);
  var off1 = zoneOffsetMinutes(timeZone, new Date(guess));
  var utc = guess - off1*60000;
  var off2 = zoneOffsetMinutes(timeZone, new Date(utc));
  if (off2 !== off1) utc = guess - off2*60000; /* DST transition edge */
  return new Date(utc);
}
function formatInZone(date, timeZone){
  return new Intl.DateTimeFormat("en-GB", {timeZone: timeZone,
    weekday:"short", day:"numeric", month:"short", year:"numeric",
    hour:"numeric", minute:"2-digit", hour12:true}).format(date);
}

/* ================= QR code encoder (byte mode, EC level M, v1–10) =======
   Implemented from the QR specification (ISO/IEC 18004): Reed–Solomon over
   GF(256), block interleaving, mask evaluation by penalty rules.          */
var QR_ECC_PER_BLOCK_M = [0,10,16,26,18,24,16,18,22,22,26];
var QR_NUM_BLOCKS_M    = [0,1,1,1,2,2,4,4,4,5,5];
var QR_ALIGN = [null,[],[6,18],[6,22],[6,26],[6,30],[6,34],
                [6,22,38],[6,24,42],[6,26,46],[6,28,50]];

function qrRawDataModules(ver){
  var result = (16*ver + 128) * ver + 64;
  if (ver >= 2){
    var numAlign = Math.floor(ver/7) + 2;
    result -= (25*numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}
function qrDataCodewords(ver){
  return Math.floor(qrRawDataModules(ver)/8)
       - QR_ECC_PER_BLOCK_M[ver] * QR_NUM_BLOCKS_M[ver];
}
function qrCapacityBytes(ver){
  var bits = qrDataCodewords(ver) * 8;
  return Math.floor((bits - 4 - (ver <= 9 ? 8 : 16)) / 8);
}
var GF_EXP = [], GF_LOG = [];
(function(){ var x = 1;
  for (var i = 0; i < 255; i++){ GF_EXP[i] = x; GF_LOG[x] = i;
    x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j-255];
})();
function gfMul(a, b){ return (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0; }
function rsDivisor(degree){
  var result = new Array(degree).fill(0); result[degree-1] = 1;
  var root = 1;
  for (var i = 0; i < degree; i++){
    for (var j = 0; j < result.length; j++){
      result[j] = gfMul(result[j], root);
      if (j+1 < result.length) result[j] ^= result[j+1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
function rsRemainder(data, divisor){
  var result = new Array(divisor.length).fill(0);
  data.forEach(function(b){
    var factor = b ^ result.shift(); result.push(0);
    divisor.forEach(function(coef, i){ result[i] ^= gfMul(coef, factor); });
  });
  return result;
}
function qrEncodeBytes(bytes){
  var ver = 0;
  for (var v = 1; v <= 10; v++) if (bytes.length <= qrCapacityBytes(v)){ ver = v; break; }
  if (!ver) return null;
  /* bit stream: mode 0100, length, data, terminator, pad */
  var bits = [];
  function pushBits(val, len){ for (var i = len-1; i >= 0; i--) bits.push((val>>>i)&1); }
  pushBits(0x4, 4); pushBits(bytes.length, ver <= 9 ? 8 : 16);
  bytes.forEach(function(b){ pushBits(b, 8); });
  var capacity = qrDataCodewords(ver) * 8;
  pushBits(0, Math.min(4, capacity - bits.length));
  pushBits(0, (8 - bits.length % 8) % 8);
  for (var pad = 0xEC; bits.length < capacity; pad ^= 0xEC ^ 0x11) pushBits(pad, 8);
  var data = [];
  for (var i = 0; i < bits.length; i += 8){
    var byte = 0; for (var j = 0; j < 8; j++) byte = (byte<<1) | bits[i+j];
    data.push(byte);
  }
  /* split into blocks, ECC, interleave */
  var numBlocks = QR_NUM_BLOCKS_M[ver], eccLen = QR_ECC_PER_BLOCK_M[ver];
  var totalCodewords = Math.floor(qrRawDataModules(ver)/8);
  var shortBlockLen = Math.floor(totalCodewords / numBlocks);
  var longBlocks = totalCodewords % numBlocks;
  var divisor = rsDivisor(eccLen), blocks = [], k = 0;
  for (var b = 0; b < numBlocks; b++){
    var datLen = shortBlockLen - eccLen + (b >= numBlocks - longBlocks ? 1 : 0);
    var block = data.slice(k, k + datLen); k += datLen;
    blocks.push({data: block, ecc: rsRemainder(block, divisor)});
  }
  var result = [];
  var maxData = Math.max.apply(null, blocks.map(function(x){return x.data.length;}));
  for (i = 0; i < maxData; i++)
    blocks.forEach(function(bl){ if (i < bl.data.length) result.push(bl.data[i]); });
  for (i = 0; i < eccLen; i++)
    blocks.forEach(function(bl){ result.push(bl.ecc[i]); });
  return {version: ver, codewords: result};
}
function qrMatrix(text){
  var bytes = Array.from(new TextEncoder().encode(text));
  var enc = qrEncodeBytes(bytes);
  if (!enc) return null;
  var ver = enc.version, size = ver*4 + 17;
  var mod = [], fn = [];
  for (var y = 0; y < size; y++){ mod.push(new Array(size).fill(false));
                                 fn.push(new Array(size).fill(false)); }
  function setFn(x, y, dark){ if (x>=0 && x<size && y>=0 && y<size){ mod[y][x]=dark; fn[y][x]=true; } }
  /* timing */
  for (var i = 0; i < size; i++){ setFn(6, i, i%2===0); setFn(i, 6, i%2===0); }
  /* finder patterns */
  function finder(cx, cy){
    for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++){
      var dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFn(cx+dx, cy+dy, dist !== 2 && dist !== 4);
    }
  }
  finder(3,3); finder(size-4,3); finder(3,size-4);
  /* alignment patterns */
  var align = QR_ALIGN[ver];
  align.forEach(function(cy, iy){ align.forEach(function(cx, ix){
    /* skip only the three finder corners; edge centres sit on timing lines */
    var last = align.length - 1;
    if ((ix === 0 && iy === 0) || (ix === 0 && iy === last) ||
        (ix === last && iy === 0)) return;
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
      setFn(cx+dx, cy+dy, Math.max(Math.abs(dx),Math.abs(dy)) !== 1);
  });});
  /* reserve format info + dark module */
  for (i = 0; i < 9; i++){ setFn(8, i, true); setFn(i, 8, true); }
  for (i = 0; i < 8; i++){ setFn(size-1-i, 8, true); setFn(8, size-1-i, true); }
  setFn(8, size-8, true);
  /* version info */
  if (ver >= 7){
    var rem = ver;
    for (i = 0; i < 12; i++) rem = (rem<<1) ^ ((rem>>>11) * 0x1f25);
    var vbits = ver<<12 | rem;
    for (i = 0; i < 18; i++){
      var bit = ((vbits>>>i)&1) !== 0;
      setFn(size-11 + i%3, Math.floor(i/3), bit);
      setFn(Math.floor(i/3), size-11 + i%3, bit);
    }
  }
  /* data placement (zigzag), trying each mask, keep lowest penalty */
  var dataBits = [];
  enc.codewords.forEach(function(b){ for (var j = 7; j >= 0; j--) dataBits.push((b>>>j)&1); });
  function drawData(mask){
    var m = mod.map(function(row){ return row.slice(); });
    var idx = 0;
    for (var right = size-1; right >= 1; right -= 2){
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++){
        for (var j = 0; j < 2; j++){
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var yy = upward ? size-1-vert : vert;
          if (!fn[yy][x]){
            var bit = idx < dataBits.length ? dataBits[idx] === 1 : false;
            idx++;
            if (maskBit(mask, x, yy)) bit = !bit;
            m[yy][x] = bit;
          }
        }
      }
    }
    drawFormat(m, mask);
    return m;
  }
  function maskBit(mask, x, y){
    switch (mask){
      case 0: return (x+y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x+y) % 3 === 0;
      case 4: return (Math.floor(y/2) + Math.floor(x/3)) % 2 === 0;
      case 5: return (x*y)%2 + (x*y)%3 === 0;
      case 6: return ((x*y)%2 + (x*y)%3) % 2 === 0;
      case 7: return ((x+y)%2 + (x*y)%3) % 2 === 0;
    }
  }
  function drawFormat(m, mask){
    var data = 0x0 << 3 | mask; /* EC level M indicator bits = 00 */
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem<<1) ^ ((rem>>>9) * 0x537);
    var bits = (data<<10 | rem) ^ 0x5412;
    function get(i){ return ((bits>>>i)&1) !== 0; }
    for (i = 0; i <= 5; i++) m[i][8] = get(i);
    m[7][8] = get(6); m[8][8] = get(7); m[8][7] = get(8);
    for (i = 9; i < 15; i++) m[8][14-i] = get(i);
    for (i = 0; i < 8; i++) m[8][size-1-i] = get(i);
    for (i = 8; i < 15; i++) m[size-15+i][8] = get(i);
    m[size-8][8] = true;
  }
  function penalty(m){
    var score = 0, x, y, run, color;
    for (y = 0; y < size; y++){ /* rule 1 rows */
      run = 1; color = m[y][0];
      for (x = 1; x < size; x++){
        if (m[y][x] === color) run++;
        else { if (run >= 5) score += run - 2; run = 1; color = m[y][x]; }
      }
      if (run >= 5) score += run - 2;
    }
    for (x = 0; x < size; x++){ /* rule 1 cols */
      run = 1; color = m[0][x];
      for (y = 1; y < size; y++){
        if (m[y][x] === color) run++;
        else { if (run >= 5) score += run - 2; run = 1; color = m[y][x]; }
      }
      if (run >= 5) score += run - 2;
    }
    for (y = 0; y < size-1; y++) for (x = 0; x < size-1; x++) /* rule 2 */
      if (m[y][x] === m[y][x+1] && m[y][x] === m[y+1][x] && m[y][x] === m[y+1][x+1])
        score += 3;
    var pat1 = [1,0,1,1,1,0,1,0,0,0,0], pat2 = [0,0,0,0,1,0,1,1,1,0,1];
    function matchPat(arr){ return pat1.every(function(v,i){return arr[i]===!!v;}) ||
                                   pat2.every(function(v,i){return arr[i]===!!v;}); }
    for (y = 0; y < size; y++) for (x = 0; x + 11 <= size; x++){
      if (matchPat(m[y].slice(x, x+11))) score += 40;
      var col = []; for (var i2 = 0; i2 < 11; i2++) col.push(m[x+i2][y]);
      if (matchPat(col)) score += 40;
    }
    var dark = 0;
    m.forEach(function(row){ row.forEach(function(c){ if (c) dark++; }); });
    var percent = dark * 100 / (size*size);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  }
  var best = null, bestScore = Infinity, bestMask = 0;
  for (var mask = 0; mask < 8; mask++){
    var cand = drawData(mask), s = penalty(cand);
    if (s < bestScore){ bestScore = s; best = cand; bestMask = mask; }
  }
  return {version: ver, size: size, mask: bestMask, modules: best};
}

/* ================= DOM wiring ================= */
function fmt(n, dec){
  if (n == null || !isFinite(n)) return "—";
  return Number(n).toLocaleString("en-US",
    {minimumFractionDigits: dec==null?2:dec, maximumFractionDigits: dec==null?2:dec});
}
function num(id){ var el = document.getElementById(id);
  return el ? parseFloat(el.value) : NaN; }
function val(id){ var el = document.getElementById(id); return el ? el.value : ""; }
function setResult(root, html){
  var body = root.querySelector(".result-body"); if (body) body.innerHTML = html;
}
function table(rows){
  return "<table><tbody>" + rows.map(function(r){
    return "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td></tr>"; }).join("") +
    "</tbody></table>";
}
var CURRENCIES = {USD:"$", CAD:"$", INR:"₹", EUR:"€", GBP:"£"};

var HANDLERS = {
  percentage: function(root){
    var r = calcPercentage(num("pc-pct"), num("pc-value"), num("pc-from"), num("pc-to"));
    setResult(root,
      "<p class=\"big\">" + fmt(r.percentOf) + "</p>" +
      table([[fmt(num("pc-pct"),0)+"% of "+fmt(num("pc-value")), fmt(r.percentOf)],
             [fmt(num("pc-value"))+" increased by "+fmt(num("pc-pct"),0)+"%", fmt(r.increased)],
             [fmt(num("pc-value"))+" decreased by "+fmt(num("pc-pct"),0)+"%", fmt(r.decreased)],
             ["Change from "+fmt(num("pc-from"))+" to "+fmt(num("pc-to")), fmt(r.change)+"%"],
             ["Percentage difference", fmt(r.difference)+"%"]]) +
      "<p class=\"math\">Percent of: " + fmt(num("pc-value")) + " × " + fmt(num("pc-pct"),0) +
      " ÷ 100 = " + fmt(r.percentOf) + ". Change: (" + fmt(num("pc-to")) + " − " +
      fmt(num("pc-from")) + ") ÷ " + fmt(num("pc-from")) + " × 100 = " + fmt(r.change) + "%.</p>");
  },
  emi: function(root){
    var sym = CURRENCIES[val("emi-currency")] || "$";
    var r = calcEmi(num("emi-principal"), num("emi-rate"), num("emi-years"));
    if (!r){ setResult(root, "<p>Enter a loan amount and term above (term up to 100 years, rate 0–100%).</p>"); return; }
    var rows = r.yearly.map(function(y){
      return "<tr><td>" + y.year + "</td><td>" + sym + fmt(y.principal,0) +
             "</td><td>" + sym + fmt(y.interest,0) + "</td><td>" + sym +
             fmt(y.balance,0) + "</td></tr>"; }).join("");
    setResult(root,
      "<p class=\"big\">" + sym + fmt(r.emi) + " <small>/ month</small></p>" +
      table([["Loan amount", sym+fmt(num("emi-principal"))],
             ["Total interest", sym+fmt(r.totalInterest)],
             ["Total you repay", sym+fmt(r.totalPayment)],
             ["Payments", r.months + " monthly"]]) +
      "<h3>Year-by-year summary</h3><div class=\"table-wrap\"><table class=\"law-table\">" +
      "<thead><tr><th>Year</th><th>Principal paid</th><th>Interest paid</th>" +
      "<th>Balance left</th></tr></thead><tbody>" + rows + "</tbody></table></div>");
  },
  compound: function(root){
    var sym = CURRENCIES[val("ci-currency")] || "$";
    var r = calcCompound(num("ci-principal")||0, num("ci-monthly")||0,
                         num("ci-rate")||0, num("ci-years")||0,
                         parseInt(val("ci-freq"),10)||12);
    if (!r){ setResult(root, "<p>Enter amounts above (up to 100 years, rate −50% to 100%).</p>"); return; }
    var rows = r.rows.map(function(x){
      return "<tr><td>" + x.year + "</td><td>" + sym + fmt(x.contributed,0) +
             "</td><td>" + sym + fmt(x.interest,0) + "</td><td>" + sym +
             fmt(x.balance,0) + "</td></tr>"; }).join("");
    setResult(root,
      "<p class=\"big\">" + sym + fmt(r.finalBalance) + "</p>" +
      table([["You put in", sym+fmt(r.contributed)],
             ["Interest earned", sym+fmt(r.interest)]]) +
      "<h3>Growth by year</h3><div class=\"table-wrap\"><table class=\"law-table\">" +
      "<thead><tr><th>Year</th><th>Paid in</th><th>Interest</th><th>Balance</th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table></div>");
  },
  tip: function(root){
    var sym = CURRENCIES[val("tip-currency")] || "$";
    var r = calcTip(num("tip-bill")||0, num("tip-pct")||0,
                    num("tip-people")||1, num("tip-tax")||0);
    setResult(root,
      "<p class=\"big\">" + sym + fmt(r.perPerson) + " <small>per person</small></p>" +
      table([["Tip", sym+fmt(r.tip)], ["Tax", sym+fmt(r.tax)],
             ["Total bill", sym+fmt(r.total)],
             ["Tip per person", sym+fmt(r.tipPerPerson)]]));
  },
  discount: function(root){
    var sym = CURRENCIES[val("dc-currency")] || "$";
    var r = calcDiscount(num("dc-price")||0, num("dc-pct")||0, num("dc-sale"));
    setResult(root,
      "<p class=\"big\">" + sym + fmt(r.salePrice) + "</p>" +
      table([["You save", sym+fmt(r.saved)],
             ["Original price (if sale price is " + sym + fmt(num("dc-sale")) + ")",
              isNaN(r.originalPrice) ? "—" : sym+fmt(r.originalPrice)],
             ["Discount implied by that sale price",
              isNaN(r.impliedDiscount) ? "—" : fmt(r.impliedDiscount)+"%"]]) +
      "<p class=\"math\">Sale price = " + sym + fmt(num("dc-price")) + " × (1 − " +
      fmt(num("dc-pct"),0) + "%) = " + sym + fmt(r.salePrice) + ".</p>");
  },
  age: function(root){
    var b = val("age-birth"), o = val("age-on");
    if (!b){ setResult(root, "<p>Pick your date of birth.</p>"); return; }
    var birth = parseDateInput(b), on = o ? parseDateInput(o) : new Date();
    if (birth > on){ setResult(root, "<p>Date of birth is after the “age on” date.</p>"); return; }
    var r = calcAge(birth, on);
    setResult(root,
      "<p class=\"big\">" + r.years + " years, " + r.months + " months, " + r.days + " days</p>" +
      table([["Total days lived", fmt(r.totalDays,0)],
             ["Total months", fmt(r.totalMonths,0)],
             ["Next birthday", r.nextBirthday.toLocaleDateString("en-GB",
                {weekday:"long", day:"numeric", month:"long", year:"numeric"})],
             ["Days until you turn " + r.turningAge, fmt(r.daysToNext,0)]]));
  },
  datediff: function(root){
    var s = val("dd-start"), e = val("dd-end");
    if (!s || !e){ setResult(root, "<p>Pick both dates.</p>"); return; }
    var r = calcDateDiff(parseDateInput(s), parseDateInput(e), num("dd-add")||0);
    setResult(root,
      "<p class=\"big\">" + fmt(r.absDays,0) + " days</p>" +
      table([["Weeks + days", r.weeks + " weeks, " + r.extraDays + " days"],
             ["Business days (Mon–Fri)", fmt(r.businessDays,0)],
             ["Weekend days", fmt(r.weekendDays,0)],
             ["Start date " + ((num("dd-add")||0) >= 0 ? "plus " : "minus ") +
              fmt(Math.abs(num("dd-add")||0),0) + " days",
              r.addedDate.toLocaleDateString("en-GB",
                {weekday:"long", day:"numeric", month:"long", year:"numeric"})]]));
  },
  unit: function(root){
    var cat = val("uc-cat"), from = val("uc-from"), to = val("uc-to");
    var v = num("uc-value");
    if (isNaN(v) || !from || !to){ setResult(root, "<p>Enter a value.</p>"); return; }
    var out = convertUnit(cat, v, from, to);
    var units = UNITS[cat].units;
    var rows = Object.keys(units).map(function(k){
      return [units[k].name, fmt(convertUnit(cat, v, from, k), 4)]; });
    setResult(root,
      "<p class=\"big\">" + fmt(out, 4) + " " + to + "</p>" +
      "<p class=\"math\">" + fmt(v,4) + " " + from + " = " + fmt(out,4) + " " + to + "</p>" +
      table(rows));
  },
  password: function(root){
    var opts = {lower: document.getElementById("pw-lower").checked,
                upper: document.getElementById("pw-upper").checked,
                digits: document.getElementById("pw-digits").checked,
                symbols: document.getElementById("pw-symbols").checked};
    var len = num("pw-length") || 16;
    var pw = generatePassword(len, opts, function(n){
      var a = new Uint8Array(n); crypto.getRandomValues(a); return a; });
    var pool = (opts.lower?25:0)+(opts.upper?24:0)+(opts.digits?8:0)+(opts.symbols?21:0);
    var bits = pw ? passwordEntropyBits(pw.length, pool) : 0;
    var strength = bits >= 100 ? "Very strong" : bits >= 80 ? "Strong" :
                   bits >= 60 ? "Good" : bits >= 40 ? "Weak" : "Very weak";
    setResult(root, pw ?
      "<p class=\"big\" style=\"font-size:1.25rem;word-break:break-all\">" +
      escapeHtml(pw) + "</p>" +
      table([["Length", pw.length + " characters"],
             ["Strength", strength + " (~" + bits + " bits of entropy)"]]) +
      "<div class=\"result-actions\"><button class=\"button\" type=\"button\" " +
      "id=\"pw-copy\">Copy password</button>" +
      "<button class=\"button secondary\" type=\"button\" id=\"pw-again\">Generate another</button></div>" +
      "<p class=\"muted\">Generated in your browser with crypto.getRandomValues. " +
      "It is never sent to us or stored anywhere.</p>"
      : "<p>Tick at least one character type.</p>");
    var copy = document.getElementById("pw-copy");
    if (copy) copy.addEventListener("click", function(){
      if (navigator.clipboard) navigator.clipboard.writeText(pw);
      copy.textContent = "Copied ✓";
    });
    var again = document.getElementById("pw-again");
    if (again) again.addEventListener("click", function(){ HANDLERS.password(root); });
  },
  qr: function(root){
    var text = val("qr-text").trim();
    var box = document.getElementById("qr-output");
    if (!text){ setResult(root, "<p>Type a link or text to make a QR code.</p>");
                 if (box) box.innerHTML = ""; return; }
    var qr = qrMatrix(text);
    if (!qr){ setResult(root, "<p>That text is too long for this generator " +
      "(about 210 characters max). Shorten the link and try again.</p>");
      if (box) box.innerHTML = ""; return; }
    var quiet = 4, scale = 8, dim = (qr.size + quiet*2) * scale;
    var rects = "";
    qr.modules.forEach(function(row, y){ row.forEach(function(dark, x){
      if (dark) rects += "<rect x=\"" + (x+quiet)*scale + "\" y=\"" + (y+quiet)*scale +
                         "\" width=\"" + scale + "\" height=\"" + scale + "\"/>";
    });});
    var svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + dim +
      "\" height=\"" + dim + "\" viewBox=\"0 0 " + dim + " " + dim +
      "\" role=\"img\" aria-label=\"QR code for your text\">" +
      "<rect width=\"" + dim + "\" height=\"" + dim + "\" fill=\"#ffffff\"/>" +
      "<g fill=\"#000000\">" + rects + "</g></svg>";
    if (box) box.innerHTML = svg;
    setResult(root,
      "<p>QR code ready — point a phone camera at it to test.</p>" +
      table([["Content", escapeHtml(text.length > 60 ? text.slice(0,60)+"…" : text)],
             ["Size", qr.size + " × " + qr.size + " modules (version " + qr.version + ")"]]) +
      "<div class=\"result-actions\"><button class=\"button\" type=\"button\" " +
      "id=\"qr-download\">Download SVG</button></div>" +
      "<p class=\"muted\">Made entirely in your browser — your text is never uploaded.</p>");
    var dl = document.getElementById("qr-download");
    if (dl) dl.addEventListener("click", function(){
      var blob = new Blob([svg], {type: "image/svg+xml"});
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "qr-code.svg";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000);
    });
  },
  wordcount: function(root){
    var r = countWords(val("wc-text"));
    setResult(root,
      "<p class=\"big\">" + fmt(r.words,0) + " words</p>" +
      table([["Characters (with spaces)", fmt(r.characters,0)],
             ["Characters (no spaces)", fmt(r.charactersNoSpaces,0)],
             ["Sentences", fmt(r.sentences,0)],
             ["Paragraphs", fmt(r.paragraphs,0)],
             ["Reading time", r.readingMinutes + " min"],
             ["Speaking time", r.speakingMinutes + " min"]]));
  },
  timezone: function(root){
    var date = val("tz-date"), time = val("tz-time") || "12:00";
    var from = val("tz-from"), to = val("tz-to");
    if (!date){ setResult(root, "<p>Pick a date and time.</p>"); return; }
    var dp = date.split("-").map(Number), tp = time.split(":").map(Number);
    var instant = zonedTimeToUtc(dp[0], dp[1], dp[2], tp[0], tp[1]||0, from);
    var diffMin = zoneOffsetMinutes(to, instant) - zoneOffsetMinutes(from, instant);
    var sign = diffMin >= 0 ? "ahead of" : "behind";
    var absH = Math.floor(Math.abs(diffMin)/60), absM = Math.abs(diffMin)%60;
    setResult(root,
      "<p class=\"big\" style=\"font-size:1.4rem\">" + formatInZone(instant, to) + "</p>" +
      table([["You entered", formatInZone(instant, from) + " (" + from + ")"],
             ["Converted", formatInZone(instant, to) + " (" + to + ")"],
             ["Difference", absH + "h" + (absM ? " " + absM + "m" : "") + " " + sign +
              " the first zone on this date"]]) +
      "<p class=\"muted\">Daylight saving is handled automatically for the date you pick.</p>");
  }
};
function parseDateInput(s){
  var p = s.split("-").map(Number);
  return new Date(p[0], p[1]-1, p[2]);
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; });
}

function initUnitConverter(root){
  var catSel = document.getElementById("uc-cat");
  function fill(){
    var units = UNITS[catSel.value].units;
    ["uc-from","uc-to"].forEach(function(id, idx){
      var sel = document.getElementById(id), prev = sel.value;
      sel.innerHTML = Object.keys(units).map(function(k){
        return "<option value=\"" + k + "\">" + units[k].name + "</option>"; }).join("");
      sel.value = units[prev] ? prev : Object.keys(units)[idx === 0 ? 0 : 1] ||
                  Object.keys(units)[0];
    });
  }
  catSel.addEventListener("change", function(){ fill(); HANDLERS.unit(root); });
  fill();
  /* sensible defaults: 1 km -> miles */
  document.getElementById("uc-from").value = "km";
  document.getElementById("uc-to").value = "mi";
}

if (typeof document !== "undefined"){
  document.querySelectorAll("[data-everyday]").forEach(function(root){
    var kind = root.getAttribute("data-everyday");
    if (kind === "unit") initUnitConverter(root);
    if (kind === "age"){
      var on = document.getElementById("age-on");
      if (on && !on.value) on.value = new Date().toISOString().slice(0,10);
    }
    if (kind === "timezone"){
      var d = document.getElementById("tz-date");
      if (d && !d.value) d.value = new Date().toISOString().slice(0,10);
    }
    function run(){ HANDLERS[kind](root); }
    root.querySelectorAll("input, select, textarea").forEach(function(el){
      el.addEventListener("input", run); el.addEventListener("change", run);
    });
    run();
  });
}

if (typeof module !== "undefined" && module.exports){
  module.exports = {calcPercentage, calcEmi, calcCompound, calcTip,
    calcDiscount, calcAge, calcDateDiff, convertUnit, UNITS,
    generatePassword, passwordEntropyBits, countWords,
    zoneOffsetMinutes, zonedTimeToUtc, qrMatrix, qrCapacityBytes};
}
})();
