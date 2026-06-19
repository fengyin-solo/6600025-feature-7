<script setup lang="ts">
import { ref, computed } from 'vue';
import { useCanBusStore } from '../store/canbus';
import type { FrameDecodeDiff } from '../types';

const store = useCanBusStore();
const selectedFrameId = ref<string | null>(null);

const selectedFrame = computed(() => {
  if (!selectedFrameId.value) return null;
  return store.frames.find(f => f.id === selectedFrameId.value) || null;
});

const frameDiffMap = computed<Map<string, FrameDecodeDiff>>(() => {
  const m = new Map<string, FrameDecodeDiff>();
  if (store.lastChangeSummary) {
    for (const d of store.lastChangeSummary.frameDiffs) {
      m.set(d.frameId, d);
    }
  }
  return m;
});

function getFrameDiff(frameId: string): FrameDecodeDiff | undefined {
  return frameDiffMap.value.get(frameId);
}

function getRowHighlightClass(frameId: string): string {
  if (store.changedFrameIds.has(frameId)) {
    const diff = getFrameDiff(frameId);
    switch (diff?.changeType) {
      case 'added': return 'bg-green-950/40 border-l-4 border-l-green-500';
      case 'removed': return 'bg-red-950/40 border-l-4 border-l-red-500';
      case 'modified': return 'bg-yellow-950/30 border-l-4 border-l-yellow-500';
    }
  }
  return '';
}

function getChangeTag(frameId: string): { text: string; cls: string } | null {
  const diff = getFrameDiff(frameId);
  if (!diff || diff.changeType === 'unchanged') return null;
  const map: Record<string, { text: string; cls: string }> = {
    added: { text: '+', cls: 'bg-green-600 text-white' },
    removed: { text: '−', cls: 'bg-red-600 text-white' },
    modified: { text: '~', cls: 'bg-yellow-600 text-gray-900' }
  };
  return map[diff.changeType];
}

function formatDiffValue(v?: number): string {
  if (v === undefined || v === null) return '—';
  return typeof v === 'number' ? v.toFixed(2) : String(v);
}

function selectFrame(id: string) {
  selectedFrameId.value = selectedFrameId.value === id ? null : id;
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('zh-CN', { hour12: false }) + '.' + d.getMilliseconds().toString().padStart(3, '0');
}

function formatHexId(id: number): string {
  return '0x' + id.toString(16).toUpperCase().padStart(3, '0');
}

function getSignalPercent(name: string, value: number): number {
  const ranges: Record<string, { min: number; max: number }> = {
    EngineRPM: { min: 0, max: 16383 },
    VehicleSpeed: { min: 0, max: 255 },
    CoolantTemp: { min: -40, max: 215 },
    ThrottlePosition: { min: 0, max: 100 },
    EngineLoad: { min: 0, max: 100 }
  };
  const range = ranges[name];
  if (!range) return 50;
  return Math.max(0, Math.min(100, ((value - range.min) / (range.max - range.min)) * 100));
}

function getSignalColor(name: string): string {
  const colors: Record<string, string> = {
    EngineRPM: 'bg-blue-500',
    VehicleSpeed: 'bg-green-500',
    CoolantTemp: 'bg-red-500',
    ThrottlePosition: 'bg-yellow-500',
    EngineLoad: 'bg-purple-500'
  };
  return colors[name] || 'bg-cyan-500';
}

function getSignalUnit(name: string): string {
  const units: Record<string, string> = {
    EngineRPM: 'rpm',
    VehicleSpeed: 'km/h',
    CoolantTemp: '°C',
    ThrottlePosition: '%',
    EngineLoad: '%'
  };
  return units[name] || '';
}
</script>

<template>
  <div class="flex flex-col h-full">
    <!-- Bus Stats Header -->
    <div class="flex items-center gap-4 px-4 py-2 bg-gray-800 border-b border-gray-700 text-sm">
      <div class="flex items-center gap-1">
        <span class="text-gray-400">总帧数:</span>
        <span class="text-cyan-400 font-mono font-bold">{{ store.busStats.totalFrames }}</span>
      </div>
      <div class="flex items-center gap-1">
        <span class="text-gray-400">RX:</span>
        <span class="text-green-400 font-mono font-bold">{{ store.busStats.rxCount }}</span>
      </div>
      <div class="flex items-center gap-1">
        <span class="text-gray-400">TX:</span>
        <span class="text-blue-400 font-mono font-bold">{{ store.busStats.txCount }}</span>
      </div>
      <div class="flex items-center gap-1">
        <span class="text-gray-400">总线负载:</span>
        <span class="text-yellow-400 font-mono font-bold">{{ store.busLoadPercent }}%</span>
      </div>
      <div v-if="store.changedFrameIds.size > 0" class="ml-auto flex items-center gap-2 text-xs">
        <span class="text-gray-500">变化帧高亮:</span>
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-900/40 text-green-400">
          <span class="w-1.5 h-1.5 rounded-full bg-green-400"></span>新增
        </span>
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-900/40 text-red-400">
          <span class="w-1.5 h-1.5 rounded-full bg-red-400"></span>移除
        </span>
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-400">
          <span class="w-1.5 h-1.5 rounded-full bg-yellow-400"></span>变化
        </span>
        <button
          @click="store.clearChangedHighlight()"
          class="ml-2 px-2 py-0.5 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded"
        >
          清除高亮 ({{ store.changedFrameIds.size }})
        </button>
      </div>
    </div>

    <!-- Search Input -->
    <div class="px-4 py-2 bg-gray-800 border-b border-gray-700">
      <input
        v-model="store.filterText"
        type="text"
        placeholder="搜索 CAN ID 或信号名称..."
        class="w-full px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500"
      />
    </div>

    <!-- Frame Table -->
    <div class="flex-1 overflow-auto">
      <table class="w-full text-sm font-mono">
        <thead class="sticky top-0 bg-gray-800 z-10">
          <tr class="text-gray-400 text-left">
            <th class="px-3 py-2 font-medium">时间戳</th>
            <th class="px-3 py-2 font-medium w-12">方向</th>
            <th class="px-3 py-2 font-medium w-20">CAN ID</th>
            <th class="px-3 py-2 font-medium w-10">DLC</th>
            <th class="px-3 py-2 font-medium">数据 (Hex)</th>
            <th class="px-3 py-2 font-medium">解码信号</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="frame in store.filteredFrames"
            :key="frame.id"
            @click="selectFrame(frame.id)"
            class="border-b border-gray-800 cursor-pointer transition-colors"
            :class="[
              selectedFrameId === frame.id
                ? 'bg-cyan-900/30 border-l-2 border-l-cyan-500'
                : (getRowHighlightClass(frame.id) || 'hover:bg-gray-800/50')
            ]"
          >
            <td class="px-3 py-1.5 text-gray-300 whitespace-nowrap flex items-center gap-1.5">
              <span
                v-if="getChangeTag(frame.id)"
                class="w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center shrink-0"
                :class="getChangeTag(frame.id)!.cls"
              >
                {{ getChangeTag(frame.id)!.text }}
              </span>
              {{ formatTimestamp(frame.timestamp) }}
            </td>
            <td class="px-3 py-1.5">
              <span
                class="px-1.5 py-0.5 rounded text-xs font-bold"
                :class="frame.direction === 'RX' ? 'bg-green-900/50 text-green-400' : 'bg-blue-900/50 text-blue-400'"
              >
                {{ frame.direction }}
              </span>
            </td>
            <td class="px-3 py-1.5 text-cyan-400 font-bold">{{ formatHexId(frame.arbitrationId) }}</td>
            <td class="px-3 py-1.5 text-gray-400">{{ frame.dlc }}</td>
            <td class="px-3 py-1.5 text-gray-300 whitespace-nowrap">{{ frame.data }}</td>
            <td class="px-3 py-1.5 text-gray-400">
              <span v-if="getFrameDiff(frame.id)?.changeType === 'removed'" class="text-xs text-red-400 italic mr-2">[定义已移除]</span>
              <template v-else-if="getFrameDiff(frame.id)?.changeType === 'added'">
                <span class="text-xs text-green-400 italic mr-2">[新解码]</span>
                <span v-for="(val, key) in frame.decoded" :key="String(key)" class="inline-block mr-2">
                  <span class="text-gray-500">{{ key }}:</span>
                  <span class="text-green-300 font-semibold">{{ typeof val === 'number' ? val.toFixed(1) : val }}</span>
                </span>
              </template>
              <template v-else-if="getFrameDiff(frame.id)?.changeType === 'modified'">
                <span v-for="(val, key) in frame.decoded" :key="String(key)" class="inline-block mr-2">
                  <span class="text-gray-500">{{ key }}:</span>
                  <span
                    class="font-semibold"
                    :class="getFrameDiff(frame.id)!.signalDiffs.find(d => d.name === key) ? 'text-yellow-300' : 'text-yellow-300/70'"
                  >
                    {{ typeof val === 'number' ? val.toFixed(1) : val }}
                    <span
                      v-if="getFrameDiff(frame.id)!.signalDiffs.find(d => d.name === key)"
                      class="text-[10px] ml-0.5 text-yellow-500"
                    >
                      (原{{ formatDiffValue(getFrameDiff(frame.id)!.signalDiffs.find(d => d.name === key)!.oldValue) }})
                    </span>
                  </span>
                </span>
              </template>
              <template v-else>
                <span v-for="(val, key) in frame.decoded" :key="String(key)" class="inline-block mr-2">
                  <span class="text-gray-500">{{ key }}:</span>
                  <span class="text-yellow-300">{{ typeof val === 'number' ? val.toFixed(1) : val }}</span>
                </span>
              </template>
            </td>
          </tr>
          <tr v-if="store.filteredFrames.length === 0">
            <td colspan="6" class="px-3 py-8 text-center text-gray-500">
              暂无数据 — 点击"开始捕获"以模拟接收CAN帧
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Detail Panel -->
    <div
      v-if="selectedFrame"
      class="border-t border-gray-700 bg-gray-850 p-4"
      style="background-color: #1a2234;"
    >
      <h3 class="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
        帧详情 — {{ formatHexId(selectedFrame.arbitrationId) }}
        <span class="text-gray-500 font-normal">{{ selectedFrame.id }}</span>
        <span
          v-if="getFrameDiff(selectedFrame.id) && getFrameDiff(selectedFrame.id)!.changeType !== 'unchanged'"
          class="text-xs px-2 py-0.5 rounded ml-2"
          :class="{
            'bg-green-900/60 text-green-300': getFrameDiff(selectedFrame.id)!.changeType === 'added',
            'bg-red-900/60 text-red-300': getFrameDiff(selectedFrame.id)!.changeType === 'removed',
            'bg-yellow-900/60 text-yellow-300': getFrameDiff(selectedFrame.id)!.changeType === 'modified'
          }"
        >
          {{ { added: '新增解码', removed: '定义已移除', modified: '数值发生变化' }[getFrameDiff(selectedFrame.id)!.changeType] }}
        </span>
      </h3>

      <div v-if="getFrameDiff(selectedFrame.id) && getFrameDiff(selectedFrame.id)!.changeType !== 'unchanged'" class="mb-4 grid grid-cols-2 gap-3">
        <div class="bg-gray-800/80 border border-gray-700 rounded-lg p-3">
          <div class="text-xs text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            旧定义解码结果
          </div>
          <div v-if="Object.keys(getFrameDiff(selectedFrame.id)!.oldDecoded).length === 0" class="text-xs text-gray-600 italic">无定义</div>
          <ul v-else class="space-y-1">
            <li
              v-for="(v, k) in getFrameDiff(selectedFrame.id)!.oldDecoded"
              :key="String(k)"
              class="text-sm flex justify-between items-center"
            >
              <span class="text-gray-400">{{ String(k) }}</span>
              <span
                class="font-mono"
                :class="getFrameDiff(selectedFrame.id)!.signalDiffs.find(d => d.name === k) ? 'text-red-400 line-through' : 'text-gray-300'"
              >
                {{ formatDiffValue(v as number) }} {{ getSignalUnit(String(k)) }}
              </span>
            </li>
          </ul>
        </div>
        <div class="bg-gray-800 border border-cyan-800/50 rounded-lg p-3">
          <div class="text-xs text-cyan-400 uppercase tracking-wide mb-2 flex items-center gap-1">
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            新定义解码结果
          </div>
          <div v-if="Object.keys(getFrameDiff(selectedFrame.id)!.newDecoded).length === 0" class="text-xs text-gray-600 italic">无定义</div>
          <ul v-else class="space-y-1">
            <li
              v-for="(v, k) in getFrameDiff(selectedFrame.id)!.newDecoded"
              :key="String(k)"
              class="text-sm flex justify-between items-center"
            >
              <span class="text-gray-300">{{ String(k) }}</span>
              <span
                class="font-mono font-semibold"
                :class="getFrameDiff(selectedFrame.id)!.signalDiffs.find(d => d.name === k) ? 'text-green-400' : 'text-cyan-300'"
              >
                {{ formatDiffValue(v as number) }} {{ getSignalUnit(String(k)) }}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          v-for="(value, name) in selectedFrame.decoded"
          :key="String(name)"
          class="bg-gray-800 rounded-lg p-3"
        >
          <div class="flex justify-between items-center mb-1.5">
            <span class="text-sm text-gray-400">{{ name }}</span>
            <span class="text-sm font-bold text-gray-100">
              {{ typeof value === 'number' ? value.toFixed(1) : value }} {{ getSignalUnit(String(name)) }}
            </span>
          </div>
          <div class="w-full bg-gray-700 rounded-full h-2">
            <div
              class="h-2 rounded-full transition-all duration-300"
              :class="getSignalColor(String(name))"
              :style="{ width: getSignalPercent(String(name), value as number) + '%' }"
            ></div>
          </div>
        </div>
      </div>
      <div v-if="Object.keys(selectedFrame.decoded).length === 0" class="text-gray-500 text-sm">
        无DBC定义 — 无法解码此帧信号
      </div>
    </div>
  </div>
</template>
