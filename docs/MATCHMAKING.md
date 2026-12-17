# Adult introductions pilot

The pilot uses fictional details and self-declared adult consent. It supports online introductions with preset messages only. Do not use it to arrange physical meetings, collect identity documents or share private contact information. The existing Dating room and its calls are separate.

## Member journey

1. Open **Request matchmaking** in Dating or Social Hub and sign in. Submit one fictional request. Each participant receives an assigned nickname. Reviewers can see preferences. Other compatible participants see the sample profile, without the preference fields.
2. After approval, compatible participants can show interest. Both age ranges and gender preferences must align and both users must choose the same relationship goal. Preferred interests are hints. Return to the page and use **Refresh requests** to see new interest.
3. Accept up to eight interested guests before the administrator schedules the introduction. The host and at least one guest must confirm. Check local time and return to the page at the scheduled time. No emails, invitations to external calendars or offline bookings are sent.
4. Join once the administrator opens the meeting. The attendee list and discussion are visible to participants who join and to the reviewing administrators. Scheduled and open meetings refresh every 12 seconds while the tab is visible.
5. After the session finishes, the attending host can choose one attending guest or leave without choosing. Only that guest can accept. Confirmation records mutual interest. There is no automatic exchange of details, new personal chat, or physical meeting.
6. Report and block, leave an introduction, or withdraw the request. Withdrawal clears participation and related chat entries. A shared session is cancelled when its host withdraws.

## Administrator workflow

Use the existing MFA administrator account. Open **Admin → Review matchmaking requests and sessions**. Approval and removal, scheduling, opening, exclusion, cancellation and finishing are server-authorised actions. Ordinary support staff do not have these privileges. No additional account or credential is created by this release.

Review pending requests before approving. Monitor reports under **Reports and moderation history**. Match the displayed short reference to a participant nickname. Schedule sessions in local time, within seven days and before participant expiry. Overlapping hour slots with the same participants are rejected. Open at the agreed time after confirmations. Monitor the group and remove unsafe participants. Finish the meeting or cancel it. The session automatically becomes finished after an hour on the next read.

## Boundaries and checks

The encrypted pilot board uses a non-room key in the existing DatingBeta store. Member ownership is derived from the signed-in account on the server. The encryption key is derived from the environment authentication secret. Changing that secret can make outstanding pilot requests unreadable. Capacity is 60 entries and eight guests per meeting. Access expires after 14 days. Expired entries are pruned from views and removed on subsequent writes. Expired board rows follow the existing Dating cleanup lifecycle. Review history is bounded to 300 recent actions and 14 days. No immediate deletion of backups is implied.

Before accepting real personal preferences or hosting real events, review special-category data obligations, age assurance, safeguarding, moderator staffing, report escalation, retention and erasure, account deletion integration, accessibility and event safety. Self-declaration does not verify age or identity. This pilot does not establish compatibility or safety.

Run tests/matchmaking.test.cjs and use MATCHMAKING_ONLY=yes with tests/local-auth.py under the disposable PostgreSQL setup. tests/intro-guest.py --live checks links and sign-in boundaries without submitting requests.
