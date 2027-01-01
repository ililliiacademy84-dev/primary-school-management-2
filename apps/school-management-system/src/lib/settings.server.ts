import { zite } from 'zitejs/db';

export const SETTING_DEFAULTS = {
  libraryFinePerDay: '5',
  libraryLoanDays: '14',
  lateFeeAmount: '100',
  lateFeeGraceDays: '5',
  lateFeeMax: '0',
  recycleBinDays: '30',
  loginHistoryEnabled: 'true',
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const { records } = await zite.controlSettings.findAll({ limit: 200 });
  const out: Record<string, string> = { ...SETTING_DEFAULTS };
  for (const r of records) if (r.settingKey && r.settingKey in SETTING_DEFAULTS) out[r.settingKey] = r.value ?? '';
  return out as Record<SettingKey, string>;
}

export async function numSetting(key: SettingKey) {
  const v = Number((await getSettings())[key]);
  return Number.isFinite(v) ? v : Number(SETTING_DEFAULTS[key]);
}
