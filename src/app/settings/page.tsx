import { redirect } from 'next/navigation';
import { DEFAULT_SETTINGS_TAB } from '@/components/settings/settingsTabs';

export const dynamic = 'force-dynamic';

export default function SettingsIndexPage() {
  redirect(`/settings/${DEFAULT_SETTINGS_TAB}`);
}
