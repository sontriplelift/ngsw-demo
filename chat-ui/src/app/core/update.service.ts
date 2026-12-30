import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter, interval } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class UpdateService {
  private swUpdate = inject(SwUpdate);

  hasUpdate = signal(false);
  unrecoverableError = signal(false);

  constructor() {
    if (!this.swUpdate.isEnabled) return;

    // Lắng nghe các sự kiện phiên bản
    this.swUpdate.versionUpdates.pipe(
      filter((event): event is VersionReadyEvent =>
        event.type === 'VERSION_READY'
      )
    ).subscribe(() => {
      this.hasUpdate.set(true);
    });

    // Xử lý lỗi không thể khôi phục
    this.swUpdate.unrecoverable.subscribe(event => {
      console.error('Unrecoverable SW error:', event.reason);
      this.unrecoverableError.set(true);
    });

    // Kiểm tra phiên bản mới mỗi 60 phút
    interval(60 * 60 * 1000).subscribe(() => {
      this.swUpdate.checkForUpdate();
    });

    // Kiểm tra ngay khi ứng dụng khởi tạo
    this.swUpdate.checkForUpdate().catch(() => {});
  }

  activateUpdate(): void {
    document.location.reload();
  }
}