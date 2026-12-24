import { Routes } from '@angular/router';

const ROOM_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/rooms/rooms').then(m => m.Rooms)
  },
  {
    path: ':id',
    loadComponent: () => import('./pages/chat/chat').then(m => m.Chat)
  }
];

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'rooms',
    pathMatch: 'full'
  },
  {
    path:'rooms',
    children: ROOM_ROUTES
  }
];
