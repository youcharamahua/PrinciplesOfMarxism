/* Local, deterministic text alignment. The displayed wording is never normalized. */
(function (root) {
  'use strict';

  const markers = /\[\[figures\/[^\]\r\n]+\]\]/gi;
  const bullet = /[①-⑳⑴-⒇⒈-⒛㈠-㈩㊀-㊉⓵-⓾]|[（(][一二三四五六七八九十０-９0-9]{1,3}[）)]/uy;
  const label = /(?:第?[一二三四五六七八九十]+[、:：]|第[一二三四五六七八九十]+[，,]|[０-９0-9]{1,2}(?:[）)、]|[.．](?![0-9０-９])))/uy;
  const number = /(?:百分之)?[0-9０-９⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉零〇一二两三四五六七八九十百千万亿]+(?:[.．点][0-9０-９零〇一二两三四五六七八九]+)?[%％]?/uy;
  const digits = '零一二三四五六七八九';
  const scales = {十:10, 百:100, 千:1000, 万:10000, 亿:100000000};
  const operators = {'−':'-', '﹣':'-', '﹢':'+', '×':'*', '÷':'/', '～':'~', '≧':'≥', '≦':'≤'};
  const spokenSigns = [
    ['大于等于','≥'], ['小于等于','≤'], ['不等于','≠'], ['摄氏度','℃'], ['°C','℃'],
    ['大于','>'], ['小于','<'], ['等于','='], ['乘以','*'], ['除以','/'], ['加上','+'],
    ['减去','-'], ['加','+'], ['减','-'], ['乘','*'], ['除','/']
  ];

  function numericKey(s) {
    const percent = s.startsWith('百分之') || s.endsWith('%');
    const digitsOnly = s.replace(/^百分之|%$/g, '').replace(/[零〇一二两三四五六七八九]/g,
      c => c === '两' ? '2' : c === '〇' ? '0' : String(digits.indexOf(c)));
    let [whole, fraction] = digitsOnly.split(/[.点]/);
    if (/[十百千万亿]/.test(whole)) {
      let value = 0, section = 0, pending = '';
      for (const c of whole) {
        const scale = scales[c];
        if (!scale) pending += c;
        else {
          if (scale < 10000) section += Number(pending || 1) * scale;
          else {
            const part = section + Number(pending);
            if (scale === 100000000) value = (value + part) * scale;
            else value += part * scale;
            section = 0;
          }
          pending = '';
        }
      }
      const result = value + section + Number(pending);
      // Do not let rounding or a stand-alone unit equate unrelated words.
      if (!Number.isSafeInteger(result) || (!result && whole !== '0')) return s;
      whole = String(result);
    }
    return whole + (fraction === undefined ? '' : '.' + fraction) + (percent ? '%' : '');
  }

  function isBoundary(s, i) {
    while (i && /[ \t　]/.test(s[i - 1])) i--;
    return i === 0 || /[。？！；;，,、：:\n\r]/.test(s[i - 1]);
  }
  function at(regex, s, i) {
    regex.lastIndex = i;
    const found = regex.exec(s);
    return found ? found[0] : '';
  }
  function fold(c) {
    const normal = c.normalize('NFKC');
    return operators[normal] || normal.toLowerCase();
  }

  // Formatting belongs to the text between tokens. It is emitted verbatim on
  // the reference side, including blank lines and numbered list prefixes.
  function tokenize(s, signs, simple) {
    const tokens = [];
    let previous = 0;
    for (let i = 0; i < s.length;) {
      const c = String.fromCodePoint(s.codePointAt(i));
      const skip = !simple && (at(bullet, s, i) || (!/\s/u.test(c) && isBoundary(s, i) && at(label, s, i)));
      if (skip) { i += skip.length; continue; }
      let raw = simple ? '' : at(number, s, i);
      let key = raw ? numericKey(raw.normalize('NFKC')) : '';
      if (!raw && signs.length) {
        for (const [word, symbol] of signs) {
          if (s.startsWith(word, i)) { raw = word; key = fold(symbol); break; }
        }
      }
      if (!raw) {
        raw = c;
        key = fold(raw);
        if (simple && /[0-9零〇一二两三四五六七八九]/.test(key)) key = numericKey(key);
        if (simple && key === '点') key = '.';
        const dash = key === '-' && /[a-zA-Z0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹]/.test((s[i - 1] || '') + (s[i + 1] || ''));
        if (!/[\p{L}\p{N}\p{M}\p{S}]/u.test(key) && !dash && !['%','/','*','‰'].includes(key)
            && !(simple && key === '.')) {
          i += c.length;
          continue;
        }
      }
      tokens.push({raw, key, before:s.slice(previous, i)});
      i += raw.length;
      previous = i;
    }
    tokens.tail = s.slice(previous);
    return tokens;
  }

  function rearranged(a, b, i, j, n) {
    const freq = new Map();
    for (let k=0; k<n; k++) {
      const x = a[i+k].key, y = b[j+k].key;
      freq.set(x, (freq.get(x) || 0) + 1);
      freq.set(y, (freq.get(y) || 0) - 1);
    }
    for (const v of freq.values()) if (v) return false;
    return true;
  }

  // Match costs 0, substitution 3, insertion/deletion 2. An adjacent swap
  // costs 3, so a transposition isn't reported as a gap and a spurious word.
  // Among equal-cost paths maximize the number of *adjacent* exact pairs.
  // Keep a separate state for paths ending in an exact match so that a later
  // continuation can still win after a tie. One trace byte holds both paths.
  function matrix(a, b, i0, j0, n, m, send) {
    const trace = new Uint8Array(n*m);
    // No continuity bonus can outweigh even a one-point edit difference.
    const unit = Math.min(n,m)+1, gap = 2*unit, change = 3*unit, inf = 0x3fffffff;
    let older = new Int32Array(m+1), prev = new Int32Array(m+1), row = new Int32Array(m+1);
    let lastExact = new Int32Array(m+1).fill(inf), exact = new Int32Array(m+1).fill(inf);
    for (let j=1; j<=m; j++) prev[j] = j*gap;
    for (let i=1; i<=n; i++) {
      row[0] = i*gap;
      const x = a[i0+i-1].key;
      for (let j=1; j<=m; j++) {
        const y = b[j0+j-1].key;
        const continued = x === y && lastExact[j-1]-1 <= prev[j-1];
        exact[j] = x !== y ? inf : continued ? lastExact[j-1]-1 : prev[j-1];
        let cost = x === y ? exact[j] : prev[j-1]+change, step = 0;
        // A remaining tie goes to the earliest occurrence, not the last.
        if (prev[j]+gap <= cost) { cost = prev[j]+gap; step = 1; }
        if (row[j-1]+gap <= cost) { cost = row[j-1]+gap; step = 2; }
        if (i>1 && j>1 && x === b[j0+j-2].key && y === a[i0+i-2].key && older[j-2]+change < cost) {
          cost = older[j-2]+change; step = 3;
        }
        row[j] = cost;
        trace[(i-1)*m+j-1] = step | (continued ? 4 : 0);
      }
      const tmp = older; older = prev; prev = row; row = tmp;
      const swap = lastExact; lastExact = exact; exact = swap;
    }
    const reversed = [];
    let forceExact = false;
    for (let i=n, j=m; i || j;) {
      const flags = !i ? 2 : !j ? 1 : trace[(i-1)*m+j-1];
      const step = forceExact ? 0 : flags & 3;
      forceExact = step === 0 && (flags & 4);
      reversed.push(step);
      if (step !== 2) i--;
      if (step !== 1) j--;
      if (step === 3) { i--; j--; }
    }
    let i = i0, j = j0;
    while (reversed.length) {
      const step = reversed.pop();
      if (step === 3) send(a[i++], b[j++]);
      send(step === 2 ? null : a[i++], step === 1 ? null : b[j++]);
    }
  }

  // Large inputs are divided at a matching phrase near the middle. The
  // ordinary card path stays exact; even huge pasted texts have bounded DP.
  function align(a, b, i, endA, j, endB, send) {
    let x = endA, y = endB;
    // Repeated prefixes or suffixes can belong to a different sentence.
    // Let the exact solver see both ends on all normal-sized cards.
    if ((x-i)*(y-j) > 1500000 || Math.max(x-i,y-j) > 8192) {
      while (i < x && j < y && a[i].key === b[j].key) send(a[i++], b[j++]);
      while (x > i && y > j && a[x-1].key === b[y-1].key) { x--; y--; }
    }
    const n = x-i, m = y-j;
    if (!n || !m) {
      while (i < x) send(a[i++], null);
      while (j < y) send(null, b[j++]);
    } else if (m === n && rearranged(a, b, i, j, n)) {
      while (i < x) send(a[i++], b[j++]);
    } else if (n*m <= 1500000 && Math.max(n,m) <= 8192) {
      matrix(a, b, i, j, n, m, send);
    } else {
      let u = i + Math.floor(n/2), v = j + Math.floor(m/2);
      if (n >= 32 && m >= 32) {
        const maxOffset = Math.floor(m/3);
        for (let k=0; k<=2*maxOffset; k++) {
          const p = v + (k % 2 ? -(k+1)/2 : k/2);
          let run = 0;
          while (run < 6 && a[u+run].key === b[p+run].key) run++;
          if (run === 6) { v = p; break; }
        }
      }
      align(a,b,i,u,j,v,send);
      align(a,b,u,x,v,y,send);
    }
    while (x < endA) send(a[x++], b[y++]);
  }

  function compareRecitation(reference, spoken) {
    const source = String(reference ?? '').replace(markers, '');
    const speech = String(spoken ?? '').replace(markers, '');
    const symbols = new Set(Array.from(source + speech, fold));
    const signs = spokenSigns.filter(([,symbol]) => symbols.has(fold(symbol)));
    const a = tokenize(source, signs, false), b = tokenize(speech, signs, false);
    const parts = [], counts = {ok:0, miss:0, issue:0, extra:0};
    function push(type, text, heard) {
      const last = parts[parts.length-1];
      if (last && last.type === type) { last.text += text; last.heard += heard; }
      else parts.push({type,text,heard});
      if (type !== 'plain') counts[type] += Array.from(type === 'extra' ? heard : text).length;
    }
    function emit(ref, said) {
      if (ref && ref.before) push('plain', ref.before, '');
      if (!ref) push('extra', '', said.raw);
      else if (!said) push('miss', ref.raw, '');
      else if (ref.key === said.key) push('ok', ref.raw, said.raw);
      else if (/^\d/.test(ref.key) && /^\d/.test(said.key) &&
               (ref.raw.length > 1 || said.raw.length > 1)) {
        // Two different quantities still share correctly spoken digits.
        const u = tokenize(ref.raw, [], true), v = tokenize(said.raw, [], true);
        if (u.length > 1 || v.length > 1) align(u,v,0,u.length,0,v.length,emit);
        else push('issue', ref.raw, said.raw);
      } else push('issue', ref.raw, said.raw);
    }
    align(a,b,0,a.length,0,b.length,emit);
    if (a.tail) push('plain', a.tail, '');
    return {parts, counts, total:counts.ok+counts.miss+counts.issue};
  }
  root.compareRecitation = compareRecitation;
})(typeof window === 'undefined' ? globalThis : window);
