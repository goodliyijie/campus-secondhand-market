<template>
  <div class="app-shell">
    <AppHeader />
    <main class="app-main" style="max-width: 560px">
      <section class="panel">
        <div class="panel-title">
          <h2>{{ forced ? '请先修改初始密码' : '修改密码' }}</h2>
          <span>改密后所有登录会话立即失效</span>
        </div>

        <el-alert
          v-if="forced"
          title="当前账号由管理员重置过密码，首次登录必须修改后才能继续使用"
          type="warning"
          :closable="false"
          show-icon
          class="form-alert"
        />

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          hide-required-asterisk
          @submit.prevent="submit"
        >
          <el-form-item label="当前密码" prop="oldPassword" :error="fieldErrors.oldPassword || ''">
            <el-input v-model="form.oldPassword" type="password" show-password maxlength="20" />
          </el-form-item>
          <el-form-item label="新密码" prop="newPassword" :error="fieldErrors.newPassword || ''">
            <el-input
              v-model="form.newPassword"
              type="password"
              show-password
              maxlength="20"
              placeholder="8–20 位，需同时包含字母与数字"
            />
          </el-form-item>
          <el-form-item label="确认新密码" prop="confirmPassword">
            <el-input
              v-model="form.confirmPassword"
              type="password"
              show-password
              maxlength="20"
              @keyup.enter="submit"
            />
          </el-form-item>

          <el-alert
            v-if="hint"
            :title="hint"
            :type="hintType"
            :closable="false"
            show-icon
            class="form-alert"
          />

          <el-button type="primary" class="submit-btn" :loading="loading" @click="submit">
            确认修改
          </el-button>
        </el-form>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const formRef = ref(null);
const loading = ref(false);
const hint = ref('');
const hintType = ref('error');
const fieldErrors = reactive({ oldPassword: '', newPassword: '' });
const forced = computed(() => route.query.forced === '1' || auth.mustChangePassword);

const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' });

const validateStrength = (rule, value, callback) => {
  if (!value || value.length < 8 || value.length > 20) {
    return callback(new Error('密码需为 8–20 位'));
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return callback(new Error('密码需同时包含字母与数字'));
  }
  return callback();
};

const validateConfirm = (rule, value, callback) => {
  if (!value) return callback(new Error('请再次输入新密码'));
  if (value !== form.newPassword) return callback(new Error('两次输入的密码不一致'));
  return callback();
};

const rules = {
  oldPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' },
    { min: 8, max: 20, message: '密码需为 8–20 位', trigger: 'blur' }
  ],
  newPassword: [{ required: true, validator: validateStrength, trigger: 'blur' }],
  confirmPassword: [{ required: true, validator: validateConfirm, trigger: 'blur' }]
};

async function submit() {
  if (loading.value) return;
  hint.value = '';
  fieldErrors.oldPassword = '';
  fieldErrors.newPassword = '';

  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    await auth.changePassword({
      oldPassword: form.oldPassword,
      newPassword: form.newPassword
    });
    ElMessage.success('密码已修改，请重新登录');
    await router.replace({ path: '/login', query: { changed: '1' } });
  } catch (error) {
    const data = error?.data ?? {};
    if (data.fields && typeof data.fields === 'object') {
      Object.assign(fieldErrors, { oldPassword: '', newPassword: '', ...data.fields });
    } else if (data.field) {
      fieldErrors[data.field] = error.message;
    }
    hint.value = error?.message || '修改失败，请稍后再试';
    hintType.value = 'error';
  } finally {
    loading.value = false;
  }
}
</script>
