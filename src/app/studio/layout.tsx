import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, getMyChannels, hasAcceptedTerms } from "@/lib/auth";
import ChannelSwitcher from "@/components/ChannelSwitcher";
import { BRAND } from "@/lib/brand";
import StudioNav, { SignOutButton } from "@/components/StudioNav";
import MobileNav from "@/components/MobileNav";
import ChristmasTabsDecor from "@/components/ChristmasTabsDecor";
import StudioShell from "@/components/StudioShell";
import AnimatedNumber from "@/components/AnimatedNumber";
import Script from "next/script";
import AdBanner from "@/components/AdBanner";
import StickyAd from "@/components/StickyAd";
import AdSenseUnit from "@/components/AdSenseUnit";
import SettingsMenu from "@/components/SettingsMenu";
import { LegalLinks } from "@/components/LegalPage";
import { createAdminClient } from "@/lib/supabase/admin";
import QuestsButton from "@/components/QuestsButton";
import LimitBanner from "@/components/LimitCountdown";
import { activePause } from "@/lib/limit";

export const dynamic = "force-dynamic";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!hasAcceptedTerms(profile)) redirect("/accept-terms");

  const myChannels = await getMyChannels(profile.id);
  const activeChannel = await getActiveChannel(profile);

  // Ads only show on plans that have them turned on in the admin panel. Missing tables just mean no ads.
  const db = createAdminClient();
  const [planRes, adsRes, setRes] = await Promise.all([
    db.from("plans").select("name,show_ads").eq("id", profile.plan_id).single(),
    db.from("ads").select("id,title,image_url").eq("active", true).order("created_at", { ascending: false }).limit(10),
    db.from("ad_settings").select("mode,adsense_client,slot_top,slot_bottom").eq("id", 1).single(),
  ]);
  const planName = (planRes.data?.name as string | undefined) ?? "Free";
  const showAds = Boolean(planRes.data?.show_ads);
  const own = showAds ? adsRes.data ?? [] : [];
  const cfg = setRes.data as { mode: string; adsense_client: string | null; slot_top: string | null; slot_bottom: string | null } | null;
  const client = cfg?.adsense_client && /^ca-pub-\d+$/.test(cfg.adsense_client) ? cfg.adsense_client : null;
  const mode = cfg?.mode ?? "own";
  // Google AdSense runs only when its IDs are filled in. Otherwise the pictures from the admin panel are used.
  const topSlot = showAds && client && cfg?.slot_top && mode === "adsense" ? cfg.slot_top : null;
  const bottomSlot = showAds && client && cfg?.slot_bottom && (mode === "adsense" || mode === "both") ? cfg.slot_bottom : null;
  const ownTop = own.length > 0 && !topSlot;
  const ownBottom = own.length > 0 && !bottomSlot;

  return (
    <StudioShell>
      <div className="min-h-screen bg-ink pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <header className="border-b border-ink-line">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="studio-head flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 md:py-4">
              <div className="flex items-center gap-3">
                <SettingsMenu email={profile.email} planName={planName} isAdmin={profile.isAdmin} />
                <span className="font-display text-lg font-extrabold tracking-tight sm:text-xl">{BRAND.name}</span>
              </div>
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 md:gap-5">
                {activeChannel && <ChannelSwitcher channels={myChannels.map((c) => ({ id: c.id, name: c.name }))} activeId={activeChannel.id} />}
                <QuestsButton />
                <span className="text-sm text-mist">
                  {profile.unlimited ? (
                    <span className="font-semibold text-tally">Unlimited</span>
                  ) : (
                    <>
                      <AnimatedNumber value={profile.credits} className="font-semibold tabular-nums text-tally" /> credits
                    </>
                  )}
                </span>
                <span className="hidden sm:block">
                  <SignOutButton />
                </span>
              </div>
            </div>
            <ChristmasTabsDecor />
            <StudioNav isAdmin={profile.isAdmin} hidden={profile.hiddenTabs} siteHidden={profile.siteHiddenTabs} />
            <MobileNav isAdmin={profile.isAdmin} hidden={profile.hiddenTabs} siteHidden={profile.siteHiddenTabs} />
          </div>
        </header>
        {(topSlot || bottomSlot) && client && (
          <Script
            async
            strategy="afterInteractive"
            crossOrigin="anonymous"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
          />
        )}
        {(ownTop || (topSlot && client)) && (
          <div className="mx-auto max-w-6xl px-5 pt-6 sm:px-8">
            {topSlot && client ? <AdSenseUnit client={client} slot={topSlot} /> : <AdBanner ads={own} />}
          </div>
        )}
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 md:py-8">
          {activePause(profile) && <LimitBanner until={activePause(profile) as string} />}
          {children}
        </main>
        {(ownBottom || (bottomSlot && client)) && (
          <div className="mx-auto max-w-6xl px-5 pb-10 sm:px-8">
            {bottomSlot && client ? <AdSenseUnit client={client} slot={bottomSlot} /> : <AdBanner ads={own} offset={1} />}
          </div>
        )}
        {own.length > 0 && <StickyAd ads={own} />}
        <footer className="border-t border-ink-line">
          <div className="mx-auto max-w-6xl px-5 py-6 text-xs text-mist sm:px-8">
            <LegalLinks />
          </div>
        </footer>
      </div>
    </StudioShell>
  );
}
