# BioMap Leyte Web

Public web interface and regulatory compliance portal for BioMap Leyte, Makersphere's privacy-first wildlife observation platform for Leyte.

## Language

### Platform & Consent

**BioMap Leyte**:
The public-facing wildlife observation platform operated by Makersphere for Leyte.
_Avoid_: Sentinel (internal project code name only)

**Workspace**:
The interactive area of BioMap Leyte where Public Visitors explore approved Observations and signed-in Contributors, Reviewers, and Administrators manage submissions, the Review Queue, and Reports — distinct from the public landing page and legal notices.
_Avoid_: Dashboard, app portal

**Contributor Consent**:
A signed-in user's explicit acceptance of the current Privacy Notice (RA 10173) and the CC BY-NC 4.0 license, required before submitting wildlife records.
_Avoid_: Consent (unqualified), cookie consent

**Privacy Notice**:
The versioned RA 10173 statement of how BioMap Leyte processes personal data; a new material version requires every Contributor to give Contributor Consent again.
_Avoid_: Privacy policy version, terms

**Consent Re-prompt**:
The requirement that a signed-in person whose Contributor Consent references an older Privacy Notice version accept the current version before resuming Contributor actions.
_Avoid_: Re-consent popup, policy refresh

**Attribution Preference**:
A Contributor's explicit choice to be credited on approved Observations by their display name or as "Anonymous Contributor".
_Avoid_: Privacy mode, public name toggle

**Cookie Consent**:
A visitor's recorded choice regarding non-essential browser storage categories on the web application.
_Avoid_: Consent (unqualified), privacy consent

**Data Protection Contact**:
The designated Makersphere contact channel responsible for handling RA 10173 data-subject access, correction, and Erasure requests.
_Avoid_: DPO, Data Protection Officer, support email

### People & Roles

**Public Visitor**:
An unauthenticated person who explores approved wildlife observations and reads public compliance notices.
_Avoid_: Guest, anonymous user

**Contributor**:
A signed-in person who has given Contributor Consent and submits, tracks, edits, or withdraws their own wildlife observations.
_Avoid_: Reporter, uploader, user

**Reviewer**:
A vetted researcher or faculty member (holding current Contributor Consent for review actions) who claims other Contributors' observations, verifies taxonomy and location sensitivity, and approves, rejects, or requests changes.
_Avoid_: Moderator, validator

**Administrator**:
A designated operator who holds Reviewer capabilities, can unclaim any claimed observation, and views or exports privacy-thresholded aggregate reports.
_Avoid_: Superuser, sysadmin (use System Administrator for console-level infrastructure operators)

### Records & Privacy

**Observation**:
A single wildlife sighting submitted with photos, field notes, date, and location, progressing from submission through review to public approval or removal.
_Avoid_: Sighting, post, entry

**Sensitive Record**:
An observation flagged as location-sensitive by a Contributor, Reviewer, or taxon default so its exact coordinates are never disclosed publicly.
_Avoid_: Private post, hidden sighting

**Exact Location**:
The true GPS or map coordinates recorded for an observation, visible only to the submitting Contributor, Reviewers, and Administrators.
_Avoid_: Raw coordinates, GPS pin

**Public Location**:
The location published for an approved observation: either the Exact Location for non-sensitive records or a deterministic ~5 km grid centroid for Sensitive Records.
_Avoid_: Blurred location, map point

**Erasure**:
Fulfilling a person's data-deletion request by permanently removing their account, profile, and unapproved records while retaining already-approved observations anonymously as "Anonymous Contributor".
_Avoid_: Full wipe, account deactivation

### Review & Classification

**Taxon**:
A curated organism classification in BioMap Leyte's reference list that a Contributor may suggest on submission and a Reviewer confirms on an Observation.
_Avoid_: Species tag, category label

**Wildlife Category**:
One of BioMap Leyte's six broad organism groupings — birds, mammals, reptiles, amphibians, insects, or other — assigned to every Taxon and Observation for public filtering.
_Avoid_: Animal type, species group, taxon category

**Claimed Name**:
A Contributor's optional free-text species guess submitted with an Observation when no curated Taxon is selected.
_Avoid_: Common name, user species

**AI Analysis**:
An unverified species suggestion produced for a single Observation and visible only to the submitting Contributor, Reviewers, and Administrators — never to Public Visitors and never authoritative.
_Avoid_: AI verdict, auto-identification

**Review Queue**:
The set of submitted Observations awaiting Reviewer triage and decision.
_Avoid_: Moderation queue, pending inbox

**Claim**:
A Reviewer's exclusive lock on another Contributor's Observation during review so no two Reviewers decide on the same record at once; an Administrator may unclaim any locked record.
_Avoid_: Assignment, checkout

**Submitted**:
An Observation status indicating the record is in the Review Queue awaiting a Reviewer's Claim.
_Avoid_: Pending (UI copy), queued, unreviewed

**Under Review**:
An Observation status indicating a Reviewer holds an active Claim on the record and is evaluating it.
_Avoid_: Claimed (UI copy), in progress

**Needs Changes**:
An Observation status set by a Reviewer with a required reason indicating the submitting Contributor must revise and resubmit before approval.
_Avoid_: Draft, revision requested

**Approved**:
An Observation status indicating a Reviewer has verified the record and published it to the public Explore view.
_Avoid_: Published, verified, accepted

**Rejected**:
An Observation status set by a Reviewer with a required reason indicating the record will not be published and is scheduled for deletion after 90 days.
_Avoid_: Denied, declined

**Withdrawn**:
An Observation status set by the submitting Contributor while the record is unclaimed, removing it from the Review Queue and scheduling it for deletion after 90 days.
_Avoid_: Deleted, canceled, archived
