import { createRouter, createWebHashHistory } from 'vue-router';
import HomePage from 'src/pages/HomePage.vue';
import MapPage from 'src/pages/MapPage.vue';
import ReviewPage from 'src/pages/ReviewPage.vue';
import TextsPage from 'src/pages/TextsPage.vue';
import ProfilePage from 'src/pages/ProfilePage.vue';
import PacksPage from 'src/pages/PacksPage.vue';
import ChallengePage from 'src/pages/ChallengePage.vue';
import LessonRunnerPage from 'src/pages/LessonRunnerPage.vue';

const routes = [
  { path: '/', component: HomePage },
  { path: '/map', component: MapPage },
  { path: '/review', component: ReviewPage },
  { path: '/texts', component: TextsPage },
  { path: '/profile', component: ProfilePage },
  { path: '/packs', component: PacksPage },
  { path: '/challenge', component: ChallengePage },
  { path: '/lesson/:id', component: LessonRunnerPage },
  { path: '/:catchAll(.*)*', redirect: '/' },
];

export const router = createRouter({ history: createWebHashHistory(), routes });

export default router;
