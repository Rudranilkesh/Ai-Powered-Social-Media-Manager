# SocialSync AI Documentation

The [current system design snapshot](current/system-design/README.md) includes the single-picture architecture, Level 0 and Level 1 DFDs, the MongoDB ER diagram, and the SDLC diagram.

The [posting workflow guide](POSTING_WORKFLOW.md) covers drafts, reusable media, account-specific captions, calendar scheduling, and destination results.

The revised implementation documentation is in [current](current/). It follows the current Clerk, Gemini, Pollinations, Cloudinary, Zernio, Express, and MongoDB code.

| Document | Use |
| --- | --- |
| [Documentation index](current/00_Documentation_Index.docx) | Start here for the reading order |
| [Product requirements](current/01_PRD.docx) | Current scope and acceptance criteria |
| [Project overview](current/02_Project_Overview.docx) | Product explanation and technology map |
| [Data flow diagrams](current/03_Data_Flow_Diagrams.docx) | Context and level one diagrams with numbered arrows |
| [System architecture](current/04_System_Architecture.docx) | Browser and backend boundaries, persistence, and integrations |
| [Database design](current/05_Database_Design.docx) | Actual model fields, indexes, and relationships |
| [Module documentation](current/06_Module_Documentation.docx) | Page responsibilities and mounted API routes |
| [Development work plan](current/07_Development_Work_Plan.docx) | Completed scope and work that remains |
| [Interview guide](current/08_Interview_Questions_and_Answers.docx) | 100 project-specific questions with answers and code references |

The [diagram flow register](current/DIAGRAM_FLOW_REGISTER.md) lists every data arrow's source, destination, label, and code evidence. It also maps the context-level flows to the level one processes. Standalone drawings are available in the same folder. The consolidated [technical guide](PROJECT_TECHNICAL_GUIDE.md) and [interview question bank](INTERVIEW_QUESTIONS_AND_ANSWERS.md) provide searchable source text.

The older numbered Word documents and PNGs in this folder are preserved as the pre-development proposal. Use the versions in `current/` for the implemented project. The [Clerk auth guide](CLERK_AUTHENTICATION.md), [integration notes](FRONTEND_BACKEND_INTEGRATION.md), and [login resilience review](LOGIN_RESILIENCE_REVIEW.md) provide additional setup and dated evidence.
