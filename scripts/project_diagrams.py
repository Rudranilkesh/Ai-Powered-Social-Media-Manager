"""Documentation figures and the flow register use the same directed edges."""
from dataclasses import dataclass
from math import sqrt
from os.path import relpath
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

INK = "#17243A"
MUTED = "#42556B"
BLUE = "#176888"
TEAL = "#16695D"
LINE = "#A8B9C8"
PALE = "#EAF4F7"
BG = "#FFFFFF"
WIDTH = 1440
FONT_DIR = Path("C:/Windows/Fonts")


def font(size, bold=False):
    name = "segoeuib.ttf" if bold else "segoeui.ttf"
    try:
        return ImageFont.truetype(str(FONT_DIR / name), size)
    except OSError:
        return ImageFont.truetype("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf", size)


def label(draw, x, y, value, size=28, bold=False, fill=INK, anchor="lm"):
    draw.text((x, y), value, font=font(size, bold), fill=fill, anchor=anchor)


def arrow(draw, points, color=BLUE):
    points = [point for i, point in enumerate(points) if not i or point != points[i - 1]]
    draw.line(points, fill=color, width=4, joint="curve")
    (x, y), (px, py) = points[-1], points[-2]
    magnitude = sqrt((x - px) ** 2 + (y - py) ** 2)
    dx, dy = (x - px) / magnitude, (y - py) / magnitude
    draw.polygon([(x, y), (x - 15*dx - 7*dy, y - 15*dy + 7*dx),
                  (x - 15*dx + 7*dy, y - 15*dy - 7*dx)], fill=color)


USER = ("E1", "Creator", "entity")
CLERK = ("E2", "Clerk", "entity")
ZERNIO = ("E3", "Zernio", "entity")
GEMINI = ("E4", "Gemini", "entity")
POLLINATIONS = ("E5", "Pollinations", "entity")
CLOUDINARY = ("E6", "Cloudinary", "entity")
MEDIA = ("E7", "Other HTTPS media host", "entity")
STORE = ("D1", "Workspace records", "store")

F = "frontend/src/"
B = "backend/"
AUTH = B + "config/clerk.ts"
PROFILE = B + "services/authService.ts"
ACCOUNTS = B + "controllers/socialAuth.controller.ts"
DISCONNECT = B + "controllers/account.Controller.ts"
POST = B + "controllers/post.controller.ts"
POLL = B + "services/pollinations.service.ts"
WORKER = B + "services/schedulerService.ts"
QUERY = F + "api/queries.ts"
RENDER = F + "components/RecentGenerations.tsx"
QUEUE = F + "components/PostQueuePanel.tsx"


@dataclass(frozen=True)
class Link:
    peer: tuple
    outgoing: str
    incoming: str
    evidence: tuple


@dataclass(frozen=True)
class Panel:
    id: str
    title: str
    center: tuple
    links: tuple


DFD = (
    Panel("1.0", "Resolve workspace identity", ("Resolve", "identity"), (
        Link(USER, "Forms and workspace profile", "Sign-in inputs and legacy proof", (F+"pages/Login.tsx", F+"context/AuthContext.tsx")),
        Link(CLERK, "Identity, profile and key requests", "Session, profile and signing keys", (AUTH, PROFILE)),
        Link(STORE, "User creation or linking update", "User identity and legacy hash", (PROFILE, B+"controllers/authController.ts")),
    )),
    Panel("2.0", "Manage social connections", ("Manage", "connections"), (
        Link(USER, "Authorization URL and account results", "Platform choice, sync or disconnect", (F+"pages/Accountss.tsx", DISCONNECT)),
        Link(ZERNIO, "Profile, consent and account requests", "Profile, URL, return and account data", (ACCOUNTS, DISCONNECT, F+"pages/Accountss.tsx")),
        Link(STORE, "Profile ID, accounts and activity writes", "Owner profile and account records", (ACCOUNTS, DISCONNECT, B+"services/activityService.ts")),
    )),
    Panel("3.0", "Generate and save content", ("Generate", "content"), (
        Link(USER, "Saved generation, history and warning", "Prompt, tone, image choice or history query", (F+"pages/AiComposer.tsx", QUERY)),
        Link(GEMINI, "Prompt, tone and writing instructions", "Caption and optional image prompt", (POST,)),
        Link(POLLINATIONS, "Image prompt and generation settings", "Generated image bytes", (POLL,)),
        Link(CLOUDINARY, "Generated image upload", "Hosted HTTPS image URL", (POST, B+"config/cloudinary.ts")),
        Link(STORE, "Generation and activity writes", "Owned generation history", (POST, B+"services/activityService.ts")),
    )),
    Panel("4.0", "Validate and schedule posts", ("Schedule", "posts"), (
        Link(USER, "Saved post, queue or validation result", "Caption, platforms, time and optional media", (F+"pages/Scheduler.tsx", F+"components/GenerationScheduleDialog.tsx", POST)),
        Link(CLOUDINARY, "New image or video bytes", "Hosted HTTPS URL and media type", (POST, B+"config/multer.ts")),
        Link(STORE, "Post and activity writes", "Connected account records and saved posts", (POST, B+"services/connectedAccounts.ts", B+"services/activityService.ts")),
    )),
    Panel("5.0", "Publish and reconcile", ("Publish", "due posts"), (
        Link(ZERNIO, "Publication payload or post ID", "Provider post ID and status", (WORKER,)),
        Link(STORE, "Post status, references and activity writes", "Due/pending posts and eligible accounts", (WORKER, B+"services/connectedAccounts.ts", B+"services/activityService.ts")),
    )),
    Panel("6.0", "Read dashboard and activity", ("Report", "workspace"), (
        Link(USER, "Workspace counts and recent activity", "Dashboard or activity query", (F+"pages/Dashboard.tsx", QUERY)),
        Link(STORE, "Owner-scoped count and activity queries", "Counts, events and related post content", (B+"controllers/dashboardController.ts", B+"controllers/activityController.ts")),
    )),
    Panel("7.0", "Display hosted media", ("Display", "media"), (
        Link(USER, "Image or video preview", "Workspace media view", (RENDER, QUEUE, F+"components/GenerationScheduleDialog.tsx")),
        Link(("3.0", "Generate content", "process"), "", "Generation media URL", (POST, RENDER)),
        Link(("4.0", "Schedule posts", "process"), "", "Saved post media URL and type", (POST, QUEUE)),
        Link(CLOUDINARY, "Hosted asset URL request", "Image or video response", (RENDER, QUEUE)),
        Link(MEDIA, "Reused media URL request", "Image or video response", (POST, QUEUE)),
    )),
)

CONTEXT = Panel("0", "SocialSync AI system context", ("SocialSync AI",), (
    Link(USER, "Workspace views and operation results", "Identity inputs and workspace requests", (F+"App.tsx", B+"server.ts")),
    Link(CLERK, "Identity, profile and key requests", "Session, profile and signing keys", (AUTH, PROFILE, F+"pages/Login.tsx")),
    Link(ZERNIO, "Consent, account and publication requests", "Redirects, account data and post status", (ACCOUNTS, DISCONNECT, WORKER, F+"pages/Accountss.tsx")),
    Link(GEMINI, "Prompt, tone and writing instructions", "Caption and optional image prompt", (POST,)),
    Link(POLLINATIONS, "Image prompt and generation settings", "Generated image bytes", (POLL,)),
    Link(CLOUDINARY, "Image/video uploads and asset requests", "Hosted URLs, metadata and media bytes", (POST, RENDER, QUEUE)),
    Link(MEDIA, "Reused media URL request", "Image or video response", (POST, QUEUE)),
))

ARCH = (
    Panel("A1", "Browser application and public boundaries", ("React SPA", "Vite and TypeScript"), (
        Link(("Actor", "Creator", "entity"), "Interactive forms and workspace views", "Browser interaction and content inputs", (F+"App.tsx",)),
        Link(("App", "Express API", "app"), "HTTP API, bearer token, JSON or multipart", "HTTP JSON / safe text errors", (F+"api/axios.ts", QUERY, B+"server.ts")),
        Link(("External", "Clerk", "entity"), "HTTPS browser sign-in and verification", "Session and identity UI state", (F+"pages/Login.tsx", F+"components/AuthProvider.tsx")),
        Link(("External", "Social authorization", "entity"), "HTTPS browser authorization navigation", "Return to Accounts with a sync trigger", (F+"api/navigation.ts", F+"pages/Accountss.tsx", ACCOUNTS)),
        Link(("External", "Hosted media", "entity"), "HTTPS asset request by URL", "Image or video bytes", (RENDER, QUEUE)),
    )),
    Panel("A2", "Backend runtime and storage boundaries", ("Express API", "Node and TypeScript", "node-cron in process"), (
        Link(("Database", "MongoDB", "database"), "Mongoose reads, writes and updates", "User and workspace records", (B+"config/db.ts", B+"models/User.ts", WORKER)),
        Link(("External", "Clerk backend", "entity"), "HTTPS profile / signing-key requests", "Verified profile data / signing keys", (AUTH, PROFILE)),
        Link(("External", "Gemini", "entity"), "HTTPS text generation instructions", "Caption and optional image prompt", (POST,)),
        Link(("External", "Pollinations", "entity"), "HTTPS image request, if enabled", "Generated image bytes", (POLL,)),
        Link(("External", "Cloudinary", "entity"), "HTTPS generated or uploaded media bytes", "HTTPS URL and asset metadata", (POST, B+"config/cloudinary.ts")),
        Link(("External", "Zernio", "entity"), "HTTPS connect, sync, publish, status calls", "Authorization URL, accounts and status", (ACCOUNTS, DISCONNECT, WORKER)),
    )),
    Panel("A3", "Social networks reached through Zernio", ("Zernio", "Hosted integration"), (
        Link(("External destinations", "Connected social platforms", "entity"),
             "Provider-managed authorization and delivery",
             "Consent and publication outcomes",
             (ACCOUNTS, WORKER)),
    )),
)


def multiline(draw, x, y, lines, spacing=37, size=31):
    for index, line in enumerate(lines):
        label(draw, x, y + (index - (len(lines)-1)/2) * spacing, line, size, True, anchor="mm")


def paired_diagram(panel, architecture=False):
    count = len(panel.links)
    height = 177 + count * 137
    picture = Image.new("RGB", (WIDTH, height), BG)
    draw = ImageDraw.Draw(picture)
    label(draw, 50, 38, panel.id + "  " + panel.title, 37, True)
    subtitle = ("Outside the SocialSync AI application boundary" if panel.id == "A3"
                else "System containers   React SPA, Express API and MongoDB" if architecture
                else "Data flow diagram")
    label(draw, 50, 83, subtitle, 24, fill=MUTED)
    top = 125
    cy = top + (count*137-21)/2
    cx, radius = 163, 112
    if architecture:
        draw.rounded_rectangle((34, cy-68 if panel.id == "A3" else cy-90, 305, cy+68 if panel.id == "A3" else cy+90), 14,
                               fill="#F3F6FA" if panel.id == "A3" else PALE,
                               outline=MUTED if panel.id == "A3" else BLUE, width=4)
        multiline(draw, 169, cy, panel.center, 39, 24)
    else:
        draw.ellipse((cx-radius, cy-radius, cx+radius, cy+radius), fill=PALE, outline=BLUE, width=4)
        multiline(draw, cx, cy, (panel.id, *panel.center), 38, 29)
    for index, link in enumerate(panel.links):
        y = top + index*137
        code, name, kind = link.peer
        x0, x1 = 1052, 1400
        if kind == "store":
            draw.line((x0, y, x1, y), fill=TEAL, width=4)
            draw.line((x0, y+108, x1, y+108), fill=TEAL, width=4)
        elif kind == "database":
            draw.rectangle((x0, y+17, x1, y+90), fill="#EFF7F2")
            draw.arc((x0, y+72, x1, y+108), 0, 180, fill=TEAL, width=4)
            draw.line((x0, y+18, x0, y+90), fill=TEAL, width=4)
            draw.line((x1, y+18, x1, y+90), fill=TEAL, width=4)
            draw.ellipse((x0, y, x1, y+36), fill="#EFF7F2", outline=TEAL, width=4)
        elif kind == "process":
            draw.ellipse((x0+8, y+1, x0+114, y+107), fill=PALE, outline=BLUE, width=3)
            label(draw, x0+61, y+53, code, 25, True, anchor="mm")
            label(draw, x0+128, y+53, name, 24, True)
        else:
            draw.rectangle((x0, y, x1, y+108), fill=PALE if kind == "app" else "#F3F6FA",
                           outline=BLUE if kind == "app" else MUTED, width=3)
        if kind != "process":
            label(draw, (x0+x1)/2, y+47, name, 26 if len(name) < 22 else 22, True, anchor="mm")
            label(draw, (x0+x1)/2, y+80, code, 22, fill=MUTED, anchor="mm")
        for suffix, offset, msg, color in (("a", 34, link.outgoing, BLUE), ("b", 85, link.incoming, TEAL)):
            if not msg:
                continue
            order = 2*index + (suffix == "b")
            port_y = cy + (order - (2*count-1)/2) * min(24, 147/max(1, 2*count-1))
            port_x = 305 if architecture else cx+sqrt(radius**2-(port_y-cy)**2)
            end_y = y+(53 if kind == "process" else offset)
            elbow = 326 + 18*min(order, 2*count-1-order)
            points = [(port_x, port_y), (elbow, port_y), (elbow, end_y), (x0+(8 if kind == "process" else 0), end_y)]
            arrow(draw, points if suffix == "a" else points[::-1], color)
            legend_text = f"{panel.id}-{index+1}{suffix}  {msg}"
            size = 23
            while draw.textlength(legend_text, font=font(size)) > x0-481:
                size -= 1
            label(draw, 468, end_y-17, legend_text, size, fill=INK)
    legend = ("Blue arrow   Outgoing     Green arrow   Incoming     Cylinder   Database     Rectangles   Actors or applications"
              if architecture else "Circle   Process     Rectangle   External entity     Parallel lines   Data store     Arrowhead   Direction of data")
    label(draw, 50, height-28, legend, 22, fill=MUTED)
    return picture


def stack(pictures, columns=1):
    row_heights = [max(im.height for im in pictures[i:i+columns]) for i in range(0, len(pictures), columns)]
    gap = 24
    result = Image.new("RGB", (columns * WIDTH+(columns-1)*gap, sum(row_heights)+(len(row_heights)-1)*gap), "#DBE4EC")
    y = 0
    for row, height in enumerate(row_heights):
        for col, im in enumerate(pictures[row*columns:(row+1)*columns]):
            result.paste(im, (col*(WIDTH+gap), y))
        y += height+gap
    return result


def erd():
    im = Image.new("RGB", (WIDTH, 766), BG)
    d = ImageDraw.Draw(im)
    label(d, 50, 38, "Logical relationships in MongoDB", 37, True)
    label(d, 50, 82, "Crow's foot endpoints indicate cardinality", 24, fill=MUTED)
    boxes = {
        "User": (76, 277, 380, 403, "users"),
        "Account": (985, 116, 1375, 216, "accounts"),
        "Generation": (985, 246, 1375, 346, "generations"),
        "Post": (985, 376, 1375, 476, "posts"),
        "ActivityLog": (985, 552, 1375, 652, "activitylogs"),
    }
    for i, (name, data) in enumerate(list(boxes.items())[1:]):
        x, top, _, bottom, _ = data
        center = (top+bottom)/2
        y = 296 + i*29
        bend = 482 + 34*min(i, 3-i)
        d.line([(380,y),(bend,y),(bend,center),(x,center)], fill=BLUE, width=4)
        for xx in (395, 406):
            d.line((xx,y-9,xx,y+9), fill=BLUE, width=3)
        d.ellipse((x-48,center-7,x-34,center+7), fill=BG, outline=BLUE, width=3)
        for yy in (center-12,center+12):
            d.line((x-24,center,x,yy), fill=BLUE, width=3)
        label(d, 670, center-18, f"R{i+1}  {name}.user", 25, fill=INK, anchor="mm")
    for name, (x0,y0,x1,y1,collection) in boxes.items():
        d.rectangle((x0,y0,x1,y1), fill=PALE, outline=BLUE, width=3)
        label(d,(x0+x1)/2,(y0+y1)/2-14,name,29,True,anchor="mm")
        label(d,(x0+x1)/2,(y0+y1)/2+22,collection,24,fill=MUTED,anchor="mm")
    x = 1180
    d.line((x,476,x,552), fill=TEAL, width=4)
    d.line((x-11,488,x+11,488), fill=TEAL, width=3)
    d.ellipse((x-7,496,x+7,510), fill=BG, outline=TEAL, width=3)
    d.ellipse((x-7,518,x+7,532), fill=BG, outline=TEAL, width=3)
    for xx in (x-12,x+12):
        d.line((x,537,xx,552), fill=TEAL, width=3)
    label(d, 1157, 515, "R5  ActivityLog.relatedPost", 23, fill=TEAL, anchor="rm")
    label(d, 50, 700, "Two bars   Exactly one     Circle and bar   Zero or one     Circle and fork   Zero or many", 23, fill=MUTED)
    label(d, 50, 734, "ObjectId references describe logical relationships. MongoDB does not enforce them as foreign keys.", 23, fill=MUTED)
    return im


def title_of(panel):
    if panel.id == "0":
        return "SocialSync AI"
    if panel.id.startswith("A"):
        return panel.center[0]
    return f"{panel.id} {panel.title}"


def make_figures(output, qa, root):
    entities = {link.peer for panel in DFD for link in panel.links if link.peer[2] == "entity"}
    assert entities == {link.peer for link in CONTEXT.links}, "Context external entities must match level one"
    for direction in ("incoming", "outgoing"):
        for entity in entities:
            assert any(link.peer == entity and getattr(link, direction) for panel in DFD for link in panel.links)
    assert all(link.evidence and all((root / p).is_file() for p in link.evidence)
               for panel in (CONTEXT, *DFD, *ARCH) for link in panel.links)
    context = paired_diagram(CONTEXT)
    context.save(output/"DFD_Level_0.png", optimize=True)
    levels = [paired_diagram(panel) for panel in DFD]
    stack(levels, 2).save(output/"DFD_Level_1.png", optimize=True)
    for panel, image in zip(DFD, levels):
        image.save(qa/f"dfd-{panel.id}.png")
    architecture = [paired_diagram(panel, True) for panel in ARCH]
    stack(architecture, 2).save(output/"System_Architecture.png", optimize=True)
    for panel, image in zip(ARCH, architecture):
        image.save(qa/f"arch-{panel.id}.png")
    erd().save(output/"Database_ERD.png", optimize=True)

    entries = ["# SocialSync AI Diagram Flow Register", "",
               "The context view groups the same external data flows shown across the seven level one panels. Repeated entity and store IDs refer to the same participants. Cloudinary and other media hosts are external services. D1 is the application’s MongoDB data, expanded in the database design.", "",
               "Each paired connection has a separate arrow and identifier for each direction. The blue and green colors distinguish direction, and the arrowheads specify the destination.", ""]
    groups = {
        "E1": "1.0, 2.0, 3.0, 4.0, 6.0, 7.0", "E2": "1.0",
        "E3": "2.0, 5.0", "E4": "3.0", "E5": "3.0", "E6": "3.0, 4.0, 7.0", "E7": "7.0",
    }
    entries += ["## Context balance", "", "| Entity | Level zero arrows | Level one processes |", "| --- | --- | --- |"]
    for i, link in enumerate(CONTEXT.links, 1):
        entries.append(f"| {link.peer[0]} {link.peer[1]} | 0-{i}a and 0-{i}b | {groups[link.peer[0]]} |")
    total = 0
    for panel in (CONTEXT, *DFD, *ARCH):
        entries += ["", f"## {panel.id} {panel.title}", "", "| Arrow | Source | Destination | Payload or interface | Code evidence |",
                    "| --- | --- | --- | --- | --- |"]
        if panel.id == "A3":
            entries += ["This view shows the provider-managed handoff. The cited code verifies the requested platforms and returned status at the Zernio boundary. The provider operates the external network calls.", ""]
            # Keep the explanatory paragraph above the Markdown table.
            entries[-4], entries[-3], entries[-2], entries[-1] = entries[-2], "", entries[-4], entries[-3]
        for index, link in enumerate(panel.links, 1):
            evidence = ", ".join(f"[{Path(path).name}]({Path(relpath(root/path, output)).as_posix()})"
                                 for path in link.evidence)
            a, b = title_of(panel), link.peer[1]
            for suffix, start, end, value in (("a", a, b, link.outgoing), ("b", b, a, link.incoming)):
                if not value:
                    continue
                entries.append(f"| {panel.id}-{index}{suffix} | {start} | {end} | {value} | {evidence} |")
                total += 1
    entries += ["", "A3 describes the provider-managed handoff beyond the application boundary. "
                "The source code establishes the platform choice, request and returned status at the Zernio boundary. "
                "See [Zernio account authorization](https://docs.zernio.com/guides/connecting-accounts) and "
                "[Zernio publishing](https://docs.zernio.com/cli/posting) for the provider side.", ""]
    entries += ["", "## Database relationships", "",
                "| Link | Referencing model | Referenced model | Multiplicity |", "| --- | --- | --- | --- |",
                "| R1 | Account.user | User | Exactly one user per account, zero or more accounts per user |",
                "| R2 | Generation.user | User | Exactly one user per generation, zero or more generations per user |",
                "| R3 | Post.user | User | Exactly one user per post, zero or more posts per user |",
                "| R4 | ActivityLog.user | User | Exactly one user per event, zero or more events per user |",
                "| R5 | ActivityLog.relatedPost | Post | Zero or one post per event, zero or more events per post |", ""]
    (output/"DIAGRAM_FLOW_REGISTER.md").write_text("\n".join(entries), encoding="utf-8")
    return total

