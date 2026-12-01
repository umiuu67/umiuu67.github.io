import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ALPHABET, ROTOR_SPECS, letterToIndex, mod } from "../enigma/core.js";

// 真实 Wehrmacht Enigma I 的 9-8-9 德式键盘与灯板布局
export const ENIGMA_ROWS = Object.freeze(["QWERTZUIO", "ASDFGHJK", "PYXCVBNML"]);

const PLUG_PALETTE = [
  0xb84a39, // 复古红棕
  0x4b879c, // 军工靛蓝
  0xc89a45, // 暖赭黄
  0x57886c, // 复古墨绿
  0x99658e, // 暗梅紫
  0xc27042, // 陶土橙
  0x647ea8, // 钢青灰
  0x9a8955, // 卡其橄榄
  0xa85566, // 暗酒红
  0x4d9286  // 铜绿青
];

const ROMAN_MAP = { I: "I", II: "II", III: "III", IV: "IV", V: "V" };

const CAMERA_PRESETS = {
  solid: { pos: new THREE.Vector3(0.45, 8.1, 10.2), target: new THREE.Vector3(0, 0.52, 0.05) },
  xray: { pos: new THREE.Vector3(3.8, 6.6, 8.8), target: new THREE.Vector3(0, 0.5, -0.35) },
  exploded: { pos: new THREE.Vector3(0.3, 4.6, 7.8), target: new THREE.Vector3(0, 0.88, -0.65) }
};

function makeWoodTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#4b2e1b";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 14 + Math.sin(y * 0.13) * 5;
    const tone = 56 + Math.floor(Math.sin(y * 0.09 + wave * 0.08) * 16 + Math.random() * 7);
    ctx.fillStyle = `rgb(${tone + 26}, ${Math.max(18, tone - 2)}, ${Math.max(10, tone - 20)})`;
    ctx.fillRect(0, y, 512, 2);
  }
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 65; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? "#24130a" : "#784c2d";
    ctx.lineWidth = 1 + Math.random() * 2.5;
    ctx.beginPath();
    const y0 = Math.random() * 512;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(170, y0 + (Math.random() - 0.5) * 28, 340, y0 + (Math.random() - 0.5) * 28, 512, y0 + (Math.random() - 0.5) * 14);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBakeliteBump() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 115 + Math.floor(Math.random() * 34);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function makeBrushedMetalTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#c8a45c";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 1) {
    const shade = 188 + Math.floor((Math.random() - 0.5) * 26);
    ctx.fillStyle = `rgba(${shade}, ${Math.floor(shade * 0.82)}, ${Math.floor(shade * 0.44)}, 0.45)`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * 为转子圆柱侧面生成 26 字母真实刻度带纹理（含缺口红铜刻度记号）
 * 贴图横轴 u ∈ [0,1] 环绕 26 个字母，旋转圆柱即可真实露出对应字母。
 */
function makeRotorBandTexture(rotorName) {
  const w = 1024;
  const h = 128;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#ece5d3";
  ctx.fillRect(0, 0, w, h);

  // 上下微暗边线增加圆柱立体感
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
  edgeGrad.addColorStop(0, "rgba(40,30,18,0.28)");
  edgeGrad.addColorStop(0.16, "rgba(40,30,18,0)");
  edgeGrad.addColorStop(0.84, "rgba(40,30,18,0)");
  edgeGrad.addColorStop(1, "rgba(40,30,18,0.28)");
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  const notchLetter = ROTOR_SPECS[rotorName]?.notch ?? "Q";
  const step = w / 26;

  for (let i = 0; i < 26; i += 1) {
    const letter = ALPHABET[i];
    const cx = (i + 0.5) * step;
    const isNotch = letter === notchLetter;

    ctx.strokeStyle = "rgba(35,28,20,0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(i * step, 8);
    ctx.lineTo(i * step, h - 8);
    ctx.stroke();

    if (isNotch) {
      ctx.fillStyle = "rgba(184, 74, 57, 0.2)";
      ctx.fillRect(i * step + 1, 8, step - 2, h - 16);
      ctx.fillStyle = "#b84a39";
      ctx.fillRect(cx - 4, 8, 8, 12);
    }

    ctx.save();
    ctx.translate(cx, h * 0.54);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = isNotch ? "#922d1e" : "#1a1714";
    ctx.font = "700 34px 'JetBrains Mono', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, 0, 0);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeKeyCapTexture(letter) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");

  const bg = ctx.createRadialGradient(54, 48, 8, 64, 64, 62);
  bg.addColorStop(0, "#2b2f33");
  bg.addColorStop(0.75, "#15181b");
  bg.addColorStop(1, "#0b0d0f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = "rgba(220, 212, 195, 0.25)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#f1eadc";
  ctx.font = "700 62px 'Inter', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, 64, 67);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeLampTexture(letter, lit = false) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");

  if (lit) {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#fff8db");
    g.addColorStop(0.42, "#ffd977");
    g.addColorStop(0.85, "#c98324");
    g.addColorStop(1, "#4b2f0b");
    ctx.fillStyle = g;
  } else {
    const g = ctx.createRadialGradient(56, 52, 8, 64, 64, 62);
    g.addColorStop(0, "#24282b");
    g.addColorStop(1, "#101315");
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = lit ? "#221402" : "#7c7769";
  ctx.font = "700 60px 'Inter', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, 64, 67);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlateTexture(title, sub) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#171a1c";
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = "#c9a45c";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 124);

  ctx.fillStyle = "#e6cfa0";
  ctx.font = "700 44px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 256, 58);

  ctx.fillStyle = "#9fa6aa";
  ctx.font = "600 20px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(sub, 256, 104);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmallTagTexture(text, bgColor = "#14181b", textColor = "#e7cfa0") {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = textColor;
  ctx.font = "700 34px 'JetBrains Mono', Consolas, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 64, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWireOverlay(mesh, group, color = 0x9ab0b8, opacity = 0.32) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 26);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const line = new THREE.LineSegments(edges, mat);
  line.position.copy(mesh.position);
  line.rotation.copy(mesh.rotation);
  line.scale.copy(mesh.scale);
  group.add(line);
  return { line, mat, targetOpacity: opacity };
}

export class EnigmaScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.viewMode = "solid"; // 'solid' | 'xray' | 'exploded'
    this.lidOpen = true;
    this.activeLampLetter = null;
    this.selectedPlugLetter = null;
    this.currentPlugPairs = [];
    this.currentTrace = null;

    this.keys = new Map();
    this.lamps = new Map();
    this.plugSockets = new Map();
    this.plugCables = [];
    this.rotorAssemblies = [];
    this.rotorSlots = [];
    this.interactiveMeshes = [];

    this.shellMaterials = [];
    this.wireOverlays = [];
    this.signalObjects = [];
    this.signalPulses = [];

    this.cameraTween = null;
    this.clock = new THREE.Clock();
    this.pointerDownPos = { x: 0, y: 0 };
    this.hoveredMesh = null;
    this.pressedKey3D = null;
    this.disposed = false;

    this._initRenderer();
    this._initLightingAndStage();
    this._buildMachine();
    this._bindEvents();
    this._resize();

    this.renderer.setAnimationLoop(() => this._animate());
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1113);
    this.scene.fog = new THREE.FogExp2(0x0e1113, 0.026);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 真实摄影棚环境反射贴图
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
    this.camera.position.copy(CAMERA_PRESETS.solid.pos);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 16.5;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.copy(CAMERA_PRESETS.solid.target);

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
  }

  _initLightingAndStage() {
    const hemi = new THREE.HemisphereLight(0xf3eee2, 0x172026, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe7c2, 2.5);
    keyLight.position.set(5.5, 10.5, 7.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    const d = 6.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7ac7c4, 1.05);
    rimLight.position.set(-7.5, 4.2, -6.0);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xd8b274, 0.55);
    fillLight.position.set(-3.5, 2.5, 6.5);
    this.scene.add(fillLight);

    // 跟随亮灯的动态钨丝点光源
    this.lampGlowLight = new THREE.PointLight(0xffcb66, 0, 2.4, 2);
    this.lampGlowLight.position.set(0, 1.5, 0);
    this.scene.add(this.lampGlowLight);

    // 展台微反光暗炭台面与精密工程刻度环
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 72),
      new THREE.MeshStandardMaterial({ color: 0x0f1316, roughness: 0.88, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.16;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ringMat = new THREE.LineBasicMaterial({ color: 0xd4ad63, transparent: true, opacity: 0.12 });
    [4.8, 5.4].forEach((r) => {
      const pts = [];
      for (let i = 0; i <= 96; i += 1) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, -1.15, Math.sin(a) * r));
      }
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
    });
  }

  _registerShellMaterial(mat) {
    mat.transparent = true;
    mat.opacity = 1;
    this.shellMaterials.push(mat);
    return mat;
  }

  _buildMachine() {
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.shellGroup = new THREE.Group();
    this.root.add(this.shellGroup);

    this.internalGroup = new THREE.Group();
    this.root.add(this.internalGroup);

    this.signalGroup = new THREE.Group();
    this.root.add(this.signalGroup);

    this.plugCableGroup = new THREE.Group();
    this.root.add(this.plugCableGroup);

    // 共享程序化材质
    const woodTex = makeWoodTexture();
    const bakeliteBump = makeBakeliteBump();
    const brassTex = makeBrushedMetalTexture();

    this.mats = {
      wood: this._registerShellMaterial(
        new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.025, roughness: 0.62, metalness: 0.05 })
      ),
      woodDark: this._registerShellMaterial(
        new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8e694e, roughness: 0.72, metalness: 0.04 })
      ),
      bakelite: this._registerShellMaterial(
        new THREE.MeshStandardMaterial({ color: 0x14181c, bumpMap: bakeliteBump, bumpScale: 0.012, roughness: 0.42, metalness: 0.18 })
      ),
      deckTrim: this._registerShellMaterial(
        new THREE.MeshStandardMaterial({ color: 0x1c2227, roughness: 0.35, metalness: 0.32 })
      ),
      brass: new THREE.MeshStandardMaterial({ map: brassTex, color: 0xe3c078, roughness: 0.28, metalness: 0.88 }),
      brassDark: new THREE.MeshStandardMaterial({ color: 0x9b7941, roughness: 0.38, metalness: 0.78 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xaab3ba, roughness: 0.25, metalness: 0.9 }),
      rotorBody: new THREE.MeshStandardMaterial({ color: 0x1b1f23, roughness: 0.48, metalness: 0.24 }),
      reflectorBody: new THREE.MeshStandardMaterial({ color: 0x26353a, roughness: 0.36, metalness: 0.62 }),
      socketMetal: new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.3, metalness: 0.84 }),
      socketSelected: new THREE.MeshStandardMaterial({ color: 0x5bc7bd, emissive: 0x2f9b92, emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.6 })
    };

    this._buildWoodCaseAndLid();
    this._buildBakeliteDeck();
    this._buildLampboard();
    this._buildKeyboard();
    this._buildPlugboard();
    this._buildInternalRotorsAndSpindle();
  }

  _buildWoodCaseAndLid() {
    // 四壁中空核桃木外壳（内部留出真实空间容纳转子轴系）
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 5.5), this.mats.wood);
    bottom.position.set(0, -1.03, 0);
    bottom.castShadow = true;
    bottom.receiveShadow = true;
    this.shellGroup.add(bottom);
    this.wireOverlays.push(addWireOverlay(bottom, this.shellGroup, 0xd4ad63, 0.28));

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.05, 5.5), this.mats.wood);
    leftWall.position.set(-3.26, -0.05, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.shellGroup.add(leftWall);
    this.wireOverlays.push(addWireOverlay(leftWall, this.shellGroup, 0xd4ad63, 0.28));

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.05, 5.5), this.mats.wood);
    rightWall.position.set(3.26, -0.05, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.shellGroup.add(rightWall);
    this.wireOverlays.push(addWireOverlay(rightWall, this.shellGroup, 0xd4ad63, 0.28));

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.24, 2.05, 0.26), this.mats.wood);
    backWall.position.set(0, -0.05, -2.62);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.shellGroup.add(backWall);
    this.wireOverlays.push(addWireOverlay(backWall, this.shellGroup, 0xd4ad63, 0.25));

    // 前立面低木框（上方露插线板）
    const frontRailBottom = new THREE.Mesh(new THREE.BoxGeometry(6.24, 0.24, 0.24), this.mats.wood);
    frontRailBottom.position.set(0, -0.95, 2.63);
    this.shellGroup.add(frontRailBottom);

    // 四个黄铜护角与橡胶垫脚
    [[-3.36, 2.71], [3.36, 2.71], [-3.36, -2.71], [3.36, -2.71]].forEach(([x, z]) => {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.24), this.mats.brassDark);
      corner.position.set(x, -0.92, z);
      this.shellGroup.add(corner);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.12, 16), this.mats.rotorBody);
      foot.position.set(x * 0.9, -1.14, z * 0.9);
      this.shellGroup.add(foot);
    });

    // 后部双黄铜铰链
    [-1.9, 1.9].forEach((x) => {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 16), this.mats.brass);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, 0.98, -2.74);
      this.shellGroup.add(hinge);
    });

    // 可开合铰链上盖
    this.lidGroup = new THREE.Group();
    this.lidGroup.position.set(0, 0.98, -2.68);
    this.lidGroup.rotation.x = -1.84; // 默认自然翻开 105°
    this.shellGroup.add(this.lidGroup);

    const lidTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 5.5), this.mats.wood);
    lidTop.position.set(0, 0.1, 2.68);
    lidTop.castShadow = true;
    this.lidGroup.add(lidTop);
    this.wireOverlays.push(addWireOverlay(lidTop, this.lidGroup, 0xd4ad63, 0.22));

    const lidInset = new THREE.Mesh(new THREE.BoxGeometry(6.24, 0.06, 4.94), this.mats.woodDark);
    lidInset.position.set(0, -0.02, 2.68);
    this.lidGroup.add(lidInset);

    // 盖内复古黄铜铭牌
    const plateMat = this._registerShellMaterial(
      new THREE.MeshStandardMaterial({ map: makePlateTexture("ENIGMA I", "WEHRMACHT · SER. A-1938"), roughness: 0.35, metalness: 0.45 })
    );
    const lidPlate = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.65), plateMat);
    lidPlate.rotation.x = Math.PI / 2;
    lidPlate.position.set(0, -0.055, 1.65);
    this.lidGroup.add(lidPlate);
  }

  _buildBakeliteDeck() {
    // 主黑胶木操作台（分为后部转子盖板 + 中部灯板平面 + 前部微倾斜键盘阶梯）
    // 1. 后部转子区周边盖板（中间留出真实开口给转子拨轮与窗）
    const rotorBackDeck = new THREE.Mesh(new THREE.BoxGeometry(6.22, 0.14, 0.9), this.mats.bakelite);
    rotorBackDeck.position.set(0, 0.92, -2.02);
    rotorBackDeck.receiveShadow = true;
    this.shellGroup.add(rotorBackDeck);

    const rotorLeftDeck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.48), this.mats.bakelite);
    rotorLeftDeck.position.set(-2.24, 0.92, -0.92);
    this.shellGroup.add(rotorLeftDeck);

    const rotorRightDeck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.48), this.mats.bakelite);
    rotorRightDeck.position.set(2.24, 0.92, -0.92);
    this.shellGroup.add(rotorRightDeck);

    // 3 个转子槽之间的细分隔隔板
    [-0.45, 0.45].forEach((x) => {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.48), this.mats.bakelite);
      divider.position.set(x, 0.92, -0.92);
      this.shellGroup.add(divider);
    });

    // 转子槽前端黄铜铭牌条与窗框
    const windowFrameBar = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.08, 0.2), this.mats.brassDark);
    windowFrameBar.position.set(0, 0.99, -0.2);
    this.shellGroup.add(windowFrameBar);

    // 2. 中部灯板平面
    const lampDeck = new THREE.Mesh(new THREE.BoxGeometry(6.22, 0.14, 1.56), this.mats.bakelite);
    lampDeck.position.set(0, 0.88, 0.56);
    lampDeck.receiveShadow = true;
    this.shellGroup.add(lampDeck);
    this.wireOverlays.push(addWireOverlay(lampDeck, this.shellGroup, 0x8bb8c4, 0.25));

    // 3. 前部微微下倾的键盘阶梯平台
    const keyDeck = new THREE.Mesh(new THREE.BoxGeometry(6.22, 0.16, 1.55), this.mats.deckTrim);
    keyDeck.position.set(0, 0.68, 1.98);
    keyDeck.rotation.x = 0.14;
    keyDeck.receiveShadow = true;
    this.shellGroup.add(keyDeck);
    this.wireOverlays.push(addWireOverlay(keyDeck, this.shellGroup, 0x8bb8c4, 0.25));

    // 前沿细黄铜装饰条
    const frontBrassTrim = new THREE.Mesh(new THREE.BoxGeometry(6.26, 0.07, 0.09), this.mats.brass);
    frontBrassTrim.position.set(0, 0.58, 2.72);
    this.shellGroup.add(frontBrassTrim);

    // 转子槽上方黄铜窗口标识指针（3 个转子槽位，x = -0.9, 0, 0.9）
    this.slotTagMeshes = [];
    const slotXs = [-0.9, 0, 0.9];
    slotXs.forEach((x, idx) => {
      // 镂空观察窗黄铜指示针（不遮挡下方真实旋转的字母刻度带）
      const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 3), this.mats.brass);
      pointer.rotation.x = -Math.PI / 2;
      pointer.position.set(x - 0.12, 1.04, -0.35);
      this.shellGroup.add(pointer);

      // 当前转子型号铭牌（I–V 动态更新）
      const tagMat = new THREE.MeshStandardMaterial({
        map: makeSmallTagTexture(["I", "II", "III"][idx]),
        roughness: 0.4,
        metalness: 0.2
      });
      const tagMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.18), tagMat);
      tagMesh.rotation.x = -Math.PI / 2;
      tagMesh.position.set(x - 0.12, 1.035, -0.18);
      this.shellGroup.add(tagMesh);
      this.slotTagMeshes.push(tagMesh);
    });
  }

  _buildLampboard() {
    const rowZ = [0.06, 0.52, 0.98];
    const spacing = 0.62;

    ENIGMA_ROWS.forEach((row, rIdx) => {
      const startX = -((row.length - 1) * spacing) / 2;
      [...row].forEach((letter, cIdx) => {
        const x = startX + cIdx * spacing;
        const z = rowZ[rIdx];

        const group = new THREE.Group();
        group.position.set(x, 0.96, z);

        // 暗黄铜灯座环
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 10, 28), this.mats.brassDark);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.02;
        group.add(ring);

        // 磨砂玻璃灯窗
        const offTex = makeLampTexture(letter, false);
        const onTex = makeLampTexture(letter, true);
        const capMat = new THREE.MeshStandardMaterial({
          map: offTex,
          emissive: new THREE.Color(0xffbe4f),
          emissiveMap: onTex,
          emissiveIntensity: 0,
          roughness: 0.36,
          metalness: 0.08
        });
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 24), capMat);
        cap.position.y = 0.015;
        cap.rotation.y = -Math.PI / 2;
        group.add(cap);

        this.root.add(group);
        this.lamps.set(letter, {
          letter,
          group,
          capMat,
          offTex,
          onTex,
          intensity: 0,
          targetIntensity: 0,
          worldPos: new THREE.Vector3(x, 0.97, z)
        });
      });
    });
  }

  _buildKeyboard() {
    const rowZ = [1.46, 1.94, 2.42];
    const rowY = [0.82, 0.75, 0.68];
    const spacing = 0.62;

    ENIGMA_ROWS.forEach((row, rIdx) => {
      const startX = -((row.length - 1) * spacing) / 2;
      [...row].forEach((letter, cIdx) => {
        const x = startX + cIdx * spacing;
        const y = rowY[rIdx];
        const z = rowZ[rIdx];

        const group = new THREE.Group();
        group.position.set(x, y, z);
        group.rotation.x = 0.14;

        // 细钢键杆
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12), this.mats.steel);
        stem.position.y = -0.06;
        group.add(stem);

        // 抛光银色外圈
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.215, 0.08, 28), this.mats.steel);
        rim.position.y = 0.07;
        rim.castShadow = true;
        group.add(rim);

        // 黑底白字键帽
        const topTex = makeKeyCapTexture(letter);
        const capMat = new THREE.MeshStandardMaterial({
          map: topTex,
          roughness: 0.35,
          metalness: 0.12
        });
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.092, 28), capMat);
        cap.position.y = 0.072;
        cap.rotation.y = -Math.PI / 2;
        cap.userData = { type: "key", letter };
        group.add(cap);

        this.root.add(group);
        this.interactiveMeshes.push(cap);
        this.keys.set(letter, {
          letter,
          group,
          capMat,
          baseY: y,
          pressAmount: 0,
          targetPress: 0,
          worldPos: new THREE.Vector3(x, y + 0.05, z)
        });
      });
    });
  }

  _buildPlugboard() {
    // 机身正面 Steckerbrett 胶木面板
    const panel = new THREE.Mesh(new THREE.BoxGeometry(6.14, 1.38, 0.12), this.mats.bakelite);
    panel.position.set(0, -0.18, 2.72);
    this.shellGroup.add(panel);

    const rowY = [0.22, -0.16, -0.54];
    const spacing = 0.62;

    ENIGMA_ROWS.forEach((row, rIdx) => {
      const startX = -((row.length - 1) * spacing) / 2;
      [...row].forEach((letter, cIdx) => {
        const x = startX + cIdx * spacing;
        const y = rowY[rIdx];
        const z = 2.8;

        const group = new THREE.Group();
        group.position.set(x, y, z);

        // 双插孔黄铜套筒（真实 Enigma 为上下双插针）
        const upperPin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.07, 16), this.mats.socketMetal.clone());
        upperPin.rotation.x = Math.PI / 2;
        upperPin.position.y = 0.048;
        upperPin.userData = { type: "plug", letter };
        group.add(upperPin);

        const lowerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.07, 16), upperPin.material);
        lowerPin.rotation.x = Math.PI / 2;
        lowerPin.position.y = -0.048;
        lowerPin.userData = { type: "plug", letter };
        group.add(lowerPin);

        // 不可见大一点的点击命中区方便精准点中
        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.32, 0.18),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitBox.userData = { type: "plug", letter };
        group.add(hitBox);

        // 插孔上方字母小丝印
        const lbl = new THREE.Mesh(
          new THREE.PlaneGeometry(0.22, 0.11),
          new THREE.MeshBasicMaterial({ map: makeSmallTagTexture(letter, "#14181c", "#cfc7b2"), transparent: false })
        );
        lbl.position.set(0, 0.145, -0.01);
        group.add(lbl);

        this.root.add(group);
        this.interactiveMeshes.push(hitBox);
        this.plugSockets.set(letter, {
          letter,
          group,
          socketMat: upperPin.material,
          worldPos: new THREE.Vector3(x, y, z + 0.06)
        });
      });
    });
  }

  _buildInternalRotorsAndSpindle() {
    // 内部转子主轴位置 (y = 0.24, z = -0.92)，使半径 0.86 的转子顶部刚好齐平露出面板槽口 (y = 1.1)
    this.spindleY = 0.24;
    this.spindleZ = -0.92;

    // 贯穿钢轴
    this.spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 5.4, 24),
      this.mats.steel
    );
    this.spindle.rotation.z = Math.PI / 2;
    this.spindle.position.set(0, this.spindleY, this.spindleZ);
    this.internalGroup.add(this.spindle);

    // 固定元件 X 坐标：solid/xray 紧凑排布，exploded 拉开间距
    this.layoutCompact = { ukw: -1.86, rotors: [-0.9, 0.0, 0.9], etw: 1.86 };
    this.layoutExploded = { ukw: -2.9, rotors: [-1.45, 0.0, 1.45], etw: 2.9 };

    // 1. 左侧 UKW 反射器（固定不转）
    this.ukwGroup = new THREE.Group();
    this.ukwGroup.position.set(this.layoutCompact.ukw, this.spindleY, this.spindleZ);
    const ukwDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.34, 40), this.mats.reflectorBody);
    ukwDrum.rotation.z = Math.PI / 2;
    this.ukwGroup.add(ukwDrum);
    const ukwRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.035, 12, 48), this.mats.brass);
    ukwRing.rotation.y = Math.PI / 2;
    ukwRing.position.x = 0.17;
    this.ukwGroup.add(ukwRing);
    this._add26ContactPins(this.ukwGroup, 0.18, 0.56);
    this.internalGroup.add(this.ukwGroup);

    // 2. 右侧 ETW 进位轮（固定不转）
    this.etwGroup = new THREE.Group();
    this.etwGroup.position.set(this.layoutCompact.etw, this.spindleY, this.spindleZ);
    const etwDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.24, 40), this.mats.brassDark);
    etwDrum.rotation.z = Math.PI / 2;
    this.etwGroup.add(etwDrum);
    this._add26ContactPins(this.etwGroup, -0.13, 0.56);
    this.internalGroup.add(this.etwGroup);

    // 3. 中间 3 个可转动转子总成（索引 0=左转子 R1，1=中转子 R2，2=右转子 R3）
    this.rotorAssemblies = [0, 1, 2].map((slotIdx) => {
      const container = new THREE.Group();
      container.position.set(this.layoutCompact.rotors[slotIdx], this.spindleY, this.spindleZ);

      const wheel = new THREE.Group();
      container.add(wheel);

      // 黑胶木转子芯
      const coreDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.42, 44), this.mats.rotorBody);
      coreDrum.rotation.z = Math.PI / 2;
      wheel.add(coreDrum);

      // 26 字母刻度环（紧贴左侧，位于观察窗正下方）
      const bandTex = makeRotorBandTexture(["I", "II", "III"][slotIdx]);
      const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.42, metalness: 0.06 });
      const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.765, 0.765, 0.22, 52, 1, true), bandMat);
      bandMesh.rotation.z = Math.PI / 2;
      bandMesh.position.x = -0.12;
      wheel.add(bandMesh);

      // 锯齿黄铜指拨轮（略高出面板槽口，支持直接鼠标点击步进！）
      const thumbWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.14, 26), this.mats.brass);
      thumbWheel.rotation.z = Math.PI / 2;
      thumbWheel.position.x = 0.13;
      thumbWheel.castShadow = true;
      thumbWheel.userData = { type: "rotor", slot: slotIdx };
      wheel.add(thumbWheel);

      // 指拨轮外缘 26 颗精细防滑滚花齿
      for (let t = 0; t < 26; t += 1) {
        const a = (t / 26) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.055, 0.055), this.mats.brass);
        tooth.position.set(0.13, Math.cos(a) * 0.89, Math.sin(a) * 0.89);
        tooth.rotation.x = a;
        tooth.userData = { type: "rotor", slot: slotIdx };
        wheel.add(tooth);
      }

      // 左右端面 26 颗黄铜接触针脚
      this._add26ContactPins(wheel, -0.22, 0.56);
      this._add26ContactPins(wheel, 0.22, 0.56);

      this.internalGroup.add(container);
      this.interactiveMeshes.push(thumbWheel);

      return {
        slotIdx,
        container,
        wheel,
        bandMesh,
        bandMat,
        rotorName: ["I", "II", "III"][slotIdx],
        currentAngle: 0,
        targetAngle: 0
      };
    });
  }

  _add26ContactPins(parent, xOffset, radius) {
    const geo = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, this.mats.brass, 26);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2;
      dummy.position.set(xOffset, Math.cos(a) * radius, Math.sin(a) * radius);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    parent.add(mesh);
  }

  /**
   * 同步转子型号、窗口位置与插线板（全部由状态直接驱动，零 DOM 轮询）
   */
  syncMachineState(machine) {
    machine.rotors.forEach((r, idx) => {
      const asm = this.rotorAssemblies[idx];
      if (!asm) return;

      // 如果更换了转子型号，动态重绘 26 字母刻度带（含对应缺口位置）与面板铭牌
      if (asm.rotorName !== r.name) {
        asm.rotorName = r.name;
        const oldTex = asm.bandMat.map;
        asm.bandMat.map = makeRotorBandTexture(r.name);
        asm.bandMat.needsUpdate = true;
        oldTex?.dispose();

        const tagMesh = this.slotTagMeshes[idx];
        if (tagMesh) {
          const oldTag = tagMesh.material.map;
          tagMesh.material.map = makeSmallTagTexture(ROMAN_MAP[r.name] || r.name);
          tagMesh.material.needsUpdate = true;
          oldTag?.dispose();
        }
      }

      // 将目标字母旋转到顶面观察窗位置（+Y 前倾一点，对齐视角）
      // CylinderGeometry 默认 u 方向环绕 Y 轴，旋转 Z=90° 后字母位置精确对齐窗口
      const stepRad = (Math.PI * 2) / 26;
      const desired = -((r.position + 0.5) * stepRad) + Math.PI * 0.5;
      // 最短角路径平滑插值
      let diff = desired - asm.targetAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      asm.targetAngle += diff;
    });

    this.setPlugboardPairs(machine.plugboardPairs);
  }

  setPlugboardPairs(pairs = []) {
    const key = pairs.join("|");
    if (key === this.currentPlugPairs.join("|")) return;
    this.currentPlugPairs = [...pairs];

    // 清除旧编织线
    this.plugCables.forEach((obj) => {
      this.plugCableGroup.remove(obj);
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
    });
    this.plugCables.length = 0;

    // 重置所有插孔高亮
    this._refreshPlugSocketHighlights();

    // 生成真实悬垂物理弧线的双头编织插接线
    pairs.forEach((pair, idx) => {
      const sockA = this.plugSockets.get(pair[0]);
      const sockB = this.plugSockets.get(pair[1]);
      if (!sockA || !sockB) return;

      const color = PLUG_PALETTE[idx % PLUG_PALETTE.length];
      const group = new THREE.Group();

      const pA = sockA.worldPos.clone();
      const pB = sockB.worldPos.clone();
      const dist = pA.distanceTo(pB);
      const droop = Math.min(0.85, 0.28 + dist * 0.14);
      const midZ = 2.86 + 0.22 + (idx % 4) * 0.08;

      const curve = new THREE.CatmullRomCurve3([
        pA.clone().add(new THREE.Vector3(0, 0, 0.04)),
        pA.clone().add(new THREE.Vector3(0, -droop * 0.35, 0.24 + (idx % 3) * 0.05)),
        new THREE.Vector3((pA.x + pB.x) / 2, Math.min(pA.y, pB.y) - droop, midZ),
        pB.clone().add(new THREE.Vector3(0, -droop * 0.35, 0.24 + (idx % 3) * 0.05)),
        pB.clone().add(new THREE.Vector3(0, 0, 0.04))
      ]);

      const tubeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.034, 10, false), tubeMat);
      tube.castShadow = true;
      group.add(tube);

      // 双端黑胶木插头与色环
      const plugBodyMat = new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.45, metalness: 0.2 });
      const plugRingMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.15 });
      [pA, pB].forEach((pos) => {
        const plug = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.18), plugBodyMat);
        plug.position.set(pos.x, pos.y, pos.z + 0.05);
        group.add(plug);

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.08), plugRingMat);
        collar.position.set(pos.x, pos.y, pos.z + 0.12);
        group.add(collar);
      });

      this.plugCableGroup.add(group);
      this.plugCables.push(group);
    });
  }

  setSelectedPlugLetter(letter) {
    this.selectedPlugLetter = letter || null;
    this._refreshPlugSocketHighlights();
  }

  _refreshPlugSocketHighlights() {
    const pairedSet = new Set();
    this.currentPlugPairs.forEach((p) => {
      pairedSet.add(p[0]);
      pairedSet.add(p[1]);
    });
    this.plugSockets.forEach((sock, letter) => {
      if (letter === this.selectedPlugLetter) {
        sock.socketMat.color.setHex(0x5bc7bd);
        sock.socketMat.emissive.setHex(0x2a8f86);
        sock.socketMat.emissiveIntensity = 0.9;
      } else if (pairedSet.has(letter)) {
        sock.socketMat.color.setHex(0xe3c078);
        sock.socketMat.emissive.setHex(0x000000);
        sock.socketMat.emissiveIntensity = 0;
      } else {
        sock.socketMat.color.setHex(0x9b7941);
        sock.socketMat.emissive.setHex(0x000000);
        sock.socketMat.emissiveIntensity = 0;
      }
    });
  }

  pressKeyVisual(letter) {
    const k = this.keys.get(letter);
    if (k) k.targetPress = 1;
  }

  releaseKeyVisual(letter) {
    const k = this.keys.get(letter);
    if (k) k.targetPress = 0;
  }

  setActiveLamp(letter) {
    this.activeLampLetter = letter || null;
    this.lamps.forEach((lamp, ch) => {
      const lit = ch === this.activeLampLetter;
      lamp.targetIntensity = lit ? 2.4 : 0;
      lamp.capMat.map = lit ? lamp.onTex : lamp.offTex;
      lamp.capMat.needsUpdate = true;
    });
    if (this.activeLampLetter && this.lamps.has(this.activeLampLetter)) {
      const pos = this.lamps.get(this.activeLampLetter).worldPos;
      this.lampGlowLight.position.set(pos.x, pos.y + 0.32, pos.z);
    }
  }

  setViewMode(mode, animateCamera = true) {
    if (!CAMERA_PRESETS[mode]) return;
    this.viewMode = mode;
    if (mode !== "solid") {
      this.lidOpen = true;
    }
    if (animateCamera) {
      this._tweenCameraTo(CAMERA_PRESETS[mode].pos, CAMERA_PRESETS[mode].target);
    }
    if (this.currentTrace) {
      this.showSignalTrace(this.currentTrace);
    }
  }

  setLidOpen(open) {
    this.lidOpen = Boolean(open);
    if (!this.lidOpen && this.viewMode !== "solid") {
      this.viewMode = "solid";
    }
  }

  resetCamera() {
    const preset = CAMERA_PRESETS[this.viewMode] || CAMERA_PRESETS.solid;
    this._tweenCameraTo(preset.pos, preset.target);
  }

  _tweenCameraTo(targetPos, targetLookAt) {
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos: targetPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: targetLookAt.clone(),
      t: 0,
      duration: 0.65
    };
  }

  /**
   * 3D 实时电信号往返光路（去程暖琥珀金 → 反射折返 → 回程冷青蓝 + 流动能量脉冲）
   */
  showSignalTrace(trace) {
    this.currentTrace = trace;
    this._clearSignalObjects();
    if (!trace) return;

    const layout = this.viewMode === "exploded" ? this.layoutExploded : this.layoutCompact;
    const contactR = 0.56;
    const pinPos = (x, idx) => {
      const a = (mod(idx) / 26) * Math.PI * 2;
      return new THREE.Vector3(x, this.spindleY + Math.cos(a) * contactR, this.spindleZ + Math.sin(a) * contactR);
    };

    const keyPt = this.keys.get(trace.input)?.worldPos.clone() || new THREE.Vector3(0, 0.75, 1.9);
    const plugInPt = this.plugSockets.get(trace.input)?.worldPos.clone() || keyPt;
    const plugSwappedInPt = this.plugSockets.get(trace.plugIn)?.worldPos.clone() || plugInPt;
    const plugOutSwappedPt = this.plugSockets.get(trace.etwOut)?.worldPos.clone() || keyPt;
    const plugOutFinalPt = this.plugSockets.get(trace.output)?.worldPos.clone() || plugOutSwappedPt;
    const lampPt = this.lamps.get(trace.output)?.worldPos.clone() || new THREE.Vector3(0, 0.96, 0.5);

    const [xR1, xR2, xR3] = layout.rotors;
    const xETW = layout.etw;
    const xUKW = layout.ukw;

    // 正向路径点集（琥珀金）
    const fwdPts = [
      keyPt.clone().add(new THREE.Vector3(0, -0.18, 0)),
      new THREE.Vector3(plugInPt.x, plugInPt.y, 2.55)
    ];
    if (trace.input !== trace.plugIn) {
      fwdPts.push(new THREE.Vector3((plugInPt.x + plugSwappedInPt.x) / 2, Math.min(plugInPt.y, plugSwappedInPt.y) - 0.16, 2.95));
      fwdPts.push(new THREE.Vector3(plugSwappedInPt.x, plugSwappedInPt.y, 2.55));
    }
    fwdPts.push(
      new THREE.Vector3(xETW + 0.25, -0.35, 0.45),
      pinPos(xETW - 0.14, trace.etwInIdx),
      pinPos(xR3 + 0.23, trace.etwInIdx),
      pinPos(xR3 - 0.23, trace.forwardIdx[0]),
      pinPos(xR2 + 0.23, trace.forwardIdx[0]),
      pinPos(xR2 - 0.23, trace.forwardIdx[1]),
      pinPos(xR1 + 0.23, trace.forwardIdx[1]),
      pinPos(xR1 - 0.23, trace.forwardIdx[2]),
      pinPos(xUKW + 0.19, trace.forwardIdx[2])
    );

    // 反射器内部折返弧
    const ukwEnter = pinPos(xUKW + 0.19, trace.forwardIdx[2]);
    const ukwExit = pinPos(xUKW + 0.19, trace.ukwIdx);
    const ukwMid = ukwEnter.clone().lerp(ukwExit, 0.5);
    ukwMid.x = xUKW - 0.18;

    // 逆向回程路径点集（青蓝）
    const revPts = [
      ukwExit,
      pinPos(xR1 - 0.23, trace.ukwIdx),
      pinPos(xR1 + 0.23, trace.reverseIdx[0]),
      pinPos(xR2 - 0.23, trace.reverseIdx[0]),
      pinPos(xR2 + 0.23, trace.reverseIdx[1]),
      pinPos(xR3 - 0.23, trace.reverseIdx[1]),
      pinPos(xR3 + 0.23, trace.reverseIdx[2]),
      pinPos(xETW - 0.14, trace.etwOutIdx),
      new THREE.Vector3(xETW + 0.28, -0.1, 0.85),
      new THREE.Vector3(plugOutSwappedPt.x, plugOutSwappedPt.y, 2.5)
    ];
    if (trace.etwOut !== trace.output) {
      revPts.push(new THREE.Vector3((plugOutSwappedPt.x + plugOutFinalPt.x) / 2, Math.min(plugOutSwappedPt.y, plugOutFinalPt.y) - 0.22, 3.02));
      revPts.push(new THREE.Vector3(plugOutFinalPt.x, plugOutFinalPt.y, 2.5));
    }
    revPts.push(lampPt.clone().add(new THREE.Vector3(0, -0.04, 0)));

    const fwdCurve = new THREE.CatmullRomCurve3(fwdPts, false, "catmullrom", 0.15);
    const ukwCurve = new THREE.CatmullRomCurve3([ukwEnter, ukwMid, ukwExit]);
    const revCurve = new THREE.CatmullRomCurve3(revPts, false, "catmullrom", 0.15);

    const isVisibleMode = this.viewMode !== "solid";
    const radius = this.viewMode === "exploded" ? 0.036 : 0.028;
    const baseOpacity = isVisibleMode ? 0.94 : 0.22;

    const addBeam = (curve, hexColor) => {
      const mat = new THREE.MeshBasicMaterial({
        color: hexColor,
        transparent: true,
        opacity: baseOpacity,
        depthTest: this.viewMode === "solid"
      });
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 8, false), mat);
      mesh.renderOrder = 10;
      this.signalGroup.add(mesh);
      this.signalObjects.push(mesh);

      // 流动脉冲光球
      const pulseMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: isVisibleMode ? 1 : 0.4,
        depthTest: false
      });
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.1, 12, 12), pulseMat);
      pulse.renderOrder = 12;
      this.signalGroup.add(pulse);
      this.signalObjects.push(pulse);
      this.signalPulses.push({ mesh: pulse, curve, offset: 0 });
    };

    addBeam(fwdCurve, 0xf2b949);
    addBeam(ukwCurve, 0xffe29a);
    addBeam(revCurve, 0x5bc7bd);
    this.signalPulses[0].phaseStart = 0;
    this.signalPulses[0].phaseEnd = 0.45;
    this.signalPulses[1].phaseStart = 0.45;
    this.signalPulses[1].phaseEnd = 0.55;
    this.signalPulses[2].phaseStart = 0.55;
    this.signalPulses[2].phaseEnd = 1.0;

    // 关键转子接触节点高亮光点
    const dotGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const fwdDotMat = new THREE.MeshBasicMaterial({ color: 0xffd573, transparent: true, opacity: baseOpacity, depthTest: false });
    const revDotMat = new THREE.MeshBasicMaterial({ color: 0x7ef2e6, transparent: true, opacity: baseOpacity, depthTest: false });
    [
      [pinPos(xETW - 0.14, trace.etwInIdx), fwdDotMat],
      [pinPos(xR3 - 0.23, trace.forwardIdx[0]), fwdDotMat],
      [pinPos(xR2 - 0.23, trace.forwardIdx[1]), fwdDotMat],
      [pinPos(xR1 - 0.23, trace.forwardIdx[2]), fwdDotMat],
      [pinPos(xUKW + 0.19, trace.ukwIdx), revDotMat],
      [pinPos(xR1 + 0.23, trace.reverseIdx[0]), revDotMat],
      [pinPos(xR2 + 0.23, trace.reverseIdx[1]), revDotMat],
      [pinPos(xR3 + 0.23, trace.reverseIdx[2]), revDotMat]
    ].forEach(([pt, mat]) => {
      const dot = new THREE.Mesh(dotGeo, mat);
      dot.position.copy(pt);
      dot.renderOrder = 11;
      this.signalGroup.add(dot);
      this.signalObjects.push(dot);
    });
  }

  _clearSignalObjects() {
    this.signalObjects.forEach((obj) => {
      this.signalGroup.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this.signalObjects.length = 0;
    this.signalPulses.length = 0;
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);

    const hitTest = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      return hits.length ? hits[0].object : null;
    };

    this._onPointerMove = (e) => {
      const hit = hitTest(e.clientX, e.clientY);
      this.hoveredMesh = hit;
      this.canvas.style.cursor = hit ? "pointer" : "grab";
    };

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.cameraTween = null;
      const hit = hitTest(e.clientX, e.clientY);
      if (hit && hit.userData.type === "key") {
        // 按住 3D 键盘立即按下触发加密
        this.controls.enabled = false;
        this.pressedKey3D = hit.userData.letter;
        this.callbacks.onKeyPress?.(this.pressedKey3D);
      }
    };

    this._onPointerUp = (e) => {
      this.controls.enabled = true;
      if (this.pressedKey3D) {
        const ch = this.pressedKey3D;
        this.pressedKey3D = null;
        this.callbacks.onKeyRelease?.(ch);
        return;
      }
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 6) return; // 拖动视角不触发点击
      const hit = hitTest(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.userData.type === "rotor") {
        this.callbacks.onRotorClick?.(hit.userData.slot, e.shiftKey ? -1 : 1);
      } else if (hit.userData.type === "plug") {
        this.callbacks.onPlugClick?.(hit.userData.letter);
      }
    };

    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointerup", this._onPointerUp);
  }

  _resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _animate() {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const lerpSpeed = Math.min(1, dt * 10);

    // 1. 相机平滑过渡
    if (this.cameraTween) {
      this.cameraTween.t = Math.min(1, this.cameraTween.t + dt / this.cameraTween.duration);
      const ease = 1 - Math.pow(1 - this.cameraTween.t, 3);
      this.camera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, ease);
      this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, ease);
      if (this.cameraTween.t >= 1) this.cameraTween = null;
    }

    // 2. 盒盖开合插值
    const targetLidRot = this.lidOpen ? -1.84 : 0;
    this.lidGroup.rotation.x += (targetLidRot - this.lidGroup.rotation.x) * lerpSpeed;

    // 3. 三态透明度与线框工程叠层插值
    const targetShellOpacity = this.viewMode === "solid" ? 1.0 : this.viewMode === "xray" ? 0.14 : 0.04;
    this.shellMaterials.forEach((m) => {
      m.opacity += (targetShellOpacity - m.opacity) * lerpSpeed;
      m.depthWrite = m.opacity > 0.65;
    });
    this.shellGroup.visible = this.shellMaterials[0].opacity > 0.055;

    const showWire = this.viewMode === "xray" ? 1 : 0;
    this.wireOverlays.forEach((w) => {
      const target = showWire ? w.targetOpacity : 0;
      w.mat.opacity += (target - w.mat.opacity) * lerpSpeed;
      w.line.visible = w.mat.opacity > 0.01;
    });

    // 4. 拆解模式轴向拉开间距插值
    const layout = this.viewMode === "exploded" ? this.layoutExploded : this.layoutCompact;
    this.ukwGroup.position.x += (layout.ukw - this.ukwGroup.position.x) * lerpSpeed;
    this.etwGroup.position.x += (layout.etw - this.etwGroup.position.x) * lerpSpeed;
    this.rotorAssemblies.forEach((asm, idx) => {
      asm.container.position.x += (layout.rotors[idx] - asm.container.position.x) * lerpSpeed;
      asm.currentAngle += (asm.targetAngle - asm.currentAngle) * Math.min(1, dt * 14);
      asm.wheel.rotation.x = asm.currentAngle;
    });
    const targetSpindleScale = this.viewMode === "exploded" ? 1.38 : 1.0;
    this.spindle.scale.y += (targetSpindleScale - this.spindle.scale.y) * lerpSpeed;

    // 5. 键帽按压下沉动画
    this.keys.forEach((k) => {
      k.pressAmount += (k.targetPress - k.pressAmount) * Math.min(1, dt * 24);
      k.group.position.y = k.baseY - k.pressAmount * 0.095;
    });

    // 6. 钨丝灯珠暖光渐亮/余晖衰减
    let maxLamp = 0;
    this.lamps.forEach((l) => {
      l.intensity += (l.targetIntensity - l.intensity) * Math.min(1, dt * 18);
      l.capMat.emissiveIntensity = l.intensity;
      if (l.intensity > maxLamp) maxLamp = l.intensity;
    });
    this.lampGlowLight.intensity = maxLamp * 1.45;

    // 7. 3D 电流光束脉冲粒子循环奔跑
    if (this.signalPulses.length) {
      const cycle = (elapsed * 0.52) % 1;
      this.signalPulses.forEach((p) => {
        if (cycle >= p.phaseStart && cycle <= p.phaseEnd) {
          const u = (cycle - p.phaseStart) / (p.phaseEnd - p.phaseStart);
          p.curve.getPointAt(Math.max(0, Math.min(1, u)), p.mesh.position);
          p.mesh.visible = true;
        } else {
          p.mesh.visible = false;
        }
      });
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
