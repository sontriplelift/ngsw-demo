
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-rooms',
  templateUrl: './rooms.html',
  imports: [RouterLink],
})
export class Rooms {
  rooms = [
    { id: 'general', name: 'General', description: 'Phòng chat chung' },
    { id: 'room1', name: 'Room 1', description: 'Phòng chat riêng' },
    { id: 'tech', name: 'Tech', description: 'Thảo luận về công nghệ' },
  ];
}
