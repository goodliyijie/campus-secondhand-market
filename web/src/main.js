import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import 'element-plus/dist/index.css';

import App from './App.vue';
import router from './router/index.js';
import { setTokenProvider } from './api/http.js';
import { useAuthStore } from './stores/auth.js';
import './styles/main.css';

const app = createApp(App);

app.use(createPinia());
// access token 只存内存（Pinia），绝不写 localStorage（文档 3.1.5）
setTokenProvider(() => useAuthStore().accessToken);
app.use(router);
app.use(ElementPlus, { locale: zhCn });

app.mount('#app');
