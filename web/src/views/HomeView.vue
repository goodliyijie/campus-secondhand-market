<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <!-- 分类 + 发布入口 -->
      <section class="panel">
        <div class="panel-title">
          <h2>逛闲置</h2>
          <div class="panel-actions">
            <el-button type="primary" @click="$router.push('/publish')">发布闲置</el-button>
          </div>
        </div>

        <div class="cat-row">
          <button
            v-for="cat in categoryTabs"
            :key="cat.id"
            class="cat-chip"
            :class="{ active: filters.categoryId === cat.id }"
            @click="selectCategory(cat.id)"
          >{{ cat.name }}</button>
        </div>

        <div class="filter-row">
          <el-input v-model="filters.keyword" placeholder="搜标题、描述" clearable style="width: 200px" @keyup.enter="applyFilters" />
          <el-input v-model="filters.building" placeholder="楼栋，如 东区6号楼" clearable style="width: 160px" @keyup.enter="applyFilters" />
          <el-input v-model="filters.minPrice" placeholder="最低价" style="width: 100px" />
          <span class="dash">—</span>
          <el-input v-model="filters.maxPrice" placeholder="最高价" style="width: 100px" />
          <el-checkbox v-model="filters.selfPickup">仅看可自提</el-checkbox>
          <el-select v-model="filters.sort" style="width: 130px">
            <el-option label="综合排序" value="default" />
            <el-option label="最新发布" value="newest" />
            <el-option label="信用优先" value="credit" />
          </el-select>
          <el-button @click="applyFilters">筛选</el-button>
          <el-button text @click="resetFilters">重置</el-button>
        </div>

        <div class="result-meta">
          <span v-if="!loading">共 {{ total }} 件在售</span>
          <span v-else>加载中…</span>
        </div>

        <!-- 加载态 -->
        <div v-if="loading" class="grid">
          <div v-for="i in 6" :key="i" class="skeleton-card">
            <el-skeleton animated>
              <template #template>
                <el-skeleton-item variant="image" style="width: 100%; height: 150px" />
                <div style="padding: 10px">
                  <el-skeleton-item variant="text" style="width: 80%" />
                  <el-skeleton-item variant="text" style="width: 40%; margin-top: 8px" />
                </div>
              </template>
            </el-skeleton>
          </div>
        </div>

        <!-- 错误态 -->
        <el-result v-else-if="error" icon="error" title="加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <!-- 空态 -->
        <el-empty v-else-if="!list.length" description="没找到符合条件的商品，换个关键词或缩小分类看看">
          <el-button @click="resetFilters">清空筛选</el-button>
        </el-empty>

        <!-- 列表 -->
        <template v-else>
          <div class="grid">
            <ItemCard v-for="item in list" :key="item.id" :item="item" />
          </div>
          <div class="pager">
            <el-pagination
              v-model:current-page="page"
              :page-size="pageSize"
              :total="total"
              layout="prev, pager, next, jumper"
              @current-change="load"
            />
          </div>
        </template>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import ItemCard from '../components/ItemCard.vue';
import { listCategories, listItems } from '../api/item.js';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();

const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 12;
const loading = ref(false);
const error = ref('');
const categories = ref([]);

const filters = reactive({
  keyword: '',
  categoryId: null,
  // 默认不按楼栋过滤：同楼栋只作为排序加成，避免首页一进来就被筛空
  building: '',
  minPrice: '',
  maxPrice: '',
  selfPickup: false,
  sort: 'default'
});

const categoryTabs = computed(() => [{ id: null, name: '全部' }, ...categories.value]);

function selectCategory(id) {
  filters.categoryId = id;
  page.value = 1;
  load();
}

function applyFilters() {
  page.value = 1;
  load();
}

function resetFilters() {
  filters.keyword = '';
  filters.categoryId = null;
  filters.building = '';
  filters.minPrice = '';
  filters.maxPrice = '';
  filters.selfPickup = false;
  filters.sort = 'default';
  page.value = 1;
  load();
}

async function loadCategories() {
  try {
    const data = await listCategories();
    categories.value = (data.tree || []).map((c) => ({ id: c.id, name: c.name }));
  } catch {
    // 分类加载失败不阻断列表
  }
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const params = {
      page: page.value,
      pageSize,
      sort: filters.sort,
      keyword: filters.keyword || undefined,
      categoryId: filters.categoryId || undefined,
      building: filters.building || undefined,
      minPrice: filters.minPrice === '' ? undefined : filters.minPrice,
      maxPrice: filters.maxPrice === '' ? undefined : filters.maxPrice,
      selfPickup: filters.selfPickup ? 1 : undefined
    };
    const data = await listItems(params);
    list.value = data.list || [];
    total.value = data.total || 0;
  } catch (e) {
    error.value = e?.message || '加载失败';
    if (e?.data?.fields) ElMessage.warning('筛选参数不合法');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await loadCategories();
  await load();
});
</script>

<style scoped>
.panel-actions {
  display: flex;
  gap: 8px;
}

.cat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.cat-chip {
  border: 1px solid var(--lq-line);
  background: #fff;
  color: var(--lq-ink-2);
  border-radius: 999px;
  padding: 6px 16px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.cat-chip:hover {
  border-color: var(--lq-primary);
  color: var(--lq-primary);
}

.cat-chip.active {
  background: var(--lq-primary);
  border-color: var(--lq-primary);
  color: #fff;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: #faf9f5;
  border: 1px solid var(--lq-line);
  border-radius: 10px;
}

.dash {
  color: #a8b0ab;
}

.result-meta {
  margin: 14px 0 10px;
  color: var(--lq-ink-2);
  font-size: 13px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

@media (max-width: 1080px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .grid {
    grid-template-columns: 1fr;
  }
}

.skeleton-card {
  background: #fff;
  border: 1px solid var(--lq-line);
  border-radius: var(--lq-radius);
  overflow: hidden;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 22px;
}
</style>
