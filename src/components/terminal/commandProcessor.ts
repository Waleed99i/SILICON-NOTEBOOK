import type { Folder, ProjectFile } from '../../types';

/* ─── Types ─── */

export interface CommandContext {
  projectName: string | null;
  projectFolders: Folder[];
  projectFiles: ProjectFile[];
}

export interface CommandResult {
  output: string;
  exitCode: number;
}

/* ─── Parsing ─── */

export interface ParsedCommand {
  name: string;
  args: string[];
}

export function parseLine(line: string): ParsedCommand | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const parts: string[] = [];
  let current = '';
  let inQuote = false;
  let quoteChar = '';

  for (const ch of trimmed) {
    if (inQuote) {
      if (ch === quoteChar) {
        inQuote = false;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      inQuote = true;
      quoteChar = ch;
    } else if (ch === ' ') {
      if (current) {
        parts.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);

  if (parts.length === 0) return null;

  return {
    name: parts[0].toLowerCase(),
    args: parts.slice(1),
  };
}

/* ─── Built-in Commands ─── */

const COMMANDS: Record<
  string,
  (args: string[], ctx: CommandContext) => CommandResult
> = {
  help: () => ({
    exitCode: 0,
    output: [
      '',
      `${'\x1b[1;33m'}Available Commands${'\x1b[0m'}`,
      `${'\x1b[1;36m'}  help${'\x1b[0m'}         Show this help message`,
      `${'\x1b[1;36m'}  clear / cls${'\x1b[0m'}   Clear the terminal screen`,
      `${'\x1b[1;36m'}  echo${'\x1b[0m'}          Print text to the terminal`,
      `${'\x1b[1;36m'}  pwd${'\x1b[0m'}           Print working project`,
      `${'\x1b[1;36m'}  ls${'\x1b[0m'}            List project files and folders`,
      `${'\x1b[1;36m'}  cat${'\x1b[0m'}           Display file contents`,
      `${'\x1b[1;36m'}  tree${'\x1b[0m'}          Display project file tree`,
      `${'\x1b[1;36m'}  date${'\x1b[0m'}          Show current date and time`,
      `${'\x1b[1;36m'}  whoami${'\x1b[0m'}        Show current user`,
      `${'\x1b[1;36m'}  uptime${'\x1b[0m'}        Show how long the session has been active`,
      `${'\x1b[1;36m'}  uname${'\x1b[0m'}         Print system information`,
      `${'\x1b[1;36m'}  neofetch${'\x1b[0m'}      Display system info`,
      `${'\x1b[1;36m'}  history${'\x1b[0m'}       Show command history (recalled inline)`,
      '',
      `${'\x1b[90m'}Tip: Use ↑/↓ arrow keys to navigate command history.${'\x1b[0m'}`,
      `${'\x1b[90m'}Tab completion is coming soon.${'\x1b[0m'}`,
      '',
    ].join('\n'),
  }),

  clear: () => ({
    exitCode: 0,
    output: '\x1b[2J\x1b[3J\x1b[H',
  }),

  cls: (_args, ctx) => COMMANDS.clear([], ctx),

  echo: (args) => ({
    exitCode: 0,
    output: args.join(' ') + '\n',
  }),

  pwd: (_args, ctx) => ({
    exitCode: 0,
    output: ctx.projectName
      ? `/projects/${ctx.projectName}\n`
      : `${'\x1b[33m'}No active project — open or create one from the sidebar.${'\x1b[0m'}\n`,
  }),

  ls: (args, ctx) => {
    const showAll = args.includes('-a') || args.includes('--all');
    const long = args.includes('-l') || args.includes('--long');

    if (!ctx.projectName) {
      return {
        exitCode: 0,
        output: `${'\x1b[33m'}No active project. Open or create a project to browse its files.${'\x1b[0m'}\n`,
      };
    }

    const lines: string[] = [];

    // Folders
    for (const folder of ctx.projectFolders) {
      if (!showAll && folder.name.startsWith('.')) continue;
      const prefix = long ? `drwxr-xr-x  ${'\x1b[1;34m'}` : '';
      const suffix = long ? `${'\x1b[0m'}` : `${'\x1b[1;34m'}`;
      lines.push(`${prefix}${folder.name}/${suffix}`);
    }

    // Files
    for (const file of ctx.projectFiles) {
      if (!showAll && file.name.startsWith('.')) continue;
      const icon = getFileIcon(file.name);
      if (long) {
        const size = file.content?.length ?? 0;
        lines.push(`-rw-r--r--  ${String(size).padStart(6)}  ${icon}${file.name}`);
      } else {
        lines.push(`${icon}${file.name}`);
      }
    }

    if (lines.length === 0) {
      lines.push(`${'\x1b[90m'}(empty project)${'\x1b[0m'}`);
    }

    return { exitCode: 0, output: lines.join('\n') + '\n' };
  },

  cat: (args, ctx) => {
    if (args.length === 0) {
      return { exitCode: 1, output: 'cat: missing operand\n' };
    }

    const fileName = args[0];
    const file = ctx.projectFiles.find((f) => f.name === fileName);

    if (!file) {
      return {
        exitCode: 1,
        output: `cat: ${fileName}: No such file in the active project\n`,
      };
    }

    const content = file.content ?? '';
    return {
      exitCode: 0,
      output: content || `${'\x1b[90m'}(empty file)${'\x1b[0m'}\n`,
    };
  },

  tree: (_args, ctx) => {
    if (!ctx.projectName) {
      return {
        exitCode: 0,
        output: `${'\x1b[33m'}No active project.${'\x1b[0m'}\n`,
      };
    }

    const lines: string[] = [];
    lines.push(`${ctx.projectName}/`);

    // Build folder → children map
    const folderChildren = new Map<string | null, Folder[]>();
    const folderFiles = new Map<string, ProjectFile[]>();

    for (const f of ctx.projectFolders) {
      const parent = f.parentId ?? '__root__';
      if (!folderChildren.has(parent)) folderChildren.set(parent, []);
      folderChildren.get(parent)!.push(f);
    }

    // Root-level files
    for (const f of ctx.projectFiles) {
      const parent = f.folderId ?? '__root__';
      if (!folderFiles.has(parent)) folderFiles.set(parent, []);
      folderFiles.get(parent)!.push(f);
    }

    const rootFolders = folderChildren.get('__root__') ?? [];
    const rootFiles = folderFiles.get('__root__') ?? [];

    if (rootFolders.length === 0 && rootFiles.length === 0) {
      lines.push(`  ${'\x1b[90m'}└── (empty)${'\x1b[0m'}`);
    } else {
      printTreeChildren(lines, '', rootFolders, rootFiles, folderChildren, folderFiles);
    }

    return { exitCode: 0, output: lines.join('\n') + '\n' };
  },

  date: () => ({
    exitCode: 0,
    output: new Date().toString() + '\n',
  }),

  whoami: () => ({
    exitCode: 0,
    output: 'developer\n',
  }),

  uptime: () => {
    const ms = Date.now() - (globalThis.__TERMINAL_START__ ?? Date.now());
    globalThis.__TERMINAL_START__ ??= Date.now();
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return {
      exitCode: 0,
      output: `up ${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}\n`,
    };
  },

  uname: () => ({
    exitCode: 0,
    output: 'Silicon Notebook 1.0.0 (browser)\n',
  }),

  neofetch: (_args, ctx) => {
    const osInfo = [
      `${'\x1b[1;36m'}          ████████████${'\x1b[0m'}         ${'\x1b[1;33m'}Silicon Notebook${'\x1b[0m'}`,
      `${'\x1b[1;36m'}        ████████████████${'\x1b[0m'}       ${'\x1b[90m'}OS:${'\x1b[0m'} Browser (WebAssembly-ready)`,
      `${'\x1b[1;36m'}       ██████████████████${'\x1b[0m'}      ${'\x1b[90m'}Host:${'\x1b[0m'} ${navigator.userAgent.split('/')[0] ?? 'Unknown'}`,
      `${'\x1b[1;36m'}       ██████████████████${'\x1b[0m'}      ${'\x1b[90m'}Project:${'\x1b[0m'} ${ctx.projectName ?? '(none)'}`,
      `${'\x1b[1;36m'}       ██████████████████${'\x1b[0m'}      ${'\x1b[90m'}Files:${'\x1b[0m'} ${ctx.projectFiles.length}`,
      `${'\x1b[1;36m'}       ██████████████████${'\x1b[0m'}      ${'\x1b[90m'}Folders:${'\x1b[0m'} ${ctx.projectFolders.length}`,
      `${'\x1b[1;36m'}        ████████████████${'\x1b[0m'}       ${'\x1b[90m'}Shell:${'\x1b[0m'} xterm.js`,
      `${'\x1b[1;36m'}          ████████████${'\x1b[0m'}         ${'\x1b[90m'}Engine:${'\x1b[0m'} SystemVerilog IDE`,
      '',
    ];
    return { exitCode: 0, output: osInfo.join('\n') };
  },

  history: () => ({
    exitCode: 0,
    output: `${'\x1b[90m'}Use ↑/↓ arrow keys to navigate command history.${'\x1b[0m'}\n`,
  }),
};

/* ─── Execution ─── */

export function executeCommand(
  name: string,
  args: string[],
  ctx: CommandContext,
): CommandResult {
  if (COMMANDS[name]) {
    return COMMANDS[name](args, ctx);
  }
  return {
    exitCode: 127,
    output: `${name}: command not found. Type \x1b[33mhelp\x1b[0m for available commands.\n`,
  };
}

/* ─── Helpers ─── */

function getFileIcon(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  const icons: Record<string, string> = {
    sv: '\x1b[1;35m◇\x1b[0m ',
    v: '\x1b[1;35m◇\x1b[0m ',
    svh: '\x1b[1;35m◇\x1b[0m ',
    vh: '\x1b[1;35m◇\x1b[0m ',
    json: '\x1b[1;33m{}\x1b[0m ',
    md: '\x1b[34m📝\x1b[0m ',
    pdf: '\x1b[31m⬡\x1b[0m ',
    png: '\x1b[35m▣\x1b[0m ',
    jpg: '\x1b[35m▣\x1b[0m ',
    jpeg: '\x1b[35m▣\x1b[0m ',
    gif: '\x1b[35m▣\x1b[0m ',
    svg: '\x1b[36m◈\x1b[0m ',
    tcl: '\x1b[32m▶\x1b[0m ',
    py: '\x1b[34m▶\x1b[0m ',
    js: '\x1b[33m◉\x1b[0m ',
    ts: '\x1b[34m◉\x1b[0m ',
    yaml: '\x1b[36m≡\x1b[0m ',
    yml: '\x1b[36m≡\x1b[0m ',
    toml: '\x1b[31m≡\x1b[0m ',
  };
  return icons[ext ?? ''] ?? '\x1b[90m·\x1b[0m ';
}

function printTreeChildren(
  lines: string[],
  prefix: string,
  folders: Folder[],
  files: ProjectFile[],
  folderChildren: Map<string, Folder[]>,
  folderFiles: Map<string, ProjectFile[]>,
): void {
  const items: Array<{ type: 'folder'; item: Folder } | { type: 'file'; item: ProjectFile }> = [
    ...folders.map((f) => ({ type: 'folder' as const, item: f })),
    ...files.map((f) => ({ type: 'file' as const, item: f })),
  ];

  for (let i = 0; i < items.length; i++) {
    const isLast = i === items.length - 1;
    const connector = isLast ? '└── ' : '├── ';

    if (items[i].type === 'folder') {
      const folder = items[i].item;
      lines.push(`${prefix}${connector}${'\x1b[1;34m'}${folder.name}/${'\x1b[0m'}`);

      const childFolders = folderChildren.get(folder.id) ?? [];
      const childFiles = folderFiles.get(folder.id) ?? [];
      const childPrefix = prefix + (isLast ? '    ' : '│   ');

      printTreeChildren(lines, childPrefix, childFolders, childFiles, folderChildren, folderFiles);
    } else {
      const file = items[i].item;
      const icon = getFileIcon(file.name);
      lines.push(`${prefix}${connector}${icon}${file.name}`);
    }
  }
}

/* ─── Types for global terminal state ─── */

declare global {
  // eslint-disable-next-line no-var
  var __TERMINAL_START__: number | undefined;
}