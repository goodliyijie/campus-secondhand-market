<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>用户管理</h2>
          <span>禁用即时生效，角色变更后需重新登录</span>
        </div>

        <div class="filters">
          <el-input
            v-model="keyword"
            placeholder="学号 / 昵称 / 姓名"
            clearable
            style="width: 220px"
            @keyup.enter="reload"
          />
          <el-select v-model="role" style="width: 130px" @change="reload">
            <el-option label="全部角色" value="" />
            <el-option label="学生" value="student" />
            <el-option label="审核员" value="auditor" />
            <el-option label="管理员" value="admin" />
          </el-select>
          <el-select v-model="status" style="width: 130px" @change="reload">
            <el-option label="全部状态" value="" />
            <el-option label="正常" value="active" />
            <el-option label="已禁用" value="disabled" />
          </el-select>
          <el-button type="primary" @click="reload">搜索</el-button>
          <span class="muted">共 {{ total }} 位用户</span>
        </div>

        <el-skeleton v-if="loading" :rows="5" animated />

        <el-result v-else-if="error" icon="error" title="用户列表加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <el-empty v-else-if="!list.length" description="没有符合条件的用户" />

        <el-table v-else :data="list" border stripe>
          <el-table-column prop="studentNo" label="学号" width="130" />
          <el-table-column prop="nickname" label="昵称" width="120" />
          <el-table-column prop="realName" label="姓名" width="100" />

          <el-table-column label="角色" width="110">
            <template #default="{ row }">
              <el-tag :type="row.role === 'admin' ? 'danger' : row.role === 'auditor' ? 'warning' : 'info'" size="small">
                {{ ROLE_LABELS[row.role] || row.role }}
              </el-tag>
            </template>
          </el-table-column>

          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <span :class="row.status === 'active' ? 'ok' : 'off'">
                {{ row.status === 'active' ? '正常' : '已禁用' }}
              </span>
            </template>
          </el-table-column>

          <el-table-column label="信用 / 口碑" width="120">
            <template #default="{ row }">
              {{ row.creditScore }} / {{ row.rating.toFixed(2) }}
            </template>
          </el-table-column>

          <el-table-column prop="completedOrders" label="完成单" width="80" />

          <el-table-column label="最近活跃" width="120">
            <template #default="{ row }">{{ row.lastActiveAt ? formatTime(row.lastActiveAt) : '从未' }}</template>
          </el-table-column>

          <el-table-column label="操作" width="260" fixed="right">
            <template #default="{ row }">
              <el-button
                size="small"
                :disabled="row.role === 'admin'"
                @click="toggleStatus(row)"
              >{{ row.status === 'active' ? '禁用' : '启用' }}</el-button>

              <el-select
                :model-value="row.role"
                size="small"
                style="width: 92px; margin: 0 6px"
                :disabled="row.role === 'admin'"
                @change="(value) => changeRole(row, value)"
              >
                <el-option label="学生" value="student" />
                <el-option label="审核员" value="auditor" />
              </el-select>

              <el-button size="small" :disabled="row.role === 'admin'" @click="resetPassword(row)">重置密码</el-button>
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

    <el-dialog v-model="passwordVisible" title="临时密码" width="420px">
      <p class="muted">请把下面的临时密码告知本人，登录后会被强制修改。</p>
      <div class="temp-password">{{ tempPassword }}</div>
      <template #footer>
        <el-button type="primary" @click="passwordVisible = false">我已记录</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../../components/AppHeader.vue';
import { ROLE_LABELS, listUsers, resetUserPassword, setUserRole, setUserStatus } from '../../api/admin.js';

const keyword = ref('');
const role = ref('');
const status = ref('');
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const loading = ref(false);
const error = ref('');

const passwordVisible = ref(false);
const tempPassword = ref('');

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())}`;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await listUsers({
      keyword: keyword.value,
      role: role.value,
      status: status.value,
      page: page.value,
      pageSize
    });
    list.value = data.list || [];
    total.value = data.total || 0;
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

function reload() {
  page.value = 1;
  load();
}

async function toggleStatus(row) {
  const next = row.status === 'active' ? 'disabled' : 'active';
  const label = next === 'disabled' ? '禁用' : '启用';
  try {
    await ElMessageBox.confirm(`确认${label}「${row.nickname}」的账号？`, `${label}账号`, {
      confirmButtonText: label,
      cancelButtonText: '取消',
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await setUserStatus(row.id, next);
    ElMessage.success(`已${label}`);
    load();
  } catch (e) {
    ElMessage.error(e?.message || '操作失败');
  }
}

async function changeRole(row, value) {
  if (value === row.role) return;
  try {
    await ElMessageBox.confirm(`把「${row.nickname}」改为${ROLE_LABELS[value]}？对方需要重新登录。`, '调整角色', {
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  try {
    await setUserRole(row.id, value);
    ElMessage.success('角色已调整');
    load();
  } catch (e) {
    ElMessage.error(e?.message || '操作失败');
  }
}

async function resetPassword(row) {
  try {
    await ElMessageBox.confirm(`重置「${row.nickname}」的密码？原会话会立即失效。`, '重置密码', {
      confirmButtonText: '重置',
      cancelButtonText: '取消',
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    const data = await resetUserPassword(row.id);
    tempPassword.value = data.tempPassword;
    passwordVisible.value = true;
  } catch (e) {
    ElMessage.error(e?.message || '重置失败');
  }
}

onMounted(load);
</script>

<style scoped>
.filters {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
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

.temp-password {
  font-family: Consolas, monospace;
  font-size: 26px;
  letter-spacing: 3px;
  text-align: center;
  padding: 16px;
  background: var(--lq-primary-soft);
  border-radius: 10px;
  color: var(--lq-primary-dark);
  font-weight: 700;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
</style>
