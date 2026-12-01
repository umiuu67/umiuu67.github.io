export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const ETW_WIRING = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const ROTOR_SPECS = Object.freeze({
  I: Object.freeze({ wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: "Q", year: 1930 }),
  II: Object.freeze({ wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: "E", year: 1930 }),
  III: Object.freeze({ wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: "V", year: 1930 }),
  IV: Object.freeze({ wiring: "ESOVPZJAYQUIRHXLNFTGKDCMWB", notch: "J", year: 1938 }),
  V: Object.freeze({ wiring: "VZBRGITYUPSDNHLXAWMJQOFECK", notch: "Z", year: 1938 })
});

export const REFLECTORS = Object.freeze({
  B: Object.freeze({ wiring: "YRUHQSLDPXNGOKMIEBFZCWVJAT", label: "UKW-B" }),
  C: Object.freeze({ wiring: "FVPJIAOYEDRZXWGCTKUQSBNMHL", label: "UKW-C" })
});

export const HISTORICAL_PRESETS = Object.freeze({
  standard: Object.freeze({
    id: "standard",
    name: "标准出厂态（I-II-III / AAA）",
    description: "经典入门测试配置：无插线板，输入 AAAAA 必得 BDZGO。",
    rotors: ["I", "II", "III"],
    rings: [0, 0, 0],
    positions: [0, 0, 0],
    reflector: "B",
    plugboard: [],
    sampleText: "AAAAA"
  }),
  doubleStep: Object.freeze({
    id: "doubleStep",
    name: "双步进机构演示（ADU）",
    description: "右转子 III 缺口在 V、中转子 II 缺口在 E；连按三键观察 ADV → AEW → BFX。",
    rotors: ["I", "II", "III"],
    rings: [0, 0, 0],
    positions: [0, 3, 20], // A D U
    reflector: "B",
    plugboard: [],
    sampleText: "ENIGMA"
  }),
  barbarossa: Object.freeze({
    id: "barbarossa",
    name: "1941 巴巴罗萨真实密电",
    description: "1941 年 7 月 7 日东线真实截获电文（日钥 II-IV-V / 环 02-21-12 / 窗 BLA），直接运行即可还原德语明文。",
    rotors: ["II", "IV", "V"],
    rings: [1, 20, 11], // 02, 21, 12 (B, U, L)
    positions: [1, 11, 0], // B L A
    reflector: "B",
    plugboard: ["AV", "BS", "CG", "DL", "FU", "HZ", "IN", "KM", "OW", "RX"],
    sampleText: "EDPUD NRGYS ZRCXN UYTPO MRMBO FKTBZ REZKM LXLVE FGUEY SIOZV EQMIK UBPMM YLKLT TDEIS MDICA GYKUA CTCDO MOHWX MUUIA UBSTS LRNBZ SZWNR FXWFY SSXJZ VIJHI DISHP RKLKA YUPAD TXQSP INQMA TLPIF SVKDA SCTAC DPBOP VHJK"
  })
});

export const mod = (value, size = 26) => ((value % size) + size) % size;
export const letterToIndex = (letter) => ALPHABET.indexOf(letter);
export const indexToLetter = (idx) => ALPHABET[mod(idx)];

function buildInverse(wiring) {
  const inv = new Array(26);
  for (let i = 0; i < 26; i += 1) {
    inv[letterToIndex(wiring[i])] = i;
  }
  return Object.freeze(inv);
}

const FORWARD_MAPS = Object.freeze(
  Object.fromEntries(
    Object.entries(ROTOR_SPECS).map(([name, spec]) => [
      name,
      Object.freeze([...spec.wiring].map(letterToIndex))
    ])
  )
);

const REVERSE_MAPS = Object.freeze(
  Object.fromEntries(
    Object.entries(ROTOR_SPECS).map(([name, spec]) => [name, buildInverse(spec.wiring)])
  )
);

const REFLECTOR_MAPS = Object.freeze(
  Object.fromEntries(
    Object.entries(REFLECTORS).map(([name, spec]) => [
      name,
      Object.freeze([...spec.wiring].map(letterToIndex))
    ])
  )
);

export function normalizeLetter(value) {
  const ch = String(value ?? "").toUpperCase();
  return ch.length === 1 && ALPHABET.includes(ch) ? ch : "";
}

export function formatGroups(text, groupSize = 5) {
  const clean = String(text ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!clean) return "";
  const parts = [];
  for (let i = 0; i < clean.length; i += groupSize) {
    parts.push(clean.slice(i, i + groupSize));
  }
  return parts.join(" ");
}

export function parsePlugboard(value) {
  const raw = Array.isArray(value) ? value.join(" ") : String(value ?? "");
  const compact = raw.toUpperCase().replace(/[^A-Z]/g, "");
  if (compact.length % 2 !== 0) {
    throw new Error("插线板必须成对连接，例如 AV BS CG");
  }
  if (compact.length > 20) {
    throw new Error("插线板最多支持 10 对连接（20 个字母）");
  }
  const used = new Set();
  const pairs = [];
  for (let i = 0; i < compact.length; i += 2) {
    const a = compact[i];
    const b = compact[i + 1];
    if (a === b) throw new Error(`不能将插孔 ${a} 连接到自身`);
    if (used.has(a) || used.has(b)) {
      throw new Error(`插孔 ${used.has(a) ? a : b} 已被占用`);
    }
    used.add(a);
    used.add(b);
    pairs.push(a < b ? `${a}${b}` : `${b}${a}`);
  }
  return pairs;
}

function createPlugMap(pairs) {
  const map = new Array(26);
  for (let i = 0; i < 26; i += 1) map[i] = i;
  for (const pair of pairs) {
    const a = letterToIndex(pair[0]);
    const b = letterToIndex(pair[1]);
    map[a] = b;
    map[b] = a;
  }
  return map;
}

function makeRotor(name, ring = 0, position = 0) {
  if (!ROTOR_SPECS[name]) throw new Error(`未知转子型号：${name}`);
  const r = typeof ring === "string" ? letterToIndex(ring.toUpperCase()) : Number(ring);
  const p = typeof position === "string" ? letterToIndex(position.toUpperCase()) : Number(position);
  return {
    name,
    ring: mod(Number.isFinite(r) ? r : 0),
    position: mod(Number.isFinite(p) ? p : 0)
  };
}

export class EnigmaMachine {
  constructor(config = {}) {
    this.reflectorName = config.reflector ?? "B";
    this.plugboardPairs = parsePlugboard(config.plugboard ?? []);
    this.rotors = (config.rotors ?? ["I", "II", "III"]).map((name, i) =>
      makeRotor(name, config.rings?.[i] ?? 0, config.positions?.[i] ?? 0)
    );
    this._validate();
    this.plugMap = createPlugMap(this.plugboardPairs);
    this.initial = this.snapshot();
    this.lastTrace = null;
  }

  _validate() {
    if (this.rotors.length !== 3) throw new Error("Enigma I 必须装入 3 个转子");
    if (new Set(this.rotors.map((r) => r.name)).size !== 3) {
      throw new Error("三个槽位不能装入相同型号的转子");
    }
    if (!REFLECTORS[this.reflectorName]) {
      throw new Error(`未知反射器型号：${this.reflectorName}`);
    }
  }

  snapshot() {
    return {
      rotors: this.rotors.map(({ name, ring, position }) => ({ name, ring, position })),
      reflector: this.reflectorName,
      plugboard: [...this.plugboardPairs]
    };
  }

  reset() {
    this.rotors = this.initial.rotors.map((r) => ({ ...r }));
    this.reflectorName = this.initial.reflector;
    this.plugboardPairs = [...this.initial.plugboard];
    this.plugMap = createPlugMap(this.plugboardPairs);
    this.lastTrace = null;
  }

  applyConfiguration(config = {}) {
    const nextReflector = config.reflector ?? this.reflectorName;
    const nextRotorNames = config.rotors ?? this.rotors.map((r) => r.name);
    const nextRings = config.rings ?? this.rotors.map((r) => r.ring);
    const nextPositions = config.positions ?? this.rotors.map((r) => r.position);
    const nextPairs = parsePlugboard(config.plugboard ?? this.plugboardPairs);
    const nextRotors = nextRotorNames.map((name, i) => makeRotor(name, nextRings[i], nextPositions[i]));

    if (nextRotors.length !== 3) throw new Error("Enigma I 必须装入 3 个转子");
    if (new Set(nextRotors.map((r) => r.name)).size !== 3) {
      throw new Error("三个槽位不能装入相同型号的转子");
    }
    if (!REFLECTORS[nextReflector]) throw new Error(`未知反射器型号：${nextReflector}`);

    this.reflectorName = nextReflector;
    this.rotors = nextRotors;
    this.plugboardPairs = nextPairs;
    this.plugMap = createPlugMap(this.plugboardPairs);
    this.initial = this.snapshot();
    this.lastTrace = null;
  }

  setPositions(positions) {
    const src = Array.isArray(positions) ? positions : [...String(positions).toUpperCase()];
    if (src.length !== 3) throw new Error("窗口位置必须为 3 个字母或索引");
    this.rotors.forEach((rotor, i) => {
      const val = typeof src[i] === "string" ? letterToIndex(src[i]) : Number(src[i]);
      rotor.position = mod(val);
    });
    this.initial = this.snapshot();
  }

  stepRotorManual(slotIndex, delta) {
    if (slotIndex < 0 || slotIndex > 2) return;
    this.rotors[slotIndex].position = mod(this.rotors[slotIndex].position + delta);
    this.initial = this.snapshot();
  }

  /**
   * 军用 Enigma I 进位缺口固定在字母环外圈，不受 Ringstellung（环设置）影响。
   */
  isAtNotch(rotor) {
    return rotor.position === letterToIndex(ROTOR_SPECS[rotor.name].notch);
  }

  /**
   * 机械棘爪步进（含真实双步进 Double-Stepping）。
   * 返回每个转子是否在本拍发生步进，供 3D 动画与机械音效使用。
   */
  step() {
    const [left, middle, right] = this.rotors;
    const middleAtNotch = this.isAtNotch(middle);
    const rightAtNotch = this.isAtNotch(right);

    const stepped = [false, false, true];
    if (middleAtNotch) {
      left.position = mod(left.position + 1);
      middle.position = mod(middle.position + 1);
      stepped[0] = true;
      stepped[1] = true;
    } else if (rightAtNotch) {
      middle.position = mod(middle.position + 1);
      stepped[1] = true;
    }
    right.position = mod(right.position + 1);

    return {
      stepped,
      doubleStepped: middleAtNotch,
      positions: this.rotors.map((r) => r.position)
    };
  }

  _passRotor(contactIdx, rotor, reverse = false) {
    const shift = mod(rotor.position - rotor.ring);
    const pinIn = mod(contactIdx + shift);
    const pinOut = reverse ? REVERSE_MAPS[rotor.name][pinIn] : FORWARD_MAPS[rotor.name][pinIn];
    return mod(pinOut - shift);
  }

  encryptLetter(value) {
    const input = normalizeLetter(value);
    if (!input) return "";

    const stepInfo = this.step();
    const [left, middle, right] = this.rotors;

    const keyIdx = letterToIndex(input);
    const plugInIdx = this.plugMap[keyIdx];
    const etwInIdx = plugInIdx; // Wehrmacht Enigma I ETW = identity (A->A ... Z->Z)

    const r3FwdIdx = this._passRotor(etwInIdx, right, false);
    const r2FwdIdx = this._passRotor(r3FwdIdx, middle, false);
    const r1FwdIdx = this._passRotor(r2FwdIdx, left, false);

    const ukwIdx = REFLECTOR_MAPS[this.reflectorName][r1FwdIdx];

    const r1RevIdx = this._passRotor(ukwIdx, left, true);
    const r2RevIdx = this._passRotor(r1RevIdx, middle, true);
    const r3RevIdx = this._passRotor(r2RevIdx, right, true);

    const etwOutIdx = r3RevIdx;
    const lampIdx = this.plugMap[etwOutIdx];
    const output = indexToLetter(lampIdx);

    this.lastTrace = {
      input,
      output,
      keyIdx,
      plugInIdx,
      etwInIdx,
      forwardIdx: [r3FwdIdx, r2FwdIdx, r1FwdIdx],
      ukwIdx,
      reverseIdx: [r1RevIdx, r2RevIdx, r3RevIdx],
      etwOutIdx,
      lampIdx,
      plugIn: indexToLetter(plugInIdx),
      etwIn: indexToLetter(etwInIdx),
      forward: [indexToLetter(r3FwdIdx), indexToLetter(r2FwdIdx), indexToLetter(r1FwdIdx)],
      reflected: indexToLetter(ukwIdx),
      reverse: [indexToLetter(r1RevIdx), indexToLetter(r2RevIdx), indexToLetter(r3RevIdx)],
      etwOut: indexToLetter(etwOutIdx),
      stepped: stepInfo.stepped,
      doubleStepped: stepInfo.doubleStepped,
      positions: stepInfo.positions,
      window: this.getDisplayPositions(),
      rotorNames: this.rotors.map((r) => r.name),
      reflector: this.reflectorName
    };

    return output;
  }

  encryptText(text) {
    let out = "";
    for (const ch of String(text ?? "").toUpperCase()) {
      if (ALPHABET.includes(ch)) {
        out += this.encryptLetter(ch);
      }
    }
    return out;
  }

  getDisplayPositions() {
    return this.rotors.map((r) => indexToLetter(r.position)).join("");
  }

  getInitialDisplayPositions() {
    return this.initial.rotors.map((r) => indexToLetter(r.position)).join("");
  }
}

export function randomConfiguration(random = Math.random) {
  const allRotors = Object.keys(ROTOR_SPECS);
  const pool = [...allRotors];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const letters = [...ALPHABET];
  for (let i = letters.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const pairs = [];
  for (let i = 0; i < 10; i += 2) {
    const a = letters[i];
    const b = letters[i + 1];
    pairs.push(a < b ? `${a}${b}` : `${b}${a}`);
  }
  return {
    rotors: pool.slice(0, 3),
    rings: [0, 1, 2].map(() => Math.floor(random() * 26)),
    positions: [0, 1, 2].map(() => Math.floor(random() * 26)),
    reflector: random() > 0.5 ? "B" : "C",
    plugboard: pairs
  };
}

export function runSelfTests() {
  const results = [];

  // 1. Standard Enigma I vector: AAAAA -> BDZGO
  const m1 = new EnigmaMachine();
  const r1 = m1.encryptText("AAAAA");
  results.push({ id: "STD", label: "基础向量 AAAAA→BDZGO", pass: r1 === "BDZGO", actual: r1 });

  // 2. Authentic Double-Stepping: I-II-III @ ADU -> ADV, AEW, BFX
  const m2 = new EnigmaMachine({ rotors: ["I", "II", "III"], positions: [0, 3, 20] });
  const seq = [];
  for (let i = 0; i < 3; i += 1) {
    m2.encryptLetter("A");
    seq.push(m2.getDisplayPositions());
  }
  results.push({
    id: "STEP",
    label: "机械双步进 ADV→AEW→BFX",
    pass: seq.join("-") === "ADV-AEW-BFX",
    actual: seq.join("-")
  });

  // 3. Operation Barbarossa 1941 historical message verification
  const p = HISTORICAL_PRESETS.barbarossa;
  const m3 = new EnigmaMachine(p);
  const plain = m3.encryptText(p.sampleText);
  const expectedPrefix = "AUFKLXABTEILUNGXVONXKURTINOWAXKURTINOWAXNORDWESTLXSEBEZXSEBEZXUAFFLIEGERSTRASZERIQTUNGXDUBROWKIXDUBROWKIXOPOTSCHKAXOPOTSCHKAXUMXEINSAQTDREINULLXUHRANGETRETENXANGRIFFXINFXRGTX";
  results.push({
    id: "1941",
    label: "1941 巴巴罗萨真实密电还原",
    pass: plain === expectedPrefix,
    actual: plain.slice(0, 24)
  });

  // 4. Reciprocity & no self-encryption across 100 chars
  const m4 = new EnigmaMachine(p);
  const sample = "THEQUICKBROWNFOXJUMPSOVERTHELAZYDOGTHEQUICKBROWNFOXJUMPSOVERTHELAZYDOG";
  let noSelf = true;
  let cipher = "";
  for (const ch of sample) {
    const c = m4.encryptLetter(ch);
    if (c === ch) noSelf = false;
    cipher += c;
  }
  m4.reset();
  const roundtrip = m4.encryptText(cipher);
  results.push({
    id: "SYM",
    label: "互逆对称与永不自加密",
    pass: noSelf && roundtrip === sample,
    actual: `${noSelf ? "无自加密" : "异常"}/${roundtrip === sample ? "可逆" : "不可逆"}`
  });

  return results;
}
