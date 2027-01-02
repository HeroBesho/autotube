# AutoTube

A website that writes an idea, renders an AI video, checks it for safety and uploads it to the user's YouTube channel, on a schedule or on demand. "AutoTube" is a placeholder name: change it in `src/lib/brand.ts`.

## What is inside

| Part | Where | What it does |
| --- | --- | --- |
| Landing and sign-up | `src/app/page.tsx`, `src/components/AuthCard.tsx` | Email, Google, Discord and GitHub sign-up, plus a niche choice |
| Studio | `src/app/studio` | One-click video, optional details (idea, thumbnail, category, length, single or series), autopilot schedule |
| Library | `src/app/studio/library` | Every video with live status and a YouTube link |
| API keys | `src/app/studio/keys` | Three slots (script writer, voice, video) with any provider, free defaults, and a YouTube connect button |
| Plan | `src/app/studio/plan` | Plans, redeem codes, and the payout details you set |
| Admin (hidden) | `src/app/studio/admin` | Users, paid subscribers, plans, codes, payout account. Only visible to admins |
| Database | `supabase/schema.sql` | Tables, row-level security, credit and daily-limit rules |
| Worker | `worker/` | The 24/7 process that makes and publishes the videos |

## Set it up

You need Node 20 or newer, `ffmpeg` on the machine that runs the worker, a free [Supabase](https://supabase.com) project and a Google Cloud project.

1. **Install:** `npm install`
2. **Database:** in Supabase, open the SQL editor and run `supabase/schema.sql`.
3. **Sign-in:** in Supabase, go to Authentication, URL configuration. Set the Site URL to your site address and add `YOUR_SITE/auth/callback` to the redirect URLs. Under Providers, turn on Google, Discord and GitHub if you want them.
4. **Settings:** copy `.env.example` to `.env.local` and fill it in. Generate the encryption key with `openssl rand -hex 32` and never change it later, or saved keys become unreadable.
5. **YouTube:** in Google Cloud, enable the YouTube Data API v3, create an OAuth client (Web) and add `YOUR_SITE/api/youtube/callback` as a redirect URI. Put the client id and secret in `.env.local`.
6. **Admin access:** only the account whose verified email matches `ADMIN_EMAIL` (set to `hero000besho@gmail.com` in `.env.example`) can open the admin panel or call its API. Sign up with that email, confirm it, and an "Admin" tab appears. Everyone else gets a normal "not found" page. If `ADMIN_EMAIL` is empty, nobody is an admin. In Supabase, go to Authentication, Providers, Email and keep **Confirm email** turned on, so nobody can register your address without owning it.
7. **Run:** `npm run dev` in one terminal and `npm run worker` in another.

## Going live

- Deploy the website (for example on Vercel) with the same environment variables.
- The worker must run on a machine that stays on: a small VPS, Railway, Render or Fly.io, with `ffmpeg` installed. Website hosts like Vercel cannot run it. Start it with `npm run worker`.
- Keep `YOUTUBE_PRIVACY=private` until Google approves your app, then switch to `public`.

## Things to know before real users arrive

- **YouTube approval.** Apps that Google has not verified can only upload private videos, and in testing mode only listed test users can connect. Apply for verification and the YouTube API compliance audit early, because it can take weeks.
- **Payments are manual for now.** No payment gateway is connected. Users see your payout account on the Plan tab, pay you, and you give them a code or change their plan in the admin panel. A gateway such as Paymob can be added later.
- **Free plan.** New accounts get 30 credits and up to 3 videos a day. A 15 second video costs 5 credits, 30 seconds costs 10 and 60 seconds costs 20 (`src/lib/credits.ts`). Plans are edited in the admin panel.
- **Safety check.** The creator's idea and the full script, title and description go through OpenAI moderation before anything is rendered or published. A blocked video returns the credits. Every upload is marked as AI-generated for YouTube.
- **Saved keys** are encrypted with AES-256-GCM, the browser can never read them back, and only the server and worker decrypt them.
- **Models.** The video, voice and writing models are set in `.env.example` and can be swapped without code changes.
- **Not test-compiled yet.** This code was written without being installed or built. Run `npm run typecheck` first and fix anything it reports.

## Character Story (update 7)

Run `supabase/update-7-character-story.sql` once in the Supabase SQL editor. Then:

- **Character tab:** upload your emotes (a white background is removed in the browser) and your own music tracks.
- **Story tab:** pick Short or Long, tick categories, choose the background colour, music, captions and effects.
- The worker builds each scene (background colour, framed photo or AI picture, your emote, voice, highlighted caption), mixes music and sound effects, and uploads to YouTube. Long videos need roughly 15 to 30 minutes of worker time.
- Backups can now be added for the voice and visuals slots on the API keys tab, not only the script writer.

### Update 8
Run `supabase/update-8-emote-descriptions.sql` once. Then write a short note under each emote on the Character tab (when to use it). Story videos now use AI-made pictures by default, draw facts and numbers as code graphics, check every emote against its line, offer many more categories, and can pick a trending topic.

### Update 9
Run `supabase/update-9-backgrounds.sql` once (in the Supabase SQL editor), then copy the whole project over and push.
- The AI no longer repeats ideas: it reads the titles of your earlier videos and re-plans if a new one is too close.
- The character always stands on the bottom edge of the video, with the lower part cut off by the frame (no floating).
- The emote for each line is picked in two careful passes (feeling first, then a review).
- Backgrounds: shapes, pixels or plain, with scenery, or upload your own photo on the Character tab and choose it on the Story tab.
- Press **Clean up all emotes** on the Character tab once: it removes stray lines left over from white-background removal (the cause of the black line).
- New picture style **Pixel art + shapes**: pictures are drawn by the worker in code (retro sprites such as a plumber, mushroom, pipe, coin, rocket, castle, plus circles, rectangles and triangles). No AI needed, free and never fails.

### Update 10: animated videos and the full-body model
No SQL to run. Copy the whole project, push, and the worker picks it up.
- Character tab, **Full-body model**: upload one picture of your whole character (white background is removed). Only one model is kept; a new upload replaces it.
- Story tab, Pictures, **Animated pixel cartoon (full body)**: every scene is a moving pixel scene drawn by code (creatures walk, coins bob, rockets fly, clouds drift, the ground scrolls) and your full-body character stands in it.
- The emotes are made by code from the model: 15 emotions (neutral, happy, excited, laughing, sad, angry, shocked, scared, confused, thinking, love, proud, sleepy, cool, nervous). Each has its own motion (bounce, shake, tilt, squash and stretch) and little pixel marks that follow the head (hearts, sweat, tears, "!", "?", sparkles, zzz). The model itself is never redrawn.
- The AI writer chooses the emotion for every line with the same careful two-pass check as before.

### Update 11: theme, speed, credits, plans, ads, autopilot
Run `supabase/update-10-plans-credits.sql` once in the Supabase SQL editor, then copy the whole project and push.
- New red, black and yellow look everywhere (landing page, studio, 3D screen, icon).
- Faster: the cursor ring and landing page no longer do work while idle, tabs show a loading skeleton at once, the profile is read once per page, and the auto-refresh pauses on hidden tabs. Every button lifts on hover, squishes when pressed and shows a ripple.
- Credits come back by themselves. Each plan has "Credits come back: every day / every month / never" in the admin Plans tab. The Free plan refreshes daily (top-up to the plan amount; extra credits from codes are kept).
- Plans can have unlimited credits and can hide any of the tabs Story, Character, Library, Upload, API keys, Plan, Settings.
- Ads show on every studio tab (top, bottom, inside each page, and a small corner ad on wide screens that can be closed).
- Autopilot: it no longer switches itself off when credits run out, it explains on the Studio tab what it did last, it can repeat your last Character Story settings, and turning it on starts the worker right away when GITHUB_DISPATCH_TOKEN and GITHUB_REPO are set in Vercel.

## Update 12 – pictures built from the topic
- Story tab remembers every choice (background, emotes, music, format...) on your account. Set it once.
- New smooth drawing engine (`worker/vector.ts`): glowing sun, moon, planets, earth, fire, explosions, rainbow, lightning, hills, city, ocean, rain, snow, godrays, sparkles... drawn by code with gradients and glow, not pixels.
- Groups: the AI draws ANY object from 8-30 shapes (cars, people, buildings...), so every video gets its own scene. Sprites are smoothed (xBR) so nothing looks blocky.
- The AI now builds each scene from what the line talks about (sun = real glowing sun, Mario = pixel Mario level, GTA = city + cars + road) and mixes smooth pieces with pixel sprites.
- Animated mode renders 4 layers (smooth back, pixel sprites, smooth front effects, character) with ffmpeg.

## Update 13 – real photos, Edge backup voice, a character that moves
- Photos: new "Real web photos (free, no key)" (Wikimedia Commons + Openverse) and "Unsplash" (free key, best quality). Stock scenes try your chosen sources, then the free real photos. The AI now names the exact subject for each photo.
- Keys tab: Edge can be the main voice AND the backup, with its own voice name for the backup.
- Character tab: tap neck, shoulder and hand once (saved). Animated videos then use actions: enter (pops in and waves), wave, point (arm points at the object, glowing ring), present (shrinks to the corner), and the head nods or tilts with each emotion.

## Update 14 – expressions, drawn world, libraries, Training tab
- Run `supabase/update-11-training.sql` once (saved drawings + Right/Wrong feedback).
- Character: a drawn emoji face pops up beside him for every feeling (14 faces) plus drawn effects (hearts, rain cloud, anger flames, sparkles, shock lines...), camera push-in and shake. No more pixel marks.
- Animated mode draws everything with smooth shapes (no pixel sprites); 19 ready-drawn things (`worker/library.ts`) plus anything the AI composes from shapes.
- Captions: the spoken word pops and changes colour, lines bounce in, soft shadow.
- Sound: 64 sound effects (`worker/audio.ts`) the AI chooses from, and 8 soft music tracks made by code; the Story form can pick one or let the AI choose.
- Training tab: ask the AI to draw, preview with the same engine, Right saves it (used in videos by name), Wrong sends it to the admin Fix list. Library videos have Good video / Wrong buttons too.

## Update 15 – paint real art with a Drawing AI
- Run `supabase/update-15-art-slot.sql` once (lets the API keys tab save the new "4. Drawing AI" slot). It has already been applied to the live project.
- API keys tab, slot 4 "Drawing AI": free Cloudflare Workers AI (FLUX.1-schnell, about 170 pictures a day, no card) with an Account ID + API token, or any OpenAI-style image API. The key is checked on save and stored encrypted like the others.
- Training tab, "Paint real art": the image AI paints one subject on white, the browser cuts the background out (strength slider), and Right saves the cut-out picture to the `characters` bucket (`<user>/art/<id>.webp`) with a `drawings` row `[{"type":"image","path","w","h"}]`. Wrong goes to the admin Fix list with a thumbnail. The old shape drawer is still there as a second mode.
- Videos: saved paintings are placed by name like any other drawing. The worker downloads only the paintings a video uses (`worker/kitimages.ts`, decoded by ffmpeg) and the drawing engine draws them as `bitmap` shapes (`worker/vector.ts`): scaled, mirrored, turned and faded without white halos.

## Update 16: build the character from separate pieces, and "Fully drawn" videos

No SQL to run and nothing new to set up.

- **Character tab, "Build the character from separate pieces"**: upload head, chest, left arm (shoulder), right arm, left hand, right hand and legs, each on its own, plus the whole character in the model box. White backgrounds are removed. With the whole picture present, every piece is found inside it and placed exactly there; without it the pieces are attached the way a body goes together. A live preview with a Wave button shows the result. Head and chest are the minimum.
- In animated videos the head nods and turns, and each arm (with its hand) rotates around its own shoulder to wave and point.
- **Story form, new picture mode "Fully drawn + real photos + character"**: every scene is drawn by the cloud worker with slight movement, about one scene in three is a real photo with a slow zoom (never people), and your character acts on top. Costs the same as other modes. Needs a model or at least a head and a chest.

## Update 17: smooth, good-looking "Fully drawn" videos

- **Every scene is a real painted picture** in "Fully drawn" videos. If you saved the Drawing AI (Cloudflare) on the API keys tab, the worker paints each scene with it in one consistent style; without it, the free picture service paints them. About one scene in three stays a real photo. No more scenes built from a few coloured shapes.
- **Smooth camera:** each scene has one slow, eased zoom and drift, made from a double-size copy of the picture so it never jitters. The old whole-frame zoom (rounded to whole pixels every frame) is gone.
- **30 frames per second everywhere**, including the character's face popup and the sparkles (they were drawn only 12.5 times a second, which looked choppy).
- **Better quality:** encoded at 30 fps with higher quality settings (CRF 18 for Shorts), smooth Lanczos scaling and a little sharpening on the painted pictures.
- The script writer now describes what to paint for each scene instead of listing coloured shapes.

## Update 18: faces, an emote studio, animated drawings, library player

No SQL to run.

- **No emoji bubbles** any more. The character's own face shows the feeling.
- **Emote studio** (Character tab, under the pieces): pick a feeling, the AI draws your character's head with that face (Cloudflare FLUX.2, uses the head piece as the reference), you see a preview, then save it or type what to fix and send it back. In videos the head switches to the saved face that matches each scene's emotion. Needs the Drawing AI saved on the API keys tab.
- **Emote cards are bigger** in the Character tab.
- **"Fully drawn" scenes are animated**: the script now names the one thing each line is about ("a green hybrid car"). It is painted on its own, cut out, pops in with a bounce and floats, over a painted backdrop with a slow camera move; the character points at it.
- **The whole character stays on screen** (the arm is never cut off by the edge) and the **pointing/waving arm is drawn in front of the head**.
- **Library player:** finished videos stay in your storage (the newest 12) and have a "Watch here" button, so you never need YouTube to see them. Older ones are removed to save space.

## Update 19: no more cut-off character, outro, my categories

No SQL to run (categories are saved in your profile preferences).

- **Character cut-off fixed:** the character's piece canvas is now padded, so a raised arm or hand is never clipped at an invisible edge in the middle of the screen.
- **Every video ends with "Don't forget to like and subscribe for more!"** (in the video's language). Fully drawn videos show a like button and a subscribe button, drawn by code so they are always exact, and the character waves. A short subscribe line the writer already put last is replaced, so it is never said twice.
- **Wrong drawings:** the thing each line is about is now painted with an "accurate, recognisable" instruction and gets one automatic second try. AI paintings can still sometimes be a bit off; that is the free image model.
- **Settings > My categories:** add your own categories and put things in them (comma separated). They are saved, and appear in the Character Story form as "<name> (mine)" groups you can tick, any time.

## Update 20: better scripts, pictures and sound

No SQL to run.

- **Better scripts:** the writer now follows YouTube storytelling rules (a hook under 12 words, concrete names and numbers, a twist every few scenes, a real payoff), then an editor pass rewrites every line to be sharper and may improve the title. It only changes the wording, never the number of scenes, and falls back to the original lines if the editor fails.
- **Pictures look like one film:** each video picks one art style (flat vector, cinematic painting, papercut, clay 3D, anime, retro poster) and every painted scene and sticker uses it. Paintings use the maximum quality steps, and the prompts ask for correct anatomy and shapes.
- **Better sound:** the voice is cleaned and levelled, the music now dips automatically while the character speaks and swells in the gaps, and the final mix is normalised to YouTube's loudness (-14 LUFS) with a limiter, so videos are not too quiet or too loud.
- **Captions** pop in with a small zoom at the start of every line.

### Update 20b: Groq daily limit

When a free Groq model has used its whole DAILY allowance ("tokens per day"), the script writer now skips it for the rest of the run and moves straight to the next model (Scout, Llama 3.3 70B, gpt-oss-120b, gpt-oss-20b, Qwen3 32B, Llama 3.1 8B) instead of waiting and failing. The daily allowance resets every 24 hours.

### Update 20c: Retry all failed

The Library has a **Retry all failed (N)** button (shown only when something failed). It re-queues every failed video, each continuing from its saved script or finished render, and stops with a clear message if credits or the daily limit run out.

### Update 20d: one voice only (a man's voice)

Before, if the main voice failed for one scene (for example the paid voice ran out), that scene fell back to a different, female voice, so the video had two voices. Now the first voice that works is locked in for the whole video and retried up to 4 times per scene if it hiccups. The free fallback voices are all men's voices (English: Guy; Arabic: Shakir; Spanish: Alvaro; French: Henri; German: Conrad; and so on), and the default voice is Guy.

## Update 21: the AI reviews its videos, learns, reads views and copies hits

**Run supabase/update-16-learning.sql** (already applied to the live database).

- **Review after every video:** once a video is published the AI looks at 5 frames plus the script and saves exactly 5 good and 5 bad general points (it cannot watch motion or hear sound). Points that say about the same thing are merged (the newer one replaces the older), so nothing stacks up; each side keeps at most 25.
- **Lessons used:** the script writer is told to repeat the good points and never repeat the bad ones. You can see and remove them in the Library under "What the AI learned".
- **Views:** the worker reads each video's views from YouTube (about every 6 hours, 1 quota unit per 50 videos). When a video has at least 3 times the channel's average views (and at least 30), a similar video is queued automatically, once per hit, using credits and the daily limit. It needs at least 4 videos older than a day, and it is skipped when credits or the daily limit are used up (it tries again later).
- **More movement in cartoon scenes:** the subject picture now arrives in 4 different ways (pop, slide in and bounce, drop from above, pulse) instead of always the same.

## Update 22: short errors, and waiting when a free AI limit is used up

**Run supabase/update-17-limit-pause.sql** (already applied to the live database).

- **Short, simple errors:** failures now say one plain sentence, for example "The free AI used up its limit for now. It continues by itself when the limit refreshes." or "YouTube's daily upload limit was reached. Try again tomorrow." The long technical text only goes to the worker log. Old failed videos are shown with the simple wording too.
- **Waiting instead of failing:** when a free AI says its limit is used up (Groq "tokens per day", other 429 errors, YouTube quota), the video goes back to the queue with a "Waiting: ... continues by itself in about N minutes" note, keeps its saved script and render, and does not lose credits. That person's other queued videos and **autopilot also wait** until the limit refreshes (the wait time comes from the provider's own message; 30 minutes if it gives none). A video waiting more than 3 days fails normally.

## Update 23: channels (Phase 1 of the overhaul)

**Run supabase/update-18-channels.sql** (already applied to the live database).

- **Channels:** every account has "Channel 1" (all your old videos, character, music, backgrounds, lessons, YouTube connection and autopilot moved into it). The Channels tab shows each channel with its videos and views, and lets you add (up to 3, limited by plan via `plans.max_channels`), rename, open and delete channels. A switcher appears in the header when you have more than one.
- **Per channel:** videos, character and its rig, music, backgrounds, lessons (what the AI learned), the YouTube connection, autopilot and its settings, view sync and "similar video" copies.
- **Shared by the account:** the AI keys (script, voice, Cloudflare drawing), your Google app, language/tone/privacy, credits and the daily video limit, and the Training drawings.
- **Safety:** the selected channel is stored in a cookie but always checked against your own channels, so it cannot open someone else's. There are no collaborators.
- **Worker:** autopilot runs per channel; each video is made with its own channel's character, music, lessons and YouTube login.

## Update 24: living faces (Phase 2 of the overhaul)

No database change.

- **Talking mouth:** the worker measures how loud the voice is in each 1/30 second and switches the head to the "mouth open" face when it is loud and back when it is quiet (it never flickers faster than about 10 times a second).
- **Blinking:** a "blink" face (eyes closed) shows for about 0.15 s every 2 to 5 seconds, at uneven gaps.
- **Emote studio (Character tab):** besides the 15 feelings there are now a "mouth open" copy of each feeling and one "blink" face. New button **Make the next 4 missing faces** draws them one after another (a few at a time so the free Cloudflare quota lasts); each waits in a list for you to Save or Throw away. Expressions are asked for as strong, exaggerated cartoon faces with thin outlines and flat colours. Mouth-open faces start from the saved base face, the blink from the neutral face.
- **Without the extra faces** videos work exactly as before: a feeling only needs its base face, and talking/blinking switch on by themselves as soon as "<feeling> - mouth open" and/or "blink" exist.
- Only characters made from separate pieces (head, chest, arms, legs) use faces.

## Update 25: moving objects (Phase 3 of the overhaul)

No database change.

- **The subject moves with the line:** in "Fully drawn" videos the script writer now gives each painted subject a `motion`: float (default), bounce, kick, throw, roll, walk, hop, hold, pet, fall or spin, chosen from the verb in the line ("he kicks the ball" = kick, "the cat sits" = pet, facts and places = float). Paths are smooth ffmpeg curves (worker/motion.ts): a kicked ball flies in an arc with spin and settles, a thrown one goes out and comes back, a rolled one rolls along the ground, a walking animal walks toward the narrator.
- **The character acts with it:** new actions kick (a lean and a small hop at the kick), throw (arm goes up, swings, comes down), hold and pet (the arm reaches the object; petting strokes), and jump. If the writer gives a motion but no action, the matching action is used.
- **How the objects are made:** simple cartoon objects are painted by the Drawing AI as one cut-out picture that is moved and turned by code (a free way that needs no extra AI quota). Parts-based objects with bending legs or tails are not built yet; complex things keep generic motion.
- Scenes with a real photo or no subject are unchanged.

## Update 26: scripts and loops (Phase 4 of the overhaul)

No database change.

- **Shorts are 20, 30 or 40 seconds** (was 30/45/60). Older saved settings of 45 or 60 are shortened to 40.
- **Like and subscribe, once, early:** the old closing outro is gone. A short line ("Like and subscribe for more!") is spoken in its own quick scene right after the hook in Shorts, and in the middle of long videos. Any subscribe request the writer adds elsewhere is removed, and there is no goodbye at the end.
- **Narrative loop (Shorts):** the writer is told the Short replays instantly, so the last line must hand over to the hook (a payoff first, then an unfinished thought or a question the hook answers). The editor pass keeps that link.
- **Visual loop (Shorts):** the last scene uses the first scene's backdrop and side, its camera move ends where the first one starts, and the character slides out and shrinks in the last half second, exactly mirroring how he pops in at the start, so the end flows into the beginning. In a test render the character is fully gone at the last frame and fully absent at the first.
- Long videos are not looped.

## Update 27: quality gate (Phase 5 of the overhaul)

**Run supabase/update-19-quality-check.sql** (already applied to the live database).

- **Every scene is checked before anything is published** (Fully drawn videos): a black or broken clip is caught by code, and the picture AI (Groq Llama 4 Scout) looks at one frame per scene, four scenes per request, and flags only clear problems: wrong or missing subject, readable text/logo/watermark, broken or distorted shapes, subject cut off at the edge.
- **Targeted repair:** a failing scene is redrawn (with a fix hint like "no text" or "whole subject inside the picture") and re-rendered, up to 2 times. If it is still bad it is skipped and the video continues without it. The first scene, the last scene, the subscribe scene and videos with 4 scenes or fewer are never skipped (the loop depends on them); if one of those stays weak it is kept and noted.
- **Last look before upload:** the finished file must have a picture and sound, the sound must not be silent, and a Short must be 10 to 59 s (long videos 1 to 25 min). Otherwise the video stops with a plain message and can be retried instead of publishing something broken.
- **Never blocks by accident:** if the picture AI is unavailable (for example the free limit is used up) the picture check is skipped and the video continues.
- The result is saved in `videos.qc` and shown at the top of the Library ("Latest quality check: ... scenes looked at, ... redrawn, ... skipped").
- Tested in the sandbox: black-clip detection, the final-file checks and the batching/judging logic (with a stand-in for the AI). The real AI judgement has not been seen yet.

## Update 28: pictures (Phase 6 of the overhaul)

No database change.

- **Free-to-use photos only:** the free photo search now accepts Wikimedia Commons images only when their licence is public domain, CC0 or Creative Commons attribution (nothing "non-commercial", "no derivatives" or restricted), and Openverse only with licences cc0, public-domain mark or attribution. Photos from watermarking stock sites (Shutterstock, Getty, Alamy, iStock, Depositphotos, Dreamstime, 123RF, Adobe Stock and similar) are skipped. Pexels, Unsplash and Pixabay (your own keys) were already free to use.
- **Credits:** when a photo needs attribution, a "Photo credits:" list (title, author, licence) is added to the YouTube description automatically.
- **No repeats:** the same photo is never used twice in one video.
- **Watermarks and text that slip through** are caught by the quality gate (Update 27), which redraws or re-picks that scene.
- **Cut-out quality (subject pictures):** a painted subject is rejected, and painted again (up to twice, then the scene falls back to a normal backdrop with the subject in it), when the object is cut off at the picture's edge, is a thin sliver, is tiny, or is mostly empty inside its box. Tested in the sandbox with a whole square (kept) and cut-off, tiny and sliver shapes (rejected).
- Not tested here: the live photo searches (the sandbox cannot reach those sites), so watch the first videos with real photos.

## Update 29: per-channel autopilot and stats (Phase 7 of the overhaul)

No database change.

- **Autopilot per channel:** each channel has its own on/off, interval, topic, mode and "next video" time (open the channel, then use Studio). The worker walks the channels one by one, reserves each run so two workers cannot start the same video, skips channels whose AI keys are missing (with a note shown in Studio) and waits for a used-up free AI limit to refresh.
- **Stays on topic:** a channel's niche, description and audience (Channels tab, **About** button) are given to the writer, so autopilot videos stay inside that channel's subject.
- **Channel stats:** each card on the Channels tab shows published videos, views, likes, average views per video, last upload, best video, how many are being made or failed, and when autopilot makes the next video. Views and likes come from the 30-minute YouTube sync.
- The overhaul phases 1-7 are complete.

## Update 30: drawn videos never fall back to photos

- **Problem:** when the free Cloudflare drawing quota ran out for the day, the worker quietly used stock photos for the backdrops, so "Fully drawn" videos looked like the character standing on photos.
- **Now:** in Fully drawn videos, if the Drawing AI quota is used up the video **waits** (like the other free limits) until it comes back at midnight UTC (2 AM Egypt in winter), then continues and is painted properly. Autopilot waits too. Scenes the writer deliberately marked as a real photo still use free photos.
- **Cheaper drawings:** FLUX now runs with 4 steps instead of 8 (the model is built for 1 to 4), which uses about 40% fewer free-quota units per picture, so more videos fit in one day. A Fully drawn Short needs roughly 15 to 20 pictures.
- If you want more videos per day than the free quota gives, make autopilot run less often (every 3 hours is about 8 videos a day) or add a second Cloudflare account's key later.

## Update 31: video Details page

Run `supabase/update-20-video-details.sql` (adds `videos.details`).

- **Library → Details** on every video opens a page with everything about it: status, voice, music, title, description, tags, the whole script scene by scene (narration, feeling, action, motion, object, backdrop idea, search words, on-screen text, sound, seconds of voice), and for each picture whether it was **drawn by AI** (which service) or a **real photo** (which site, link, credit) or built-in / drawn by code / reused for the loop / failed. It also shows the quality check and the AI review.
- Videos made before this update only show the planned script, with a note.

## Update 32: story-driven pictures, the "No" moment and a real loop

No database change.

- **Pictures follow the story:** in Fully drawn videos the writer is told to make the pictures a mini movie. The claim scene draws the exact thing (for example the Earth with the Great Wall winding across it) and, when the video says it is wrong, the next picture shows the truth (the Earth with no wall). Vague subjects like "a question mark" are forbidden.
- **The "No" moment:** when a line says something is wrong, false or a myth, the character shakes his head and waves both hands (`action: no`), a big red X pops on screen and shakes, and an error buzzer plays (`mark: x`, automatic sound `error`).
- **Real loop:** the last line is now written separately as a NEW closing line (for example "So now you know...") that is never the hook and leads into the hook when the Short replays, instead of repeating the first line.
- Tested here: the gesture and the red X were rendered and checked frame by frame. Not tested here: the live writer's choices, so watch the first new video.

## Update 33: smart director, all-drawn pictures, circles and arrows, safer photos

No database change.

- **Drawn videos are now fully drawn.** The writer no longer asks for real photos in Fully drawn mode, and any scene that still comes back as a photo is painted from its search words.
- **Creative director rules** are added to every script: one central idea, the most surprising angle, a hook chosen from 3 candidates (no "Today we", "Did you know"), a real beginning, middle and payoff, no invented facts, a mood that fits the subject, varied emotes and actions.
- **New marks:** besides the red X, a scene can have a red circle around the picture or a red arrow pointing at it (`mark: circle | arrow`).
- **Safety:** adult or disturbing photos are blocked by a title and tag filter, the picture check now has an `unsafe` verdict, and the check runs for every video (before, photo videos were not checked at all). If a required scene cannot be made safe the video fails instead of publishing.

## Update 34: cutting AI and a backup Drawing AI

No database change.

- **Cutting AI:** cut-outs (the object that pops in) are now cut by rembg (the free `isnet-general-use` model) on the worker. It finds the object by itself, keeps white parts inside it and gives soft edges. The worker installs it by itself (cached), and if it is missing or fails the old colour cut is used, so nothing breaks.
- **Backup Drawing AI:** on the API keys tab, under Drawing AI, add a second painter ("4b. Backup Drawing AI"). When the main one is used up for the day (Cloudflare resets at midnight UTC), the backup paints the rest, so videos stop waiting. Together AI has a free FLUX model: choose "Any image API (OpenAI-style)", keep the address `https://api.together.xyz/v1` and the model `black-forest-labs/FLUX.1-schnell-Free`, and paste your Together key from api.together.ai.
- The Details page now names the painter used for each picture.
- Not added: Google Gemini has no free image generation in its API, and Pollinations without a key only allows one small picture per 45 seconds with a logo on it.

## Update 35: review the script before the video is made

Run `supabase/update-21-review-status.sql` (adds the `review` status; the migration `video_review_status` is already applied).

- On the Story form, tick **Let me read and edit the script before the video is made**. The worker writes the script, runs the safety check, saves it and stops. Autopilot videos are never held (the tick is not saved into Autopilot's settings).
- In the Library the video shows **Waiting for your OK** and a **Review script** button. You can edit the title and description, and for every scene the narration, feeling, action, the mark (red X, circle, arrow), the picture to draw and the backdrop; move scenes up or down or remove them. **Make the video** sends the edited script to be drawn and rendered. **Save changes** keeps it for later.

## Update 36: more Drawing AIs you can see and pick, and the cutter shown in Details

- On the API keys tab, the Drawing AI now offers four painters: **Cloudflare FLUX**, **Hugging Face FLUX** (free token, separate allowance), **Together / any OpenAI-style image API**, and **Stable Horde** (free, no key, no daily limit, slow). Pick one as the main painter and add another under **4b. Backup Drawing AI**; when the first is used up the second paints.
- The **Details** page now shows "Cut out: AI cutter (rembg)" or "colour cut" for every picture that was cut out, so you can see the cutting AI at work. The worker log shows the cutter is installed and its model is downloaded on every run.

## Update 37: animated-series look

- The director now picks **one picture look for the whole video** from the subject: cute flat cartoon, street cartoon, space, history storybook, neon tech, nature, science lab or mystery. Every backdrop and every cut-out is painted in that look, so the video feels like one cartoon (shown on the Details page as "Picture look").
- Each backdrop is a **complete rich cartoon scene** (place, props, mood, small details) with an open floor area for your character.
- Drawn Shorts cut faster (about 2.9 seconds per scene instead of 3.4) and may use up to 40 pictures. With more pictures per video, add a backup Drawing AI (Hugging Face or Stable Horde) so the free limit does not run out.

## Update 38: pick the Edge voice by listening

On the API keys tab, the free Edge voice is no longer a typed name. Choose a language, filter male or female, press **Play** on any voice to hear a short sample (in that voice's own language), and press **Choose** on the one you like. It lists every free Edge voice, and works for the backup voice too.

## Update 39 — Depth parallax
Every drawn backdrop is split by the cutting AI (rembg) into "what stands in front" and the rest. The two layers move at different speeds (front zooms and drifts more), so each scene gets real camera depth. If rembg is missing or finds nothing, the old single-layer camera move is used.

## Update 40 — Free picture-to-video AI
If a Hugging Face token is saved (as a Drawing AI, main or backup), the worker sends the hook scene and one middle scene of each drawn Short to a free video model on a public Hugging Face Space (default Lightricks LTX-Video; change with the `HF_VIDEO_SPACES` env, comma-separated). The Space describes its own inputs, so the call adapts to it. The clip replaces the backdrop camera move for that scene. Free GPU time is small: when it is used up, busy or the Space changed, the scene keeps the normal depth animation. The Details page shows "AI video" for the scenes that got one.

## Update 41 — Confetti
Confetti falls on the hook scene, on excited or laughing scenes, and on scenes with a tada, applause or success sound.

## Update 42 — Flash cuts
Drawn videos get a quick white flash at every cut after the first scene.

## Update 43 — Film-director brief
The script writer now follows the "animated film director" brief: one emotional goal per scene, no repeated emote or action back to back, curiosity gaps, a strong sound on the reveal, a quiet beat between fast ones, and an ending that connects to the hook with a new line.

## Update 44 — Director tools
- Camera per scene (push, pull, pan, punch) chosen by the writer; the depth layers follow it.
- Transition per scene (cut, flash, whip-pan blur).
- Caption words pop in as they are spoken; numbers, CAPITAL and long words pop bigger and turn red.
- The writer lists 2-4 real sources; they go in the YouTube description ("Sources:") and the Details page data.

## Update 45 — Fix: random like-and-subscribe scene, stronger motion
- The like-and-subscribe scene now uses a sunburst backdrop drawn by code. Before, the Drawing AI was asked for a "gradient background" and invented random pictures (a motorcycle).
- Stronger movement: bigger camera push/pull (18-20%), bigger float and pulse on the drawn object, and up to 4 scenes per video (not 2) get a real moving clip from the picture-to-video AI (never the subscribe scene).

## Update 46 — Stronger real animation
- Up to 8 scenes per video (hook first, then spread out) are sent to the free picture-to-video AI; when the free GPU time is used up the rest keep the normal animation. Each clip plays forward then backward so it loops smoothly.
- Every scene has a gentle hand-held camera roll and drifting sparkles on top of the camera move.

## Update 47 — Never publish a degraded drawn video
Found in the last videos: Cloudflare's free pictures were used up, the Hugging Face painter kept failing ("fetch failed"), and the worker fell back to random stock pictures and published anyway (26 failed attempts in one video).
- A painter that fails 3 times in a row is switched off for that video. Drawn videos never fall back to random pictures: when every painter is down, the video waits (until the Cloudflare quota refreshes at 00:00 UTC) and is then painted properly.
- Hugging Face drawing has a second route: the public FLUX.1-schnell Space (same route as the picture-to-video AI), used when the direct service does not answer.
- A painter's "NSFW" rejection of an innocent prompt is retried once with a plain family-friendly prompt.
- Picture-to-video clips default to 3 per video: each clip costs about 2 minutes of the free Hugging Face GPU time, which is shared with drawing.

## Update 48 — Scenes drawn by code (the reference style, free)
New `worker/cartoonscene.ts`: flat, thick-outlined cartoon scenes drawn by code, like the reference videos: landscape, stage with curtains, sunburst, three big question marks, a big number or year, a globe, and "A vs B" cards with the two labels. The writer picks one for about half of the scenes (numbers, mysteries, the whole world, comparisons). They use no painting AI, so they cost no free quota, never come out wrong and look the same in every video; only a specific object is still painted. Camera, depth, sparkles and the character animate on top as before. The Details page shows them as "built-in".

## Update 49 — Tested against the real worker log
- Cloudflare still said "used up" at 00:11 UTC (just after the reset) and a video was parked for 24 h: after midnight UTC it now looks again in 20 minutes.
- When every painting AI is down, scenes are drawn by code (numbers, question marks, stage, landscape, sunburst) instead of stalling the video: the video is finished in the same cartoon style. Details shows these as "built-in".
- The Hugging Face "fetch failed" error now shows its real cause in the log, and the Space route reports its error text.
- Big numbers/years are smaller so they are not cut at the edges.

## Update 50 — Code-drawn scenes are chosen by the program; no more stalls in the quality check
- The writer AI never picked the code-drawn scenes (checked in the saved plans of the last 4 videos), so the program now picks up to 4 per video from the narration: a year or number → big number scene, "why/mystery/nobody knows" → question marks, "world/planet/countries" → globe. Never the first scene, the like-and-subscribe scene, the last scene, a scene with a red X, or two in a row.
- A used-up painter during the quality check no longer parks the whole video for hours: the scene keeps its current picture.

### Update 52 - Vector motion graphics
Number, question and VS scenes are now animated by code: the figure shoots in with overshoot and pulses, percentage figures fill a bar, years draw a timeline that ends in a popping dot, question marks drop in and squash, VS cards slide in. They are drawn in the caption layer (sharp, in time with the voice, no AI used).

### Update 53 - Cleaner cut-outs
After the cutting AI (rembg) runs, leftover background-coloured fringe within 2 px of the edge is removed and the soft edge is tightened, so cut-out objects have no white halo.

### Update 54 - Health check fixes
- The studio pages no longer crash when a logged-out visitor opens them (library error in the Vercel logs); they go to the start page.
- The safety reviewer no longer stops harmless explainers as "misleading" (it had stopped 6 of the last 10 videos). It still blocks hate, sexual content, graphic violence, self-harm and harmful instructions.

### Update 55 - Real facts only
The free writer was inventing "facts" and sources (for example "NASA simulates Martian moods with The Sims", "Quake engine trains ISS astronauts"). Now every video starts from a real Wikipedia article (free, no key): the writer picks real article titles, the article text becomes the fact sheet, the writer may only use what it says, and the video's Sources line lists that article. If Wikipedia cannot be reached the old way is used. Set the worker variable REAL_FACTS=off to switch this off.

### Update 56 - No more double picture, livelier objects
- The backdrop of a scene is now painted as the empty place only. Before, it was painted from the writer's full scene text (astronauts, consoles, droplets...), and the same thing was painted again as the pop-in cut-out, so the original stayed in the background behind it. The program also removes the subject's words and people words from the backdrop text, and the writer is told to describe only the place.
- The writer must pick one concrete drawable object as the subject (not "30% faster" or "a scenario").
- The cut-out object now sways and squashes and stretches like a bouncing cartoon object instead of only sliding and floating.

### Update 57 - Real motion in every scene (two routes)
1. **Drawn motion (always on, free, unlimited).** Every painted scene without an AI clip now becomes a looping clip with motion drawn by code on top of the picture: bubbles rising, twinkling stars, falling leaves, rain, snow, embers, hearts, coins, speed lines, and fish / birds / clouds / planets / rockets / UFOs drifting across. What fits is chosen from the words of the line. Switch off with `FX_CLIPS=off`.
2. **Kaggle free GPU (optional, real AI video).** Kaggle gives every free account about 30 GPU hours a week. When the worker has the secrets `KAGGLE_USERNAME` and `KAGGLE_KEY`, it sends the painted pictures of a video (hook first, up to `KAGGLE_CLIPS`, default 4) to a private Kaggle notebook that runs Stable Video Diffusion and returns one real animated clip per picture. Setup: make a free Kaggle account, verify your phone number (needed for GPU and internet in notebooks), open Settings > API > Create New Token, add the two values as GitHub secrets, and accept the model terms for `stabilityai/stable-video-diffusion-img2vid-xt` on Hugging Face (the same Hugging Face token as the drawing AI is used). If anything fails the video keeps the drawn motion.

### Update 58 - Every user adds their own Kaggle account
The API keys tab has a new "Kaggle: free GPU for real animated clips" card. Each user pastes their own Kaggle username and API key (steps are on the card). The key is checked with Kaggle, stored encrypted like the other keys, and the worker uses that user's own free GPU time for their videos. The `KAGGLE_USERNAME` / `KAGGLE_KEY` GitHub secrets are now only a fallback for accounts that have not added their own.

### Update 59 - Kaggle uses one API token
The Kaggle card takes only the new Kaggle API token (starts with KGAT_, Settings > API Tokens > Create New Token). It is checked with Kaggle, stored encrypted and sent as a Bearer token; the account name is found by the worker. Older username + key pairs saved before still work. Worker fallback secret: `KAGGLE_API_TOKEN`.

### Update 60 - Kaggle draws first, Cloudflare takes over
When a user has a Kaggle token, Kaggle is the FIRST Drawing AI: all pictures of a video (subjects and backdrops of every scene) are drawn by ONE notebook run on the user's free Kaggle GPU (SDXL-Turbo), then the same GPU animates some of them. When Kaggle cannot start (free GPU hours used up, no phone check, model terms missing) or fails, each picture falls back to the next painter (Cloudflare, then the code-drawn scenes) with no waiting; the next video tries Kaggle again first. Switch the Kaggle drawing off with `KAGGLE_DRAW=off`.

### Update 61 - Kaggle username, and a limit never stalls a video
- Kaggle needs the account name to start a notebook ("Invalid slug" otherwise), so the Kaggle card has an optional username field; clips and drawings both use it.
- Scenes are now drawn side by side when Kaggle is on, so when all painters are used up a scene is finished with a code-drawn picture instead of one scene stopping the whole video for a day.

## Update 62: Real AI video (Wan 2.2) on your free Kaggle GPU
A new picture option on the Character Story form: **Real AI video (Wan 2.2, your character)**. Shorts only. Every scene is a real generated video clip, not a picture with motion added.
- The writer adds a `place` and a `shot` (what the character does) to every scene. One private Kaggle GPU notebook paints an empty backdrop per scene (SDXL-Turbo), puts your own character on it (the first frame, so the character looks the same everywhere) and turns it into a clip with Wan 2.2 TI2V-5B. Clips are saved as soon as they are ready.
- A GitHub worker run only lasts about an hour, so the video waits with the status "Voice / AI clips" and the worker looks at the notebook every few minutes (`pollWan` in `worker/index.ts`). When it is done the clips are downloaded and the video is assembled (voice, captions, music) by `worker/wanvideo.ts`. A scene whose clip failed keeps its first frame with a slow camera move.
- Needs: your Kaggle token (and username) on the API keys tab, and a full-body character picture. It uses your free weekly Kaggle GPU time (about 30 hours): roughly 6 to 10 minutes per clip.
- Settings (optional environment variables of the worker): `WAN_FRAMES` (81 = 3.4 s per clip), `WAN_STEPS` (30), `WAN_BUDGET_MIN` (170: the notebook stops starting new clips after this).
- The Kaggle drawing notebook no longer carries the Hugging Face token.

## Update 63: Buttons answer instantly
- Delete, Discard and Retry in the Library change the screen the moment you press them. The request goes to the server in the background; if the server refuses, the video comes back with a message. There is no waiting and no second "are you sure" while the first is still being answered.
- The Autopilot switch flips at once (and back, with a message, if saving fails). Pressing it twice quickly ends on what you pressed last.
- Deleting an emote, the model picture, a background or a music track on the Character tab removes it at once.
- The Library page now runs its database lookups side by side instead of one after another, so the background refresh after a change is much faster.

## Update 64: Every button answers at once
- A small script (`TapFeedback`) makes every button, switch and menu item on the site pulse the instant it is pressed, before anything has loaded. Plain text buttons also dim while held down.
- The Studio tabs light up the moment you click one, while the page behind it loads.
- The channel picker, Channels tab (Open, Rename, About, Delete), the fix list and the Right / Wrong buttons show their result immediately and undo it with a message if the server refuses.
- The Log out buttons say "Logging out..." immediately.

## Update 65: Delete without a question, Discard all, Delete all
- Deleting a video from the Library no longer opens a confirm window. It disappears at once.
- New buttons above the Library list: **Discard all (N)** cancels every waiting video and returns the credits; **Delete all (N)** removes every failed or blocked video. Published videos are never touched by these two (the copy on YouTube is never touched at all). Both change the screen instantly and the server catches up in the background.

## Update 66: The free-limit timer no longer restarts every 10 minutes
- When a free writer's **per day** token limit is nearly used up it only gives back a trickle, so retrying every ten minutes never finished a video and each try spent the trickle on small lookups. The worker now waits for a real refill: at least 3 hours, or until Google's daily quota starts again (midnight in California), whichever comes first. The countdown shows that one time.
- Autopilot no longer starts a new video while one of the channel's videos is still waiting or being made, so the queue cannot pile up and use the quota.

## Update 67: Admin controls, locks and Quests (first part of the big upgrade)
- **Locked, not deleted.** A tab, category or API card that a plan does not include now stays visible with an animated chain lock. Pressing it opens "Subscribe to unlock this feature." with **See plans** and **Not now** (nothing moves until you choose). The Plans tab then says which plans include it. If the plan later includes it, it works again by itself.
- **Chain intro.** A short chain-lock animation with sound plays once per visit. Click to skip, there is a Mute button, and it stays silent until the browser allows sound.
- **Admin > Plans** now has "Channels allowed", plus tick-lists of tabs, categories and API cards each plan includes.
- **Admin > Site settings** (new): the most channels anyone can have, categories / tabs / API cards hidden for everyone (nothing is deleted), and a **credit price per 15 seconds for every category**. The price is used on the server when a video is made or retried, and shown on the buttons.
- **Quests** (new button at the top right). Progress is counted by the database, rewards are paid once inside one locked transaction, repeatable quests only count what you do after you first see them. **Admin > Quests** creates, edits, switches off and deletes quests (a quest that was already claimed is switched off instead of deleted).
- **Long video removed** from the Story tab, its server route and Autopilot. Old long videos are untouched.
- Database: `supabase/update-22-platform.sql` (already applied to the live project).

## Update 68: Facts, Stories, Slime ASMR, Eating ASMR
- **Facts** replaces "Facts & trivia" (old videos and saved settings keep working). On the Studio tab, **What this channel makes** has a tick list for every fact type (Science, Space, History, Myth vs. Fact ... 16 in all) with Select all / Deselect all. The choice is saved **per channel**. Facts videos are made only about ticked types, and the topic is matched to a real Wikipedia article so the writer cannot invent facts.
- **Stories** (story genres), **Slime ASMR** and **Eating ASMR** (types) have their own tick lists per channel.
- These three categories use real footage (`worker/footage.ts`). Footage comes only from sources that state a reuse licence (`worker/footage-sources.ts`): Pexels and Pixabay (if you chose one as your Video clips provider, both free), Wikimedia Commons and the Internet Archive. Public domain, CC0 and CC BY only; NonCommercial, NoDerivatives and ShareAlike clips are never used, and nothing is taken from YouTube. The licence, author and page of every clip are saved with the video and the credit is written in the description when a licence needs it. A clip is never used twice on the same channel.
- Stories: an AI story with a hook in the first sentence, an AI voice, captions timed to the voice and quiet music over the footage; the video is as long as the story (up to 59 s). Slime and Eating ASMR keep the clip's own sound when it has one, otherwise a calm quiet track plays.
- Story tab: "Pixel art + shapes", "Stock photos" and "Animated pixel cartoon" are removed; "AI movement and animation (+ sticker cutouts, your character)" replaces them (settings saved with the old styles open as the new one). Prices for the new categories are set in Admin > Site settings.

## Update 69: Sounds, Christmas theme, phone menu
- **Sounds everywhere** (`SoundEffects`): buttons, tabs, ticks and switches, windows opening and closing, green success and red error messages, a "video started" sound with a credit tick, reward claims and the chain lock. All sounds are made by the browser (no files). **Settings (gear) > Sounds**: on/off, volume, Test sound, Mute all. Saved in the browser. Sound only starts after the first tap, which is a browser rule.
- **Christmas theme** (Settings > Theme): a string of lights, a festive glow, snow caps on panels, buttons and tabs, and snowfall that piles up along the bottom of the screen and is pushed away by the mouse or a finger. Switching it on rings sleigh bells. **Snowfall** and **Calm snow** (fewer flakes) switches; no snow when the device asks for reduced motion; nothing can be clicked through or covered (the snow ignores clicks).
- **Phones**: a bottom menu (Studio, Story, Library, API keys, More) replaces the tab bar below 768 px wide, with a "More" sheet for the other tabs and Log out. Locked tabs keep their chain there too. Fields are 16 px (no zoom on iPhone) and buttons at least 44 px tall; the Quests list and settings menu fit the screen; the page can no longer scroll sideways.

## Update 70: Each channel's own API library
- **API keys tab, with two or more channels.** Every card (Script writer, Voice, Video, Drawing AI, YouTube app, Kaggle) is either **this channel's own setup** or the **shared setup** (what every channel without its own uses). Everything you saved before is shared and keeps working. A card shows which one it is, and **Save for** lets you pick "this channel only" or "shared". Editing one channel never changes another.
- **Copy for one card:** the **Copy or reset...** button inside each card. **Copy for the whole library:** the **Channel setups** panel at the top. Both offer: use another channel's (or the shared) setup for this channel, send this channel's setup to other channels (pick them, or All other channels), or reset this channel so it uses the shared setup again. Nobody is forced to match Channel 1.
- **Secret keys are not copied** unless you tick "Also copy the secret keys". Without it the provider and settings are copied, a key the target already has for the same provider is kept, and otherwise the card says "Copied, add the key" and counts as not set up until you paste it. Before anything is replaced a list shows exactly what will be replaced and you confirm. The YouTube channel login is never copied.
- Backend (`/api/keys/copy`, scope on the save and remove routes) checks that every channel belongs to you. The worker, the story and training tools and the "missing setup" checks use a channel's own setup first and the shared one second. Database: `api_keys.incomplete` (`supabase/update-23-channel-keys.sql`, applied).

## Update 71: AI animation, Roblox animation, Entertainment (Wan removed)
- **Wan video is removed** from the Story tab and the worker (`worker/wanvideo.ts` is gone). Settings saved with it open as "Painted scenes that move". The Kaggle card stays: the painted-scenes style still uses it.
- **How should your video be animated?** (bottom of the Story tab): **My character** (as before), **AI animation** (a flat 2D cartoon) or **Roblox animation** (a blocky 3D world). Both new looks are drawn entirely by code: people, crowds, props, camera, sound effects and music. No pictures are downloaded or painted, so they are free and never run out. They need no character upload.
- How it works (`worker/anim/`): the writer makes a storyboard (who is on stage, what is there, what each person does beat by beat), `worker/animplan.ts` checks and repairs it, `worker/anim/core.js` works out the exact stage at any moment, `rig2d.js` / `rig3d.js` draw it, `worker/animrender.ts` photographs every frame in headless Chrome (30 per second, so it never lags) and ffmpeg joins them with the voice, `worker/animsound.ts` makes the music and effects (footsteps, digging, bites, ladder taps, creaking chests, cheers...).
- **Entertainment** is a new category on the Studio tab with its own tick list (What this channel makes): **Funny story** (AI animation or Roblox animation) and the trending **In this town everyone ... except me** videos (partying, climbs a ladder, jumps, runs, laughs, claps, or a fresh idea every time). The "In this town" types are **Roblox animation only**: the Story tab greys them out until Roblox animation is chosen, and the server refuses them otherwise.
- **Story tab categories** now also list Facts, Stories, Slime ASMR, Eating ASMR and Entertainment.
- The GitHub Action installs a browser for this (`google-chrome` is already on GitHub's computers; otherwise a free Chromium). `playwright-core` was added to `package.json`. A Roblox video takes a few minutes to draw (it runs on free GitHub minutes), an AI animation about half a minute.

## Update 72: Five looks, tick-a-category, In this town, channel setup, padlock
- **In this town...** is now ONE idea ("In this town... (a fresh idea every time)"). The six fixed versions (partying, ladder, jump, run, laugh, clap) are gone. It has its own category and is always Roblox animation.
- **Story tab, five looks:** Real photos or videos, AI photos, Mix of AI and real, Roblox animation, AI animation. Every look has an optional **Put my character in the video**. In the two animations your character's head is placed on the main character (the first emote, or the head piece, is used).
- **Forced looks:** ASMR categories always use real video clips (`worker/footage.ts`); "In this town..." always uses Roblox animation; Entertainment is always an animation; with the Real look, Stories also uses real clips. When several categories are ticked, one is picked for each video and its rule applies (`resolveStory` in `src/lib/story.ts`, used by the Story route and by autopilot).
- **Tick a category, then what is inside it** (Story tab and the autopilot card in Character Story mode). A channel with nothing saved starts with the kinds of video it was made for ticked.
- **New channel:** no niche box any more (the account's niche, set at sign-up, is used). Choose ASMR, In this town, Entertainment, Facts and/or Stories. Channel cards show finished and published numbers only; "Videos made today" counts only published videos.
- **Removed:** the Kaggle card and everything behind it, the Story tab "Look preview", the Character tab "Emote studio", the chain animation. Locked things keep a padlock; pressing one plays the plans snapping into place, the padlock closing and "Subscribe for more".
- **Christmas theme** is the default look (a choice made earlier is replaced once; you can still switch in Settings).
- Not testable here: real script writing, voices, YouTube upload and the Actions browser step.

## Update 73: Fresh video ideas, explainer pictures, voice backup, livelier Christmas
- **Animated videos no longer all dig up treasure.** Before the storyboard, the writer now invents a fresh idea for each video (an explainer, a comedy, a mystery or a challenge; about a ticked category when there is one) and avoids the titles you made before. Digging and treasure are only allowed when the idea is about them. The storyboard must show what the narrator says.
- **Explainer pictures** (`worker/anim/core.js`, `rig2d.js`, `rig3d.js`): computer, server, router, cloud, globe, phone, light bulb, gear, rocket, book, wifi, chip, lock and folder boards, plus a **cable** with moving data blocks, so "how the Internet works" can actually show computers, cables, servers and clouds.
- **Voice backup** (`worker/providers.ts`): the free Edge voice now tries three times; if it still does not answer from GitHub's computers, a free backup voice (Google Translate speech) is used. Longer real error messages are shown instead of the generic one.
- **Christmas theme** (`src/components/ThemeEffects.tsx`, `globals.css`): the lights are a curved sagging garland of shaded 3D bulbs that glow, twinkle and swing when the mouse passes near. Snow on buttons, tabs and panels now builds up slowly (about ten minutes, restarts with a new browser session). With a mouse, **drag the snow along the bottom to roll a snowball** (it grows and scoops the snow), **pick balls up and drop them**, put a smaller ball on a bigger one to make a snowman (face with two balls, hat, scarf and arms with three), double-click a ball to melt it. A ball only takes a click when you press on the ball or on bare background right on the snow, so buttons always work. Snowballs need a mouse (not touch). Settings "snow off" and "calm" and reduced motion are respected.

## Update 74: Animated videos, second pass (camera, depth, your character's body, no random chest)
- **Camera moves** in every beat (slow push in, drift sideways, pull out), blended smoothly between beats, with a little handheld sway. In the Roblox look the camera also orbits slightly.
- **Depth and shadows:** soft shadows under every person and picture (they shrink when someone jumps), shading on bodies and heads, haze between the far and near scenery, and a light vignette. The scene sits in the middle of the tall frame instead of the bottom.
- **People move:** they breathe and shift their weight, blink, and while a person is speaking their mouth moves, the head nods and they gesture with their arms.
- **Your character's real body:** the hero is now built from all the pieces you uploaded (head, chest, arms, hands, legs), placed with the same layout logic as the Character tab; the arms and head move. Without pieces, the head picture is still used on the cartoon body. In the Roblox look your character is a flat standee that always faces the camera.
- **No chest, hole, shovel or pie unless the idea is about treasure or eating** (the server now strips them from the storyboard; before it only asked the writer nicely).
- **A real PC picture** (monitor, keyboard and tower); people are placed at least 22 units away from pictures they talk about, turned toward them, and "point" turns them to face the picture. Cast members are spread 26+ units apart.

## Update 75: Christmas polish (snowball crunch & crumble, wind, better lights, tab scene, no sideways scroll)
- **Phone never scrolls sideways:** `overflow-x: clip` on both `html` and `body`, `overscroll-behavior-x: none`, and `touch-action: pan-y pinch-zoom` on phones (`globals.css`).
- **Snowballs feel better** (`ThemeEffects.tsx`, `src/lib/sound.ts`): rolling sprays snow behind the ball, makes a crunch sound, and the ball grows faster as it scoops the pile; it squashes when it lands, and you hear a soft pat/pop when you grab or drop one. A ball held high shows cracks. **A drop from high up crumbles the ball** (and anything stacked on it); **a 4th ball on a snowman makes the whole snowman shake and crumble top-down** into snow chunks, dust and a crumble sound; double-click also crumbles. Finishing a 3-ball snowman gives a sparkle and a jingle. Held balls pass through other balls so you can place one on top. Sounds follow the site's sound setting.
- **Snow flakes:** smaller, with three kinds (tiny dots, six-armed crystals, soft out-of-focus ones). **Moving the mouse makes wind**: nearby flakes are blown along and swirl around the pointer.
- **Lights:** a pine-needle garland with berries and red bows, five bulb kinds (teardrop, round, star, shiny ball, gold bell), twinkle / chase / alternate / breathing patterns, glints, light spilling on the rope, and sparks when you swipe through them.
- **Snow on buttons:** it now grows smoothly (CSS `@property --snowc`). Point at a button or tab and the snow slides off in a puff of flakes, then slowly builds up again in ~40 s.
- **Tab scene** (`ChristmasTabsDecor.tsx`, shown above the tabs on desktop): a snow drift with gifts, a snowman, twinkles and a waving Santa with his sack.
- Touch screens still cannot roll balls. Tested in desktop Chromium only, not on a real phone.

## Update 76: Cartoon engine, stage 1 (85 places, outlines, lighting, camera shots, captions, transitions, comedy effects, sound design, script checks)
Everything runs on the free worker; no new service, no paid API. Only the worker changes (nothing for Vercel to build).
- **85 places** (`worker/anim/locs.js`, `scene2d.js`): outside (city street, alley, rooftop, park, beach, desert, airport, stadium, Egyptian street...), fantasy (future city, cyberpunk, alien planet, moon, castle, dream world...) and inside (bedroom, kitchen, classroom, office, mall, hospital, arcade, cinema...). Each has layered parallax scenery (sky, far, middle, ground, things in front of the people), its own objects, palette and light, and **four times of day**: day, sunset, night, storm (rain and lightning). A beat can name `loc` and `tod`; old storyboards still work (meadow/town/night/room map to places).
- **Look** (`rig2d.js`): thick **black outlines** on every character (same thickness in pixels at every zoom, so never hairy or huge), eyebrows, pupils, tears, anger marks, half-closed eyes, squash and stretch, hair swing, a **colour grade per time of day**, a soft shadow under the feet plus a longer one pointing away from the light.
- **Camera** (`core.js`): 20 shots (extreme close-up to extreme wide, low, high, bird's-eye, aerial, dutch, over-the-shoulder, point of view, tracking, dolly in/out, whip pan, orbit, crane, reveal), moves with speed and easing, a quick reaction cut inside a beat, comedic zoom and shake. Tilt, roll, shake and blur are applied to the whole picture in 2D and in the 3D Roblox look.
- **Captions, transitions, comedy effects** (`overlay.js`, shared by both looks): captions are fitted to the screen (up to 3 lines, safe margins, yellow or white per speaker, emphasised words, thick black outline) and appear in 7 ways (pop, fade, typewriter, word by word, bounce, shake, slide), timed to the voice. 10 transitions (fade to black, fade, swipe, slide, zoom, whip, blur, glitch, match, iris reveal). Effects: sweat drops, question mark, shock lines, impact star with a word, red circle with arrow, "meanwhile" card, speed lines, flash, black and white, anger, freeze frame. All drawn by code, nothing copied from anywhere.
- **Script writer** (`animplan.ts`, `animation.ts`): the writer is told the whole place list and shot list, a hook / setup / development / payoff structure (never "hello guys"), distinct personalities (nervous, overconfident, serious, dumb, sarcastic, dramatic) and who is speaking. The answer is validated and repaired (unknown places, shots, effects and transitions are fixed, shots are not repeated, everyone on stage reacts, effects and transitions are added when missing). A **rule-based quality score** (hook, places, shots, dialogue, animation, humour, captions, editing, ending) is logged; a weak script (under 78) is sent back **once** with the exact problems, and the better of the two is kept. Up to 10 beats.
- **Sound** (`animsound.ts`, `animation.ts`): 7 music moods (happy, party, comedy, suspense, dramatic, calm, action) chosen by the writer; sounds for every transition and comedy effect; a background for each place (traffic, birds, wind, rain, crowd, office, shop, restaurant, waves, crickets, hum, space, machines, arcade); each character has its own voice pitch; the music dips under the voice (sidechain) and the final mix is levelled to -14 LUFS with a limiter. `SFX_CATALOG` lists every generated sound with its licence ("original, generated by code, free for monetized use").
- **Tested** in Chromium: all 85 places in day, sunset, night and storm with no page errors, all 20 shots, all effects and transitions in 2D and 3D, old storyboards, a 12 s video through the real ffmpeg pipeline (about 0.14 s a frame in 2D, 0.28 s in 3D), music and effect generation for every mood, the ffmpeg mix and voice pitch commands, the normaliser and score on a messy sample.
- **Finished in Update 77:** the sound and music library, separate voices per character, rim lighting, real cross-fades and slow motion. (Original note:  true rim lighting; real cross-fades; slow motion. Script revision and real storyboards could not be tested here (they need the AI keys). )

## Update 77: Sound library, separate voices, rim light, real cross-fades, slow motion
Run `supabase/update-24-sound-library.sql` in Supabase once (already applied to the project by the assistant). The Sounds tab needs a Vercel build; the rest runs on the free worker.
- **Sounds tab** (`src/app/studio/sounds`, `src/components/SoundLibrary.tsx`, `src/app/api/sounds/*`): search by words, filter by type (music, effects, ambience), category and licence, favourites, a play button that fetches a short-lived link only when pressed, a Download button, and a licence screen per file (licence name and link, creator, original page, whether monetized videos are allowed, and a copyable credit line for CC BY).
- **What is in it** (`worker/soundlib.ts`): (1) **built-in sounds made by our own code**: every effect from `SFX_CATALOG` plus a deep and a high version of each, 15 place ambiences, and the 7 music moods in 4 keys/speeds each (28 loops), all original so no credit is needed; (2) **Openverse recordings**, only when the licence is CC0, public domain or CC BY (searched with that filter and checked again before saving; NonCommercial, NoDerivatives and ShareAlike are refused). The credit line is stored for CC BY. Files are copied into a private Supabase bucket (`sound-library`) and handed out through signed links. Nothing is ever deleted.
- **How it fills:** on the Sounds tab the owner presses "Build / refresh library"; the worker (when no video is being made) adds what is missing, 25 minutes at most per run, and writes a status line the owner sees on the tab. Pressing it again continues where it stopped. Openverse is used without a key and politely (pauses between requests); if it answers "too many requests" the build stops and the next press continues.
- **Not wired into video making:** videos still use the soundtrack the worker generates. Library music is for you to download; it is not mixed into videos automatically, so no CC BY credit can be forgotten.
- **Separate voices per character** (`worker/animvoices.ts`, `animation.ts`): with the free Edge voices every character in the cast gets its own real voice of the matching gender in the video's language (the first character keeps the voice you picked); only when the voice service has no more voices, or you use ElevenLabs/OpenAI, characters share a voice with a small pitch difference.
- **Rim light** (`rig2d.js`, `scene2d.js`): a coloured edge light on the side facing the light (orange at sunset, cyan/magenta near neon and screens, warm near fire, blue in storms and at night).
- **Real cross-fades** (`animrender.ts`, `overlay.js`): the new transition "crossfade" blends the last frames of one scene with the first frames of the next (the renderer draws both scenes and mixes them), 0.5 s long.
- **Slow motion** (`core.js`, `overlay.js`, `animsound.ts`): the effect "slow" slows time to 30% for a moment, with a blue vignette, letterbox bars and a "slow-mo" sound. The writer is told about both and the repair step adds one slow-mo moment to longer videos.
- **Tested:** the library builder against a fake database (85 built-in files made, wrong licences and over-long tracks refused, CC BY credit saved); the Sounds page in Chromium on desktop and phone width (search, play, licence dialog, no sideways scroll, no errors); crossfade, slow motion and rim light frames; 5-second renders in 2D and 3D with no page errors; the worker bundle.
- **Not tested here (no network/keys in my sandbox):** a real Openverse search and download, the real Supabase upload and signed links, real Edge voices for each character, and the page's final look with the site's styles. Check the first build's status line on the Sounds tab.

## Update 78: Real lip sync and 24 facial expressions (Stage 1 of the visual-storytelling upgrade)
Nothing to run in Supabase or Vercel; this is all on the free worker.
- **Lip sync** (`worker/animlip.ts`, `core.js` `A.lipAt`, `rig2d.js` `drawMouth`): after each line's voice is made, the audio file is decoded and measured (loudness every 10 ms). Speech and pauses are found in the sound, the pauses are matched to the commas and full stops of the line, and the letters of each word (English and Arabic spelling rules) are spread over the time the voice really speaks. Each sound becomes one of 13 mouth shapes (rest, A, E, I, O, U, M/B/P, F/V, L, TH, S/Z, R, W) with teeth and tongue, and the mouth opens as wide as the voice is loud. The mouth is closed in silence, only the speaker moves their mouth, and the head, brows and body add small emphasis on loud words. **Honest limit:** this aligns the known text to the measured audio; it is not a speech recogniser, so it can drift on a long word but never talks while the voice is silent. If the measuring fails for a line, that line falls back to the old simple mouth and the worker log says so.
- **24 expressions** (`A.EXPR`, `A.exprAt`, `animplan.ts` `EXPRESSIONS`): neutral, happy, very happy, sad, angry, furious, confused, curious, surprised, shocked, scared, nervous, embarrassed, suspicious, disgusted, laughing, crying, thinking, bored, sleepy, excited, sarcastic, smug, unimpressed. Each is a set of eyebrow, eyelid, eye size, cheek blush, pupil, smile, head tilt and tear values; a beat's face blends in over 0.25 s from the previous one. The writer is asked to pick a face per person per beat (`emo`); when it does not, the repair step chooses one from the line, the actions and the effects, and the listener reacts.
- **Tested:** the timing on a synthetic recording (English and Arabic, rests at the comma), a sheet of the mouth shapes and a sheet of all 24 faces in Chromium, 2D and 3D renders without page errors, the worker bundle, the face picker on a sample storyboard. **Not tested:** timing on a real Edge voice recording (no network here) — check the first video's mouth.
- **Coming in the next stages:** real cast shadows, the story planner for props/objects/cutaways, object scale and collision checks, safe-zone text placement.

## Update 79: Real cast shadows (Stage 2)
- **Characters** (`worker/anim/rig2d.js`): the shadow is now the character's own drawing (body, head, hair, arms, legs) flattened onto the floor along the light direction of the time of day, so it follows every pose: walking legs, raised arms, leaning, sitting. It stays on the floor when the character jumps and becomes lighter and softer with height. A small dark contact patch sits under the feet. Light comes from the scene (`LF`): long and sideways at sunset, short in daylight, soft at night and in storms.
- **Objects:** trees, houses, ladders, signs, chests, computers, servers, globes, books and similar props cast the same kind of shadow and keep their own contact patch.
- **Not done:** shadows of the objects that are painted into the location backgrounds (benches, lamp posts), and shadows in the 3D (Roblox) look.
- **Cost:** 2D frames take about 40% longer to draw (about 0.19 s instead of 0.13 s), so a full video takes a few minutes more in the worker.
- **Tested:** park, street and beach at day and sunset with a walk, a jump, a run and a sit; all 85 places x times of day and the old storyboards without page errors.

## Update 80: Visual storytelling planner, real-size objects, cut-away cards (Stage 3)
Worker only; nothing to run in Supabase or Vercel.
- **Real-size objects** (`core.js`, `rig2d.js`): `mobile` (a small phone), `cup` and `table` are drawn in the same units as a person, so a phone is the size of a phone in a hand and a table reaches a person's waist. A person can **take** (reach, grab, lift), **hold** (keeps it in the hand, the eyes look down at a phone) and **put** (lowers it onto a table or the floor) an object; the object follows the real hand position, is drawn in front of the hand, and stays on the table it was put on. A phone can **vibrate** (it shakes, lights up, yellow buzz lines, and a buzz sound in `animsound.ts`). Table shadows are cast like the others.
- **Cut-away cards** (`overlay.js`, beat field `cut`): a card pops up above the scene with the picture of the thing being explained: the real mechanism (new drawing `motor`: a small motor with a spinning off-centre weight, banner "THE REAL THING") or an imagined comparison (new drawing `bee`, banner "IMAGINATION - NOT REAL"), or any of the existing pictures (gear, chip, wifi, cloud, server, lock, globe...). An invented comparison is never shown as the truth.
- **Planner** (`animplan.ts`): every noun a line names (phone, motor, bee, wifi, computer, cloud, server, globe, idea, gear, rocket, chip, lock, folder, book) must be on screen; when it is not, the repair step adds a cut-away card (at most one every other beat) and the quality score has a new "visuals" part with a plain-language issue for the writer. The writer is also told about faces, real-size objects, cut-aways, and to choose one person, two, or a crowd only as the story needs (the quality check flags people who never speak). Objects only move the way the story says: a `put` of something that was never held is removed, two people cannot hold the same object. Table-first ordering and "on": "<table>" placement.
- **Limits:** real-size objects and held items are drawn by the 2D cartoon look only (the Roblox look drops them); cut-aways work in both. The noun list is a fixed vocabulary, not a general language model: things outside it rely on the writer.
- **Tested:** the phone scene (small phone in a hand, vibrating), the vibration explanation (motor card, bee card marked as imagination), and a cup taken from a table and put back, in Chromium; the planner on a sample storyboard (invalid put removed, cut-aways added, quality part); the bundle; all 85 places and the old storyboards without page errors.
- **Next (Stage 4):** safe-zone and collision checks for text and objects, a measured-frame inspector, and the remaining acceptance scenes (two people on a detailed street, captions and speech bubbles, the muted full-video test).

## Update 81: Picture inspector, verb coverage, acceptance scenes (Stage 4)
- **Picture inspector** (`worker/anim/inspect.js`, `layoutCheck` in `animrender.ts`, `fixLayout` in `animplan.ts`): before the real render the worker draws a sample frame every 0.4 s of the 2D look and measures it: people cut by the edge of the picture (the speaker and the focused person, everybody in wide shots), captions or cut-away cards covering a face, captions outside the frame, pictures covering each other, a person standing in front of a picture. Each problem is repaired in the storyboard (people no longer walk out of the frame, the shot widens, the caption moves to the top of the screen, the card moves away, pictures slide apart) and the frames are checked again, up to two repairs. What cannot be repaired is written to the worker log. The 3D look is not inspected (it has no face positions yet).
- **Verbs:** a line that says run, walk, jump, dance, laugh, cry, wave, point, sit, fall, cheer or clap gets that action for the speaker if the writer did not give one. A card may carry on into the next beat when the same thing is still being explained; the cap style hat no longer covers the eyes.
- **Acceptance scenes run in Chromium:** A (one person, small phone in the hand, vibrating), B (why a phone vibrates: the real motor card, then the bee card marked as imagination), C (two people on a detailed street, a sign, a tree, a run), D (cup taken from a table and put back), E (a long line with a card: caption fits, measured and wrapped), F (a six-beat story checked beat by beat: every noun and verb has a picture or action). All run without page errors; the inspector finds no problem in A, B, D, E, F and repairs C's people running out of the frame.
- **Not verified (honest list):** the real voice timing of the lip sync on an Edge recording, a full 60 s render of a new-style story in GitHub Actions, the 3D look with the new features (it skips real-size objects), and whether the AI writer uses the new fields well: the repair steps fill in what it leaves out, so check the first few videos.

## Update 82: Better bodies, characters walk up to what they take
- **Anatomy** (`worker/anim/rig2d.js`): every person now has a visible neck with a collar opening, a tapered torso with a shirt hem, arms in two parts (upper arm and forearm with a real elbow that bends with the reach), bare wrists with a mitten hand and a thumb, legs in two parts (thigh and shin with a knee that bends when the leg swings back, a faint knee crease) and real shoes with a sole and a toe cap that stay level with the floor. The head sits on the neck (18 units higher than before). Outline thickness is unchanged (same outline system). The cap style's brim no longer covers the eyes.
- **Takes and puts:** a person who takes or puts down something first walks up to it (`approachObjects` in `animplan.ts`), then reaches.
- **Cost:** about 0.19 s per 2D frame (was 0.13 s before the shadows).
- **Still simpler than the spec:** the torso is one shape (no separate chest and waist), feet are one shape (no toes), fingers are a mitten, clothes are a shirt and trousers only (no jackets, patterns or accessories beyond the existing hats and glasses), and the walk has no foot-planting solver (feet can still slide a little).
- **Tested:** walk, jump and run sequences in a park, the cup scene (walks up, takes, holds, puts back), the phone scenes, and all earlier acceptance scenes without page errors.
