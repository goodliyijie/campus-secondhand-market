<template>
  <AuthShell>
    <div class="card-head">
      <h2>登录</h2>
      <p>{{ disabled ? '该学号已被管理员停用' : '使用学号登录，注册后学号不可修改' }}</p>
    </div>

    <!-- 账号禁用：整卡替换，不显示输入框（文档 3.1.3 第 3 步） -->
    <div v-if="disabled" class="state-card">
      <span class="state-mark">!</span>
      <h3>账号已被禁用</h3>
      <p>你的学号已被管理员停用，无法登录平台。如认为是误操作，请联系学生会或宿管审核员申诉。</p>
      <el-button type="primary" plain @click="resetDisabled">换用其他学号</el-button>
    </div>

    <el-form
      v-else
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      hide-required-asterisk
      @submit.prevent="submit"
    >
      <el-form-item label="学号" prop="studentNo" :error="fieldErrors.studentNo || ''">
        <el-input
          v-model.trim="form.studentNo"
          maxlength="12"
          placeholder="10–12 位数字学号"
          autocomplete="username"
          clearable
        />
      </el-form-item>

      <el-form-item label="密码" prop="password" :error="fieldErrors.password || ''">
        <el-input
          v-model="form.password"
          type="password"
          maxlength="20"
          show-password
          placeholder="8–20 位密码"
          autocomplete="current-password"
          @keyup.enter="submit"
        />
      </el-form-item>

      <el-alert
        v-if="locked"
        :title="`账号已临时锁定，剩余 ${lockText} 后可再次尝试`"
        type="warning"
        :closable="false"
        show-icon
        class="form-alert"
      />
      <el-alert
        v-else-if="hint"
        :title="hint"
        :type="hintType"
        :closable="false"
        show-icon
        class="form-alert"
      />

      <el-button
        type="primary"
        class="submit-btn"
        :loading="loading"
        :disabled="locked"
        @click="submit"
      >
        {{ locked ? `锁定中 ${lockText}` : '登录' }}
      </el-button>
    </el-form>

    <p class="auth-switch">
      还没有账号？<router-link to="/register">用学号注册</router-link>
    </p>

    <div class="demo-box">
      <strong>演示账号</strong>
      管理员 <code>20261201041</code> / <code>admin@12345</code><br />
      学生 <code>20261201001</code> / <code>student@123</code>
    </div>
  </AuthShell>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '../components/AuthShell.vue';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const formRef = ref(null);
const loading = ref(false);
const locked = ref(false);
const lockRemaining = ref(0);
const disabled = ref(false);
const hint = ref('');
const hintType = ref('error');
const fieldErrors = reactive({ studentNo: '', password: '' });

const form = reactive({ studentNo: '', password: '' });

const rules = {
  studentNo: [
    { required: true, message: '请输入学号', trigger: 'blur' },
    { pattern: /^\d{10,12}$/, message: '学号需为 10–12 位数字', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 8, max: 20, message: '密码需为 8–20 位', trigger: 'blur' }
  ]
};

const lockText = computed(() => {
  const total = Math.max(0, lockRemaining.value);
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
});

let lockTimer = null;

function startLock(seconds) {
  lockRemaining.value = Math.max(1, Number(seconds) || 900);
  locked.value = true;
  clearInterval(lockTimer);
  lockTimer = setInterval(() => {
    lockRemaining.value -= 1;
    if (lockRemaining.value <= 0) {
      clearInterval(lockTimer);
      locked.value = false;
      hint.value = '锁定已解除，可以重新登录';
      hintType.value = 'info';
    }
  }, 1000);
}

function resetDisabled() {
  disabled.value = false;
  form.studentNo = '';
  form.password = '';
  fieldErrors.studentNo = '';
  fieldErrors.password = '';
  hint.value = '';
}

function applyServerError(error) {
  const subCode = error?.code;
  const data = error?.data ?? {};

  if (subCode === 1004) {
    disabled.value = true;
    hint.value = '';
    return;
  }

  if (subCode === 1003) {
    startLock(data.remainingSeconds);
    hint.value = error.message;
    hintType.value = 'warning';
    return;
  }

  if (subCode === 1002) {
    form.password = '';
    hint.value = data.attemptsLeft
      ? `学号或密码错误，还可尝试 ${data.attemptsLeft} 次`
      : '学号或密码错误';
    hintType.value = 'error';
    return;
  }

  if (data.fields && typeof data.fields === 'object') {
    Object.assign(fieldErrors, { studentNo: '', password: '', ...data.fields });
    hint.value = '请检查标红的字段';
    hintType.value = 'error';
    return;
  }

  hint.value = error?.message || '登录失败，请稍后再试';
  hintType.value = 'error';
}

async function submit() {
  if (loading.value || locked.value || disabled.value) return;

  fieldErrors.studentNo = '';
  fieldErrors.password = '';
  hint.value = '';

  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    const data = await auth.login({ studentNo: form.studentNo, password: form.password });
    ElMessage.success('登录成功');
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
    await router.replace(redirect || data.homePath);
  } catch (error) {
    applyServerError(error);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (route.query.expired === '1') {
    hint.value = '登录状态已过期，请重新登录';
    hintType.value = 'info';
  } else if (route.query.registered === '1') {
    hint.value = '注册成功，请使用学号登录';
    hintType.value = 'success';
  } else if (route.query.changed === '1') {
    hint.value = '密码已修改，请重新登录';
    hintType.value = 'success';
  }
});

onBeforeUnmount(() => clearInterval(lockTimer));
</script>
