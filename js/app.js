(function () {
  "use strict";

  var E = window.GbtEngine;
  var state = {
    rules: E.defaultRules("2025"),
    items: [],
    analyzed: false
  };

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    "[1]李娇,赵瑞雪,孙坦,等.知识图谱: 面向科技文献的构建技术与应用实践[M].电子工业出版社:2023.",
    "[2]HINTON G E, SALAKHUTDINOV R R.Reducing the dimensionality of data with neural networks[J].Science,2006,313(5786):504-507.",
    "[3]王博林.基于深度学习的化工危险品知识图谱构建技术研究[D].合肥学院,2023.",
    "[4]全国标准信息公共服务平台[EB/OL].https://std.samr.gov.cn.",
    "[5]张伯伟. 全唐五代诗格汇考[M]. 南京: 江苏古籍出版社, 2002: 288.",
    "[6]肖玲, 张雪, 王永. 数据要素的统计测算方法探究[PP/OL]. PSSXiv (2024-07-02) [2024-09-30]. https://zsyyb.cn/abs/202408.01096.",
    "[6]重复编号示例[J]. 测试刊, 2020, 1(1): 1-2."
  ].join("\n");

  function currentRules() {
    var rules = E.mergeRules(state.rules, {
      standard: $("standard").value,
      punctuationScheme: $("scheme").value,
      westernSurnameStyle: $("surname").value
    });
    state.rules = rules;
    return rules;
  }

  function schemeHint() {
    var scheme = $("scheme").value;
    var map = {
      "mixed-circulated": "默认方案。依据：流传 2025 附录 B 示例呈现混合宽度；第 6.2 条未写「宽度」；二手资料说法不一。核对日期 2026-12-24。",
      "fullwidth-2025-common": "常见解读方案：结构逗号、冒号、分号、圆括号按全角处理。这是二手解读，不是已核实的官方明文。",
      "halfwidth-2015": "2015 常见半角方案，结构标点用半角，并在半角逗号、冒号后保留空格。",
      "journal-zh-full-en-half": "对应部分期刊自称依据 2025 版的写法：中文全角、英文半角。属于期刊体例，不是已核实的国家标准原文。"
    };
    $("scheme-hint").textContent = map[scheme] || "";
  }

  function syncStandardDefaults() {
    var std = $("standard").value;
    if (std === "2015") {
      $("scheme").value = "halfwidth-2015";
      $("surname").value = "all-caps";
    } else {
      $("scheme").value = "mixed-circulated";
      $("surname").value = "initial-cap";
    }
    schemeHint();
  }

  function setOutputFromItems() {
    $("output").value = state.items.map(function (it) { return it.current; }).join("\n");
  }

  function statusLabel(status) {
    if (status === "ok") return "未见明显问题";
    if (status === "review") return "需人工确认";
    if (status === "info") return "提示";
    return "有待处理";
  }

  function renderSplitDiff(ops) {
    var deleted = ops.map(function (op) {
      var text = escapeHtml(op.text);
      if (op.type === "ins") return "";
      return op.type === "del" ? '<span class="del">' + text + "</span>" : text;
    }).join("");
    var inserted = ops.map(function (op) {
      var text = escapeHtml(op.text);
      if (op.type === "del") return "";
      return op.type === "ins" ? '<span class="ins">' + text + "</span>" : text;
    }).join("");
    return '<div class="diff-block"><div class="diff-label">删掉的（原文）</div><div class="diff">' + deleted +
      '</div><div class="diff-label">新增的（建议）</div><div class="diff">' + inserted + "</div></div>";
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function renderCards() {
    var box = $("cards");
    box.innerHTML = "";
    state.items.forEach(function (it, idx) {
      var card = document.createElement("article");
      card.className = "card " + (it.result.status || "");
      var issues = it.result.issues.map(function (iss) {
        var loc = iss.start != null ? "位置 " + (iss.start + 1) + "–" + iss.end : "整条";
        return "<li><strong>" + escapeHtml(iss.message) + "</strong> <span class=\"loc\">" + loc +
          (iss.snippet ? " · 「" + escapeHtml(iss.snippet) + "」" : "") + "</span></li>";
      }).join("") || "<li>未发现当前规则下的问题。</li>";

      var suggHtml = "";
      if (it.suggestion) {
        suggHtml = "<p class=\"hint\">建议稿（尚未写入输出区）</p><div class=\"sugg\">" + escapeHtml(it.suggestion.suggested) + "</div>";
        if (it.suggestion.notes && it.suggestion.notes.length) {
          suggHtml += "<p class=\"hint\">" + escapeHtml(it.suggestion.notes.join(" ")) + "</p>";
        }
        suggHtml += renderSplitDiff(E.diffChars(it.current, it.suggestion.suggested));
      }

      var editHtml = "";
      if (it.editing) {
        editHtml = "<textarea class=\"edit-box\" data-edit=\"" + idx + "\">" + escapeHtml(it.draft != null ? it.draft : it.current) +
          "</textarea><div class=\"row\"><button type=\"button\" data-act=\"save-edit\" data-i=\"" + idx + "\">保存编辑</button>" +
          "<button type=\"button\" data-act=\"cancel-edit\" data-i=\"" + idx + "\">取消编辑</button></div>";
      }

      card.innerHTML =
        "<div class=\"card-head\"><div><span class=\"badge " + it.result.status + "\">" + statusLabel(it.result.status) +
        "</span><strong>第 " + (idx + 1) + " 条</strong>" +
        (it.parsed.type ? " · " + escapeHtml(it.parsed.type.raw) : " · 类型未识别") +
        (it.accepted ? " · 已接受建议" : "") +
        (it.rejected ? " · 已拒绝建议" : "") +
        "</div></div>" +
        "<div class=\"orig\">" + escapeHtml(it.current) + "</div>" +
        "<ul class=\"issues\">" + issues + "</ul>" +
        suggHtml +
        "<div class=\"row\">" +
        "<button type=\"button\" data-act=\"suggest\" data-i=\"" + idx + "\">生成本条建议</button>" +
        "<button type=\"button\" data-act=\"accept\" data-i=\"" + idx + "\"" + (it.suggestion ? "" : " disabled") + ">接受本条</button>" +
        "<button type=\"button\" data-act=\"reject\" data-i=\"" + idx + "\">拒绝本条</button>" +
        "<button type=\"button\" data-act=\"undo\" data-i=\"" + idx + "\"" + (it.history.length ? "" : " disabled") + ">撤销本条</button>" +
        "<button type=\"button\" data-act=\"edit\" data-i=\"" + idx + "\">手动编辑</button>" +
        "</div>" + editHtml;
      box.appendChild(card);
    });
  }

  function refreshStats() {
    var n = state.items.length;
    var warn = state.items.filter(function (it) { return it.result.status === "warn"; }).length;
    var review = state.items.filter(function (it) { return it.result.status === "review"; }).length;
    $("stats").textContent = "共 " + n + " 条 · 待处理 " + warn + " · 需人工确认 " + review;
  }

  function runCheck() {
    var raw = $("input").value;
    var rules = currentRules();
    var analyzed = E.analyze(raw, rules);
    if (!analyzed.entries.length) {
      $("parse-status").textContent = "没有识别到参考文献。";
      $("result-panel").hidden = true;
      return;
    }
    if (analyzed.entries.length > 200 || analyzed.truncated) {
      $("parse-status").textContent = "已识别 " + analyzed.total + " 条，第一版最多处理前 200 条。格式：" + analyzed.format;
    } else {
      $("parse-status").textContent = "已识别 " + analyzed.entries.length + " 条，格式：" + analyzed.format + "。";
    }
    state.items = analyzed.entries.map(function (entry, i) {
      return {
        original: entry,
        current: entry,
        history: [],
        suggestion: null,
        accepted: false,
        rejected: false,
        editing: false,
        draft: null,
        parsed: analyzed.results[i].parsed,
        result: analyzed.results[i]
      };
    });
    state.analyzed = true;
    $("result-panel").hidden = false;
    renderCards();
    refreshStats();
    setOutputFromItems();
  }

  function recheckItem(it) {
    it.result = E.checkEntry(it.current, currentRules());
    it.parsed = it.result.parsed;
  }

  function makeSuggestion(it) {
    it.suggestion = E.suggestFix(it.current, currentRules());
    it.rejected = false;
  }

  function acceptItem(it, options) {
    options = options || {};
    if (!it.suggestion) makeSuggestion(it);
    if (!it.suggestion) return false;
    if (it.suggestion.reviewOnly && !options.allowReview) return false;
    if (it.suggestion.suggested === it.current) return false;
    it.history.push(it.current);
    it.current = it.suggestion.suggested;
    it.accepted = true;
    it.rejected = false;
    it.suggestion = null;
    recheckItem(it);
    return true;
  }

  function recheckKeepingCurrent() {
    if (!state.analyzed) return;
    var rules = currentRules();
    var results = E.checkList(state.items.map(function (it) { return it.current; }), rules);
    state.items.forEach(function (it, i) {
      it.result = results[i];
      it.parsed = results[i].parsed;
      it.suggestion = null;
    });
    renderCards();
    refreshStats();
    setOutputFromItems();
    $("parse-status").textContent = "规则已切换，已按当前文本重新体检。已接受或手工编辑的内容仍保留在输出区。";
  }

  $("standard").addEventListener("change", function () {
    syncStandardDefaults();
    recheckKeepingCurrent();
  });
  $("scheme").addEventListener("change", function () {
    schemeHint();
    recheckKeepingCurrent();
  });
  $("surname").addEventListener("change", function () {
    recheckKeepingCurrent();
  });
  $("btn-check").addEventListener("click", runCheck);
  $("btn-sample").addEventListener("click", function () {
    $("input").value = SAMPLE;
    runCheck();
  });
  $("btn-clear").addEventListener("click", function () {
    $("input").value = "";
    $("output").value = "";
    $("cards").innerHTML = "";
    $("result-panel").hidden = true;
    $("parse-status").textContent = "";
    state.items = [];
  });
  $("btn-suggest").addEventListener("click", function () {
    state.items.forEach(makeSuggestion);
    renderCards();
    setOutputFromItems();
  });
  $("btn-accept-all").addEventListener("click", function () {
    var pending = state.items.filter(function (it) {
      return !it.rejected && it.suggestion && !it.suggestion.reviewOnly && it.suggestion.changed;
    }).length;
    var skipped = state.items.filter(function (it) {
      return it.suggestion && it.suggestion.reviewOnly;
    }).length;
    $("confirm-all-text").textContent = "将处理 " + pending + " 条尚未拒绝、且非「需人工确认」的建议，并写入输出区。请确认你已看过 Diff。缺出版地等字段不会被自动编造。" +
      (skipped ? " 另有 " + skipped + " 条解析不确定，全部接受会跳过，需单条确认。" : "");
    $("confirm-all").showModal();
  });
  $("confirm-all").addEventListener("close", function () {
    if ($("confirm-all").returnValue !== "ok") return;
    state.items.forEach(function (it) {
      if (it.rejected) return;
      if (it.suggestion && !it.suggestion.changed) {
        it.suggestion = null;
        return;
      }
      acceptItem(it);
    });
    renderCards();
    refreshStats();
    setOutputFromItems();
  });
  $("cards").addEventListener("click", function (ev) {
    var btn = ev.target.closest("button[data-act]");
    if (!btn) return;
    var i = Number(btn.getAttribute("data-i"));
    var it = state.items[i];
    var act = btn.getAttribute("data-act");
    if (act === "suggest") makeSuggestion(it);
    if (act === "accept") {
      if (!it.suggestion) makeSuggestion(it);
      if (it.suggestion && it.suggestion.reviewOnly) {
        if (!window.confirm("该条解析不确定，确认仍要接受这条建议？")) {
          renderCards();
          return;
        }
        acceptItem(it, { allowReview: true });
      } else {
        acceptItem(it);
      }
    }
    if (act === "reject") {
      it.rejected = true;
      it.suggestion = null;
    }
    if (act === "undo" && it.history.length) {
      it.current = it.history.pop();
      it.accepted = false;
      recheckItem(it);
    }
    if (act === "edit") {
      it.editing = true;
      it.draft = it.current;
    }
    if (act === "save-edit") {
      var box = document.querySelector('textarea[data-edit="' + i + '"]');
      var next = box ? box.value : (it.draft != null ? it.draft : it.current);
      if (next !== it.current) {
        it.history.push(it.current);
        it.current = next;
        it.accepted = false;
        it.suggestion = null;
        recheckItem(it);
      }
      it.editing = false;
      it.draft = null;
    }
    if (act === "cancel-edit") {
      it.editing = false;
      it.draft = null;
    }
    renderCards();
    refreshStats();
    setOutputFromItems();
    if (act === "edit") {
      var focusBox = document.querySelector('textarea[data-edit="' + i + '"]');
      if (focusBox) focusBox.focus();
    }
  });
  $("cards").addEventListener("input", function (ev) {
    var box = ev.target.closest("textarea[data-edit]");
    if (!box) return;
    var i = Number(box.getAttribute("data-edit"));
    state.items[i].draft = box.value;
  });

  $("btn-copy-text").addEventListener("click", function () {
    navigator.clipboard.writeText($("output").value).then(function () {
      $("parse-status").textContent = "已复制纯文本。";
    }).catch(function () {
      $("output").select();
      document.execCommand("copy");
    });
  });
  $("btn-copy-html").addEventListener("click", function () {
    var lines = $("output").value.split("\n").filter(Boolean);
    var html = E.hangingHtml(lines);
    var text = lines.join("\n");
    if (window.ClipboardItem) {
      var item = new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" })
      });
      navigator.clipboard.write([item]).then(function () {
        $("parse-status").textContent = "已复制带悬挂缩进的 HTML，可粘贴到 Word/WPS。";
      }).catch(function () {
        navigator.clipboard.writeText(text);
      });
    } else {
      navigator.clipboard.writeText(text);
    }
  });

  $("ref-file").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      $("input").value = String(reader.result || "");
      runCheck();
    };
    reader.readAsText(file);
  });
  $("rules-file").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var rules = E.parseCustomRules(String(reader.result || ""));
        state.rules = rules;
        $("standard").value = rules.standard;
        $("scheme").value = rules.punctuationScheme;
        $("surname").value = rules.westernSurnameStyle;
        var extra = rules._unknownKeys && rules._unknownKeys.length ? " 忽略未知字段：" + rules._unknownKeys.join("、") : "";
        $("custom-rule-status").textContent = "已导入自定义规则「" + (rules.name || "未命名") + "」。" + extra;
        schemeHint();
        if (state.analyzed) recheckKeepingCurrent();
      } catch (err) {
        $("custom-rule-status").textContent = "自定义规则无法解析：" + err.message;
      }
    };
    reader.readAsText(file);
  });
  $("export-rules").addEventListener("click", function () {
    var rules = currentRules();
    var blob = new Blob([JSON.stringify({
      name: rules.name,
      standard: rules.standard,
      punctuationScheme: rules.punctuationScheme,
      checkPublicationPlace: rules.checkPublicationPlace,
      checkJournalVolumeIssuePages: rules.checkJournalVolumeIssuePages,
      checkOnlineAccess: rules.checkOnlineAccess,
      checkCitationDateForEb: rules.checkCitationDateForEb,
      authorTruncation: rules.authorTruncation,
      maxAuthorsListed: rules.maxAuthorsListed,
      westernSurnameStyle: rules.westernSurnameStyle,
      spaceAfterDot: rules.spaceAfterDot,
      checkNumbering: rules.checkNumbering,
      requireTypeTag: rules.requireTypeTag
    }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gbt7714-custom-rules.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  schemeHint();
})();
