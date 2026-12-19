<!-- [AI-GENERATED] 分类删除按钮与删除逻辑由 AI 生成。 -->
<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>字典维护</h2>
          <span>分类影响发布选择，标签影响筛选，点位影响交割</span>
        </div>

        <el-tabs v-model="tab" @tab-change="onTabChange">
          <el-tab-pane label="分类" name="category" />
          <el-tab-pane label="标签" name="tag" />
          <el-tab-pane label="点位" name="location" />
        </el-tabs>

        <div class="toolbar">
          <el-select v-if="tab === 'tag'" v-model="scope" style="width: 140px" @change="load">
            <el-option label="全部域" value="" />
            <el-option label="商品标签" value="item" />
            <el-option label="评价标签" value="review" />
          </el-select>
          <el-select v-if="tab === 'location'" v-model="locationType" style="width: 140px" @change="load">
            <el-option label="全部类型" value="" />
            <el-option label="自提点" value="pickup" />
            <el-option label="面交地标" value="meet" />
          </el-select>
          <span class="muted">共 {{ rows.length }} 条</span>
          <el-button type="primary" @click="openCreate">新增{{ tabLabel }}</el-button>
        </div>

        <el-skeleton v-if="loading" :rows="4" animated />

        <el-result v-else-if="error" icon="error" title="加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <!-- 分类 -->
        <el-table v-else-if="tab === 'category'" :data="rows" border stripe>
          <el-table-column prop="name" label="名称" min-width="180" />
          <el-table-column label="层级" width="120">
            <template #default="{ row }">
              {{ row.parentId ? '二级' : '一级' }}
              <el-tag v-if="row.isSystem" size="small" type="info" effect="plain" style="margin-left: 6px">兜底</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="sort" label="排序" width="90" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <span :class="row.status === 'active' ? 'ok' : 'off'">{{ row.status === 'active' ? '启用' : '停用' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="250" fixed="right">
            <template #default="{ row }">
              <el-button size="small" @click="openEdit(row)">编辑</el-button>
              <el-button size="small" :disabled="row.isSystem" @click="toggle(row)">
                {{ row.status === 'active' ? '停用' : '启用' }}
              </el-button>
              <!-- [AI-GENERATED] 分类删除按钮 -->
              <el-button size="small" type="danger" plain :disabled="row.isSystem" @click="removeCategory(row)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <!-- 标签 -->
        <el-table v-else-if="tab === 'tag'" :data="rows" border stripe>
          <el-table-column prop="name" label="名称" min-width="160" />
          <el-table-column label="域" width="120">
            <template #default="{ row }">{{ row.scope === 'item' ? '商品' : '评价' }}</template>
          </el-table-column>
          <el-table-column prop="sort" label="排序" width="90" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 'active' ? 'success' : row.status === 'deleted' ? 'info' : 'warning'" size="small">
                {{ TAG_STATUS_LABELS[row.status] }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="{ row }">
              <el-button size="small" @click="openEdit(row)">编辑</el-button>
              <el-button size="small" :disabled="row.status === 'deleted'" @click="toggle(row)">
                {{ row.status === 'active' ? '停用' : row.status === 'disabled' ? '启用' : '—' }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <!-- 点位 -->
        <el-table v-else :data="rows" border stripe>
          <el-table-column prop="name" label="名称" min-width="170" />
          <el-table-column label="类型" width="110">
            <template #default="{ row }">{{ row.type === 'pickup' ? '自提点' : '面交地标' }}</template>
          </el-table-column>
          <el-table-column prop="building" label="楼栋" width="130" />
          <el-table-column prop="openHours" label="开放时间" width="130" />
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <span :class="row.status === 'active' ? 'ok' : 'off'">{{ row.status === 'active' ? '启用' : '停用' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ row }">
              <el-button size="small" @click="openEdit(row)">编辑</el-button>
              <el-button size="small" @click="toggle(row)">{{ row.status === 'active' ? '停用' : '启用' }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </section>
    </main>

    <el-dialog v-model="dialogVisible" :title="editing ? `编辑${tabLabel}` : `新增${tabLabel}`" width="460px">
      <el-form label-width="86px">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" maxlength="50" />
        </el-form-item>

        <el-form-item v-if="tab === 'category' && !editing" label="上级分类">
          <el-select v-model="form.parentId" placeholder="不选则为一级分类" clearable style="width: 100%">
            <el-option
              v-for="cat in categories"
              :key="cat.id"
              :label="cat.name"
              :value="cat.id"
              :disabled="!!cat.parentId"
            />
          </el-select>
        </el-form-item>

        <el-form-item v-if="tab === 'tag' && !editing" label="所属域">
          <el-select v-model="form.scope" style="width: 160px">
            <el-option label="商品标签" value="item" />
            <el-option label="评价标签" value="review" />
          </el-select>
        </el-form-item>

        <el-form-item v-if="tab === 'location' && !editing" label="类型">
          <el-select v-model="form.type" style="width: 160px">
            <el-option label="自提点" value="pickup" />
            <el-option label="面交地标" value="meet" />
          </el-select>
        </el-form-item>

        <template v-if="tab === 'location'">
          <el-form-item label="楼栋">
            <el-input v-model="form.building" placeholder="如 东区6号楼" />
          </el-form-item>
          <el-form-item label="开放时间">
            <el-input v-model="form.openHours" placeholder="如 08:00-22:00" />
          </el-form-item>
          <el-form-item label="详细位置">
            <el-input v-model="form.detail" placeholder="如 一楼快递柜旁" />
          </el-form-item>
        </template>

        <el-form-item label="排序">
          <el-input v-model="form.sort" placeholder="数字越小越靠前" style="width: 140px" />
        </el-form-item>

        <p v-if="dialogError" class="error">{{ dialogError }}</p>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../../components/AppHeader.vue';
import {
  TAG_STATUS_LABELS,
  createDictCategory,
  createDictLocation,
  createDictTag,
  deleteDictCategory,
  listDictCategories,
  listDictLocations,
  listDictTags,
  updateDictCategory,
  updateDictLocation,
  updateDictTag
} from '../../api/admin.js';

const tab = ref('category');
const scope = ref('');
const locationType = ref('');
const rows = ref([]);
const categories = ref([]);
const loading = ref(false);
const error = ref('');

const dialogVisible = ref(false);
const editing = ref(null);
const saving = ref(false);
const dialogError = ref('');
const form = ref({ name: '', parentId: null, scope: 'item', type: 'pickup', building: '', openHours: '', detail: '', sort: 0 });

const tabLabel = computed(() => ({ category: '分类', tag: '标签', location: '点位' })[tab.value]);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    if (tab.value === 'category') {
      const data = await listDictCategories();
      rows.value = data.list || [];
      categories.value = rows.value.filter((row) => !row.parentId);
    } else if (tab.value === 'tag') {
      const data = await listDictTags(scope.value);
      rows.value = data.list || [];
    } else {
      const data = await listDictLocations(locationType.value);
      rows.value = data.list || [];
    }
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

function onTabChange() {
  load();
}

function openCreate() {
  editing.value = null;
  dialogError.value = '';
  form.value = { name: '', parentId: null, scope: 'item', type: 'pickup', building: '', openHours: '', detail: '', sort: 0 };
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = row;
  dialogError.value = '';
  form.value = {
    name: row.name,
    parentId: row.parentId || null,
    scope: row.scope || 'item',
    type: row.type || 'pickup',
    building: row.building || '',
    openHours: row.openHours || row.open_hours || '',
    detail: row.detail || '',
    sort: row.sort ?? 0
  };
  dialogVisible.value = true;
}

async function save() {
  if (!form.value.name.trim()) {
    dialogError.value = '请填写名称';
    return;
  }
  saving.value = true;
  dialogError.value = '';
  try {
    if (tab.value === 'category') {
      if (editing.value) {
        await updateDictCategory(editing.value.id, { name: form.value.name, sort: form.value.sort });
      } else {
        await createDictCategory({ name: form.value.name, parentId: form.value.parentId, sort: form.value.sort });
      }
    } else if (tab.value === 'tag') {
      if (editing.value) {
        await updateDictTag(editing.value.id, { name: form.value.name, sort: form.value.sort });
      } else {
        await createDictTag({ name: form.value.name, scope: form.value.scope, sort: form.value.sort });
      }
    } else if (editing.value) {
      await updateDictLocation(editing.value.id, {
        name: form.value.name,
        building: form.value.building,
        openHours: form.value.openHours,
        detail: form.value.detail,
        sort: form.value.sort
      });
    } else {
      await createDictLocation({
        name: form.value.name,
        type: form.value.type,
        building: form.value.building,
        openHours: form.value.openHours,
        detail: form.value.detail,
        sort: form.value.sort
      });
    }
    ElMessage.success('已保存');
    dialogVisible.value = false;
    load();
  } catch (e) {
    dialogError.value = e?.message || '保存失败';
  } finally {
    saving.value = false;
  }
}

// [AI-GENERATED] 分类删除确认与调用
async function removeCategory(row) {
  try {
    await ElMessageBox.confirm(
      `确认删除分类「${row.name}」？该分类下不能有子分类或商品。`,
      '删除分类',
      {
        confirmButtonText: '删除',
        confirmButtonClass: 'el-button--danger',
        type: 'warning'
      }
    );
  } catch {
    return;
  }
  try {
    await deleteDictCategory(row.id);
    ElMessage.success('分类已删除');
    load();
  } catch (e) {
    ElMessage.error(e?.message || '删除失败');
  }
}

async function toggle(row) {
  const next = row.status === 'active' ? 'disabled' : 'active';
  const label = next === 'disabled' ? '停用' : '启用';
  try {
    await ElMessageBox.confirm(`确认${label}「${row.name}」？`, `${label}${tabLabel.value}`, {
      confirmButtonText: label,
      cancelButtonText: '取消',
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    if (tab.value === 'category') await updateDictCategory(row.id, { status: next });
    else if (tab.value === 'tag') await updateDictTag(row.id, { status: next });
    else await updateDictLocation(row.id, { status: next });
    ElMessage.success(`已${label}`);
    load();
  } catch (e) {
    ElMessage.error(e?.message || '操作失败');
  }
}

onMounted(load);
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.toolbar .muted {
  margin-left: auto;
  margin-right: 8px;
}

.ok {
  color: var(--lq-primary);
}

.off {
  color: var(--lq-danger);
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.error {
  color: var(--lq-danger);
  font-size: 12.5px;
}
</style>
