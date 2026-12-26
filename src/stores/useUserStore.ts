import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { initUserDatabase } from "src/boot/database";

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  xp: number;
  done: boolean;
}

export const useUserStore = defineStore("user", () => {
  const userName = ref("Learner");
  const streakDays = ref(0);
  const totalXp = ref(0);
  const weeklyXp = ref(0);
  const totalLearnedWords = ref(0);
  const totalTimeSec = ref(0);
  const dailyActivity = ref<
    Record<string, { xp: number; time: number; done: boolean }>
  >({});
  const loadedLang = ref<string | null>(null);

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

  async function loadUserStats(langCode: string) {
    try {
      const db = await initUserDatabase();
      const rows = await db.select<any[]>(
        "SELECT activity_date, xp_earned, time_spent_sec, daily_lesson_done FROM daily_activity WHERE lang_code = ?",
        [langCode],
      );
      const map: Record<string, { xp: number; time: number; done: boolean }> =
        {};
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
        "SELECT term_key FROM user_terms WHERE lang_code = ? AND (mastery_level > 0 OR is_bookmarked = 1)",
        [langCode],
      );
      totalLearnedWords.value = terms.length;
      loadedLang.value = langCode;
    } catch (e) {
      console.warn("Не вдалося завантажити статистику користувача:", e);
    }
  }

  return {
    userName,
    streakDays,
    totalXp,
    weeklyXp,
    totalLearnedWords,
    totalTimeSec,
    formattedTotalTime,
    dailyActivity,
    loadedLang,
    xpToday,
    dailyDone,
    calendarDays,
    loadUserStats,
  };
});

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
