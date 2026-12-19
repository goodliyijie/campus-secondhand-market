<!-- [AI-GENERATED] 本页面由 AI 增加图片上传、编辑模式和上传后回显功能，相关块已标注。 -->
<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <!-- [AI-GENERATED] 编辑/发布双模式标题 -->
          <h2>{{ isEdit ? '编辑闲置' : '发布闲置' }}</h2>
          <span>{{ isEdit ? '修改保存后重新进入待审核' : '提交后进入待审核，审核通过才会上架' }}</span>
        </div>

        <el-form :model="form" label-width="92px" class="publish-form" @submit.prevent>
          <el-form-item label="标题" required :error="errors.title">
            <el-input v-model="form.title" maxlength="60" show-word-limit placeholder="如：考研数学 660 题 第 3 版（含笔记）" />
          </el-form-item>

          <el-form-item label="分类" required :error="errors.categoryId">
            <el-cascader
              v-model="form.categoryPath"
              :options="categoryOptions"
              :props="{ value: 'id', label: 'name', children: 'children', emitPath: true }"
              placeholder="请选择二级分类"
              style="width: 320px"
              @change="onCategoryChange"
            />
          </el-form-item>

          <el-form-item label="价格" required :error="errors.price">
            <el-input v-model="form.price" placeholder="0.00" style="width: 160px">
              <template #prepend>¥</template>
            </el-input>
            <span class="field-tip">0 元请把出售类型选为「免费赠送」</span>
          </el-form-item>

          <el-form-item label="原价" :error="errors.originalPrice">
            <el-input v-model="form.originalPrice" placeholder="选填" style="width: 160px">
              <template #prepend>¥</template>
            </el-input>
          </el-form-item>

          <el-form-item label="成色" required :error="errors.conditionLevel">
            <el-select v-model="form.conditionLevel" style="width: 160px">
              <el-option v-for="(label, key) in CONDITION_LABELS" :key="key" :label="label" :value="key" />
            </el-select>
          </el-form-item>

          <el-form-item label="出售类型">
            <el-select v-model="form.saleType" style="width: 160px">
              <el-option v-for="(label, key) in SALE_TYPE_LABELS" :key="key" :label="label" :value="key" />
            </el-select>
          </el-form-item>

          <el-form-item label="所在楼栋" required :error="errors.building">
            <el-input v-model="form.building" placeholder="如：东区6号楼" style="width: 220px" />
          </el-form-item>

          <el-form-item label="图片" required :error="errors.images">
            <div class="image-area">
              <div v-for="(url, idx) in form.images" :key="url + idx" class="image-item">
                <img :src="url" :alt="`图 ${idx + 1}`" />
                <button type="button" class="remove" @click="removeImage(idx)">×</button>
              </div>
              <!-- [AI-GENERATED] 图片上传与回显 -->
              <div v-if="form.images.length < 6" class="image-add">
                <el-upload
                  :show-file-list="false"
                  :multiple="false"
                  :http-request="handleImageUpload"
                  :before-upload="beforeImageUpload"
                  :disabled="form.images.length >= 6 || uploading"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                >
                  <el-button :loading="uploading" :disabled="form.images.length >= 6">上传图片</el-button>
                </el-upload>
                <el-button size="small" text @click="useDemoImage">用示例图</el-button>
              </div>
            </div>
            <div class="field-tip">支持 JPG / PNG / WebP / GIF，单张不超过 4MB；至少 1 张、最多 6 张</div>
          </el-form-item>

          <el-form-item label="标签" :error="errors.tagIds">
            <div class="tag-area">
              <el-checkbox
                v-for="tag in tags"
                :key="tag.id"
                v-model="selectedTagIds"
                :value="tag.id"
                :disabled="selectedTagIds.length >= 3 && !selectedTagIds.includes(tag.id)"
              >{{ tag.name }}</el-checkbox>
            </div>
            <div class="field-tip">最多选 3 个，已选 {{ selectedTagIds.length }} 个</div>
          </el-form-item>

          <el-form-item label="交割方式" required :error="errors.deliveryMode">
            <el-checkbox v-model="form.pickup" :disabled="form.isBulky">自提点交付</el-checkbox>
            <el-checkbox v-model="form.meet">当面交付</el-checkbox>
            <div v-if="form.isBulky" class="field-tip warn">大件商品不支持自提点，必须选择当面交付</div>
          </el-form-item>

          <el-form-item v-if="form.meet" label="面交时段" :error="errors.meetSlots">
            <el-checkbox-group v-model="form.meetSlots">
              <el-checkbox value="weekday_pm">工作日晚上</el-checkbox>
              <el-checkbox value="weekend_day">周末白天</el-checkbox>
              <el-checkbox value="weekend_pm">周末晚上</el-checkbox>
            </el-checkbox-group>
          </el-form-item>

          <el-form-item label="大件">
            <el-checkbox v-model="form.isBulky" @change="onBulkyChange">需要搬运（大件）</el-checkbox>
            <span class="field-tip">勾选后买家不能选自提点</span>
          </el-form-item>

          <el-form-item label="描述">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="4"
              maxlength="500"
              show-word-limit
              placeholder="补充版本、瑕疵、取货时间等"
            />
          </el-form-item>

          <!-- [AI-GENERATED] 发布/编辑提交按钮 -->
          <el-form-item>
            <el-button type="primary" :loading="submitting" @click="submit">
              {{ isEdit ? '保存修改' : '提交审核' }}
            </el-button>
            <el-button @click="$router.push(cancelTarget)">取消</el-button>
          </el-form-item>
        </el-form>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
// [AI-GENERATED] 上传、编辑和图片校验相关导入
import {
  CONDITION_LABELS,
  SALE_TYPE_LABELS,
  IMAGE_MAX_BYTES,
  IMAGE_MIME_TYPES,
  createItem,
  getItem,
  listCategories,
  listTags,
  updateItem,
  uploadImage
} from '../api/item.js';
import { useAuthStore } from '../stores/auth.js';

// [AI-GENERATED] 编辑模式的路由参数和状态
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const editingId = route.params.id ? Number(route.params.id) : null;
const isEdit = editingId !== null;
const cancelTarget = isEdit ? '/me/items' : '/';

const categories = ref([]);
const tags = ref([]);
const selectedTagIds = ref([]);
const uploading = ref(false);
const submitting = ref(false);
const errors = reactive({});

const form = reactive({
  title: '',
  categoryPath: [],
  price: '',
  originalPrice: '',
  conditionLevel: 'good',
  saleType: 'normal',
  building: auth.user?.building || '',
  images: [],
  pickup: true,
  meet: false,
  meetSlots: [],
  isBulky: false,
  description: ''
});

const categoryOptions = computed(() => categories.value);

async function loadDictionary() {
  try {
    const [catData, tagData] = await Promise.all([listCategories(), listTags('item')]);
    categories.value = catData.tree || [];
    tags.value = tagData.list || [];
  } catch (e) {
    ElMessage.error(e?.message || '字典加载失败');
  }
}

function onCategoryChange() {
  delete errors.categoryId;
}

function onBulkyChange(checked) {
  if (checked) {
    form.pickup = false;
    form.meet = true;
    if (!form.meetSlots.length) form.meetSlots = ['weekend_day'];
  }
}

// [AI-GENERATED] 编辑回填、图片上传和上传后回显逻辑
function findCategoryPath(nodes, id, trail = []) {
  for (const node of nodes) {
    const next = [...trail, node.id];
    if (node.id === id) return next;
    if (node.children?.length) {
      const found = findCategoryPath(node.children, id, next);
      if (found.length) return found;
    }
  }
  return [];
}

async function loadItem() {
  try {
    const data = await getItem(editingId);
    if (data.sellerId !== auth.user?.id) {
      ElMessage.error('只能编辑自己发布的商品');
      router.replace('/me/items');
      return;
    }
    if (!['pending', 'on_sale', 'offline', 'rejected'].includes(data.status)) {
      ElMessage.warning('当前状态的商品不可编辑');
      router.replace('/me/items');
      return;
    }

    form.title = data.title;
    form.categoryPath = findCategoryPath(categories.value, data.categoryId);
    if (!form.categoryPath.length) form.categoryPath = [data.categoryId];
    form.price = String(data.price ?? '');
    form.originalPrice = data.originalPrice === null ? '' : String(data.originalPrice);
    form.conditionLevel = data.conditionLevel;
    form.saleType = data.saleType;
    form.building = data.building;
    form.images = [...(data.images || [])];
    form.pickup = data.deliveryMode.includes('pickup');
    form.meet = data.deliveryMode.includes('meet');
    form.meetSlots = [...(data.meetSlots || [])];
    form.isBulky = data.isBulky;
    form.description = data.description || '';
    selectedTagIds.value = (data.tags || []).map((tag) => tag.id);
  } catch (e) {
    ElMessage.error(e?.message || '商品加载失败');
    router.replace('/me/items');
  }
}

function beforeImageUpload(file) {
  if (form.images.length >= 6) {
    ElMessage.warning('最多 6 张图片');
    return false;
  }
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    ElMessage.warning('仅支持 JPG / PNG / WebP / GIF 图片');
    return false;
  }
  if (file.size > IMAGE_MAX_BYTES) {
    ElMessage.warning('单张图片不能超过 4MB');
    return false;
  }
  return true;
}

async function handleImageUpload(options) {
  uploading.value = true;
  try {
    const data = await uploadImage(options.file);
    if (form.images.length >= 6) {
      ElMessage.warning('最多 6 张图片');
      options.onError?.(new Error('最多 6 张图片'));
      return;
    }
    form.images.push(data.url);
    delete errors.images;
    ElMessage.success('图片上传成功');
    options.onSuccess?.(data);
  } catch (e) {
    ElMessage.error(e?.message || '图片上传失败');
    options.onError?.(e);
  } finally {
    uploading.value = false;
  }
}

function useDemoImage() {
  if (form.images.length >= 6) {
    ElMessage.warning('最多 6 张图片');
    return;
  }
  form.images.push('/uploads/demo-book.svg');
  delete errors.images;
}

function removeImage(idx) {
  form.images.splice(idx, 1);
}

function validate() {
  Object.keys(errors).forEach((key) => delete errors[key]);
  if (!form.title.trim() || form.title.trim().length < 4) errors.title = '标题需为 4–60 个字符';
  const categoryId = form.categoryPath[form.categoryPath.length - 1];
  if (!categoryId) errors.categoryId = '请选择商品分类';
  if (form.price === '' || Number(form.price) < 0) errors.price = '请填写价格';
  if (!form.building.trim()) errors.building = '请填写所在楼栋';
  if (!form.images.length) errors.images = '至少添加 1 张图片';
  if (!form.pickup && !form.meet) errors.deliveryMode = '请至少选择一种交割方式';
  if (form.meet && !form.meetSlots.length) errors.meetSlots = '开启面交需选择时段';
  return Object.keys(errors).length === 0;
}

async function submit() {
  if (!validate()) {
    ElMessage.warning('请检查表单中标红的字段');
    return;
  }

  const categoryId = form.categoryPath[form.categoryPath.length - 1];
  const deliveryMode = [];
  if (form.pickup) deliveryMode.push('pickup');
  if (form.meet) deliveryMode.push('meet');

  // [AI-GENERATED] 发布/编辑共用的提交载荷
  const payload = {
    title: form.title.trim(),
    categoryId,
    price: Number(form.price),
    originalPrice: form.originalPrice === '' ? undefined : Number(form.originalPrice),
    conditionLevel: form.conditionLevel,
    saleType: form.saleType,
    building: form.building.trim(),
    images: form.images,
    deliveryMode,
    meetSlots: form.meet ? form.meetSlots : [],
    isBulky: form.isBulky,
    tagIds: selectedTagIds.value,
    description: form.description
  };

  submitting.value = true;
  try {
    // [AI-GENERATED] 编辑模式调用更新接口，发布模式调用创建接口
    const data = isEdit ? await updateItem(editingId, payload) : await createItem(payload);
    ElMessage.success(isEdit ? '已保存，等待重新审核' : '已提交审核，通过后自动上架');
    router.push(isEdit ? '/me/items' : `/items/${data.itemId}`);
  } catch (e) {
    const fields = e?.data?.fields;
    if (fields) {
      Object.assign(errors, fields);
      ElMessage.warning('有字段未通过校验');
    } else {
      ElMessage.error(e?.message || '发布失败');
    }
  } finally {
    submitting.value = false;
  }
}

// [AI-GENERATED] 编辑模式先加载字典再回填商品
onMounted(async () => {
  await loadDictionary();
  if (isEdit) await loadItem();
});
</script>

<style scoped>
.panel-title {
  align-items: flex-end;
}

.publish-form {
  max-width: 720px;
}

.field-tip {
  color: var(--lq-ink-2);
  font-size: 12px;
  margin-left: 8px;
}

.field-tip.warn {
  color: var(--lq-danger);
}

.image-area {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.image-item {
  position: relative;
  width: 92px;
  height: 92px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--lq-line);
}

.image-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: rgba(29, 43, 38, 0.65);
  color: #fff;
  cursor: pointer;
  line-height: 1;
}

.image-add {
  width: 220px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.image-add-actions {
  display: flex;
  gap: 6px;
}

.tag-area {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
}
</style>
