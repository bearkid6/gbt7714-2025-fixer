(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GbtEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var TYPE_CODES = [
    "M", "J", "N", "C", "D", "R", "S", "P", "EB", "A", "CM", "DS", "PP", "G", "CP", "DB", "Z"
  ];
  var CARRIER_CODES = ["OL", "MT", "DK", "CD", "MM"];
  var TYPE_RE = /\[(M|J|N|C|D|R|S|P|EB|A|CM|DS|PP|G|CP|DB|Z)(?:\/(OL|MT|DK|CD|MM))?\]/i;
  var PLACE_TYPES = { M: 1, D: 1, C: 1, R: 1 };
  var ONLINE_DATE_TYPES = { EB: 1, DS: 1, PP: 1 };

  var SCHEMES = {
    "mixed-circulated": {
      id: "mixed-circulated",
      label: "流传示例所呈现的混合宽度",
      authorComma: "zh-full-en-half",
      subtitleColon: "zh-full-en-half",
      placeColon: "half-space",
      yearComma: "half-space",
      volumeComma: "half-space",
      pageColon: "half-space",
      issueParen: "half",
      semicolon: "half-space",
      etcComma: "follow-author"
    },
    "fullwidth-2025-common": {
      id: "fullwidth-2025-common",
      label: "常见 2025 解读（全角化结构标点）",
      authorComma: "full",
      subtitleColon: "full",
      placeColon: "full",
      yearComma: "full",
      volumeComma: "full",
      pageColon: "full",
      issueParen: "full",
      semicolon: "full",
      etcComma: "full"
    },
    "halfwidth-2015": {
      id: "halfwidth-2015",
      label: "2015 半角方案",
      authorComma: "half-space",
      subtitleColon: "half-space",
      placeColon: "half-space",
      yearComma: "half-space",
      volumeComma: "half-space",
      pageColon: "half-space",
      issueParen: "half",
      semicolon: "half-space",
      etcComma: "half-space"
    },
    "journal-zh-full-en-half": {
      id: "journal-zh-full-en-half",
      label: "期刊自称方案（中文全角 / 英文半角）",
      authorComma: "zh-full-en-half",
      subtitleColon: "zh-full-en-half",
      placeColon: "zh-full-en-half-space",
      yearComma: "zh-full-en-half-space",
      volumeComma: "zh-full-en-half-space",
      pageColon: "zh-full-en-half-space",
      issueParen: "zh-full-en-half",
      semicolon: "zh-full-en-half",
      etcComma: "zh-full-en-half"
    }
  };

  function defaultRules(standard) {
    var year = standard === "2015" ? "2015" : "2025";
    return {
      name: year === "2015" ? "内置 2015 方案" : "内置 2025 方案",
      standard: year,
      punctuationScheme: year === "2015" ? "halfwidth-2015" : "mixed-circulated",
      checkPublicationPlace: true,
      checkJournalVolumeIssuePages: true,
      checkOnlineAccess: true,
      checkCitationDateForEb: true,
      authorTruncation: true,
      maxAuthorsListed: 3,
      westernSurnameStyle: year === "2015" ? "all-caps" : "initial-cap",
      spaceAfterDot: true,
      checkNumbering: true,
      requireTypeTag: false
    };
  }

  function mergeRules(base, overlay) {
    var out = {};
    var k;
    base = base || defaultRules("2025");
    overlay = overlay || {};
    for (k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    }
    for (k in overlay) {
      if (Object.prototype.hasOwnProperty.call(overlay, k) && overlay[k] !== undefined && overlay[k] !== null) {
        out[k] = overlay[k];
      }
    }
    if (!SCHEMES[out.punctuationScheme]) {
      out.punctuationScheme = out.standard === "2015" ? "halfwidth-2015" : "mixed-circulated";
    }
    if (out.maxAuthorsListed < 1) out.maxAuthorsListed = 3;
    return out;
  }

  function parseCustomRules(jsonText) {
    var data = typeof jsonText === "string" ? JSON.parse(jsonText) : jsonText;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("自定义规则必须是 JSON 对象");
    }
    var allowed = {
      name: 1, standard: 1, punctuationScheme: 1, checkPublicationPlace: 1,
      checkJournalVolumeIssuePages: 1, checkOnlineAccess: 1, checkCitationDateForEb: 1,
      authorTruncation: 1, maxAuthorsListed: 1, westernSurnameStyle: 1,
      spaceAfterDot: 1, checkNumbering: 1, requireTypeTag: 1, notes: 1
    };
    var unknown = Object.keys(data).filter(function (k) { return !allowed[k]; });
    var standard = data.standard === "2015" ? "2015" : "2025";
    var merged = mergeRules(defaultRules(standard), data);
    merged._unknownKeys = unknown;
    return merged;
  }

  function isCjk(ch) {
    return /[\u3400-\u9fff\u3040-\u30ff]/.test(ch);
  }

  function hasCjk(text) {
    return /[\u3400-\u9fff]/.test(text || "");
  }

  function looksEnglishEntry(text) {
    var body = String(text || "").replace(/^\s*\[\d+\]\s*/, "");
    var letters = (body.match(/[A-Za-z]/g) || []).length;
    var cjk = (body.match(/[\u3400-\u9fff]/g) || []).length;
    return letters >= 8 && letters > cjk * 2;
  }

  function maskProtected(text) {
    var slots = [];
    function stash(m) {
      var i = slots.length;
      slots.push(m);
      return "\u0000P" + i + "\u0000";
    }
    var masked = String(text || "");
    masked = masked.replace(/https?:\/\/[^\s]+/gi, stash);
    masked = masked.replace(/\bDOI\s*[:：]\s*\S+/gi, stash);
    masked = masked.replace(/\b10\.\d{4,9}\/[^\s]+/g, stash);
    masked = masked.replace(/\b(?:www\.)[^\s]+/gi, stash);
    masked = masked.replace(/\[(?:S\.\s*l\.|s\.\s*n\.|出版地不详|出版者不详)\]/gi, stash);
    return { masked: masked, slots: slots };
  }

  function unmask(text, slots) {
    var out = String(text || "");
    var guard = 0;
    while (/\u0000P\d+\u0000/.test(out) && guard < 8) {
      out = out.replace(/\u0000P(\d+)\u0000/g, function (_, n) {
        return slots[Number(n)] || "";
      });
      guard += 1;
    }
    return out;
  }

  function detectFormat(raw) {
    var t = String(raw || "").trim();
    if (!t) return "empty";
    if (/^TY\s+-/m.test(t) && /^ER\s+-/m.test(t)) return "ris";
    if (/@\w+\s*\{/.test(t)) return "bibtex";
    return "plain";
  }

  function splitPlain(raw) {
    var text = String(raw || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!text) return [];
    var numbered = text.split(/(?=^\s*\[\d+\])/m).map(function (s) { return s.trim(); }).filter(Boolean);
    if (numbered.length >= 2 || /^\s*\[\d+\]/.test(text)) {
      return numbered;
    }
    var dotted = text.split(/(?=^\s*\d+[\.、．]\s+)/m).map(function (s) { return s.trim(); }).filter(Boolean);
    if (dotted.length >= 2) return dotted;
    var blocks = text.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (blocks.length >= 2) return blocks;
    var lines = text.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    if (lines.length >= 2 && lines.every(function (ln) { return TYPE_RE.test(ln) || ln.length > 20; })) {
      return lines;
    }
    return [text];
  }

  function parseBibtex(raw) {
    var entries = [];
    var re = /@(\w+)\s*\{\s*([^,]*),([\s\S]*?)\n\}/g;
    var m;
    var src = String(raw || "").replace(/\r\n/g, "\n");
    while ((m = re.exec(src))) {
      var type = m[1].toLowerCase();
      var body = m[3];
      var fields = {};
      var fre = /(\w+)\s*=\s*(\{(?:[^{}]|\{[^{}]*\})*\}|"[^"]*"|\d+)/g;
      var fm;
      while ((fm = fre.exec(body))) {
        var val = fm[2].trim();
        if (val[0] === "{" || val[0] === '"') val = val.slice(1, -1);
        fields[fm[1].toLowerCase()] = val.replace(/\s+/g, " ").trim();
      }
      entries.push(bibToGbt(type, fields, entries.length + 1));
    }
    return entries;
  }

  function bibAuthors(author) {
    if (!author) return "";
    return author.split(/\s+and\s+/i).map(function (a) {
      a = a.trim();
      if (a.indexOf(",") >= 0) {
        var parts = a.split(",");
        var family = parts[0].trim();
        var given = (parts[1] || "").trim();
        var initials = given.split(/\s+/).map(function (g) { return g[0] ? g[0].toUpperCase() : ""; }).join(" ").trim();
        return (family + " " + initials).trim();
      }
      return a;
    }).join(", ");
  }

  function bibToGbt(type, f, n) {
    var map = {
      article: "J", book: "M", inbook: "M", incollection: "M",
      inproceedings: "C", proceedings: "C", conference: "C",
      phdthesis: "D", mastersthesis: "D", techreport: "R",
      manual: "S", patent: "P", online: "EB", electronic: "EB",
      unpublished: "Z", misc: "Z"
    };
    var code = map[type] || "Z";
    if (f.archiveprefix || /arxiv/i.test(f.journal || "") || /arxiv/i.test(f.url || "")) code = "PP";
    var authors = bibAuthors(f.author || f.editor || "");
    var title = f.title || "";
    var year = f.year || "";
    var line = "[" + n + "] ";
    if (authors) line += authors + ". ";
    line += title + "[" + code + (f.url ? "/OL" : "") + "]. ";
    if (code === "J") {
      line += (f.journal || "") + (year ? ", " + year : "");
      if (f.volume) line += ", " + f.volume;
      if (f.number) line += "(" + f.number + ")";
      if (f.pages) line += ": " + String(f.pages).replace(/--/g, "-");
      line += ".";
    } else if (code === "D") {
      if (f.address) line += f.address + ": ";
      line += (f.school || f.institution || "") + (year ? ", " + year : "") + ".";
    } else if (code === "C") {
      if (f.booktitle) line += "//" + f.booktitle + ". ";
      if (f.address) line += f.address + ": ";
      if (f.publisher) line += f.publisher;
      if (year) line += (f.publisher || f.address ? ", " : "") + year;
      if (f.pages) line += ": " + String(f.pages).replace(/--/g, "-");
      line += ".";
    } else if (code === "EB" || code === "PP") {
      if (f.urldate) line += "[" + f.urldate.replace(/\//g, "-") + "]. ";
      line += (f.url || "") + ".";
    } else {
      if (f.address) line += f.address + ": ";
      if (f.publisher) line += f.publisher;
      if (year) line += ((f.address || f.publisher) ? ", " : "") + year;
      line += ".";
    }
    if (f.url && code !== "EB" && code !== "PP") line += " " + f.url + ".";
    if (f.doi) line += " DOI:" + f.doi.replace(/^https?:\/\/doi\.org\//i, "") + ".";
    return line.replace(/\s+\./g, ".").replace(/\.\./g, ".");
  }

  function parseRis(raw) {
    var chunks = String(raw || "").replace(/\r\n/g, "\n").split(/\n(?=TY\s+-)/);
    var out = [];
    chunks.forEach(function (chunk) {
      if (!/^TY\s+-/m.test(chunk)) return;
      var fields = { AU: [] };
      chunk.split("\n").forEach(function (line) {
        var m = line.match(/^([A-Z0-9]{2})\s+-\s?(.*)$/);
        if (!m) return;
        if (m[1] === "AU" || m[1] === "A1") fields.AU.push(m[2].trim());
        else fields[m[1]] = m[2].trim();
      });
      out.push(risToGbt(fields, out.length + 1));
    });
    return out;
  }

  function risToGbt(f, n) {
    var ty = (f.TY || "GEN").toUpperCase();
    var map = {
      JOUR: "J", BOOK: "M", CHAP: "M", CONF: "C", CPAPER: "C",
      THES: "D", RPRT: "R", STAND: "S", PAT: "P", ELEC: "EB",
      WEB: "EB", DATA: "DS", UNPB: "Z", GEN: "Z"
    };
    var code = map[ty] || "Z";
    var authors = (f.AU || []).map(function (a) {
      if (a.indexOf(",") >= 0) {
        var p = a.split(",");
        var given = (p[1] || "").trim();
        var initials = given.split(/\s+/).map(function (g) { return g[0] ? g[0].toUpperCase() : ""; }).join(" ");
        return (p[0].trim() + " " + initials).trim();
      }
      return a;
    }).join(", ");
    var year = (f.PY || f.Y1 || "").slice(0, 4);
    var url = f.UR || f.L1 || "";
    var line = "[" + n + "] ";
    if (authors) line += authors + ". ";
    line += (f.TI || f.T1 || "") + "[" + code + (url ? "/OL" : "") + "]. ";
    if (code === "J") {
      line += (f.JO || f.JF || f.T2 || "") + (year ? ", " + year : "");
      if (f.VL) line += ", " + f.VL;
      if (f.IS) line += "(" + f.IS + ")";
      if (f.SP) line += ": " + f.SP + (f.EP ? "-" + f.EP : "");
      line += ".";
    } else if (code === "D") {
      if (f.CY) line += f.CY + ": ";
      line += (f.PB || f.T2 || "") + (year ? ", " + year : "") + ".";
    } else if (code === "EB") {
      if (f.Y2) line += "[" + String(f.Y2).slice(0, 10) + "]. ";
      line += (url || "") + ".";
    } else {
      if (f.CY) line += f.CY + ": ";
      if (f.PB) line += f.PB;
      if (year) line += ((f.CY || f.PB) ? ", " : "") + year;
      line += ".";
    }
    if (url && code !== "EB") line += " " + url + ".";
    if (f.DO) line += " DOI:" + f.DO + ".";
    return line;
  }

  function splitEntries(raw) {
    var format = detectFormat(raw);
    if (format === "bibtex") return { format: format, entries: parseBibtex(raw) };
    if (format === "ris") return { format: format, entries: parseRis(raw) };
    return { format: "plain", entries: splitPlain(raw) };
  }

  function extractNumber(entry) {
    var m = String(entry || "").match(/^\s*\[(\d+)\]/);
    if (m) return Number(m[1]);
    m = String(entry || "").match(/^\s*(\d+)[\.、．]\s+/);
    if (m) return Number(m[1]);
    return null;
  }

  function stripNumber(entry) {
    return String(entry || "").replace(/^\s*\[\d+\]\s*/, "").replace(/^\s*\d+[\.、．]\s+/, "");
  }

  function findType(entry) {
    var m = String(entry || "").match(TYPE_RE);
    if (!m) return null;
    return {
      raw: m[0],
      type: m[1].toUpperCase(),
      carrier: m[2] ? m[2].toUpperCase() : "",
      index: m.index
    };
  }

  function splitAuthorsTitle(beforeType) {
    var text = String(beforeType || "").trim();
    var prot = maskProtected(text);
    var masked = prot.masked;
    var idx = -1;
    for (var i = 0; i < masked.length; i++) {
      var ch = masked[i];
      if (ch === "." || ch === "。") {
        var next = masked[i + 1] || "";
        if (ch === "." && /\d/.test(masked[i - 1] || "") && /\d/.test(next)) continue;
        if (next === "" || next === " " || isCjk(next) || /[A-Za-z《“"(\[]/.test(next) || next === "\u0000") {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      return { authors: "", title: unmask(masked, prot.slots), uncertain: true };
    }
    return {
      authors: unmask(masked.slice(0, idx), prot.slots).trim(),
      title: unmask(masked.slice(idx + 1), prot.slots).trim(),
      sep: text.charAt(idx) || ".",
      uncertain: false
    };
  }

  function splitAuthorList(authors) {
    var src = String(authors || "").trim();
    if (!src) return { names: [], truncated: false, marker: "", uncertain: !src };
    var truncated = false;
    var marker = "";
    var work = src.replace(/,?\s*(等|et\s*al\.?)\s*$/i, function (all, m) {
      truncated = true;
      marker = /et/i.test(m) ? "et al." : "等";
      return "";
    });
    var names = work.split(/\s*[,，;；]\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
    var uncertain = names.some(function (n) { return n.length > 40; });
    return { names: names, truncated: truncated, marker: marker, uncertain: uncertain };
  }

  function isWesternName(name) {
    return /[A-Za-z]/.test(name) && !hasCjk(name);
  }

  function westernSurname(name) {
    var parts = String(name || "").trim().split(/\s+/);
    if (!parts.length) return "";
    if (parts.length === 1) return parts[0];
    var last = parts[parts.length - 1];
    if (/^[A-Z](?:\s+[A-Z])*$/.test(parts.slice(1).join(" ")) || /^[A-Z]{1,3}$/.test(last) || /^[A-Z](?:-[A-Z])?$/.test(last)) {
      return parts.slice(0, -1).join(" ");
    }
    if (/^[A-Z]\.?$/.test(parts[0]) && parts.length > 1) return parts[parts.length - 1];
    return parts[0];
  }

  function surnameIsAllCaps(surname) {
    var letters = String(surname || "").replace(/[^A-Za-z]/g, "");
    return letters.length >= 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  }

  function surnameIsInitialCap(surname) {
    var s = String(surname || "").trim();
    if (!s) return false;
    var first = s.replace(/^[^A-Za-z]+/, "")[0];
    return !!first && first === first.toUpperCase();
  }

  function toInitialCapSurname(surname) {
    return String(surname || "").split(/(\s+|-)/).map(function (tok) {
      if (!tok || tok === " " || tok === "-") return tok;
      if (/^(van|von|de|da|del|la|le)$/i.test(tok)) return tok.toLowerCase();
      return tok.charAt(0).toUpperCase() + tok.slice(1).toLowerCase();
    }).join("");
  }

  var KNOWN_PLACES = [
    "New York", "Los Angeles", "San Francisco", "Hong Kong", "Mexico City", "Cape Town",
    "Washington", "Philadelphia", "Cambridge", "Oxford", "London", "Boston", "Chicago",
    "Singapore", "Berlin", "Paris", "Tokyo", "Sydney", "Toronto", "Amsterdam", "Cham",
    "Chichester", "Hoboken", "Princeton", "Berkeley", "Stanford", "Ithaca", "Ann Arbor",
    "北京", "上海", "南京", "武汉", "广州", "天津", "重庆", "西安", "成都", "杭州", "合肥",
    "长沙", "沈阳", "哈尔滨", "长春", "济南", "青岛", "大连", "厦门", "福州", "昆明", "兰州",
    "郑州", "南昌", "太原", "石家庄", "南宁", "海口", "贵阳", "银川", "西宁", "乌鲁木齐",
    "呼和浩特", "拉萨", "台北", "香港", "澳门", "金陵", "芒市"
  ];

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function findKnownPlace(segment, fromEnd) {
    var text = String(segment || "").trim();
    var cities = KNOWN_PLACES.slice().sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < cities.length; i++) {
      var city = cities[i];
      var re = fromEnd
        ? new RegExp("(?:^|[\\s,，])(" + escapeRegExp(city) + ")$", "i")
        : new RegExp("^(" + escapeRegExp(city) + ")(?:[\\s,，]|$)", "i");
      var m = text.match(re);
      if (m) return m[1];
    }
    return null;
  }

  function publicationSegment(text) {
    var prot = maskProtected(text);
    var cleaned = prot.masked
      .replace(/\b(?:19|20)\d{2}-\d{2}-\d{2}\b/g, " ")
      .replace(/\[(?:19|20)\d{2}-\d{2}-\d{2}\]/g, " ");
    var yearM = cleaned.match(/^(.*?)[,，]\s*((?:19|20)\d{2})\b/);
    if (yearM) return unmask(yearM[1], prot.slots).replace(/\u0000P\d+\u0000/g, "").trim();
    var yearOnly = cleaned.match(/^(.*?)(?:19|20)\d{2}\b/);
    return yearOnly ? unmask(yearOnly[1], prot.slots).replace(/\u0000P\d+\u0000/g, "").trim() : unmask(cleaned, prot.slots).trim();
  }

  function detectPublicationPlace(text, info) {
    var raw = String(text || "");
    var unknown = raw.match(/\[(?:\s*出版地不详|S\.\s*l\.|Sl\.\.?)\]/i);
    if (unknown) {
      info.place = unknown[0];
    }
    var placeM = raw.match(/(?:^|[\.。]\s*)([^:：\[\.]{1,40})\s*[:：]\s*([^,，]{1,80})\s*[,，]\s*((?:19|20)\d{2}|\[?\d{4}\]?)/);
    if (placeM && !/https?/i.test(placeM[1]) && !/^\d+$/.test(placeM[1].trim())) {
      info.place = placeM[1].trim();
      info.publisher = placeM[2].trim();
      if (!info.year) info.year = placeM[3];
      return;
    }
    var unknownColon = raw.match(/(\[(?:\s*出版地不详|S\.\s*l\.|Sl\.\.?)\])\s*[:：]\s*([^,，]{1,80})\s*[,，]\s*((?:19|20)\d{2})/i);
    if (unknownColon) {
      info.place = unknownColon[1];
      info.publisher = unknownColon[2].trim();
      if (!info.year) info.year = unknownColon[3];
      return;
    }
    var segment = publicationSegment(raw);
    if (!segment) return;
    if (/(出版社|大学|学院|书局|书店)/.test(segment) && !/[:：]/.test(segment)) {
      info.publisher = segment.replace(/^.*[\.。]\s*/, "").trim();
      return;
    }
    var lead = findKnownPlace(segment, false);
    if (lead && segment.length > lead.length + 1) {
      info.place = lead;
      info.publisher = segment.slice(segment.toLowerCase().indexOf(lead.toLowerCase()) + lead.length).replace(/^[\s,，]+/, "").trim();
      return;
    }
    var trail = findKnownPlace(segment, true);
    if (trail && segment.length > trail.length) {
      info.place = trail;
      info.publisher = segment.slice(0, segment.length - trail.length).replace(/[\s,，]+$/, "").trim();
      return;
    }
    var noPlace = raw.match(/(?:^|[\.。]\s*)([^,，:：]{2,40}(?:出版社|大学|学院|书局|书店|Press|University|Publishers?))\s*[:：,，]\s*((?:19|20)\d{2})/i);
    if (noPlace) {
      info.publisher = noPlace[1].trim();
      if (!info.year) info.year = noPlace[2];
    }
  }

  function parseRest(rest, typeInfo) {
    var text = String(rest || "").trim();
    var prot = maskProtected(text);
    var info = {
      raw: text,
      hasUrl: /https?:\/\//i.test(text) || /\bwww\./i.test(text),
      hasDoi: /\b10\.\d{4,9}\//.test(text) || /\bDOI\s*[:：]/i.test(text),
      citationDate: null,
      year: null,
      volume: null,
      issue: null,
      pages: null,
      place: null,
      publisher: null,
      onlinePubDate: null,
      uncertain: false
    };
    var dateM = text.match(/\[(\d{4}-\d{2}-\d{2})\]/);
    if (dateM) info.citationDate = dateM[1];
    var onlineM = prot.masked.match(/\b(20\d{2}|19\d{2})-\d{2}-\d{2}\b/);
    if (onlineM && typeInfo && (typeInfo.carrier === "OL" || typeInfo.type === "J" || typeInfo.type === "N")) {
      info.onlinePubDate = onlineM[0];
    }
    var yearM = prot.masked.match(/(?:^|[,，]\s*)((?:19|20)\d{2})(?:\s*[,，:：(（]|$)/);
    if (yearM) info.year = yearM[1];
    var vip = prot.masked.match(/((?:19|20)\d{2})\s*[,，]\s*(\d+)\s*(?:[（(]\s*([^）)]+)\s*[）)])?\s*[:：]\s*([0-9A-Za-z]+(?:\s*[-–—]\s*[0-9A-Za-z]+)?)/);
    if (vip) {
      info.year = vip[1];
      info.volume = vip[2];
      info.issue = vip[3] || null;
      info.pages = vip[4];
    } else {
      var yp = prot.masked.match(/((?:19|20)\d{2})\s*[（(]\s*([^）)]+)\s*[）)]\s*[:：]\s*([0-9A-Za-z]+(?:\s*[-–—]\s*[0-9A-Za-z]+)?)/);
      if (yp) {
        info.year = yp[1];
        info.issue = yp[2];
        info.pages = yp[3];
      } else {
        var yOnlyPages = prot.masked.match(/((?:19|20)\d{2})\s*[:：]\s*([0-9]+(?:\s*[-–—]\s*[0-9]+)?)/);
        if (yOnlyPages) {
          info.year = yOnlyPages[1];
          info.pages = yOnlyPages[2];
        }
      }
    }
    detectPublicationPlace(text, info);
    if (typeInfo && typeInfo.type === "J" && !info.year && !info.onlinePubDate) info.uncertain = true;
    return info;
  }

  function parseEntry(entry) {
    var raw = String(entry || "").trim();
    var number = extractNumber(raw);
    var body = stripNumber(raw);
    var typeInfo = findType(body);
    var parsed = {
      raw: raw,
      number: number,
      body: body,
      type: typeInfo,
      authors: "",
      title: "",
      rest: "",
      authorInfo: { names: [], truncated: false, marker: "", uncertain: true },
      restInfo: null,
      language: looksEnglishEntry(raw) ? "en" : "zh",
      uncertain: false,
      reasons: []
    };
    if (!typeInfo) {
      parsed.uncertain = true;
      parsed.reasons.push("未识别到文献类型标识");
      var guess = splitAuthorsTitle(body);
      parsed.authors = guess.authors;
      parsed.title = guess.title;
      parsed.authorInfo = splitAuthorList(guess.authors);
      return parsed;
    }
    var before = body.slice(0, typeInfo.index);
    var after = body.slice(typeInfo.index + typeInfo.raw.length).replace(/^\s*[\.。]\s*/, "");
    var at = splitAuthorsTitle(before);
    parsed.authors = at.authors;
    parsed.title = at.title;
    parsed.rest = after;
    parsed.authorInfo = splitAuthorList(at.authors);
    parsed.restInfo = parseRest(after, typeInfo);
    if (at.uncertain) {
      parsed.uncertain = true;
      parsed.reasons.push("作者与题名分界不清");
    }
    if (parsed.authorInfo.uncertain) {
      parsed.uncertain = true;
      parsed.reasons.push("作者列表解析不确定");
    }
    if (parsed.restInfo && parsed.restInfo.uncertain) {
      parsed.uncertain = true;
      parsed.reasons.push("年卷期页解析不确定");
    }
    return parsed;
  }

  function issue(code, level, message, start, end, snippet) {
    return {
      code: code,
      level: level,
      message: message,
      start: start == null ? null : start,
      end: end == null ? null : end,
      snippet: snippet || ""
    };
  }

  function findAll(text, re) {
    var out = [];
    var m;
    var r = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g");
    while ((m = r.exec(text))) {
      out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
      if (m[0].length === 0) r.lastIndex++;
    }
    return out;
  }

  function schemeOf(rules) {
    return SCHEMES[rules.punctuationScheme] || SCHEMES["mixed-circulated"];
  }

  function expectedComma(kind, lang, scheme) {
    var mode = scheme[kind] || scheme.authorComma;
    if (mode === "full") return { char: "，", spaceAfter: false };
    if (mode === "half-space") return { char: ",", spaceAfter: true };
    if (mode === "half") return { char: ",", spaceAfter: false };
    if (mode === "zh-full-en-half" || mode === "follow-author") {
      return lang === "en" ? { char: ",", spaceAfter: true } : { char: "，", spaceAfter: false };
    }
    if (mode === "zh-full-en-half-space") {
      return lang === "en" ? { char: ",", spaceAfter: true } : { char: "，", spaceAfter: false };
    }
    return { char: ",", spaceAfter: true };
  }

  function expectedColon(kind, lang, scheme) {
    var mode = scheme[kind];
    if (mode === "full") return { char: "：", spaceAfter: false };
    if (mode === "half-space") return { char: ":", spaceAfter: true };
    if (mode === "zh-full-en-half") return lang === "en" ? { char: ":", spaceAfter: true } : { char: "：", spaceAfter: false };
    if (mode === "zh-full-en-half-space") return lang === "en" ? { char: ":", spaceAfter: true } : { char: "：", spaceAfter: false };
    return { char: ":", spaceAfter: true };
  }

  function checkPunctuation(parsed, rules, issues) {
    var scheme = schemeOf(rules);
    var lang = parsed.language;
    var raw = parsed.raw;
    var prot = maskProtected(raw);
    var masked = prot.masked;

    if (parsed.authors) {
      var authorStart = raw.indexOf(parsed.authors);
      var authorSlice = parsed.authors;
      var commaRe = /[,，]/g;
      var cm;
      while ((cm = commaRe.exec(authorSlice))) {
        var exp = expectedComma("authorComma", lang, scheme);
        var abs = authorStart + cm.index;
        var after = authorSlice[cm.index + 1] || "";
        var okChar = cm[0] === exp.char;
        var okSpace = exp.spaceAfter ? after === " " : after !== " ";
        if (!okChar || (exp.spaceAfter && after !== " " && after !== "") || (!exp.spaceAfter && after === " ")) {
          issues.push(issue(
            "punct-author-comma",
            "warn",
            "作者分隔逗号与当前标点方案不一致，期望「" + exp.char + (exp.spaceAfter ? " + 空格" : "") + "」",
            abs,
            abs + 1,
            cm[0]
          ));
        }
      }
    }

    if (parsed.title) {
      var titleStart = raw.indexOf(parsed.title);
      var sub = parsed.title.match(/[:：]/);
      if (sub && titleStart >= 0) {
        var expC = expectedColon("subtitleColon", lang, scheme);
        var absC = titleStart + sub.index;
        var afterC = parsed.title[sub.index + 1] || "";
        if (sub[0] !== expC.char || (expC.spaceAfter && afterC !== " ") || (!expC.spaceAfter && afterC === " ")) {
          issues.push(issue(
            "punct-subtitle-colon",
            "warn",
            "副题名冒号与当前标点方案不一致，期望「" + expC.char + (expC.spaceAfter ? " + 空格" : "") + "」",
            absC,
            absC + 1,
            sub[0]
          ));
        }
      }
    }

    if (parsed.rest) {
      var restStart = raw.indexOf(parsed.rest);
      if (parsed.restInfo && parsed.restInfo.place && restStart >= 0) {
        var placeToken = parsed.restInfo.place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        var placeColon = parsed.rest.match(new RegExp(placeToken + "\\s*[:：]"));
        if (placeColon) {
          var colonAt = placeColon.index + placeColon[0].length - 1;
          var expP = expectedColon("placeColon", lang, scheme);
          var absP = restStart + colonAt;
          var afterP = parsed.rest[colonAt + 1] || "";
          if (parsed.rest[colonAt] !== expP.char || (expP.spaceAfter && afterP !== " " && afterP !== "") || (!expP.spaceAfter && afterP === " ")) {
            issues.push(issue(
              "punct-place-colon",
              "warn",
              "出版地后冒号与当前标点方案不一致，期望「" + expP.char + (expP.spaceAfter ? " + 空格" : "") + "」",
              absP,
              absP + 1,
              parsed.rest[colonAt]
            ));
          }
        }
      }
      var yearComma = parsed.rest.match(/[,，]\s*(?:19|20)\d{2}/);
      if (yearComma && restStart >= 0) {
        var expY = expectedComma("yearComma", lang, scheme);
        var absY = restStart + yearComma.index;
        if (yearComma[0][0] !== expY.char) {
          issues.push(issue(
            "punct-year-comma",
            "warn",
            "出版年/年前逗号与当前标点方案不一致，期望「" + expY.char + "」",
            absY,
            absY + 1,
            yearComma[0][0]
          ));
        }
      }
    }

    var structHits = findAll(masked, /[,:;()]/g);
    structHits.forEach(function (h) {
      if (h.text === "(" || h.text === ")") {
        var around = masked.slice(Math.max(0, h.start - 6), h.end + 6);
        if (/\d\s*[\(（]\s*\d/.test(around) || /[\(（]\s*\d/.test(around)) {
          var expParen = scheme.issueParen;
          var wantFull = expParen === "full" || (expParen === "zh-full-en-half" && lang !== "en");
          if (wantFull && (h.text === "(" || h.text === ")")) {
            issues.push(issue("punct-issue-paren", "warn", "期号圆括号与当前标点方案不一致", h.start, h.end, h.text));
          }
          if (!wantFull && (raw[h.start] === "（" || raw[h.start] === "）")) {
            issues.push(issue("punct-issue-paren", "warn", "期号圆括号与当前标点方案不一致", h.start, h.end, raw[h.start]));
          }
        }
      }
    });
  }

  function checkDotSpaces(parsed, rules, issues) {
    if (!rules.spaceAfterDot) return;
    var raw = parsed.raw;
    var prot = maskProtected(raw);
    var masked = prot.masked;
    for (var i = 0; i < masked.length; i++) {
      if (masked[i] !== ".") continue;
      var prev = masked[i - 1] || "";
      var next = masked[i + 1] || "";
      if (/\d/.test(prev) && /\d/.test(next)) continue;
      if (next === "\u0000") continue;
      if (!next) continue;
      if (next === " " || next === "\n") continue;
      if (/[A-Za-z0-9\u3400-\u9fff《“"\[]/.test(next) || next === "/") {
        issues.push(issue("dot-space", "warn", "分隔圆点后缺少空格", i, i + 1, "."));
      }
    }
  }

  function checkAuthors(parsed, rules, issues) {
    var names = parsed.authorInfo.names || [];
    var western = names.filter(isWesternName);
    western.forEach(function (name) {
      var sur = westernSurname(name);
      if (!sur) return;
      var idx = parsed.raw.indexOf(name);
      if (rules.westernSurnameStyle === "initial-cap") {
        if (surnameIsAllCaps(sur)) {
          issues.push(issue(
            "surname-case",
            "warn",
            "西文个人责任者姓在 2025 核对口径下应为首字母大写（流传文本 7.1.1 示例 Einstein A）",
            idx,
            idx + name.length,
            name
          ));
        }
      } else if (rules.westernSurnameStyle === "all-caps") {
        if (!surnameIsAllCaps(sur) && /[a-z]/.test(sur)) {
          issues.push(issue(
            "surname-case",
            "warn",
            "西文个人责任者姓在 2015 核对口径下常见写法为全部大写（流传 2015 文本示例 EINSTEIN A）",
            idx,
            idx + name.length,
            name
          ));
        }
      }
    });

    if (rules.authorTruncation && names.length > rules.maxAuthorsListed && !parsed.authorInfo.truncated) {
      var start = parsed.raw.indexOf(parsed.authors);
      issues.push(issue(
        "author-truncate",
        "warn",
        "作者超过 " + rules.maxAuthorsListed + " 人，流传文本允许著录前 " + rules.maxAuthorsListed + " 人后加「等」或「et al.」",
        start,
        start + parsed.authors.length,
        parsed.authors
      ));
    }
    if (parsed.authorInfo.truncated) {
      var marker = parsed.authorInfo.marker;
      if (parsed.language === "zh" && /et al/i.test(marker)) {
        issues.push(issue("etc-lang", "warn", "中文条目截断用语宜用「等」", parsed.raw.indexOf(marker), parsed.raw.indexOf(marker) + marker.length, marker));
      }
      if (parsed.language === "en" && marker === "等") {
        issues.push(issue("etc-lang", "warn", "英文条目截断用语宜用「et al.」", parsed.raw.indexOf("等"), parsed.raw.indexOf("等") + 1, "等"));
      }
    }
  }

  function checkFields(parsed, rules, issues) {
    var type = parsed.type;
    if (!type) {
      if (rules.requireTypeTag) {
        issues.push(issue("missing-type", "warn", "缺少文献类型标识", 0, parsed.raw.length, parsed.raw.slice(0, 20)));
      } else {
        issues.push(issue("missing-type", "review", "未识别到 [J]/[M] 等类型标识，需人工确认", 0, Math.min(12, parsed.raw.length), parsed.raw.slice(0, 12)));
      }
      return;
    }
    var rest = parsed.restInfo || {};
    if (rules.checkPublicationPlace && PLACE_TYPES[type.type] && type.carrier !== "OL") {
      if (!rest.place) {
        issues.push(issue(
          "missing-place",
          "warn",
          type.type === "D" ? "学位论文未见学位授予单位所在地，需人工补全，工具不会猜测地名" : "未见出版地。流传文本将出版地列为「有则必备」，工具不会猜测地名",
          parsed.raw.indexOf(parsed.rest),
          parsed.raw.length,
          parsed.rest.slice(0, 24)
        ));
      }
    }
    if (rules.checkJournalVolumeIssuePages && type.type === "J") {
      var onlineFirst = !!rest.onlinePubDate && !rest.pages;
      if (!onlineFirst) {
        if (!rest.year) issues.push(issue("missing-year", "warn", "期刊条目未见出版年", parsed.raw.indexOf(parsed.rest), parsed.raw.length, parsed.rest.slice(0, 20)));
        if (!rest.pages) issues.push(issue("missing-pages", "warn", "期刊条目未见页码或文章编号", parsed.raw.indexOf(parsed.rest), parsed.raw.length, parsed.rest.slice(0, 20)));
        if (!rest.volume && !rest.issue) issues.push(issue("missing-volume-issue", "info", "期刊条目未见卷号或期号（无卷期刊可只著录期）", parsed.raw.indexOf(parsed.rest), parsed.raw.length, parsed.rest.slice(0, 20)));
      }
    }
    var online = type.carrier === "OL" || rest.hasUrl;
    if (rules.checkOnlineAccess && (type.carrier === "OL" || type.type === "EB" || type.type === "PP" || type.type === "DS")) {
      if (!rest.hasUrl && !rest.hasDoi) {
        issues.push(issue("missing-url", "warn", "网络文献未见获取和访问路径", parsed.raw.length - 1, parsed.raw.length, ""));
      }
    }
    if (rules.checkCitationDateForEb && (ONLINE_DATE_TYPES[type.type] || type.type === "EB")) {
      if (!rest.citationDate) {
        issues.push(issue("missing-cite-date", "warn", "网站/网页、数据集、预印本在流传文本中将引用日期列为必备", parsed.raw.indexOf("[" + type.type), parsed.raw.length, type.raw));
      }
    }
    if (type.type === "J" && type.carrier === "OL" && rules.checkOnlineAccess && !rest.hasUrl && !rest.hasDoi) {
      issues.push(issue("missing-url", "warn", "联机期刊文章未见获取路径", parsed.raw.length - 1, parsed.raw.length, ""));
    }
  }

  function checkEntry(entry, rules) {
    rules = mergeRules(defaultRules("2025"), rules || {});
    var parsed = parseEntry(entry);
    var issues = [];
    if (parsed.uncertain) {
      issues.push(issue("need-review", "review", "解析不确定，需人工确认：" + parsed.reasons.join("；"), 0, parsed.raw.length, parsed.raw.slice(0, 24)));
    }
    checkDotSpaces(parsed, rules, issues);
    checkPunctuation(parsed, rules, issues);
    checkAuthors(parsed, rules, issues);
    checkFields(parsed, rules, issues);
    var status = "ok";
    if (issues.some(function (x) { return x.level === "review"; })) status = "review";
    else if (issues.some(function (x) { return x.level === "warn"; })) status = "warn";
    else if (issues.length) status = "info";
    return { parsed: parsed, issues: issues, status: status };
  }

  function checkList(entries, rules) {
    rules = mergeRules(defaultRules("2025"), rules || {});
    var results = entries.map(function (e) { return checkEntry(e, rules); });
    if (rules.checkNumbering) {
      var seen = {};
      var nums = [];
      results.forEach(function (r, i) {
        var n = r.parsed.number;
        if (n == null) return;
        nums.push(n);
        if (seen[n]) {
          r.issues.push(issue("dup-number", "warn", "顺序编码 [" + n + "] 重复", 0, Math.min(6, r.parsed.raw.length), "[" + n + "]"));
          r.status = r.status === "ok" ? "warn" : r.status;
        }
        seen[n] = true;
        if (i > 0 && results[i - 1].parsed.number != null && n > results[i - 1].parsed.number + 1) {
          r.issues.push(issue("skip-number", "info", "顺序编码从 [" + results[i - 1].parsed.number + "] 跳到 [" + n + "]", 0, Math.min(6, r.parsed.raw.length), "[" + n + "]"));
          if (r.status === "ok") r.status = "info";
        }
      });
    }
    return results;
  }

  function joinAuthors(names, truncated, lang, rules) {
    var scheme = schemeOf(rules);
    var comma = expectedComma("authorComma", lang, scheme);
    var sep = comma.char + (comma.spaceAfter ? " " : "");
    var shown = names.slice(0, rules.authorTruncation && names.length > rules.maxAuthorsListed ? rules.maxAuthorsListed : names.length);
    var text = shown.join(sep);
    if (rules.authorTruncation && names.length > rules.maxAuthorsListed) {
      var etc = lang === "en" ? "et al." : "等";
      var etcComma = expectedComma("etcComma", lang, scheme);
      text += etcComma.char + (etcComma.spaceAfter ? " " : "") + etc;
    } else if (truncated) {
      var etc2 = lang === "en" ? "et al." : "等";
      var etcComma2 = expectedComma("etcComma", lang, scheme);
      text += etcComma2.char + (etcComma2.spaceAfter ? " " : "") + etc2;
    }
    return text;
  }

  function rewriteSurname(name, style) {
    if (!isWesternName(name)) return name;
    var parts = name.trim().split(/\s+/);
    if (parts.length === 1) {
      if (style === "all-caps") return parts[0].toUpperCase();
      if (surnameIsAllCaps(parts[0])) return toInitialCapSurname(parts[0]);
      return parts[0];
    }
    var sur = westernSurname(name);
    var given = name.slice(sur.length).trim();
    if (style === "all-caps") sur = sur.toUpperCase();
    else if (style === "initial-cap" && surnameIsAllCaps(sur)) sur = toInitialCapSurname(sur);
    return (sur + " " + given).trim();
  }

  function applyDotSpaces(text) {
    var prot = maskProtected(text);
    var masked = prot.masked;
    var out = "";
    for (var i = 0; i < masked.length; i++) {
      out += masked[i];
      if (masked[i] !== ".") continue;
      var prev = masked[i - 1] || "";
      var next = masked[i + 1] || "";
      if (/\d/.test(prev) && /\d/.test(next)) continue;
      if (!next || next === " " || next === "\n" || next === "\u0000") continue;
      if (/[A-Za-z0-9\u3400-\u9fff《“"\[]/.test(next)) out += " ";
    }
    return unmask(out, prot.slots);
  }

  function rewriteTitle(title, lang, rules) {
    var scheme = schemeOf(rules);
    var exp = expectedColon("subtitleColon", lang, scheme);
    return String(title || "").replace(/[:：]\s*/, exp.char + (exp.spaceAfter ? " " : ""));
  }

  function rewriteRest(rest, parsed, rules) {
    var lang = parsed.language;
    var scheme = schemeOf(rules);
    var text = String(rest || "");
    var prot = maskProtected(text);
    var work = prot.masked;
    var type = parsed.type;

    if (parsed.restInfo && parsed.restInfo.place) {
      var pc = expectedColon("placeColon", lang, scheme);
      work = work.replace(/([^:：]{1,30})\s*[:：]\s*/, function (all, place) {
        if (/https?/i.test(place) || /\u0000P/.test(place)) return all;
        return place.trim() + pc.char + (pc.spaceAfter ? " " : "");
      });
    }
    var yc = expectedComma("yearComma", lang, scheme);
    work = work.replace(/\s*[,，]\s*((?:19|20)\d{2})/g, yc.char + (yc.spaceAfter ? " " : "") + "$1");
    var vc = expectedComma("volumeComma", lang, scheme);
    work = work.replace(/((?:19|20)\d{2})\s*[,，]\s*(\d+)/g, "$1" + vc.char + (vc.spaceAfter ? " " : "") + "$2");
    var pageC = expectedColon("pageColon", lang, scheme);
    work = work.replace(/\s*[:：]\s*([0-9A-Za-z]+(?:\s*[-–—]\s*[0-9A-Za-z]+)?)/g, function (all, pages, offset, src) {
      var before = src.slice(Math.max(0, offset - 8), offset);
      if (!/\d|\)|）/.test(before) && !/(?:19|20)\d{2}\s*$/.test(before)) return all;
      return pageC.char + (pageC.spaceAfter ? " " : "") + pages;
    });
    var wantFullParen = scheme.issueParen === "full" || (scheme.issueParen === "zh-full-en-half" && lang !== "en");
    if (wantFullParen) {
      work = work.replace(/\((\d[^)]*)\)/g, "（$1）");
    } else {
      work = work.replace(/（(\d[^）]*)）/g, "($1)");
    }
    return unmask(work, prot.slots);
  }

  function suggestFix(entry, rules) {
    rules = mergeRules(defaultRules("2025"), rules || {});
    var parsed = parseEntry(entry);
    var original = String(entry || "").trim();
    if (!parsed.type) {
      return {
        original: original,
        suggested: original,
        changed: false,
        reviewOnly: true,
        notes: ["解析不确定，未自动改写。请人工确认后再编辑。全部接受默认跳过本条。"]
      };
    }
    var notes = [];
    var prefixMatch = original.match(/^(\s*(?:\[\d+\]|\d+[\.、．])\s*)/);
    var number = prefixMatch ? prefixMatch[1] : (parsed.number != null ? "[" + parsed.number + "]" : "");
    var names = parsed.authorInfo.names.map(function (n) {
      return rewriteSurname(n, rules.westernSurnameStyle);
    });
    var authors = parsed.authors ? joinAuthors(names, parsed.authorInfo.truncated, parsed.language, rules) : "";
    var title = rewriteTitle(parsed.title, parsed.language, rules);
    var typeTag = parsed.type ? parsed.type.raw.replace(/\[([a-z]+)/i, function (_, t) { return "[" + t.toUpperCase(); }) : "";
    var rest = parsed.rest ? rewriteRest(parsed.rest, parsed, rules) : "";
    var suggested = number;
    if (authors) suggested += authors + ". ";
    suggested += title;
    if (typeTag) suggested += typeTag + ". ";
    suggested += rest;
    suggested = applyDotSpaces(suggested).replace(/[ \t]+/g, " ").replace(/ \./g, ".").trim();
    if (parsed.restInfo && rules.checkPublicationPlace && parsed.type && PLACE_TYPES[parsed.type.type] && !parsed.restInfo.place) {
      notes.push("缺出版地/保存地，未自动补写，请手工编辑。");
    }
    if (parsed.uncertain) notes.push("部分字段解析不确定，建议逐处核对 Diff。全部接受默认跳过本条，需单条确认。");
    return {
      original: original,
      suggested: suggested,
      changed: suggested !== original,
      reviewOnly: !!parsed.uncertain,
      notes: notes
    };
  }

  function diffChars(a, b) {
    a = String(a || "");
    b = String(b || "");
    var n = a.length;
    var m = b.length;
    if (n * m > 250000) {
      return simpleDiff(a, b);
    }
    var dp = [];
    var i, j;
    for (i = 0; i <= n; i++) {
      dp[i] = new Array(m + 1);
      dp[i][0] = i;
    }
    for (j = 0; j <= m; j++) dp[0][j] = j;
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1];
        else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    var ops = [];
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
        ops.push({ type: "eq", text: a[i - 1] });
        i--; j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] <= dp[i - 1][j] && dp[i][j - 1] <= dp[i - 1][j - 1])) {
        ops.push({ type: "ins", text: b[j - 1] });
        j--;
      } else if (i > 0 && (j === 0 || dp[i - 1][j] <= dp[i][j - 1])) {
        ops.push({ type: "del", text: a[i - 1] });
        i--;
      } else {
        ops.push({ type: "del", text: a[i - 1] });
        ops.push({ type: "ins", text: b[j - 1] });
        i--; j--;
      }
    }
    ops.reverse();
    return mergeOps(ops);
  }

  function simpleDiff(a, b) {
    var i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    var ja = a.length - 1;
    var jb = b.length - 1;
    while (ja >= i && jb >= i && a[ja] === b[jb]) {
      ja--; jb--;
    }
    var ops = [];
    if (i) ops.push({ type: "eq", text: a.slice(0, i) });
    if (ja >= i) ops.push({ type: "del", text: a.slice(i, ja + 1) });
    if (jb >= i) ops.push({ type: "ins", text: b.slice(i, jb + 1) });
    if (ja + 1 < a.length) ops.push({ type: "eq", text: a.slice(ja + 1) });
    return ops;
  }

  function mergeOps(ops) {
    var out = [];
    ops.forEach(function (op) {
      if (out.length && out[out.length - 1].type === op.type) out[out.length - 1].text += op.text;
      else out.push({ type: op.type, text: op.text });
    });
    return out;
  }

  function hangingHtml(lines) {
    var items = (lines || []).map(function (line) {
      return '<p style="margin:0 0 0.4em 2em;text-indent:-2em;line-height:1.6;">' +
        escapeHtml(line) + "</p>";
    }).join("");
    return '<div style="font-family:SimSun,Songti SC,serif;font-size:12pt;">' + items + "</div>";
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function analyze(raw, rules) {
    var split = splitEntries(raw);
    var entries = split.entries.slice(0, 200);
    var results = checkList(entries, rules);
    return {
      format: split.format,
      truncated: split.entries.length > 200,
      total: split.entries.length,
      entries: entries,
      results: results
    };
  }

  return {
    TYPE_CODES: TYPE_CODES,
    CARRIER_CODES: CARRIER_CODES,
    SCHEMES: SCHEMES,
    defaultRules: defaultRules,
    mergeRules: mergeRules,
    parseCustomRules: parseCustomRules,
    detectFormat: detectFormat,
    splitEntries: splitEntries,
    parseEntry: parseEntry,
    checkEntry: checkEntry,
    checkList: checkList,
    suggestFix: suggestFix,
    diffChars: diffChars,
    hangingHtml: hangingHtml,
    maskProtected: maskProtected,
    analyze: analyze,
    looksEnglishEntry: looksEnglishEntry
  };
});
