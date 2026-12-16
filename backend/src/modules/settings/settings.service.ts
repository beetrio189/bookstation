import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Setting } from './entities/setting.entity';
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  type SettingName,
  type SettingValues,
} from './settings.constants';

/**
 * Đọc giá trị config trong bảng settings. Không cache: mỗi lần dùng đọc thẳng DB
 * (1 dòng theo khóa chính) để admin sửa xong có hiệu lực ngay.
 */
@Injectable()
export class SettingsService {
  constructor(private readonly dataSource: DataSource) {}

  async get<K extends SettingName>(
    name: K,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<SettingValues[K]> {
    const row = await manager.findOneBy(Setting, { key: SETTING_KEYS[name] });

    return (row?.value ?? SETTING_DEFAULTS[name]) as SettingValues[K];
  }
}
