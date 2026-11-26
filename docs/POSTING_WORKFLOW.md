# SocialSync AI posting workflow

1. Connect one or more social accounts on **Accounts**.
2. Open **Compose Post**, write a caption, and attach an image or video if needed. **Save draft** stores the post without scheduling it. Open **Saved drafts** to resume editing, choose reusable media, and customize captions for individual accounts. You can also copy a saved AI Studio caption into a draft.
3. Choose the publishing destinations and a future time. Use **Schedule Post** for a new post or **Schedule draft** for a saved draft. Open the weekly calendar in **Scheduler** to see the posting time or reschedule.
4. Open the **Scheduler** queue to see each account's result. **Retry** is available for a confirmed failure. Check the social account directly when an outcome could not be confirmed.

```mermaid
flowchart LR
  Browser[React workspace] -->|Clerk session, caption and schedule| API[Express API]
  API -->|Owned draft, caption variants, chosen media| Mongo[(MongoDB)]
  Mongo -->|Owned posts, media and account progress| API
  API -->|Uploaded media bytes| Cloudinary[Cloudinary]
  Cloudinary -->|HTTPS media URL and type| API
  API -->|Generation prompt and tone| Gemini[Gemini]
  Gemini -->|Generated caption for AI Studio| API
  API -->|Saved post or draft| Browser
  Mongo -->|Due posts and account destinations| Worker[Scheduler worker]
  Worker -->|One caption and media reference per account| Zernio[Zernio]
  Zernio -->|Publish for connected account| Platform[Social platform]
  Platform -->|Publication result| Zernio
  Zernio -->|Provider post ID and status| Worker
  Worker -->|Per-account result| Mongo
  API -->|Queue, calendar and checklist data| Browser
```

## API and persistence

All paths start with `/api/posts` and require an authenticated workspace user.

| Operation | Endpoint | Behavior |
| --- | --- | --- |
| Schedule a new post | `POST /` | Saves the manual caption, optional file, time, and connected destinations. |
| Create a draft | `POST /drafts` | Saves a manual draft or copies an owned generation. Publishing time is optional. |
| Autosave | `PATCH /drafts/:id` | Saves edits when the draft revision matches. A stale revision returns `409`. |
| Browse or add media | `GET /media`, `POST /media` | Lists recent owned uploads and attachments. Uploads save a Cloudinary URL in MongoDB. |
| Rewrite a caption | `POST /rewrite` | Requests a Gemini suggestion without changing the saved draft. |
| Schedule a draft | `POST /drafts/:id/schedule` | Validates the destination captions and snapshots the chosen account IDs and content. |
| Reschedule | `PATCH /:id/schedule` | Replaces the previous time only while the future post is still queued. |
| Retry a destination | `POST /:id/destinations/:destinationId/retry` | Queues the matching failed account. The worker retries that account's provider post. |

The dashboard derives checklist progress from saved accounts and posts. The scheduler runs in the backend process and reads MongoDB each minute. The browser shows times in its local timezone and the API stores UTC timestamps. The release uses the existing services and credentials. One multi-account post now creates one Zernio post per destination, which matters for provider quotas. [Zernio error handling and retries](https://docs.zernio.com/guides/error-handling)

Scheduled records created before destination tracking still appear in the queue and calendar with their existing aggregate status. Rescheduling and per-account retries require records created with destination tracking. A provider timeout without a confirmed result remains visible for manual verification to avoid duplicate publication.

## Verification

Run `npm test` from `backend` and `frontend`. The focused tests check stale autosaves, media ownership, two-account scheduling, concurrent publishing claims, targeted retry, the calendar, and checklist progress with test fixtures. To verify live provider permissions, use an account dedicated to development testing.
