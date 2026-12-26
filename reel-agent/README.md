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

The web app, Rex Systems, is `npm run app` (http://localhost:4321): upload a take, watch the edit run, and see every video under Videos, split into Drafts and Published. A finished video can be posted to Instagram as a Reel, and uploaded to YouTube, from its page; "Mark as published" on its own is only a label in `job.json`. Deleting a video (the bin on its card, or "Delete this video" on its page) moves its folder to `.trash/runs`; the take in `uploads` is kept.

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

The sign-in is kept in `.secrets/youtube.json`. While the project's audience is "Testing", Google ends the sign-in after seven days and the app asks you to connect again. To stop that, press Publish app at https://console.cloud.google.com/auth/audience; for your own account the unverified-app warning is the only cost.

YouTube has kept uploads from Google Cloud projects it has not audited private, whatever was asked for. Its current guide says it no longer does. The app reads back what YouTube made of each upload and says so on the video's page if it was kept private. If that happens and YouTube Studio will not let you make it public, the project needs YouTube's audit (https://support.google.com/youtube/contact/yt_api_form), or the video has to be uploaded in YouTube itself.

Tests stay on Instagram: YouTube has no trial reels.

TikTok is not built yet.

Music: put tracks (mp3, m4a, wav, flac, ogg) in `assets/music`. Each video gets one of them, the same one every time it is re-edited, looped to length, faded in and out, and turned down while you speak. `--music file.mp3` picks the track, `--music-level` sets the volume, `--no-music` leaves it out. With no tracks in the folder a video is made without music. `--from sfx` redoes only the sound.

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
