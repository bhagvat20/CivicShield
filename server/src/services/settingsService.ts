import { SystemSetting, ISystemSetting } from '../models';

export async function getSystemSettings(): Promise<ISystemSetting> {
  let setting = await SystemSetting.findOne({ key: 'global' });
  if (!setting) {
    setting = await SystemSetting.create({ key: 'global' });
  }
  return setting;
}
