# SocialSync AI Project and Resume Notes

SocialSync AI is a TypeScript full-stack workspace for AI-assisted social content creation and scheduled publishing. The core project includes Clerk authentication, social account connection through Zernio, Gemini text, optional Pollinations images stored in Cloudinary, and persistent MongoDB scheduling and activity data.

## Resume description

Built a React and TypeScript workspace with Clerk authentication, AI-assisted post generation, connected social accounts, media uploads, and scheduled publishing through a Node.js and Express API.

Example bullets to adapt to your own contribution:

- Integrated Clerk session verification with MongoDB ownership checks and session-scoped frontend data caching.
- Built a post generation pipeline using Gemini for captions, Pollinations for optional images, and Cloudinary for persistent hosted media.
- Implemented an in-process cron scheduler that checks due MongoDB posts and reconciles Zernio publication status with visible queue and dashboard feedback.

Technology stack: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios, Clerk, Node.js, Express, MongoDB, Mongoose, Gemini, Pollinations, Cloudinary, Multer, Zernio, node-cron.

## Long project description

A creator signs in through Clerk and resolves an application user in MongoDB. The Accounts page starts Zernio's authorization flow and synchronizes verified account metadata when the browser returns. The creator can write a post manually or ask Gemini for a caption with a selected tone. When an image is requested, the backend sends a complementary prompt to Pollinations, checks the returned image bytes, then uploads them to Cloudinary and saves its URL. A generated caption remains editable and separate from scheduled posts.

The Scheduler saves the selected content, target platforms, future timestamp, and optional media. An in-process cron task finds due posts, verifies the destinations remain connected, and submits them through Zernio. Provider-accepted pending jobs are polled by ID. Confirmed or failed results are written back to MongoDB and shown in the queue. The dashboard reads the user's stored counts and recent activity.

Discuss the implemented behavior and its operational limits in an interview. Billing is a plan preview. Social engagement analytics, team administration, automatic replies, and distributed job processing are future work. Use dated test evidence when describing validation, and distinguish a mocked publication result from live social delivery.

See the [technical guide](PROJECT_TECHNICAL_GUIDE.md), [system diagrams and Word documents](README.md), and [interview question bank](INTERVIEW_QUESTIONS_AND_ANSWERS.md).
