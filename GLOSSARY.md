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

**Owner**:
A user who leads a build team and holds every team role in it. A team can have several owners, and there is no difference between an owner and a co-owner.
_Avoid_: Co-owner, creator, leader, admin

**Team Role**:
A named set of permissions a user holds within one build team, such as reviewer, editor or manager. Owners hold all of them.
_Avoid_: Team permission, position, rank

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
