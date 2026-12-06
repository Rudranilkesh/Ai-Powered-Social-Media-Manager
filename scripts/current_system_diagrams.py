"""Render the current SocialSync AI architecture figures with Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw

from project_diagrams import WIDTH, Panel, Link, arrow, label, multiline, stack


OUT = Path(__file__).resolve().parents[1] / "docs/current/system-design"
INK, MUTED, LINE = "#2F1C1B", "#694D48", "#DDCBC6"
BG, WHITE, BRAND = "#F8F5F1", "#FFFFFF", "#7A2E2A"
BLUE, GREEN = "#275B79", "#176653"


def page(title, subtitle, height, width=1800):
    image = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, width, 10), fill=BRAND)
    label(draw, 50, 56, title, 42, True, INK)
    label(draw, 50, 104, subtitle, 24, False, MUTED)
    return image, draw


def box(draw, bounds, title, lines, accent=BRAND):
    x0, y0, x1, y1 = bounds
    draw.rounded_rectangle(bounds, 18, fill=WHITE, outline=LINE, width=2)
    draw.rounded_rectangle((x0 + 17, y0 + 21, x0 + 23, y0 + 48), 3, fill=accent)
    label(draw, x0 + 37, y0 + 35, title, 27, True, INK)
    for index, line in enumerate(lines):
        label(draw, x0 + 25, y0 + 75 + index * 29, line, 21, False, MUTED)


def pair(draw, x0, x1, y, request, response):
    center = (x0 + x1) / 2
    arrow(draw, [(x0, y), (x1, y)], BLUE)
    arrow(draw, [(x1, y + 36), (x0, y + 36)], GREEN)
    label(draw, center, y - 13, request, 18, False, INK, "mm")
    label(draw, center, y + 23, response, 18, False, INK, "mm")


def architecture():
    image, d = page("SocialSync AI | System architecture", "High-level design · React on Vercel · Express on Render · MongoDB", 1070)
    box(d, (50, 175, 415, 325), "Creator’s browser", ("React SPA served by Vercel", "Workspace UI and query cache"))
    box(d, (660, 155, 1100, 358), "Express API on Render", ("REST routes and Clerk authorization", "Controllers and provider services", "In-process publishing scheduler"))
    box(d, (1370, 160, 1750, 330), "MongoDB", ("Mongoose documents", "Users, posts, assets and insights", "Scheduling state and activity"), GREEN)
    pair(d, 415, 660, 226, "HTTPS + bearer token", "JSON / caption stream")
    pair(d, 1100, 1370, 226, "Owned queries / updates", "Documents / write results")

    # Each provider lane has its own labeled request and response.
    box(d, (50, 405, 360, 535), "Clerk", ("Identity and sessions", "Development instance for demo"), BLUE)
    box(d, (650, 405, 1100, 535), "Browser + API", ("Browser signs in with Clerk", "API verifies tokens and reads profiles"))
    # Draw these arrows right-to-left for requests to Clerk.
    arrow(d, [(650, 452), (360, 452)], BLUE)
    arrow(d, [(360, 489), (650, 489)], GREEN)
    label(d, 505, 439, "Sign-in / keys / profile", 18, False, INK, "mm")
    label(d, 505, 476, "Session / keys / profile", 18, False, INK, "mm")

    box(d, (50, 570, 1150, 958), "Express provider calls", (), BRAND)
    for y, title, request, response in (
        (633, "Gemini", "Caption / rewrite instructions", "Caption text / deltas"),
        (709, "Pollinations", "Optional image prompt", "Generated image bytes"),
        (785, "Cloudinary", "Generated or uploaded media bytes", "Hosted media URL"),
        (861, "Zernio", "Connect, publish, status and analytics", "Consent URL, accounts, outcomes and metrics"),
    ):
        d.rounded_rectangle((844, y, 1126, y + 62), 10, fill=BG, outline=LINE)
        label(d, 863, y + 31, title, 22, True, INK)
        pair(d, 87, 844, y + 20, request, response)

    box(d, (1360, 809, 1750, 948), "Social networks", ("LinkedIn, Instagram, Facebook, X", "Zernio manages provider handoff"), BLUE)
    pair(d, 1126, 1360, 875, "Consent and posting", "Outcome / analytics data")
    label(d, 50, 1004, "Blue → request or input     Green ← response or result     Browser previews media using hosted URLs.", 21, False, MUTED)
    label(d, 50, 1037, "Meta direct Insights is a proposed extension. Current Post Insights uses Zernio.", 21, False, MUTED)
    return image


CREATOR = ("E1", "Creator", "entity")
CLERK = ("E2", "Clerk", "entity")
ZERNIO = ("E3", "Zernio", "entity")
GEMINI = ("E4", "Gemini", "entity")
POLLINATIONS = ("E5", "Pollinations", "entity")
CLOUDINARY = ("E6", "Cloudinary", "entity")
STORE = ("D1", "MongoDB workspace data", "store")


def flow(peer, outgoing, incoming):
    return Link(peer, outgoing, incoming, ())


CONTEXT = Panel("0", "SocialSync AI context", ("SocialSync AI",), (
    flow(CREATOR, "Workspace data, status and results", "Sign-in, content and workspace requests"),
    flow(CLERK, "Sign-in, signing key and profile requests", "Sessions, signing keys and profiles"),
    flow(ZERNIO, "Connect, publish, status and analytics requests", "Consent URLs, accounts, outcomes and metrics"),
    flow(GEMINI, "Caption and rewrite instructions", "Generated text and deltas"),
    flow(POLLINATIONS, "Image prompt and parameters", "Generated image bytes"),
    flow(CLOUDINARY, "Media bytes and asset URL requests", "Hosted URLs and preview bytes"),
))

PROCESSES = (
    Panel("1.0", "Authenticate and resolve user", ("Resolve", "identity"), (
        flow(CREATOR, "Sign-in UI and workspace profile", "Sign-in inputs and profile request"),
        flow(CLERK, "Sign-in, key and profile requests", "Session, signing keys and profile"),
        flow(STORE, "Create or link user", "Workspace identity and legacy record"),
    )),
    Panel("2.0", "Manage social accounts", ("Manage", "accounts"), (
        flow(CREATOR, "Consent URL and connected accounts", "Platform choice, sync or disconnect"),
        flow(ZERNIO, "Profile, authorization and account requests", "Consent URL, account and status data"),
        flow(STORE, "Persist account and activity updates", "User profile and owned accounts"),
    )),
    Panel("3.0", "Generate or rewrite content", ("Generate", "content"), (
        flow(CREATOR, "Caption deltas or saved generation", "Prompt, tone and image choice"),
        flow(GEMINI, "Caption or rewrite instructions", "Caption, rewrite or text deltas"),
        flow(POLLINATIONS, "Optional image prompt and settings", "Generated image bytes"),
        flow(CLOUDINARY, "Generated image upload", "Hosted image URL"),
        flow(STORE, "Save generations and activity", "Owned generation history"),
    )),
    Panel("4.0", "Compose and schedule", ("Compose", "and schedule"), (
        flow(CREATOR, "Draft, schedule or validation result", "Caption, revision, destinations and time"),
        flow(CLOUDINARY, "Media bytes and preview URL requests", "Hosted URLs and preview bytes"),
        flow(STORE, "Store draft, media, post and activity", "Drafts, media, generations and accounts"),
    )),
    Panel("5.0", "Publish and reconcile", ("Publish", "due posts"), (
        flow(CREATOR, "Publishing or retry status", "Status query or destination retry"),
        flow(ZERNIO, "Publication, retry or status request", "Provider IDs and destination outcomes"),
        flow(STORE, "Claim and persist outcome and activity", "Due posts, destinations and account state"),
    )),
    Panel("6.0", "Read dashboard and insights", ("Read", "insights"), (
        flow(CREATOR, "Counts, activities and metric status", "Dashboard, insights and refresh requests"),
        flow(ZERNIO, "Destination analytics requests", "Metrics and availability status"),
        flow(STORE, "Upsert time-limited insights snapshot", "Counts, owned posts, activity and cache"),
    )),
)


def data_flow(panel):
    height = 194 + 96 * len(panel.links)
    image, d = page(f"{panel.id} | {panel.title}", "Data flow diagram", height, width=WIDTH)
    top, bottom = 142, height - 56
    d.rounded_rectangle((50, top, 325, bottom), 18, fill=WHITE, outline=BRAND, width=3)
    multiline(d, 187, (top + bottom) / 2, (panel.id, *panel.center), 36, 24)
    for index, link in enumerate(panel.links):
        y = top + 96 * index
        code, name, kind = link.peer
        if kind == "store":
            for edge in (y + 4, y + 76):
                d.line((1010, edge, 1390, edge), fill=GREEN, width=3)
        else:
            d.rectangle((1010, y + 4, 1390, y + 76), fill=WHITE, outline=LINE, width=3)
        label(d, 1200, y + 40, f"{code}  {name}", 22, True, INK, "mm")
        pair(d, 325, 1010, y + 24, f"{index + 1}a  {link.outgoing}", f"{index + 1}b  {link.incoming}")
    label(d, 50, height - 26, "Rounded box · process     Rectangle · external entity     Parallel lines · data store", 19, False, MUTED)
    return image


def erd():
    image, d = page("SocialSync AI | MongoDB ER diagram", "Logical document relationships · References and embedded arrays", 1465)
    box(d, (50, 297, 467, 593), "User  ·  users", ("_id (ObjectId)", "email (unique), name", "clerkUserId (sparse unique)", "zernioProfileId (optional)", "password (optional legacy hash)"))
    cards = (
        (162, "Account  ·  accounts", ("user, platform, handle", "zernioAccountId, status")),
        (304, "Generation  ·  generations", ("user, prompt, content, tone", "mediaUrl and mediaType (optional)")),
        (446, "MediaAsset  ·  mediaassets", ("user, name, mediaUrl, mediaType", "Owner and creation-time index")),
        (588, "Post  ·  posts", ("user, content, status, scheduledfor", "draftTargets[] and destinations[] embedded", "mediaId is a string · mediaUrl is a URL")),
        (758, "ActivityLog  ·  activitylogs", ("user, actionType, description", "relatedPost (optional ObjectId)")),
        (900, "PostInsights  ·  postinsights", ("_id equals Post._id · user · embedded rows[]", "source, checkedAt, expiresAt (TTL)")),
    )
    for index, (y, title, items) in enumerate(cards):
        port = 353 + index * 32
        elbow = 510 + 19 * min(index, 5 - index)
        arrow_y = y + 42
        d.line([(467, port), (elbow, port), (elbow, arrow_y), (1010, arrow_y)], fill=BLUE, width=3)
        label(d, 715, arrow_y - 17, "1 to 0..* via user", 19, False, BLUE, "mm")
        box(d, (1010, y, 1750, y + (151 if index == 3 else 126)), title, items, GREEN)
    box(d, (50, 1060, 1750, 1395), "Additional document relationships", (
        "Post → PostInsights   1 to 0..1 · shared _id",
        "Post → ActivityLog   1 to 0..* · optional relatedPost",
        "Post → DraftTarget / Destination   1 to 0..* · embedded",
        "DraftTarget / Destination → Account   each uses accountId",
        "Post → MediaAsset   optional library link via mediaId and URL",
        "A Generation can seed a draft by copying content and media.",
        "Insight rows and metric values are embedded in the snapshot.",
        "MongoDB relationships are resolved by application code.",
    ), BLUE)
    label(d, 50, 1427, "Cardinality shows logical ownership and reference intent.", 21, False, MUTED)
    return image


def lifecycle():
    image, d = page("SocialSync AI | SDLC", "Iterative and incremental delivery · lifecycle assessment from repository history", 575)
    stages = (
        ("Requirements", ("Plan features and", "acceptance criteria")),
        ("Design", ("Define UI, REST APIs", "and document models")),
        ("Implement", ("Build a feature on", "the working branch")),
        ("Verify", ("Run builds and tests", "and review changes")),
        ("Release", ("Integrate and deploy", "to Vercel / Render")),
        ("Operate", ("Check logs, health", "and user feedback")),
    )
    for i, (name, lines) in enumerate(stages):
        x = 50 + 288 * i
        box(d, (x, 193, x + 254, 337), name, lines)
        if i:
            arrow(d, [(x - 31, 260), (x - 5, 260)], BLUE)
    arrow(d, [(1617, 337), (1617, 449), (177, 449), (177, 337)], GREEN)
    label(d, 900, 479, "Observed issues and user feedback become the next small increment.", 24, False, INK, "mm")
    return image


def main():
    context_entities = {link.peer for link in CONTEXT.links}
    process_entities = {link.peer for panel in PROCESSES for link in panel.links if link.peer[2] == "entity"}
    assert context_entities == process_entities
    OUT.mkdir(parents=True, exist_ok=True)
    figures = {
        "01_System_Architecture.png": architecture(),
        "02_DFD_Level_0.png": data_flow(CONTEXT),
        "03_DFD_Level_1.png": stack([data_flow(panel) for panel in PROCESSES], columns=2),
        "04_MongoDB_ERD.png": erd(),
        "05_SDLC.png": lifecycle(),
    }
    for name, image in figures.items():
        image.save(OUT / name, optimize=True)


if __name__ == "__main__":
    main()
