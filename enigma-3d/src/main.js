import {
  ALPHABET,
  HISTORICAL_PRESETS,
  ROTOR_SPECS,
  EnigmaMachine,
  formatGroups,
  parsePlugboard,
  randomConfiguration,
  runSelfTests
} from "./enigma/core.js";
import { EnigmaAudio } from "./enigma/audio.js";
import { ENIGMA_ROWS, EnigmaScene } from "./scene/enigmaScene.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const PLUG_COLORS = [
  "#c65b49", "#5496ad", "#d4ad63", "#649e7c", "#a8739c",
  "#cf7e4e", "#6e8bb8", "#aa9861", "#b86274", "#5aa69a"
];

const machine = new EnigmaMachine();
const audio = new EnigmaAudio();
let scene3d = null;

const appState = {
  inputRaw: "",
  outputRaw: "",
  logs: [],
  pressedKeys: new Set(),
  selectedPlug: null,
  lidOpen: true,
  soundOn: true,
  toastTimer: null
};

function showToast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(appState.toastTimer);
  appState.toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function renderSignalStrip(trace) {
  const rNames = machine.rotors.map((r) => r.name);
  const nodes = trace
    ? [
        { tag: "键入", val: trace.input, cls: "fwd" },
        { tag: "插线", val: trace.plugIn, cls: "fwd" },
        { tag: "ETW", val: trace.etwIn, cls: "fwd" },
        { tag: `右 ${rNames[2]}`, val: trace.forward[0], cls: "fwd" },
        { tag: `中 ${rNames[1]}`, val: trace.forward[1], cls: "fwd" },
        { tag: `左 ${rNames[0]}`, val: trace.forward[2], cls: "fwd" },
        { tag: `UKW-${trace.reflector}`, val: trace.reflected, cls: "ukw" },
        { tag: `左 ${rNames[0]}`, val: trace.reverse[0], cls: "rev" },
        { tag: `中 ${rNames[1]}`, val: trace.reverse[1], cls: "rev" },
        { tag: `右 ${rNames[2]}`, val: trace.reverse[2], cls: "rev" },
        { tag: "ETW", val: trace.etwOut, cls: "rev" },
        { tag: "插线", val: trace.output, cls: "rev" },
        { tag: "灯亮", val: trace.output, cls: "rev" }
      ]
    : [
        { tag: "键入", val: "·", cls: "fwd" },
        { tag: "插线", val: "·", cls: "fwd" },
        { tag: "ETW", val: "·", cls: "fwd" },
        { tag: `右 ${rNames[2]}`, val: "·", cls: "fwd" },
        { tag: `中 ${rNames[1]}`, val: "·", cls: "fwd" },
        { tag: `左 ${rNames[0]}`, val: "·", cls: "fwd" },
        { tag: `UKW-${machine.reflectorName}`, val: "·", cls: "ukw" },
        { tag: `左 ${rNames[0]}`, val: "·", cls: "rev" },
        { tag: `中 ${rNames[1]}`, val: "·", cls: "rev" },
        { tag: `右 ${rNames[2]}`, val: "·", cls: "rev" },
        { tag: "ETW", val: "·", cls: "rev" },
        { tag: "插线", val: "·", cls: "rev" },
        { tag: "灯亮", val: "·", cls: "rev" }
      ];

  $("#signalFlow").innerHTML = nodes
    .map(
      (n) =>
        `<div class="sig-node ${n.cls}${trace ? " active" : ""}"><span class="sig-val">${n.val}</span><span class="sig-tag">${n.tag}</span></div>`
    )
    .join("");
}

function buildRotorRows() {
  const rotorOpts = Object.keys(ROTOR_SPECS)
    .map((n) => `<option value="${n}">${n} (${ROTOR_SPECS[n].notch})</option>`)
    .join("");
  const ringOpts = [...ALPHABET]
    .map((l, i) => `<option value="${i}">${l} · ${String(i + 1).padStart(2, "0")}</option>`)
    .join("");

  const slotTitles = ["左 R1", "中 R2", "右 R3"];
  $("#rotorList").innerHTML = slotTitles
    .map(
      (title, idx) => `
      <div class="rotor-row" data-slot="${idx}">
        <div class="slot-name">${title.split(" ")[0]}<small>${title.split(" ")[1]}</small></div>
        <select class="rotor-select" aria-label="${title} 转子型号">${rotorOpts}</select>
        <select class="ring-select" aria-label="${title} 环设置">${ringOpts}</select>
        <div class="window-stepper">
          <button type="button" data-delta="-1" aria-label="${title} 窗口减一">−</button>
          <span class="window-letter">A</span>
          <button type="button" data-delta="1" aria-label="${title} 窗口加一">+</button>
        </div>
      </div>`
    )
    .join("");
}

function buildTouchPad() {
  $("#padLamps").innerHTML = ENIGMA_ROWS.map(
    (row) => `<div class="pad-row">${[...row].map((ch) => `<span class="pad-lamp" data-lamp="${ch}">${ch}</span>`).join("")}</div>`
  ).join("");

  $("#padKeys").innerHTML = ENIGMA_ROWS.map(
    (row) => `<div class="pad-row">${[...row].map((ch) => `<button class="pad-key" type="button" data-key="${ch}">${ch}</button>`).join("")}</div>`
  ).join("");
}

function buildPlugMatrix() {
  $("#plugMatrix").innerHTML = [...ALPHABET]
    .map((ch) => `<button class="plug-cell" type="button" data-plug="${ch}">${ch}</button>`)
    .join("");
}

function syncUI() {
  // 转子列表与顶栏实时窗口
  machine.rotors.forEach((r, idx) => {
    const row = $(`.rotor-row[data-slot="${idx}"]`);
    if (!row) return;
    row.querySelector(".rotor-select").value = r.name;
    row.querySelector(".ring-select").value = String(r.ring);
    row.querySelector(".window-letter").textContent = ALPHABET[r.position];
  });

  const posStr = machine.getDisplayPositions();
  $("#windowLiveReadout").textContent = `窗口 ${posStr[0]} · ${posStr[1]} · ${posStr[2]}`;

  // 反射器分段按钮
  $$("[data-reflector]").forEach((btn) => {
    const active = btn.dataset.reflector === machine.reflectorName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", String(active));
  });

  // 电报纸带
  $("#inputTape").textContent = formatGroups(appState.inputRaw) || "—";
  $("#outputTape").textContent = formatGroups(appState.outputRaw) || "—";
  $("#tapeCount").textContent = `${appState.inputRaw.length} 字符`;

  // 插线板矩阵与配对列表
  renderPlugboardUI();

  // 信号路径条
  renderSignalStrip(machine.lastTrace);

  // 逐键日志
  renderLogs();

  // 同步 3D 模型
  scene3d?.syncMachineState(machine);
  scene3d?.setSelectedPlugLetter(appState.selectedPlug);
}

function renderPlugboardUI() {
  const pairs = machine.plugboardPairs;
  const colorMap = new Map();
  pairs.forEach((pair, idx) => {
    const color = PLUG_COLORS[idx % PLUG_COLORS.length];
    colorMap.set(pair[0], color);
    colorMap.set(pair[1], color);
  });

  $$(".plug-cell").forEach((cell) => {
    const ch = cell.dataset.plug;
    const isSelected = ch === appState.selectedPlug;
    const pairColor = colorMap.get(ch);
    cell.classList.toggle("selected", isSelected);
    cell.classList.toggle("paired", Boolean(pairColor) && !isSelected);
    if (pairColor) {
      cell.style.setProperty("--pair-color", pairColor);
    } else {
      cell.style.removeProperty("--pair-color");
    }
  });

  $("#plugStatus").textContent = appState.selectedPlug
    ? `已选中插孔 ${appState.selectedPlug}，请再点另一个字母完成连线`
    : `已连接 ${pairs.length} / 10 对（点击两孔连线，或直接点击 3D 机身正面插孔）`;

  $("#plugTextInput").value = pairs.join(" ");
  $("#plugPairList").innerHTML = pairs.length
    ? pairs
        .map((pair, idx) => {
          const color = PLUG_COLORS[idx % PLUG_COLORS.length];
          return `<span class="pair-item" style="--pair-color:${color}">${pair[0]} ↔ ${pair[1]}<button type="button" data-remove-pair="${pair}" aria-label="断开 ${pair}">×</button></span>`;
        })
        .join("")
    : `<span class="hint-text">当前无插线连接</span>`;
}

function renderLogs() {
  const wrap = $("#logRows");
  if (!appState.logs.length) {
    wrap.innerHTML = `<div class="log-empty">按下任意字母键或运行历史密电后显示逐键追踪</div>`;
    return;
  }
  wrap.innerHTML = appState.logs
    .slice(-40)
    .reverse()
    .map(
      (item) => `
      <div class="log-row">
        <span>${String(item.idx).padStart(2, "0")}</span>
        <span>${item.window}${item.doubleStepped ? "*" : ""}</span>
        <span class="log-map">${item.input} → ${item.output}</span>
        <span class="log-path">${item.summary}</span>
      </div>`
    )
    .join("");
}

function clearTapeOnly() {
  appState.inputRaw = "";
  appState.outputRaw = "";
  appState.logs = [];
  appState.pressedKeys.clear();
  setLampLit(null);
  scene3d?.showSignalTrace(null);
}

function setLampLit(letter) {
  $$(".pad-lamp").forEach((el) => el.classList.toggle("lit", el.dataset.lamp === letter));
  scene3d?.setActiveLamp(letter);
}

function handleKeyPress(rawLetter) {
  const letter = String(rawLetter || "").toUpperCase();
  if (!ALPHABET.includes(letter) || appState.pressedKeys.has(letter)) return;
  appState.pressedKeys.add(letter);

  // 如果盒盖处于闭合状态，自动打开以便观察灯板与键盘
  if (!appState.lidOpen) {
    setLidState(true);
  }

  const out = machine.encryptLetter(letter);
  const trace = machine.lastTrace;
  const steppedCount = trace.stepped.filter(Boolean).length;

  appState.inputRaw += letter;
  appState.outputRaw += out;
  appState.logs.push({
    idx: appState.logs.length + 1,
    window: trace.window,
    input: letter,
    output: out,
    doubleStepped: trace.doubleStepped,
    summary: `${trace.plugIn}→[${trace.forward.join("")}]→${trace.reflected}→[${trace.reverse.join("")}]`
  });

  audio.playKeyPress(steppedCount);
  scene3d?.pressKeyVisual(letter);
  $(`.pad-key[data-key="${letter}"]`)?.classList.add("pressed");
  setLampLit(out);
  scene3d?.showSignalTrace(trace);
  syncUI();
}

function handleKeyRelease(rawLetter) {
  const letter = String(rawLetter || "").toUpperCase();
  if (!appState.pressedKeys.has(letter)) return;
  appState.pressedKeys.delete(letter);

  audio.playKeyRelease();
  scene3d?.releaseKeyVisual(letter);
  $(`.pad-key[data-key="${letter}"]`)?.classList.remove("pressed");

  if (appState.pressedKeys.size === 0) {
    setLampLit(null);
  }
}

function runBatchText(text, resetBefore = true) {
  const clean = String(text ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!clean) {
    showToast("请输入英文字母 A–Z");
    return;
  }
  if (!appState.lidOpen) setLidState(true);
  if (resetBefore) {
    machine.reset();
    clearTapeOnly();
  }

  for (const ch of clean) {
    const out = machine.encryptLetter(ch);
    const trace = machine.lastTrace;
    appState.inputRaw += ch;
    appState.outputRaw += out;
    appState.logs.push({
      idx: appState.logs.length + 1,
      window: trace.window,
      input: ch,
      output: out,
      doubleStepped: trace.doubleStepped,
      summary: `${trace.plugIn}→[${trace.forward.join("")}]→${trace.reflected}→[${trace.reverse.join("")}]`
    });
  }

  audio.playKeyPress(2);
  const last = machine.lastTrace;
  if (last) {
    setLampLit(last.output);
    scene3d?.showSignalTrace(last);
    setTimeout(() => {
      if (appState.pressedKeys.size === 0) setLampLit(null);
    }, 1100);
  }
  syncUI();
  showToast(`已转换 ${clean.length} 个字母`);
}

function handlePlugClick(letter) {
  const pairs = [...machine.plugboardPairs];
  const existingIdx = pairs.findIndex((p) => p.includes(letter));

  // 如果点到已连线的插孔，直接拔掉该导线
  if (existingIdx >= 0) {
    const removed = pairs.splice(existingIdx, 1)[0];
    appState.selectedPlug = null;
    applyPlugboardPairs(pairs);
    audio.playPlug(false);
    showToast(`已拔除插线 ${removed[0]} ↔ ${removed[1]}`);
    return;
  }

  if (!appState.selectedPlug) {
    appState.selectedPlug = letter;
    audio.playRotorTick();
    syncUI();
    return;
  }

  if (appState.selectedPlug === letter) {
    appState.selectedPlug = null;
    syncUI();
    return;
  }

  if (pairs.length >= 10) {
    appState.selectedPlug = null;
    showToast("插线板最多支持 10 对连接");
    syncUI();
    return;
  }

  const a = appState.selectedPlug;
  const b = letter;
  const pair = a < b ? `${a}${b}` : `${b}${a}`;
  pairs.push(pair);
  appState.selectedPlug = null;
  applyPlugboardPairs(pairs);
  audio.playPlug(true);
  showToast(`已连接插线 ${pair[0]} ↔ ${pair[1]}`);
}

function applyPlugboardPairs(pairs) {
  $("#plugError").textContent = "";
  machine.applyConfiguration({
    rotors: machine.rotors.map((r) => r.name),
    rings: machine.rotors.map((r) => r.ring),
    positions: machine.rotors.map((r) => r.position),
    reflector: machine.reflectorName,
    plugboard: pairs
  });
  clearTapeOnly();
  syncUI();
}

function setLidState(open) {
  appState.lidOpen = Boolean(open);
  scene3d?.setLidOpen(appState.lidOpen);
  $("#lidToggleBtn").textContent = appState.lidOpen ? "合上木盖" : "打开木盖";
  audio.playLid(appState.lidOpen);
}

function bindEvents() {
  // 视图三态切换
  $$("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.view;
      $$("[data-view]").forEach((b) => {
        const active = b.dataset.view === mode;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      if (mode !== "solid" && !appState.lidOpen) {
        appState.lidOpen = true;
        $("#lidToggleBtn").textContent = "合上木盖";
      }
      scene3d?.setViewMode(mode, true);
    });
  });

  $("#lidToggleBtn").addEventListener("click", () => setLidState(!appState.lidOpen));
  $("#resetCamBtn").addEventListener("click", () => scene3d?.resetCamera());

  // 顶栏工具
  $("#soundToggleBtn").addEventListener("click", () => {
    appState.soundOn = !appState.soundOn;
    audio.setEnabled(appState.soundOn);
    $("#soundToggleBtn").textContent = appState.soundOn ? "音效：开" : "音效：关";
    $("#soundToggleBtn").setAttribute("aria-pressed", String(appState.soundOn));
  });

  $("#randomKeyBtn").addEventListener("click", () => {
    const cfg = randomConfiguration();
    machine.applyConfiguration(cfg);
    appState.selectedPlug = null;
    clearTapeOnly();
    audio.playRotorTick();
    syncUI();
    showToast(`已生成随机日钥：${cfg.rotors.join("-")} / 窗 ${machine.getDisplayPositions()}`);
  });

  $("#resetMachineBtn").addEventListener("click", () => {
    machine.reset();
    clearTapeOnly();
    audio.playRotorTick();
    syncUI();
    showToast(`窗口已复位至 ${machine.getDisplayPositions()}`);
  });

  // 右侧分页
  $$(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      $$(".tab-btn").forEach((b) => {
        const active = b.dataset.tab === target;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      $$(".tab-pane").forEach((pane) => {
        const show = pane.id === `pane-${target}`;
        pane.hidden = !show;
        pane.classList.toggle("active", show);
      });
    });
  });

  // 转子型号 / 环设置 / 步进按钮
  $("#rotorList").addEventListener("change", (e) => {
    if (!e.target.matches(".rotor-select, .ring-select")) return;
    const rotors = $$(".rotor-select").map((s) => s.value);
    const rings = $$(".ring-select").map((s) => Number(s.value));
    if (new Set(rotors).size !== 3) {
      showToast("三个槽位不能装入相同型号的转子");
      syncUI();
      return;
    }
    machine.applyConfiguration({
      rotors,
      rings,
      positions: machine.rotors.map((r) => r.position),
      reflector: machine.reflectorName,
      plugboard: machine.plugboardPairs
    });
    clearTapeOnly();
    audio.playRotorTick();
    syncUI();
  });

  $("#rotorList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-delta]");
    if (!btn) return;
    const slot = Number(btn.closest(".rotor-row").dataset.slot);
    machine.stepRotorManual(slot, Number(btn.dataset.delta));
    clearTapeOnly();
    audio.playRotorTick();
    syncUI();
  });

  // 反射器切换
  $$("[data-reflector]").forEach((btn) => {
    btn.addEventListener("click", () => {
      machine.applyConfiguration({
        rotors: machine.rotors.map((r) => r.name),
        rings: machine.rotors.map((r) => r.ring),
        positions: machine.rotors.map((r) => r.position),
        reflector: btn.dataset.reflector,
        plugboard: machine.plugboardPairs
      });
      clearTapeOnly();
      audio.playRotorTick();
      syncUI();
    });
  });

  // 历史密电与经典测试一键加载并运行
  $$("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = HISTORICAL_PRESETS[btn.dataset.preset];
      if (!preset) return;
      machine.applyConfiguration(preset);
      appState.selectedPlug = null;
      $("#batchInput").value = preset.sampleText;
      $("#presetDesc").textContent = preset.description;
      runBatchText(preset.sampleText, true);
    });
  });

  // 批量转换与纸带操作
  $("#runBatchBtn").addEventListener("click", () => runBatchText($("#batchInput").value, true));
  $("#batchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runBatchText($("#batchInput").value, true);
    }
  });

  $("#swapVerifyBtn").addEventListener("click", () => {
    if (!appState.outputRaw) {
      showToast("先输入或转换一段文字再验算互逆还原");
      return;
    }
    const cipher = appState.outputRaw;
    $("#batchInput").value = formatGroups(cipher);
    runBatchText(cipher, true);
    showToast("已复位初态并回填密文，输出即原始明文");
  });

  $("#copyOutputBtn").addEventListener("click", async () => {
    const text = formatGroups(appState.outputRaw);
    if (!text) return showToast("当前没有可复制的输出");
    try {
      await navigator.clipboard.writeText(text);
      showToast("已复制输出电文");
    } catch {
      showToast("复制失败，请手动选中文本");
    }
  });

  $("#clearTapeBtn").addEventListener("click", () => {
    $("#batchInput").value = "";
    machine.reset();
    clearTapeOnly();
    syncUI();
  });

  $("#togglePadBtn").addEventListener("click", () => {
    const pad = $("#touchPad");
    const nextHidden = !pad.hidden;
    pad.hidden = nextHidden;
    $("#togglePadBtn").setAttribute("aria-expanded", String(!nextHidden));
  });

  // 2D 触控键盘
  $("#padKeys").addEventListener("pointerdown", (e) => {
    const btn = e.target.closest(".pad-key");
    if (!btn) return;
    e.preventDefault();
    handleKeyPress(btn.dataset.key);
  });
  $("#padKeys").addEventListener("pointerup", (e) => {
    const btn = e.target.closest(".pad-key");
    if (btn) handleKeyRelease(btn.dataset.key);
  });
  $("#padKeys").addEventListener("pointerleave", () => {
    [...appState.pressedKeys].forEach(handleKeyRelease);
  });

  // 插线板矩阵、文本输入与删除
  $("#plugMatrix").addEventListener("click", (e) => {
    const cell = e.target.closest(".plug-cell");
    if (cell) handlePlugClick(cell.dataset.plug);
  });

  $("#plugApplyBtn").addEventListener("click", () => {
    try {
      const pairs = parsePlugboard($("#plugTextInput").value);
      appState.selectedPlug = null;
      applyPlugboardPairs(pairs);
      audio.playPlug(true);
      showToast(`插线板已更新（${pairs.length} 对）`);
    } catch (err) {
      $("#plugError").textContent = err.message;
    }
  });

  $("#plugClearBtn").addEventListener("click", () => {
    appState.selectedPlug = null;
    applyPlugboardPairs([]);
    audio.playPlug(false);
    showToast("已拔除全部插线");
  });

  $("#plugPairList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-remove-pair]");
    if (!btn) return;
    const target = btn.dataset.removePair;
    applyPlugboardPairs(machine.plugboardPairs.filter((p) => p !== target));
    audio.playPlug(false);
  });

  // 实体电脑键盘直接敲击 A–Z
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && e.target.matches("input, select, textarea")) return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      handleKeyPress(e.key);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (/^[a-zA-Z]$/.test(e.key)) handleKeyRelease(e.key);
  });
  window.addEventListener("blur", () => {
    [...appState.pressedKeys].forEach(handleKeyRelease);
  });
}

function renderSelfChecks() {
  const results = runSelfTests();
  $("#selfCheckList").innerHTML = results
    .map(
      (r) =>
        `<li><span>${r.label}</span><strong class="${r.pass ? "" : "fail"}">${r.pass ? "通过" : "失败"}</strong></li>`
    )
    .join("");
}

function init3D() {
  try {
    scene3d = new EnigmaScene($("#enigmaCanvas"), {
      onKeyPress: (ch) => handleKeyPress(ch),
      onKeyRelease: (ch) => handleKeyRelease(ch),
      onRotorClick: (slot, delta) => {
        machine.stepRotorManual(slot, delta);
        clearTapeOnly();
        audio.playRotorTick();
        syncUI();
      },
      onPlugClick: (ch) => handlePlugClick(ch)
    });
    scene3d.syncMachineState(machine);
  } catch (err) {
    console.error("Enigma 3D initialization error:", err);
    $("#webglFallback").hidden = false;
  }
}

buildRotorRows();
buildTouchPad();
buildPlugMatrix();
renderSelfChecks();
bindEvents();
init3D();
syncUI();
