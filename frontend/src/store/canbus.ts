import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { CanFrame, DbcMessage, BusStats, DbcChangeSummary, FrameDecodeDiff, SignalDiff } from '../types';
import { parseDbc, decodeCanFrame, DEFAULT_DBC_CONTENT } from '../utils/dbc-parser';

let frameIdCounter = 0;

export const useCanBusStore = defineStore('canbus', () => {
  const frames = ref<CanFrame[]>([]);
  const signals = ref<Map<string, { name: string; data: { time: number; value: number }[] }>>(new Map());
  const dbcMessages = ref<Map<number, DbcMessage>>(new Map());
  const dbcName = ref<string>('默认定义');
  const filterId = ref('');
  const filterText = ref('');
  const isCapturing = ref(false);
  const pollInterval = ref<number | null>(null);
  const lastChangeSummary = ref<DbcChangeSummary | null>(null);
  const changedFrameIds = ref<Set<string>>(new Set());

  const busStats = ref<BusStats>({
    totalFrames: 0,
    rxCount: 0,
    txCount: 0,
    errorCount: 0,
    busLoad: 0,
    lastUpdate: Date.now()
  });

  const filteredFrames = computed(() => {
    let result = frames.value;

    if (filterId.value.trim()) {
      const idFilter = filterId.value.trim().toLowerCase().replace(/^0x/, '');
      result = result.filter(f =>
        f.arbitrationId.toString(16).toLowerCase().includes(idFilter)
      );
    }

    if (filterText.value.trim()) {
      const textFilter = filterText.value.trim().toLowerCase();
      result = result.filter(f => {
        if (f.arbitrationId.toString(16).toLowerCase().includes(textFilter)) return true;
        if (f.data.toLowerCase().includes(textFilter)) return true;
        for (const key of Object.keys(f.decoded)) {
          if (key.toLowerCase().includes(textFilter)) return true;
        }
        return false;
      });
    }

    return result;
  });

  const busLoadPercent = computed(() => {
    return busStats.value.busLoad.toFixed(1);
  });

  function addFrame(frame: CanFrame) {
    frames.value.push(frame);
    if (frames.value.length > 500) {
      frames.value = frames.value.slice(-500);
    }

    busStats.value.totalFrames++;
    if (frame.direction === 'RX') busStats.value.rxCount++;
    else busStats.value.txCount++;
    busStats.value.lastUpdate = Date.now();

    // Update signal history
    const msgDef = dbcMessages.value.get(frame.arbitrationId);
    if (msgDef) {
      const decoded = decodeCanFrame(frame, msgDef);
      frame.decoded = decoded;
      for (const [name, value] of Object.entries(decoded)) {
        if (!signals.value.has(name)) {
          signals.value.set(name, { name, data: [] });
        }
        const sig = signals.value.get(name)!;
        sig.data.push({ time: frame.timestamp, value });
        if (sig.data.length > 100) {
          sig.data = sig.data.slice(-100);
        }
      }
    }

    // Simulate bus load (random 15-45%)
    busStats.value.busLoad = 15 + Math.random() * 30;
  }

  function clearFrames() {
    frames.value = [];
    signals.value = new Map();
    busStats.value = {
      totalFrames: 0,
      rxCount: 0,
      txCount: 0,
      errorCount: 0,
      busLoad: 0,
      lastUpdate: Date.now()
    };
    frameIdCounter = 0;
  }

  function loadMockDbc(): DbcChangeSummary | null {
    return parseAndLoadDbc(DEFAULT_DBC_CONTENT, '默认定义');
  }

  function clearChangedHighlight() {
    changedFrameIds.value = new Set();
  }

  function computeSignalDiffs(
    oldDecoded: Record<string, number>,
    newDecoded: Record<string, number>
  ): SignalDiff[] {
    const diffs: SignalDiff[] = [];
    const allKeys = new Set([...Object.keys(oldDecoded), ...Object.keys(newDecoded)]);
    for (const key of allKeys) {
      const oldVal = oldDecoded[key];
      const newVal = newDecoded[key];
      if (oldVal !== newVal) {
        diffs.push({ name: key, oldValue: oldVal, newValue: newVal });
      }
    }
    return diffs;
  }

  function redecodeAllFrames(
    oldDbcMessages: Map<number, DbcMessage>,
    oldDbcName: string
  ): DbcChangeSummary | null {
    const snapshot = frames.value.map(f => ({ id: f.id, arbitrationId: f.arbitrationId, decoded: { ...f.decoded } }));
    const oldSignalNames = new Set<string>();
    const oldMsgIds = new Set(oldDbcMessages.keys());
    for (const msg of oldDbcMessages.values()) {
      for (const sig of msg.signals) oldSignalNames.add(sig.name);
    }

    signals.value = new Map();
    for (const frame of frames.value) {
      const msgDef = dbcMessages.value.get(frame.arbitrationId);
      if (msgDef) {
        const decoded = decodeCanFrame(frame, msgDef);
        frame.decoded = decoded;
        for (const [name, value] of Object.entries(decoded)) {
          if (!signals.value.has(name)) {
            signals.value.set(name, { name, data: [] });
          }
          const sig = signals.value.get(name)!;
          sig.data.push({ time: frame.timestamp, value });
          if (sig.data.length > 100) {
            sig.data = sig.data.slice(-100);
          }
        }
      } else {
        frame.decoded = {};
      }
    }

    const newSignalNames = new Set<string>();
    const newMsgIds = new Set(dbcMessages.value.keys());
    for (const msg of dbcMessages.values()) {
      for (const sig of msg.signals) newSignalNames.add(sig.name);
    }

    const frameDiffs: FrameDecodeDiff[] = [];
    let newlyDecodedCount = 0;
    let noLongerDecodedCount = 0;
    let modifiedCount = 0;
    let unchangedCount = 0;
    const newChangedIds = new Set<string>();

    for (const snap of snapshot) {
      const frame = frames.value.find(f => f.id === snap.id);
      if (!frame) continue;
      const signalDiffs = computeSignalDiffs(snap.decoded, frame.decoded);
      const hadDef = oldMsgIds.has(snap.arbitrationId);
      const hasDef = newMsgIds.has(snap.arbitrationId);
      let changeType: FrameDecodeDiff['changeType'] = 'unchanged';

      if (!hadDef && hasDef) {
        changeType = 'added';
        newlyDecodedCount++;
      } else if (hadDef && !hasDef) {
        changeType = 'removed';
        noLongerDecodedCount++;
      } else if (signalDiffs.length > 0) {
        changeType = 'modified';
        modifiedCount++;
      } else {
        unchangedCount++;
      }

      if (changeType !== 'unchanged') {
        newChangedIds.add(frame.id);
        frameDiffs.push({
          frameId: frame.id,
          arbitrationId: frame.arbitrationId,
          oldDecoded: snap.decoded,
          newDecoded: frame.decoded,
          signalDiffs,
          changeType
        });
      } else {
        frameDiffs.push({
          frameId: frame.id,
          arbitrationId: frame.arbitrationId,
          oldDecoded: snap.decoded,
          newDecoded: frame.decoded,
          signalDiffs: [],
          changeType
        });
      }
    }

    changedFrameIds.value = newChangedIds;

    const newMessages: { id: number; name: string; signalCount: number }[] = [];
    for (const [id, msg] of dbcMessages.value.entries()) {
      if (!oldMsgIds.has(id)) newMessages.push({ id, name: msg.name, signalCount: msg.signals.length });
    }
    const removedMessages: { id: number; name: string; signalCount: number }[] = [];
    for (const [id, msg] of oldDbcMessages.entries()) {
      if (!newMsgIds.has(id)) removedMessages.push({ id, name: msg.name, signalCount: msg.signals.length });
    }

    const summary: DbcChangeSummary = {
      previousDbcName: oldDbcName,
      newDbcName: dbcName.value,
      previousMessageCount: oldDbcMessages.size,
      newMessageCount: dbcMessages.value.size,
      previousSignalCount: oldSignalNames.size,
      newSignalCount: newSignalNames.size,
      totalFrames: frames.value.length,
      changedFrameCount: newlyDecodedCount + noLongerDecodedCount + modifiedCount,
      newlyDecodedCount,
      noLongerDecodedCount,
      modifiedCount,
      unchangedCount,
      frameDiffs,
      newMessages,
      removedMessages,
      newSignalNames: [...newSignalNames].filter(n => !oldSignalNames.has(n)),
      removedSignalNames: [...oldSignalNames].filter(n => !newSignalNames.has(n)),
      timestamp: Date.now()
    };

    lastChangeSummary.value = summary;
    return summary;
  }

  function parseAndLoadDbc(text: string, name?: string): DbcChangeSummary | null {
    const oldDbcMessages = new Map(dbcMessages.value);
    const oldDbcName = dbcName.value;
    const parsed = parseDbc(text);
    dbcMessages.value = parsed;
    if (name) {
      dbcName.value = name;
    }
    return redecodeAllFrames(oldDbcMessages, oldDbcName);
  }

  function generateMockFrame(): CanFrame {
    const messageIds = Array.from(dbcMessages.value.keys());
    const arbId = messageIds.length > 0
      ? messageIds[Math.floor(Math.random() * messageIds.length)]
      : 0x7DF;

    const msgDef = dbcMessages.value.get(arbId);

    // Generate realistic OBD-II values
    const rpm = Math.floor(800 + Math.random() * 5200);
    const speed = Math.floor(Math.random() * 120);
    const temp = Math.floor(70 + Math.random() * 35);
    const throttle = Math.floor(Math.random() * 100);
    const load = Math.floor(Math.random() * 100);

    // Encode values into bytes (simplified encoding for display)
    const rpmRaw = Math.round(rpm / 0.25);
    const rpmLow = rpmRaw & 0xFF;
    const rpmHigh = (rpmRaw >> 8) & 0xFF;
    const speedByte = speed & 0xFF;
    const tempByte = (temp + 40) & 0xFF;
    const throttleByte = Math.round(throttle / 0.392) & 0xFF;
    const loadByte = Math.round(load / 0.392) & 0xFF;

    const dataBytes = [rpmLow, rpmHigh, speedByte, tempByte, throttleByte, loadByte, 0x00, 0x00];
    const dataHex = dataBytes.map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

    const frame: CanFrame = {
      id: `frame-${++frameIdCounter}`,
      timestamp: Date.now(),
      arbitrationId: arbId,
      dlc: 8,
      data: dataHex,
      decoded: {},
      direction: Math.random() > 0.3 ? 'RX' : 'TX'
    };

    if (msgDef) {
      frame.decoded = {
        EngineRPM: rpm,
        VehicleSpeed: speed,
        CoolantTemp: temp,
        ThrottlePosition: throttle,
        EngineLoad: load
      };
    }

    return frame;
  }

  function startCapture() {
    if (isCapturing.value) return;
    isCapturing.value = true;

    // Load mock DBC if not loaded
    if (dbcMessages.value.size === 0) {
      loadMockDbc();
    }

    pollInterval.value = window.setInterval(() => {
      const frame = generateMockFrame();
      addFrame(frame);
    }, 200);
  }

  function stopCapture() {
    isCapturing.value = false;
    if (pollInterval.value !== null) {
      clearInterval(pollInterval.value);
      pollInterval.value = null;
    }
  }

  function decodeFrame(frame: CanFrame): Record<string, number> {
    const msgDef = dbcMessages.value.get(frame.arbitrationId);
    if (!msgDef) return {};
    return decodeCanFrame(frame, msgDef);
  }

  function exportFrames(): string {
    const header = 'Timestamp,Direction,CAN_ID,DLC,Data,Decoded\n';
    const rows = frames.value.map(f => {
      const decodedStr = Object.entries(f.decoded)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
      return `${f.timestamp},${f.direction},0x${f.arbitrationId.toString(16).toUpperCase()},${f.dlc},"${f.data}","${decodedStr}"`;
    }).join('\n');
    return header + rows;
  }

  return {
    frames,
    signals,
    dbcMessages,
    dbcName,
    filterId,
    filterText,
    busStats,
    isCapturing,
    lastChangeSummary,
    changedFrameIds,
    filteredFrames,
    busLoadPercent,
    addFrame,
    clearFrames,
    loadMockDbc,
    parseAndLoadDbc,
    startCapture,
    stopCapture,
    decodeFrame,
    exportFrames,
    clearChangedHighlight
  };
});
