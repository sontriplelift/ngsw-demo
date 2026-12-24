import { Injectable, signal } from "@angular/core";

@Injectable({ providedIn: 'root' })
export class UserService {
  private _username = signal('');

  username = this._username.asReadonly();

  setUsername(username: string) {
    this._username.set(username)
  }
}