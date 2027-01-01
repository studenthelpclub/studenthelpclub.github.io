'use strict';
/* SHC Tools common text/dev tools — pure functions + DOM wiring. */
function caseConvert(text, mode){
  text = String(text == null ? '' : text);
  var words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  switch(mode){
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'title': return text.toLowerCase().replace(/(^|[^a-zA-Z'])([a-z])/g, function(m,p,c){return p+c.toUpperCase();});
    case 'sentence': return text.toLowerCase().replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, function(m){return m.toUpperCase();});
    case 'capitalize': return text.toLowerCase().replace(/(^|\s)([a-z])/g, function(m,p,c){return p+c.toUpperCase();});
    case 'camel': return words.map(function(w,i){return i===0?w:w[0].toUpperCase()+w.slice(1);}).join('');
    case 'pascal': return words.map(function(w){return w[0].toUpperCase()+w.slice(1);}).join('');
    case 'snake': return words.join('_');
    case 'kebab': return words.join('-');
    case 'constant': return words.join('_').toUpperCase();
    case 'alternating': return text.split('').map(function(c,i){return i%2?c.toUpperCase():c.toLowerCase();}).join('');
    case 'inverse': return text.split('').map(function(c){return c===c.toUpperCase()?c.toLowerCase():c.toUpperCase();}).join('');
    default: throw new Error('Unknown case mode: '+mode);
  }
}
function dedupeLines(text, opts){
  opts = opts || {};
  var lines = String(text == null ? '' : text).split(/\r\n|\r|\n/);
  var seen = {}, out = [], removed = 0;
  lines.forEach(function(line){
    var key = opts.caseInsensitive ? line.toLowerCase() : line;
    if(opts.trim) key = key.trim();
    if(opts.removeEmpty && line.trim() === ''){ removed++; return; }
    if(Object.prototype.hasOwnProperty.call(seen, key)){ removed++; return; }
    seen[key] = 1; out.push(opts.trim ? line.trim() : line);
  });
  if(opts.sort) out.sort(function(a,b){return a.localeCompare(b);});
  return { text: out.join('\n'), kept: out.length, removed: removed, total: lines.length };
}
function wordFrequency(text, limit){
  var words = String(text == null ? '' : text).toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
  var counts = {};
  words.forEach(function(w){ counts[w] = (counts[w]||0)+1; });
  var rows = Object.keys(counts).map(function(w){return {word:w, count:counts[w]};})
    .sort(function(a,b){return b.count-a.count || a.word.localeCompare(b.word);});
  return { total: words.length, unique: rows.length, rows: limit ? rows.slice(0, limit) : rows };
}
function jsonFormat(text, indent){
  var value = JSON.parse(String(text)); /* throws SyntaxError with message */
  return JSON.stringify(value, null, indent === 0 ? 0 : (indent || 2));
}
function base64Encode(text){
  text = String(text == null ? '' : text);
  if(typeof Buffer !== 'undefined') return Buffer.from(text, 'utf8').toString('base64');
  var bytes = new TextEncoder().encode(text), bin = '';
  bytes.forEach(function(b){ bin += String.fromCharCode(b); });
  return btoa(bin);
}
function base64Decode(text){
  var clean = String(text == null ? '' : text).replace(/\s+/g, '');
  if(clean === '') return '';
  if(!/^[A-Za-z0-9+/=_-]+$/.test(clean)) throw new Error('Not valid Base64: it contains characters outside A-Z, a-z, 0-9, +, / and =.');
  clean = clean.replace(/-/g,'+').replace(/_/g,'/');
  while(clean.length % 4) clean += '=';
  if(typeof Buffer !== 'undefined'){
    var buf = Buffer.from(clean, 'base64');
    if(buf.toString('base64').replace(/=+$/,'') !== clean.replace(/=+$/,'')) throw new Error('Not valid Base64 data.');
    return buf.toString('utf8');
  }
  var bin = atob(clean), bytes = new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', {fatal:false}).decode(bytes);
}
function urlEncode(text, component){
  return component === false ? encodeURI(String(text)) : encodeURIComponent(String(text));
}
function urlDecode(text){
  return decodeURIComponent(String(text).replace(/\+/g, ' ')); /* throws URIError on bad % */
}
var LOREM = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum').split(' ');
function loremIpsum(paragraphs, sentencesPer, startWithLorem, rand){
  paragraphs = Math.max(1, Math.min(100, Math.floor(paragraphs) || 1));
  sentencesPer = Math.max(1, Math.min(50, Math.floor(sentencesPer) || 5));
  rand = rand || Math.random;
  var out = [];
  for(var p=0;p<paragraphs;p++){
    var sents = [];
    for(var s=0;s<sentencesPer;s++){
      var n = 5 + Math.floor(rand()*10), words = [];
      for(var i=0;i<n;i++) words.push(LOREM[Math.floor(rand()*LOREM.length)]);
      var sent = words.join(' ');
      sents.push(sent[0].toUpperCase()+sent.slice(1)+'.');
    }
    out.push(sents.join(' '));
  }
  var text = out.join('\n\n');
  if(startWithLorem) text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' + text;
  return text;
}
function randomInts(min, max, count, unique, randInt){
  min = Math.ceil(Number(min)); max = Math.floor(Number(max)); count = Math.floor(Number(count));
  if(!isFinite(min) || !isFinite(max)) throw new Error('Enter whole numbers for the range.');
  if(max < min) throw new Error('The maximum must be greater than or equal to the minimum.');
  if(!isFinite(count) || count < 1) throw new Error('Count must be at least 1.');
  if(count > 10000) throw new Error('Count is limited to 10,000 numbers at a time.');
  var span = max - min + 1;
  if(unique && count > span) throw new Error('Cannot pick '+count+' unique numbers from a range of only '+span+'.');
  randInt = randInt || function(n){
    if(typeof crypto !== 'undefined' && crypto.getRandomValues){
      var limit = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
      do { crypto.getRandomValues(a); } while(a[0] >= limit);
      return a[0] % n;
    }
    return Math.floor(Math.random()*n);
  };
  var out = [], seen = {};
  while(out.length < count){
    var v = min + randInt(span);
    if(unique){ if(seen[v]) continue; seen[v] = 1; }
    out.push(v);
  }
  return out;
}
/* Safe scientific expression evaluator (no eval). */
function evaluateExpression(src, deg){
  var s = String(src == null ? '' : src).replace(/,/g,'').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/π/g,'pi').trim();
  if(!s) throw new Error('Enter an expression, for example 2*(3+4)^2.');
  if(s.length > 500) throw new Error('Expression is too long (500 characters max).');
  var pos = 0;
  var FUNCS = {sin:1,cos:1,tan:1,asin:1,acos:1,atan:1,log:1,ln:1,sqrt:1,abs:1,exp:1,floor:1,ceil:1,round:1};
  function peek(){ return s[pos]; }
  function skip(){ while(s[pos] === ' ') pos++; }
  function parseExpr(){
    var v = parseTerm();
    for(;;){ skip(); var c = peek();
      if(c === '+'){ pos++; v += parseTerm(); }
      else if(c === '-'){ pos++; v -= parseTerm(); }
      else return v; }
  }
  function parseTerm(){
    var v = parseFactor();
    for(;;){ skip(); var c = peek();
      if(c === '*'){ pos++; v *= parseFactor(); }
      else if(c === '/'){ pos++; var d = parseFactor(); if(d === 0) throw new Error('Division by zero.'); v /= d; }
      else if(c === '%'){ pos++; var m = parseFactor(); if(m === 0) throw new Error('Modulo by zero.'); v %= m; }
      else if(c === '(' || /[a-zA-Z]/.test(c || '')){ v *= parseFactor(); } /* implicit multiplication */
      else return v; }
  }
  function parseFactor(){
    var v = parseUnary();
    skip();
    if(peek() === '^'){ pos++; v = Math.pow(v, parseFactor()); }
    return v;
  }
  function parseUnary(){
    skip();
    if(peek() === '-'){ pos++; return -parseUnary(); }
    if(peek() === '+'){ pos++; return parseUnary(); }
    var v = parsePrimary();
    skip();
    while(peek() === '!'){ pos++; v = factorial(v); skip(); }
    return v;
  }
  function factorial(n){
    if(n < 0 || Math.floor(n) !== n) throw new Error('Factorial needs a whole number 0 or more.');
    if(n > 170) throw new Error('Factorial is too large (170 max).');
    var r = 1; for(var i=2;i<=n;i++) r *= i; return r;
  }
  function parsePrimary(){
    skip();
    var c = peek();
    if(c === '('){ pos++; var v = parseExpr(); skip();
      if(peek() !== ')') throw new Error('Missing closing bracket ).');
      pos++; return v; }
    if(/[0-9.]/.test(c || '')){
      var m = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/.exec(s.slice(pos));
      if(!m) throw new Error('Invalid number at position '+(pos+1)+'.');
      pos += m[0].length; return parseFloat(m[0]);
    }
    if(/[a-zA-Z]/.test(c || '')){
      var name = /^[a-zA-Z]+/.exec(s.slice(pos))[0].toLowerCase();
      pos += name.length;
      if(name === 'pi') return Math.PI;
      if(name === 'e') return Math.E;
      if(name === 'tau') return Math.PI*2;
      if(FUNCS[name]){
        skip();
        if(peek() !== '(') throw new Error(name+' needs brackets, like '+name+'(30).');
        pos++; var arg = parseExpr(); skip();
        if(peek() !== ')') throw new Error('Missing closing bracket ) after '+name+'.');
        pos++;
        return applyFunc(name, arg);
      }
      throw new Error('Unknown name "'+name+'". Use pi, e, sin, cos, tan, log, ln, sqrt…');
    }
    throw new Error('Unexpected character "'+(c||'end of expression')+'" at position '+(pos+1)+'.');
  }
  function applyFunc(name, x){
    var toRad = deg ? Math.PI/180 : 1, fromRad = deg ? 180/Math.PI : 1;
    switch(name){
      case 'sin': return Math.sin(x*toRad);
      case 'cos': return Math.cos(x*toRad);
      case 'tan': return Math.tan(x*toRad);
      case 'asin': if(x<-1||x>1) throw new Error('asin needs a value between -1 and 1.'); return Math.asin(x)*fromRad;
      case 'acos': if(x<-1||x>1) throw new Error('acos needs a value between -1 and 1.'); return Math.acos(x)*fromRad;
      case 'atan': return Math.atan(x)*fromRad;
      case 'log': if(x<=0) throw new Error('log needs a positive number.'); return Math.log10(x);
      case 'ln': if(x<=0) throw new Error('ln needs a positive number.'); return Math.log(x);
      case 'sqrt': if(x<0) throw new Error('sqrt needs a number that is 0 or more.'); return Math.sqrt(x);
      case 'abs': return Math.abs(x);
      case 'exp': return Math.exp(x);
      case 'floor': return Math.floor(x);
      case 'ceil': return Math.ceil(x);
      case 'round': return Math.round(x);
    }
  }
  var result = parseExpr();
  skip();
  if(pos < s.length) throw new Error('Unexpected "'+s.slice(pos)+'" — check the expression.');
  if(typeof result !== 'number' || isNaN(result)) throw new Error('That expression has no real-number answer.');
  if(!isFinite(result)) throw new Error('The answer is too large to show.');
  return result;
}
if(typeof module !== 'undefined' && module.exports){
  module.exports = {caseConvert:caseConvert, dedupeLines:dedupeLines, wordFrequency:wordFrequency,
    jsonFormat:jsonFormat, base64Encode:base64Encode, base64Decode:base64Decode,
    urlEncode:urlEncode, urlDecode:urlDecode, loremIpsum:loremIpsum, randomInts:randomInts,
    evaluateExpression:evaluateExpression};
}
/* ---------- DOM wiring ---------- */
if(typeof document !== 'undefined'){
document.addEventListener('DOMContentLoaded', function(){
  function $(id){ return document.getElementById(id); }
  function show(el, msg, isErr){ if(!el) return; el.textContent = msg; el.classList.toggle('error', !!isErr); }
  function copyBtn(id, getText){
    var b = $(id); if(!b) return;
    b.addEventListener('click', function(){
      var t = getText(); if(!t) return;
      function done(){ b.textContent = 'Copied ✓'; setTimeout(function(){ b.textContent = 'Copy result'; }, 1600); }
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, done);
      else done();
    });
  }
  function guardText(t){
    if(t.length > 2000000) throw new Error('Text is over 2 MB — please split it into smaller pieces.');
    return t;
  }
  /* Case converter */
  if($('case-input')){
    var modes = ['upper','lower','title','sentence','capitalize','camel','pascal','snake','kebab','constant','alternating','inverse'];
    function runCase(){
      try{
        var t = guardText($('case-input').value);
        modes.forEach(function(m){ var o = $('case-'+m); if(o) o.value = caseConvert(t, m); });
        show($('case-msg'), t ? t.length+' characters converted. Click any result to select it, or use its copy button.' : 'Type or paste text above — every case updates instantly.');
      }catch(e){ show($('case-msg'), e.message, true); }
    }
    $('case-input').addEventListener('input', runCase); runCase();
    modes.forEach(function(m){ copyBtn('copy-case-'+m, function(){ return $('case-'+m).value; }); });
  }
  /* Duplicate lines */
  if($('dup-input')){
    function runDup(){
      try{
        var r = dedupeLines(guardText($('dup-input').value), {
          caseInsensitive: $('dup-case').checked, trim: $('dup-trim').checked,
          removeEmpty: $('dup-empty').checked, sort: $('dup-sort').checked });
        $('dup-output').value = r.text;
        show($('dup-msg'), r.total+' lines in → '+r.kept+' unique lines kept, '+r.removed+' removed.');
      }catch(e){ show($('dup-msg'), e.message, true); }
    }
    ['dup-input','dup-case','dup-trim','dup-empty','dup-sort'].forEach(function(id){
      $(id).addEventListener('input', runDup); $(id).addEventListener('change', runDup); });
    copyBtn('copy-dup', function(){ return $('dup-output').value; }); runDup();
  }
  /* Word frequency */
  if($('freq-input')){
    function runFreq(){
      try{
        var r = wordFrequency(guardText($('freq-input').value), 100);
        var tbody = $('freq-body'); tbody.innerHTML = '';
        r.rows.forEach(function(row, i){
          var tr = document.createElement('tr');
          [String(i+1), row.word, String(row.count), r.total ? (100*row.count/r.total).toFixed(1)+'%' : '—']
            .forEach(function(v){ var td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
          tbody.appendChild(tr);
        });
        show($('freq-msg'), r.total ? r.total+' words, '+r.unique+' unique. Showing top '+r.rows.length+'.' : 'Paste text above to count how often each word appears.');
      }catch(e){ show($('freq-msg'), e.message, true); }
    }
    $('freq-input').addEventListener('input', runFreq); runFreq();
  }
  /* JSON formatter */
  if($('json-input')){
    function runJson(){
      var t = $('json-input').value;
      if(!t.trim()){ $('json-output').value=''; show($('json-msg'), 'Paste JSON above — it is checked and formatted instantly, in your browser.'); return; }
      try{
        guardText(t);
        $('json-output').value = jsonFormat(t, Number($('json-indent').value));
        show($('json-msg'), '✓ Valid JSON, formatted.');
      }catch(e){ $('json-output').value=''; show($('json-msg'), '✗ Invalid JSON: '+e.message, true); }
    }
    $('json-input').addEventListener('input', runJson);
    $('json-indent').addEventListener('change', runJson);
    copyBtn('copy-json', function(){ return $('json-output').value; }); runJson();
  }
  /* Base64 */
  if($('b64-input')){
    function runB64(){
      try{
        var t = guardText($('b64-input').value);
        $('b64-output').value = $('b64-mode').value === 'encode' ? base64Encode(t) : base64Decode(t);
        show($('b64-msg'), t ? 'Done — converted in your browser, nothing uploaded.' : 'Type text to encode, or paste Base64 to decode.');
      }catch(e){ $('b64-output').value=''; show($('b64-msg'), e.message, true); }
    }
    $('b64-input').addEventListener('input', runB64);
    $('b64-mode').addEventListener('change', runB64);
    copyBtn('copy-b64', function(){ return $('b64-output').value; }); runB64();
  }
  /* URL encode/decode */
  if($('url-input')){
    function runUrl(){
      try{
        var t = guardText($('url-input').value);
        $('url-output').value = $('url-mode').value === 'encode' ? urlEncode(t) : urlDecode(t);
        show($('url-msg'), t ? 'Done.' : 'Paste a URL or text above.');
      }catch(e){ $('url-output').value=''; show($('url-msg'), 'That text cannot be decoded — check for a stray % sign. ('+e.message+')', true); }
    }
    $('url-input').addEventListener('input', runUrl);
    $('url-mode').addEventListener('change', runUrl);
    copyBtn('copy-url', function(){ return $('url-output').value; }); runUrl();
  }
  /* Lorem ipsum */
  if($('lorem-output')){
    function runLorem(){
      $('lorem-output').value = loremIpsum(Number($('lorem-paras').value), Number($('lorem-sents').value), $('lorem-start').checked);
      show($('lorem-msg'), 'Generated '+$('lorem-output').value.split(/\s+/).length+' words of placeholder text.');
    }
    $('lorem-go').addEventListener('click', runLorem);
    copyBtn('copy-lorem', function(){ return $('lorem-output').value; }); runLorem();
  }
  /* Random number */
  if($('rand-go')){
    function runRand(){
      try{
        var nums = randomInts($('rand-min').value, $('rand-max').value, $('rand-count').value, $('rand-unique').checked);
        $('rand-output').value = nums.join(', ');
        show($('rand-msg'), 'Generated '+nums.length+' number'+(nums.length>1?'s':'')+' using your browser\u2019s secure random source.');
      }catch(e){ $('rand-output').value=''; show($('rand-msg'), e.message, true); }
    }
    $('rand-go').addEventListener('click', runRand);
    copyBtn('copy-rand', function(){ return $('rand-output').value; }); runRand();
  }
  /* Scientific calculator */
  if($('sci-input')){
    var hist = [];
    function runSci(){
      try{
        var deg = $('sci-deg').checked;
        var v = evaluateExpression($('sci-input').value, deg);
        var shown = Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-10) ? v.toExponential(10).replace(/\.?0+e/,'e') : String(Math.round(v*1e12)/1e12);
        show($('sci-result'), '= '+shown);
        hist.unshift($('sci-input').value+' = '+shown);
        $('sci-history').innerHTML = hist.slice(0,8).map(function(h){
          var li = document.createElement('li'); li.textContent = h; return li.outerHTML; }).join('');
      }catch(e){ show($('sci-result'), e.message, true); }
    }
    $('sci-go').addEventListener('click', runSci);
    $('sci-input').addEventListener('keydown', function(e){ if(e.key === 'Enter') runSci(); });
    document.querySelectorAll('[data-sci]').forEach(function(b){
      b.addEventListener('click', function(){
        var inp = $('sci-input');
        if(b.dataset.sci === 'C'){ inp.value = ''; show($('sci-result'), ''); }
        else if(b.dataset.sci === 'BS'){ inp.value = inp.value.slice(0,-1); }
        else inp.value += b.dataset.sci;
        inp.focus();
      });
    });
  }
  /* Stopwatch + timer */
  if($('sw-display')){
    var swStart = 0, swElapsed = 0, swTimer = null, laps = [];
    function fmt(ms){
      var t = Math.floor(ms/10), cs = t%100, s = Math.floor(t/100)%60, m = Math.floor(t/6000)%60, h = Math.floor(t/360000);
      function p(n){ return (n<10?'0':'')+n; }
      return (h?h+':':'')+p(m)+':'+p(s)+'.'+p(cs);
    }
    function swTick(){ $('sw-display').textContent = fmt(swElapsed + (Date.now()-swStart)); }
    $('sw-start').addEventListener('click', function(){
      if(swTimer){ clearInterval(swTimer); swTimer = null; swElapsed += Date.now()-swStart; this.textContent = 'Resume'; }
      else { swStart = Date.now(); swTimer = setInterval(swTick, 31); this.textContent = 'Pause'; }
    });
    $('sw-lap').addEventListener('click', function(){
      var cur = swElapsed + (swTimer ? Date.now()-swStart : 0);
      laps.push(cur);
      var li = document.createElement('li');
      li.textContent = 'Lap '+laps.length+': '+fmt(cur)+(laps.length>1?'  (+'+fmt(cur-laps[laps.length-2])+')':'');
      $('sw-laps').appendChild(li);
    });
    $('sw-reset').addEventListener('click', function(){
      clearInterval(swTimer); swTimer = null; swElapsed = 0; laps = [];
      $('sw-display').textContent = '00:00.00'; $('sw-laps').innerHTML = ''; $('sw-start').textContent = 'Start';
    });
    var cdEnd = 0, cdTimer = null;
    function cdTick(){
      var left = cdEnd - Date.now();
      if(left <= 0){
        clearInterval(cdTimer); cdTimer = null;
        $('cd-display').textContent = '00:00';
        show($('cd-msg'), '⏰ Time is up!');
        try{
          var ctx = new (window.AudioContext || window.webkitAudioContext)();
          [0,0.35,0.7].forEach(function(d){
            var o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
            g.gain.setValueAtTime(0.25, ctx.currentTime+d);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime+d+0.3);
            o.start(ctx.currentTime+d); o.stop(ctx.currentTime+d+0.32);
          });
        }catch(e){}
        return;
      }
      var s = Math.ceil(left/1000), m = Math.floor(s/60);
      $('cd-display').textContent = (m<10?'0':'')+m+':'+((s%60)<10?'0':'')+(s%60);
    }
    $('cd-start').addEventListener('click', function(){
      var mins = Number($('cd-mins').value), secs = Number($('cd-secs').value);
      if(!isFinite(mins) || !isFinite(secs) || mins < 0 || secs < 0 || (mins === 0 && secs === 0)){
        show($('cd-msg'), 'Enter a time above zero, for example 5 minutes.', true); return;
      }
      if(mins > 10080){ show($('cd-msg'), 'Timer is limited to 7 days (10,080 minutes).', true); return; }
      clearInterval(cdTimer);
      cdEnd = Date.now() + (mins*60+secs)*1000;
      show($('cd-msg'), 'Timer running — keep this tab open for the beep.');
      cdTick(); cdTimer = setInterval(cdTick, 200);
    });
    $('cd-stop').addEventListener('click', function(){
      clearInterval(cdTimer); cdTimer = null; $('cd-display').textContent = '00:00'; show($('cd-msg'), 'Timer stopped.');
    });
    document.querySelectorAll('[data-cd]').forEach(function(b){
      b.addEventListener('click', function(){ $('cd-mins').value = b.dataset.cd; $('cd-secs').value = 0; $('cd-start').click(); });
    });
  }
  /* All-tools directory filter + A-Z */
  if($('alltools-filter')){
    var cards = Array.prototype.slice.call(document.querySelectorAll('.tool-card[data-search]'));
    var sections = Array.prototype.slice.call(document.querySelectorAll('[data-cat-section]'));
    function applyFilter(){
      var q = $('alltools-filter').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      var shown = 0;
      cards.forEach(function(c){
        var hay = c.dataset.search;
        var ok = q.every(function(t){ return hay.indexOf(t) !== -1; });
        c.style.display = ok ? '' : 'none'; if(ok) shown++;
      });
      sections.forEach(function(sec){
        var any = Array.prototype.some.call(sec.querySelectorAll('.tool-card'), function(c){ return c.style.display !== 'none'; });
        sec.style.display = any ? '' : 'none';
      });
      show($('alltools-msg'), shown+' tool'+(shown===1?'':'s')+' shown'+(q.length?' for \u201C'+$('alltools-filter').value.trim()+'\u201D':'')+'.');
    }
    var ALIAS = {pdf:'pdf-tools', image:'image-tools', everyday:'everyday-tools', text:'text-developer-tools',
      paycheck:'paycheck-take-home-pay', laws:'laws-wage-lookups', work:'work-hours-pay',
      generators:'generators-templates', guides:'guides'};
    function applyHash(){
      var hash = (window.location.hash||'').replace('#','').toLowerCase();
      var target = ALIAS[hash] || hash;
      var sec = target && document.getElementById(target);
      if(sec && sec.hasAttribute('data-cat-section')){
        sections.forEach(function(s){ s.style.display = s === sec ? '' : 'none'; });
        var n = sec.querySelectorAll('.tool-card').length;
        show($('alltools-msg'), 'Showing '+n+' tools in this category. Clear the filter or pick another category above to see all.');
        sec.scrollIntoView();
        return true;
      }
      return false;
    }
    $('alltools-filter').addEventListener('input', function(){ applyFilter(); });
    window.addEventListener('hashchange', function(){ if(!applyHash()) applyFilter(); });
    var az = false;
    $('alltools-az').addEventListener('click', function(){
      az = !az;
      this.textContent = az ? 'Sort: A–Z ✓ (click for grouped)' : 'Sort A–Z';
      sections.forEach(function(sec){
        var grid = sec.querySelector('.grid'); if(!grid) return;
        var list = Array.prototype.slice.call(grid.querySelectorAll('.tool-card'));
        list.sort(function(a,b){
          return az ? a.dataset.title.localeCompare(b.dataset.title)
                    : Number(a.dataset.order) - Number(b.dataset.order);
        });
        list.forEach(function(c){ grid.appendChild(c); });
      });
    });
    if(!applyHash()) applyFilter();
  }
});
}
