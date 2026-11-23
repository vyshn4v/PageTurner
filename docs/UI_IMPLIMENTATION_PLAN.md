# UI Implementation Plan: Private Document Assistant

> **Documentation Navigation:**
> - 📘 [Implementation Plan](IMPLIMENTATION_PLAN.md)
> - 📙 [Development Practice Guide](DEVELOEPMENT_PRACTICE.md)
> - 🎨 [Interactive UI Prototype](design/index.html)
> - 📋 [Project Root & Rules](../AGENTS.md)

## 1. Where the design lives
 
**The actual UI design is in the [`design/`](design/) folder inside `docs/`.** It is the source of truth for how the app looks and behaves.
 
Open [`design/index.html`](design/index.html) (inside `docs/design/`) in a browser to see every screen and state. If this plan and the design disagree, the design wins.
 
The design file uses fake data and simulated timers. Build the real screens to look and behave the same.
 
The design includes sign in, register, email verification and forgot password.
 
## 2. Colors
 
| Name | Value | Where it is used |
| :--- | :--- | :--- |
| Navy | `#07072b` | Sidebar background |
| Navy active | `#1d1f44` | Selected sidebar item |
| Navy text | `#c4c6dc` | Sidebar text and icons |
| Blue | `#0a14f0` | Primary buttons, focus outline, progress bar, active page number |
| Blue soft | `#e8e9ff` | Drag-over highlight, uploading strip |
| Page background | `#f4f5f8` | Behind all content |
| White | `#ffffff` | Top bar, cards, chat panel |
| Light grey header | `#f9fafc` | Table-style headers, pagination bar, chat message area |
| Border | `#e6e8ee` | Card, input and divider lines |
| Text | `#14162b` | Main text |
| Muted text | `#6b7089` | File size, type, hints |
 
**Status colors** (the strip at the bottom of each document card):
 
| Status | Text | Background | Icon |
| :--- | :--- | :--- | :--- |
| Uploading | `#0a14f0` | `#e8e9ff` | Up arrow |
| Processing | `#9a6200` | `#fdf1d9` | Dots |
| Completed | `#12905f` | `#ecfbf2` | Check |
| Failed | `#d92d20` | `#fff0ef` | Exclamation |
 
**File icon colors:** PDF red `#ff1f0d`, Word blue `#2b6cf0`, TXT grey `#6b7089`.
 
**Destructive and retry button:** red `#ef4136` with white text.
 
The look is the same as the reference screenshot: dark navy sidebar, white content, one strong blue accent. Red, amber and green are used only for status.
 
## 3. Typography and shape
 
- **Font:** Plus Jakarta Sans, weights 400, 500, 600, 700.
- **Sizes:** page title 20px bold, card file name 15px semi-bold, body 13 to 14px, small text 11 to 12px.
- **Corners:** cards 12px, buttons and inputs 8px, status pills fully round.
- **Shadows:** cards have a very light shadow that gets slightly stronger on hover. The chat panel has a soft shadow on its left edge.
- **Motion:** only on user actions. The chat panel slides in from the right in about 0.28 seconds, and the progress bar grows smoothly. Motion is turned off for people who prefer reduced motion.
## 4. Layout
 
- **Sidebar:** 240px wide, dark navy, full height. Two items, Documents and Profile. The signed-in username and email sit at the bottom. Below 760px it shrinks to 64px and shows icons only.
- **Top bar:** 64px tall, white. Search box on the left (filters documents), avatar on the right.
- **Content area:** light grey background, content centered with a maximum width of 1000px.
- **Chat panel:** 400px wide by default, and 400px is the smallest it can be. The user can drag its left edge to make it wider, up to 80px short of the full screen width. It slides over the right side of the screen.
- **File preview window:** centered, up to 900 x 720px, on a dark overlay.
## 5. Screens
 
### Documents page
1. Title "Documents" with a short line below it.
2. Upload box with a dashed border. Upload button, drag and drop, and the line "PDF, DOCX or TXT, up to 5 MB".
3. List of document cards, 5 per page.
4. Pagination bar at the bottom: "Showing 1–5 of 12", previous and next arrows, and page numbers.
### Document card
File icon on the left, then the file name, then size and file type with a small dot between them. Action buttons sit on the right. A colored status strip runs across the bottom.
 
| Status | Strip text | Buttons | Clickable |
| :--- | :--- | :--- | :--- |
| Uploading | "Uploading 42%" with a progress bar | Cancel | No |
| Processing | "Processing document content. You can keep using the app." | None (or Delete if > 2 min) | No |
| Completed | "Ready. Click to ask questions." | View file, Delete | Yes, opens chat |
| Failed | "Processing stopped. Please retry or delete this document." | Retry, Delete | No |
| Delayed (> 2 min) | Same status strip text | Delete (Only) | No |
 
### Chat panel
- Slides in from the right when a completed card is clicked.
- **Resizable width:** 400px is the minimum. A thin handle sits on the left edge of the panel and turns blue on hover. Drag it left to make the chat wider, up to 80px short of the full screen. Double-click the handle or press Home to go back to 400px. With the handle focused, the left and right arrow keys change the width by 40px. The chosen width is remembered the next time the chat opens.
- Header has the document name, a short line "Answers come from this document only", and a **× close icon at the top right**.
- Messages: your messages are blue and on the right, answers are white with a border and on the left. Answers show a source line in small grey text.
- Input box and Send button at the bottom.
- Closes with the × icon, the Esc key, or a click on the dark area outside.
### File preview window
PDF shows inside the window. TXT shows as plain text. Word files show a message that they can't be previewed, with a download link. Closes with ×, Esc, or a click outside.
 
### Sign in, register, verify and forgot password
The app opens on a full-screen sign-in page. After signing in, the user lands on Documents. A **Sign out** button is at the bottom of the sidebar and on the Profile page, and it returns to the sign-in page.
 
**Layout:** two halves. The left half is dark navy with the logo, the line "Ask questions about your own documents." and one short sentence about privacy. The right half is white with a centered form, 380px wide. On screens under 900px the navy half is hidden and only the form shows.
 
**Sign in**
- Email and password fields, then a full-width blue Sign in button.
- A divider with "or", then two white buttons: **Continue with Google** and **Use demo account** (signs in as the seeded demo user).
- A "Forgot password?" link under the password field.
- "New here? Create an account" link at the bottom.
- Errors show in red under the button: "Enter a valid email address." or "Enter your password."
**Create account**
- Username (at least 3 characters), email, password (at least 8 characters, with a hint under the field) and confirm password.
- Errors show in red under the button, for example "Passwords don't match."
- "Already have an account? Sign in" link at the bottom.
**Check your email**
- This screen only appears right after Create account. It says the 6-digit code was sent to the user's email address.
- One centered code box with large spaced digits, then a Verify email button.
- A countdown "Code expires in 5:00" matches the 5-minute limit. When it reaches zero it says "Code expired." and verifying shows "This code has expired. Send a new one."
- "Send a new code" restarts the countdown and shows a green message. A Back link returns to Create account.
- A correct code signs the user in. The Profile page then shows the email and username they registered with.
**Reset your password**
- Opened from the "Forgot password?" link. One email field and a Send reset code button, with a Back to sign in link.
- An invalid email shows "Enter a valid email address."
**Choose a new password**
- Shown after the reset code is sent. It says the code was sent to the user's email.
- Fields: 6-digit code (same large spaced box as the verify screen), new password (at least 8 characters) and confirm new password.
- A countdown "Code expires in 15:00" matches the 15-minute limit, with a "Send a new code" link and a Back link.
- A correct reset returns to Sign in with a green message: "Password updated. Sign in with your new password."
- A reset code works only once.
### Profile page
Two cards. **Account:** email (read-only, greyed) and username (editable). **Change password:** current password, new password (at least 8 characters), confirm password, and an Update password button. Errors show in red below the button, success in green. A Sign out button sits in the Account card header.
 
### Messages
Short messages appear at the bottom center of the screen for 4 seconds. Red for errors, green for success, navy for information.
 
## 6. Upload behavior
 
- Allowed types: PDF, DOCX, TXT. Size must be under 5 MB.
- Only one document can be uploading or processing at a time. A second upload shows: "Another document is currently being processed. Please wait for it to complete."
- A new upload appears at the top of the list and clears the search box.
- Chat, search and profile keep working while a document processes.
## 7. Done when
 
- Every screen matches [`design/index.html`](design/index.html) at desktop and mobile widths.
- Every card status in section 5 can be reached and looks right.
- Sign in, create account, verify and reset password all show the right errors, and a successful sign in lands on Documents.
- The chat opens only from a completed document and closes with ×, Esc, or a click outside.
- All controls work with the keyboard and show a visible focus outline.

---

## 8. Component-Level CSS Architecture & Separation Standard

To guarantee maintainability, eliminate dead styles, and enable fine-grained CSS bundle splitting, the project enforces a strict **1-to-1 Component-to-CSS Separation Standard**:

### 8.1 Core Principles
1. **Dedicated CSS File Per Component:** Every `.tsx` component file must have a matching `.css` file in the same directory (e.g. `Button.tsx` ➔ `Button.css`, `DocumentsPage.tsx` ➔ `DocumentsPage.css`).
2. **Direct Component Imports:** The component imports its own CSS stylesheet directly at the top of the file (e.g., `import './Button.css';`).
3. **No Monolithic Stylesheets:** Do not place disparate component styles in a shared file or `global.css`.
4. **Zero Static Inline Styles:** Never use static `style={{ ... }}` objects. All static properties, hover states, transitions, media queries, and flexbox/grid layouts must live in the component CSS file. Inline styles are permitted solely for dynamic runtime computations (such as progress bar percentages `style={{ width: `${progress}%` }}` or dynamic chat panel drag width).
5. **Role of `global.css`:** Confined strictly to `:root` CSS variables (colors, typography tokens, shadow definitions), base HTML element resets, and keyframe animations.

### 8.2 File Organization

```
libs/ui-components/src/
├── Badge.tsx           ──► Badge.css
├── Button.tsx          ──► Button.css
├── Card.tsx            ──► Card.css
├── Input.tsx           ──► Input.css
├── Modal.tsx           ──► Modal.css
├── PageLoader.tsx      ──► PageLoader.css
└── ProgressBar.tsx     ──► ProgressBar.css

apps/frontend/src/
├── App.tsx             ──► App.css (Sidebar, navigation, user info, signout button, layout shell)
├── styles/global.css   ──► (Design tokens, resets, variables ONLY)
└── features/
    ├── auth/
    │   └── AuthLayout.tsx       ──► AuthLayout.css
    ├── chat/
    │   └── ChatDrawer.tsx       ──► ChatDrawer.css
    ├── documents/
    │   ├── DocumentsPage.tsx    ──► DocumentsPage.css
    │   └── FilePreviewModal.tsx ──► FilePreviewModal.css
    └── profile/
        └── ProfilePage.tsx      ──► ProfilePage.css
```

### 8.3 Performance & Bundling
Because Vite tracks CSS imports per module, route-based code splitting (`React.lazy`) automatically results in **route-based CSS chunking**:
- When a user lands on `/profile`, Vite loads `ProfilePage-[hash].css` and does not download document or chat styles.
- When `/documents` is loaded, Vite fetches `DocumentsPage-[hash].css` and defers `ChatDrawer-[hash].css` until the drawer is opened.

### 8.4 Mobile-First Responsive Design Standard
- **Mobile-First Baseline:** Base CSS always styles the mobile experience (single column, touch targets >= 44px, full width modals and drawers, compact 64px icon sidebar, dynamic `100dvh` viewport height).
- **Progressive `min-width` Breakpoints:** All responsive adaptations use progressive `min-width` queries:
  - `@media (min-width: 641px)`: Tablet adjustments, dual-column headers, expanded pagers, resizable drawer with drag handle.
  - `@media (min-width: 761px)`: Full 240px expanded sidebar with labels and user profile, dual-column profile cards, desktop modal dimensions.
  - `@media (min-width: 901px)`: Split-screen authentication layout with navy brand showcase.
- **Zero Desktop-Down Overrides:** Zero `@media (max-width: ...)` queries across all component stylesheets.

 