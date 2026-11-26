<template>
  <AuthShell>
    <div class="card-head">
      <h2>注册</h2>
      <p>学号与真实姓名需与班级名单完全一致，否则不允许建号</p>
    </div>

    <el-form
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
          clearable
        />
      </el-form-item>

      <el-form-item label="真实姓名" prop="realName" :error="fieldErrors.realName || ''">
        <el-input v-model.trim="form.realName" maxlength="30" placeholder="与学籍一致的姓名" />
      </el-form-item>

      <el-form-item label="密码" prop="password" :error="fieldErrors.password || ''">
        <el-input
          v-model="form.password"
          type="password"
          maxlength="20"
          show-password
          placeholder="8–20 位，需同时包含字母与数字"
        />
      </el-form-item>

      <el-form-item label="确认密码" prop="confirmPassword">
        <el-input
          v-model="form.confirmPassword"
          type="password"
          maxlength="20"
          show-password
          placeholder="再次输入密码"
          @keyup.enter="submit"
        />
      </el-form-item>

      <el-form-item label="楼栋（选填）" prop="building">
        <el-input v-model.trim="form.building" maxlength="30" placeholder="如：东区 6 号楼" />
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
        注册并返回登录
      </el-button>
    </el-form>

    <p class="auth-switch">
      已经有账号？<router-link to="/login">直接登录</router-link>
    </p>
  </AuthShell>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '../components/AuthShell.vue';
import { authApi } from '../api/auth.js';

const router = useRouter();
const formRef = ref(null);
const loading = ref(false);
const hint = ref('');
const hintType = ref('error');
const fieldErrors = reactive({ studentNo: '', realName: '', password: '' });

const form = reactive({
  studentNo: '',
  realName: '',
  password: '',
  confirmPassword: '',
  building: ''
});

const validateConfirm = (rule, value, callback) => {
  if (!value) return callback(new Error('请再次输入密码'));
  if (value !== form.password) return callback(new Error('两次输入的密码不一致'));
  return callback();
};

const validateStrength = (rule, value, callback) => {
  if (!value || value.length < 8 || value.length > 20) {
    return callback(new Error('密码需为 8–20 位'));
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return callback(new Error('密码需同时包含字母与数字'));
  }
  return callback();
};

const rules = {
  studentNo: [
    { required: true, message: '请输入学号', trigger: 'blur' },
    { pattern: /^\d{10,12}$/, message: '学号需为 10–12 位数字', trigger: 'blur' }
  ],
  realName: [
    { required: true, message: '请输入真实姓名', trigger: 'blur' },
    { min: 2, max: 30, message: '姓名需为 2–30 个字符', trigger: 'blur' }
  ],
  password: [{ required: true, validator: validateStrength, trigger: 'blur' }],
  confirmPassword: [{ required: true, validator: validateConfirm, trigger: 'blur' }],
  building: [{ max: 30, message: '楼栋不超过 30 个字符', trigger: 'blur' }]
};

function applyServerError(error) {
  const data = error?.data ?? {};
  if (data.fields && typeof data.fields === 'object') {
    Object.assign(fieldErrors, { studentNo: '', realName: '', password: '', ...data.fields });
  } else if (data.field) {
    fieldErrors[data.field] = error.message;
  }
  hint.value = error?.message || '注册失败，请稍后再试';
  hintType.value = error?.code === 422 ? 'warning' : 'error';
}

async function submit() {
  if (loading.value) return;
  hint.value = '';
  fieldErrors.studentNo = '';
  fieldErrors.realName = '';
  fieldErrors.password = '';

  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    await authApi.register({
      studentNo: form.studentNo,
      realName: form.realName,
      password: form.password,
      building: form.building
    });
    ElMessage.success('注册成功，请使用学号登录');
    await router.replace({ path: '/login', query: { registered: '1' } });
  } catch (error) {
    applyServerError(error);
  } finally {
    loading.value = false;
  }
}
</script>
