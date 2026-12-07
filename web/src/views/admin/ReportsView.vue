<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>举报处置</h2>
          <span>自动隐藏与你相关的举报（审核员回避）</span>
        </div>

        <el-tabs v-model="status" @tab-change="load">
          <el-tab-pane label="待处理" name="pending" />
          <el-tab-pane label="已成立" name="accepted" />
          <el-tab-pane label="已驳回" name="rejected" />
        </el-tabs>

        <div class="toolbar">
          <span class="muted">共 {{ total }} 条</span>
          <el-button text @click="load">刷新</el-button>
        </div>

        <el-skeleton v-if="loading" :rows="5" animated />

        <el-result v-else-if="error" icon="error" title="举报队列加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <el-empty v-else-if="!rows.length" description="队列已清空，当前没有待处理的举报" />

        <el-table v-else :data="rows" border stripe>
          <el-table-column label="对象" width="210">
            <template #default="{ row }">
              <el-tag size="small" effect="plain">{{ TARGET_TYPE_LABELS[row.targetType] }}</el-tag>
              <div class="target-title">{{ row.target.title }}</div>
              <div class="muted">{{ row.target.ownerNickname || '—' }}</div>
            </template>
          </el-table-column>

          <el-table-column label="原因" width="120">
            <template #default="{ row }">
              <el-tag type="warning" size="small">{{ row.reasonLabel }}</el-tag>
            </template>
          </el-table-column>

          <el-table-column label="说明" min-width="200">
            <template #default="{ row }">
              <div class="desc">{{ row.description || '—' }}</div>
              <el-button v-if="row.evidence" text size="small" type="primary" @click="preview(row.evidence)">查看截图</el-button>
            </template>
          </el-table-column>

          <el-table-column label="举报人" width="130">
            <template #default="{ row }">
              <div>{{ row.reporter.nickname }}</div>
              <div class="muted">{{ row.reporter.studentNo }}</div>
            </template>
          </el-table-column>

          <el-table-column label="时间" width="110">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>

          <el-table-column v-if="status === 'pending'" label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button size="small" type="primary" @click="openHandle(row, 'accept')">成立</el-button>
              <el-button size="small" @click="openHandle(row, 'reject')">驳回</el-button>
            </template>
          </el-table-column>

          <el-table-column v-else label="处置说明" min-width="160">
            <template #default="{ row }">{{ row.handleRemark || '—' }}</template>
          </el-table-column>
        </el-table>

        <div v-if="total > pageSize" class="pager">
          <el-pagination
            v-model:current-page="page"
            :page-size="pageSize"
            :total="total"
            layout="prev, pager, next"
            @current-change="load"
          />
        </div>
      </section>
    </main>

    <el-dialog v-model="handleVisible" :title="action === 'accept' ? '确认举报成立' : '驳回举报'" width="460px">
      <p class="dialog-sub" v-if="action === 'accept'">
        成立后：商品下架，责任方信用 −10，处置记录写入审计日志。
      </p>
      <p class="dialog-sub" v-else>驳回需填写说明，举报人会看到处理结果。</p>

      <el-input
        v-model="remark"
        type="textarea"
        :rows="3"
        maxlength="200"
        show-word-limit
        :placeholder="action === 'accept' ? '处置说明（选填）' : '驳回理由（必填）'"
      />
      <p v-if="handleError" class="error">{{ handleError }}</p>

      <template #footer>
        <el-button @click="handleVisible = false">取消</el-button>
        <el-button type="primary" :loading="handling" @click="submitHandle">
          {{ action === 'accept' ? '确认成立' : '确认驳回' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../../components/AppHeader.vue';
import {
  REPORT_STATUS_LABELS,
  TARGET_TYPE_LABELS,
  handleReport,
  listReportQueue
} from '../../api/report.js';

const status = ref('pending');
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const loading = ref(false);
const error = ref('');

const handleVisible = ref(false);
const handling = ref(false);
const handleError = ref('');
const remark = ref('');
const action = ref('accept');
const current = ref(null);

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await listReportQueue({ status: status.value, page: page.value, pageSize });
    rows.value = data.list || [];
    total.value = data.total || 0;
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

function preview(url) {
  window.open(url, '_blank');
}

function openHandle(row, kind) {
  current.value = row;
  action.value = kind;
  remark.value = '';
  handleError.value = '';
  handleVisible.value = true;
}

async function submitHandle() {
  if (action.value === 'reject' && !remark.value.trim()) {
    handleError.value = '驳回必须填写说明';
    return;
  }
  handling.value = true;
  handleError.value = '';
  try {
    await handleReport(current.value.id, { action: action.value, remark: remark.value });
    ElMessage.success(action.value === 'accept' ? '已处置，商品已下架' : '已驳回');
    handleVisible.value = false;
    rows.value = rows.value.filter((row) => row.id !== current.value.id);
    total.value = Math.max(0, total.value - 1);
  } catch (e) {
    handleError.value = e?.message || '处置失败';
  } finally {
    handling.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.panel-title {
  align-items: flex-end;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 6px 0 12px;
}

.target-title {
  font-size: 13px;
  font-weight: 600;
  margin-top: 4px;
}

.desc {
  font-size: 13px;
  line-height: 1.6;
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 12px;
}

.error {
  color: var(--lq-danger);
  font-size: 12.5px;
  margin-top: 8px;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
</style>
