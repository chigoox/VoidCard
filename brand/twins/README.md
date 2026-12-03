# The VoidCard Twins: mascot brand sheet

The twins are VoidCard's on-screen mascots. They appear in ads, the trailer, the
homepage and, eventually, their own Instagram page. Everything below is
**locked**: reuse these exact voices, references and prompts so the twins look
and sound the same everywhere.

> **Imani** and **Amara.** Imani is the one who sets things up and asks the
> question; Amara lands the punchline and the tagline. In two-shots Imani is
> usually on the left and Amara on the right.

## Voices (locked)

Both are Eleven v4 voices from the Runway voice library. Use the `voiceId`, not
the display name. Names in the library can change; IDs do not.

| Twin | Library voice | voiceId | Character |
|---|---|---|---|
| **Imani** | Cecily | `NQMJRVvPew6HsaebYnZj` | Smooth, calm, a little West Coast. Sets things up, asks the question. |
| **Amara** | Nylo | `GbDIo39THauInuigCmPM` | Deep, warm, conversational. Lands the punchline and the tagline. |

Settings:

- Model: `eleven_v4`. Use `dialogue` for back-and-forth between the twins.
- `stability: 0.5`. Lower sounds more emotional, higher sounds flatter.
- Delivery tags: `[laughs]` is fine. **Avoid `[softly]` and `[whispers]`**,
  which make them whisper.
- Reference read: [`voice-reference.mp3`](./voice-reference.mp3), the trailer
  voiceover (Imani → Amara → Imani → Amara).

### In Runway

The library voices keep their library names (Cecily, Nylo), and Runway has
no way to rename them. The twins live in the Runway workspace as named assets
instead. Search Assets for "Imani" or "Amara":

| Asset | Runway ID |
|---|---|
| Imani - VoidCard twin (voice Cecily).jpg | asset `f79bdbf8-b7af-4e10-86fc-aa33066bdab6` |
| Amara - VoidCard twin (voice Nylo).jpg | asset `9b1dbcce-fd0b-4d1b-be8c-5ff5c64bdd2a` |
| Imani - VoidCard twin voice (Cecily) | speech task `01c7b9ed-b64e-4719-a9da-5f2aeeb6c16e` |
| Amara - VoidCard twin voice (Nylo) | speech task `9f92ac0c-2302-4a66-b958-31a8eb63e79d` |

They are also saved as Runway **Characters**, for quick talking-head videos
and live conversations in the Runway web app:

| Character | characterId | Voice |
|---|---|---|
| Imani (VoidCard) | `3bb388e0-de2f-4aa1-a0d9-81e3103e016c` | `nina` (smooth): closest built-in match to Cecily |
| Amara (VoidCard) | `fddf6b4a-9749-45cf-89de-a910cd2f74e8` | `luna` (persuasive): closest built-in match to Nylo |

Characters can only use Runway's built-in voices, so they **don't** sound like
the official Cecily and Nylo voices. Use them for drafts, quick replies and
live chats. For anything public (ads, reels, the IG page), use the portrait
with the official voiceId, as described below.

## Look (locked)

- Identical twins, young mixed-race women in their early twenties
- Warm golden-tan skin, platinum blonde straight hair with a centre part, full lips
- Gold hoop earrings, thin gold chain, gold bracelet and rings
- Black satin blazers
- Prop: matte black VoidCard with the gold radiating **V** emblem
- World: dark lounge or boutique, warm gold practical lights, black marble,
  walnut and brass

Reference images (always pass at least one when generating):

| File | Use |
|---|---|
| [`imani-portrait.jpg`](./imani-portrait.jpg) | Front-facing head-and-shoulders. Talking videos for Imani. |
| [`amara-portrait.jpg`](./amara-portrait.jpg) | Front-facing head-and-shoulders. Talking videos for Amara. |
| [`/apps/web/public/marketing/premium-duo.png`](../../apps/web/public/marketing/premium-duo.png) | The original pair. Strongest identity reference. |
| [`/apps/web/public/marketing/luxury-banner.png`](../../apps/web/public/marketing/luxury-banner.png) | Wide pair and lounge setting. |

When a model drifts (paler skin, older faces), add this to the prompt:

> Exactly the same identical twin women as in the reference — young mixed-race
> women in their early twenties with warm golden-tan skin, platinum blonde
> straight hair with a centre part, full lips, gold hoop earrings, black satin
> blazers.

## Making content

| You want | How |
|---|---|
| A twin talking to camera (reels, stories) | `generate_talking_video` with `image` = that twin's portrait, `voiceId` = her voice, and the script |
| The twins talking to each other | `generate_speech` (`eleven_v4`, `dialogue` with both voiceIds), then `generate_talking_video` with the `audio`, or lay it over B-roll |
| A new scene or B-roll | `generate_image` (`nano-banana-pro`, references above), then `generate_video` (`kling-4`, 1080p, the image as `startFrame`) |
| A voiceover only | `generate_speech` (`eleven_v4`, the voiceId) |

| The twins speaking on camera inside a scene (trailer, ads) | `generate_speech` for the line, then `generate_video` with `model: "seedance-2.5"`, the scene still as `referenceImages`, and the line as `referenceAudio`. Say in the prompt which twin (left or right) speaks which words. Use the clip's own audio: Seedance re-performs the line close to the reference voice (same pitch, slightly darker tone), and its lip-sync follows its own take. |

Runway's saved "Characters" only support Runway's built-in voices, so the
twins aren't saved there. Use the portraits and voiceIds above instead. For an
exact-voice match, use `generate_talking_video` with a portrait and the voiceId.
That lip-syncs to the precise audio, but as a single talking head rather than a
scene.

## Voice and tone

- Confident, warm, a little teasing. They're in on the joke; the customer is too.
- Short lines. They finish each other's thoughts.
- The tagline belongs to Amara: **"The last business card you'll ever print."**
- Copy they've used: "Still handing out paper cards?" / "Cute. We just tap." /
  "One tap — they book you, shop you, and save you."
