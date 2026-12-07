<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>商品审核</h2>
          <span>审核队列自动排除你自己发布的商品（审核员回避）</span>
        </div>

        <el-tabs v-model="status" @tab-change="onTabChange">
          <el-tab-pane label="待审核" name="pending" />
          <el-tab-pane label="已通过" name="on_sale" />
          <el-tab-pane label="已售出" name="sold" />
          <el-tab-pane label="已驳回" name="rejected" />
          <el-tab-pane label="已下架" name="offline" />
          <el-tab-pane label="全部" name="all" />
        </el-tabs>

        <div class="toolbar">
          <el-input
            v-model="keyword"
            placeholder="搜标题 / 楼栋 / 商品 ID"
            clearable
            style="width: 240px"
            @keyup.enter="onSearch"
            @clear="onSearch"
          />
          <el-button @click="onSearch">搜索</el-button>
          <span class="muted">共 {{ total }} 条</span>
          <el-button text @click="load">刷新</el-button>
        </div>

        <el-skeleton v-if="loading" :rows="5" animated />

        <el-result v-else-if="error" icon="error" title="队列加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <el-empty v-else-if="!rows.length" :description="emptyText">
          <p v-if="selfPending > 0" class="self-tip">
            另有 {{ selfPending }} 条待审核商品是你自己发布的，按「审核员回避」规则需由其他审核员处理
          </p>
        </el-empty>

        <el-table v-else :data="rows" border stripe>
          <el-table-column label="图片" width="88">
            <template #default="{ row }">
              <el-image
                v-if="row.cover"
                :src="row.cover"
                fit="cover"
                style="width: 56px; height: 56px; border-radius: 6px"
                :preview-src-list="row.images"
                preview-teleported
              />
              <span v-else class="muted">无图</span>
            </template>
          </el-table-column>

          <el-table-column label="标题" min-width="200">
            <template #default="{ row }">
              <div class="cell-title">{{ row.title }}</div>
              <div class="muted">
                {{ row.categoryName }} · {{ CONDITION_LABELS[row.conditionLevel] }}
                <el-tag v-if="row.isBulky" size="small" type="warning" effect="plain" style="margin-left: 6px">大件</el-tag>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="卖家" width="150">
            <template #default="{ row }">
              <div>{{ row.seller?.nickname || '—' }}</div>
              <div class="muted">{{ row.seller?.studentNo || '' }}</div>
            </template>
          </el-table-column>

          <el-table-column label="价格" width="100">
            <template #default="{ row }">¥{{ row.price.toFixed(2) }}</template>
          </el-table-column>

          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="statusTagType(row.status)">
                {{ STATUS_LABELS[row.status] || row.status }}
              </el-tag>
            </template>
          </el-table-column>

          <el-table-column prop="building" label="楼栋" width="120" />

          <el-table-column label="提交时间" width="150">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>

          <el-table-column v-if="status === 'rejected'" label="驳回理由" min-width="160">
            <template #default="{ row }">{{ row.rejectReason || '—' }}</template>
          </el-table-column>

          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ row }">
              <template v-if="row.status === 'pending'">
                <el-button size="small" type="primary" :loading="busyId === row.id" @click="onApprove(row)">通过</el-button>
                <el-button size="small" :disabled="busyId === row.id" @click="openReject(row)">驳回</el-button>
              </template>
              <el-button v-else size="small" text type="primary" @click="$router.push(`/items/${row.id}`)">查看详情</el-button>
            </template>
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

    <!-- 驳回弹窗 -->
    <el-dialog v-model="rejectVisible" title="驳回商品" width="460px">
      <p class="dialog-sub">卖家会收到驳回理由，可在修改后重新提交。</p>
      <el-form label-width="72px">
        <el-form-item label="快捷理由">
          <div class="quick-reasons">
            <el-check-tag
              v-for="reason in QUICK_REASONS"
              :key="reason"
              :checked="form.reason === reason"
              @change="form.reason = reason"
            >{{ reason }}</el-check-tag>
          </div>
        </el-form-item>
        <el-form-item label="理由" required :error="rejectError">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="说明需要修改的地方，例如：请补充版本与成色"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rejectVisible = false">取消</el-button>
        <el-button type="primary" :loading="rejecting" @click="submitReject">确认驳回</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../../components/AppHeader.vue';
import { CONDITION_LABELS, STATUS_LABELS, auditItem, listAuditQueue } from '../../api/item.js';

const QUICK_REASONS = ['信息不完整', '疑似违禁品', '图片不清晰', '描述与分类不符'];

const status = ref('pending');
const keyword = ref('');
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const loading = ref(false);
const error = ref('');
const busyId = ref(null);
const selfPending = ref(0);
const emptyText = ref('队列已清空，当前没有待处理的商品');

const STATUS_TAG_TYPE = {
  pending: 'warning',
  on_sale: 'success',
  reserved: 'primary',
  sold: 'info',
  offline: 'info',
  rejected: 'danger'
};

function statusTagType(value) {
  return STATUS_TAG_TYPE[value] || 'info';
}

function onTabChange() {
  page.value = 1;
  load();
}

function onSearch() {
  page.value = 1;
  load();
}

const rejectVisible = ref(false);
const rejecting = ref(false);
const rejectError = ref('');
const current = ref(null);
const form = reactive({ reason: '' });

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await listAuditQueue({ status: status.value, keyword: keyword.value, page: page.value, pageSize });
    rows.value = data.list || [];
    total.value = data.total || 0;
    selfPending.value = data.selfPending || 0;
    emptyText.value = status.value === 'pending' ? '队列已清空，当前没有待处理的商品' : '该状态下没有商品';
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

async function onApprove(row) {
  try {
    await ElMessageBox.confirm(`确认通过「${row.title}」？通过后立即上架。`, '审核通过', {
      confirmButtonText: '通过',
      cancelButtonText: '取消',
      type: 'warning'
    });
  } catch {
    return;
  }

  busyId.value = row.id;
  try {
    await auditItem(row.id, { action: 'approve' });
    ElMessage.success('已通过审核，商品上架');
    rows.value = rows.value.filter((item) => item.id !== row.id);
    total.value = Math.max(0, total.value - 1);
  } catch (e) {
    ElMessage.error(e?.message || '审核失败');
    if (e?.status === 409) load();
  } finally {
    busyId.value = null;
  }
}

function openReject(row) {
  current.value = row;
  form.reason = '';
  rejectError.value = '';
  rejectVisible.value = true;
}

async function submitReject() {
  const reason = form.reason.trim();
  if (!reason) {
    rejectError.value = '驳回必须填写理由';
    return;
  }

  rejecting.value = true;
  try {
    await auditItem(current.value.id, { action: 'reject', reason });
    ElMessage.success('已驳回，卖家会收到理由');
    rejectVisible.value = false;
    rows.value = rows.value.filter((item) => item.id !== current.value.id);
    total.value = Math.max(0, total.value - 1);
  } catch (e) {
    rejectError.value = e?.message || '驳回失败';
  } finally {
    rejecting.value = false;
  }
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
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

.muted {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.cell-title {
  font-weight: 600;
  font-size: 13px;
}

.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 12px;
}

.quick-reasons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.self-tip {
  margin-top: 8px;
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
</style>
