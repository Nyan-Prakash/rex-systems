# Reel agent: edit prototype

Phase 1 of the Reel Content Agent design doc: steps 1 to 6 of the editing agent, run on one raw take.

    npm run edit -- /path/to/raw-take.mp4

Output lands in `runs/<name>/`: `final.mp4` (1080x1920), `stills.png` (one frame per scene), `timeline.json` (the edit decisions) and the intermediate files. Run `npm run edit` with no arguments for the options.

| Step | File | How |
| --- | --- | --- |
| 1 Transcribe | `src/pipeline/transcribe.ts` | whisper.cpp, word-level timestamps |
| 2 Clean cut | `src/pipeline/cleancut.ts` | drops fillers, long silences and failed takes (keeps the last take of a line) |
| 3 Direct | `src/pipeline/direct.ts` | Claude writes the timeline through the `claude` CLI; rule-based fallback |
| 4 Stage | `src/pipeline/stage.ts` | cartoon only: Claude writes a film for this take in `src/films/made`, renders frames, looks at them and fixes them (`src/films/GUIDE.md`); `src/pipeline/filmcheck.ts` runs the film through the whole reel before it is used |
| 5 Cutout | `src/pipeline/matte.ts` | `@remotion/video-matting`, transparent VP9 WebM, only for the scenes whose layout shows the cutout, or a film's cutout face cues (`src/cutouts.ts`) |
| 6 Animate | `src/remotion/Graphics.tsx` | backdrop and inserts (headline, bullets, stat, keywords) |
| 7 Composite | `src/remotion/Reel.tsx` | the five layouts, punch-ins, word-by-word captions |

`--style cartoon` (Animation style: Cartoon in the app) makes the reel a Lemo-Opuscar Mid-century Cartoon. The stage step has Claude (the `claude` CLI, which may read the project, write only in `src/films/made` and run only `src/pipeline/frames.ts`) write a film for the take, the way `src/films/brex.ts` was written by hand: characters and props per scene, timed to the words, with the speaker in a round badge (`src/remotion/ToonReel.tsx`). It takes about 15 minutes; `REX_FILM_MODEL` picks the model. When there is no film (`--no-claude`, or one that fails its check) `src/films/auto.ts` draws a plainer cartoon from the timeline. `npx tsx src/pipeline/frames.ts <run> --film <name> --at 1.5,3,4.2` renders single frames of a film into one sheet. Changing the style redoes the edit from the stage step.

Settings and their defaults are in `src/config.ts`. The brand colours there are placeholders.

Redo part of a run without repeating the slow steps: `--from direct` re-directs, cuts out any scenes that are newly a cutout (the rest are kept in `public/cutouts`) and re-renders, `--from matte` cuts every one out again, `--from composite` only re-renders. `--draft file.json` supplies the timeline instead of asking Claude.

The web app, Rex Systems, is `npm run app` (http://localhost:4321): upload a take, watch the edit run, and see every video under Videos, split into Drafts and Published. A finished video can be posted to Instagram and to a Facebook Page as a Reel, and uploaded to YouTube, from its page; "Mark as published" on its own is only a label in `job.json`. On the Record page, "Check the cut first" stops once the take has been transcribed and shows its timeline: the sound, the words, and the stretches the cut would leave out (pauses, retakes, filler words). Click a word to cut it or bring it back, drag across the sound to cut a stretch, drag the edge of a cut to move it, and play it with the cuts skipped. Approving writes the cut to `cuts.json` in the run's folder and the video is made from it (`--cuts`). "Edit the cut" on a finished video opens the same screen for it (`--review` is the step that prepares it). Deleting a video (the bin on its card, or "Delete this video" on its page) moves its folder to `.trash/runs`; the take in `uploads` is kept.

## Posting to Instagram

The code is in `src/publish/instagram.ts`. It uses the Instagram API with Unified Login, so the account must be a Business or Creator account. Posting to your own account needs no app review.

1. At developers.facebook.com, create an app with the use case "Manage messaging & content on Instagram". The app must belong to a business portfolio.
2. In the app: Use cases > Customize > API setup with Unified login. Create a configuration that includes `instagram_basic` and `instagram_content_publish`.
3. Under "Generate access tokens", add your Instagram account as an Instagram Tester, and accept the invitation in Instagram on the web (Settings > Apps and websites > Tester invites).
4. Press Generate token and copy it; it is shown once.
5. Copy `.env.example` to `.env`, set `INSTAGRAM_ACCESS_TOKEN` to the token, and restart the app.
6. Open a finished video, write a caption and post.

How long the token lasts is set by the configuration in step 2. When it stops working, generate another.

Instead of pasting a token, the app can run the sign-in itself (a Connect Instagram button): set `META_APP_ID`, `META_APP_SECRET` and `META_LOGIN_CONFIG_ID`. Meta only redirects to https, so this needs a tunnel to the app and `INSTAGRAM_REDIRECT_URI` set to `https://<tunnel>/auth/instagram/callback`, the same address saved in the configuration.

The video is uploaded straight from this machine. If Instagram refuses that, run a tunnel (for example `cloudflared tunnel --url http://localhost:4321`) and set `PUBLIC_BASE_URL` to its https address: Instagram then fetches the video from an unguessable address that exists only while the post is in progress. Through the tunnel, the app answers nothing else except the sign-in callback.

## Scheduling Instagram posts

A finished video has one Publish card for Instagram, YouTube and Facebook: where, when and the words are set once, and one Change time and one Cancel apply to all of them. Scheduled videos have their own column on the board.

For Instagram, scheduling hands the video to a small job on your own Cloudflare account (`scheduler/`), which posts it at its time whether or not this computer is on. The app only has to be running while the video is sent. When it is next open it reads back what happened. Until a post is being published it can be moved or cancelled from the video's page, and the video cannot be re-edited or deleted while it waits.

1. Set up posting to Instagram first (above).
2. Make a free account at https://dash.cloudflare.com/sign-up.
3. In the dashboard, open R2 (storage) and finish its checkout. The free allowance is 10 GB. The job deletes each video once it is posted, and refuses new ones past 5 GB or 50 waiting posts, so it stays free.
4. Run `npm run scheduler:setup`. It opens a Cloudflare sign-in, puts the job online, copies the Instagram token to it as a secret, and writes `SCHEDULER_URL` and `SCHEDULER_SECRET` to `.env`. If it asks for a workers.dev subdomain, any name will do.
5. Restart the app.

Run `npm run scheduler:setup` again whenever the Instagram token changes: the cloud keeps its own copy. Posts already waiting are kept.

The job wakes every minute. It gives Instagram the video ten minutes ahead, publishes at the minute chosen, and tries up to three times. If the answer to "publish" is lost, it asks Instagram whether the reel went up before trying again, so a post never goes out twice. Trial reels from the Tests tab still go out from this app, not from the cloud. Its tests: `cd scheduler && npm test`.

## Posting to YouTube

The code is in `src/publish/youtube.ts`. It uses the YouTube Data API, which is free: 100 uploads a day per Google Cloud project. A vertical video of up to three minutes is shown as a Short.

1. At https://console.cloud.google.com/projectcreate, create a project.
2. At https://console.cloud.google.com/apis/library/youtube.googleapis.com, with that project chosen, press Enable.
3. At https://console.cloud.google.com/auth/overview, press Get started: give the app a name, your email, audience External, and finish.
4. At https://console.cloud.google.com/auth/audience, under Test users, add the Google account that owns your YouTube channel.
5. At https://console.cloud.google.com/auth/clients, create a client of type "Web application" with the authorised redirect URI `http://localhost:4321/auth/youtube/callback`. Copy the client ID and the client secret.
6. Set `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET` in `.env` and restart the app.
7. Open a finished video and press Connect YouTube. Google warns that it has not verified the app: choose Advanced, then "Go to (your app's name)", and tick both boxes.
8. Upload one video as Public to see what YouTube does with it.

Scheduling uploads the video straight away as private with a publish time, and YouTube makes it public then: nothing here has to be running, and Cloudflare is not involved. Cancelling leaves the video on YouTube as private, and scheduling the same version again uses it. A change made in YouTube Studio is noticed. A sign-in from before the app could change times has to be made once more.

The sign-in is kept in `.secrets/youtube.json`. While the project's audience is "Testing", Google ends the sign-in after seven days and the app asks you to connect again. To stop that, press Publish app at https://console.cloud.google.com/auth/audience; for your own account the unverified-app warning is the only cost.

YouTube has kept uploads from Google Cloud projects it has not audited private, whatever was asked for. Its current guide says it no longer does. The app reads back what YouTube made of each upload and says so on the video's page if it was kept private. If that happens and YouTube Studio will not let you make it public, the project needs YouTube's audit (https://support.google.com/youtube/contact/yt_api_form), or the video has to be uploaded in YouTube itself.

## Posting to Facebook

The code is in `src/publish/facebook.ts`. It posts Reels to a Facebook Page; Meta's API cannot post to a personal profile. The video has to be 3 to 90 seconds long, and Facebook takes 30 posts a day from an app.

1. Use the Meta app you made for Instagram, or make one, in the business portfolio that owns your Page. Add the use case "Manage everything on your Page".
2. At https://business.facebook.com/settings, under System users, add a system user (or use one you have). Assign it the Page, with permission to create content, and the app.
3. Press Generate token for it: choose the app, the expiry "Never", and the permissions `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`. Copy the token; it is shown once.
4. Set `FACEBOOK_ACCESS_TOKEN` in `.env` to it. If it covers more than one Page, set `FACEBOOK_PAGE` to the name or ID of the one to post to. Restart the app.

A Page's own token works too. One copied straight from the Graph API Explorer stops working within hours.

Scheduling hands the video to Facebook straight away and Facebook publishes it at its time, up to 28 days ahead: nothing here has to be running, and Cloudflare is not involved. Cancelling deletes the scheduled Reel from Facebook; your words are kept. Meta does not document changing the time of a scheduled Reel, so the app reads the new time back and says so if Facebook did not keep it: change it in Meta Business Suite then. Changes made there are noticed.

The cover is the one Facebook picks, and the first comment is not posted there. Failed requests are written to `.cache/facebook.log`.

Tests stay on Instagram: YouTube and Facebook have no trial reels here.

TikTok is not built yet.

Loudness: every video comes out at about -14 LUFS, which is what Instagram, YouTube and Facebook play at, however quietly the take was recorded (`src/pipeline/mix.ts`). The voice has its rumble taken off and its loud syllables evened out first, and effects and music are set against that voice. `--from sfx` re-mixes a video made before this without re-rendering it.

## Footage

In the blueprint style (`--style blueprint`) a reel can show film of the thing itself, such as the company's advertisement or the news report of the day, in place of a page about it. While the edit is directed, the app:

1. has Claude write four YouTube searches for the story, from what is said in the take and the script's facts;
2. fetches the videos of five minutes or less that come back (twelve at most), into `.cache/footage`, and splits each into its shots;
3. has Claude look at one frame of every shot and say which videos are footage from the time, and what each usable shot shows. Later videos about the story, other campaigns of the same company, watermarked uploads and screen recordings are turned down;
4. lists those shots for the director, which may put one on any line that names what it shows;
5. cuts each shot asked for to its scene's length, silent, with black bars cropped off, slowed a little if it is shorter than the line.

What was searched, which videos were used and every usable shot are in the run's `footage/footage.json`, with the contact sheets Claude looked at beside it. The step adds about five minutes to an edit. It needs `yt-dlp` (`brew install yt-dlp`); without it, or when nothing usable is found, the reel is made from pages and photos as before.

Advertisements and news broadcasts are their owners' copyright. A platform may mute or block a reel that shows them, and the app does not judge that for you.

The code is in `src/pipeline/footage.ts`; a clip is an evidence insert with a `clip` beside its still (`src/types.ts`).

Music: put tracks (mp3, m4a, wav, flac, ogg) in `assets/music`. Each video gets one of them, the same one every time it is re-edited, chosen to fit the story: Claude reads what is said and names the kind of music it should have, and the track comes from those tagged with that kind in `assets/music/moods.json`, or with the nearest kind that has a track. There are four: caper (heist funk, for a scam or a scheme), mischief (plucked strings over a beat, for a blunder told for how silly it was), stakes (a piano over a hard beat, for big money and a decision that cost a company) and dark (a bare, heavy beat, for a story told as one in which people were hurt). Tracks in `assets/music/unused` are never picked. A video keeps its track when it is re-edited, and a new video passes over the tracks of the videos made just before it. A track not listed there is only used when nothing fits. Tracks that last the whole video are preferred. `--mood dark` sets the kind by hand. A track a little shorter than the video is slowed, by an eighth at most, so it plays once through and still ends on its last note. The music has a shape taken from the story (`src/pipeline/musicshape.ts`): it is up for the hook, settles a little low and climbs a step at each new section, drops out just before the line the story turns on, which Claude names, so that line is said over nothing, and lifts into the last line, and its last note rings once you have stopped speaking. Its level is set from the stretch of the track that is heard: 17 dB under the voice by default. A track with an ending of its own is laid so its last note lands as the video ends. Any other starts at its start, is looped to length if it is shorter, faded in and out, and turned down while you speak. `--music file.mp3` picks the track, `--music-level` sets the volume, `--no-music` leaves it out. With no tracks in the folder a video is made without music. `--from sfx` redoes only the sound.

Sound effects: the blueprint style makes its own (`src/pipeline/sheetsound.ts`), one for each thing on screen: a knock as type lands, paper as a screenshot is set down, a pen and a note for each highlighted line, a ticking count on a figure, a swell and a hit on the hook, air as the camera travels, a chord at the end. They are tuned to the key of the video's music, and things that arrive one after another climb its scale. `npx tsx style-mocks/sound/board.mts` writes `style-mocks/sound/board.html`, a page with every sound on a button. The other styles, a film's own cues and `--sfx file.json` play the recorded sounds in `assets/sfx`. `--sfx-level` sets the volume, `--no-sfx` leaves them out.

## Scripts

The Scripts tab keeps five reel ideas ready, drawn from the niche in `scripts/niche.md`. Generate one more, remove one, replace them all with five new ones, or pick one: picking researches the story on the web, builds a fact sheet with sources, and writes the script from those facts only. On the script page, "Ask for changes" is a chat: say what to change in plain words and only those lines are edited, from the same facts, with an undo. Deleting a script moves its folder to `scripts/.trash`. Each script has pass/fail checks (length, unverified facts, stock phrases, known myths) and a teleprompter view.

| Part | File |
| --- | --- |
| Ideas, research, writing | `src/scripts/engine.ts` |
| Checks and the phrase and myth lists | `src/scripts/checks.ts` |
| Niche, ideas shown and passed on, one folder per script | `scripts/` |

It asks Claude through the `claude` CLI, which must be signed in: run `claude` once in a terminal.

## Tests and autopilot

You pick a script and film it. The rest runs by itself:

1. Every script is written with three openings of different kinds (bold claim, question, cold open, number). The teleprompter shows all three, then the rest of the script.
2. Film one take: say the three openings one after another, then the rest once. Upload it under Record and pick the script.
3. The app finds each opening in the take, cuts one version per opening, and edits them one after another.
4. It writes a caption and creates a test, labelled by kind of opening.
5. With "Post the versions by itself" turned on in the Tests tab, it posts one version a day at the posting hour as a trial reel, which Instagram shows only to people who do not follow the account.
6. The numbers are read back 24 and 72 hours after posting, and the test names a winner when one version is clearly ahead.
7. Which kinds of opening have won goes into the prompt that writes the next script's openings.

Posting and reading only happen while the app is running. If it is not running at the posting hour, that version goes out the next day. Posting is off until you turn it on, and a post that fails is not retried, because it may have gone out all the same.

Showing a winner to followers is the one thing Instagram's API does not offer. The Tests tab lets you choose: do it yourself in the Instagram app, or let Instagram share any trial that does well, which can put more than one version in front of followers.

"Set up a test by hand" on the Tests tab compares any two to four finished videos, for testing something other than the opening.

| Part | File |
| --- | --- |
| Writing the openings and the caption | `src/scripts/engine.ts` |
| Finding the openings in a take | `src/pipeline/split.ts`, `src/pipeline/variants.ts` |
| The queue from take to test, and the posting schedule (state in `autopilot.json`) | `src/server/index.ts` |

| Part | File |
| --- | --- |
| The record of tests, one file per test in `trials/` | `src/trials/ledger.ts` |
| Rates, winner and findings, and the thresholds (`RULES`) | `src/trials/score.ts` |
| Posting as a trial, reading insights | `src/publish/instagram.ts` |
| Uploading to YouTube | `src/publish/youtube.ts` |

- A hook test is judged on skip rate; the others on the share of the video watched.
- A winner needs 200 views on each version and a 15% lead. Anything less is reported as too close to call.
- A version with under a tenth of the best version's views is flagged as possibly held back as a duplicate, and left out.
- The app posts at most four trial reels in 24 hours.
- Sharing a winner with followers is done in the Instagram app; the API cannot do it. Tick "Shared with my followers" to record it.
- "What the tests have shown" counts wins per label across tests, so use the same labels each time.

Unit tests: `npx tsx --test src/pipeline/*.test.ts src/publish/*.test.ts src/trials/*.test.ts`
