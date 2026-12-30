# BuildTheEarth Web Platform

The web platform coordinates regional build teams, geospatial progress areas, builder applications, and community showcases for the 1:1 scale recreation of planet Earth in Minecraft.

## Language

### Core Organizations & Territory

**Build Team**:
An autonomous regional organization responsible for coordinating builders and managing progress areas within a specific real-world geographic territory.
_Avoid_: Group, project, sub-team, region guild

**Progress Area**:
A geographic polygon on the real-world Earth map that records the build status of a region (in progress or finished) and who built it. It implies no exclusivity: anyone permitted by the build team may build inside it.
_Avoid_: Claim, plot, zone, land, parcel

**Progress Map**:
The map that displays all progress areas and their status.
_Avoid_: Claim map

_Legacy naming_: the code, database and public API intentionally keep the old name "claim" (Prisma `Claim`, `/claims` routes, `claim*` identifiers). Anything called `claim` in code means a Progress Area.

### Content & Media Assets

**Showcase**:
A curated highlight of a completed or notable build within a progress area or build team, featured publicly with imagery.
_Avoid_: Portfolio item, gallery post, spotlight

**Upload**:
A stored binary media file (such as an in-game screenshot) associated with a showcase or progress area.
_Avoid_: Attachment, screenshot, asset, picture

### People & Roles

**User**:
An authenticated account identified via single sign-on (SSO) with linked Discord and Minecraft credentials.
_Avoid_: Account, player, visitor

**Member**:
A user who belongs to a specific build team.
_Avoid_: Team affiliate, participant

**Builder**:
A user actively assigned to work on one or more progress areas or authorized by a build team to construct within its territories.
_Avoid_: Worker, architect, craftsman

**Reviewer**:
A build team member authorized to inspect and accept or decline incoming builder applications.
_Avoid_: Evaluator, judge, moderator

### Applications & Onboarding

**Application**:
A structured request submitted by a user to join a build team, consisting of responses to team-configured questions.
_Avoid_: Submission, audition, enrollment form, ticket

**Trial**:
A probationary evaluation state granted to an applicant who must demonstrate building competence before receiving full membership.
_Avoid_: Audition, probation, test run

**Response Template**:
A reusable preset message used by reviewers when communicating application review outcomes to applicants.
_Avoid_: Canned response, boilerplate, snippet

### Notifications

**Notification**:
A stored message addressed to one user, shown in their in-app feed and optionally delivered through other channels.
_Avoid_: Alert, message, ping

**Notification Category**:
The kind of event a notification is about: application, team, system or reminder. Users enable or disable delivery per category.
_Avoid_: Type, topic

**Delivery Channel**:
A route a notification is sent through besides the in-app feed, such as Discord. The in-app feed is always on and is not a delivery channel users can disable.
_Avoid_: Medium, transport, path

**Mandatory Notification**:
A notification that is delivered on every channel the user can receive, regardless of their category preferences.
_Avoid_: Forced notification, critical notification

**Mention**:
A reference inside notification content to a user or a build team, shown differently on each channel (for example a Discord ping, a link or plain text).
_Avoid_: Tag, ping
