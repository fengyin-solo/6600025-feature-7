<script setup lang="ts">
import { ref } from 'vue';
import { useCanBusStore } from './store/canbus';
import FrameTable from './components/FrameTable.vue';
import SignalChart from './components/SignalChart.vue';
import DbcSummaryDialog from './components/DbcSummaryDialog.vue';

const store = useCanBusStore();
const fileInput = ref<HTMLInputElement | null>(null);
const summaryDialogVisible = ref(false);

function handleLoadDbc() {
  const summary = store.loadMockDbc();
  if (summary) {
    summaryDialogVisible.value = true;
  } else {
    alert(`已加载 DBC 定义「${store.dbcName}」: ${store.dbcMessages.size} 条消息`);
  }
}

function handleImportDbc() {
  fileInput.value?.click();
}

function handleShowLastSummary() {
  if (store.lastChangeSummary) {
    summaryDialogVisible.value = true;
  }
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const content = e.target?.result as string;
    try {
      const summary = store.parseAndLoadDbc(content, file.name);
      if (summary) {
        summaryDialogVisible.value = true;
      } else {
        const msgCount = store.dbcMessages.size;
        const sigCount = Array.from(store.dbcMessages.values()).reduce((acc, m) => acc + m.signals.length, 0);
        alert(`已导入 DBC「${file.name}」:\n${msgCount} 条消息, ${sigCount} 个信号`);
      }
    } catch (err) {
      alert(`DBC 文件解析失败: ${(err as Error).message}`);
    }
  };
  reader.onerror = () => {
    alert('文件读取失败');
  };
  reader.readAsText(file);

  input.value = '';
}

function handleExport() {
  const csv = store.exportFrames();
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `can_frames_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="h-screen flex flex-col bg-gray-900 text-gray-100 overflow-hidden">
    <!-- Header -->
    <header class="flex items-center justify-between px-6 py-3 bg-gray-800 border-b border-gray-700 shrink-0">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 bg-cyan-600 rounded-lg flex items-center justify-center">
          <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
          </svg>
        </div>
        <h1 class="text-lg font-bold text-gray-100">CAN 总线数据帧解析与诊断仪</h1>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="handleLoadDbc"
          class="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm rounded transition-colors border border-gray-600"
        >
          加载默认DBC
        </button>
        <button
          @click="handleImportDbc"
          class="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-600 text-white text-sm rounded transition-colors border border-cyan-600"
        >
          导入DBC文件
        </button>
        <button
          v-if="store.lastChangeSummary"
          @click="handleShowLastSummary"
          class="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-cyan-300 text-sm rounded transition-colors border border-cyan-800/50 flex items-center gap-1"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          变更报告
          <span
            v-if="store.lastChangeSummary.changedFrameCount > 0"
            class="px-1.5 py-0.5 rounded-full bg-cyan-600 text-white text-[10px] font-bold"
          >
            {{ store.lastChangeSummary.changedFrameCount }}
          </span>
        </button>
        <input
          ref="fileInput"
          type="file"
          accept=".dbc,.DBC,.txt"
          @change="handleFileChange"
          class="hidden"
        />
        <button
          @click="store.isCapturing ? store.stopCapture() : store.startCapture()"
          class="px-3 py-1.5 text-sm rounded transition-colors font-medium"
          :class="store.isCapturing
            ? 'bg-red-600 hover:bg-red-700 text-white'
            : 'bg-green-600 hover:bg-green-700 text-white'"
        >
          {{ store.isCapturing ? '停止捕获' : '开始捕获' }}
        </button>
        <button
          @click="store.clearFrames()"
          class="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm rounded transition-colors border border-gray-600"
        >
          清除
        </button>
        <button
          @click="handleExport"
          class="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm rounded transition-colors border border-gray-600"
        >
          导出CSV
        </button>
      </div>
    </header>

    <!-- Main Area -->
    <main class="flex-1 flex overflow-hidden">
      <!-- Left Panel: Frame Table (60%) -->
      <div class="w-3/5 border-r border-gray-700 flex flex-col overflow-hidden">
        <FrameTable />
      </div>

      <!-- Right Panel: Signal Chart (40%) -->
      <div class="w-2/5 flex flex-col overflow-hidden">
        <SignalChart />
      </div>
    </main>

    <!-- Status Bar -->
    <footer class="flex items-center justify-between px-6 py-1.5 bg-gray-800 border-t border-gray-700 text-xs shrink-0">
      <div class="flex items-center gap-4 text-gray-500">
        <span>
          <span :class="store.isCapturing ? 'text-green-400' : 'text-gray-500'">
            ● {{ store.isCapturing ? '捕获中' : '已停止' }}
          </span>
        </span>
        <span>DBC: <span class="text-cyan-400">{{ store.dbcName }}</span></span>
        <span>DBC消息: {{ store.dbcMessages.size }}</span>
        <template v-if="store.lastChangeSummary">
          <span class="text-gray-600">|</span>
          <span v-if="store.lastChangeSummary.newlyDecodedCount > 0" class="text-green-400">
            +{{ store.lastChangeSummary.newlyDecodedCount }} 新解码
          </span>
          <span v-if="store.lastChangeSummary.modifiedCount > 0" class="text-yellow-400">
            ~{{ store.lastChangeSummary.modifiedCount }} 变化
          </span>
          <span v-if="store.lastChangeSummary.noLongerDecodedCount > 0" class="text-red-400">
            −{{ store.lastChangeSummary.noLongerDecodedCount }} 移除
          </span>
          <button
            v-if="store.lastChangeSummary.changedFrameCount > 0"
            @click="handleShowLastSummary"
            class="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
          >
            查看详情 →
          </button>
        </template>
      </div>
      <div class="flex items-center gap-4 text-gray-500">
        <span>帧数: {{ store.busStats.totalFrames }}</span>
        <span>RX: {{ store.busStats.rxCount }}</span>
        <span>TX: {{ store.busStats.txCount }}</span>
        <span>负载: {{ store.busLoadPercent }}%</span>
      </div>
    </footer>

    <DbcSummaryDialog
      :visible="summaryDialogVisible"
      @close="summaryDialogVisible = false"
    />
  </div>
</template>
