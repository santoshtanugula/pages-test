// ../link/packages/blood-native/src/profile.ts
function checkedLimit(limit2) {
  if (!Number.isInteger(limit2) || limit2 < 0 || limit2 > 1024) throw new RangeError("Profile length must be an integer from 0 to 1024.");
  return limit2;
}
var StepHistory = class {
  constructor(limit2) {
    this.limit = limit2;
  }
  limit;
  samples = [];
  next = 0;
  record(sample) {
    this.samples[this.next] = sample;
    this.next = (this.next + 1) % this.limit;
  }
  read() {
    const steps = this.samples.slice(this.next).concat(this.samples.slice(0, this.next));
    return steps.map((sample) => ({ ...sample, counts: { ...sample.counts } }));
  }
};
function timing(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return {
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1]
  };
}
function stepTimes(samples) {
  if (!samples.length) return null;
  return {
    samples: samples.length,
    engine: timing(samples.map((sample) => sample.engineMs)),
    host: timing(samples.map((sample) => sample.hostMs))
  };
}

// ../link/packages/blood-native/web/inspector.ts
function timeline(samples, selected) {
  const current = samples.find((sample) => sample.step === selected) ?? samples.at(-1);
  const peak = Math.max(1e-3, ...samples.map((sample) => sample.engineMs + sample.hostMs));
  const rows = samples.map((s) => ({
    step: s.step,
    engine: 100 * s.engineMs / peak,
    host: 100 * s.hostMs / peak,
    total: (s.engineMs + s.hostMs).toFixed(2)
  }));
  return { current, rows: rows.reverse() };
}
function stepTimesLabel(times) {
  if (!times) return "Step times (ms) \xB7 no samples";
  const count = `${times.samples} ${times.samples === 1 ? "sample" : "samples"}`;
  return `Step times (ms) \xB7 ${count} \u2014 Engine median ${times.engine.median.toFixed(2)}, p95 ${times.engine.p95.toFixed(2)} \xB7 Host median ${times.host.median.toFixed(2)}, p95 ${times.host.p95.toFixed(2)}`;
}
function textSizes(resize) {
  const group = document.createElement("div");
  group.className = "sizes";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Text size");
  const buttons = [1, 1.5, 2].map((scale) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${scale * 100}%`;
    button.setAttribute("aria-pressed", String(scale === 1));
    button.onclick = () => {
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      resize(scale);
    };
    return button;
  });
  group.append("Text size", ...buttons);
  return group;
}
function inspect(history2, profile2, generation2, resize) {
  const panel = document.createElement("aside");
  panel.id = "bn-inspect";
  panel.setAttribute("aria-label", "Blood Native inspector");
  panel.innerHTML = `
<style>
body:has(#bn-inspect) { grid-template-columns: 393px minmax(365px, 485px); justify-content: center; gap: 6vw; padding: 32px; height: auto; min-height: 100%; }
#bn-inspect { --engine: light-dark(#bb2349,#ff7390); --host: light-dark(#3668b1,#82b8ff); --rule: light-dark(#dfdce0,#433940); --dim: light-dark(#655d60,#bfb4ba); background: light-dark(#fff,#241f22); color: light-dark(#231b20,#fcf6fa); border: 1px solid var(--rule); border-radius: 16px; padding: 22px; width: 100%; font: 14px/1.45 system-ui; font-variant-numeric: tabular-nums; }
#bn-inspect header, #bn-inspect footer, #bn-inspect .legend { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
#bn-inspect .sizes { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:14px; font-weight:600; }
#bn-inspect .sizes button { font-weight:400; }
#bn-inspect h2 { margin:0 auto 0 0; font-size:21px; letter-spacing:-.6px; }
#bn-inspect button { font:inherit; cursor:pointer; border:1px solid var(--rule); border-radius:7px; padding:6px 10px; color:inherit; background:transparent; }
#bn-inspect button:hover, #bn-inspect button[aria-pressed=true] { background: light-dark(#f4eff2,#3c3036); }
#bn-inspect .legend { margin:24px 0 12px; font-weight:600; }
#bn-inspect .times { margin:0 0 12px; color:var(--dim); font-size:13px; }
#bn-inspect .legend span::before { content:''; display:inline-block; width:9px; height:9px; margin-right:6px; border-radius:50%; background:var(--engine); }
#bn-inspect .legend span + span::before { background:var(--host); }
#bn-inspect small { color:var(--dim); margin-left:auto; font-size:13px; }
#bn-inspect .rows { height: clamp(192px, 37vh, 380px); overflow:auto; border-block:1px solid var(--rule); padding-block:6px; }
#bn-inspect .rows button { width:100%; display:grid; grid-template-columns:48px 1fr 76px; gap:6px; align-items:center; text-align:left; border:0; padding:8px; }
#bn-inspect button:focus-visible { outline:2px solid var(--host); outline-offset:-2px; }
#bn-inspect .rows b { display:flex; height:10px; border-radius:3px; overflow:hidden; }
#bn-inspect .rows i { background:var(--engine); }
#bn-inspect .rows i + i { background:var(--host); }
#bn-inspect .rows span { text-align:right; }
#bn-inspect h3 { margin:20px 0 6px; font-size:16px; }
#bn-inspect p { color:var(--dim); margin:6px 0 12px; }
#bn-inspect footer { gap:6px 16px; font-weight:600; overflow-wrap:anywhere; }
#bn-jump { display:none; }
@media (max-width: 920px) {
  body:has(#bn-inspect) { grid-template-columns:minmax(0, 485px); gap:36px; padding:24px 10px; }
}
@media (max-width: 500px) {
  body:has(#bn-inspect) { grid-template-rows:44px calc(100dvh - 44px) auto; gap:0; padding:0; }
  #bn-jump { display:block; width:100%; text-align:center; line-height:44px; font-size:15px; color:inherit; background:light-dark(#fff,#241f22); }
  #bn-inspect { min-height:100dvh; }
  #bn-inspect { padding:16px; border-radius:0; }
}
</style>
<header><h2>Render timeline</h2><button type="button">Pause</button><button type="button">Clear</button></header>
<div class="legend"><span>Engine</span><span>Host</span><small></small></div>
<div class="times"></div>
<div class="rows"></div>
<h3></h3><p></p><footer></footer>`;
  const jump = document.createElement("a");
  jump.id = "bn-jump";
  jump.href = "#bn-inspect";
  jump.textContent = "Show render timeline \u2193";
  jump.onclick = (event) => {
    event.preventDefault();
    panel.scrollIntoView();
    pause.focus({ preventScroll: true });
  };
  document.body.prepend(jump);
  panel.querySelector("header").after(textSizes(resize));
  document.body.append(panel);
  const [pause, clear] = Array.from(panel.querySelectorAll("button"));
  const list = panel.querySelector(".rows");
  let frozen;
  let selected;
  let last;
  let recorded = generation2();
  const countLabel = (n, label) => n + " " + label + (n === 1 ? "" : "s");
  function draw(samples) {
    recorded = generation2();
    last = samples.at(-1);
    const { current, rows } = timeline(samples, selected);
    panel.querySelector("small").textContent = countLabel(rows.length, "step");
    panel.querySelector(".times").textContent = stepTimesLabel(stepTimes(samples));
    const offset = list.scrollTop;
    while (list.childElementCount > rows.length) list.lastElementChild.remove();
    for (const [index, row] of rows.entries()) {
      const button = list.children[index] ?? document.createElement("button");
      button.tabIndex = row.step === current?.step ? 0 : -1;
      button.type = "button";
      button.setAttribute("aria-pressed", String(row.step === current?.step));
      button.innerHTML = `#${row.step}<b><i style="width:${row.engine}%"></i><i style="width:${row.host}%"></i></b><span>${row.total} ms</span>`;
      const drawn = recorded;
      button.onclick = () => {
        if (drawn !== generation2()) return;
        frozen = samples;
        selected = row.step;
        pause.textContent = "Resume";
        draw(samples);
        list.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
      };
      if (!button.parentNode) list.append(button);
    }
    list.scrollTop = offset;
    panel.querySelector("h3").textContent = current ? `Step ${current.step} \xB7 ${countLabel(current.operations, "operation")} \xB7 ${countLabel(current.commits, "commit")}` : "No steps recorded";
    panel.querySelector("p").textContent = current ? `Engine ${current.engineMs.toFixed(2)} ms \xB7 Host ${current.hostMs.toFixed(2)} ms` : "Interact with the app to see its render steps.";
    const footer = panel.querySelector("footer");
    footer.replaceChildren();
    for (const [name, count] of Object.entries(current?.counts ?? {})) {
      const item = document.createElement("span");
      item.textContent = name + " \xD7 " + count;
      footer.append(item);
    }
  }
  list.onkeydown = (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const active = document.activeElement;
    const next = event.key === "ArrowUp" ? active?.previousElementSibling : active?.nextElementSibling;
    if (next instanceof HTMLButtonElement) next.focus();
  };
  pause.onclick = () => {
    frozen = frozen ? void 0 : history2();
    selected = void 0;
    pause.textContent = frozen ? "Resume" : "Pause";
    draw(frozen ?? history2());
  };
  clear.onclick = () => {
    profile2(120);
    selected = frozen = void 0;
    pause.textContent = "Pause";
    draw([]);
  };
  profile2(120);
  draw([]);
  window.setInterval(() => {
    if (document.hidden) return;
    if (recorded !== generation2()) {
      frozen = selected = void 0;
      pause.textContent = "Pause";
      draw(history2());
      return;
    }
    if (frozen || list.contains(document.activeElement)) return;
    const samples = history2();
    const next = samples.at(-1);
    if (next?.step !== last?.step || next?.engineMs !== last?.engineMs || next?.hostMs !== last?.hostMs) draw(samples);
  }, 250);
}

// ../link/packages/blood-native/src/wire.ts
var decoder = typeof TextDecoder === "function" ? new TextDecoder() : null;
function decodeUtf8(bytes, from, to) {
  let out = "";
  let ascii = true;
  for (let i = from; i < to; i++) {
    if (bytes[i] > 127) {
      ascii = false;
      break;
    }
  }
  if (ascii && to - from < 1024) {
    for (let i = from; i < to; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }
  if (decoder) return decoder.decode(bytes.subarray(from, to));
  for (let i = from; i < to; ) {
    const b = bytes[i++];
    let point = b;
    if (b >= 240) point = (b & 7) << 18 | (bytes[i++] & 63) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    else if (b >= 224) point = (b & 15) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    else if (b >= 192) point = (b & 31) << 6 | bytes[i++] & 63;
    out += String.fromCodePoint(point);
  }
  return out;
}
function encodeUtf8(text2) {
  const out = [];
  for (let i = 0; i < text2.length; i++) {
    let point = text2.charCodeAt(i);
    if (point < 128) {
      out.push(point);
      continue;
    }
    if (point >= 55296 && point < 56320) {
      const next = i + 1 < text2.length ? text2.charCodeAt(i + 1) : 0;
      if (next >= 56320 && next < 57344) {
        point = 65536 + (point - 55296 << 10) + (next - 56320);
        i++;
      } else {
        point = 65533;
      }
    } else if (point >= 56320 && point < 57344) {
      point = 65533;
    }
    if (point < 2048) out.push(192 | point >> 6, 128 | point & 63);
    else if (point < 65536) out.push(224 | point >> 12, 128 | point >> 6 & 63, 128 | point & 63);
    else out.push(240 | point >> 18, 128 | point >> 12 & 63, 128 | point >> 6 & 63, 128 | point & 63);
  }
  return out;
}
var scratchF32 = new Float32Array(1);
var scratchU32 = new Uint32Array(scratchF32.buffer);
var HEADER = 3;
var Writer = class {
  words = new Uint32Array(256);
  bytes = new Uint8Array(this.words.buffer);
  length = HEADER;
  get empty() {
    return this.length === HEADER;
  }
  clear() {
    this.length = HEADER;
  }
  stamp(time, minutes) {
    this.words[0] = time % 4294967296;
    this.words[1] = Math.floor(time / 4294967296);
    this.words[2] = minutes;
  }
  moveFirst(from) {
    const moved = this.words.slice(from, this.length);
    this.words.copyWithin(HEADER + moved.length, HEADER, from);
    this.words.set(moved, HEADER);
  }
  word(value) {
    if (this.length === this.words.length) {
      const next = new Uint32Array(this.words.length * 2);
      next.set(this.words);
      this.words = next;
      this.bytes = new Uint8Array(next.buffer);
    }
    this.words[this.length++] = value;
  }
  num(value) {
    scratchF32[0] = value;
    this.word(scratchU32[0]);
  }
  str(text2) {
    const bytes = encodeUtf8(text2);
    this.word(bytes.length);
    for (let i = 0; i < bytes.length; i += 4) {
      this.word((bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24) >>> 0);
    }
  }
};
var Output = class {
  at = 0;
  length = 0;
  words;
  floats;
  bytes;
  constructor(size2) {
    const buffer = new ArrayBuffer(size2 + 3 & ~3);
    this.words = new Uint32Array(buffer);
    this.floats = new Float32Array(buffer);
    this.bytes = new Uint8Array(buffer);
  }
  begin(byteLength) {
    this.at = 0;
    this.length = byteLength >> 2;
  }
  word() {
    return this.words[this.at++];
  }
  num() {
    return this.floats[this.at++];
  }
  str() {
    const size2 = this.words[this.at++];
    const from = this.at * 4;
    this.at += size2 + 3 >> 2;
    return decodeUtf8(this.bytes, from, from + size2);
  }
};

// ../link/packages/blood-native/src/engine.ts
var START = 64 * 1024;
function readAscii(bytes, size2) {
  let text2 = "";
  for (let i = 0; i < size2; i++) text2 += String.fromCharCode(bytes[i]);
  return text2;
}
function writeAscii(text2) {
  const bytes = new Uint8Array(text2.length);
  for (let i = 0; i < text2.length; i++) bytes[i] = text2.charCodeAt(i);
  return bytes;
}
var CompiledEngine = class {
  constructor(app, kind) {
    this.app = app;
    this.kind = kind;
    app.__wasm_call_ctors();
    this.input = app.blood_alloc(this.inputSize, 16) >>> 0;
    this.output = app.blood_alloc(this.outputSize, 16) >>> 0;
    this.guard(() => app.bn_open(this.output, 8));
    const words = new Uint32Array(app.memory.buffer, this.output, 2);
    this.lo = words[0];
    this.hi = words[1];
  }
  app;
  kind;
  input = 0;
  inputSize = START;
  output = 0;
  outputSize = START * 2;
  lo = 0;
  hi = 0;
  guard(run) {
    try {
      return run();
    } catch (error) {
      throw new Error(this.trapMessage() ?? String(error?.message ?? error));
    }
  }
  trapMessage() {
    const at = this.app.__blood_last_trap_ptr?.() ?? 0;
    if (!at) return null;
    const bytes = new Uint8Array(this.app.memory.buffer);
    let text2 = "";
    for (let i = at >>> 0; bytes[i] && text2.length < 400; i++) text2 += String.fromCharCode(bytes[i]);
    return text2 ? `Blood trapped: ${text2}` : null;
  }
  put(source) {
    if (source.length > this.inputSize) {
      this.app.blood_free(this.input, this.inputSize);
      this.inputSize = source.length * 2;
      this.input = this.app.blood_alloc(this.inputSize, 16) >>> 0;
    }
    new Uint8Array(this.app.memory.buffer).set(source, this.input);
  }
  grow(size2) {
    this.app.blood_free(this.output, this.outputSize);
    this.outputSize = size2 * 2;
    this.output = this.app.blood_alloc(this.outputSize, 16) >>> 0;
  }
  step(input, output) {
    this.put(input.bytes.subarray(0, input.length * 4));
    let size2 = this.guard(
      () => this.app.bn_step(this.lo, this.hi, this.input, input.length * 4, this.output, this.outputSize)
    );
    if (size2 > this.outputSize) {
      this.grow(size2);
      size2 = this.app.bn_rest(this.lo, this.hi, this.output, this.outputSize);
    }
    const length = size2 & ~3;
    const target = length > output.bytes.length ? new Output(length * 2) : output;
    target.bytes.set(new Uint8Array(this.app.memory.buffer, this.output, length));
    target.begin(length);
    return target;
  }
  save() {
    let size2 = this.app.bn_save(this.lo, this.hi, this.output, this.outputSize);
    if (size2 > this.outputSize) {
      this.grow(size2);
      size2 = this.app.bn_save(this.lo, this.hi, this.output, this.outputSize);
    }
    if (!size2) return null;
    return readAscii(new Uint8Array(this.app.memory.buffer, this.output, size2), size2);
  }
  load(state) {
    const bytes = writeAscii(state);
    this.put(bytes);
    return this.app.bn_load(this.lo, this.hi, this.input, bytes.length) !== 0;
  }
  close() {
    this.app.bn_close(this.lo, this.hi);
  }
};

// ../link/packages/blood-native/src/fabric.ts
var METHODS = [
  "createNode",
  "cloneNodeWithNewProps",
  "cloneNodeWithNewChildren",
  "cloneNodeWithNewChildrenAndProps",
  "appendChild",
  "createChildSet",
  "appendChildToSet",
  "completeRoot",
  "dispatchCommand",
  "getBoundingClientRect",
  "configureNextLayoutAnimation"
];
var Handle = class {
  constructor(slot, receive) {
    this.slot = slot;
    this.receive = receive;
  }
  slot;
  receive;
  alive = true;
};
var lastTag = 2 ** 30;
function nextTag() {
  lastTag += 2;
  return lastTag;
}
var shared = null;
var reactEvents = null;
function openFabric(share) {
  if (shared) return shared;
  const raw = globalThis.nativeFabricUIManager;
  if (!raw) throw new Error("Blood Native needs the New Architecture: nativeFabricUIManager is missing.");
  const fabric2 = {};
  for (const name of METHODS) {
    const method = raw[name];
    if (typeof method === "function") fabric2[name] = method.bind(raw);
  }
  share?.((handler) => {
    reactEvents = handler;
  });
  const register = raw.registerEventHandler.bind(raw);
  register((handle, type, event) => {
    try {
      if (handle instanceof Handle) {
        if (handle.alive) handle.receive(handle.slot, type, event);
      } else {
        reactEvents?.(handle, type, event);
      }
    } catch (error) {
      console.error(error);
    }
  });
  shared = fabric2;
  return shared;
}

// ../link/packages/blood-native/src/foreign.ts
var Foreign = class {
  constructor(name, tag, device) {
    this.name = name;
    this.tag = tag;
    this.device = device;
    this.found = device.view(name);
  }
  name;
  tag;
  device;
  found;
  events = /* @__PURE__ */ new Map();
  objects = /* @__PURE__ */ new Map();
  get view() {
    return this.found?.view ?? "View";
  }
  get missing() {
    return !this.found;
  }
  event(type) {
    return this.events.get(type);
  }
  prop(key, id, value, described) {
    this.objects.get(key)?.release?.();
    this.objects.delete(key);
    const type = `top${key.slice(2)}`;
    if (key.startsWith("on") && value === true) this.events.set(type, id);
    else this.events.delete(type);
    if (!described) return value;
    const object = this.found && this.device.object(value);
    if (!object) return null;
    this.objects.set(key, object);
    const shared2 = object.__expo_shared_object_id__;
    return typeof shared2 === "number" ? shared2 : object;
  }
  async call(name, json, dispatch) {
    if (!this.found) return;
    const { functions } = this.found;
    const [prop, method] = name.split(".");
    const object = this.objects.get(prop);
    try {
      const args = JSON.parse(json);
      if (object && method in object) {
        if (typeof object[method] === "function") await object[method](...args);
        else object[method] = args[0];
      } else if (!functions) {
        dispatch(args);
      } else if (functions[name]) {
        await functions[name].apply({ nativeTag: this.tag }, args);
      } else {
        throw new Error("there is no such function");
      }
    } catch (error) {
      console.warn(`Blood Native: ${name} of ${this.name} failed: ${error.message}`);
    }
  }
  close() {
    for (const object of this.objects.values()) object.release?.();
    this.objects.clear();
  }
};

// ../link/packages/blood-native/src/zone.ts
var MINUTE = 6e4;
var DAY = 1440 * MINUTE;
var YEAR = 365.2425 * DAY;
var LOOK = 14 * DAY;
var minutesAt = (time) => -new Date(time).getTimezoneOffset();
var zoneName = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function turn(from, to) {
  const before = minutesAt(from);
  while (to - from > MINUTE) {
    const middle = Math.floor((from + to) / 2 / MINUTE) * MINUTE;
    if (minutesAt(middle) === before) from = middle;
    else to = middle;
  }
  return to;
}
function zoneChanges(now2) {
  const first = Math.max(0, Math.floor((now2 - 10 * YEAR) / MINUTE) * MINUTE);
  const last = now2 + 2 * YEAR;
  const changes = [{ at: first, minutes: minutesAt(first) }];
  for (let from = first; from < last; from += LOOK) {
    if (minutesAt(from) === minutesAt(from + LOOK)) continue;
    const at = turn(from, from + LOOK);
    changes.push({ at, minutes: minutesAt(at) });
  }
  return changes;
}
function writeZone(input, now2) {
  const changes = zoneChanges(now2);
  input.word(changes.length);
  for (const { at, minutes } of changes) {
    input.word(at / 1e3);
    input.word(minutes);
  }
}

// ../link/packages/blood-native/src/host.ts
var Op = /* @__PURE__ */ ((Op2) => {
  Op2[Op2["Names"] = 1] = "Names";
  Op2[Op2["Create"] = 2] = "Create";
  Op2[Op2["Props"] = 3] = "Props";
  Op2[Op2["Children"] = 4] = "Children";
  Op2[Op2["Both"] = 5] = "Both";
  Op2[Op2["Root"] = 6] = "Root";
  Op2[Op2["Drop"] = 7] = "Drop";
  Op2[Op2["Listen"] = 8] = "Listen";
  Op2[Op2["Command"] = 9] = "Command";
  Op2[Op2["Timer"] = 10] = "Timer";
  Op2[Op2["ClearTimer"] = 11] = "ClearTimer";
  Op2[Op2["Frame"] = 12] = "Frame";
  Op2[Op2["Animate"] = 13] = "Animate";
  Op2[Op2["Call"] = 14] = "Call";
  Op2[Op2["Cancel"] = 15] = "Cancel";
  Op2[Op2["Measure"] = 16] = "Measure";
  Op2[Op2["Back"] = 17] = "Back";
  Op2[Op2["Foreign"] = 19] = "Foreign";
  Op2[Op2["ViewCall"] = 20] = "ViewCall";
  Op2[Op2["Subscribe"] = 23] = "Subscribe";
  return Op2;
})(Op || {});
var REORDER = 256;
var ZONE_MS = 1e3;
var BOUNCY = 1;
var SCREEN_COMES = 2;
var SCREEN_GOES = 4;
var FADE = { type: "easeInEaseOut", property: "opacity" };
var ROOT_VIEW = "RNCSafeAreaProvider";
var Host = class {
  constructor(rootTag, engine2, device, fail2, kept = null) {
    this.rootTag = rootTag;
    this.engine = engine2;
    this.device = device;
    this.fail = fail2;
    this.kept = kept;
  }
  rootTag;
  engine;
  device;
  fail;
  kept;
  stats = { steps: 0, operations: 0, commits: 0, engineMs: 0, hostMs: 0 };
  samples = null;
  fabric = openFabric();
  input = new Writer();
  output = new Output(128 * 1024);
  names = [];
  nodes = [];
  handles = [];
  foreign = /* @__PURE__ */ new Map();
  listening = /* @__PURE__ */ new Map();
  timers = /* @__PURE__ */ new Map();
  calls = /* @__PURE__ */ new Map();
  queued = false;
  running = false;
  stopped = false;
  lastFrame = 0;
  zone = { minutes: NaN, name: "", read: 0 };
  back = null;
  shown = null;
  rootSlot = -1;
  rootProps = {};
  profile(limit2 = 120) {
    this.samples = checkedLimit(limit2) ? new StepHistory(limit2) : null;
  }
  history() {
    return this.samples?.read() ?? [];
  }
  get root() {
    return this.shown;
  }
  start() {
    this.input.word(1 /* Start */);
    this.device.write(this.input);
    this.flush();
    this.device.watch(() => {
      this.input.word(2 /* Env */);
      this.device.write(this.input);
      this.flush();
    });
  }
  stop() {
    this.stopped = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const stop of this.calls.values()) stop?.();
    this.calls.clear();
    for (const foreign of this.foreign.values()) foreign.close();
    this.back?.remove();
    this.back = null;
    this.device.unwatch();
    this.engine.close();
  }
  redraw() {
    this.input.word(8 /* Redraw */);
    this.flush();
  }
  flush() {
    if (this.running) {
      this.queued = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.queued = false;
        const from = now();
        this.stamp();
        this.output = this.engine.step(this.input, this.output);
        const mid = now();
        this.input.clear();
        const samples = this.samples;
        const counts = samples ? {} : null;
        const { commits, operations } = this.stats;
        this.run(this.output, counts);
        const hostMs = now() - mid;
        this.stats.steps++;
        this.stats.engineMs += mid - from;
        this.stats.hostMs += hostMs;
        if (samples && counts) {
          samples.record({
            step: this.stats.steps,
            engineMs: mid - from,
            hostMs,
            commits: this.stats.commits - commits,
            operations: this.stats.operations - operations,
            counts
          });
        }
      } while ((this.queued || !this.input.empty) && !this.stopped);
    } catch (error) {
      this.input.clear();
      this.zone.minutes = NaN;
      this.fail(error);
    } finally {
      this.running = false;
    }
  }
  stamp() {
    const time = Date.now();
    const minutes = minutesAt(time);
    this.input.stamp(time, minutes);
    const { zone } = this;
    const since = Math.abs(time - zone.read);
    if (minutes === zone.minutes && since < ZONE_MS) return;
    const name = zoneName();
    const same = minutes === zone.minutes && name === zone.name;
    this.zone = { minutes, name, read: time };
    if (same) return;
    const from = this.input.length;
    this.input.word(12 /* Zone */);
    writeZone(this.input, time);
    this.input.moveFirst(from);
  }
  receive = (slot, type, event) => {
    if (this.stopped) return;
    const foreign = this.foreign.get(slot);
    if (foreign) {
      const name = foreign.event(type);
      if (name !== void 0) this.tell(name, slot, event);
      if (!type.startsWith("topTouch")) return;
    }
    if (type === "topInsetsChange") this.device.measured(event);
    const listener = this.listening.get(type);
    if (!listener) return;
    const input = this.input;
    input.word(3 /* Native */);
    input.word(listener.name);
    input.word(slot);
    input.word(listener.fields.length);
    for (const path of listener.fields) {
      let value = event;
      for (const step of path) value = value?.[step];
      if (typeof value === "number") {
        input.word(1);
        input.num(value);
      } else if (typeof value === "boolean") {
        input.word(1);
        input.num(value ? 1 : 0);
      } else if (typeof value === "string") {
        input.word(2);
        input.str(value);
      } else if (typeof value === "object" && value !== null) {
        input.word(2);
        input.str(JSON.stringify(value));
      } else {
        input.word(0);
      }
    }
    this.flush();
  };
  tell(name, slot, event) {
    this.input.word(11 /* Foreign */);
    this.input.word(name);
    this.input.word(slot);
    this.input.str(JSON.stringify(event));
    this.flush();
  }
  frame = () => {
    if (this.stopped) return;
    const time = now();
    this.input.word(5 /* Frame */);
    this.input.num(Math.min(time - this.lastFrame, 64));
    this.lastFrame = time;
    this.flush();
  };
  reply(token, ok, status, body, more = false) {
    if (this.stopped || !this.calls.has(token)) return;
    if (!more) this.calls.delete(token);
    this.input.word(7 /* Reply */);
    this.input.word(token);
    this.input.word(ok ? 1 : 0);
    this.input.word(status);
    this.input.str(body);
    this.flush();
  }
  color(argb) {
    return this.device.android ? argb | 0 : argb >>> 0;
  }
  props(out, slot) {
    const foreign = this.foreign.get(slot);
    const props = {};
    const count = out.word();
    for (let i = 0; i < count; i++) {
      const head = out.word();
      const key = this.names[head & 65535];
      const kind = head >>> 16;
      const value = this.value(out, kind);
      props[key] = foreign ? foreign.prop(key, head & 65535, value, kind === 21 /* Object */) : value;
    }
    if (slot === this.rootSlot) Object.assign(this.rootProps, props);
    return props;
  }
  value(out, kind) {
    switch (kind) {
      case 1 /* Num */:
        return out.num();
      case 2 /* True */:
        return true;
      case 3 /* False */:
        return false;
      case 4 /* Str */:
      case 21 /* Object */:
        return out.str();
      case 5 /* Color */:
        return this.color(out.word());
      case 6 /* Json */:
        return JSON.parse(out.str());
      case 7 /* Name */:
        return this.names[out.word()];
      case 8 /* Percent */:
        return `${out.num()}%`;
      case 9 /* Auto */:
        return "auto";
      case 10 /* Transform */: {
        const x = out.num();
        const y = out.num();
        const scale = out.num();
        const turn2 = out.num();
        const list = [];
        if (x) list.push({ translateX: x });
        if (y) list.push({ translateY: y });
        if (turn2) list.push({ rotate: `${turn2}deg` });
        if (scale !== 1) list.push({ scale });
        return list;
      }
      case 11 /* Shadow */: {
        const offsetY = out.num();
        const blurRadius = out.num();
        return [{ offsetX: 0, offsetY, blurRadius, spreadDistance: 0, color: this.color(out.word()), inset: false }];
      }
      case 12 /* Gradient */: {
        const from = this.color(out.word());
        const to = this.color(out.word());
        return [
          {
            type: "linear-gradient",
            direction: { type: "angle", value: out.num() },
            colorStops: [
              { color: from, position: null },
              { color: to, position: null }
            ]
          }
        ];
      }
      case 13 /* NameList */: {
        const list = [];
        for (let n = out.word(); n > 0; n--) list.push(this.names[out.word()]);
        return list;
      }
      case 14 /* Asset */:
        return this.device.asset(out.str());
      case 20 /* Picture */:
        return this.device.asset(out.str())[0] ?? null;
      case 15 /* Colors */:
        return [this.color(out.word())];
      case 16 /* BrushNone */:
        return { type: 0, payload: 0 };
      case 17 /* BrushCurrent */:
        return { type: 2 };
      case 18 /* Brush */:
        return { type: 0, payload: this.color(out.word()) };
      default:
        return null;
    }
  }
  children(out) {
    const count = out.word();
    const list = new Array(count);
    for (let i = 0; i < count; i++) list[i] = this.nodes[out.word()];
    return list;
  }
  run(out, counts) {
    const { fabric: fabric2, nodes } = this;
    while (out.at < out.length) {
      const head = out.word();
      const op = head & 255;
      this.stats.operations++;
      if (counts) {
        const name = Op[op];
        counts[name] = (counts[name] ?? 0) + 1;
      }
      switch (op) {
        case 1 /* Names */: {
          const base = out.word();
          const list = out.str().split("\n");
          for (let i = 0; i < list.length; i++) this.names[base + i] = list[i];
          break;
        }
        case 2 /* Create */: {
          const slot = out.word();
          const view = this.names[out.word()];
          if (view === ROOT_VIEW) this.rootSlot = slot;
          const props = this.props(out, slot);
          const kept = this.kept;
          if (kept && view === ROOT_VIEW) {
            this.kept = null;
            for (const name in kept.props) props[name] ??= name === "accessibilityActions" ? [] : null;
            kept.handle.slot = slot;
            kept.handle.receive = this.receive;
            this.handles[slot] = kept.handle;
            nodes[slot] = fabric2.cloneNodeWithNewChildrenAndProps(kept.node, this.children(out), props);
            break;
          }
          const handle = new Handle(slot, this.receive);
          this.handles[slot] = handle;
          const node = fabric2.createNode(nextTag(), view, this.rootTag, props, handle);
          const count = out.word();
          for (let i = 0; i < count; i++) fabric2.appendChild(node, nodes[out.word()]);
          nodes[slot] = node;
          break;
        }
        case 3 /* Props */: {
          const slot = out.word();
          nodes[slot] = fabric2.cloneNodeWithNewProps(nodes[slot], this.props(out, slot));
          break;
        }
        case 4 /* Children */: {
          const slot = out.word();
          const children = this.children(out);
          if (head & REORDER) {
            const node = fabric2.cloneNodeWithNewChildren(nodes[slot], []);
            for (const child of children) fabric2.appendChild(node, child);
            nodes[slot] = node;
          } else {
            nodes[slot] = fabric2.cloneNodeWithNewChildren(nodes[slot], children);
          }
          break;
        }
        case 5 /* Both */: {
          const slot = out.word();
          const props = this.props(out, slot);
          const children = this.children(out);
          if (head & REORDER) {
            const node = fabric2.cloneNodeWithNewChildrenAndProps(nodes[slot], [], props);
            for (const child of children) fabric2.appendChild(node, child);
            nodes[slot] = node;
          } else {
            nodes[slot] = fabric2.cloneNodeWithNewChildrenAndProps(nodes[slot], children, props);
          }
          break;
        }
        case 6 /* Root */: {
          const set = fabric2.createChildSet(this.rootTag);
          const slot = out.word();
          this.shown = { node: nodes[slot], handle: this.handles[slot], props: this.rootProps };
          fabric2.appendChildToSet(set, this.shown.node);
          fabric2.completeRoot(this.rootTag, set);
          this.stats.commits++;
          break;
        }
        case 7 /* Drop */: {
          const slot = out.word();
          nodes[slot] = void 0;
          if (this.handles[slot]) this.handles[slot].alive = false;
          this.handles[slot] = void 0;
          this.foreign.get(slot)?.close();
          this.foreign.delete(slot);
          break;
        }
        case 8 /* Listen */: {
          const name = out.word();
          const fields = out.str();
          this.listening.set(this.names[name], {
            name,
            fields: fields ? fields.split(" ").map((path) => path.split(".")) : []
          });
          break;
        }
        case 9 /* Command */: {
          const node = nodes[out.word()];
          const name = this.names[out.word()];
          const args = JSON.parse(out.str());
          if (node) fabric2.dispatchCommand(node, name, args);
          break;
        }
        case 10 /* Timer */: {
          const token = out.word();
          const wait = out.num();
          this.timers.set(
            token,
            setTimeout(() => {
              this.timers.delete(token);
              if (this.stopped) return;
              this.input.word(4 /* Timer */);
              this.input.word(token);
              this.flush();
            }, wait)
          );
          break;
        }
        case 11 /* ClearTimer */: {
          const token = out.word();
          clearTimeout(this.timers.get(token));
          this.timers.delete(token);
          break;
        }
        case 12 /* Frame */:
          if (now() - this.lastFrame > 64) this.lastFrame = now();
          requestAnimationFrame(this.frame);
          break;
        case 13 /* Animate */: {
          const duration = out.num();
          const kind = out.word();
          const config = { duration };
          config.update = kind & BOUNCY ? { type: "spring", springDamping: 0.7 } : { type: "easeInEaseOut" };
          if (!(kind & SCREEN_COMES)) config.create = FADE;
          if (!(kind & SCREEN_GOES)) config.delete = FADE;
          fabric2.configureNextLayoutAnimation?.(
            config,
            () => {
            },
            () => {
            }
          );
          break;
        }
        case 14 /* Call */: {
          const token = out.word();
          const module = out.str();
          const method = out.str();
          const args = out.str();
          if (token) this.calls.set(token, null);
          const stop = this.device.call(module, method, args, (ok, status, body) => {
            if (token) this.reply(token, ok, status, body);
            else if (!this.stopped && !ok && status !== 200) console.warn(`Blood Native: ${module}.${method} failed: ${body}`);
          });
          if (stop && this.calls.has(token)) this.calls.set(token, stop);
          break;
        }
        case 23 /* Subscribe */: {
          const token = out.word();
          this.calls.set(token, null);
          const stop = this.device.listen(out.str(), out.str(), out.str(), (ok, status, body) => this.reply(token, ok, status, body, ok));
          if (stop) this.calls.set(token, stop);
          break;
        }
        case 15 /* Cancel */: {
          const token = out.word();
          const stop = this.calls.get(token);
          this.calls.delete(token);
          stop?.();
          break;
        }
        case 16 /* Measure */: {
          const slot = out.word();
          const node = nodes[slot];
          if (!node) break;
          const [x, y, width, height] = fabric2.getBoundingClientRect(node, true);
          this.input.word(6 /* Rect */);
          this.input.word(slot);
          this.input.num(x);
          this.input.num(y);
          this.input.num(width);
          this.input.num(height);
          break;
        }
        case 17 /* Back */:
          this.back?.remove();
          this.back = out.word() ? this.device.onBack(() => {
            this.input.word(9 /* Back */);
            this.flush();
          }) : null;
          break;
        case 19 /* Foreign */: {
          const slot = out.word();
          const tag = nextTag();
          const foreign = new Foreign(this.names[out.word()], tag, this.device);
          const handle = new Handle(slot, this.receive);
          this.foreign.set(slot, foreign);
          this.handles[slot] = handle;
          const node = fabric2.createNode(tag, foreign.view, this.rootTag, this.props(out, slot), handle);
          for (const child of this.children(out)) fabric2.appendChild(node, child);
          nodes[slot] = node;
          if (foreign.missing) this.receive(slot, "topMissing", {});
          break;
        }
        case 20 /* ViewCall */: {
          const slot = out.word();
          const name = out.str();
          const args = out.str();
          void this.foreign.get(slot)?.call(name, args, (list) => fabric2.dispatchCommand(nodes[slot], name, list));
          break;
        }
        default:
          throw new Error(`Blood Native: unknown operation ${op} at word ${out.at}.`);
      }
    }
  }
};
function now() {
  return performance.now();
}

// ../link/packages/blood-native/src/reload.ts
var ReloadState = class {
  saved = null;
  outcome = "initial";
  capture(engine2) {
    try {
      this.saved = engine2.save();
      if (this.saved === null) this.outcome = "unavailable";
    } catch {
      this.saved = null;
      this.outcome = "save-failed";
    }
  }
  open(create, engine2 = create()) {
    if (this.saved === null) return engine2;
    try {
      this.outcome = engine2.load(this.saved) ? "restored" : "incompatible";
      return engine2;
    } catch {
      this.outcome = "load-failed";
      try {
        engine2.close();
      } catch {
      }
      return create();
    }
  }
};

// ../link/packages/blood-native/src/modules.ts
var text = (error) => String(error?.message ?? error);
var said = (value) => typeof value === "string" ? value : JSON.stringify(value ?? null);
var Modules = class {
  constructor(place) {
    this.place = place;
  }
  place;
  own = /* @__PURE__ */ new Map();
  add(name, methods) {
    this.own.set(name, methods);
  }
  call(module, method, json, answer) {
    try {
      const args = json ? JSON.parse(json) : [];
      const own = this.own.get(module);
      const fast = own ? void 0 : this.place.builtIn(module, method);
      if (fast) return fast(args, answer);
      const target = own ?? this.place.find(module);
      const run = target?.[method];
      if (typeof run !== "function") return this.missing(module, method, !!target, answer);
      Promise.resolve(run.apply(target, args)).then(
        (value) => answer(true, 200, said(value)),
        (error) => answer(false, 0, text(error))
      );
    } catch (error) {
      answer(false, 0, text(error));
    }
  }
  listen(module, event, json, answer) {
    try {
      const args = json ? JSON.parse(json) : [];
      const target = [this.own.get(module), this.place.find(module)].find((each) => typeof each?.addListener === "function");
      if (!target) return this.missing(module, "addListener", !!(this.own.get(module) ?? this.place.find(module)), answer);
      const subscription = target.addListener(event, (data) => answer(true, 200, said(data)), ...args);
      if (typeof subscription?.remove !== "function") throw new Error(`${module}.addListener has to return an object with remove()`);
      return () => subscription.remove();
    } catch (error) {
      answer(false, 0, text(error));
    }
  }
  missing(module, method, found, answer) {
    const advice = found ? "" : this.place.advice?.(module);
    answer(false, 404, `${module}.${method} is not in ${this.place.name}${advice ? `. ${advice}` : ""}`);
  }
};

// ../link/packages/blood-native/src/storage.ts
function loadSaved(get) {
  return ([name], answer) => {
    queueMicrotask(() => {
      let value;
      try {
        value = get(name);
      } catch (error) {
        answer(false, 0, text(error));
        return;
      }
      answer(value != null, value == null ? 404 : 200, value ?? "");
    });
  };
}

// ../link/packages/blood-native/web/css.ts
var PLAIN = /* @__PURE__ */ new Set([
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "top",
  "right",
  "bottom",
  "left",
  "zIndex",
  "opacity",
  "aspectRatio",
  "flexGrow",
  "flexShrink",
  "flexBasis",
  "fontSize",
  "letterSpacing",
  "lineHeight",
  "fontWeight",
  "fontStyle",
  "textDecorationLine",
  "textAlign",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "alignSelf",
  "justifyContent",
  "position",
  "display",
  "overflow"
]);
var SIDES = {
  rowGap: ["rowGap", "gap"],
  columnGap: ["columnGap", "gap"],
  paddingTop: ["paddingTop", "paddingVertical", "padding"],
  paddingRight: ["paddingRight", "paddingHorizontal", "padding"],
  paddingBottom: ["paddingBottom", "paddingVertical", "padding"],
  paddingLeft: ["paddingLeft", "paddingHorizontal", "padding"],
  marginTop: ["marginTop", "marginVertical", "margin"],
  marginRight: ["marginRight", "marginHorizontal", "margin"],
  marginBottom: ["marginBottom", "marginVertical", "margin"],
  marginLeft: ["marginLeft", "marginHorizontal", "margin"],
  borderTopLeftRadius: ["borderTopLeftRadius", "borderRadius"],
  borderTopRightRadius: ["borderTopRightRadius", "borderRadius"],
  borderBottomRightRadius: ["borderBottomRightRadius", "borderRadius"],
  borderBottomLeftRadius: ["borderBottomLeftRadius", "borderRadius"],
  borderTopWidth: ["borderTopWidth", "borderWidth"],
  borderRightWidth: ["borderRightWidth", "borderWidth"],
  borderBottomWidth: ["borderBottomWidth", "borderWidth"],
  borderLeftWidth: ["borderLeftWidth", "borderWidth"]
};
var GROWS = /* @__PURE__ */ new Set(["fontSize", "letterSpacing", "lineHeight"]);
var BARE = /* @__PURE__ */ new Set(["zIndex", "opacity", "aspectRatio", "flexGrow", "flexShrink", "fontWeight"]);
var FONTS = {
  "ui-rounded": 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
  "ui-monospace": 'ui-monospace, "SF Mono", Menlo, monospace',
  "ui-serif": 'ui-serif, "New York", Georgia, serif',
  SystemCondensed: '"SF Pro", system-ui, sans-serif'
};
function color(argb) {
  const bits = argb >>> 0;
  const alpha = (bits >>> 24) / 255;
  return `rgba(${bits >>> 16 & 255},${bits >>> 8 & 255},${bits & 255},${Math.round(alpha * 1e3) / 1e3})`;
}
var size = (value) => typeof value === "number" ? `${value}px` : value;
var grown = (value) => `calc(${value} * var(--text, 1))`;
function css(props, text2) {
  const out = {};
  for (const [side, names] of Object.entries(SIDES)) {
    const name = names.find((name2) => props[name2] !== null && props[name2] !== void 0);
    if (name) out[side] = size(props[name]);
  }
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === void 0) continue;
    if (PLAIN.has(key)) {
      out[key] = BARE.has(key) || typeof value === "string" ? String(value) : `${value}px`;
      if (GROWS.has(key)) out[key] = grown(out[key]);
      continue;
    }
    switch (key) {
      case "flex":
        out.flexGrow = String(value);
        out.flexShrink = "1";
        out.flexBasis = "0%";
        break;
      case "color":
      case "backgroundColor":
      case "borderColor":
        out[key] = color(value);
        break;
      case "fontFamily":
        out.fontFamily = FONTS[value] ?? value;
        if (value === "SystemCondensed") out.fontStretch = "75%";
        break;
      case "fontVariant":
        out.fontVariantNumeric = value.join(" ");
        break;
      case "transform":
        out.transform = value.map((step) => {
          const [name, amount] = Object.entries(step)[0];
          return `${name}(${typeof amount === "number" && name.startsWith("translate") ? `${amount}px` : amount})`;
        }).join(" ");
        break;
      case "boxShadow":
        out.boxShadow = value.map((s) => `${s.offsetX}px ${s.offsetY}px ${s.blurRadius}px ${s.spreadDistance}px ${color(s.color)}`).join(", ");
        break;
      case "experimental_backgroundImage":
        out.backgroundImage = value.map((g) => `linear-gradient(${g.direction.value}deg, ${g.colorStops.map((s) => color(s.color)).join(", ")})`).join(", ");
        break;
      case "selectable":
        if (text2 && value) {
          out.userSelect = "text";
          out.webkitUserSelect = "text";
        }
        break;
      case "numberOfLines":
        if (text2) {
          out.display = "-webkit-box";
          out.webkitLineClamp = String(value);
          out.webkitBoxOrient = "vertical";
          out.overflow = "hidden";
        }
        break;
    }
  }
  return out;
}

// ../link/packages/blood-native/web/pictures.ts
var SCALES = [2, 3, 4];
var bundled = /* @__PURE__ */ new WeakMap();
function pictureSources(name, files, version2) {
  const end = name.lastIndexOf(".");
  const sharper2 = SCALES.map((scale) => ({ scale, file: `${name.slice(0, end)}@${scale}x${name.slice(end)}` }));
  const found = sharper2.filter(({ file }) => files.includes(file));
  const sources = [{ scale: 1, file: name }, ...found].map(({ scale, file }) => ({
    uri: `assets/${file.split("/").map(encodeURIComponent).join("/")}${version2 === void 0 ? "" : `?${version2}`}`,
    scale
  }));
  bundled.set(sources, name);
  return sources;
}
function pictureName(sources) {
  return sources && bundled.get(sources);
}

// ../link/packages/blood-native/web/dom.ts
var BOX = "box:";
var owner = /* @__PURE__ */ new WeakMap();
var BAR = 44;
var LARGE = 52;
var PRESS_KEYS = ["Enter", " "];
var SVG_NS = "http://www.w3.org/2000/svg";
var SVG_SHAPES = {
  RNSVGGroup: "g",
  RNSVGPath: "path",
  RNSVGCircle: "circle",
  RNSVGRect: "rect",
  RNSVGLine: "line"
};
var MEET_OR_SLICE = ["meet", "slice", "none"];
var FILL_RULES = ["evenodd", "nonzero"];
var LINE_CAPS = ["butt", "round", "square"];
var LINE_JOINS = ["miter", "round", "bevel"];
var SVG_ATTRS = {
  d: "d",
  cx: "cx",
  cy: "cy",
  r: "r",
  x: "x",
  y: "y",
  width: "width",
  height: "height",
  rx: "rx",
  ry: "ry",
  x1: "x1",
  y1: "y1",
  x2: "x2",
  y2: "y2",
  opacity: "opacity",
  fillOpacity: "fill-opacity",
  strokeOpacity: "stroke-opacity",
  strokeWidth: "stroke-width",
  strokeMiterlimit: "stroke-miterlimit"
};
var PURPOSES = {
  username: "username",
  password: "current-password",
  newPassword: "new-password",
  emailAddress: "email",
  oneTimeCode: "one-time-code"
};
var KEYBOARDS = {
  "email-address": "email",
  "number-pad": "numeric",
  "decimal-pad": "decimal",
  "phone-pad": "tel",
  url: "url",
  "web-search": "search"
};
function composing(event) {
  return event.isComposing || event.keyCode === 229;
}
function correct(field, text2, start2, end) {
  const active = document.activeElement === field;
  const { selectionDirection, value: { length } } = field;
  const gaps = [field.selectionStart, field.selectionEnd].map((at) => length - (at ?? length));
  if (text2 !== null && text2 !== field.value) {
    field.value = text2;
    const [from, to] = gaps.map((gap) => Math.max(0, field.value.length - gap));
    if (active) field.setSelectionRange(from, to, selectionDirection ?? void 0);
  }
  if (active && start2 >= 0) field.setSelectionRange(start2, end < 0 ? start2 : end);
}
function nonmodal({ props }) {
  return props.stackPresentation === "formSheet" && props.sheetLargestUndimmedDetent >= 0;
}
var DomFabric = class {
  constructor(root2, shape2, pictures2) {
    this.root = root2;
    this.shape = shape2;
    this.pictures = pictures2;
    const touch = (type) => (event) => this.touch(type, event);
    root2.addEventListener("pointerdown", touch("topTouchStart"));
    addEventListener("pointermove", touch("topTouchMove"));
    addEventListener("pointerup", touch("topTouchEnd"));
    addEventListener("pointercancel", touch("topTouchCancel"));
    addEventListener("resize", () => {
      this.measure();
      this.measureText();
    });
    addEventListener("blood-native:text", () => this.measureText());
    root2.addEventListener("keydown", (event) => this.key(event));
    addEventListener("keyup", (event) => {
      if (event.key === this.keyed?.key) this.touchKeyed("topTouchEnd");
    });
    root2.addEventListener("focusout", () => this.touchKeyed("topTouchCancel"));
  }
  root;
  shape;
  pictures;
  send = () => {
  };
  animation = null;
  held = /* @__PURE__ */ new Map();
  keyed = null;
  quiet = true;
  composed = null;
  refreshPictures(files, version2) {
    if (this.pictures?.version === version2 && files.length === this.pictures.files.length && files.every((name, at) => name === this.pictures?.files[at])) return;
    this.pictures = { files, version: version2 };
    for (const element of this.root.querySelectorAll("*")) {
      const node = owner.get(element);
      if (!node) continue;
      if (node.family.view === "Image" && pictureName(node.props.source) !== void 0) this.paint(node, element, true);
      if (node.family.view !== "RNSTabsHostIOS") continue;
      node.children.forEach(({ props }, at) => {
        if (pictureName(props.source) === void 0) return;
        const icon = element.lastElementChild?.children[at]?.firstElementChild;
        if (icon) icon.style.maskImage = pictureSet(this.pictureSource(props.source));
      });
    }
  }
  pictureSource(source) {
    const name = pictureName(source);
    return name !== void 0 && this.pictures ? pictureSources(name, this.pictures.files, this.pictures.version) : source;
  }
  registerEventHandler(send) {
    this.send = send;
  }
  createNode(tag, view, _root, props, handle) {
    return {
      family: { tag, view, handle, element: null, inner: null, shown: null, style: {}, count: 0 },
      props: merge({}, props),
      children: []
    };
  }
  cloneNodeWithNewProps(node, props) {
    return { family: node.family, props: merge(node.props, props), children: node.children };
  }
  cloneNodeWithNewChildren(node, children) {
    return { family: node.family, props: node.props, children: [...children] };
  }
  cloneNodeWithNewChildrenAndProps(node, children, props) {
    return { family: node.family, props: merge(node.props, props), children: [...children] };
  }
  appendChild(parent, child) {
    parent.children.push(child);
  }
  createChildSet() {
    return [];
  }
  appendChildToSet(set, child) {
    set.push(child);
  }
  completeRoot(_root, set) {
    const animation = this.animation;
    this.animation = null;
    const before = animation ? this.places() : null;
    this.arrange(this.root, set.map((node) => this.show(node)));
    if (this.composed && document.activeElement !== this.composed.family.element) this.endWord();
    if (before) this.move(before, animation);
    if (this.quiet) {
      this.quiet = false;
      this.measure();
    }
    this.measureText();
  }
  configureNextLayoutAnimation(config, done) {
    this.animation = config;
    setTimeout(done, config.duration);
  }
  getBoundingClientRect(node) {
    const rect = node.family.element.getBoundingClientRect();
    const from = this.root.getBoundingClientRect();
    const zoom = this.zoom();
    return [(rect.x - from.x) / zoom, (rect.y - from.y) / zoom, rect.width / zoom, rect.height / zoom];
  }
  dispatchCommand(node, name, args) {
    const element = node.family.element;
    if (!element) return;
    if (name === "focus") setTimeout(() => element.focus({ preventScroll: true }), 0);
    else if (name === "blur") element.blur();
    else if (name === "setTextAndSelection") this.answer(node.family, args);
    else if (name === "setValue") element.checked = args[0];
    else if (name === "scrollTo") element.scrollTo({ left: args[0], top: args[1], behavior: args[2] ? "smooth" : "instant" });
  }
  answer(family, args) {
    const field = family.element;
    if (this.composed?.family === family) this.composed = { family, text: field.value, args };
    else if (args[0] >= family.count) correct(field, args[1], args[2], args[3]);
  }
  endWord() {
    const { composed } = this;
    this.composed = null;
    if (composed?.args && composed.text === composed.family.element.value) this.answer(composed.family, composed.args);
  }
  show(node) {
    const { family } = node;
    if (family.shown === node) return family.element;
    const element = family.element ??= this.make(node);
    owner.set(element, node);
    const row = node.props.maintainVisibleContentPosition ? firstRow(element) : void 0;
    const from = row ? below(element, row) : 0;
    if (family.shown?.props !== node.props) this.paint(node, element);
    if (family.view === "RawText") element.textContent = node.props.text ?? "";
    else if (family.view === "RNSScreen") this.screen(node, element);
    else if (family.view === "RNSScreenStackHeaderConfig") this.header(node, element);
    else this.arrange(family.inner ?? element, node.children.map((child) => this.show(child)), family.view);
    if (family.view === "RNSTabsHostIOS") this.tabs(node, element);
    if (family.view === "RNSScreenStack") node.children.forEach((child, at) => child.family.element.inert = !node.children.slice(at + 1).every(nonmodal));
    const moved = row?.isConnected ? below(element, row) - from : 0;
    if (moved) element.scrollTop += moved / this.zoom();
    family.shown = node;
    return element;
  }
  arrange(parent, wanted, view = "") {
    const keep = new Set(wanted);
    for (const child of [...parent.children]) {
      if (keep.has(child) || child.dataset?.leaving) continue;
      if (view === "RNSScreenStack") this.slide(child, false);
      else child.remove();
    }
    let at = parent.firstElementChild;
    for (const child of wanted) {
      while (at && at.dataset?.leaving) at = at.nextElementSibling;
      if (child === at) {
        at = at.nextElementSibling;
        continue;
      }
      const fresh = !child.isConnected;
      parent.insertBefore(child, at);
      if (fresh && view === "RNSScreenStack" && !this.quiet && parent.children.length > 1) this.slide(child, true);
    }
  }
  slide(screen, enter) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!enter) screen.remove();
      return;
    }
    const sheet = screen.dataset.sheet === "1";
    const away = sheet ? "translateY(100%)" : "translateX(100%)";
    const under = screen.previousElementSibling;
    const timing2 = { duration: sheet ? 420 : 380, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "backwards" };
    const frames = [{ transform: away }, { transform: "none" }];
    if (!enter) screen.dataset.leaving = "1";
    const run = screen.animate(enter ? frames : frames.reverse(), { ...timing2, fill: enter ? "backwards" : "forwards" });
    if (!enter) run.finished.finally(() => screen.remove());
    if (under && !sheet) {
      const shift = [{ transform: "none" }, { transform: "translateX(-28%)" }];
      under.animate(enter ? shift : shift.reverse(), timing2);
    }
  }
  make(node) {
    const { family, props } = node;
    const make = (name, kind) => {
      const element = document.createElement(name);
      element.className = `bn-${kind}`;
      return element;
    };
    if (family.view === "RNSVGSvgView" || family.view === "RNSVGSvgViewAndroid") {
      const element = document.createElementNS(SVG_NS, "svg");
      element.setAttribute("class", "bn-svg");
      element.setAttribute("fill", "none");
      return element;
    }
    if (family.view in SVG_SHAPES) return document.createElementNS(SVG_NS, SVG_SHAPES[family.view]);
    switch (family.view) {
      case "Paragraph":
        return make("div", "text");
      case "VirtualText":
        return make("span", "span");
      case "RawText":
        return make("span", "raw");
      case "Image": {
        const image = make("img", "image");
        image.alt = "";
        image.draggable = false;
        image.onload = () => this.send(family.handle, "topLoad", {});
        image.onerror = () => this.send(family.handle, "topError", {});
        return image;
      }
      case "ActivityIndicatorView":
        return make("div", "spinner");
      case "ScrollView": {
        const element = make("div", props.horizontal ? "strip" : "scroll");
        element.addEventListener("scroll", () => this.scrolled(family, element), { passive: true });
        element.addEventListener("scrollend", () => this.snap(family.shown.props, element));
        return element;
      }
      case "TextInput": {
        const element = make(props.multiline ? "textarea" : "input", "input");
        element.value = props.text ?? "";
        if (props.autoFocus) setTimeout(() => element.focus(), 400);
        const say2 = (type, event) => this.send(family.handle, type, event);
        element.addEventListener("input", () => say2("topChange", { text: element.value, eventCount: ++family.count }));
        element.addEventListener("compositionstart", () => void (this.composed = { family }));
        element.addEventListener("compositionend", () => this.endWord());
        element.addEventListener("focus", () => say2("topFocus", { eventCount: family.count }));
        element.addEventListener("blur", () => {
          this.endWord();
          say2("topBlur", { eventCount: family.count });
        });
        element.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" || composing(event) || family.shown?.props.multiline) return;
          event.preventDefault();
          say2("topSubmitEditing", { text: element.value, eventCount: family.count });
          if (family.shown?.props.submitBehavior === "blurAndSubmit") element.blur();
        });
        return element;
      }
      case "Switch": {
        const element = make("input", "switch");
        element.type = "checkbox";
        element.addEventListener("change", () => this.send(family.handle, "topChange", { value: element.checked }));
        return element;
      }
      case "RNSTabsHostIOS": {
        const element = make("div", "tabs");
        family.inner = make("div", "pages");
        element.append(family.inner, make("nav", "bar"));
        return element;
      }
      case "RNSTabsScreenIOS":
        return make("div", "tab");
      default:
        if (family.view.startsWith(BOX)) {
          const box = make("div", "view");
          box.dataset.name = family.view.slice(BOX.length);
          return box;
        }
        return make("div", family.view === "RNSScreen" ? "screen" : family.view === "RNSScreenStack" ? "stack" : "view");
    }
  }
  paint(node, element, refresh = false) {
    const { family, props } = node;
    say(element, "data-testid", props.testID);
    if (family.view in SVG_SHAPES) {
      paintShape(element, props);
      return;
    }
    const next = css(props, family.view === "Paragraph");
    if (family.view === "RNSVGSvgView" || family.view === "RNSVGSvgViewAndroid") {
      if (props.vbWidth !== void 0 && props.vbHeight !== void 0) {
        element.setAttribute("viewBox", `${props.minX ?? 0} ${props.minY ?? 0} ${props.vbWidth} ${props.vbHeight}`);
      }
      const fit = props.meetOrSlice ?? 0;
      element.setAttribute("preserveAspectRatio", fit === 2 ? "none" : `${props.align ?? "xMidYMid"} ${MEET_OR_SLICE[fit] ?? "meet"}`);
    } else if (family.view === "Image") {
      const fit = props.resizeMode ?? "cover";
      const source = this.pictureSource(props.source);
      const uri = source?.[0]?.uri;
      const tinted = props.tintColor !== void 0;
      const shown = family.shown?.props;
      const previous = this.pictureSource(shown?.source);
      const srcset = fit === "center" || tinted ? "" : sharper(source);
      const previousSet = shown?.resizeMode === "center" || shown?.tintColor !== void 0 ? "" : sharper(previous);
      if (refresh || uri !== previous?.[0]?.uri || tinted !== (shown?.tintColor !== void 0) || srcset !== previousSet) {
        const request = family.imageRequest = {};
        say(element, "srcset", srcset);
        say(element, "src", tinted ? void 0 : uri);
        if (!tinted && uri === "" && !srcset) {
          queueMicrotask(() => {
            const current = family.shown?.props;
            if (family.imageRequest === request && this.root.contains(element) && current?.tintColor === void 0 && this.pictureSource(current?.source)?.[0]?.uri === "") this.send(family.handle, "topError", {});
          });
        }
      }
      next.objectFit = fit === "center" ? "scale-down" : fit === "stretch" ? "fill" : fit;
      if (tinted && source) {
        next.backgroundColor = color(props.tintColor);
        next.maskImage = pictureSet(source);
        next.maskSize = fit === "stretch" ? "100% 100%" : fit === "center" ? "auto" : fit;
        next.maskPosition = "center";
        next.maskRepeat = "no-repeat";
      }
    } else if (family.view === "Paragraph") {
      say(element, "id", props.nativeID);
    } else if (family.view === "TextInput") {
      const input = element;
      say(input, "aria-describedby", props["aria-describedby"]);
      say(input, "aria-invalid", props["aria-invalid"]?.toString());
      input.placeholder = props.placeholder ?? "";
      input.readOnly = props.editable === false;
      if (props.maxLength) input.maxLength = props.maxLength;
      else input.removeAttribute("maxlength");
      if (!props.multiline) input.type = props.secureTextEntry ? "password" : "text";
      input.inputMode = KEYBOARDS[props.keyboardType] ?? "text";
      say(input, "autocomplete", PURPOSES[props.textContentType]);
      input.enterKeyHint = props.returnKeyType === "default" ? "" : props.returnKeyType ?? "";
      input.autocapitalize = props.autoCapitalize ?? "";
      input.setAttribute("autocorrect", props.autoCorrect === false ? "off" : "on");
      input.spellcheck = props.autoCorrect !== false;
      if (props.placeholderTextColor !== void 0) next["--hint"] = color(props.placeholderTextColor);
      if (props.selectionColor !== void 0) next.caretColor = color(props.selectionColor);
    } else if (family.view === "Switch") {
      ;
      element.checked = !!props.value;
      if (props.onTintColor !== void 0) next["--on"] = color(props.onTintColor);
    } else if (family.view === "ActivityIndicatorView") {
      if (props.color !== void 0) next.color = color(props.color);
    } else if (family.view === "ScrollView") {
      delete next.overflow;
      element.classList.toggle("bn-bare", props.showsVerticalScrollIndicator === false || props.showsHorizontalScrollIndicator === false);
    }
    say(element, "data-press-area", props.hitSlop ? String(props.hitSlop) : void 0);
    if (props.hitSlop) next["--press-area"] = `${-props.hitSlop}px`;
    const role = props.accessibilityRole;
    say(element, "role", role === "header" ? "heading" : role);
    if (pressable(props)) element.tabIndex = 0;
    else element.removeAttribute("tabindex");
    say(element, "aria-label", props.accessibilityLabel);
    say(element, "aria-description", props.accessibilityHint);
    for (const state of ["checked", "selected", "disabled"]) say(element, `aria-${state}`, props.accessibilityState?.[state]?.toString());
    for (const part of ["min", "max", "now", "text"]) say(element, `aria-value${part}`, props.accessibilityValue?.[part]?.toString());
    for (const key of Object.keys(family.style)) if (!(key in next)) put(element, key, "");
    for (const [key, value] of Object.entries(next)) if (family.style[key] !== value) put(element, key, value);
    family.style = next;
  }
  screen(node, element) {
    const config = node.children.find((child) => child.family.view === "RNSScreenStackHeaderConfig");
    const sheet = node.props.stackPresentation === "formSheet";
    const half = sheet && node.props.sheetAllowedDetents?.[0] < 1;
    element.dataset.sheet = sheet ? "1" : "";
    const bar = config && !config.props.hidden;
    const large = bar && config.props.largeTitle;
    if (sheet) {
      put(element, "top", half ? "50%" : `${this.shape.top + 8}px`);
      put(element, "borderRadius", "28px 28px 0 0");
      put(element, "overflow", "hidden");
    } else {
      put(element, "paddingTop", bar && !large ? `${this.shape.top + BAR}px` : "");
    }
    this.arrange(element, node.children.map((child) => this.show(child)));
    const scroll = large ? element.querySelector(".bn-scroll") : null;
    if (scroll) scroll.style.setProperty("--under", `${this.shape.top + BAR + LARGE}px`);
  }
  header(node, element) {
    const { props } = node;
    element.className = `bn-header${props.largeTitle ? " bn-large" : ""}`;
    element.style.cssText = `height:${this.shape.top + BAR}px;padding-top:${this.shape.top}px;display:${props.hidden ? "none" : "flex"}`;
    element.style.colorScheme = props.userInterfaceStyle === "light" || props.userInterfaceStyle === "dark" ? props.userInterfaceStyle : "";
    if (props.backgroundColor !== void 0 && (props.backgroundColor !== 0 || !props.largeTitle)) element.style.background = color(props.backgroundColor);
    const title = document.createElement("div");
    title.className = "bn-title";
    title.textContent = props.title ?? "";
    if (props.title) {
      title.setAttribute("role", "heading");
      title.setAttribute("aria-level", "1");
    }
    if (props.titleColor !== void 0) title.style.color = color(props.titleColor);
    const back = document.createElement("button");
    back.className = "bn-back";
    back.setAttribute("aria-label", "Back");
    if (props.color !== void 0) back.style.color = color(props.color);
    back.onclick = () => {
      const screen = owner.get(element.parentElement);
      if (screen) this.send(screen.family.handle, "topDismissed", { dismissCount: 1 });
    };
    const parts = node.children.map((child) => {
      const part = this.show(child);
      part.className = `bn-part bn-${child.props.type}`;
      return part;
    });
    const big = document.createElement("div");
    big.className = "bn-big";
    big.setAttribute("aria-hidden", "true");
    big.textContent = props.title ?? "";
    if (props.largeTitleColor !== void 0) big.style.color = color(props.largeTitleColor);
    element.replaceChildren(back, title, ...parts, big);
  }
  tabs(node, element) {
    const { navStateRequest, tabBarTintColor, colorScheme } = node.props;
    const bar = element.lastElementChild;
    const fill = node.children[0].props.standardAppearance?.tabBarBackgroundColor;
    put(bar, "--tint", tabBarTintColor === void 0 ? "" : color(tabBarTintColor));
    put(bar, "colorScheme", colorScheme === "light" || colorScheme === "dark" ? colorScheme : "");
    put(bar, "background", fill === void 0 ? "" : color(fill));
    while (bar.children.length > node.children.length) bar.lastElementChild.remove();
    node.children.forEach(({ family, props }, at) => {
      const open2 = props.screenKey === navStateRequest.selectedScreenKey;
      family.element.inert = !open2;
      const button = bar.children[at] ?? bar.appendChild(document.createElement("button"));
      button.replaceChildren(...tabParts({ ...props, source: this.pictureSource(props.source) }));
      say(button, "aria-current", open2 ? "page" : void 0);
      button.onclick = () => this.send(node.family.handle, "topTabSelected", { selectedScreenKey: props.screenKey, provenance: ++node.family.count, actionOrigin: "user" });
    });
  }
  measureText() {
    if (typeof this.root.querySelectorAll !== "function") return;
    for (const element of this.root.querySelectorAll(".bn-text")) {
      const node = owner.get(element);
      if (node?.family.view === "Paragraph") this.textLayout(node, element);
    }
  }
  textLayout(node, element) {
    const { family, props } = node;
    if (props.onTextLayout !== true) {
      family.textLayout = void 0;
      return;
    }
    if (!element.isConnected || typeof document.createRange !== "function") {
      family.textLayout = void 0;
      return;
    }
    const lines = paragraphLines(element, props.numberOfLines ?? 0, this.zoom());
    const text2 = JSON.stringify(lines);
    if (family.textLayout === text2) return;
    family.textLayout = text2;
    this.send(family.handle, "topTextLayout", { lines });
  }
  scrolled(family, element) {
    const screen = element.closest(".bn-screen");
    if (screen) screen.classList.toggle("bn-scrolled", element.scrollTop > 36);
    if (screen) screen.style.setProperty("--slide", `${-element.scrollTop}px`);
    const [held] = this.held.values();
    if (held) {
      this.held.clear();
      this.send(held.family.handle, "topTouchCancel", { pageX: 0, pageY: 0 });
    }
    this.send(family.handle, "topScroll", {
      contentOffset: { x: element.scrollLeft, y: element.scrollTop },
      layoutMeasurement: { width: element.clientWidth, height: element.clientHeight },
      contentSize: { width: element.scrollWidth, height: element.scrollHeight }
    });
  }
  snap(props, element) {
    const across = !!props.horizontal;
    const page = across ? element.clientWidth : element.clientHeight;
    const step = props.pagingEnabled ? page : props.snapToInterval;
    if (!step) return;
    const at = across ? element.scrollLeft : element.scrollTop;
    const end = (across ? element.scrollWidth : element.scrollHeight) - page;
    const rest = Math.min(Math.round(at / step) * step, end);
    if (at < end - 1 && Math.abs(rest - at) > 1) element.scrollTo({ [across ? "left" : "top"]: rest, behavior: "smooth" });
  }
  touch(type, event) {
    if (type === "topTouchStart") {
      if (event.button) return;
      let at = event.target;
      while (at && !owner.has(at)) at = at.parentElement;
      const touched = at && owner.get(at);
      if (touched) this.held.set(event.pointerId, touched);
    }
    const node = this.held.get(event.pointerId);
    if (!node) return;
    if (type === "topTouchEnd") this.held.delete(event.pointerId);
    if (type === "topTouchCancel") this.held.clear();
    const from = this.root.getBoundingClientRect();
    const zoom = this.zoom();
    const pageX = (event.clientX - from.x) / zoom;
    const pageY = (event.clientY - from.y) / zoom;
    this.touched(node, type, pageX, pageY, event.pointerId);
  }
  key(event) {
    const node = owner.get(event.target);
    if (!node || !pressable(node.props) || !PRESS_KEYS.includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || this.keyed || this.held.size) return;
    this.keyed = { node, key: event.key };
    this.touchKeyed("topTouchStart");
  }
  touchKeyed(type) {
    if (!this.keyed) return;
    const { node } = this.keyed;
    if (type !== "topTouchStart") this.keyed = null;
    const [x, y, width, height] = this.getBoundingClientRect(node);
    this.touched(node, type, x + width / 2, y + height / 2);
  }
  touched(node, type, pageX, pageY, identifier = 0) {
    const touches = [...this.held.keys()].map((finger) => ({ identifier: finger }));
    this.send(node.family.handle, type, { pageX, pageY, identifier, touches, changedTouches: [{ pageX, pageY, identifier }] });
  }
  measure() {
    const node = owner.get(this.root.firstElementChild);
    if (!node) return;
    this.send(node.family.handle, "topInsetsChange", {
      insets: { top: this.shape.top, right: 0, bottom: this.shape.bottom, left: 0 },
      frame: { x: 0, y: 0, width: this.root.offsetWidth, height: this.root.offsetHeight }
    });
  }
  zoom() {
    const style = this.root.ownerDocument?.defaultView?.getComputedStyle(this.root);
    let width = style ? parseFloat(style.width) : 0;
    if (style && style.boxSizing !== "border-box") {
      for (const value of [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]) {
        width += parseFloat(value) || 0;
      }
    }
    width ||= this.root.offsetWidth;
    return width > 0 ? this.root.getBoundingClientRect().width / width || 1 : 1;
  }
  places() {
    const map = /* @__PURE__ */ new Map();
    for (const element of this.root.querySelectorAll(".bn-view, .bn-text, .bn-image, .bn-svg")) map.set(element, element.getBoundingClientRect());
    return map;
  }
  move(before, config) {
    const easing = config.update.type === "spring" ? "cubic-bezier(0.3, 1.5, 0.5, 1)" : "ease-in-out";
    const shifted = /* @__PURE__ */ new Map();
    const zoom = this.zoom();
    for (const [element, now2] of this.places()) {
      const old = before.get(element);
      if (!old) {
        if (config.create && before.has(element.parentElement)) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: config.duration });
        continue;
      }
      const [px, py] = shifted.get(element.parentElement) ?? [0, 0];
      const x = (old.x - now2.x) / zoom;
      const y = (old.y - now2.y) / zoom;
      shifted.set(element, [x, y]);
      if (Math.abs(x - px) < 0.5 && Math.abs(y - py) < 0.5) continue;
      element.animate([{ translate: `${x - px}px ${y - py}px` }, { translate: "0px 0px" }], { duration: config.duration, easing });
    }
  }
};
function paragraphLines(element, max, zoom = 1) {
  const origin = element.getBoundingClientRect();
  const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : element.style;
  const clipsX = style.overflowX === "hidden" || style.overflowX === "clip" || style.overflow === "hidden" || style.overflow === "clip";
  const clipsY = style.overflowY === "hidden" || style.overflowY === "clip" || style.overflow === "hidden" || style.overflow === "clip";
  const range = document.createRange();
  const pieces = [];
  const nodes = [];
  const gather = (at) => {
    for (const child of Array.from(at.childNodes)) {
      if (child.nodeType === 3) nodes.push(child);
      else if (child.nodeType === 1) gather(child);
    }
  };
  gather(element);
  for (const node of nodes) {
    const value = node.textContent ?? "";
    for (let i = 0; i < value.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      if (!rect.height && !rect.width) continue;
      const left = (rect.left - origin.left) / zoom;
      const top = (rect.top - origin.top) / zoom;
      const right = (rect.right - origin.left) / zoom;
      const bottom = (rect.bottom - origin.top) / zoom;
      if (clipsX && (left < -0.5 || right > origin.width / zoom + 0.5)) continue;
      if (clipsY && (top < -0.5 || bottom > origin.height / zoom + 0.5)) continue;
      const tol = Math.max(1, rect.height / zoom * 0.5);
      let lo = 0;
      let hi = pieces.length;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (pieces[mid][0].top < top) lo = mid + 1;
        else hi = mid;
      }
      let line;
      if (lo > 0 && Math.abs(pieces[lo - 1][0].top - top) < tol) line = pieces[lo - 1];
      else if (lo < pieces.length && Math.abs(pieces[lo][0].top - top) < tol) line = pieces[lo];
      if (!line) pieces.splice(lo, 0, line = []);
      line.push({ text: value[i], left, top, right, bottom });
    }
  }
  const limit2 = max > 0 ? Math.min(max, pieces.length) : pieces.length;
  const lines = [];
  for (let at = 0; at < limit2; at++) {
    const part = pieces[at];
    const left = Math.min(...part.map((glyph) => glyph.left));
    const top = Math.min(...part.map((glyph) => glyph.top));
    const right = Math.max(...part.map((glyph) => glyph.right));
    const bottom = Math.max(...part.map((glyph) => glyph.bottom));
    const height = bottom - top;
    lines.push({
      text: part.map((glyph) => glyph.text).join(""),
      x: left,
      y: top,
      width: right - left,
      height,
      descender: height * 0.2,
      capHeight: height * 0.7,
      ascender: height * 0.8,
      xHeight: height * 0.5
    });
  }
  return lines;
}
var below = (scroll, row) => row.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
var firstRow = (scroll) => [...scroll.lastElementChild?.children ?? []].find((row) => row.getBoundingClientRect().bottom > scroll.getBoundingClientRect().top);
var pressable = (props) => props.accessible === true && props.collapsable === false;
function sharper(sources = []) {
  return sources.length < 2 ? "" : sources.map(({ uri, scale }) => `${uri.replace(/\s/g, "%20")} ${scale}x`).join(", ");
}
function cssString(value) {
  return value.replace(/["\\\n\r\f]/g, (char) => char === '"' || char === "\\" ? "\\" + char : "\\" + char.charCodeAt(0).toString(16) + " ");
}
function pictureSet(sources) {
  return `image-set(${sources.map(({ uri, scale }) => `url("${cssString(uri)}") ${scale ?? 1}x`).join(", ")})`;
}
function tabParts({ source, title, badgeValue }) {
  const part = (name, text2 = "") => {
    const element = document.createElement(name);
    element.textContent = text2;
    return element;
  };
  const parts = [part("span", title)];
  if (source) {
    const picture = part("i");
    picture.style.maskImage = pictureSet(source);
    parts.unshift(picture);
  }
  if (badgeValue) parts.push(part("b", badgeValue));
  return parts;
}
function merge(before, change) {
  const out = { ...before };
  for (const [key, value] of Object.entries(change)) {
    if (value === void 0) continue;
    if (value === null) delete out[key];
    else out[key] = value;
  }
  return out;
}
function say(element, name, value) {
  if (value) element.setAttribute(name, value);
  else element.removeAttribute(name);
}
function put(element, key, value) {
  if (key.startsWith("--")) element.style.setProperty(key, value);
  else element.style[key] = value;
}
function paintShape(element, props) {
  for (const [key, attr] of Object.entries(SVG_ATTRS)) {
    const value = props[key];
    if (value === void 0 || value === null) element.removeAttribute(attr);
    else element.setAttribute(attr, String(value));
  }
  setEnumAttr(element, "fill-rule", props.fillRule, FILL_RULES);
  setEnumAttr(element, "stroke-linecap", props.strokeLinecap, LINE_CAPS);
  setEnumAttr(element, "stroke-linejoin", props.strokeLinejoin, LINE_JOINS);
  setBrushAttr(element, "fill", props.fill);
  setBrushAttr(element, "stroke", props.stroke);
}
function setEnumAttr(element, attr, value, table) {
  if (value === void 0 || value === null) element.removeAttribute(attr);
  else element.setAttribute(attr, table[value] ?? table[0]);
}
function setBrushAttr(element, attr, brush) {
  if (!brush) element.removeAttribute(attr);
  else if (brush.type === 2) element.setAttribute(attr, "currentColor");
  else if (brush.type === 0 && brush.payload === 0) element.setAttribute(attr, "none");
  else if (brush.type === 0) element.setAttribute(attr, color(brush.payload));
}

// ../link/packages/blood-native/web/browser.ts
var ANNOUNCED_MS = 1e4;
var question = 0;
var builtIn = {
  "http.fetch"([url, options], answer) {
    const abort = new AbortController();
    fetch(url, { ...options, signal: abort.signal }).then(async (response) => answer(response.ok, response.status, await response.text())).catch((error) => answer(false, 0, text(error)));
    return () => abort.abort();
  },
  "storage.load": loadSaved((name) => localStorage.getItem(`blood-native:${name}`)),
  "storage.set"([name, value]) {
    localStorage.setItem(`blood-native:${name}`, value);
  },
  "storage.remove"([name]) {
    localStorage.removeItem(`blood-native:${name}`);
  },
  "storage.get"([name], answer) {
    const value = localStorage.getItem(`blood-native:${name}`);
    setTimeout(() => answer(value !== null, value === null ? 404 : 200, value ?? ""), 0);
  },
  "console.log"([line]) {
    console.log(line);
  },
  "blood-native:screen-reader.announce"([words]) {
    const line = document.createElement("p");
    line.textContent = words;
    const region = Array.from(document.querySelectorAll("dialog[open] .bn-live")).pop() ?? document.getElementById("announced");
    region.append(line);
    setTimeout(() => line.remove(), ANNOUNCED_MS);
  },
  "statusbar.style"([style]) {
    document.getElementById("phone").dataset.bar = style;
  },
  "haptics.play"() {
    navigator.vibrate?.(10);
  },
  "linking.openURL"([url], answer) {
    open(url, "_blank", "noopener");
    answer(true, 200, "");
  },
  "share.text"([message], answer) {
    const done = navigator.share ? navigator.share({ text: message }) : navigator.clipboard.writeText(message);
    done.then(
      () => answer(true, 200, ""),
      (error) => answer(false, error?.name === "AbortError" ? 200 : 0, text(error))
    );
  },
  "clipboard.copy"([value]) {
    void navigator.clipboard.writeText(value);
  },
  "alert.ask"([title, message, given], answer) {
    const choices = given.length > 0 ? given : [["OK", "cancel"]];
    const box = document.createElement("dialog");
    box.className = "bn-ask";
    const id = `bn-ask-${++question}`;
    const heading = document.createElement("b");
    heading.id = `${id}-title`;
    heading.textContent = title;
    box.setAttribute("aria-labelledby", heading.id);
    box.append(heading);
    if (message) {
      const body = document.createElement("p");
      body.id = `${id}-message`;
      body.textContent = message;
      box.setAttribute("aria-describedby", body.id);
      box.append(body);
    }
    const pick = (index) => {
      removeEventListener("keydown", key, true);
      box.remove();
      answer(true, index, choices[index][0]);
    };
    const leave = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const index = choices.findIndex(([, style]) => style === "cancel");
      if (index >= 0) pick(index);
    };
    const key = (event) => {
      if (event.key === "Escape") leave(event);
    };
    choices.forEach(([label, style], index) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.className = `bn-${style}`;
      button.onclick = () => pick(index);
      box.append(button);
    });
    const live = document.createElement("div");
    live.className = "bn-live";
    live.setAttribute("aria-live", "polite");
    box.append(live);
    box.addEventListener("cancel", leave);
    addEventListener("keydown", key, true);
    document.getElementById("app").append(box);
    box.showModal();
  }
};
function follow(target, type, run) {
  target.addEventListener(type, run);
  return { remove: () => target.removeEventListener(type, run) };
}
var events = {
  app: {
    addListener: (_, run) => follow(document, "visibilitychange", () => run(document.hidden ? "background" : "active"))
  },
  linking: {
    addListener(_, run, first) {
      const read2 = () => {
        if (location.hash.startsWith("#/")) run(`web://${location.hash.slice(2)}`);
      };
      if (first) read2();
      return follow(window, "hashchange", read2);
    }
  }
};
var services = new Modules({
  name: "the browser preview",
  builtIn: (module, method) => builtIn[`${module}.${method}`],
  find: (module) => events[module]
});
function textSize(scale) {
  const { dataset, style } = document.documentElement;
  dataset.text = String(scale);
  style.setProperty("--text", String(scale));
  dispatchEvent(new Event("blood-native:text"));
}
var Browser = class {
  constructor(root2, top, bottom, pictures2) {
    this.root = root2;
    this.pictures = pictures2;
    this.insets = { top, right: 0, bottom, left: 0 };
  }
  root;
  pictures;
  android = false;
  insets;
  leave = [];
  dark = matchMedia("(prefers-color-scheme: dark)");
  calm = matchMedia("(prefers-reduced-motion: reduce)");
  measured(event) {
    this.insets = event.insets;
  }
  write(input) {
    const theme = document.documentElement.dataset.theme;
    input.word(2);
    input.num(this.root.offsetWidth);
    input.num(this.root.offsetHeight);
    input.num(devicePixelRatio);
    input.num(Number(document.documentElement.dataset.text ?? 1));
    input.word(theme ? theme === "dark" ? 1 : 0 : this.dark.matches ? 1 : 0);
    input.num(this.insets.top);
    input.num(this.insets.right);
    input.num(this.insets.bottom);
    input.num(this.insets.left);
    input.num(0);
    input.word(this.calm.matches ? 1 : 0);
    input.word(0);
    input.word(getComputedStyle(this.root).direction === "rtl" ? 1 : 0);
  }
  watch(changed) {
    const follow2 = (target, type) => {
      target.addEventListener(type, changed);
      this.leave.push(() => target.removeEventListener(type, changed));
    };
    follow2(this.dark, "change");
    follow2(this.calm, "change");
    follow2(window, "resize");
    follow2(window, "blood-native:theme");
    follow2(window, "blood-native:text");
    const turned = new MutationObserver(changed);
    turned.observe(document.documentElement, { attributeFilter: ["dir"] });
    this.leave.push(() => turned.disconnect());
  }
  unwatch() {
    for (const leave of this.leave) leave();
    this.leave = [];
  }
  asset(name) {
    return pictureSources(name, this.pictures);
  }
  view(name) {
    return { view: BOX + name };
  }
  object() {
    return null;
  }
  onBack(run) {
    const key = (event) => {
      if (event.key === "Escape" && !composing(event)) run();
    };
    addEventListener("keydown", key);
    return { remove: () => removeEventListener("keydown", key) };
  }
  call(module, method, json, answer) {
    return services.call(module, method, json, answer);
  }
  listen(module, event, json, answer) {
    return services.listen(module, event, json, answer);
  }
};

// ../link/packages/blood-native/web/index.ts
var root = document.getElementById("app");
var read = (name) => Number(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
var version = document.documentElement.dataset.version;
var pictures = JSON.parse(document.getElementById("pictures").textContent);
var shape = { top: read("--inset-top"), bottom: read("--inset-bottom") };
var pictureVersion = document.documentElement.dataset.pictureVersion;
var fabric = new DomFabric(root, shape, pictureVersion === void 0 ? void 0 : { files: pictures, version: Number(pictureVersion) });
globalThis.nativeFabricUIManager = fabric;
var host = null;
var engine = null;
var limit = 0;
var revision = 0;
var reload = new ReloadState();
var generation = 0;
function profile(steps = 120) {
  limit = checkedLimit(steps);
  host?.profile(limit);
  generation++;
}
function history() {
  return host?.history() ?? [];
}
function stats() {
  return host && engine ? { ...host.stats, engine: engine.kind, reload: reload.outcome } : void 0;
}
function fail(error) {
  console.error(error);
  problem("Your app stopped", error.message);
}
function problem(title, message) {
  const box = document.getElementById("problem");
  box.hidden = false;
  box.querySelector("b").textContent = title;
  box.querySelector("pre").textContent = message;
}
async function start() {
  const request = ++revision;
  try {
    const response = await fetch(`app.wasm?${version ?? Date.now()}`);
    if (!response.ok) {
      const message = await response.text();
      if (request === revision) problem("Your Blood code does not compile", message);
      return;
    }
    const module = await WebAssembly.compile(await response.arrayBuffer());
    if (request !== revision) return;
    const create = () => {
      const instance = new WebAssembly.Instance(module, { env: {} });
      return new CompiledEngine(instance.exports, "wasm");
    };
    const prepared = create();
    const attempt = new ReloadState();
    if (engine) attempt.capture(engine);
    const replacement = attempt.open(create, prepared);
    host?.stop();
    reload = attempt;
    generation++;
    host = null;
    engine = replacement;
    document.getElementById("problem").hidden = true;
    host = new Host(1, engine, new Browser(root, shape.top, shape.bottom, pictures), fail);
    host.profile(limit);
    host.start();
  } catch (error) {
    if (request === revision) fail(error);
  }
}
Object.assign(globalThis, {
  bloodNative: {
    get stats() {
      return stats();
    },
    profile,
    history,
    theme(name) {
      document.documentElement.dataset.theme = name;
      dispatchEvent(new Event("blood-native:theme"));
    }
  }
});
start();
if (document.documentElement.dataset.live !== void 0) {
  if (new URLSearchParams(location.search).has("inspect")) inspect(history, profile, () => generation, textSize);
  const events2 = new EventSource("events");
  events2.onmessage = () => void start();
  events2.addEventListener("pictures", (event) => {
    const { files, version: version2 } = JSON.parse(event.data);
    fabric.refreshPictures(files, version2);
    pictures.splice(0, pictures.length, ...files);
  });
}
export {
  services
};
