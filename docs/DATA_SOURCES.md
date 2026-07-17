# Source provenance

The source catalogue gives users enough context to judge where a fact came from. Every
active source has a stable key, name, authority, source URL, classification, geography,
effective period, review time, refresh cadence, and licensing details when applicable.

The classification is part of the public response. `OFFICIAL` is reserved for an authority's
own data. `LICENSED_PROVIDER` identifies approved third party data. `PUBLIC_RESEARCH` is
supporting research and must never be presented as official verification. User supplied and
platform derived information have their own labels as well.

Only administrators can create, change, activate, or mark a source as reviewed. An active
source must have a public HTTPS URL. Effective end dates cannot precede their start dates,
geographies are normalized, and credential shaped metadata is rejected at any nesting level.
Every change and review action enters the existing audit log.

The public catalogue returns active provenance fields only. It removes database identifiers,
internal metadata, and internal timestamps. The separate administrator view may include safe
review metadata, but it still contains no credentials.

This feature does not call OpenAI. Later AI and hybrid features must attach catalogue source
keys to factual inputs and return citations where the capability requires current public
research. A language model may explain cited facts, but it cannot upgrade public research to
official status or replace an authoritative calculation or registry result.
