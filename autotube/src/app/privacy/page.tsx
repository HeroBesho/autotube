import type { Metadata } from "next";
import { LegalPage, H2, UL } from "@/components/LegalPage";
import { BRAND, CONTACT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${BRAND.name} collects, uses and protects your information.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what information {BRAND.name} collects, why, who it is shared with, and the choices you have. By using {BRAND.name} you agree to it, together with our{" "}
        <a href="/terms" className="underline underline-offset-2">
          Terms of Service
        </a>
        .
      </p>

      <H2>1. Information we collect</H2>
      <UL>
        <li>
          <strong>Account details:</strong> your email address and a password (stored only as a protected hash), or the basic profile your Google, GitHub or Discord sign-in shares with us, such as your email.
        </li>
        <li>
          <strong>Your settings and plan:</strong> your chosen video topic, autopilot schedule, plan, credits and usage.
        </li>
        <li>
          <strong>Your API keys:</strong> the keys you add for OpenAI, fal.ai or Replicate, and ElevenLabs. They are encrypted before they are stored, are never shown back to you in full, and are used only to make your videos.
        </li>
        <li>
          <strong>Your YouTube connection:</strong> when you connect YouTube, Google gives us a token that lets us upload videos you ask for to your channel. It is stored encrypted.
        </li>
        <li>
          <strong>Your content:</strong> ideas you type, titles, descriptions and scripts that are generated, video records, and thumbnails you upload.
        </li>
        <li>
          <strong>Technical and ad information:</strong> basic logs needed to run and protect the service, and how often an ad is clicked.
        </li>
      </UL>

      <H2>2. How we use it</H2>
      <UL>
        <li>To run the service: sign you in, make and publish your videos, apply credits and plan limits.</li>
        <li>To keep it safe: run safety checks, prevent abuse and fix problems.</li>
        <li>To contact you about your account or important changes.</li>
        <li>To show ads on plans that include them.</li>
      </UL>
      <p>We do not sell your personal information.</p>

      <H2>3. Who we share it with</H2>
      <p>We use these services to run {BRAND.name}. Each receives only what it needs:</p>
      <UL>
        <li>Supabase, for sign-in and our database and file storage.</li>
        <li>Vercel and our server host, to run the website and the video worker.</li>
        <li>OpenAI, fal.ai or Replicate, and ElevenLabs, through your own keys, to write, create and voice your videos. Your ideas and generated text are sent to them under your accounts with them.</li>
        <li>Google and YouTube, to sign you in and to upload your videos.</li>
        <li>Google AdSense, if enabled, which may use cookies to show ads. You can manage ad personalisation in your Google account settings.</li>
      </UL>
      <p>We may also share information if the law requires it or to protect people or the service.</p>

      <H2>4. YouTube API Services</H2>
      <p>
        {BRAND.name} uses YouTube API Services. By using {BRAND.name} you agree to be bound by the{" "}
        <a href="https://www.youtube.com/t/terms" className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
          YouTube Terms of Service
        </a>{" "}
        and the{" "}
        <a href="https://policies.google.com/privacy" className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
          Google Privacy Policy
        </a>
        . We use your YouTube access only to upload the videos you ask for and to link them to your account here. You can remove our access at any time at{" "}
        <a href="https://security.google.com/settings/security/permissions" className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
          security.google.com/settings/security/permissions
        </a>
        . {BRAND.name}&apos;s use of information received from Google APIs follows the Google API Services User Data Policy, including its Limited Use requirements.
      </p>

      <H2>5. Cookies and local storage</H2>
      <p>
        We use essential cookies to keep you signed in. Your display settings, such as animations, are saved in your browser&apos;s local storage. Ads, if shown, may set their own cookies.
      </p>

      <H2>6. Keeping your information</H2>
      <p>
        We keep your information while your account is open. You can remove your API keys and your YouTube connection on the API keys tab, or at Google as described above. To delete your account and its data, email us. Some records may be kept for a short time for security or legal reasons.
      </p>

      <H2>7. Security</H2>
      <p>
        We use encryption for your saved keys and connection tokens, access rules in our database so users can only read their own records, and secure connections. No system is perfectly safe, so please use a strong, unique password.
      </p>

      <H2>8. Your choices</H2>
      <p>You can ask us to give you a copy of your information, correct it, or delete it. Depending on where you live you may have more rights under local law. Write to us and we will reply.</p>

      <H2>9. Children</H2>
      <p>{BRAND.name} is for adults. We do not knowingly collect information from anyone under 18. If you think a child has given us information, tell us and we will delete it.</p>

      <H2>10. Changes</H2>
      <p>
        We may update this policy. For important changes we will ask you to accept the new version in the studio. The date at the top shows when it was last changed.
      </p>

      <H2>11. Contact</H2>
      <p>
        Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
