/**
 * Playground entry point (0.9.0 / Unity 6.7 LTS).
 *
 * Doubles as the public online demo. Panel size is deliberately independent of
 * the window because USS percentages and stretch resolve against the panel, and
 * display scaling uses CSS transform via `fitPanel()` so DOM coordinates stay
 * true to Yoga's output.
 */

import {
  NODE_ATTRIBUTE,
  PART_OWNER_ATTRIBUTE,
  loadLayoutEngine,
  parse,
  render,
  serialize,
} from '../src/index';
import type { NodeId, RenderResult, Theme, UxmlDocument, Warning } from '../src/index';
import { EXAMPLES, resolveAsset, resolveExampleFont, resolveExampleImport } from './examples';
import type { ExampleCategory } from './examples';
import { fitPanel } from './fit';
import { countReached, followItem, groupWarnings, indexRenderedTree, inspectElement, selectorFor } from './inspect';
import type { TreeItem } from './inspect';
import { decodeState, encodeState } from './state';
import { describeWarning } from './warnings';

const uxmlEl = document.getElementById('uxml') as HTMLTextAreaElement;
const ussEl = document.getElementById('uss') as HTMLTextAreaElement;
const fileContentEl = document.getElementById('file-content') as HTMLTextAreaElement;
const activeFileLabelEl = document.getElementById('active-file-label') as HTMLElement;
const activeFileNoteEl = document.getElementById('active-file-note') as HTMLElement;
const splitEditorsEl = document.getElementById('split-editors') as HTMLElement;
const singleEditorEl = document.getElementById('single-editor') as HTMLElement;
const modeSplitBtn = document.getElementById('mode-split') as HTMLButtonElement;
const modeFilesBtn = document.getElementById('mode-files') as HTMLButtonElement;
const fileTabsEl = document.getElementById('file-tabs') as HTMLElement;
const addFileBtn = document.getElementById('add-file') as HTMLButtonElement;
const rtBadgeEl = document.getElementById('rt-badge') as HTMLElement;

const panelEl = document.getElementById('panel') as HTMLElement;
const scalerEl = document.getElementById('scaler') as HTMLElement;
const viewportEl = document.getElementById('viewport') as HTMLElement;
const hoverBoxEl = document.getElementById('hover-box') as HTMLElement;
const hoverTagEl = document.getElementById('hover-tag') as HTMLElement;
const selectBoxEl = document.getElementById('select-box') as HTMLElement;
const selectTagEl = document.getElementById('select-tag') as HTMLElement;

const warnEl = document.getElementById('warnings') as HTMLElement;
const inspectorPaneEl = document.getElementById('inspector-pane') as HTMLElement;
const treeListEl = document.getElementById('tree-list') as HTMLElement;
const inspectorDetailEl = document.getElementById('inspector-detail') as HTMLElement;
const dockDiagBtn = document.getElementById('dock-diag') as HTMLButtonElement;
const dockInspectorBtn = document.getElementById('dock-inspector') as HTMLButtonElement;
const diagCountEl = document.getElementById('diag-count') as HTMLElement;
const treeCountEl = document.getElementById('tree-count') as HTMLElement;
const diagFiltersEl = document.getElementById('diag-filters') as HTMLElement;

const metaEl = document.getElementById('meta') as HTMLElement;
const presetEl = document.getElementById('preset') as HTMLSelectElement;
const themeRuntimeBtn = document.getElementById('theme-runtime') as HTMLButtonElement;
const themeEditorBtn = document.getElementById('theme-editor') as HTMLButtonElement;
const sizePresetEl = document.getElementById('size-preset') as HTMLSelectElement;
const widthEl = document.getElementById('panel-w') as HTMLInputElement;
const heightEl = document.getElementById('panel-h') as HTMLInputElement;
const zoomEl = document.getElementById('zoom') as HTMLSelectElement;
const swapEl = document.getElementById('swap') as HTMLButtonElement;
const shareEl = document.getElementById('share') as HTMLButtonElement;
const stateTargetEl = document.getElementById('state-target') as HTMLElement;
const statesClearBtn = document.getElementById('states-clear') as HTMLButtonElement;
const stateChipEls = [...document.querySelectorAll<HTMLButtonElement>('.state-chip')];

const SIZE_PRESETS: Array<{ label: string; width: number; height: number }> = [
  { label: '1920 x 1080', width: 1920, height: 1080 },
  { label: '1280 x 720', width: 1280, height: 720 },
  { label: '1024 x 768', width: 1024, height: 768 },
  { label: '800 x 600', width: 800, height: 600 },
  { label: '640 x 360', width: 640, height: 360 },
  { label: '400 x 300 (golden)', width: 400, height: 300 },
  { label: '390 x 844 (phone)', width: 390, height: 844 },
];

const ENTRY_UXML = 'Entry.uxml';
const ENTRY_USS = 'Entry.uss';

let panel = { width: 800, height: 600 };
let theme: Theme = 'runtime';
let activeFiles: Record<string, string> | undefined;
let forcedStates: Record<string, string[]> = {};
let globalStates = new Set<string>();

let editorMode: 'split' | 'files' = 'split';
let activeFileKey = ENTRY_UXML;
let dockTab: 'diagnostics' | 'inspector' = 'diagnostics';
let warningFilter: 'all' | 'issues' | 'differences' | 'notes' = 'all';

let lastDoc: UxmlDocument | null = null;
let result: RenderResult | null = null;
let treeItems: TreeItem[] = [];
/** The text that the spans of `treeItems` point into: the entry, then each template in use. */
let treeSource = '';
let hoverId: NodeId | null = null;
let selectedId: NodeId | null = null;
let currentScale = 1;
let lastWarnings: Warning[] = [];

function fmt(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function findItem(id: NodeId | null): TreeItem | undefined {
  if (id === null) return undefined;
  return treeItems.find((item) => item.id === id);
}

function renderOverlay(boxEl: HTMLElement, tagEl: HTMLElement, id: NodeId | null): void {
  const item = findItem(id);
  if (!item) {
    boxEl.classList.add('hidden');
    return;
  }
  const b = item.box;
  boxEl.style.left = `${b.left * currentScale}px`;
  boxEl.style.top = `${b.top * currentScale}px`;
  boxEl.style.width = `${Math.max(2, b.width * currentScale)}px`;
  boxEl.style.height = `${Math.max(2, b.height * currentScale)}px`;
  tagEl.textContent = `${item.label} · ${fmt(b.left)},${fmt(b.top)} · ${fmt(b.width)}×${fmt(b.height)}`;
  tagEl.style.top = b.top * currentScale < 24 ? '2px' : '-21px';
  boxEl.classList.remove('hidden');
}

function syncThemeButtons(): void {
  themeRuntimeBtn.setAttribute('aria-pressed', String(theme === 'runtime'));
  themeEditorBtn.setAttribute('aria-pressed', String(theme === 'editor'));
}

function syncStateControls(): void {
  const selected = findItem(selectedId);
  const selKey = selected ? selectorFor(selected) : null;
  const reached = selected ? countReached(treeItems, selected) : 0;
  stateTargetEl.textContent = selKey
    ? `target: ${selKey}${reached > 1 ? ` (${reached} elements)` : ''}`
    : 'target: all elements';
  const active = selKey ? new Set(forcedStates[selKey] ?? []) : globalStates;
  for (const chip of stateChipEls) {
    const s = chip.dataset.state ?? '';
    chip.setAttribute('aria-pressed', String(active.has(s)));
  }
}

function renderFileTabs(): void {
  fileTabsEl.replaceChildren();
  const keys = [ENTRY_UXML, ENTRY_USS, ...Object.keys(activeFiles ?? {})];
  for (const key of keys) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'file-tab';
    btn.textContent = key.split('/').pop() ?? key;
    btn.title = key;
    btn.setAttribute('aria-selected', String(editorMode === 'files' && activeFileKey === key));
    btn.addEventListener('click', () => {
      activeFileKey = key;
      setEditorMode('files');
    });
    fileTabsEl.appendChild(btn);
  }
}

function loadActiveFileEditor(): void {
  activeFileLabelEl.textContent = activeFileKey;
  if (activeFileKey === ENTRY_UXML) {
    fileContentEl.value = uxmlEl.value;
    fileContentEl.readOnly = false;
    activeFileNoteEl.textContent = '';
  } else if (activeFileKey === ENTRY_USS) {
    fileContentEl.value = ussEl.value;
    fileContentEl.readOnly = false;
    activeFileNoteEl.textContent = '';
  } else {
    const text = activeFiles?.[activeFileKey] ?? '';
    fileContentEl.value = text;
    const isAsset = activeFileKey.endsWith('.asset');
    fileContentEl.readOnly = isAsset;
    activeFileNoteEl.textContent = isAsset ? 'read-only Unity fixture' : 'virtual file (live)';
  }
}

function setEditorMode(mode: 'split' | 'files'): void {
  editorMode = mode;
  modeSplitBtn.setAttribute('aria-pressed', String(mode === 'split'));
  modeFilesBtn.setAttribute('aria-pressed', String(mode === 'files'));
  splitEditorsEl.classList.toggle('hidden', mode !== 'split');
  singleEditorEl.classList.toggle('hidden', mode !== 'files');
  if (mode === 'files') loadActiveFileEditor();
  renderFileTabs();
}

function setDockTab(tab: 'diagnostics' | 'inspector'): void {
  dockTab = tab;
  dockDiagBtn.setAttribute('aria-selected', String(tab === 'diagnostics'));
  dockInspectorBtn.setAttribute('aria-selected', String(tab === 'inspector'));
  warnEl.classList.toggle('hidden', tab !== 'diagnostics');
  diagFiltersEl.classList.toggle('hidden', tab !== 'diagnostics');
  inspectorPaneEl.classList.toggle('hidden', tab !== 'inspector');
}

function jumpToSpan(inKind: 'uxml' | 'uss', start: number, end: number): void {
  const target = inKind === 'uxml' ? uxmlEl : ussEl;
  if (editorMode === 'files') {
    activeFileKey = inKind === 'uxml' ? ENTRY_UXML : ENTRY_USS;
    loadActiveFileEditor();
    renderFileTabs();
    fileContentEl.focus();
    fileContentEl.setSelectionRange(start, Math.max(start, end));
    return;
  }
  target.focus();
  target.setSelectionRange(start, Math.max(start, end));
}

function showWarnings(warnings: readonly Warning[]): void {
  lastWarnings = [...warnings];
  const grouped = groupWarnings(warnings);
  diagCountEl.textContent = String(warnings.length);
  diagCountEl.className = 'count' + (
    grouped.issues.length > 0 ? ' err' : grouped.differences.length > 0 ? ' warn' : ''
  );

  warnEl.replaceChildren();
  const visible = warningFilter === 'all'
    ? [...grouped.issues, ...grouped.differences, ...grouped.notes]
    : grouped[warningFilter];

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-msg';
    empty.textContent = warnings.length === 0
      ? 'No diagnostics for this render.'
      : 'No diagnostics match this filter.';
    warnEl.appendChild(empty);
    return;
  }

  for (const entry of visible) {
    const warning = entry.warning;
    const view = describeWarning(warning);
    const line = document.createElement('div');
    line.className = 'warning-row';
    const badge = document.createElement('span');
    badge.className = `badge badge-${view.badge}`;
    badge.textContent = view.badge;
    const content = document.createElement('div');
    const message = document.createElement('span');
    message.textContent = view.message;
    content.appendChild(message);
    if (view.details.length > 0) {
      const details = document.createElement('ul');
      details.className = 'warning-details';
      for (const detail of view.details) {
        const item = document.createElement('li');
        item.textContent = detail;
        details.appendChild(item);
      }
      content.appendChild(details);
    }
    line.append(badge, content);
    line.addEventListener('click', () => {
      const node = warning.node ?? warning.nodes?.[0];
      if (node !== undefined && node !== selectedId && findItem(node)) {
        selectNode(node, false);
      }
      if (warning.at?.in === 'uxml' && !warning.sourceDocument) {
        jumpToSpan('uxml', warning.at.span.start, warning.at.span.end);
      } else if (warning.at?.in === 'uss' && warning.at.sheet === 0 && !warning.sourceDocument) {
        jumpToSpan('uss', warning.at.span.start, warning.at.span.end);
      }
    });
    warnEl.appendChild(line);
  }
}

function renderTreeAndInspector(): void {
  treeCountEl.textContent = String(treeItems.length);
  treeListEl.replaceChildren();
  for (const item of treeItems) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tree-row';
    btn.style.paddingLeft = `${6 + item.depth * 11}px`;
    btn.setAttribute('aria-pressed', String(item.id === selectedId));
    const nameSpan = document.createElement('span');
    nameSpan.textContent = item.label;
    const metaSpan = document.createElement('span');
    metaSpan.className = 'tree-meta';
    metaSpan.textContent = `${fmt(item.box.width)}×${fmt(item.box.height)}`;
    btn.append(nameSpan, metaSpan);
    btn.addEventListener('click', () => selectNode(item.id, true));
    treeListEl.appendChild(btn);
  }

  inspectorDetailEl.replaceChildren();
  if (lastDoc === null || result === null || selectedId === null) {
    const msg = document.createElement('div');
    msg.className = 'empty-msg';
    msg.textContent = 'Select an element from the canvas or tree to inspect its Yoga box and style provenance.';
    inspectorDetailEl.appendChild(msg);
    return;
  }

  const info = inspectElement(lastDoc, result, selectedId, {
    theme,
    ...(globalStates.size === 0 ? {} : { activeStates: globalStates }),
    ...(Object.keys(forcedStates).length === 0 ? {} : { states: forcedStates }),
  });
  if (!info) return;

  const heading = document.createElement('div');
  heading.style.display = 'flex';
  heading.style.alignItems = 'center';
  heading.style.justifyContent = 'space-between';
  heading.style.gap = '8px';
  const title = document.createElement('strong');
  title.style.fontFamily = 'var(--mono)';
  title.textContent = `${info.type}${info.name ? `#${info.name}` : ''}${info.classes.length ? `.${info.classes.join('.')}` : ''}`;
  const srcTag = document.createElement('span');
  srcTag.className = 'tree-meta';
  srcTag.textContent = info.sourceDocument ?? ENTRY_UXML;
  heading.append(title, srcTag);
  inspectorDetailEl.appendChild(heading);

  const boxGrid = document.createElement('div');
  boxGrid.className = 'box-grid';
  for (const [k, v] of [['left', info.box.left], ['top', info.box.top], ['width', info.box.width], ['height', info.box.height]] as const) {
    const cell = document.createElement('div');
    cell.className = 'box-cell';
    const lbl = document.createElement('span');
    lbl.textContent = k;
    cell.append(lbl, `${fmt(v)}px`);
    boxGrid.appendChild(cell);
  }
  inspectorDetailEl.appendChild(boxGrid);

  if (info.styles.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-msg';
    empty.textContent = 'No computed overrides (all USS defaults).';
    inspectorDetailEl.appendChild(empty);
    return;
  }

  const table = document.createElement('table');
  table.className = 'style-table';
  const thead = document.createElement('thead');
  thead.innerHTML = '<tr><th>Property</th><th>Value</th><th>Origin</th></tr>';
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const row of info.styles) {
    const tr = document.createElement('tr');
    const tdProp = document.createElement('td');
    tdProp.textContent = row.property;
    const tdVal = document.createElement('td');
    tdVal.textContent = row.value;
    const tdOrigin = document.createElement('td');
    const tag = document.createElement('span');
    tag.className = `origin-tag origin-${row.originKind}`;
    tag.textContent = row.originLabel;
    tdOrigin.appendChild(tag);
    const overridden = row.candidates.filter((c) => !c.winner);
    if (overridden.length > 0) {
      const cand = document.createElement('div');
      cand.className = 'candidate-list';
      cand.textContent = `overridden: ${overridden.map((c) => c.value).join(', ')}`;
      tdOrigin.appendChild(cand);
    }
    tr.append(tdProp, tdVal, tdOrigin);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  inspectorDetailEl.appendChild(table);
}

function selectNode(id: NodeId | null, switchToInspector: boolean): void {
  selectedId = selectedId === id ? null : id;
  renderOverlay(selectBoxEl, selectTagEl, selectedId);
  syncStateControls();
  renderTreeAndInspector();
  if (selectedId !== null && switchToInspector) setDockTab('inspector');
  const item = findItem(selectedId);
  if (item && !item.sourceDocument && !item.derived && item.span.end > item.span.start) {
    jumpToSpan('uxml', item.span.start, item.span.end);
  }
}

function hitNode(event: PointerEvent): NodeId | null {
  for (const target of event.composedPath()) {
    if (target === panelEl) break;
    if (!(target instanceof Element)) continue;
    const raw = target.getAttribute(NODE_ATTRIBUTE) ?? target.getAttribute(PART_OWNER_ATTRIBUTE);
    if (raw === null) continue;
    const id = Number(raw) as NodeId;
    if (findItem(id)) return id;
  }
  return null;
}

/**
 * Display scale only. Applied with a transform so the laid-out geometry stays
 * at the real panel size — reading coordinates off the DOM still gives the
 * numbers Unity would produce.
 */
function applyScale(): void {
  const choice = zoomEl.value;
  const fitted = fitPanel(
    panel,
    viewportEl.getBoundingClientRect(),
    choice === 'fit' ? 'fit' : Number(choice),
  );
  currentScale = fitted.scale;
  scalerEl.style.width = `${fitted.width}px`;
  scalerEl.style.height = `${fitted.height}px`;
  scalerEl.style.overflow = 'visible';
  panelEl.style.transform = `scale(${fitted.scale})`;
  renderOverlay(hoverBoxEl, hoverTagEl, hoverId);
  renderOverlay(selectBoxEl, selectTagEl, selectedId);
  const drawn = result?.boxes.size ?? 0;
  metaEl.textContent =
    `${panel.width}×${panel.height} @ ${Math.round(fitted.scale * 100)}% · ${theme} · ` +
    `${drawn} element${drawn === 1 ? '' : 's'}`;
}

function update(): void {
  // Yoga nodes are WASM handles; skipping this leaks a tree per keystroke.
  result?.dispose();
  result = null;
  lastDoc = null;

  panelEl.style.width = `${panel.width}px`;
  panelEl.style.height = `${panel.height}px`;

  let roundTrip = '';
  try {
    const files = activeFiles;
    const doc = parse(
      uxmlEl.value,
      ussEl.value,
      files === undefined
        ? undefined
        : { resolveImport: (url, from) => resolveExampleImport(files, url, from) },
    );
    lastDoc = doc;
    result = render(doc, panelEl, {
      size: panel,
      theme,
      resolveAsset,
      resolveFont: (path) => resolveExampleFont(activeFiles, path),
      ...(globalStates.size === 0 ? {} : { activeStates: globalStates }),
      ...(Object.keys(forcedStates).length === 0 ? {} : { states: forcedStates }),
    });
    panelEl.dataset.theme = result.theme;
    const selected = findItem(selectedId);
    const before = { items: treeItems, text: treeSource };
    treeItems = indexRenderedTree(doc, result);
    treeSource = (result.document ?? doc).source;
    const after = { items: treeItems, text: treeSource };
    selectedId = selected ? followItem(selected, before, after)?.id ?? null : null;
    hoverId = null;

    showWarnings([...doc.warnings, ...result.warnings]);

    const out = serialize(doc);
    roundTrip =
      out.uxml === uxmlEl.value && out.uss === ussEl.value
        ? 'round-trip: exact'
        : 'round-trip: DIFFERS';
  } catch (error) {
    panelEl.replaceChildren();
    treeItems = [];
    showWarnings([
      { kind: 'malformed', message: error instanceof Error ? error.message : String(error) },
    ]);
  }

  applyScale();
  rtBadgeEl.textContent = roundTrip || 'round-trip: error';
  rtBadgeEl.classList.toggle('bad', roundTrip !== 'round-trip: exact');
  syncStateControls();
  renderTreeAndInspector();
}

let timer: number | undefined;
function schedule(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(update, 150);
}

function syncSizeInputs(): void {
  widthEl.value = String(panel.width);
  heightEl.value = String(panel.height);
  const match = SIZE_PRESETS.findIndex(
    (p) => p.width === panel.width && p.height === panel.height,
  );
  sizePresetEl.value = match < 0 ? 'custom' : String(match);
}

function setPanel(width: number, height: number): void {
  panel = {
    width: Math.max(1, Math.min(8192, Math.round(width))),
    height: Math.max(1, Math.min(8192, Math.round(height))),
  };
  syncSizeInputs();
  update();
}

// --- populate categorized examples dropdown ---------------------------------

const groups = new Map<ExampleCategory, HTMLOptGroupElement>();
for (const [index, example] of EXAMPLES.entries()) {
  const category: ExampleCategory = example.category ?? 'USS vs CSS & Diagnostics';
  let group = groups.get(category);
  if (!group) {
    group = document.createElement('optgroup');
    group.label = category;
    groups.set(category, group);
    presetEl.appendChild(group);
  }
  group.appendChild(new Option(example.name, String(index)));
}

sizePresetEl.add(new Option('custom', 'custom'));
for (const [index, preset] of SIZE_PRESETS.entries()) {
  sizePresetEl.add(new Option(preset.label, String(index)));
}

// --- wiring -----------------------------------------------------------------

presetEl.addEventListener('change', () => {
  const example = EXAMPLES[Number(presetEl.value)];
  if (example === undefined) return;
  uxmlEl.value = example.uxml;
  ussEl.value = example.uss;
  activeFiles = example.files ? { ...example.files } : undefined;
  forcedStates = example.defaultStates ? { ...example.defaultStates } : {};
  globalStates = new Set();
  selectedId = null;
  hoverId = null;
  theme = example.defaultTheme ?? 'runtime';
  syncThemeButtons();
  activeFileKey = ENTRY_UXML;
  renderFileTabs();
  if (editorMode === 'files') loadActiveFileEditor();
  if (example.panel !== undefined) setPanel(example.panel.width, example.panel.height);
  else update();
});

themeRuntimeBtn.addEventListener('click', () => {
  theme = 'runtime';
  syncThemeButtons();
  update();
});
themeEditorBtn.addEventListener('click', () => {
  theme = 'editor';
  syncThemeButtons();
  update();
});

for (const chip of stateChipEls) {
  chip.addEventListener('click', () => {
    const state = chip.dataset.state ?? '';
    const selected = findItem(selectedId);
    const selKey = selected ? selectorFor(selected) : null;
    if (selKey) {
      const next = new Set(forcedStates[selKey] ?? []);
      if (next.has(state)) next.delete(state);
      else next.add(state);
      if (next.size === 0) delete forcedStates[selKey];
      else forcedStates[selKey] = [...next];
    } else {
      if (globalStates.has(state)) globalStates.delete(state);
      else globalStates.add(state);
    }
    syncStateControls();
    update();
  });
}

statesClearBtn.addEventListener('click', () => {
  forcedStates = {};
  globalStates = new Set();
  syncStateControls();
  update();
});

sizePresetEl.addEventListener('change', () => {
  const preset = SIZE_PRESETS[Number(sizePresetEl.value)];
  if (preset !== undefined) setPanel(preset.width, preset.height);
});
for (const input of [widthEl, heightEl]) {
  input.addEventListener('change', () => setPanel(Number(widthEl.value), Number(heightEl.value)));
}
swapEl.addEventListener('click', () => setPanel(panel.height, panel.width));
zoomEl.addEventListener('change', applyScale);

uxmlEl.addEventListener('input', schedule);
ussEl.addEventListener('input', schedule);
fileContentEl.addEventListener('input', () => {
  if (fileContentEl.readOnly) return;
  if (activeFileKey === ENTRY_UXML) uxmlEl.value = fileContentEl.value;
  else if (activeFileKey === ENTRY_USS) ussEl.value = fileContentEl.value;
  else if (activeFiles) activeFiles[activeFileKey] = fileContentEl.value;
  schedule();
});

modeSplitBtn.addEventListener('click', () => setEditorMode('split'));
modeFilesBtn.addEventListener('click', () => setEditorMode('files'));
addFileBtn.addEventListener('click', () => {
  const name = window.prompt('New virtual file path (e.g. Parts/Badge.uxml or theme.uss):', 'Parts/NewPart.uxml')?.trim();
  if (!name) return;
  if (!/\.(uxml|uss)$/i.test(name)) {
    window.alert('File name must end with .uxml or .uss');
    return;
  }
  activeFiles ??= {};
  if (!(name in activeFiles)) {
    activeFiles[name] = /\.uss$/i.test(name)
      ? '/* virtual stylesheet */\n'
      : '<ui:UXML xmlns:ui="UnityEngine.UIElements">\n  <ui:Label text="Virtual template" />\n</ui:UXML>\n';
  }
  activeFileKey = name;
  setEditorMode('files');
  update();
});

dockDiagBtn.addEventListener('click', () => setDockTab('diagnostics'));
dockInspectorBtn.addEventListener('click', () => setDockTab('inspector'));
for (const btn of diagFiltersEl.querySelectorAll<HTMLButtonElement>('.filter-btn')) {
  btn.addEventListener('click', () => {
    warningFilter = (btn.dataset.group ?? 'all') as typeof warningFilter;
    for (const b of diagFiltersEl.querySelectorAll<HTMLButtonElement>('.filter-btn')) {
      b.setAttribute('aria-pressed', String(b === btn));
    }
    showWarnings(lastWarnings);
  });
}

panelEl.addEventListener('pointermove', (e) => {
  const id = hitNode(e);
  if (id === hoverId) return;
  hoverId = id;
  renderOverlay(hoverBoxEl, hoverTagEl, hoverId);
});
panelEl.addEventListener('pointerleave', () => {
  hoverId = null;
  renderOverlay(hoverBoxEl, hoverTagEl, null);
});
panelEl.addEventListener('click', (e) => {
  const id = hitNode(e);
  if (id !== null) selectNode(id, true);
});

new ResizeObserver(() => {
  if (zoomEl.value === 'fit') applyScale();
}).observe(viewportEl);

shareEl.addEventListener('click', () => {
  const url = new URL(window.location.href);
  url.hash = encodeState({
    uxml: uxmlEl.value,
    uss: ussEl.value,
    ...(activeFiles === undefined ? {} : { files: activeFiles }),
    w: panel.width,
    h: panel.height,
    theme,
    states: forcedStates,
    activeStates: [...globalStates],
  });
  history.replaceState(null, '', url.toString());
  void navigator.clipboard?.writeText(url.toString());
  const previous = shareEl.textContent;
  shareEl.textContent = 'Copied';
  window.setTimeout(() => {
    shareEl.textContent = previous;
  }, 1200);
});

// --- initial load -----------------------------------------------------------

const shared = window.location.hash.length > 1 ? decodeState(window.location.hash.slice(1)) : null;
if (shared !== null) {
  uxmlEl.value = shared.uxml;
  ussEl.value = shared.uss;
  activeFiles = shared.files ? { ...shared.files } : undefined;
  panel = { width: shared.w, height: shared.h };
  theme = shared.theme ?? 'runtime';
  forcedStates = shared.states ? { ...shared.states } : {};
  globalStates = new Set(shared.activeStates);
  presetEl.value = '';
} else {
  const first = EXAMPLES[0]!;
  uxmlEl.value = first.uxml;
  ussEl.value = first.uss;
  activeFiles = first.files ? { ...first.files } : undefined;
  theme = first.defaultTheme ?? 'runtime';
  forcedStates = first.defaultStates ? { ...first.defaultStates } : {};
  if (first.panel !== undefined) panel = first.panel;
}
syncThemeButtons();
syncSizeInputs();
renderFileTabs();

void loadLayoutEngine().then(update);
