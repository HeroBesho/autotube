import type { Metadata } from "next";
import { LegalPage, H2, UL } from "@/components/LegalPage";
import { BRAND, CONTACT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The rules for using ${BRAND.name}.`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms are an agreement between you and the owner of {BRAND.name} (&quot;we&quot;, &quot;us&quot;). By creating an account or signing in, you agree to them and to our{" "}
        <a href="/privacy" className="underline underline-offset-2">
          Privacy Policy
        </a>
        . If you do not agree, do not use {BRAND.name}.
      </p>

      <H2>1. What {BRAND.name} does</H2>
      <p>
        {BRAND.name} helps you make AI-generated videos and publish them to your own YouTube channel, on demand or on a schedule. It writes an idea, title and description, creates the video and voice-over using AI services, runs a safety check, and uploads the video to the channel you connect.
      </p>

      <H2>2. Who can use it</H2>
      <p>
        You must be at least 18, or the age of majority where you live, and able to form a binding agreement. You also need to meet the rules of the services you connect, such as YouTube.
      </p>

      <H2>3. Your account</H2>
      <UL>
        <li>Give accurate information and keep your password and sign-in methods safe.</li>
        <li>You are responsible for everything that happens under your account.</li>
        <li>Tell us quickly if you think someone else has access to it.</li>
      </UL>

      <H2>4. Your own accounts and keys</H2>
      <p>
        To make videos you connect your own accounts and API keys (for example OpenAI, fal.ai or Replicate, ElevenLabs and YouTube). Those services are run by other companies, and you pay them directly for what you use under their own terms and prices. We are not responsible for their charges, limits, outages or decisions. You must only add keys and accounts that you are allowed to use.
      </p>

      <H2>5. What you publish is your responsibility</H2>
      <p>Videos are published to your channel, under your name. You are responsible for them. You agree not to use {BRAND.name} to make or publish content that:</p>
      <UL>
        <li>is illegal, or breaks YouTube&apos;s Terms of Service, Community Guidelines or Spam policies;</li>
        <li>infringes someone else&apos;s copyright, trademark or privacy, or copies another person&apos;s work;</li>
        <li>is hateful, harassing, threatening, sexually explicit, or shows or targets children in a harmful way;</li>
        <li>is misleading, such as false claims presented as facts, scams, or impersonation of real people;</li>
        <li>is mass-produced, repetitive spam meant to game YouTube or its viewers.</li>
      </UL>
      <p>
        Uploads are labelled as AI-generated where YouTube requires it, and you must not remove that label. Our safety check uses automated tools. It can miss problems and can block harmless content, so it does not replace your own review. Check your channel and make sure what you publish follows the rules.
      </p>

      <H2>6. Credits, plans and payments</H2>
      <UL>
        <li>Making a video uses credits. The cost depends on the video length and is shown before you start.</li>
        <li>The free plan has a limited number of credits and videos per day. Paid plans, prices and limits can be changed by us.</li>
        <li>Credits have no cash value, cannot be transferred, and are not refunded once a video has been made, except where the law says otherwise. If a video is blocked by the safety check or fails before it is made, the credits are returned.</li>
        <li>Payments are handled as described on the Plan page. A payment is not a promise of any result, such as views or income.</li>
      </UL>

      <H2>7. Ads</H2>
      <p>Some plans, including the free plan, show advertisements in the studio. Ads may be picture ads we add or ads provided by Google AdSense. We are not responsible for the products or sites that advertisers promote.</p>

      <H2>8. Acceptable use</H2>
      <p>Do not try to break, overload or get around the service, access other people&apos;s data, scrape it, resell it without permission, or use it to attack other systems. We may limit or block accounts that do.</p>

      <H2>9. Your content and our rights</H2>
      <p>
        You keep the rights you have in your ideas and in the videos you make, to the extent the law allows for AI-generated work. You give us permission to store and process your content only as needed to run the service for you. The {BRAND.name} name, design and software belong to us.
      </p>

      <H2>10. No guarantees</H2>
      <p>
        {BRAND.name} is provided &quot;as is&quot;. AI output can be wrong, odd or repetitive, and services we depend on can change or fail. We do not promise that the service will always be available, that videos will be accepted or monetised by YouTube, or that your channel will grow or earn money. YouTube may remove videos or restrict channels, and that is outside our control.
      </p>

      <H2>11. Limit of liability</H2>
      <p>
        To the extent the law allows, we are not liable for indirect or lost profits, lost data, channel strikes, bans, or charges from third-party services. Our total liability for any claim is limited to the amount you paid us in the three months before the claim, or zero if you used the free plan.
      </p>

      <H2>12. Ending your use</H2>
      <p>
        You can stop using {BRAND.name} at any time and ask us to delete your account. We may suspend or end accounts that break these terms or put the service or others at risk. Sections that by their nature should continue after that, such as 5, 10 and 11, still apply.
      </p>

      <H2>13. Changes</H2>
      <p>
        We may update these terms. When we make an important change we will ask you to accept the new version before you keep using the studio. The date at the top shows when they were last changed.
      </p>

      <H2>14. Law and contact</H2>
      <p>
        These terms are governed by the laws of Egypt, and the courts of Egypt can hear any dispute, unless the law where you live gives you other rights that cannot be waived. Questions: <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
