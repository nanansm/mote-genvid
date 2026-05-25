import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { hookTemplates } from '@genvid/db';
import { tierConfig } from '@/lib/credits';
import { env } from '@/lib/env';
import { GenerateWizard } from '@/components/generate/wizard';
import { TrialClaim } from '@/components/trial-claim';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default async function GeneratePage() {
  const u = await requireOnboardedUser();
  const tier = tierConfig(u.tier);
  const isActivePaid = !!tier && u.subscriptionStatus === 'active';
  const trialEnabled = env().TRIAL_VIDEO_ENABLED;
  const isTrialUser = !isActivePaid && u.tier === 'none' && trialEnabled;

  // Expired/inactive paid (or trial disabled): push to subscription.
  if (!isActivePaid && !isTrialUser) {
    return <SubscriptionGate />;
  }

  // Trial path — verify WhatsApp, then 1 free trial credit.
  if (isTrialUser) {
    if (!u.phoneVerified) {
      return (
        <div className="space-y-4">
          <header>
            <h1 className="text-2xl font-bold tracking-tight">Buat Video</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Verifikasi WhatsApp dulu untuk klaim video gratis kamu.
            </p>
          </header>
          <TrialClaim initialPhone={u.phone} />
        </div>
      );
    }
    if (u.creditsRemaining < 1) {
      return <SubscriptionGate trialUsed />;
    }
  }

  const templates = await db
    .select({
      id: hookTemplates.id,
      niche: hookTemplates.niche,
      label: hookTemplates.label,
      pattern: hookTemplates.pattern,
    })
    .from(hookTemplates)
    .where(eq(hookTemplates.isActive, true));

  return (
    <GenerateWizard
      hooks={templates}
      // Trial videos are locked to 5s / single scene; feature flags are paid-only.
      trial={isTrialUser}
      allowMultiScene={!isTrialUser && u.featureMultiscene}
      allowDuration15s={!isTrialUser && u.featureDuration15s}
      creditsRemaining={u.creditsRemaining}
    />
  );
}

function SubscriptionGate({ trialUsed = false }: { trialUsed?: boolean }) {
  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <h2 className="text-lg font-semibold">
          {trialUsed ? 'Video gratis kamu sudah dipakai' : 'Aktifkan langganan dulu'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {trialUsed
            ? 'Pilih paket Starter, Pro, atau Business untuk lanjut bikin video tanpa watermark.'
            : 'Pilih paket Starter, Pro, atau Business untuk mulai bikin video.'}
        </p>
        <Button asChild>
          <Link href="/settings/langganan">Pilih paket</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
