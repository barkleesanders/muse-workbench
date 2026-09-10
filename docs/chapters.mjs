export const chapters = [
  {
    id: 'layers',
    title: 'Separate the model, runtime, workspace, and service',
    finding:
      'The captured hatch executable contains client-side model adapters, agent management, tool catalogs, persistence operations, and scheduling. Recovering those parts is different from recovering a remotely hosted inference service.',
    details: [
      'A model generates outputs. The runtime assembles context, calls models, executes tools, routes events, and records state. A workspace holds files and processes. The service provisions machines, enforces account access, and operates inference. A chat is a presentation and conversation object; it need not be a separate machine.',
      'The research covered a stripped Linux Rust executable. Decompiled C-like output is an interpretation of machine instructions. Embedded Rust paths identify build components, but do not restore original types, comments, source repositories, or a reproducible image recipe.',
      'The public Muse Code CLI and the hosted Muse application must be treated as separate surfaces. Features observed in hatch are not automatically CLI flags. This repository integrates through the installed CLI help contract, not private hatch sockets.',
    ],
    build:
      'Keep provider adapters, agent records, workspace ownership, scheduling, and the UI separate. Make each boundary inspectable through an API and logs.',
    unknown:
      'The complete hosted control plane, exact image build, model weights, and account-specific availability remain outside the recovered evidence.',
    sources: ['agent-record-depth-proof.json', 'inference-profile-selection-proof.json'],
  },
  {
    id: 'models',
    title: 'Avocado is an internal route with a Muse Spark identity',
    finding:
      'The saved client analysis links ipnext/avocado to ipnext/avocado-5.14. Metadata construction presents matching Avocado routes as Meta / Muse Spark, and the 5.14 prompt-template variant identifies the assistant as Muse Spark.',
    details: [
      'This is stronger evidence than asking the model what it is: the connection appears in registry entries and their code consumers. It is still client evidence. It does not reveal which exact checkpoint the server actually serves for a request.',
      'Display name, provider namespace, routing identifier, wire protocol, and resolved deployment are different fields. Preserve all of them. The ipnext and ipnext_responses names represent distinct client routing paths; a Responses-style transport does not establish who trained the model.',
      'The registry includes experimental Anthropic labels, Avocado variants, Azure muse-special, two Kimi routes, and hybrid/girafarig. Embedded availability is not account entitlement. A router can map several aliases to one destination or change destinations without changing a display name.',
      'Neither llama4mx formatter names nor recognized gpt_responses_v1 and codex_responses_v1 format prefixes prove model ancestry. No exact equivalence between avocado-5.14 and a public Muse Spark release was established.',
    ],
    build:
      'Store the requested model and returned model separately. Record provider, latency, token usage when supplied, and request IDs. Use provider-supported model identifiers instead of importing an internal registry as a working public catalog.',
    unknown:
      'Checkpoint identity, parameter count, training recipe, service-side fallback, and current entitlement require authoritative provider evidence.',
    sources: [
      'avocado-spark-identity-proof.json',
      'inference-profile-selection-proof.json',
      'native-message-contracts-proof.json',
    ],
  },
  {
    id: 'agents',
    title: 'A bot, a chat, a subagent, and a process are different objects',
    finding:
      'A recovered agents query reads id, kind, parent_id, depth, model, status, agent_type, presentation_root_session_id, and spawn_metadata_json. The decoded kind values include root, subagent, and worker.',
    details: [
      'Parent relationships and presentation-root relationships are separate fields. This supports an architecture in which several execution objects appear beneath one user-facing conversation. It does not prove how every New Chat button allocates these objects.',
      'One recovered spawn path calculates the prospective child depth and rejects values greater than two. At root depth zero this permits a child at depth one and a grandchild at depth two. The finding is scoped to that path, not an assertion that every internal worker creation mechanism shares it.',
      'Depth is loaded from persistent agent metadata and checked for signed 32-bit representability. That conversion alone does not prove a nonnegative database invariant. Tool-list omissions are weaker evidence than the executable admission check.',
    ],
    build:
      'Give bots stable instructions and workspaces; give chats separate histories; give tasks explicit parent IDs and states. Display the tree. Bound depth and total concurrency independently.',
    unknown:
      'An exact New Chat-to-VM mapping requires a controlled live UI and process/file comparison. A new chat should not be described as a new VM without that measurement.',
    sources: [
      'agent-record-depth-proof.json',
      'spawn-enforcement-proof.json',
      'scheduler-context-depth-proof.json',
    ],
  },
  {
    id: 'ownership',
    title: 'Specialized tools own specialized workers',
    finding:
      'The recovered admission checks direct browser, file artifact, web artifact, voice, research browser, and certain Ideas work through their owning tools rather than unrestricted generic spawning.',
    details: [
      'A generic subagent is not interchangeable with an artifact builder. The owning tool can create durable ownership, establish an artifact identity, supply required metadata, and handle continuation. Bypassing that lifecycle risks duplicate resources or missing state.',
      'Input normalization distinguishes missing input, empty message, and empty items. Reserved metadata is also checked: the presence of phone_call_monitor is rejected in the recovered generic path, while forget handling depends on a mode flag. Structural validation is not proof of backend authorization.',
      'Accepted Idea reuse follows manager lookup, control dispatch, and result handling. An unavailable manager, missing agent, timeout, and successful dispatch are different outcomes. The recovered status lookup reads a snapshot; it does not wait for task completion.',
    ],
    build:
      'Expose high-level actions such as create artifact, continue browser task, and cancel job. Let those actions own worker creation and durable IDs. Return explicit errors and preserve reuse identifiers.',
    unknown:
      'All admission paths, service entitlements, and complete specialized worker behavior were not reconstructed.',
    sources: [
      'spawn-enforcement-proof.json',
      'spawn-input-policy-proof.json',
      'spawn-handoff-proof.json',
    ],
  },
  {
    id: 'queues',
    title: 'Control messages need room even while work is busy',
    finding:
      'The recovered worker path uses channels with capacities 64 and 8. Local polling prefers the 8-slot receiver, with an active-task condition restricting polling to that receiver.',
    details: [
      'These numbers describe message capacity, not numbers of agents, CPUs, or concurrent model calls. A 32-slot allocation block is another implementation detail and must not be confused with channel capacity.',
      'Task lifecycle code pairs a join handle with a cancellation token. Some routed payload tags cancel an active admission task. A cancellation-token tree does not by itself establish a one-to-one map to the visible subagent tree.',
      'The label aquila_admission appears in compiled source-location metadata. It is useful provenance, but its business meaning remains unresolved. Local polling order cannot establish global fairness or starvation freedom.',
    ],
    build:
      'Keep cancel and steering requests responsive under load. Put bounds on queues, return admission errors, and show queued separately from running. Test cancellation while every execution slot is occupied.',
    unknown:
      'Global fairness, every sender classification, and exact overall concurrency remain unmeasured.',
    sources: [
      'worker-channel-contract-proof.json',
      'worker-lifecycle-proof.json',
      'priority-routing-proof.json',
    ],
  },
  {
    id: 'recovery',
    title: 'Persistence includes decisions about what must not replay',
    finding:
      'Recovered checkpoint operations distinguish resumable state from replay-forbidden disposition. The write path checks identities, locks a checkpoint row, and updates its encoded payload.',
    details: [
      'A checkpoint mode named before_inference is not enough to decide whether a call may replay. The encoded payload carries a separate replay disposition and associated submission identity. Cancellation reasons and saved replay reasons are different enums.',
      'Replacement checks include row locks, accepted submission ordering, matching agent identity, and stream ownership. These are evidence of ordering and custody checks in one path, not a proof that every external side effect is exactly once.',
      'Conversation compaction is a separate mechanism. The embedded template instructs the model to continue from a summary while treating runtime files and processes as separate state. That instruction is not independent proof of durable infrastructure.',
    ],
    build:
      'Persist before dispatch, mark uncertain executions interrupted after a crash, and require deliberate retry for actions that may already have happened. Preserve provider session IDs and output artifacts alongside task records.',
    unknown:
      'No complete crash/reboot experiment established universal recovery. Payment, messaging, deployment, and other external actions need their own idempotency keys or reconciliation.',
    sources: [
      'checkpoint-control-proof.json',
      'checkpoint-write-proof.json',
      'checkpoint-reason-proof.json',
      'checkpoint-replacement-proof.json',
      'native-message-contracts-proof.json',
    ],
  },
  {
    id: 'events',
    title: 'Event policy and tool permission are separate controls',
    finding:
      'The captured runtime aggregates seven policy flags from built-in and extension sources using logical OR. One traced flag suppresses several memory-related prompt sections under an additional context condition.',
    details: [
      'Suppressing prompt instructions is not the same as disabling a tool. A missing memory reminder cannot be treated as proof that memory read/write operations are forbidden. Authorization belongs at the tool execution boundary.',
      'Extension registration happens before a catalog seal. Late registration is rejected. Deduplication compares complete ordered identifier lists; it does not establish a universal ban on overlapping individual tool names.',
      'Some earlier findings list limitations resolved by later passes. The evidence catalog preserves those historical records; readers should follow the named successor artifacts and the consolidated conclusions here instead of treating every old limitation as current.',
    ],
    build:
      'Represent event provenance, prompt inclusion, and tool authorization as separate fields. Seal or version tool catalogs and define collision behavior explicitly. Display why a task was woken.',
    unknown:
      'Several policy-byte meanings and overlapping-tool resolution remain unresolved. No runtime entitlement follows from a descriptor string.',
    sources: [
      'checkpoint-priority-proof.json',
      'event-policy-effects-proof.json',
      'extension-registry-proof.json',
    ],
  },
  {
    id: 'scheduler',
    title: 'A durable scheduler is more than a timer',
    finding:
      'The recovered scheduler normalizes definitions, reconciles saved jobs, computes occurrences, selects due runs, and persists job/run/event changes. Schedule kinds include run once, interval, daily, weekly, monthly, and yearly.',
    details: [
      'The stored state includes jobs, job runs, and events. Reconciliation upserts definitions, disables removed jobs, inserts runs, updates resume projections, and commits. ON CONFLICT DO NOTHING on run insertion prevents a class of duplicate records; it does not guarantee exactly-once execution.',
      'A deterministic pre-jitter path advances eligibility by 1–300 seconds for certain user-owned aligned schedules. Its seed includes fields whose full semantic identities remain unresolved. This is not random delay applied to every job.',
      'Current schedule definition, nominal occurrence, eligibility time, actual start, and completion should be distinct values. Otherwise an operator cannot explain a missed, early, skipped, or retried run.',
    ],
    build:
      'Persist scheduled occurrence IDs and cursor updates together. Separate job definitions from executions. Provide enable/disable, cancellation, last result, next due time, and an event history.',
    unknown:
      'The complete wake, admission, and dispatch policy was not recovered. A prototype scheduler should document its own supported schedule types rather than claim Muse parity.',
    sources: [
      'scheduler-request-proof.json',
      'scheduler-occurrence-proof.json',
      'scheduler-persistence-proof.json',
      'scheduler-collector-proof.json',
    ],
  },
  {
    id: 'time',
    title: 'Time zones and missed runs deserve explicit policies',
    finding:
      'Catch-up modes decode as none, latest, all, and bounded. The bounded count is 1–255. In the recovered collector, none and latest each retain the final occurrence; recurring collection has a 4,096-occurrence cap.',
    details: [
      'Do not infer that none and latest are identical across the whole runtime. The claim is limited to this collector. Cursor advancement can pass occurrences discarded by retention, so future replay cannot be assumed.',
      'The local-time resolver chooses the earlier instant in an ambiguous time and searches forward in one-minute steps for nonexistent local times, with a bounded search. These details matter at daylight-saving changes.',
      'Restoring a saved next-run time depends on preliminary guards, source-hash comparison, schedule identity, time zone, and sometimes timestamp validity. One incoming mode byte remains unnamed; it should not be called a restart flag merely because that sounds plausible.',
      'When a dynamic time zone is unresolved, a recovered operation cancels queued runs and records cancellation events. That SQL does not cancel already-running agent processes.',
    ],
    build:
      'Pick and document a missed-run policy. Store UTC timestamps plus the originating zone. Test spring-forward, fall-back, long downtime, definition edits, and queue cancellation separately.',
    unknown:
      'Some reconciliation mode meanings, full time-zone refresh behavior, and interactions beyond the recovered paths remain unresolved.',
    sources: [
      'scheduler-catchup-link-proof.json',
      'scheduler-successor-proof.json',
      'scheduler-time-preservation-proof.json',
      'scheduler-cancellation-proof.json',
    ],
  },
  {
    id: 'grants',
    title: 'A job can lose permission without disappearing',
    finding:
      'A recovered scheduler client requests cron-grant revocation over a local Sentinel administration socket, with framed JSON and a timeout. Failed revocation can remove a candidate before due-run collection.',
    details: [
      'The request identifies a schedule. The client uses a two-second timeout and four-byte big-endian frame lengths bounded to 1 MiB. Ack and Error responses are distinguished. This describes client protocol behavior; it does not establish the server authorization policy.',
      'A snapshot path treats an empty stored source hash as relevant to revocation/reactivation handling. A disabled job returning to the candidate set can be held back if revocation fails. Complete eventual reactivation was not proved.',
      'A database retry classifier exists, including SQLSTATE and message checks, but studied reconciliation and queued-cancellation wrappers pass a disabled retry flag. The existence of retry code is not evidence that a particular operation retries.',
    ],
    build:
      'Make permission state visible and auditable. Revocation failure should yield a clear held state. Keep retry policy per operation and distinguish transient errors from irreversible actions.',
    unknown:
      'Server-side Sentinel implementation, complete reactivation, and all retry call sites remain outside the proven scope. No administrative request was transmitted by this static analysis.',
    sources: [
      'scheduler-grant-wire-proof.json',
      'sentinel-response-quarantine-proof.json',
      'scheduler-reactivation-proof.json',
      'scheduler-transaction-retry-proof.json',
    ],
  },
  {
    id: 'wire',
    title: 'Provider adapters transform more than a model name',
    finding:
      'Native request construction handles tool calls, tool outputs, reasoning-like items, commentary, compaction summaries, media references, and provider-specific effort behavior.',
    details: [
      'Some items named reasoning_item carry commentary in this client. Field names are not proof that the content is private reasoning. Tool call arguments are encoded as strings in the recovered native shape, with special handling for blank input.',
      'The native effort path can construct textual effort instructions; the Kimi path inserts a JSON reasoning_effort field. Those are distinct adapter behaviors. The numeric native values have no established public unit.',
      'A voice-purpose predicate handles tool_llm and specific Avocado names. Media paths inspect typed references and may omit rejected content. A string mentioning image or video is not evidence that every arbitrary URL is accepted.',
      'An adapter should preserve call IDs, roles, tool result pairing, error semantics, and content types. Copying a private wire format into an independent client is less reliable than using the provider’s published API or official CLI.',
    ],
    build:
      'Use a supported adapter interface with normalized events. Preserve raw provider event logs locally for debugging, and expose user-visible text separately from transport metadata.',
    unknown:
      'Complete media acceptance, all native transform branches, hosted reasoning behavior, and actual request acceptance remain unverified.',
    sources: [
      'native-message-contracts-proof.json',
      'native-reasoning-wire-proof.json',
      'native-media-content-proof.json',
      'native-tool-media-contracts-proof.json',
      'native-voice-purpose-policy-proof.json',
    ],
  },
  {
    id: 'vm',
    title: 'A reproducible workspace needs a lifecycle you control',
    finding:
      'Guest-visible configuration and files can describe an observed environment, but they cannot prove a provider’s retention promise, physical location, or complete image build.',
    details: [
      'CPU count, available RAM, filesystem capacity, architecture, OS release, mount layout, service listeners, and package versions should be measured with read-only probes. Cgroup limits may differ from host-reported resources. A filesystem size is not a backup.',
      'Separate workspace persistence from process lifetime and VM lifetime. A chat may outlive a process; a disk may outlive a VM; a provider can still expire the account or storage. Define backup ownership and test restoration onto a different machine.',
      'A comparison with Grok needs the same measurements on both systems. Without equivalent evidence, a categorical claim that one VM is faster, better located, or lasts forever is unsupported. This repository gives design criteria rather than an invented winner.',
    ],
    build:
      'Run the workbench on a machine you administer, keep state outside the application release directory, back it up, and document service restart and upgrades. Start with one machine and measured concurrency.',
    unknown:
      'Provider location, indefinite retention, unpublished resource policies, and full image reproducibility cannot be established from the guest alone.',
    sources: ['worker-lifecycle-proof.json'],
  },
  {
    id: 'tunnel',
    title: 'Remote access should use a supported, observable path',
    finding:
      'Cloudflare documents SSH access using a client-side cloudflared ProxyCommand. The investigation also considered a reverse SSH relay. Those are access transports, separate from the agent system.',
    details: [
      'A successful SSH control process does not prove the final forwarded endpoint remains reachable. Verify each hop, the remote listener, SSH authentication, and a harmless command in the intended guest. Do not infer current reachability from an old success message.',
      'For an ordinary machine you own, a local workbench can be accessed through SSH local forwarding. A Cloudflare route additionally needs a configured connector, Access policy, and authentication. A reverse relay requires the hosting environment to permit the outbound transport and the server to permit remote forwarding.',
      'Private keys, Access tokens, session cookies, private hostnames, and raw traffic captures are not part of the distributable project. The installer should not harvest credentials from another browser or silently change a hosted sandbox’s network policy.',
    ],
    build:
      'Bind the UI to loopback and forward it through an authenticated channel. Document a generic example with placeholders and expected verification output; never bake the investigator’s server into the installer.',
    unknown:
      'No current Muse VM tunnel is promised by this repository. Hosted sandbox compatibility requires the provider’s supported configuration and a fresh connection test.',
    sources: [],
    url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/ssh/ssh-cloudflared-authentication/',
  },
  {
    id: 'method',
    title: 'Keep an evidence ladder and record corrections',
    finding:
      'The strongest static findings connect exact binary bytes, relocations, bounded function extents, and callers. Literal strings and decompiler guesses are useful leads with weaker evidentiary force.',
    details: [
      'Rust asynchronous code produced misleading switch boundaries during this investigation. A supposed single large table was sometimes several adjacent tables. Corrected control flow changed interpretations. Function filenames are investigator labels, not recovered source symbols.',
      'Frida was prepared but no live attachment is claimed in the saved proof set. A future trace should be bounded and target metadata needed to answer one question. Frida inside a client VM cannot inspect weights or server memory that are not in that VM.',
      'Prompting a model to self-identify is weaker than registry-to-adapter dataflow and much weaker than a provider attestation of a deployment digest. Do not turn a confident model answer into a confirmed model identity.',
      'This public package contains original explanatory prose and a provenance index. The raw executable, proprietary decompiler output, complete prompts, personal data, and credentials stay outside it. The index allows an authorized investigator to identify the original artifacts; readers without those artifacts cannot independently reproduce every static conclusion.',
    ],
    build:
      'Label observations as live, static, documented by the vendor, inferred, or unknown. Include a falsification test for important assumptions and record the version each claim applies to.',
    unknown:
      'A complete source reconstruction was not achieved and is not required to implement an original workbench.',
    sources: [
      'spawn-input-policy-proof.json',
      'agent-record-depth-proof.json',
      'worker-channel-contract-proof.json',
    ],
  },
  {
    id: 'build',
    title: 'Translate findings into an inspectable system',
    finding:
      'The reusable design is a persistent task system with explicit ownership, bounded execution, observable outcomes, and replaceable model integration.',
    details: [
      'The workbench should distinguish configured bots, conversation histories, execution attempts, parent-child relationships, workspace directories, and schedules. A fresh prompt should not silently inherit another bot’s private conversation.',
      'A useful UI shows queued, running, completed, failed, interrupted, and cancelled work, together with outputs and parent links. Every visible action needs an API equivalent so agents can inspect and operate the same system.',
      'Crash recovery should favor honest interruption over replaying unknown side effects. A stopped server cannot promise scheduled work will run. Reinstalling application code should preserve state, while a restore procedure should explicitly handle interrupted executions.',
      'The official Muse CLI remains a separately installed product with its own login, provider availability, billing, and sandbox behavior. An echo backend can test orchestration without claiming to be a model. Independent provider support must be real and labeled, not a renamed echo response.',
    ],
    build:
      'Ship a setup command, readable source, a local UI and API, tests for failure paths, explicit provider setup, and a backup/restore procedure. Treat the guide as an engineering input rather than a clone claim.',
    unknown:
      'Feature parity with the hosted Muse application is not a completion criterion. The repository must state which parts it implements and which remain design guidance.',
    sources: [
      'scheduler-persistence-proof.json',
      'spawn-handoff-proof.json',
      'checkpoint-write-proof.json',
    ],
  },
];

export const glossary = {
  Bot: 'A stable configuration: name, instructions, provider, and workspace ownership.',
  Chat: 'A conversation history associated with a bot. It is not automatically a new process or VM.',
  Task: 'An execution request with a status, input, output, and optional parent task.',
  Subagent:
    'An agent delegated work by a parent; distinguish this from a generic child operating-system process.',
  Workspace:
    'The files and working directory available to an execution. A directory boundary alone is not a security sandbox.',
  Runtime: 'Software that manages context, model requests, tools, tasks, and persistence.',
  Provider: 'The supported service or executable that performs inference or agent execution.',
  Checkpoint: 'Saved execution state whose replay eligibility must be explicit.',
  Entitlement: 'The service-side decision about which capabilities an account can use.',
  'Nominal occurrence': 'The scheduled timestamp before jitter, queue delay, or actual execution.',
};
