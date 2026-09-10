# Security model

This is a single-user local workbench. The listener is loopback-only, validates Host and Origin, rejects browser framing, and requires a custom header for JSON mutations. It is not an authenticated multi-tenant server. Do not expose it directly on a public interface or remove these controls to make a proxy work.

Bots get separate workspace directories; directories do not isolate OS credentials, network access, or global CLI configuration. Muse applies its own sandbox and approval policy. For mutually untrusted users or workloads use separate OS accounts or VMs.

The state directory contains sensitive prompts, outputs, and provider logs. It is created with private permissions. Backups are equally sensitive. The application does not retrieve browser cookies or transfer account credentials.

Do not post credentials or private logs in public issues. Until a private security contact is configured for publication, disclose no vulnerability details that expose a running user installation; contact the repository owner through an established private channel.

The installer copies allowlisted project files and refuses to replace an unrelated `workbench` launcher. Its optional Muse step runs the official vendor installer fetched over HTTPS. Review that vendor installer if your environment requires pinned installation artifacts. No signature or pinned-release guarantee is claimed for the optional vendor installer.
