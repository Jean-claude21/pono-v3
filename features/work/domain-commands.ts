/** What Pono reads in the commands an agent asks to run: does one of them fetch from outside? */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0']);

/** Every text of a tool call, as written (not its JSON form, where a `\\n` typed in a command looks like a new line). */
function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  // What the agent says of its command is not run: « check the pages with curl » fetches nothing.
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, text]) =>
      key === 'description' ? [] : textsOf(text),
    );
  return [];
}

/**
 * A command's shell text without the bodies of here-documents (what is written into a file is not
 * run; E8: a server written with `cat > server.js <<'E'` held `http://x`) and with its continued
 * lines joined.
 */
function shellText(text: string): string {
  return text
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2[ \t]*(?=\n|$)/g, '<<$2$3')
    .replace(/\\\n/g, ' ');
}

/** Options of curl and wget whose next word is a value (a file, a header, data), not an address. */
const VALUE_OPTIONS = new Set([
  '-o',
  '--output',
  '-O',
  '--output-document',
  '-w',
  '--write-out',
  '-d',
  '--data',
  '--data-raw',
  '--data-binary',
  '-H',
  '--header',
  '-A',
  '--user-agent',
  '-e',
  '--referer',
  '-u',
  '--user',
  '-b',
  '--cookie',
  '-c',
  '--cookie-jar',
  '-F',
  '--form',
  '-X',
  '--request',
  '-T',
  '--upload-file',
  '-m',
  '--max-time',
  '--connect-timeout',
  '-P',
  '--directory-prefix',
  '-a',
  '--append-output',
]);
/** Words that name a file, not a host (`out.html`, `style.css`). */
const FILE_ENDING =
  /\.(html?|css|m?js|json|svg|png|jpe?g|webp|gif|txt|log|xml|md|ya?ml|sh|tar|gz|zip)$/i;

/** The hosts a download command names: `http(s)://host`, or a bare `host[:port][/path]`. */
function hostsOf(part: string): string[] {
  // Words as the shell reads them: a quoted value with spaces stays one word.
  const words = (part.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) =>
    w.replace(/^["']|["']$/g, ''),
  );
  const hosts: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    if (VALUE_OPTIONS.has(word)) {
      i++;
      continue;
    }
    if (word.startsWith('-')) continue;
    // An address made by another command is not known: it counts as outside.
    if (word.includes(MADE) && !/^https?:\/\/[^\s"'\\/:?#]+[/:?#]/i.test(word)) {
      hosts.push(MADE);
      continue;
    }
    const url = /^https?:\/\/([^\s"'\\/:?#]+)/i.exec(word);
    if (url) {
      hosts.push(url[1]!.toLowerCase());
      continue;
    }
    const bare = /^([a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::\d+)?(?:[/?$].*)?$/i.exec(word);
    if (!bare) continue;
    const host = bare[1]!.toLowerCase();
    if (LOCAL_HOSTS.has(host)) hosts.push(host);
    else if (host.includes('.') && !FILE_ENDING.test(host)) hosts.push(host);
  }
  return hosts;
}

/** Stands in a command for what `$(…)` or backquotes will write there. */
const MADE = '\u0001';
const FETCHES = /\b(curl|wget)\b/;

/**
 * The commands of a shell text, each alone: cut on new lines, `;`, `&&`, `||` and `|` outside
 * quotes only. A command inside `$(…)` or backquotes is read on its own, and so is a quoted text
 * that names curl or wget (`sh -c "curl …"`). Null when the quotes do not close.
 */
function commandsIn(text: string): string[] | null {
  const found: string[] = [];
  let command = '';
  let quote: '"' | "'" | null = null;
  let quoted = '';
  const inner = (body: string): boolean => {
    const parts = commandsIn(body);
    if (parts) found.push(...parts);
    return parts !== null;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\\' && quote !== "'") {
      const pair = text.slice(i, i + 2);
      command += pair;
      if (quote) quoted += pair;
      i++;
      continue;
    }
    if (quote !== "'" && (c === '`' || (c === '$' && text[i + 1] === '('))) {
      const end = c === '`' ? text.indexOf('`', i + 1) : closing(text, i + 2);
      if (end < 0 || !inner(text.slice(c === '`' ? i + 1 : i + 2, end))) return null;
      command += MADE;
      i = end;
      continue;
    }
    if (quote) {
      command += c;
      if (c !== quote) {
        quoted += c;
        continue;
      }
      if (FETCHES.test(quoted) && !inner(quoted)) return null;
      quote = null;
      quoted = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    const cut = c === '\n' || c === ';' || c === '|' || (c === '&' && text[i + 1] === '&');
    if (cut) {
      found.push(command);
      command = '';
    } else command += c;
  }
  if (quote) return null;
  return [...found, command];
}

/** Where the `)` of a `$(` is, quotes and nested parentheses skipped; -1 without one. */
function closing(text: string, from: number): number {
  let depth = 1;
  let quote = '';
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\\' && quote !== "'") i++;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * A download command reaches outside unless every address it names is this machine. Each command is
 * read alone, so an address elsewhere in the text does not count. A command that names no address it
 * can read counts as outside: strict on purpose.
 */
export function fetchesOutside(toolCall: unknown): boolean {
  return textsOf(toolCall)
    .flatMap((text) => {
      const shell = shellText(text);
      return commandsIn(shell) ?? shell.split(/\n|;|&&|\|\||\|/);
    })
    .map((part) => /\b(curl|wget)\b(.*)$/s.exec(part)?.[2])
    .filter((args): args is string => args !== undefined)
    .some((args) => {
      const hosts = hostsOf(args);
      return hosts.length === 0 || hosts.some((host) => !LOCAL_HOSTS.has(host));
    });
}
