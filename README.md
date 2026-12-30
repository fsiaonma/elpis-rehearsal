# <img src="website/public/icon.svg" width="38" alt=""> Elpis Rehearsal

**English** · [简体中文](README.zh-CN.md)

[Website](https://fsiaonma.github.io/elpis-rehearsal/) · [Quick start](#quick-start) · [Usage example](https://fsiaonma.github.io/elpis-rehearsal/demo/) · [Elpis](https://fsiaonma.github.io/elpis/) · [Models and privacy](#models-and-privacy)

Practice a difficult conversation before you have it. Ask for a raise, renegotiate a contract or explain a delay. Give each participant a seat at the table, listen to their concerns and try another approach from the same point in the conversation.

[![Elpis Rehearsal roundtable](website/public/cover.png)](https://fsiaonma.github.io/elpis-rehearsal/)

[Reproduce a restart with two branches](docs/resume-branch-b.md#english) · A local exercise with synthetic data, no model key required.

## Quick start

Install Node.js 22.12 or later and npm 9 or later.

```sh
git clone https://github.com/fsiaonma/elpis-rehearsal.git
cd elpis-rehearsal
npm ci
npm run dev
```

Open [a new rehearsal](http://localhost:8042/view/room?new=1) or [return to your last session](http://localhost:8042/view/room). The app runs on the loopback interface. It starts offline without a model key. The simulation interface and offline dialogue are in Chinese.

The development command builds the server and UI, then starts one process. Stop it with Ctrl+C. Run `npm start` to reuse the build or `npm run build:ui` to rebuild just the interface and refresh. To use another port, run `PORT=18042 npm run dev`.

## At the table

- **Invite participants.** Add a decision maker or up to three custom roles. Each has a separate perspective and memory. The table seats up to seven people including you.
- **Direct a question.** Select seats in order, ask everyone or let the director decide who responds. You can listen for a few turns and step in at any point.
- **Follow the conversation.** Click a speaker in the transcript to replay the line. Expressions and gestures follow public speech. Only recorded actions count as commitments.
- **Try another approach.** Rewrite a line to fork the conversation, or let the strategy agent explore three options from the same point. Each path keeps its own decisions and timeline.
- **Review the evidence.** Compare paths, jump to the original quotes and bring a suggested response back to the table. The simulation cannot predict a real person's decisions.

## Usage example

[Open the online rehearsal room](https://fsiaonma.github.io/elpis-rehearsal/demo/). It opens in Chinese by default. Select **EN** for English. The website and rehearsal room share the language setting within the current tab.

1. Choose **Pay raise**, or describe your own scenario. Invite the decision maker or add a participant with a name and role.
2. Ask “Can we agree on a 20% raise today?” Select individual seats or ask the entire table. Click a speaker in the transcript to replay their response.
3. Choose **Rewrite** next to your message. Ask “Can we agree on review criteria and a date for written feedback?” Send it to start a second path.
4. Open the path selector to compare both attempts. Use **Explore** to simulate three strategies from the same turn, then take over one path. Open **Review** to examine the original messages and decisions.

The online demo runs the same Vue interface as the local app. It uses scripted responses and rule-based reviews, with no model requests. Use fictional details. Completed turns, paths and reviews stay in this tab’s session storage and survive a refresh. Closing the tab clears demo history. Use the local application for persistent encrypted archives and live models.

## Models and privacy

Offline mode uses deterministic rules with specific support for raises, contract renewals and launch delays. Other scenarios use simpler templates.

For live conversations, copy [.env.example](.env.example) to `.env`, choose one provider and restart the server. Live requests may incur charges. If a request fails, the app surfaces the error and keeps the previous committed turn.

| Provider | Server configuration |
| --- | --- |
| Zhipu GLM-4.5-Flash | Set `REHEARSAL_PROVIDER=zhipu` and `ZHIPU_API_KEY`. |
| DeepSeek | Set `REHEARSAL_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`. |
| Chat Completions compatible | Leave `REHEARSAL_PROVIDER` unset. Set `REHEARSAL_API_KEY`, `REHEARSAL_MODEL` and optionally `REHEARSAL_BASE_URL`. The default base URL is `https://api.openai.com/v1`. |

Use fictional names and avoid sensitive information. The server sends relevant context to the configured provider in live mode. The initial description can end with a private note marked `私密：`. Automated filtering cannot reliably detect every private detail. Never commit keys or put them in the public website.

## History and recovery

The full app saves completed turns, branches and versioned reviews in an encrypted local archive. Reopen the same address in the same browser after restarting. Search history by title to resume an open path. To revisit a closed conversation, rewrite an earlier turn.

Drafts and unfinished requests are temporary. Access depends on the browser cookie and the original address. Clearing cookies or changing browser profiles can prevent recovery. An archive copy alone does not include the decryption credentials. There is no cloud sync.

## How it works

[Elpis 3.0](https://fsiaonma.github.io/elpis/) coordinates the agents. The director delegates turns to participants, the strategy agent explores alternatives and the reviewer checks the public record. The app tracks visible information, decisions and the exact branch point for each alternative.

| Location | Responsibility |
| --- | --- |
| [Agents](app/agents) and [skills](app/skills) | Scene creation, turn order, participants, alternative strategies and reviews |
| [Room logic](app/modules/room/core.ts) and [world](app/modules/room/world.ts) | Branches, evidence, proposals, deadlines and scenario changes |
| [Runtime](app/modules/room/runtime.ts) and [progress](app/modules/room/progress.ts) | Model access, delegation, permissions and progress events |
| [API](app/modules/room/room.module.ts) and [archive](app/modules/room/archive.ts) | Session isolation, version checks and persistence |
| [UI](app/pages) and [website](website) | Vue, TypeScript, the animated SVG table and the interactive example |

See the technical notes in Chinese on [native delegation](docs/native.md), [recovery](docs/history.md), [live model tests](docs/live.md), [offline tests](docs/validation.md) and [simulation design](sdd/simulator/spec.md).

## Verification

Run `npm run verify:all` for the build, automated tests, Elpis capability checks, Chrome desktop and mobile viewport tests, and HTTP checks. It uses a separate process on port 9042 without reading the app's model configuration. Set `REHEARSAL_TEST_PORT` to change the port. Browser tests require Google Chrome.

```sh
npm run build
npm test
npm run verify:business
npm run verify:restart
```

The optional commands `npm run verify:live`, `npm run verify:online`, `npm run verify:table` and `npm run verify:restart -- --live` use configured model services and may incur charges.

## Website and deployment

Run `npm run build:site`, then `npm run preview:site` for a local preview on port 9142. Run `npm run verify:site` to test the production build in Chrome. Both entry points mount [Room.vue](app/pages/Room.vue) and use the same [command service](app/modules/room/service.ts). The [demo adapter](website/demo/client.js) replaces the archive and model runner.

Pushes to main trigger the [Pages workflow](.github/workflows/pages.yml). Only `dist-site/` goes to GitHub Pages. Server code, model credentials, local archives and logs stay out of the deployment.
