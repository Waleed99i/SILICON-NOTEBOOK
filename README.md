# Silicon Notebook

**An AI-native engineering workspace for digital hardware engineers, FPGA developers, and ASIC designers.**

![interface](docs/interface.png)

Silicon Notebook is a browser-based IDE built for SystemVerilog/Verilog RTL development. It combines a professional code editor with AI-powered assistance, project management, and a built-in terminal — all accessible from your browser with no installation required.

---

## Features

### 📁 Project Workspace
- Create and manage multiple RTL projects with folder-based file organization
- Upload files: `.v`, `.sv`, `.svh` (SystemVerilog/Verilog), PDF datasheets, and images
- Drag-and-drop file uploads with an intuitive file tree
- Rich file previews: syntax-highlighted code, PDF viewer with page navigation, image viewer with zoom

### ✏️ RTL Code Editor
- **Monaco Editor** (the engine behind VS Code) with full SystemVerilog syntax highlighting
- Multi-tab editing — open multiple files simultaneously
- Features: line numbers, minimap, bracket matching, code folding, autocompletion
- Custom dark theme optimized for hardware engineers

### 🤖 AI Assistant
- **AI Code Actions** — Select any block of code and choose from five actions:
  - **Explain** — Understand unfamiliar logic
  - **Add Comments** — Improve code readability
  - **Generate Documentation** — Create module documentation
  - **Generate Testbench** — Quickly start verification
  - **Suggest Improvements** — Identify optimizations and issues
- **AI Chat** — Project-aware conversational assistant that answers questions using your uploaded files and code context
- Responses rendered with proper markdown and code block formatting

### 💻 Built-in Terminal
- Full xterm.js terminal emulator right in the workspace
- Resizable panel with command history (arrow key navigation)
- Built-in commands: `help`, `clear`, `echo`, `pwd`, `ls`, `cat`, `tree`, `date`, `neofetch`, and more
- Commands are context-aware — `ls` and `cat` operate on your project files

### 🔐 Authentication & Sync
- Optional GitHub OAuth sign-in via Supabase Auth
- **Local-first** — works fully offline without authentication
- Automatic cloud sync for projects when you sign in
- Local projects are migrated to your account on first sign-in

---

## Getting Started

### Prerequisites
- Node.js 20+
- npm

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd silicon-notebook

# Install dependencies
npm install

# Start the development server
npm run dev
```

The app will be available at `http://localhost:5173`.

### Environment Setup (Optional — for AI features & cloud sync)

To use AI features and cloud sync, configure Supabase:

1. Create a Supabase project at [supabase.com](https://supabase.com)
2. Enable GitHub OAuth in your Supabase Auth settings
3. Set up the following Edge Functions:
   - `ai-chat` — handles chat messages with project context
   - `ai-code-action` — handles code actions (explain, comment, document, testbench, improve)
4. Configure your AI provider API key (Fireworks AI) in Supabase secrets

---

## Project Structure

```
src/
├── components/
│   ├── chat/           # AI Chat panel
│   ├── editor/         # Monaco Editor integration
│   ├── layout/         # App shell: TopNav, Sidebar, WorkspaceLayout, RightPanel
│   ├── preview/        # File previews (Code, PDF, Image)
│   ├── terminal/       # xterm.js terminal emulator
│   └── workspace/      # Context menus and workspace utilities
├── hooks/              # Custom React hooks (useAuth)
├── lib/
│   ├── storage/        # Abstracted storage layer (localStorage + Supabase adapters)
│   ├── supabase.ts     # Supabase client initialization
│   └── editorBridge.ts # Bridge between editor and AI actions
├── routes/             # View pages (Home, Editor, Chat, Research, etc.)
├── stores/             # Zustand state stores (projectStore, uiStore)
└── types/              # TypeScript type definitions
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | React 18 + TypeScript |
| **Build Tool** | Vite 7 |
| **Styling** | Tailwind CSS v4 |
| **Code Editor** | Monaco Editor (`@monaco-editor/react`) |
| **Terminal** | xterm.js (`@xterm/xterm`) |
| **State Management** | Zustand |
| **PDF Preview** | react-pdf (`pdfjs-dist`) |
| **Backend** | Supabase (PostgreSQL, Auth, Edge Functions) |
| **AI Provider** | Fireworks AI (configurable) |
| **Icons** | Lucide React + React Icons |

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+` (or Cmd toggle) | Toggle terminal |
| `↑` / `↓` (in terminal) | Navigate command history |
| Click file in tree | Open in editor/preview |

---

## Development

```bash
# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

---

## Deployment

Build the project and serve the `dist/` folder:

```bash
npm run build
```

The build produces static files that can be deployed to any static hosting provider (Netlify, Vercel, Cloudflare Pages, etc.) or served behind a Supabase project.

---

## License

MIT