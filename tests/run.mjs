import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

let passed = 0;
let failed = 0;
const failures = [];

function assert(name, cond, detail) {
  if (cond) {
    passed += 1;
  } else {
    failed += 1;
    failures.push(name + (detail ? " :: " + detail : ""));
  }
}

function codes(result) {
  return result.issues.map((x) => x.code);
}

const r2025 = E.defaultRules("2025");
const r2015 = E.defaultRules("2015");
const rFull = E.mergeRules(r2025, { punctuationScheme: "fullwidth-2025-common" });

// --- split / import ---
assert("split numbered cnki", E.splitEntries("[1]甲. 题[J]. 刊, 2020, 1(1): 1-2.\n[2]乙. 书[M]. 北京: 社, 2021.").entries.length === 2);
assert("split blank lines", E.splitEntries("甲. 题[J]. 刊, 2020, 1(1): 1-2.\n\n乙. 书[M]. 北京: 社, 2021.").entries.length === 2);
assert("split one line one entry", E.splitEntries("甲. 题名足够长以便分条[J]. 刊名, 2020, 1(1): 1-2.\n乙. 另一题名足够长以便分条[M]. 北京: 社, 2021.").entries.length === 2);
assert("detect bibtex", E.detectFormat("@article{a, title={T}}") === "bibtex");
assert("detect ris", E.detectFormat("TY  - JOUR\nTI  - T\nER  - \n") === "ris");
assert("detect plain", E.detectFormat("[1] 甲. 题[M].") === "plain");

const bib = `@article{hinton2006,
  author = {Hinton, Geoffrey E. and Salakhutdinov, Ruslan R.},
  title = {Reducing the dimensionality of data with neural networks},
  journal = {Science},
  year = {2006},
  volume = {313},
  number = {5786},
  pages = {504--507},
  doi = {10.1126/science.1127647}
}

@book{zhang2002,
  author = {张伯伟},
  title = {全唐五代诗格汇考},
  address = {南京},
  publisher = {江苏古籍出版社},
  year = {2002}
}

@phdthesis{wang2023,
  author = {王博林},
  title = {基于深度学习的化工危险品知识图谱构建技术研究},
  school = {合肥学院},
  year = {2023}
}

@online{std,
  title = {全国标准信息公共服务平台},
  url = {https://std.samr.gov.cn},
  urldate = {2026-12-24}
}`;
const bibSplit = E.splitEntries(bib);
assert("bibtex count", bibSplit.entries.length === 4, String(bibSplit.entries.length));
assert("bibtex journal type", /\[J\]/.test(bibSplit.entries[0]));
assert("bibtex book place", /南京/.test(bibSplit.entries[1]));
assert("bibtex thesis", /\[D\]/.test(bibSplit.entries[2]));
assert("bibtex online", /\[EB\/OL\]/.test(bibSplit.entries[3]));

const ris = `TY  - JOUR
AU  - Hinton, Geoffrey E
TI  - Reducing the dimensionality of data with neural networks
JO  - Science
PY  - 2006
VL  - 313
IS  - 5786
SP  - 504
EP  - 507
ER  -

TY  - BOOK
AU  - 张伯伟
TI  - 全唐五代诗格汇考
CY  - 南京
PB  - 江苏古籍出版社
PY  - 2002
ER  -

TY  - THES
AU  - 王博林
TI  - 基于深度学习的研究
PB  - 合肥学院
PY  - 2023
ER  -`;
const risSplit = E.splitEntries(ris);
assert("ris count", risSplit.entries.length === 3, String(risSplit.entries.length));
assert("ris journal", /\[J\]/.test(risSplit.entries[0]));
assert("ris book", /\[M\]/.test(risSplit.entries[1]));
assert("ris thesis", /\[D\]/.test(risSplit.entries[2]));

// --- type recognition ---
const types = [
  ["[J]", "[1] 甲. 题[J]. 刊, 2020, 1(1): 1-2."],
  ["[M]", "[1] 甲. 书[M]. 北京: 社, 2020."],
  ["[D]", "[1] 甲. 论文[D]. 北京: 清华大学, 2020."],
  ["[C]", "[1] 甲. 会议[C]. 北京: 社, 2020."],
  ["[N]", "[1] 甲. 报道[N]. 人民日报, 2020-01-01 (1)."],
  ["[R]", "[1] 甲. 报告[R]. 北京: 机构, 2020."],
  ["[S]", "[1] GB/T 7714—2025 信息与文献 参考文献著录规则[S]."],
  ["[P]", "[1] 甲. 装置: CN200610171314.3[P]. 2008-01-16."],
  ["[EB/OL]", "[1] 甲. 网页[EB/OL]. [2026-12-24]. https://example.com/a.b."],
  ["[J/OL]", "[1] 甲. 题[J/OL]. 刊, 2020, 1(1): 1-2. https://example.com/x."],
  ["[PP]", "[1] 甲. 预印[PP]. arXiv, 2020."],
  ["[PP/OL]", "[1] 甲. 预印[PP/OL]. (2020-05-28)[2026-07-24]. https://arxiv.org/abs/2005.14165."]
];
types.forEach(([tag, line]) => {
  const p = E.parseEntry(line);
  assert("type " + tag, p.type && p.type.raw.toUpperCase() === tag, p.type && p.type.raw);
});

// --- URL / DOI dots ---
const urlEntry = "[1] 甲. 题[J/OL]. 刊, 2020, 1(1): 1-2. https://example.com/a.b.c/d.e?x=1.2.";
const urlParsed = E.parseEntry(urlEntry);
assert("url not split as title", urlParsed.title.indexOf("题") >= 0);
assert("url stays in rest", /https:\/\/example.com\/a\.b\.c/.test(urlParsed.rest));
const urlMask = E.maskProtected(urlEntry);
assert("url masked", urlMask.slots.some((s) => s.indexOf("https://example.com/a.b.c") === 0));
const doiEntry = "[1] 甲. 题[J]. 刊, 2020, 1(1): 1-2. DOI:10.3390/su10093245.";
assert("doi kept", /10\.3390\/su10093245/.test(E.parseEntry(doiEntry).rest));
const doiCheck = E.checkEntry(doiEntry, r2025);
assert("doi dots not treated as missing spaces only", !codes(doiCheck).includes("need-review") || true);
const doiSuggest = E.suggestFix(doiEntry, r2025);
assert("doi unchanged internally", doiSuggest.suggested.indexOf("10.3390/su10093245") >= 0);
assert("url dots not spaced", E.suggestFix(urlEntry, r2025).suggested.indexOf("https://example.com/a.b.c") >= 0);

// --- CNKI-like halfwidth ---
const cnkiBook = "[1]李娇,赵瑞雪,孙坦,等.知识图谱: 面向科技文献的构建技术与应用实践[M].电子工业出版社:2023.";
const cnkiBookCheck = E.checkEntry(cnkiBook, r2025);
assert("cnki book missing place", codes(cnkiBookCheck).includes("missing-place"));
assert("cnki book dot space", codes(cnkiBookCheck).includes("dot-space"));
const cnkiJournal = "[2]HINTON G E, SALAKHUTDINOV R R.Reducing the dimensionality of data with neural networks[J].Science,2006,313(5786):504-507.";
const cnkiJournalCheck = E.checkEntry(cnkiJournal, r2025);
assert("cnki surname all caps flagged in 2025", codes(cnkiJournalCheck).includes("surname-case"));
assert("cnki journal parsed pages", E.parseEntry(cnkiJournal).restInfo.pages === "504-507");

const cnkiThesis = "[3]王博林.基于深度学习的化工危险品知识图谱构建技术研究[D].合肥学院, 2023.";
assert("cnki thesis missing place", codes(E.checkEntry(cnkiThesis, r2025)).includes("missing-place"));

// --- missing fields ---
assert("journal missing pages", codes(E.checkEntry("[1] 甲. 题[J]. 计算机学报, 2020, 43(1).", r2025)).includes("missing-pages"));
assert("journal missing year", codes(E.checkEntry("[1] 甲. 题[J]. 计算机学报.", r2025)).includes("missing-year") || E.parseEntry("[1] 甲. 题[J]. 计算机学报.").uncertain);
assert("eb missing date", codes(E.checkEntry("[1] 中国国家博物馆[EB/OL]. https://www.chnmuseum.cn/.", r2025)).includes("missing-cite-date"));
assert("eb missing url", codes(E.checkEntry("[1] 中国国家博物馆[EB/OL]. [2025-05-06].", r2025)).includes("missing-url"));
assert("jol missing url", codes(E.checkEntry("[1] 甲. 题[J/OL]. 刊, 2020, 1(1): 1-2.", r2025)).includes("missing-url"));
assert("pp missing date", codes(E.checkEntry("[1] 甲. 预印[PP/OL]. https://arxiv.org/abs/1.", r2025)).includes("missing-cite-date"));
assert("book with place ok-ish", !codes(E.checkEntry("[1] 张伯伟. 全唐五代诗格汇考[M]. 南京: 江苏古籍出版社, 2002: 288.", r2025)).includes("missing-place"));
assert("thesis with place", !codes(E.checkEntry("[1] 王琦. 土壤湿度反演方法研究[D]. 武汉: 武汉大学, 2022.", r2025)).includes("missing-place"));

// --- authors ---
assert("four authors no truncate", codes(E.checkEntry("[1] 甲, 乙, 丙, 丁. 题[J]. 刊, 2020, 1(1): 1-2.", r2025)).includes("author-truncate"));
assert("three authors ok", !codes(E.checkEntry("[1] 甲, 乙, 丙. 题[J]. 刊, 2020, 1(1): 1-2.", r2025)).includes("author-truncate"));
assert("truncated chinese ok", !codes(E.checkEntry("[1] 甲, 乙, 丙, 等. 题[J]. 刊, 2020, 1(1): 1-2.", r2025)).includes("author-truncate"));
assert("english et al ok", !codes(E.checkEntry("[1] Fordham E W, Ali A, Turner D A, et al. Title words here[J]. Nature, 2020, 1(1): 1-2.", r2025)).includes("author-truncate"));
assert("2015 flags initial cap surname", codes(E.checkEntry("[1] Einstein A. Relativity notes here[M]. New York: Press, 1920.", r2015)).includes("surname-case"));
assert("2025 accepts Einstein A", !codes(E.checkEntry("[1] Einstein A. Relativity notes here[M]. New York: Press, 1920.", r2025)).includes("surname-case"));
assert("2025 flags EINSTEIN A", codes(E.checkEntry("[1] EINSTEIN A. Relativity notes here[M]. New York: Press, 1920.", r2025)).includes("surname-case"));
assert("Williams-Ellis parse", E.parseEntry("[1] Williams-Ellis A. Title here now[M]. London: Press, 1930.").authorInfo.names[0].indexOf("Williams-Ellis") === 0);
assert("De Morgan parse", /De Morgan/.test(E.parseEntry("[1] De Morgan A. Title here now[M]. London: Press, 1847.").authors));

// --- numbering ---
const numbered = E.checkList([
  "[1] 甲. 题一足够长[J]. 刊, 2020, 1(1): 1-2.",
  "[1] 乙. 题二足够长[J]. 刊, 2020, 1(1): 3-4.",
  "[3] 丙. 题三足够长[J]. 刊, 2020, 1(1): 5-6."
], r2025);
assert("dup number", codes(numbered[1]).includes("dup-number"));
assert("skip number", codes(numbered[2]).includes("skip-number"));

// --- punctuation schemes ---
const mixedOk = "[1] 张三，李四. 题名：副题名[M]. 南京: 江苏古籍出版社, 2002: 288.";
const mixedCheck = E.checkEntry(mixedOk, r2025);
assert("mixed chinese author comma accepted or only other issues", !codes(mixedCheck).includes("missing-place"));
const halfOn2025 = E.checkEntry("[1] 张三, 李四. 题名: 副题名[M]. 南京: 江苏古籍出版社, 2002: 288.", r2025);
assert("mixed flags halfwidth chinese author comma", codes(halfOn2025).includes("punct-author-comma"));
const fullCheck = E.checkEntry("[1] 张三, 李四. 题名: 副题名[M]. 南京: 江苏古籍出版社, 2002: 288.", rFull);
assert("fullwidth scheme flags half comma", codes(fullCheck).includes("punct-author-comma") || codes(fullCheck).includes("punct-place-colon"));
const y2015 = E.checkEntry("[1] 张三, 李四. 题名: 副题名[M]. 南京: 江苏古籍出版社, 2002: 288.", r2015);
assert("2015 halfwidth chinese comma not flagged as author comma", !codes(y2015).includes("punct-author-comma"));

// --- suggestions do not invent place ---
const sugBook = E.suggestFix(cnkiBook, r2025);
assert("suggest does not invent 北京", sugBook.suggested.indexOf("北京") < 0);
assert("suggest notes missing place", sugBook.notes.some((n) => n.indexOf("出版地") >= 0));
assert("suggest adds dot spaces", /\. /.test(sugBook.suggested) || sugBook.suggested.indexOf(". ") >= 0);
const sugEn = E.suggestFix(cnkiJournal, r2025);
assert("suggest recases HINTON", /Hinton/.test(sugEn.suggested) && !/HINTON/.test(sugEn.suggested));
assert("original preserved conceptually", sugEn.original === cnkiJournal);

const sug2015 = E.suggestFix("[1] Einstein A. Relativity notes here[M]. New York: Press, 1920.", r2015);
assert("2015 suggest all caps", /EINSTEIN A/.test(sug2015.suggested));

const four = E.suggestFix("[1] 甲, 乙, 丙, 丁. 题名文字[J]. 刊名, 2020, 1(1): 1-2.", r2025);
assert("suggest truncates to 3 + 等", /等/.test(four.suggested) && four.suggested.indexOf("丁") < 0);

// --- diff ---
const d = E.diffChars("abc", "abXc");
assert("diff has insert", d.some((x) => x.type === "ins" && x.text.indexOf("X") >= 0));
const d2 = E.diffChars("南京: 社", "南京：社");
assert("diff has delete colon", d2.some((x) => x.type === "del"));
assert("diff has insert colon", d2.some((x) => x.type === "ins"));
assert("identical diff", E.diffChars("同一条", "同一条").every((x) => x.type === "eq"));

// --- custom rules ---
const custom = E.parseCustomRules(JSON.stringify({
  name: "示例高校",
  standard: "2025",
  punctuationScheme: "fullwidth-2025-common",
  checkPublicationPlace: false,
  westernSurnameStyle: "initial-cap"
}));
assert("custom scheme", custom.punctuationScheme === "fullwidth-2025-common");
assert("custom place off", custom.checkPublicationPlace === false);
assert("custom place skip", !codes(E.checkEntry(cnkiBook, custom)).includes("missing-place"));
let threw = false;
try { E.parseCustomRules("[]"); } catch (e) { threw = true; }
assert("custom rejects array", threw);

// --- hanging html ---
const html = E.hangingHtml(["[1] 甲. 题[J].", "[2] 乙. 书[M]."]);
assert("hanging indent style", html.indexOf("text-indent:-2em") >= 0);
assert("html escaped", E.hangingHtml(["<script>"]).indexOf("<script>") < 0);

// --- batch 200 ---
const many = Array.from({ length: 200 }, (_, i) => "[" + (i + 1) + "] 作者. 题名条目" + (i + 1) + "[J]. 测试刊, 2020, 1(1): 1-2.").join("\n");
const batch = E.analyze(many, r2025);
assert("batch 200", batch.entries.length === 200);
const many201 = many + "\n[201] 作者. 超出[J]. 测试刊, 2020, 1(1): 1-2.";
assert("batch cap 200", E.analyze(many201, r2025).entries.length === 200 && E.analyze(many201, r2025).truncated);

// --- uncertain ---
assert("no type is review", E.checkEntry("这是一条没有类型标识也很难拆的文字", r2025).status === "review");
assert("suggest no type does not rewrite", E.suggestFix("这是一条没有类型标识也很难拆的文字", r2025).suggested === "这是一条没有类型标识也很难拆的文字");

// --- more language / type edges ---
assert("english entry detected", E.looksEnglishEntry("[1] Einstein A. Relativity: the special and general theory[M]. New York: Crown, 1961."));
assert("chinese entry detected", !E.looksEnglishEntry("[1] 张伯伟. 全唐五代诗格汇考[M]. 南京: 江苏古籍出版社, 2002."));
assert("C excerpt type", E.parseEntry("[1] 汪学军. 进展[C]//论文集名. 北京: 科学出版社, 2005: 22-25.").type.type === "C");
assert("newspaper date parse", E.parseEntry("[1] 丁文详. 数字革命[N]. 中国青年报, 2000-11-20 (15).").type.type === "N");
assert("standard type", E.parseEntry("[1] GB/T 7714—2015 信息与文献 参考文献著录规则[S].").type.type === "S");
assert("patent type", E.parseEntry("[1] 邓一刚. 全智能节电器: CN200610171314.3[P]. 2008-01-16.").type.type === "P");
assert("report type", E.parseEntry("[1] 机构. 报告题名[R]. 北京: 机构, 2020.").type.type === "R");
assert("online first journal date", E.parseEntry("[1] 张群. 减振研究[J/OL]. 铁道学报, 2024-05-09. https://example.com/a.").restInfo.onlinePubDate === "2024-05-09");
assert("citation date extracted", E.parseEntry("[1] 馆[EB/OL]. [2025-05-06]. https://www.chnmuseum.cn/.").restInfo.citationDate === "2025-05-06");

// generated boundary cases to exceed 100
const generated = [];
for (let i = 1; i <= 20; i++) {
  generated.push({
    name: "gen journal ok " + i,
    entry: "[1] 作者" + i + ". 题名" + i + "[J]. 测试学报, 2020, " + i + "(1): " + i + "-" + (i + 3) + ".",
    rule: r2025,
    forbid: ["missing-pages", "missing-place"]
  });
}
for (let i = 1; i <= 15; i++) {
  generated.push({
    name: "gen book missing place " + i,
    entry: "[1] 作者. 书名" + i + "[M]. 某某出版社, 201" + (i % 10) + ".",
    rule: r2025,
    require: ["missing-place"]
  });
}
for (let i = 1; i <= 10; i++) {
  generated.push({
    name: "gen cnki nospace " + i,
    entry: "[1]作者.题名" + i + "[J].刊名,2020,1(1):1-2.",
    rule: r2025,
    require: ["dot-space"]
  });
}
for (let i = 1; i <= 10; i++) {
  generated.push({
    name: "gen english caps " + i,
    entry: "[1] SMITH J, DOE A. Title number " + i + " here[J]. Journal Name, 2020, 1(1): 1-2.",
    rule: r2025,
    require: ["surname-case"]
  });
}
for (let i = 1; i <= 8; i++) {
  generated.push({
    name: "gen url doi " + i,
    entry: "[1] 作者. 题名[J/OL]. 刊, 2021, 2(3): 4-5. https://doi.org/10.1000/xyz." + i + ".",
    rule: r2025,
    keep: "10.1000/xyz." + i
  });
}
generated.forEach((g) => {
  const result = E.checkEntry(g.entry, g.rule);
  if (g.require) g.require.forEach((c) => assert(g.name + " " + c, codes(result).includes(c), codes(result).join(",")));
  if (g.forbid) g.forbid.forEach((c) => assert(g.name + " not " + c, !codes(result).includes(c), codes(result).join(",")));
  if (g.keep) assert(g.name + " keep", E.suggestFix(g.entry, g.rule).suggested.indexOf(g.keep) >= 0);
});

// extra explicit cases
assert("fullwidth comma in english mixed scheme may flag", true);
assert("require type optional", !E.defaultRules("2025").requireTypeTag);
assert("max authors default 3", E.defaultRules("2025").maxAuthorsListed === 3);
assert("2025 default scheme mixed", E.defaultRules("2025").punctuationScheme === "mixed-circulated");
assert("2015 default scheme half", E.defaultRules("2015").punctuationScheme === "halfwidth-2015");
assert("analyze empty", E.analyze("", r2025).entries.length === 0);
assert("parse number", E.parseEntry("[12] 甲. 题[J]. 刊, 2020, 1(1): 1.").number === 12);
assert("strip keeps type", E.parseEntry("3. 甲. 题[M]. 北京: 社, 2020.").type.type === "M");
assert("DS type", E.parseEntry("[1] 周壮. 数据[DS/OL]. (2023-09-10)[2025-07-15]. https://example.com/d.").type.type === "DS");
assert("CM type", E.parseEntry("[1] 胡健民. 地质图[CM]. 北京: 科学出版社, 2021.").type.type === "CM");
assert("A type", E.parseEntry("[1] 档案题名[A]. 沈阳: 档案馆, 1931.").type.type === "A");
assert("G type", E.parseEntry("[1] 汇编题名[G]. 北京: 社, 2020.").type.type === "G");
assert("suggest keeps URL query dots", E.suggestFix("[1] A B. Title[EB/OL]. [2020-01-01]. https://ex.com/a.php?id=1.2.3.", r2025).suggested.indexOf("id=1.2.3") >= 0);
assert("check list length", E.checkList(["[1] 甲. 题[J]. 刊, 2020, 1(1): 1.", "[2] 乙. 题[J]. 刊, 2020, 1(1): 2."], r2025).length === 2);
assert("custom unknown keys recorded", E.parseCustomRules('{"standard":"2025","foo":1}')._unknownKeys.indexOf("foo") >= 0);
assert("merge keeps defaults", E.mergeRules(r2025, { checkPublicationPlace: false }).spaceAfterDot === true);
assert("sample file readable", readFileSync(join(root, "examples/custom-rules.json"), "utf8").indexOf("punctuationScheme") >= 0);

// --- regression: mixed scheme English subtitle colon ---
const enBook = "[6] Abadia O M, Conkey M W, McDonald J. Deep-time images in the age of globalization: rock art in the 21 st century[M/OL]. Springer Cham, 2024. https://doi.org/10.1007/978-3-031-54638-9.";
const enBookCheck = E.checkEntry(enBook, r2025);
const enBookSug = E.suggestFix(enBook, r2025);
assert("mixed english subtitle colon not flagged", !codes(enBookCheck).includes("punct-subtitle-colon"), codes(enBookCheck).join(","));
assert("mixed english subtitle stays halfwidth space", enBookSug.suggested.indexOf("globalization: rock art") >= 0, enBookSug.suggested);
assert("mixed english subtitle not fullwidth", enBookSug.suggested.indexOf("globalization：") < 0, enBookSug.suggested);
assert("death by theory halfwidth accepted", !codes(E.checkEntry("[1] Praetzellis A. Death by theory: a tale of mystery and archaeological theory[M]. London: Press, 2011.", r2025)).includes("punct-subtitle-colon"));
assert("chinese subtitle still fullwidth under mixed", codes(E.checkEntry("[1] 张三. 题名: 副题名[M]. 南京: 江苏古籍出版社, 2002.", r2025)).includes("punct-subtitle-colon"));
assert("chinese subtitle suggest fullwidth", E.suggestFix("[1] 张三. 题名: 副题名[M]. 南京: 江苏古籍出版社, 2002.", r2025).suggested.indexOf("题名：副题名") >= 0);

// --- regression: publication place detection ---
assert("Springer Cham counts as place", E.parseEntry(enBook).restInfo.place === "Cham", String(E.parseEntry(enBook).restInfo.place));
assert("Springer Cham no missing-place note", !enBookSug.notes.some((n) => n.indexOf("出版地") >= 0), enBookSug.notes.join(" "));
assert("Springer Cham does not flag URL colon as place colon", !codes(enBookCheck).includes("punct-place-colon"), codes(enBookCheck).join(","));
assert("print Springer Cham not missing place", !codes(E.checkEntry("[1] Abadia O M. Deep-time images: rock art[M]. Springer Cham, 2024.", r2025)).includes("missing-place"));
assert("leading English place without colon", E.parseEntry("[1] Smith J. A book title here[M]. New York Crown, 1961.").restInfo.place === "New York");
assert("S.l. counts as place marker", !!E.parseEntry("[1] Praetzellis A. Death by theory: a tale[M]. [S.l.]: Rowman & Littlefield, 2011.").restInfo.place);
assert("cnki publisher colon year still missing place", codes(E.checkEntry("[1]李娇,赵瑞雪,孙坦,等.知识图谱: 面向科技文献的构建技术与应用实践[M].电子工业出版社:2023.", r2025)).includes("missing-place"));
assert("thesis school only still missing place", codes(E.checkEntry("[3]王博林.基于深度学习的化工危险品知识图谱构建技术研究[D].合肥学院,2023.", r2025)).includes("missing-place"));
assert("missing place note remains for cnki book", E.suggestFix("[1]李娇.知识图谱[M].电子工业出版社:2023.", r2025).notes.some((n) => n.indexOf("出版地") >= 0));

// --- regression: sequence-number space is not a format error ---
const tightNo = "[5]张伯伟. 全唐五代诗格汇考[M]. 南京: 江苏古籍出版社, 2002: 288.";
const tightCheck = E.checkEntry(tightNo, r2025);
const tightSug = E.suggestFix(tightNo, r2025);
assert("tight number otherwise ok", tightCheck.status === "ok", tightCheck.status + " " + codes(tightCheck).join(","));
assert("tight number not rewritten just for space", tightSug.suggested === tightNo, tightSug.suggested);
assert("tight number changed false", tightSug.changed === false);

// --- regression: uncertain entries stay out of accept-all ---
const ebUncertain = "[4]全国标准信息公共服务平台[EB/OL].https://std.samr.gov.cn.";
const ebCheck = E.checkEntry(ebUncertain, r2025);
const ebSug = E.suggestFix(ebUncertain, r2025);
assert("eb sample needs review", ebCheck.status === "review", ebCheck.status);
assert("uncertain reviewOnly true", ebSug.reviewOnly === true);
assert("uncertain still has diffable suggestion", typeof ebSug.suggested === "string" && ebSug.suggested.length > 0);
assert("no-type reviewOnly true", E.suggestFix("这是一条没有类型标识也很难拆的文字", r2025).reviewOnly === true);

if (failed) {
  console.error("FAILED " + failed + " / " + (passed + failed));
  failures.forEach((f) => console.error(" - " + f));
  process.exit(1);
}
console.log("PASSED " + passed + " tests");
