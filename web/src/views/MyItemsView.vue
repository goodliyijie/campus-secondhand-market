<!-- [AI-GENERATED] 本页面由 AI 生成，负责“我的发布”列表及编辑/下架/重新上架/删除入口。 -->
<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <div>
            <h2>我的发布</h2>
            <span>管理自己发布的商品，支持编辑、下架、重新上架和删除</span>
          </div>
          <el-button type="primary" @click="$router.push('/publish')">发布闲置</el-button>
        </div>

        <el-tabs v-model="status" @tab-change="onTabChange">
          <el-tab-pane v-for="tab in STATUS_TABS" :key="tab.value" :label="tab.label" :name="tab.value" />
        </el-tabs>

        <div v-if="loading" class="my-items-loading">
          <el-skeleton :rows="5" animated />
        </div>

        <el-result v-else-if="error" icon="error" title="加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <el-empty v-else-if="!items.length" description="这里还没有商品">
          <el-button type="primary" @click="$router.push('/publish')">去发布</el-button>
        </el-empty>

        <template v-else>
          <el-table :data="items" row-key="id">
            <el-table-column label="商品" min-width="300">
              <template #default="{ row }">
                <div class="item-cell">
                  <img v-if="row.cover" :src="row.cover" :alt="row.title" class="cover" />
                  <div v-else class="cover cover-empty">无图</div>
                  <div class="item-meta">
                    <strong>{{ row.title }}</strong>
                    <span>{{ row.categoryName || '未分类' }} · {{ row.building }}</span>
                  </div>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="价格" width="100">
              <template #default="{ row }">¥{{ row.price.toFixed(2) }}</template>
            </el-table-column>

            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="STATUS_TYPES[row.status] || 'info'" effect="plain">
                  {{ STATUS_LABELS[row.status] || row.status }}
                </el-tag>
              </template>
            </el-table-column>

            <el-table-column label="发布时间" width="160">
              <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
            </el-table-column>

            <el-table-column label="操作" width="240" fixed="right">
              <template #default="{ row }">
                <el-button v-if="canEdit(row)" link type="primary" @click="edit(row)">编辑</el-button>
                <el-button
                  v-if="row.status === 'on_sale'"
                  link
                  type="warning"
                  @click="setStatus(row, 'offline')"
                >下架</el-button>
                <el-button
                  v-if="['offline', 'rejected'].includes(row.status)"
                  link
                  type="success"
                  @click="setStatus(row, 'relist')"
                >重新上架</el-button>
                <el-button v-if="row.status !== 'reserved'" link type="danger" @click="remove(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="pager">
            <el-pagination
              v-model:current-page="page"
              :page-size="pageSize"
              :total="total"
              layout="prev, pager, next, total"
              @current-change="load"
            />
          </div>
        </template>
      </section>
    </main>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import {
  STATUS_LABELS,
  changeItemStatus,
  deleteItem,
  listMyItems
} from '../api/item.js';

const router = useRouter();
const items = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const status = ref('all');
const loading = ref(false);
const error = ref('');

const STATUS_TABS = [
  { label: '全部', value: 'all' },
  { label: '待审核', value: 'pending' },
  { label: '在售', value: 'on_sale' },
  { label: '已预订', value: 'reserved' },
  { label: '已售出', value: 'sold' },
  { label: '已下架', value: 'offline' },
  { label: '已驳回', value: 'rejected' }
];

const STATUS_TYPES = {
  pending: 'warning',
  on_sale: 'success',
  reserved: 'primary',
  sold: 'info',
  offline: 'info',
  rejected: 'danger'
};

const EDITABLE = ['pending', 'on_sale', 'offline', 'rejected'];

function canEdit(row) {
  return EDITABLE.includes(row.status);
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await listMyItems({
      status: status.value,
      page: page.value,
      pageSize
    });
    items.value = data.list || [];
    total.value = data.total || 0;
    if (!items.value.length && page.value > 1) {
      page.value -= 1;
      await load();
    }
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

function onTabChange(name) {
  if (typeof name === 'string') status.value = name;
  page.value = 1;
  load();
}

function edit(row) {
  router.push(`/publish/${row.id}`);
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

async function setStatus(row, action) {
  const label = action === 'offline' ? '下架' : '重新上架';
  try {
    await ElMessageBox.confirm(
      action === 'offline'
        ? '下架后其他同学将看不到该商品，确定下架吗？'
        : '重新上架后商品会重新进入待审核，确定继续吗？',
      label,
      { type: 'warning' }
    );
    await changeItemStatus(row.id, action);
    ElMessage.success(action === 'offline' ? '已下架' : '已提交重新审核');
    await load();
  } catch (e) {
    if (e === 'cancel' || e === 'close') return;
    ElMessage.error(e?.message || `${label}失败`);
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`确定删除「${row.title}」吗？删除后不再展示。`, '删除商品', {
      type: 'warning',
      confirmButtonText: '删除',
      confirmButtonClass: 'el-button--danger'
    });
    await deleteItem(row.id);
    ElMessage.success('商品已删除');
    await load();
  } catch (e) {
    if (e === 'cancel' || e === 'close') return;
    ElMessage.error(e?.message || '删除失败');
  }
}

onMounted(load);
</script>

<style scoped>
.panel-title {
  align-items: flex-start;
}

.panel-title > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.item-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cover {
  width: 56px;
  height: 42px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--lq-line);
  flex: none;
}

.cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--lq-ink-2);
  font-size: 11px;
  background: #f3f4f1;
}

.item-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.item-meta strong {
  font-size: 14px;
  color: var(--lq-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-meta span {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.my-items-loading {
  padding: 16px 0;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
