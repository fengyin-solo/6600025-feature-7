<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCanBusStore } from '../store/canbus';
import type { FrameDecodeDiff } from '../types';

const props = defineProps<{ visible: boolean }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const store = useCanBusStore();
const diffFilter = ref<'all' | 'changed' | 'added' | 'removed' | 'modified' | 'unchanged'>('changed');

const summary = computed(() => store.lastChangeSummary);

const filteredDiffs = computed<FrameDecodeDiff[]>(() => {
  if (!summary.value) return [];
  const all = summary.value.frameDiffs;
  switch (diffFilter.value) {
    case 'changed':
      return all.filter(d => d.changeType !== 'unchanged');
    case 'added':
      return all.filter(d => d.changeType === 'added');
    case 'removed':
      return all.filter(d => d.changeType === 'removed');
    case 'modified':
      return all.filter(d => d.changeType === 'modified');
    case 'unchanged':
      return all.filter(d => d.changeType === 'unchanged');
    default:
      return all;
  }
});

function formatHexId(id: number): string {
  return '0x' + id.toString(16).toUpperCase().padStart(3, '0');
}

function formatValue(v?: number): string {
  if (v === undefined || v === null) return '—';
  return typeof v === 'number' ? v.toFixed(2) : String(v);
}

function getChangeBadge(type: FrameDecodeDiff['changeType']) {
  const map: Record<string, { text: string; cls: string }> = {
    added: { text: '新增解码', cls: 'bg-green-900/60 text-green-300 border-green-700' },
    removed: { text: '失去定义', cls: 'bg-red-900/60 text-red-300 border-red-700' },
    modified: { text: '数值变化', cls: 'bg-yellow-900/60 text-yellow-300 border-yellow-700' },
    unchanged: { text: '未变化', cls: 'bg-gray-700/60 text-gray-400 border-gray-600' }
  };
  return map[type];
}

function handleClose() {
  store.clearChangedHighlight();
  emit('close');
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible && summary"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      @click.self="handleClose"
    >
      <div class="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <!-- Header -->
        <div class="px-6 py-4 bg-gray-800 border-b border-gray-700 flex items-center justify-between shrink-0">
          <div>
            <h2 class="text-lg font-bold text-gray-100 flex items-center gap-2">
              <svg class="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              DBC 定义替换报告
            </h2>
            <p class="text-sm text-gray-400 mt-0.5">
              <span class="text-gray-500">{{ summary.previousDbcName }}</span>
              <span class="mx-2 text-gray-600">→</span>
              <span class="text-cyan-400 font-medium">{{ summary.newDbcName }}</span>
            </p>
          </div>
          <button
            @click="handleClose"
            class="p-2 rounded-lg hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Body (scrollable) -->
        <div class="flex-1 overflow-y-auto p-6 space-y-6">
          <!-- Stats cards -->
          <section>
            <h3 class="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wide">定义规模对比</h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
                <div class="text-xs text-gray-500 mb-2">消息 (BO_)</div>
                <div class="flex items-baseline gap-2">
                  <span class="text-2xl font-bold text-gray-500 line-through">{{ summary.previousMessageCount }}</span>
                  <span class="text-gray-600">→</span>
                  <span class="text-2xl font-bold text-cyan-400">{{ summary.newMessageCount }}</span>
                  <span
                    class="text-xs px-1.5 py-0.5 rounded"
                    :class="summary.newMessageCount - summary.previousMessageCount >= 0 ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'"
                  >
                    {{ summary.newMessageCount - summary.previousMessageCount >= 0 ? '+' : '' }}{{ summary.newMessageCount - summary.previousMessageCount }}
                  </span>
                </div>
              </div>
              <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
                <div class="text-xs text-gray-500 mb-2">信号 (SG_)</div>
                <div class="flex items-baseline gap-2">
                  <span class="text-2xl font-bold text-gray-500 line-through">{{ summary.previousSignalCount }}</span>
                  <span class="text-gray-600">→</span>
                  <span class="text-2xl font-bold text-cyan-400">{{ summary.newSignalCount }}</span>
                  <span
                    class="text-xs px-1.5 py-0.5 rounded"
                    :class="summary.newSignalCount - summary.previousSignalCount >= 0 ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'"
                  >
                    {{ summary.newSignalCount - summary.previousSignalCount >= 0 ? '+' : '' }}{{ summary.newSignalCount - summary.previousSignalCount }}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <!-- Historical frame impact -->
          <section>
            <h3 class="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wide">历史帧重解码影响 <span class="text-xs text-gray-500 font-normal">(共 {{ summary.totalFrames }} 帧)</span></h3>
            <div class="grid grid-cols-4 gap-3">
              <div class="bg-green-900/20 border border-green-800 rounded-lg p-3">
                <div class="text-xs text-green-400 mb-1">新增可解码</div>
                <div class="text-2xl font-bold text-green-300">{{ summary.newlyDecodedCount }}</div>
              </div>
              <div class="bg-red-900/20 border border-red-800 rounded-lg p-3">
                <div class="text-xs text-red-400 mb-1">失去定义</div>
                <div class="text-2xl font-bold text-red-300">{{ summary.noLongerDecodedCount }}</div>
              </div>
              <div class="bg-yellow-900/20 border border-yellow-800 rounded-lg p-3">
                <div class="text-xs text-yellow-400 mb-1">数值变化</div>
                <div class="text-2xl font-bold text-yellow-300">{{ summary.modifiedCount }}</div>
              </div>
              <div class="bg-gray-800 border border-gray-700 rounded-lg p-3">
                <div class="text-xs text-gray-500 mb-1">未变化</div>
                <div class="text-2xl font-bold text-gray-400">{{ summary.unchangedCount }}</div>
              </div>
            </div>
            <div class="mt-3 w-full bg-gray-800 rounded-full h-2 flex overflow-hidden">
              <div class="bg-green-500 h-full" :style="{ width: summary.totalFrames ? (summary.newlyDecodedCount / summary.totalFrames * 100) + '%' : '0%' }"></div>
              <div class="bg-red-500 h-full" :style="{ width: summary.totalFrames ? (summary.noLongerDecodedCount / summary.totalFrames * 100) + '%' : '0%' }"></div>
              <div class="bg-yellow-500 h-full" :style="{ width: summary.totalFrames ? (summary.modifiedCount / summary.totalFrames * 100) + '%' : '0%' }"></div>
              <div class="bg-gray-600 h-full" :style="{ width: summary.totalFrames ? (summary.unchangedCount / summary.totalFrames * 100) + '%' : '0%' }"></div>
            </div>
          </section>

          <!-- Message additions / removals -->
          <section class="grid grid-cols-2 gap-4">
            <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <h4 class="text-sm font-semibold text-green-400 mb-2 flex items-center gap-1">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>
                新增消息定义 ({{ summary.newMessages.length }})
              </h4>
              <div v-if="summary.newMessages.length === 0" class="text-xs text-gray-600">无</div>
              <ul v-else class="space-y-1.5 max-h-40 overflow-y-auto">
                <li v-for="m in summary.newMessages" :key="m.id" class="text-sm flex justify-between items-center px-2 py-1 bg-green-900/20 rounded">
                  <span class="font-mono text-green-300">{{ formatHexId(m.id) }}</span>
                  <span class="text-gray-200 truncate mx-2">{{ m.name }}</span>
                  <span class="text-xs text-gray-500 shrink-0">{{ m.signalCount }} 信号</span>
                </li>
              </ul>
            </div>
            <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <h4 class="text-sm font-semibold text-red-400 mb-2 flex items-center gap-1">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" /></svg>
                移除消息定义 ({{ summary.removedMessages.length }})
              </h4>
              <div v-if="summary.removedMessages.length === 0" class="text-xs text-gray-600">无</div>
              <ul v-else class="space-y-1.5 max-h-40 overflow-y-auto">
                <li v-for="m in summary.removedMessages" :key="m.id" class="text-sm flex justify-between items-center px-2 py-1 bg-red-900/20 rounded">
                  <span class="font-mono text-red-300 line-through">{{ formatHexId(m.id) }}</span>
                  <span class="text-gray-500 truncate mx-2 line-through">{{ m.name }}</span>
                  <span class="text-xs text-gray-600 shrink-0">{{ m.signalCount }} 信号</span>
                </li>
              </ul>
            </div>
          </section>

          <!-- Signal additions / removals -->
          <section class="grid grid-cols-2 gap-4">
            <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <h4 class="text-xs font-semibold text-cyan-400 mb-2 uppercase tracking-wide">新增信号名 ({{ summary.newSignalNames.length }})</h4>
              <div v-if="summary.newSignalNames.length === 0" class="text-xs text-gray-600">无</div>
              <div v-else class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                <span v-for="n in summary.newSignalNames" :key="n" class="text-xs px-2 py-0.5 bg-cyan-900/40 text-cyan-300 rounded-full">{{ n }}</span>
              </div>
            </div>
            <div class="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <h4 class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">移除信号名 ({{ summary.removedSignalNames.length }})</h4>
              <div v-if="summary.removedSignalNames.length === 0" class="text-xs text-gray-600">无</div>
              <div v-else class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                <span v-for="n in summary.removedSignalNames" :key="n" class="text-xs px-2 py-0.5 bg-gray-700 text-gray-500 rounded-full line-through">{{ n }}</span>
              </div>
            </div>
          </section>

          <!-- Frame-by-frame diff -->
          <section>
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-300 uppercase tracking-wide">逐帧解码差异</h3>
              <div class="flex gap-1 text-xs">
                <button
                  v-for="opt in [
                    { k: 'changed', label: '仅变化' },
                    { k: 'added', label: '新增' },
                    { k: 'removed', label: '移除' },
                    { k: 'modified', label: '数值' },
                    { k: 'unchanged', label: '未变' },
                    { k: 'all', label: '全部' }
                  ]"
                  :key="opt.k"
                  @click="diffFilter = opt.k as any"
                  class="px-2 py-1 rounded transition-colors"
                  :class="diffFilter === opt.k ? 'bg-cyan-700 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div v-if="filteredDiffs.length === 0" class="text-center py-8 text-gray-500 text-sm bg-gray-800/50 rounded-lg border border-gray-700 border-dashed">
              没有符合筛选条件的帧
            </div>

            <div v-else class="space-y-2 max-h-96 overflow-y-auto">
              <div
                v-for="diff in filteredDiffs"
                :key="diff.frameId"
                class="bg-gray-800 border rounded-lg p-3 text-sm"
                :class="{
                  'border-green-800': diff.changeType === 'added',
                  'border-red-800': diff.changeType === 'removed',
                  'border-yellow-800': diff.changeType === 'modified',
                  'border-gray-700': diff.changeType === 'unchanged'
                }"
              >
                <div class="flex items-center justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-cyan-400 font-bold">{{ formatHexId(diff.arbitrationId) }}</span>
                    <span class="text-xs text-gray-500">{{ diff.frameId }}</span>
                  </div>
                  <span
                    class="text-xs px-2 py-0.5 rounded border"
                    :class="getChangeBadge(diff.changeType).cls"
                  >
                    {{ getChangeBadge(diff.changeType).text }}
                  </span>
                </div>

                <div class="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div class="text-gray-500 mb-1 uppercase tracking-wide">旧定义解码</div>
                    <div v-if="Object.keys(diff.oldDecoded).length === 0" class="text-gray-600 italic">无定义</div>
                    <ul v-else class="space-y-0.5">
                      <li v-for="(v, k) in diff.oldDecoded" :key="String(k)" class="flex justify-between">
                        <span class="text-gray-400">{{ k }}</span>
                        <span
                          class="font-mono"
                          :class="diff.signalDiffs.find(d => d.name === k) ? 'text-red-400 line-through' : 'text-gray-300'"
                        >
                          {{ formatValue(v) }}
                        </span>
                      </li>
                    </ul>
                  </div>
                  <div>
                    <div class="text-gray-500 mb-1 uppercase tracking-wide">新定义解码</div>
                    <div v-if="Object.keys(diff.newDecoded).length === 0" class="text-gray-600 italic">无定义</div>
                    <ul v-else class="space-y-0.5">
                      <li v-for="(v, k) in diff.newDecoded" :key="String(k)" class="flex justify-between">
                        <span class="text-gray-400">{{ k }}</span>
                        <span
                          class="font-mono"
                          :class="diff.signalDiffs.find(d => d.name === k) ? 'text-green-400 font-semibold' : 'text-gray-300'"
                        >
                          {{ formatValue(v) }}
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Footer -->
        <div class="px-6 py-4 bg-gray-800 border-t border-gray-700 flex items-center justify-between shrink-0">
          <div class="text-xs text-gray-500">
            提示：关闭后列表中的高亮标记会被清除
          </div>
          <div class="flex gap-2">
            <button
              @click="handleClose"
              class="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg text-sm transition-colors"
            >
              关闭并清除高亮
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
