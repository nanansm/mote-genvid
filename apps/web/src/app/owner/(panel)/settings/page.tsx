import { SettingsTabs } from './settings-tabs';

export default function OwnerSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan System</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Edit konfigurasi system. Perubahan langsung aktif (cache 30 detik). Kalau dikosongkan
          atau di-disable, sistem fallback ke environment variable.
        </p>
      </div>
      <SettingsTabs />
    </div>
  );
}
