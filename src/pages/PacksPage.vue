<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="eyebrow">{{ t('packs.switchCourse') }}</div>
        <div class="page-title">{{ t('packs.title') }}</div>
      </div>
      <q-btn round flat class="glass-card" icon="arrow_back" @click="$router.back()" />
    </div>

    <q-btn
      rounded
      class="btn-gold full-width q-py-md q-mb-md"
      icon="upload_file"
      :label="t('packs.import')"
      :loading="importing"
      @click="onImport"
    />

    <div v-if="importedCode" class="glass-card q-pa-sm q-mb-md text-positive text-center">
      {{ t('packs.imported', { code: importedCode }) }}
    </div>
    <div v-if="importError" class="glass-card q-pa-sm q-mb-md text-negative text-center">
      {{ t('packs.importError', { msg: importError }) }}
    </div>

    <div class="glass-card q-pa-md q-mb-md text-caption text-muted" v-html="t('packs.hint')" />

    <div class="text-subtitle1 text-weight-bold q-mb-sm">
      {{ t('packs.installed') }}
    </div>
    <div v-if="!packs.length" class="text-center text-muted q-pa-md">
      {{ t('packs.noPacks') }}
    </div>
    <div v-else class="column q-gutter-y-sm">
      <div
        v-for="pack in packs"
        :key="pack.lang_code"
        class="glass-card q-pa-md row items-center justify-between"
      >
        <div>
          <div class="text-weight-bold">
            {{ loc(pack.name_uk, pack.name_en) }}
            <q-badge v-if="pack.lang_code === app.activeLang" color="positive" class="q-ml-sm">
              {{ t('packs.active') }}
            </q-badge>
          </div>
          <div class="text-caption text-muted">{{ pack.lang_code }} · {{ pack.db_filename }}</div>
        </div>
        <q-btn
          v-if="pack.lang_code !== app.activeLang"
          flat
          dense
          color="accent"
          :label="t('packs.activate')"
          @click="activate(pack.lang_code)"
        />
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  getActiveLangCode,
  initUserDatabase,
  isTauriRuntime,
  setActiveLangCode,
} from 'src/boot/database';
import { usePackImporter } from 'src/composables/usePackImporter';
import { useAppStore } from 'src/stores/useAppStore';

const { t, locale } = useI18n();
const app = useAppStore();
const { importPackFromFile } = usePackImporter();

const packs = ref<any[]>([]);
const importing = ref(false);
const importedCode = ref('');
const importError = ref('');

function loc(uk?: string, en?: string): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

async function refresh() {
  try {
    const db = await initUserDatabase();
    packs.value = await db.select<any[]>('SELECT * FROM installed_packs ORDER BY lang_code ASC');
  } catch (e) {
    console.warn(e);
  }
  // Вбудована мова завжди присутня
  if (!packs.value.some((p) => p.lang_code === 'ainu')) {
    packs.value.unshift({
      lang_code: 'ainu',
      name_uk: 'Айну',
      name_en: 'Ainu',
      db_filename: 'ainu.sqlite',
    });
  }
}

async function onImport() {
  importing.value = true;
  importError.value = '';
  importedCode.value = '';
  try {
    const code = await importPackFromFile();
    if (code) {
      importedCode.value = code;
      await refresh();
      if (!isTauriRuntime()) return;
    }
  } catch (e: any) {
    importError.value = e?.message || String(e);
  } finally {
    importing.value = false;
  }
}

async function activate(code: string) {
  app.setActiveLang(code);
  await setActiveLangCode(code);
  window.dispatchEvent(new CustomEvent('paleoquest:lang-changed', { detail: code }));
}

onMounted(async () => {
  app.setActiveLang(await getActiveLangCode());
  await refresh();
});
</script>
