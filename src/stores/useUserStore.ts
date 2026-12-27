import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { initUserDatabase } from 'src/boot/database';
import { getUserProfile, saveUserProfile } from 'src/services/progressService';

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  xp: number;
  done: boolean;
}

export interface UserAchievementView {
  id: string;
  title: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export const useUserStore = defineStore('user', () => {
  const userName = ref('Learner');
  const avatar = ref('');
  const dailyGoalLessons = ref(1);
  const streakDays = ref(0);
  const totalXp = ref(0);
  const weeklyXp = ref(0);
  const totalLearnedWords = ref(0);
  const totalTimeSec = ref(0);
  const dailyActivity = ref<Record<string, { xp: number; time: number; done: boolean }>>({});
  const loadedLang = ref<string | null>(null);
  /** Видані досягнення: id → { unlocked_at, progress_value }. */
  const achievements = ref<Record<string, { unlocked_at: string; progress_value: number }>>({});

  const formattedTotalTime = computed(() => {
    const m = Math.round(totalTimeSec.value / 60);
    return m >= 60 ? `${Math.floor(m / 60)} г ${m % 60} хв` : `${m} хв`;
  });

  const xpToday = computed(() => {
    const today = localDateStr(new Date());
    return dailyActivity.value[today]?.xp || 0;
  });

  const dailyDone = computed(() => {
    const today = localDateStr(new Date());
    return !!dailyActivity.value[today]?.done;
  });

  const calendarDays = computed<CalendarDay[]>(() => {
    const out: CalendarDay[] = [];
    const now = new Date();
    for (let i = 34; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = localDateStr(d);
      const act = dailyActivity.value[key];
      out.push({ date: key, xp: act?.xp || 0, done: !!act?.done });
    }
    return out;
  });

  /** Завантажити лише профіль користувача (ім'я, аватар, ціль) — швидко при запуску. */
  async function loadProfile(langCode: string) {
    try {
      const prof = await getUserProfile(langCode);
      userName.value = prof.name;
      avatar.value = prof.avatar;
      dailyGoalLessons.value = prof.daily_goal_lessons;
    } catch (e) {
      console.warn('getUserProfile:', e);
    }
  }

  async function loadUserStats(langCode: string) {
    try {
      // Профіль із БД (ім'я, аватар, ціль)
      await loadProfile(langCode);
      const db = await initUserDatabase();
      const rows = await db.select<any[]>(
        'SELECT activity_date, xp_earned, time_spent_sec, daily_lesson_done FROM daily_activity WHERE lang_code = ?',
        [langCode],
      );
      const map: Record<string, { xp: number; time: number; done: boolean }> = {};
      let xp = 0;
      let time = 0;
      for (const r of rows) {
        map[r.activity_date] = {
          xp: Number(r.xp_earned) || 0,
          time: Number(r.time_spent_sec) || 0,
          done: !!r.daily_lesson_done,
        };
        xp += Number(r.xp_earned) || 0;
        time += Number(r.time_spent_sec) || 0;
      }
      totalXp.value = xp;
      totalTimeSec.value = time;
      dailyActivity.value = map;

      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      const from = localDateStr(weekAgo);
      weeklyXp.value = Object.entries(map)
        .filter(([d]) => d >= from)
        .reduce((s, [, v]) => s + v.xp, 0);

      // Стрік: кількість днів поспіль з активністю (від сьогодні або вчора)
      let streak = 0;
      const cur = new Date();
      const todayKey = localDateStr(cur);
      if (!map[todayKey]?.done) {
        cur.setDate(cur.getDate() - 1);
      }
      for (let i = 0; i < 3650; i++) {
        const key = localDateStr(cur);
        if (map[key]?.done) {
          streak++;
          cur.setDate(cur.getDate() - 1);
        } else {
          break;
        }
      }
      streakDays.value = streak;

      // Вивчені слова: терміни з mastery_level > 0 + закладки
      const terms = await db.select<any[]>(
        'SELECT term_key FROM user_terms WHERE lang_code = ? AND (mastery_level > 0 OR is_bookmarked = 1)',
        [langCode],
      );
      totalLearnedWords.value = terms.length;

      // Досягнення з БД
      try {
        const ach = await db.select<any[]>(
          'SELECT achievement_id, unlocked_at, progress_value FROM user_achievements WHERE lang_code = ?',
          [langCode],
        );
        const map: Record<string, { unlocked_at: string; progress_value: number }> = {};
        for (const a of ach) {
          map[a.achievement_id] = {
            unlocked_at: a.unlocked_at,
            progress_value: Number(a.progress_value) || 0,
          };
        }
        achievements.value = map;
      } catch {
        achievements.value = {};
      }
      loadedLang.value = langCode;
    } catch (e) {
      console.warn('Не вдалося завантажити статистику користувача:', e);
    }
  }

  /** Зберегти ім'я користувача (у user_profile). */
  async function updateUserName(name: string) {
    const lang = loadedLang.value || 'ainu';
    userName.value = name.trim() || 'Learner';
    try {
      await saveUserProfile(lang, { name: userName.value });
    } catch (e) {
      console.warn('updateUserName:', e);
    }
  }

  /** Зберегти аватар (data URL) у user_profile. */
  async function updateAvatar(dataUrl: string) {
    const lang = loadedLang.value || 'ainu';
    avatar.value = dataUrl;
    try {
      await saveUserProfile(lang, { avatar: dataUrl });
    } catch (e) {
      console.warn('updateAvatar:', e);
    }
  }

  /** Зберегти ім'я та аватар разом у user_profile. */
  async function updateProfile(patch: { name?: string; avatar?: string }) {
    const lang = loadedLang.value || 'ainu';
    const nextPatch: { name?: string; avatar?: string } = {};
    if (patch.name !== undefined) {
      userName.value = patch.name.trim() || 'Learner';
      nextPatch.name = userName.value;
    }
    if (patch.avatar !== undefined) {
      avatar.value = patch.avatar;
      nextPatch.avatar = patch.avatar;
    }
    try {
      await saveUserProfile(lang, nextPatch);
    } catch (e) {
      console.warn('updateProfile:', e);
    }
  }

  /** Зберегти ціль (уроків на день). */
  async function updateDailyGoal(goal: number) {
    const lang = loadedLang.value || 'ainu';
    dailyGoalLessons.value = goal;
    try {
      await saveUserProfile(lang, { daily_goal_lessons: goal });
    } catch (e) {
      console.warn('updateDailyGoal:', e);
    }
  }

  return {
    userName,
    avatar,
    dailyGoalLessons,
    streakDays,
    totalXp,
    weeklyXp,
    totalLearnedWords,
    totalTimeSec,
    formattedTotalTime,
    dailyActivity,
    achievements,
    loadedLang,
    xpToday,
    dailyDone,
    calendarDays,
    loadProfile,
    loadUserStats,
    updateUserName,
    updateAvatar,
    updateProfile,
    updateDailyGoal,
  };
});

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
