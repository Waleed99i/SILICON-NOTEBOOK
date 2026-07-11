/**
 * Simplified Verilog/SystemVerilog parser.
 * Handles common constructs used in teaching and basic digital design.
 * Not a full IEEE 1364-2001 parser — focuses on synthesizable subset
 * plus testbench constructs ($display, $monitor, initial blocks).
 */

import type {
  Module, Port, Signal, ContinuousAssign,
  AlwaysBlock, InitialBlock, Statement, Expression,
  SensitivityItem, CaseItem, Instance, SimFile,
} from './ast';

/* ─── Tokenizer ─── */

type Token =
  | { kind: 'keyword'; value: string }
  | { kind: 'identifier'; value: string }
  | { kind: 'number'; value: number; bits?: number; radix?: number }
  | { kind: 'string'; value: string }
  | { kind: 'symbol'; value: string }
  | { kind: 'eof' };

const KEYWORDS = new Set([
  'module', 'endmodule', 'input', 'output', 'inout',
  'wire', 'reg', 'assign', 'always', 'initial',
  'posedge', 'negedge', 'if', 'else', 'case', 'endcase',
  'default', 'for', 'while', 'forever', 'repeat',
  'begin', 'end', 'or', 'and', 'nand', 'nor', 'xor',
  'xnor', 'not', 'buf', 'parameter', 'localparam',
  '$display', '$monitor', '$time', '$finish', '$stop',
  '$dumpvars', '$dumpfile',
]);

function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  const skipWhitespace = () => {
    while (i < code.length && /\s/.test(code[i])) i++;
  };

  const skipComment = () => {
    if (code[i] === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      return true;
    }
    if (code[i] === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      return true;
    }
    return false;
  };

  while (i < code.length) {
    skipWhitespace();
    if (i >= code.length) break;

    if (skipComment()) continue;

    // String literals
    if (code[i] === '"') {
      let str = '';
      i++; // skip opening "
      while (i < code.length && code[i] !== '"') {
        if (code[i] === '\\') { str += code[i + 1]; i += 2; }
        else { str += code[i]; i++; }
      }
      i++; // skip closing "
      tokens.push({ kind: 'string', value: str });
      continue;
    }

    // Verilog-style numbers: <bits>'<radix><value> or decimal
    if (/\d/.test(code[i])) {
      const start = i;

      // Check for <bits>'<radix> format
      while (i < code.length && /[\d']/.test(code[i]) && code[i] !== '\'') {
        // Just scan forward
        if (code[i] === '\'') break;
        i++;
      }

      if (i < code.length && code[i] === '\'' && code[i - 1] !== '\'') {
        i++; // skip '
        const radixChar = code[i]?.toLowerCase();
        const radix = radixChar === 'h' ? 16 : radixChar === 'o' ? 8 : radixChar === 'b' ? 2 : 10;
        i++; // skip radix char
        const bitsStr = code.slice(start, code.indexOf('\'', start));
        const bits = bitsStr ? parseInt(bitsStr, 10) : undefined;

        // Read the value
        const valStart = i;
        const hexDigits = radix === 16 ? /[0-9a-fA-F]/ : radix === 8 ? /[0-7]/ : radix === 2 ? /[01]/ : /\d/;
        while (i < code.length && hexDigits.test(code[i])) i++;
        const valStr = code.slice(valStart, i);
        const value = valStr ? parseInt(valStr, radix) : 0;

        tokens.push({ kind: 'number', value, bits, radix });
      } else {
        // Plain decimal number
        i = start;
        while (i < code.length && /\d/.test(code[i])) i++;
        tokens.push({ kind: 'number', value: parseInt(code.slice(start, i), 10) });
      }
      continue;
    }

    // Identifiers and keywords
    if (/[a-zA-Z_$]/.test(code[i]) || code[i] === '\\') {
      let start = i;
      if (code[i] === '\\') {
        i++;
        while (i < code.length && code[i] !== ' ' && code[i] !== '\n') i++;
      } else {
        while (i < code.length && /[a-zA-Z0-9_$]/.test(code[i])) i++;
      }
      const word = code.slice(start, i);
      if (word.startsWith('\\')) {
        tokens.push({ kind: 'identifier', value: word.slice(1) });
      } else if (KEYWORDS.has(word)) {
        tokens.push({ kind: 'keyword', value: word });
      } else {
        tokens.push({ kind: 'identifier', value: word });
      }
      continue;
    }

    // Symbols / operators
    const sym = code[i];
    const next = code[i + 1];
    const twoChar = sym + next;

    if (['<=', '>=', '==', '!=', '&&', '||', '~^', '^~', '~&', '~|', '**', '::', '->', '*>'].includes(twoChar)) {
      tokens.push({ kind: 'symbol', value: twoChar });
      i += 2;
    } else if (['+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '<<<', '>>>'].includes(twoChar)) {
      tokens.push({ kind: 'symbol', value: twoChar });
      i += 2;
    } else {
      tokens.push({ kind: 'symbol', value: sym });
      i++;
    }
  }

  tokens.push({ kind: 'eof' });
  return tokens;
}

/* ─── Parser ─── */

type TokenStream = { tokens: Token[]; pos: number };

function peek(ts: TokenStream): Token {
  return ts.tokens[ts.pos] ?? { kind: 'eof' };
}

function advance(ts: TokenStream): Token {
  return ts.tokens[ts.pos++] ?? { kind: 'eof' };
}

function expect(ts: TokenStream, kind: Token['kind'], value?: string): Token {
  const t = peek(ts);
  if (t.kind !== kind || (value !== undefined && t.value !== value)) {
    throw new Error(`Expected ${kind}${value ? ` '${value}'` : ''} at pos ${ts.pos}, got ${t.kind} '${t.value ?? ''}'`);
  }
  return advance(ts);
}

function expectKeyword(ts: TokenStream, kw: string): Token {
  return expect(ts, 'keyword', kw);
}

function expectSymbol(ts: TokenStream, sym: string): Token {
  return expect(ts, 'symbol', sym);
}

function expectIdentifier(ts: TokenStream): string {
  return expect(ts, 'identifier').value;
}

function parseNumber(ts: TokenStream): Expression {
  const tok = advance(ts);
  if (tok.kind !== 'number') throw new Error(`Expected number at pos ${ts.pos}`);
  return { kind: 'literal', value: tok.value, bits: tok.bits ?? 32 };
}

/* ─── Expression Parsing ─── */

const PRECEDENCE: Record<string, number> = {
  '|': 1, '^': 1, '~^': 1, '^~': 1,
  '&': 2,
  '==': 3, '!=': 3,
  '<': 4, '>': 4, '<=': 4, '>=': 4,
  '<<': 5, '>>': 5,
  '+': 6, '-': 6,
  '*': 7, '/': 7, '%': 7,
};

function parsePrimaryExpr(ts: TokenStream): Expression {
  const t = peek(ts);

  if (t.kind === 'number') {
    advance(ts);
    return { kind: 'literal', value: t.value, bits: t.bits ?? 32 };
  }

  if (t.kind === 'identifier') {
    advance(ts);
    let expr: Expression = { kind: 'identifier', name: t.value };

    // Bit select: [index]
    // Part select: [msb:lsb]
    if (peek(ts).kind === 'symbol' && peek(ts).value === '[') {
      advance(ts);
      const first = parseExpr(ts);
      if (peek(ts).kind === 'symbol' && peek(ts).value === ':') {
        advance(ts);
        const second = parseExpr(ts);
        expectSymbol(ts, ']');
        if (first.kind === 'literal' && second.kind === 'literal') {
          expr = { kind: 'partselect', expr, msb: first.value, lsb: second.value };
        } else {
          // Fall back to just the name
          expr = { kind: 'identifier', name: t.value };
        }
      } else {
        expectSymbol(ts, ']');
        if (first.kind === 'literal') {
          expr = { kind: 'bitselect', expr, index: first.value };
        }
      }
    }

    return expr;
  }

  if (t.kind === 'symbol' && t.value === '(') {
    advance(ts);
    const expr = parseExpr(ts);
    expectSymbol(ts, ')');
    return expr;
  }

  if (t.kind === 'symbol' && t.value === '{') {
    advance(ts);
    const parts: Expression[] = [];
    while (!(peek(ts).kind === 'symbol' && peek(ts).value === '}')) {
      parts.push(parseExpr(ts));
      if (peek(ts).kind === 'symbol' && peek(ts).value === ',') advance(ts);
    }
    expectSymbol(ts, '}');
    return { kind: 'concat', parts };
  }

  if (t.kind === 'symbol' && ['~', '&', '|', '^'].includes(t.value)) {
    advance(ts);
    const expr = parsePrimaryExpr(ts);
    return { kind: 'unary', op: t.value as UnaryOp, expr };
  }

  throw new Error(`Unexpected token in expression: ${t.kind} '${t.value ?? ''}'`);
}

function parseBinaryExpr(ts: TokenStream, minPrec: number): Expression {
  let left = parsePrimaryExpr(ts);

  while (true) {
    const t = peek(ts);
    if (t.kind !== 'symbol' || !PRECEDENCE[t.value] || PRECEDENCE[t.value] < minPrec) break;

    advance(ts);
    const op = t.value;
    const right = parseBinaryExpr(ts, PRECEDENCE[op] + 1);
    left = { kind: 'binary', op: op as any, left, right };
  }

  return left;
}

function parseExpr(ts: TokenStream): Expression {
  return parseBinaryExpr(ts, 0);
}

/* ─── Statement Parsing ─── */

function parseStatement(ts: TokenStream): Statement {
  const t = peek(ts);

  // Blocking assign: target = expr;
  // Nonblocking assign: target <= expr;
  if (t.kind === 'identifier') {
    const target = expectIdentifier(ts);
    const op = peek(ts);

    if (op.kind === 'symbol' && op.value === '=') {
      advance(ts);
      const expr = parseExpr(ts);
      expectSymbol(ts, ';');
      return { kind: 'blocking_assign', target, expr };
    }

    if (op.kind === 'symbol' && op.value === '<=') {
      advance(ts);
      const expr = parseExpr(ts);
      expectSymbol(ts, ';');
      return { kind: 'nonblocking_assign', target, expr };
    }

    // Could be a concatenation target: {a, b} = expr;
    throw new Error(`Unexpected after identifier '${target}': ${op.kind} '${op.value ?? ''}'`);
  }

  // if (cond) ...
  if (t.kind === 'keyword' && t.value === 'if') {
    advance(ts);
    expectSymbol(ts, '(');
    const cond = parseExpr(ts);
    expectSymbol(ts, ')');
    const then = parseStatements(ts);

    let else_: Statement[] | null = null;
    if (peek(ts).kind === 'keyword' && peek(ts).value === 'else') {
      advance(ts);
      else_ = parseStatements(ts);
    }

    return { kind: 'if', cond, then, else_ };
  }

  // case (expr) ... endcase
  if (t.kind === 'keyword' && t.value === 'case') {
    advance(ts);
    expectSymbol(ts, '(');
    const expr = parseExpr(ts);
    expectSymbol(ts, ')');

    const items: CaseItem[] = [];
    let default_: Statement[] | null = null;

    while (!(peek(ts).kind === 'keyword' && peek(ts).value === 'endcase')) {
      if (peek(ts).kind === 'keyword' && peek(ts).value === 'default') {
        advance(ts);
        expectSymbol(ts, ':');
        default_ = parseStatements(ts);
      } else {
        const match: Expression[] = [parseExpr(ts)];
        while (peek(ts).kind === 'symbol' && peek(ts).value === ',') {
          advance(ts);
          match.push(parseExpr(ts));
        }
        expectSymbol(ts, ':');
        const statements = parseStatements(ts);
        items.push({ match, statements });
      }
    }
    expectKeyword(ts, 'endcase');

    return { kind: 'case', expr, items, default_ };
  }

  // for (init; cond; incr) ...
  if (t.kind === 'keyword' && t.value === 'for') {
    advance(ts);
    expectSymbol(ts, '(');
    const init = expectIdentifier(ts);
    expectSymbol(ts, '=');
    const initExpr = parseExpr(ts);
    expectSymbol(ts, ';');
    const cond = parseExpr(ts);
    expectSymbol(ts, ';');
    const incr = expectIdentifier(ts);
    expectSymbol(ts, '=');
    parseExpr(ts); // consume incr expr
    expectSymbol(ts, ')');
    const body = parseStatements(ts);
    return { kind: 'for', init, initExpr, cond, incr, body };
  }

  // while (cond) ...
  if (t.kind === 'keyword' && t.value === 'while') {
    advance(ts);
    expectSymbol(ts, '(');
    const cond = parseExpr(ts);
    expectSymbol(ts, ')');
    const body = parseStatements(ts);
    return { kind: 'while', cond, body };
  }

  // forever
  if (t.kind === 'keyword' && t.value === 'forever') {
    advance(ts);
    const body = parseStatements(ts);
    return { kind: 'forever', body };
  }

  // repeat (count)
  if (t.kind === 'keyword' && t.value === 'repeat') {
    advance(ts);
    expectSymbol(ts, '(');
    const count = parseExpr(ts);
    expectSymbol(ts, ')');
    const body = parseStatements(ts);
    return { kind: 'repeat', count, body };
  }

  // #delay
  if (t.kind === 'symbol' && t.value === '#') {
    advance(ts);
    const delayTok = advance(ts);
    const value = delayTok.kind === 'number' ? delayTok.value : 0;
    return { kind: 'delay', value };
  }

  // @(posedge/negedge sig or sig) — event control
  if (t.kind === 'symbol' && t.value === '@') {
    advance(ts);
    expectSymbol(ts, '(');
    const items: SensitivityItem[] = [];
    // Could be multiple items separated by 'or'
    while (true) {
      const inner = peek(ts);
      if (inner.kind === 'keyword' && (inner.value === 'posedge' || inner.value === 'negedge')) {
        advance(ts);
        const sig = expectIdentifier(ts);
        items.push({ kind: inner.value as 'posedge' | 'negedge', signal: sig });
      } else if (inner.kind === 'identifier') {
        const sig = expectIdentifier(ts);
        items.push({ kind: 'level', signal: sig });
      } else {
        expectSymbol(ts, ')');
        break;
      }

      if (peek(ts).kind === 'symbol' && peek(ts).value === 'or') {
        advance(ts);
      } else {
        expectSymbol(ts, ')');
        break;
      }
    }
    // Next statement
    return { kind: 'block', statements: parseStatements(ts) };
  }

  // $display / $monitor
  if (t.kind === 'keyword' && (t.value === '$display' || t.value === '$monitor')) {
    const kind = t.value as '$display' | '$monitor';
    advance(ts);
    expectSymbol(ts, '(');
    const fmtTok = advance(ts);
    const fmt = fmtTok.kind === 'string' ? fmtTok.value : '';
    const args: Expression[] = [];
    while (peek(ts).kind !== 'symbol' || peek(ts).value !== ')') {
      if (peek(ts).kind === 'symbol' && peek(ts).value === ',') advance(ts);
      args.push(parseExpr(ts));
    }
    expectSymbol(ts, ')');
    expectSymbol(ts, ';');

    if (kind === '$display') {
      return { kind: 'display', fmt, args };
    } else {
      return { kind: 'monitor', fmt, args };
    }
  }

  // begin ... end block
  if (t.kind === 'keyword' && t.value === 'begin') {
    advance(ts);
    const statements = parseStatementsUntil(ts, 'end');
    return { kind: 'block', statements };
  }

  // $finish, $stop (treated as no-ops)
  if (t.kind === 'keyword' && (t.value === '$finish' || t.value === '$stop')) {
    advance(ts);
    expectSymbol(ts, ';');
    return { kind: 'block', statements: [] };
  }

  // $dumpvars, $dumpfile (no-ops for us)
  if (t.kind === 'keyword' && (t.value === '$dumpvars' || t.value === '$dumpfile')) {
    advance(ts);
    while (!(peek(ts).kind === 'symbol' && peek(ts).value === ';')) advance(ts);
    advance(ts); // consume ;
    return { kind: 'block', statements: [] };
  }

  // wait (signal)
  if (t.kind === 'keyword' && t.value === 'wait') {
    advance(ts);
    expectSymbol(ts, '(');
    const sig = expectIdentifier(ts);
    expectSymbol(ts, ')');
    return { kind: 'wait', signal: sig, value: 1 };
  }

  // -- operator (decrement)
  if (t.kind === 'symbol' && t.value === '--') {
    advance(ts);
    const target = expectIdentifier(ts);
    expectSymbol(ts, ';');
    return { kind: 'blocking_assign', target, expr: { kind: 'binary', op: '-', left: { kind: 'identifier', name: target }, right: { kind: 'literal', value: 1, bits: 32 } } };
  }

  // ++ operator (increment)
  if (t.kind === 'symbol' && t.value === '++') {
    advance(ts);
    const target = expectIdentifier(ts);
    expectSymbol(ts, ';');
    return { kind: 'blocking_assign', target, expr: { kind: 'binary', op: '+', left: { kind: 'identifier', name: target }, right: { kind: 'literal', value: 1, bits: 32 } } };
  }

  throw new Error(`Unexpected statement start: ${t.kind} '${t.value ?? ''}'`);
}

function parseStatementsUntil(ts: TokenStream, endKeyword: string): Statement[] {
  const stmts: Statement[] = [];
  while (!(peek(ts).kind === 'keyword' && peek(ts).value === endKeyword) && peek(ts).kind !== 'eof') {
    stmts.push(parseStatement(ts));
  }
  return stmts;
}

function parseStatements(ts: TokenStream): Statement[] {
  // Single statement unless wrapped in begin...end
  const t = peek(ts);
  if (t.kind === 'keyword' && t.value === 'begin') {
    advance(ts);
    const stmts = parseStatementsUntil(ts, 'end');
    expectKeyword(ts, 'end');
    return stmts;
  }
  return [parseStatement(ts)];
}

/* ─── Module Parsing ─── */

function parsePortList(ts: TokenStream): Port[] {
  const ports: Port[] = [];

  while (!(peek(ts).kind === 'symbol' && peek(ts).value === ')')) {
    const directionTok = peek(ts);
    if (directionTok.kind !== 'keyword' || !['input', 'output', 'inout'].includes(directionTok.value)) {
      break;
    }
    const direction = advance(ts).value as SignalDirection;

    // Optional 'wire' or 'reg'
    let width = 1;
    if (peek(ts).kind === 'symbol' && peek(ts).value === '[') {
      advance(ts);
      const msb = parseExpr(ts);
      expectSymbol(ts, ':');
      const lsb = parseExpr(ts);
      expectSymbol(ts, ']');
      if (msb.kind === 'literal' && lsb.kind === 'literal') {
        width = Math.abs(msb.value - lsb.value) + 1;
      }
    }

    const name = expectIdentifier(ts);
    ports.push({ name, direction, width });

    if (peek(ts).kind === 'symbol' && peek(ts).value === ',') advance(ts);
  }

  return ports;
}

function parseSignalDecl(ts: TokenStream): Signal[] {
  const typeTok = advance(ts);
  const type = typeTok.value as 'reg' | 'wire';

  const signals: Signal[] = [];
  let width = 1;

  if (peek(ts).kind === 'symbol' && peek(ts).value === '[') {
    advance(ts);
    const msb = parseExpr(ts);
    expectSymbol(ts, ':');
    const lsb = parseExpr(ts);
    expectSymbol(ts, ']');
    if (msb.kind === 'literal' && lsb.kind === 'literal') {
      width = Math.abs(msb.value - lsb.value) + 1;
    }
  }

  // Read one or more names separated by commas
  while (true) {
    const name = expectIdentifier(ts);
    signals.push({ name, type, width });

    if (peek(ts).kind === 'symbol' && peek(ts).value === ',') {
      advance(ts);
    } else {
      break;
    }
  }

  expectSymbol(ts, ';');
  return signals;
}

function parseAssign(ts: TokenStream): ContinuousAssign {
  advance(ts); // consume 'assign'
  const target = expectIdentifier(ts);
  expectSymbol(ts, '=');
  const expr = parseExpr(ts);
  expectSymbol(ts, ';');
  return { target, expr };
}

function parseSensitivityList(ts: TokenStream): SensitivityItem[] {
  const items: SensitivityItem[] = [];
  expectSymbol(ts, '(');

  while (!(peek(ts).kind === 'symbol' && peek(ts).value === ')')) {
    const t = peek(ts);
    if (t.kind === 'keyword' && (t.value === 'posedge' || t.value === 'negedge')) {
      advance(ts);
      const sig = expectIdentifier(ts);
      items.push({ kind: t.value as 'posedge' | 'negedge', signal: sig });
    } else if (t.kind === 'identifier') {
      const sig = expectIdentifier(ts);
      items.push({ kind: 'level', signal: sig });
    } else if (t.kind === 'symbol' && t.value === '*') {
      advance(ts);
      items.push({ kind: 'level', signal: '*' });
    }

    if (peek(ts).kind === 'keyword' && peek(ts).value === 'or') {
      advance(ts);
    } else if (peek(ts).kind === 'symbol' && peek(ts).value === ',') {
      advance(ts);
    } else {
      break;
    }
  }

  expectSymbol(ts, ')');
  return items;
}

function parseAlwaysBlock(ts: TokenStream): AlwaysBlock {
  advance(ts); // consume 'always'
  const items = parseSensitivityList(ts);
  const statements = parseStatements(ts);
  return { sensitivity: items, statements };
}

function parseInitialBlock(ts: TokenStream): InitialBlock {
  advance(ts); // consume 'initial'
  const statements = parseStatements(ts);
  return { statements };
}

function parseInstance(ts: TokenStream): Instance {
  const moduleName = expectIdentifier(ts);
  const instanceName = expectIdentifier(ts);
  expectSymbol(ts, '(');

  const connections: Record<string, string> = {};
  while (!(peek(ts).kind === 'symbol' && peek(ts).value === ')')) {
    if (peek(ts).kind === 'symbol' && peek(ts).value === '.') {
      advance(ts); // consume '.'
      const portName = expectIdentifier(ts);
      expectSymbol(ts, '(');
      const wireName = expectIdentifier(ts);
      expectSymbol(ts, ')');
      connections[portName] = wireName;
    } else if (peek(ts).kind === 'identifier') {
      // Ordered connection
      const expr = parseExpr(ts);
      // We just track the first identifier for simplicity
      if (expr.kind === 'identifier') {
        connections[String(Object.keys(connections).length)] = expr.name;
      }
    }

    if (peek(ts).kind === 'symbol' && peek(ts).value === ',') advance(ts);
  }
  expectSymbol(ts, ')');
  expectSymbol(ts, ';');

  return { moduleName, instanceName, connections };
}

export function parseVerilog(code: string): SimFile {
  const tokens = tokenize(code);
  const ts: TokenStream = { tokens, pos: 0 };
  const modules: Module[] = [];

  while (peek(ts).kind !== 'eof') {
    const t = peek(ts);

    if (t.kind === 'keyword' && t.value === 'module') {
      advance(ts);
      const name = expectIdentifier(ts);

      // Port list: ( ... )
      expectSymbol(ts, '(');
      const ports = parsePortList(ts);
      expectSymbol(ts, ')');
      expectSymbol(ts, ';');

      // Parse module body
      const signals: Signal[] = [];
      const assigns: ContinuousAssign[] = [];
      const alwaysBlocks: AlwaysBlock[] = [];
      const initialBlocks: InitialBlock[] = [];
      const instances: Instance[] = [];

      while (peek(ts).kind !== 'eof') {
        const inner = peek(ts);
        if (inner.kind === 'keyword' && inner.value === 'endmodule') {
          advance(ts);
          break;
        }

        if (inner.kind === 'keyword' && (inner.value === 'reg' || inner.value === 'wire')) {
          signals.push(...parseSignalDecl(ts));
        } else if (inner.kind === 'keyword' && inner.value === 'assign') {
          assigns.push(parseAssign(ts));
        } else if (inner.kind === 'keyword' && inner.value === 'always') {
          alwaysBlocks.push(parseAlwaysBlock(ts));
        } else if (inner.kind === 'keyword' && inner.value === 'initial') {
          initialBlocks.push(parseInitialBlock(ts));
        } else if (inner.kind === 'keyword' && (inner.value === 'input' || inner.value === 'output' || inner.value === 'inout')) {
          // Already parsed in port list, skip redeclaration
          if (peek(ts).kind === 'symbol' && peek(ts).value === '[') { advance(ts); while (!(peek(ts).kind === 'symbol' && peek(ts).value === ';')) advance(ts); advance(ts); }
          else { expectIdentifier(ts); expectSymbol(ts, ';'); }
        } else if (inner.kind === 'identifier') {
          // Could be an instance
          try {
            instances.push(parseInstance(ts));
          } catch {
            // Skip to semicolon to recover
            while (!(peek(ts).kind === 'symbol' && peek(ts).value === ';') && peek(ts).kind !== 'eof') advance(ts);
            if (peek(ts).kind === 'symbol') advance(ts);
          }
        } else if (inner.kind === 'keyword' &&
                   ['parameter', 'localparam', 'and', 'nand', 'nor', 'xor', 'xnor', 'not', 'buf'].includes(inner.value)) {
          // Skip these constructs
          while (!(peek(ts).kind === 'symbol' && peek(ts).value === ';') && peek(ts).kind !== 'eof') advance(ts);
          if (peek(ts).kind === 'symbol') advance(ts);
        } else {
          break;
        }
      }

      // Add port-derived signals
      for (const port of ports) {
        if (!signals.find(s => s.name === port.name)) {
          signals.push({
            name: port.name,
            type: port.direction === 'input' ? 'wire' : 'reg',
            width: port.width,
          });
        }
      }

      modules.push({ name, ports, signals, assigns, alwaysBlocks, initialBlocks, instances });
    } else if (t.kind === 'keyword' && ['`timescale', '`define', '`include', '`ifdef', '`ifndef', '`endif', '`else'].includes(t.value)) {
      // Skip compiler directives
      while (peek(ts).kind !== 'eof' && !(peek(ts).kind === 'symbol' && peek(ts).value === '\n')) advance(ts);
      advance(ts);
    } else {
      advance(ts); // skip unknown
    }
  }

  return { modules };
}