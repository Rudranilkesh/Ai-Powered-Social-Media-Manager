"""Regenerate the SocialSync AI documentation pack from the repository.

Use the managed Codex Python with python-docx and Pillow.
Run with --output <staging directory> --figures <temporary figure directory>.
The installed backend model dependencies are used only for schema introspection.
"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image

from project_diagrams import DFD, make_figures

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
FILENAMES = (
    "00_Documentation_Index.docx",
    "01_PRD.docx",
    "02_Project_Overview.docx",
    "03_Data_Flow_Diagrams.docx",
    "04_System_Architecture.docx",
    "05_Database_Design.docx",
    "06_Module_Documentation.docx",
    "07_Development_Work_Plan.docx",
    "08_Interview_Questions_and_Answers.docx",
)
TITLES = (
    "SocialSync AI Documentation Index",
    "SocialSync AI Product Requirements",
    "SocialSync AI Project Overview",
    "SocialSync AI Data Flow Diagrams",
    "SocialSync AI System Architecture",
    "SocialSync AI Database Design",
    "SocialSync AI Module Documentation",
    "SocialSync AI Development Work Plan",
    "SocialSync AI Interview Guide",
)
INTRO = (
    "Use this index to navigate the current project documentation. The overview introduces the product. The architecture, data flows, database, and module documents trace its implementation.",
    "SocialSync AI helps a creator review content, schedule it across connected social accounts, and inspect the delivery outcome. This document records the scope that the current application supports and the acceptance criteria that still guide development.",
    "Follow a user from sign-in through account connection, content generation, scheduling, and publication. This overview explains the product and where each technology contributes.",
    "Follow the numbered arrows to see who sends each piece of data, where it goes, and what comes back. The diagrams cover the current workspace, including hosted media and asynchronous publishing.",
    "This architecture describes the running applications, the data they own, and their external dependencies. The browser uses Express for workspace data. MongoDB holds business records. The publishing task runs inside the Express server.",
    "This is the actual MongoDB model used by SocialSync AI. Use the relationship diagram and schema tables to distinguish stored fields, external references, and constraints.",
    "Use this document to find the frontend entry point, mounted HTTP route, controller, and main behavior for each implemented feature.",
    "Use this plan to prepare a project demonstration and prioritize the remaining engineering work. The current implementation already covers the core creator workflow.",
    "",
)


def git_revision():
    return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, text=True).strip()


def new_doc(number, revision):
    document = Document()
    properties = document.core_properties
    properties.title = TITLES[number]
    properties.subject = "SocialSync AI implementation"
    properties.author = "SocialSync AI"
    section = document.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.72)
    section.left_margin = Inches(0.78)
    section.right_margin = Inches(0.78)
    section.footer_distance = Inches(0.36)

    for style_name, size in (("Normal", 11), ("Title", 26), ("Subtitle", 11),
                             ("Heading 1", 17), ("Heading 2", 13), ("Heading 3", 11),
                             ("Caption", 10), ("List Bullet", 11), ("List Number", 11)):
        style = document.styles[style_name]
        style.font.name = "Calibri"
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor(0, 0, 0)
        style.paragraph_format.widow_control = True
    normal = document.styles["Normal"].paragraph_format
    normal.space_after = Pt(7)
    normal.line_spacing = 1.13
    for level in range(1, 4):
        heading = document.styles[f"Heading {level}"].paragraph_format
        heading.space_before = Pt(12 if level < 3 else 9)
        heading.space_after = Pt(5)
        heading.keep_with_next = True
    for name in ("Title", "Subtitle"):
        style = document.styles[name]
        props = style.element.find(qn("w:pPr"))
        if props is not None:
            for border in props.findall(qn("w:pBdr")):
                props.remove(border)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    footer_style = footer.add_run("SocialSync AI   |   ")
    footer_style.font.size = Pt(9)
    page = OxmlElement("w:fldSimple")
    page.set(qn("w:instr"), "PAGE")
    footer._p.append(page)

    document.add_paragraph(TITLES[number], "Title")
    line = document.add_paragraph(f"20 November 2026  |  Source {revision}", "Subtitle")
    line.paragraph_format.space_after = Pt(14)
    if INTRO[number]:
        paragraph = document.add_paragraph(INTRO[number])
        paragraph.paragraph_format.keep_with_next = True
    return document


def table(document, rows, widths=None):
    if not rows:
        return
    count = len(rows[0])
    grid = document.add_table(rows=0, cols=count)
    grid.autofit = False
    if widths is None:
        widths = {2: (2.02, 4.92), 3: (1.65, 2.54, 2.75), 4: (0.58, 1.93, 1.58, 2.85)}.get(count)
    if widths is None:
        widths = (6.94 / count,) * count
    for col, width in zip(grid.columns, widths):
        col.width = Inches(width)
    props = grid._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for name in ("top", "left", "bottom", "right", "insideH", "insideV"):
        item = OxmlElement(f"w:{name}")
        item.set(qn("w:val"), "single")
        item.set(qn("w:sz"), "6")
        item.set(qn("w:color"), "D9D9D9")
        borders.append(item)
    props.append(borders)
    margins = OxmlElement("w:tblCellMar")
    for name, size in (("top", "66"), ("bottom", "66"), ("left", "115"), ("right", "115")):
        item = OxmlElement(f"w:{name}")
        item.set(qn("w:w"), size)
        item.set(qn("w:type"), "dxa")
        margins.append(item)
    props.append(margins)

    for index, row_data in enumerate(rows):
        assert len(row_data) == count
        row = grid.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        if index == 0:
            row._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
        for cell, text, width in zip(row.cells, row_data, widths):
            cell.width = Inches(width)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            fill = OxmlElement("w:shd")
            fill.set(qn("w:fill"), "E4EEF4" if index == 0 else "F8FAFC" if index % 2 == 0 else "FFFFFF")
            cell._tc.get_or_add_tcPr().append(fill)
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(0)
            paragraph.paragraph_format.line_spacing = 1.08
            run = paragraph.add_run(text)
            run.bold = index == 0
            run.font.size = Pt(10 if count <= 3 else 9.5)
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def figure(document, path, alt, width=6.94):
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_after = Pt(3)
    shape = paragraph.add_run().add_picture(str(path), width=Inches(width))
    shape._inline.docPr.set("descr", alt)


def prose(document, source):
    lines = source.splitlines()
    index = 0
    while index < len(lines):
        line = lines[index].strip()
        index += 1
        if not line:
            continue
        if line.startswith("### "):
            document.add_heading(line[4:], level=2)
        elif line.startswith("## "):
            document.add_heading(line[3:], level=1)
        elif line.startswith("| "):
            items = [line]
            while index < len(lines) and lines[index].startswith("| "):
                items.append(lines[index])
                index += 1
            cells = [[cell.strip() for cell in row.strip("|").split("|")]
                     for row in items if not row.startswith("| ---")]
            table(document, cells)
        elif line.startswith("- "):
            document.add_paragraph(line[2:], "List Bullet")
        elif match := re.match(r"^\d+\. (.*)", line):
            document.add_paragraph(line, "Normal")
        else:
            document.add_paragraph(line)


def read_routes():
    server = (ROOT/"backend/server.ts").read_text(encoding="utf-8")
    imports = dict(re.findall(r'import (\w+) from "\./(routes/[^"]+)\.js"', server))
    routes = [("GET", "/", "Inline liveness response", "Public")]
    for prefix, module in re.findall(r'app\.use\("([^"]+)",\s*(\w+)\)', server):
        file = ROOT/"backend"/(imports[module] + ".ts")
        for method, path, values in re.findall(r'(\w+)\(["\']([^"\']+)["\'],\s*(.*?)\);?\n',
                                               file.read_text(encoding="utf-8"), re.S):
            if method not in {"get", "post", "delete", "patch", "put"}:
                continue
            handler = re.search(r"(\w+)\s*\)?\s*;?\s*$", values)
            if handler is None:
                raise ValueError(f"Could not parse handler in {file} for {method} {path}")
            auth = "Clerk + local user" if re.search(r"\bprotect\b", values) else (
                "Clerk session" if re.search(r"\bauthenticateClerk\b", values) else "Public")
            routes.append((method.upper(), prefix + path.removesuffix("/"), handler[1], auth))
    assert ("POST", "/api/auth/link", "linkAccount", "Clerk session") in routes
    assert ("POST", "/api/posts", "schedulePost", "Clerk + local user") in routes
    assert ("PATCH", "/api/posts/drafts/:id", "updateDraft", "Clerk + local user") in routes
    assert ("POST", "/api/posts/:id/destinations/:destinationId/retry", "retryDestination", "Clerk + local user") in routes
    return routes


SCHEMA_SCRIPT = r"""
const files = [
  ["User.ts", "User"], ["Accounts.ts", "Account"], ["Generations.ts", "Generation"],
  ["post.model.ts", "post"], ["Activitylog.ts", "ActivityLog"], ["MediaAsset.ts", "MediaAsset"]
];
const result = [];
for (const [filename, symbol] of files) {
  const model = (await import("./models/" + filename))[symbol];
  const fields = Object.entries(model.schema.paths).map(([name, type]) => ({
    name, type: type.instance, required: Boolean(type.isRequired),
    ref: type.options.ref, unique: type.options.unique,
    sparse: type.options.sparse, select: type.options.select, trim: type.options.trim,
    lowercase: type.options.lowercase, default: type.options.default,
    enum: type.enumValues?.length ? type.enumValues
      : type.getEmbeddedSchemaType?.()?.enumValues,
    itemType: type.getEmbeddedSchemaType?.()?.instance,
  }));
  result.push({ model: model.modelName, collection: model.collection.name, filename, fields,
    indexes: model.schema.indexes() });
}
console.log(JSON.stringify(result));
"""


def read_models():
    # The models only register schemas. No server, config or provider modules are imported.
    runtime_vars = ("PATH", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA")
    clean_env = {name: os.environ[name] for name in runtime_vars if name in os.environ}
    output = subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "--eval", SCHEMA_SCRIPT],
                                     cwd=ROOT/"backend", env=clean_env, encoding="utf-8")
    return json.loads(output)


DESCRIPTION = {
    "_id": "MongoDB document identifier",
    "__v": "Mongoose version key",
    "createdAt": "Creation timestamp",
    "updatedAt": "Last update timestamp",
    "name": "Local display name",
    "email": "Local profile email",
    "password": "Legacy bcrypt hash only",
    "clerkUserId": "Verified identity-provider subject",
    "zernioProfileId": "Provider workspace profile reference",
    "handle": "Platform account identifier for display",
    "zernioAccountId": "Remote account reference for Zernio",
    "avatarUrl": "Provider avatar metadata",
    "accessToken": "Legacy field outside the current sync write path",
    "refreshToken": "Legacy field outside the current sync write path",
    "tokenExpiresAt": "Legacy token expiry metadata",
    "prompt": "Creator's original AI prompt",
    "content": "Generated or user-reviewed caption",
    "mediaUrl": "Hosted media reference",
    "mediaType": "Stored media classification",
    "tone": "Writing tone",
    "platforms": "Selected platforms including accepted legacy aliases",
    "platform": "Social platform",
    "scheduledfor": "Scheduled publication instant",
    "status": "Local lifecycle state",
    "providerPostId": "Zernio post reference",
    "publishedAt": "Local time of provider confirmation",
    "publishError": "User-facing publication outcome",
    "user": "Owner reference",
    "relatedPost": "Optional post reference",
    "actionType": "Workspace event",
    "description": "Human-readable activity message",
    "aiGeneratedText": "Optional schema field reserved for reply content",
}


def model_table(document, model):
    document.add_heading(f'{model["model"]} collection {model["collection"]}', level=2)
    rows = [("Field", "Type", "Meaning and schema options")]
    for field in model["fields"]:
        parts = [DESCRIPTION.get(field["name"], "Stored model field")]
        if field["required"]:
            parts.append("required")
        if "ref" in field:
            parts.append("ref " + field["ref"])
        for key in ("unique", "sparse", "trim", "lowercase"):
            if field.get(key):
                parts.append(key)
        if field.get("select") is False:
            parts.append("excluded by default")
        if "default" in field:
            parts.append("default " + str(field["default"]))
        if field.get("enum"):
            parts.append("allowed " + ", ".join(field["enum"]))
        type_name = field["type"] + (f' of {field["itemType"]}' if field.get("itemType") else "")
        rows.append((field["name"], type_name, ". ".join(parts) + "."))
    table(document, rows, (1.55, 1.12, 4.27))
    if model["indexes"]:
        for keys, options in model["indexes"]:
            summary = ", ".join(f"{name} {order}" for name, order in keys.items())
            qualifier = ", ".join(f"{key} {value}" for key, value in options.items())
            document.add_paragraph(f"Index on {summary}. {qualifier}.")


def dfd_pages(document, section, output, figures):
    prose(document, section)
    pages = (
        ("Context diagram", (output/"DFD_Level_0.png",)),
        ("Identity and social accounts", tuple(figures/f"dfd-{p}.png" for p in ("1.0","2.0"))),
        ("Content generation and scheduling", tuple(figures/f"dfd-{p}.png" for p in ("3.0","4.0"))),
        ("Publication and reporting", tuple(figures/f"dfd-{p}.png" for p in ("5.0","6.0"))),
        ("Hosted media delivery", (figures/"dfd-7.0.png",)),
    )
    for title, files in pages:
        document.add_page_break()
        document.add_heading(title, level=1)
        for file in files:
            figure(document, file, title + ". See the diagram flow register for text descriptions.")
    document.add_heading("Read the flow register", level=2)
    document.add_paragraph("Open DIAGRAM_FLOW_REGISTER.md alongside these figures for each arrow's source, destination, payload, and code location. The context balance table identifies the level one process for each external entity.")


def architecture_pages(document, section, figures):
    document.add_heading("Container views", level=1)
    document.add_paragraph("The browser view follows creator requests, the API, and browser-facing services. The backend view expands the same API and its in-process scheduler.")
    figure(document, figures/"arch-A1.png", "Browser application, its creator, Express API and external browser flows.")
    document.add_page_break()
    document.add_heading("Backend runtime", level=1)
    figure(document, figures/"arch-A2.png", "Express backend with the cron task, MongoDB, and provider interactions.")
    document.add_heading("Social platform handoff", level=2)
    figure(document, figures/"arch-A3.png", "Zernio handles outbound authorization and publishing for the connected social platforms.")
    document.add_paragraph("The browser may land on a platform-owned consent page or a Zernio-hosted selection screen. Zernio handles network delivery. The application sends provider requests and reads their results at the boundary shown above.")
    document.add_page_break()
    prose(document, section)


def interview(document, source):
    content = source.split("\n", 2)[2].strip()
    intro, rest = content.split("\n## ", 1)
    for p in intro.strip().split("\n\n"):
        document.add_paragraph(p)
    sections = re.split(r"\n## ", rest)
    document.add_heading("Topics and question numbers", level=1)
    rows = [("Topic", "Questions")]
    for entry in sections:
        heading, _, body = entry.partition("\n")
        questions = re.findall(r"^### Question (\d+)", body, re.M)
        if questions:
            rows.append((heading, f"{int(questions[0])} to {int(questions[-1])}"))
    table(document, rows, (5.45, 1.49))
    for entry in sections:
        heading, _, body = entry.partition("\n")
        heading_paragraph = document.add_heading(heading, level=1)
        heading_paragraph.paragraph_format.page_break_before = True
        prose(document, body)
    ids = re.findall(r"^### Question (\d+)", source, re.M)
    assert list(map(int, ids)) == list(range(1,101))
    return len(ids)


def package_checks(output):
    for name in FILENAMES:
        path = output/name
        with ZipFile(path) as zipped:
            assert zipped.testzip() is None
            assert "word/document.xml" in zipped.namelist()
            assert "word/styles.xml" in zipped.namelist()
        check = Document(path)
        assert check.paragraphs[0].style.name == "Title"
        assert all(shape._inline.docPr.get("descr") for shape in check.inline_shapes)
    actual = Document(output/FILENAMES[8])
    assert sum(p.text.startswith("Question ") for p in actual.paragraphs) == 100
    for name in ("DFD_Level_0.png", "DFD_Level_1.png", "System_Architecture.png", "Database_ERD.png"):
        with Image.open(output/name) as check:
            check.verify()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--figures", type=Path, required=True)
    options = parser.parse_args()
    output, figures = options.output.resolve(), options.figures.resolve()
    output.mkdir(parents=True, exist_ok=True)
    figures.mkdir(parents=True, exist_ok=True)
    revision = git_revision()
    source = (DOCS/"PROJECT_TECHNICAL_GUIDE.md").read_text(encoding="utf-8")
    sections = {int(number): body for number, body in
                re.findall(r"^## (\d+) [^\n]+\n(.*?)(?=^## \d+ |\Z)", source, flags=re.M|re.S)}
    routes = read_routes()
    models = read_models()
    arrows = make_figures(output, figures, ROOT)
    question_source = (DOCS/"INTERVIEW_QUESTIONS_AND_ANSWERS.md").read_text(encoding="utf-8")
    for number, name in enumerate(FILENAMES):
        document = new_doc(number, revision)
        if number == 3:
            dfd_pages(document, sections[number], output, figures)
        elif number == 4:
            architecture_pages(document, sections[number], figures)
        elif number == 8:
            question_count = interview(document, question_source)
        else:
            if number == 5:
                figure(document, output/"Database_ERD.png", "Logical ownership of accounts, generations, posts and activity by each user. Related post is optional on each activity record.")
            prose(document, sections[number])
            if number == 5:
                document.add_heading("Schema field register", level=1)
                for model in models:
                    model_table(document, model)
            elif number == 6:
                document.add_heading("Route register", level=1)
                table(document, [("Method", "Path", "Handler", "Access"), *routes],
                      (0.68, 2.52, 2.00, 1.74))
        document.save(output/name)
    package_checks(output)
    print(f"Checked {len(FILENAMES)} Word packages, {question_count} questions, "
          f"{len(routes)} mounted routes, {len(models)} model schemas, and {arrows} directed arrows.")


if __name__ == "__main__":
    main()

