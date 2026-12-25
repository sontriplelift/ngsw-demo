import { Injectable, signal } from "@angular/core";

@Injectable({ providedIn: 'root' })
export class UserService {
  private _username = signal(sessionStorage.getItem('username') ?? '');

  username = this._username.asReadonly();

  setUsername(username: string) {
    const v = username.trim();
    this._username.set(v);
    sessionStorage.setItem('username', v);
  }
}