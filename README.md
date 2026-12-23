<div align="center">

<img src="./.github/assets/zenmark-logo.svg" alt="ZenMark Logo" width="72" height="72" />

# ZenMark

**Local-first, offline-capable Markdown workspace running entirely in the browser.**

<p>
  <a href="https://github.com/n4itr0-07/ZenMark/actions/workflows/deploy.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/n4itr0-07/ZenMark/deploy.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=Deploy&color=2563EB" alt="Deploy to GitHub Pages" />
  </a>
  <a href="https://github.com/n4itr0-07/ZenMark/actions/workflows/docker.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/n4itr0-07/ZenMark/docker.yml?style=for-the-badge&logo=docker&logoColor=white&label=Docker&color=0EA5E9" alt="Docker Build" />
  </a>
  <a href="https://zenmark.site">
    <img src="https://img.shields.io/badge/Live-zenmark.site-10B981?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Site" />
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=for-the-badge" alt="MIT License" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-06B6D4?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-7-6366F1?style=flat-square&logo=vite&logoColor=white" alt="Vite 7" />
  <img src="https://img.shields.io/badge/Storage-IndexedDB-10B981?style=flat-square" alt="IndexedDB" />
  <img src="https://img.shields.io/badge/Crypto-AES--256--GCM-F59E0B?style=flat-square" alt="AES-256-GCM" />
  <img src="https://img.shields.io/badge/Offline-PWA-EC4899?style=flat-square" alt="PWA Offline" />
</p>

</div>

> [!NOTE]
> All notes, folders, tags, and version snapshots are persisted locally in your browser's IndexedDB (`zenmark-db`). No accounts, backend servers, or telemetry are used.

---

## <img src="./.github/assets/icon-markdown.svg" width="22" height="22" align="absmiddle" /> Capabilities

<table>
  <thead>
    <tr>
      <th>Area</th>
      <th>Implemented Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Flashcards</strong></td>
      <td>Open Flashcards from Home or the sidebar. Create a deck or write one <code>Question :: Answer</code> pair per line in a note. Locked and deleted notes are excluded. Shuffle a deck or study all cards together. Use Space to flip, then swipe or press left for Again and right for Got it. Retry missed cards at the end of each round.</td>
    </tr>
    <tr>
      <td><strong>Personalization</strong></td>
      <td>Use the paintbrush on Home to pick a landscape, customize your greeting or turn off workspace animations. Settings stay in this browser. The device’s reduced motion preference takes priority.</td>
    </tr>
    <tr>
      <td><strong>Task planning</strong></td>
      <td>Set deadlines and high priority in Quick capture or on the task board. Use the pencil to edit a task in its source note. The calendar’s Agenda view shows open tasks by day. In Markdown, use trailing markers like <code>- [ ] Read chapter @due(2027-04-06) @high</code>.</td>
    </tr>
    <tr>
      <td><strong>Search</strong></td>
      <td>Open search with Ctrl+P and bookmark a query to save it in this browser. Combine words, quoted phrases, <code>title:</code>, <code>tag:</code>, <code>is:pinned</code>, <code>is:locked</code>, <code>has:tasks</code>, <code>is:overdue</code>, and edit dates such as <code>after:2026-01-01</code> or <code>before:2027-01-01</code>.</td>
    </tr>
    <tr>
      <td><strong>Focus timer</strong></td>
      <td>Start a timer from Home or the editor status bar. Choose a 25 or 50 minute writing session, a 5 minute break, or a custom duration. The timer survives navigation and reloads in the same tab.</td>
    </tr>
    <tr>
      <td><strong>Home</strong></td>
      <td>Save a Markdown note or a checklist with Quick capture (<kbd>Ctrl</kbd>+<kbd>Enter</kbd>). In Tasks mode each line becomes a task. Choose any calendar date to open or create a daily note, or use <kbd>Alt</kbd>+<kbd>D</kbd> for today. Check off tasks from Home to update the original notes.</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-markdown.svg" width="16" height="16" align="absmiddle" /> <strong>Editor &amp; Rendering</strong></td>
      <td>Edit, scroll-synced Split, and Preview modes with GitHub Flavored Markdown (<code>remark-gfm</code>), KaTeX math (<code>remark-math</code> / <code>rehype-katex</code>), Mermaid diagrams, Prism code highlighting with one-click copy, slash (<code>/</code>) command menu, image paste/drop compression to WebP, 8x8 table picker, Table of Contents panel, and Focus mode.</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-folder.svg" width="16" height="16" align="absmiddle" /> <strong>Organization</strong></td>
      <td>Nested folders with drag-and-drop reordering, pinned notes, color-coded tags and tag filter chips, <code>[[wiki-links]]</code> with a Backlinks drawer, interactive checklist tracking in the sidebar <strong>Checklist</strong> tab and preview pane, and a 30-day auto-purged Trash.</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-storage.svg" width="16" height="16" align="absmiddle" /> <strong>Local Persistence</strong></td>
      <td>IndexedDB v4 stores (<code>notes</code>, <code>folders</code>, <code>history</code>) with automatic version snapshots saved every 5 minutes on edits and a line-by-line diff viewer to restore prior versions.</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-lock.svg" width="16" height="16" align="absmiddle" /> <strong>Note Encryption</strong></td>
      <td>Client-side <code>AES-256-GCM</code> note locking via Web Crypto API (<code>PBKDF2</code> with <code>SHA-256</code>, 100,000 iterations, 16-byte salt, 12-byte IV). Session unlock keeps plaintext in memory only until locked again.</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-share.svg" width="16" height="16" align="absmiddle" /> <strong>Encrypted Sharing</strong></td>
      <td>End-to-end encrypted read-only share links via the PrivateBin v2 API. The Base58 decryption key stays in the URL <code>#fragment</code> and is never transmitted to the server; supports optional secondary password and expiration (<code>5min</code> to <code>1week</code>).</td>
    </tr>
    <tr>
      <td><img src="./.github/assets/icon-layers.svg" width="16" height="16" align="absmiddle" /> <strong>Themes &amp; Portability</strong></td>
      <td>Light (white) and Dark themes (<kbd>Alt</kbd>+<kbd>T</kbd>), 6 structured note templates, import for <code>.md</code> / <code>.txt</code> / JSON backups (with overwrite, duplicate, or skip conflict handling), folder/full JSON export, per-note <code>.md</code> / <code>.txt</code> download, print stylesheet, and installable PWA offline caching.</td>
    </tr>
  </tbody>
</table>

---

## <img src="./.github/assets/icon-layers.svg" width="22" height="22" align="absmiddle" /> Architecture

```mermaid
flowchart LR
    UI["React 19 UI<br/>Sidebar + Editor + Preview"] -->|"300ms Debounced Save"| Crypto{"Note Locked?"}
    Crypto -->|"Yes"| AES["Web Crypto API<br/>PBKDF2 + AES-256-GCM"]
    Crypto -->|"No"| IDB[("IndexedDB (zenmark-db v4)<br/>notes | folders | history")]
    AES --> IDB
    IDB -->|"5 min interval"| Hist["Version Snapshots<br/>Line Diff & Restore"]
    UI -->|"Static Assets"| SW["Service Worker<br/>Workbox Offline Cache"]

    style UI fill:#1D4ED8,stroke:#60A5FA,color:#FFFFFF
    style Crypto fill:#D97706,stroke:#FBBF24,color:#FFFFFF
    style AES fill:#B45309,stroke:#F59E0B,color:#FFFFFF
    style IDB fill:#059669,stroke:#34D399,color:#FFFFFF
    style Hist fill:#7C3AED,stroke:#A78BFA,color:#FFFFFF
    style SW fill:#0891B2,stroke:#22D3EE,color:#FFFFFF
```

### <img src="./.github/assets/icon-share.svg" width="20" height="20" align="absmiddle" /> Zero-Knowledge Share Flow

> [!IMPORTANT]
> Decryption keys live exclusively in the URL `#fragment` (`https://zenmark.site/share?p=<id>#<base58_key>`). Browsers do not send URL fragments to HTTP servers.

```mermaid
sequenceDiagram
    autonumber
    participant Sender as Sender Browser
    participant Server as PrivateBin API
    participant Recipient as Recipient Browser

    Sender->>Sender: Generate 256-bit key + AES-256-GCM encrypt
    opt Optional Password
        Sender->>Sender: Wrap payload with PBKDF2 + AES-256-GCM
    end
    Sender->>Server: POST ciphertext + metadata (expire)
    Server-->>Sender: Return pasteId
    Sender-->>Recipient: Share URL with #Base58Key fragment
    Recipient->>Server: GET /?pasteId
    Server-->>Recipient: Return ciphertext
    Recipient->>Recipient: Decrypt in browser using #fragment key
```

---

## <img src="./.github/assets/icon-keyboard.svg" width="22" height="22" align="absmiddle" /> Keyboard Shortcuts

| Shortcut | Action | Scope |
| :--- | :--- | :--- |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Cmd</kbd>+<kbd>S</kbd> | Force save active note | Global |
| <kbd>Alt</kbd>+<kbd>N</kbd> | Create new blank note | Global |
| <kbd>Alt</kbd>+<kbd>T</kbd> | Toggle Light / Dark theme | Global |
| <kbd>Ctrl</kbd>+<kbd>/</kbd> / <kbd>Cmd</kbd>+<kbd>/</kbd> | Toggle shortcuts modal | Global |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | Bold (`**text**`) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>I</kbd> | Italic (`*text*`) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Link (`[text](url)`) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>`</kbd> | Inline code (`` `code` ``) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>H</kbd> | Heading (`## `) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> | Strikethrough (`~~text~~`) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd> | Blockquote (`> `) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> | Bullet list (`- `) | Markdown Editor |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> | Fenced code block | Markdown Editor |

> [!TIP]
> Type `/` at the start of a line to open the command palette, or type `[[` to autocomplete and link across notes.

---

## <img src="./.github/assets/icon-terminal.svg" width="22" height="22" align="absmiddle" /> Tech Stack

| Layer | Technology |
| :--- | :--- |
| **UI & Build** | React 19, Vite 7, `lucide-react` |
| **Markdown & Diagrams** | `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, `mermaid`, `react-syntax-highlighter` |
| **Storage & Crypto** | IndexedDB (`idb`), Browser Web Crypto API (`AES-GCM`, `PBKDF2`) |
| **Offline PWA** | `vite-plugin-pwa` (Workbox service worker) |
| **Deployment** | GitHub Pages (GitHub Actions), Nginx Docker multi-stage build |

---

## <img src="./.github/assets/icon-container.svg" width="22" height="22" align="absmiddle" /> Local Development &amp; Deployment

### Local (Node.js)

```bash
git clone https://github.com/n4itr0-07/ZenMark.git
cd ZenMark
npm ci
npm run dev
```

Build and lint:

```bash
node --test
npm run lint
npm run build
```

### Docker

```bash
# Build and run container on port 8080
docker build -t zenmark .
docker run -d -p 8080:80 zenmark
```

Or using Docker Compose:

```bash
docker compose up -d --build
```

---

<details>
<summary><strong>Project Structure &amp; Built-in Templates</strong></summary>

### Project Structure

```text
ZenMark/
├── .github/
│   ├── assets/                 # Vector SVG icons used in documentation
│   └── workflows/
│       ├── deploy.yml          # GitHub Pages build & deployment
│       └── docker.yml          # Container image CI workflow
├── public/                     # Static icons, PWA assets, 404 SPA handler
├── src/
│   ├── components/
│   │   ├── AboutPage.jsx       # Feature reference and shortcuts overview
│   │   ├── Editor.jsx          # Editor, preview, TOC, slash/wiki menus, diff modal
│   │   ├── ErrorBoundary.jsx   # React error boundary fallback
│   │   ├── LockModal.jsx       # Password lock/unlock modal
│   │   ├── Mermaid.jsx         # Theme-aware Mermaid diagram renderer
│   │   ├── Modal.jsx           # Base modal dialog with Escape handling
│   │   ├── ShareModal.jsx      # Encrypted link generator modal
│   │   ├── SharedNoteViewer.jsx# Decryption & read-only viewer for /share links
│   │   ├── ShortcutsModal.jsx  # Keyboard shortcuts reference modal
│   │   ├── Sidebar.jsx         # Folder tree, notes, tags, tasks view, trash
│   │   └── WelcomeScreen.jsx   # Home, Quick capture and daily calendar
│   ├── lib/
│   │   ├── crypto.js           # PBKDF2 + AES-256-GCM encryption helpers
│   │   ├── sharing.js          # PrivateBin v2 client + Base58 key encoding
│   │   └── storage.js          # IndexedDB v4 persistence, templates, history
│   ├── styles/
│   │   ├── alerts.css          # GitHub callout styling
│   │   ├── components.css      # Sidebar, editor, modals, custom inputs, toasts
│   │   ├── index.css           # Light/dark tokens, layout, welcome, scrollbars
│   │   ├── markdown.css        # Rendered markdown typography
│   │   └── shared-viewer.css   # Shared note viewer layout
│   ├── App.jsx                 # Application state, routing, shortcuts, toasts
│   └── main.jsx                # React root mount
├── Dockerfile                  # Multi-stage Vite + Nginx build
├── docker-compose.yml          # Local container service definition
├── index.html                  # HTML entry and metadata
├── package.json                # Dependencies and scripts
└── vite.config.js              # Vite + VitePWA configuration
```

### Built-in Note Templates

| Template | Structure Included |
| :--- | :--- |
| **Blank Note** | Minimal title and body starter |
| **Meeting Notes** | Date/time metadata, attendee checklist, agenda, summary, action table |
| **To-Do List** | Prioritized task lists, in-progress and completed sections |
| **Daily Journal** | Morning intentions, notes, accomplishments, learnings, reflection |
| **Project Doc** | Overview, objectives, status table, timeline, team table, requirements |
| **Study Notes** | Key ideas, review checklist, examples, summary and further reading |
| **Code Snippet** | Language metadata, code/usage blocks, parameter table, return notes |

</details>

---

## License

Released under the [MIT License](./LICENSE).
