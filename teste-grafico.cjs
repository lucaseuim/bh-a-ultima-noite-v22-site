const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");

const html = readFileSync(join(__dirname, "dist/index.html"), "utf8");
const boot = html.slice(html.indexOf("const GODOT_CONFIG ="), html.indexOf("\n(function () {\n const overlay"));
assert(boot.includes("const ajustarCanvas"));
function testar(ua, query, area, dpr = 3) {
  const listeners = {};
  let rect = area;
  let escritas = 0;
  let w = 300, h = 150;
  const canvas = {
    get width() { return w }, set width(n) { w = n; escritas++ },
    get height() { return h }, set height(n) { h = n; escritas++ },
    style: {setProperty() {}},
    getBoundingClientRect: () => rect
  };
  const run = (x) => vm.runInContext(x, c);
  const c = vm.createContext({
    document: {getElementById: () => canvas},
    navigator: {userAgent: ua, platform: "", maxTouchPoints: 0},
    location: {search: query},
    window: {devicePixelRatio: dpr, addEventListener: (nome, fn) => listeners[nome] = fn},
    clearTimeout() {}, setTimeout: fn => fn(),
    URLSearchParams
  });
  run(boot);
  const primeira = [w,h];
  const contador = escritas;
  listeners.resize?.();
  assert.equal(escritas, contador, "Não recriar o buffer se o tamanho não mudou");
  rect = {width: area.height, height: area.width};
  listeners.resize?.();
  if (listeners.resize) assert.deepEqual([w,h], [...primeira].reverse(), "Rotação inverte a resolução");
  return {res: primeira, policy: run("GODOT_CONFIG.canvasResizePolicy")};
}
const area = {width: 390, height: 844};
const base = testar("iPhone", "", area);
const nitido = testar("iPhone", "?teste-grafico=nitido", area);
const leve = testar("iPhone", "?teste-grafico=leve", area);
const nitidoMaior = testar("iPhone", "?teste-grafico=nitido", {width:430,height:932});
assert.deepEqual(base.res, [390,844]);
assert.deepEqual(nitido.res, [456,986]);
assert.deepEqual(leve.res, [327,708]);
assert(nitido.res[0]*nitido.res[1] <= 450000);
assert(nitidoMaior.res[0]*nitidoMaior.res[1] <= 450000);
assert.deepEqual(testar("iPhone", "?teste-grafico=nitido", area, 1), base);
assert.deepEqual(testar("iPhone", "?teste-grafico=erro", area), base);
assert.deepEqual(testar("iPad", "?teste-grafico=nitido", {width:1366,height:1024}).res, [960,720]);
assert.deepEqual(testar("Android","?teste-grafico=leve",area), {res: [390,844], policy: 0});
assert.deepEqual(testar("Chrome","?teste-grafico=leve",area), {res: [300,150], policy: 2});
console.log("Safari: base",base.res,"nitidez",nitido.res,"leve",leve.res,"| iPad, Android, desktop e rotação OK");
