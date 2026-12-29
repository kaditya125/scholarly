# Deleting an account

"Delete my account" in Settings calls `DELETE /users/me`. It removes the person's data and then the sign-in, for the owner of the token only.

## What happens to each kind of data

| Data | Decision |
| --- | --- |
| Profile, plan, stats, chats, tests, notes, podcasts, videos, passport, feedback, support tickets, companions' memory, notifications | Deleted, with everything inside |
| Own notebooks and documents, with their search vectors | Deleted, for people they were shared with too |
| Files: uploads, avatar, attachments, podcasts, artifacts | Deleted, one folder per person |
| Connections, follows, blocks | Deleted |
| Direct and group messages, group questions to the AI | Words, files and author removed; the other people's messages stay |
| Study groups | They leave; ownership passes to an admin, else the longest member; an empty group is deleted |
| Discussions, class posts | Deleted, or left empty and nameless when others replied |
| Class enrolment | Deleted, and the class count corrected |
| AI running costs | Kept for totals, without the person |
| Payments, earnings, payouts | Kept: tax and accounting law |
| Referrals | Kept: two ids, on which the other person's reward depends |

The full list, by collection, is `backend-firestore/src/services/accountDeletion/dataMap.ts`. A test fails when code uses a collection that is not in it.

## Safety

- Needs a sign-in from the last few minutes. The user id comes only from the token.
- Refused before anything is touched for staff, an account that owns official books, a teacher with a class that was ever published, and unpaid earnings. They are told to write to privacy@sadhya.app.
- The sign-in goes last. If a step fails the account still works, and trying again finishes the job.
- `account_deletions` keeps a receipt under a hash of the id: status, times and counts.

## Known limits

- Tested against an in-memory database, not against real Firestore, file storage or Qdrant. Try it once with a throwaway account before relying on it.
- Reactions, votes and pins by the person on others' messages keep the bare id, which no longer leads to anyone.
- The shared answer cache stores questions without saying who asked, so a question typed there cannot be found by person.
- An account deleted in the Firebase console skips all of this.
- Data written by another open tab during or after the deletion can remain.
- Backups are not touched.
