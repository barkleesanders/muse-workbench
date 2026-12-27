# Muse Workbench

An independent local workbench and detailed field guide built from a scoped investigation of Muse runtime behavior. Configure bots, keep separate chats, queue tasks, inspect provider events, and schedule recurring work through a browser or API.

**Read online:** [the magazine](https://barkleesanders.github.io/muse-workbench/magazine.html) · [the complete field guide](https://barkleesanders.github.io/muse-workbench/docs/field-guide.html) · [evidence provenance](evidence/catalog.json).

The same [magazine](magazine.html) and [guide](docs/field-guide.html) are included in this repository for offline reading.

The [captured model table](docs/model-registry.html) lists all 22 decoded fixed-layout records; [the JSON companion](evidence/model-registry.json) includes 42 aliases. These are historical client identifiers, not a working public model menu.

This is original MIT-licensed code and explanatory prose. It is unaffiliated with Meta or xAI. It does not include Muse source code, a proprietary VM image, hosted model weights, account access, or a promise of hosted-app parity.

## One-line installation

Prerequisites: macOS or Linux, Bash, and Node.js 22 or newer with npm. This downloads the versioned release, installs the workbench, and starts it:

```bash
npm exec --yes --package https://github.com/barkleesanders/muse-workbench/releases/download/v0.1.1/muse-workbench-0.1.1.tgz -- muse-workbench-setup --start
```

This installs `~/.local/bin/workbench` and starts the local UI at **http://127.0.0.1:8787**. Open that address in a browser. Ctrl-C stops the server and interrupts running tasks. Application releases live outside persistent state, so reinstalling does not erase bots or conversations.

To install the official Muse CLI as part of setup:

```bash
npm exec --yes --package https://github.com/barkleesanders/muse-workbench/releases/download/v0.1.1/muse-workbench-0.1.1.tgz -- muse-workbench-setup --with-muse --start
```

That option fetches and runs Meta's official installer, which may update your shell PATH. Muse is a separate product with its own terms. Complete `muse login` in a terminal before selecting the Muse provider. Installation cannot supply login, billing, or model entitlement. The official installation entry point is documented in [Meta's Muse Code announcement](https://research.meta.ai/blog/introducing-muse-code-and-muse-spark-1-2).

No npm dependencies are needed to run the workbench. If you already cloned or downloaded the source, enter its directory and use `bash ./install.sh --start` instead. Release assets and SHA-256 checksums are available on the [v0.1.1 release page](https://github.com/barkleesanders/muse-workbench/releases/tag/v0.1.1).

A release archive also contains the complete installer, runtime, guide, and magazine. After downloading the archive, a single command installs and starts it without a Git checkout:

```bash
npm exec --offline --yes --package ./muse-workbench-0.1.1.tgz -- muse-workbench-setup --start
```

The archive requires Node.js 22 or newer with npm. `--offline` uses the file you downloaded; it does not contact the npm registry. The optional `--with-muse` flag still downloads the separate official Muse installer.

Custom paths and ports:

```bash
bash ./install.sh --prefix "$HOME/apps/workbench" --state "$HOME/agent-state" --port 8790 --start
```

Start an installed copy later:

```bash
~/.local/bin/workbench serve
```

The installer does not edit PATH for the workbench. Use the full path or add `~/.local/bin` to your existing shell configuration. `--with-muse` delegates Muse installation behavior to its official installer. Set `MUSE_BIN` to the absolute Muse executable path if it is not on PATH.

## First run

1. Create a bot with **Echo test**. This exercises orchestration without any model or network call.
2. Create a chat for that bot.
3. Queue a message and verify the completed output. Reload the page to verify persistence.
4. Create a second bot and chat to see separate identities and histories.
5. To use a real agent, create a bot with **Muse**, after installing and logging into the official CLI.
6. Create an interval schedule if you want recurring work. Leave the workbench server running.

The **Official Muse CLI echo** provider tests the actual supported executable and JSON event parser without calling a hosted model. An echo result is never represented as AI inference.

## What is implemented

| Component | Workbench behavior |
|---|---|
| Bots | Stable name, instructions, provider, optional model, dedicated workspace directory |
| Chats | Separate text history for a bot; chats belonging to one bot share its files |
| Tasks | Queued/running/completed/failed/interrupted/cancelled, outputs, timestamps, explicit parent links |
| Concurrency | Two executions globally, at most one per bot workspace |
| Delegation | User/API-created parent-child tasks, maximum depth two; parent context supplied to child |
| Muse subagents | Owned by Muse CLI; its emitted task/parent metadata appears in provider events |
| Cancellation | Cancels queued work or signals the executing process group; explicit child tasks are cancelled recursively |
| Schedules | Fixed-second intervals, minimum 60 seconds, persistent UTC cursor, latest-occurrence catch-up |
| Persistence | Atomic state-file replacement, single-server lock, private per-run logs |
| Recovery | Uncertain running tasks become interrupted; no automatic replay of unknown side effects |
| Interface | Local browser UI and equivalent JSON API |
| Docs | 15-chapter searchable guide, 12-spread magazine, 35-record provenance catalog |

The workbench itself does not run a model-controlled delegation loop. The real agent loop, tools, and autonomous subagents are supplied by the official Muse CLI. Parent links created in this UI are workbench tasks, not fabricated native Muse subagent identities. Native provider events are shown separately. Other model providers are not implemented yet.

Each workbench task creates a new native CLI session using its task UUID. Chat context is supplied as text from previous completed workbench tasks; this is not native session resume. A chat exceeding the 180,000-character assembled context limit requires a new chat with an explicit summary. Output displayed/stored in state is capped at 65,536 characters, and provider events at the latest 200 entries. Raw stdout is capped at 4 MiB per execution. Runs time out after ten minutes. Limits stop work with visible errors.

## Muse execution contract

Checked against installed `muse --help` and `muse exec --help` on 2026-09-09. The adapter uses:

```text
muse exec --json --provider meta --workspace PATH --prompt-file PATH
  --session-id UUID --no-foreign-personal-context
  --max-model-steps 30 --max-tool-output-bytes 65536
```

The adapter leaves approval and sandbox defaults enabled. A headless operation needing interactive approval can stop or fail; the workbench shows its terminal state and points to private stderr. Continue such work in the official interactive CLI with the appropriate policy. This project does not add `--yolo`, disable the sandbox, or change network policy to make a job pass.

Global CLI configuration and skills can still affect behavior. The `--no-foreign-personal-context` flag must not be presented as a separate account sandbox; a live echo probe still reported global skill loading. Use separate OS users or machines for mutually untrusted work.

```bash
~/.local/bin/workbench doctor
```

Doctor checks executable help compatibility. It does not make an inference request or establish entitlement.

On 2026-09-09, the integration tests passed through the real CLI echo provider. A separate hosted Meta probe received HTTP 402 and did not produce a model response. The adapter now detects 401/402/403 provider status events and stops with an account-access error. Hosted inference and autonomous native subagent execution were therefore not validated in this environment.

## API and agent access

The server accepts loopback Host headers and same-origin browser requests. JSON mutations require `X-Workbench: 1`. No CORS permissions are granted. Any process running as a local user with access to the loopback listener can operate it; this is a single-user local workbench, not a multi-tenant service.

```bash
~/.local/bin/workbench api /api/state
```

```bash
~/.local/bin/workbench api /api/bots '{"name":"Research","instructions":"Investigate and cite evidence.","provider":"echo"}'
```

Use the returned bot ID to create a chat, then the chat ID to queue work:

```bash
~/.local/bin/workbench api /api/chats '{"botId":"BOT_ID","title":"First project"}'
~/.local/bin/workbench api /api/tasks '{"chatId":"CHAT_ID","prompt":"Describe the architecture."}'
```

| Method | Route | Input |
|---|---|---|
| GET | `/api/health` | None |
| GET | `/api/state` | None; returns bots/chats/tasks/schedules/activity |
| POST | `/api/bots` | `name`, `instructions`, `provider`, optional `model` |
| POST | `/api/chats` | `botId`, `title` |
| POST | `/api/tasks` | `chatId`, `prompt`, optional `parentId` |
| POST | `/api/tasks/cancel` | `id` |
| POST | `/api/tasks/retry` | `id`; creates a new task for failed/interrupted/cancelled work |
| POST | `/api/schedules` | `chatId`, `prompt`, `intervalSeconds`, optional `nextAt` UTC milliseconds |
| POST | `/api/schedules/toggle` | `id`, `enabled` boolean |

Retrying may repeat side effects. Cancellation stops local execution but does not undo completed writes or guarantee cancellation of a remote provider request. Disabling a schedule leaves previously queued tasks alone. Cancel those explicitly if needed.

## State, backup, and recovery

Default state is `~/.local/share/muse-workbench`. It contains `state.json`, per-bot `workspaces/`, and per-task `runs/` with prompts, raw provider events, and stderr. This is private user data. The installer preserves it and preserves previous application releases.

Stop the server before taking a backup:

```bash
~/.local/bin/workbench backup "$HOME/workbench-backup-2026-09-09"
```

Restore into a new state path and start against it:

```bash
cp -R "$HOME/workbench-backup-2026-09-09" "$HOME/workbench-restored"
~/.local/bin/workbench serve --state "$HOME/workbench-restored"
```

After an unclean server crash, run `workbench unlock` only after checking the old server is stopped. The command refuses to remove a lock owned by a live PID. An orphaned Muse process may still be running after a hard kill of its parent; inspect it before starting replacement work. The workbench never blindly kills a PID read from an old state file.

State has deliberate small-installation limits: 100 bots, 1,000 chats, 1,000 tasks, 100 schedules, and the latest 2,000 workbench activity events. Export/backup and start a new state directory when needed. It is not a production distributed database. For stronger durability or concurrent writers, replace the store with a transactional database and preserve the admission/replay semantics.

## Remote access and VM setup

Run on a macOS/Linux machine you administer. A VM needs Node, persistent disk, enough memory for its agent processes, and the supported Muse runtime prerequisites. Measure actual resource limits and workload before increasing concurrency. No resource size or retention duration is promised here.

The UI binds only to `127.0.0.1`. For an ordinary SSH server you own:

```bash
ssh -N -L 8787:127.0.0.1:8787 user@your-server
```

Then open `http://127.0.0.1:8787` locally. Match the local and remote port if changing it, because Host validation checks the server port. Cloudflare also documents a supported [client-side cloudflared SSH connection](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/ssh/ssh-cloudflared-authentication/). Provision its connector and Access policy separately; the workbench does not create tunnels or transfer credentials. A hosted Muse sandbox requires a provider-supported route and a fresh endpoint test.

Long-running deployment needs an OS service manager configured for your machine and user. Keep the service alive for schedules. This installer starts a foreground process; it does not silently register systemd or launchd services.

## Research coverage and limits

The guide covers model aliases and identity, provider transforms, voice/media handling, agent records, spawn policy, worker queues, cancellation, checkpoints and replay, event policy, extension registration, persistent scheduling, catch-up, time zones, jitter, grant revocation, reactivation, VM lifetime, remote access, and investigation methodology.

The captured executable was identified by SHA-256 `3e69ec390b04b492c7f019aa12dd4eb0638a6fc65082b9e6d4495f4a4aeecd23`. Findings are scoped static interpretations. The catalog identifies the private proof records and their historical limitations; it does not distribute the raw binary or decompiled source. A hash is provenance, not independent verification of all conclusions.

No comprehensive side-by-side Grok runtime measurement was completed in this package. It therefore supplies comparison criteria, not an unsupported winner. Avocado client identity does not reveal an exact hosted checkpoint. Frida was prepared during the investigation; no live attachment is claimed.

## Development

```bash
npm test
npm run check
npm run docs
```

Application code has no runtime package dependencies. `docs/chapters.mjs` is the editable guide source; `scripts/build-docs.mjs` produces the guide and magazine. Generated HTML is checked into the repository for easy offline reading. Google Fonts enhance the magazine when online; local serif/sans fallbacks work offline.

Optional integration checks:

```bash
WORKBENCH_TEST_MUSE="$(command -v muse)" npm test
```

For browser validation, install Playwright 1.57 or newer as a development tool and its Chromium browser, then run `node scripts/browser-test.mjs`. Set `CHROME_BIN` to an existing Chrome executable if needed. The script exercises bot/chat/task creation, reload persistence, expanded event details, mobile overflow, and magazine print layout. Artifacts go to a temporary directory or `WORKBENCH_BROWSER_OUTPUT`.

Contribute original implementations and scoped, reproducible findings. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Preparing a release archive

Run the development checks above, then build the allowlisted package into a directory outside this checkout:

```bash
npm pack --pack-destination /path/to/release-output
```

Inspect the archive manifest and test its installation using a fresh prefix and state directory before publishing it. npm generates `muse-workbench-0.1.1.tgz`; its setup command copies the application into the selected prefix, so the npm cache is not the installed application's home. The package remains marked private to prevent accidental publication to the npm registry. GitHub release hosting is a separate publication step.
