/** AST node types for the simplified Verilog simulator */

export type SignalDirection = 'input' | 'output' | 'inout';

export interface Port {
  name: string;
  direction: SignalDirection;
  width: number; // 1 for single-bit, >1 for vectors
}

export interface Signal {
  name: string;
  type: 'reg' | 'wire';
  width: number;
}

export type Expression =
  | { kind: 'literal'; value: number; bits: number }
  | { kind: 'identifier'; name: string }
  | { kind: 'concat'; parts: Expression[] }
  | { kind: 'bitselect'; expr: Expression; index: number }
  | { kind: 'partselect'; expr: Expression; msb: number; lsb: number }
  | { kind: 'binary'; op: BinaryOp; left: Expression; right: Expression }
  | { kind: 'unary'; op: UnaryOp; expr: Expression };

export type BinaryOp =
  | '&' | '|' | '^' | '~^' | '^~'
  | '&&' | '||' | '=='
  | '&' | '|' | '^' | '~^' | '^~'
  | '+' | '-' | '*' | '/'
  | '<' | '>' | '<=' | '>=';
export type UnaryOp = '~' | '&' | '|' | '^' | '~&' | '~|' | '~^';
export type AssignDelay = number;

export interface ContinuousAssign {
  target: string;
  expr: Expression;
  delay?: AssignDelay;
}

export type SensitivityKind = 'posedge' | 'negedge' | 'level';

export interface SensitivityItem {
  kind: SensitivityKind;
  signal: string;
}

export interface AlwaysBlock {
  sensitivity: SensitivityItem[];
  statements: Statement[];
}

export interface InitialBlock {
  statements: Statement[];
}

export type Statement =
  | { kind: 'blocking_assign'; target: string; expr: Expression; delay?: number }
  | { kind: 'nonblocking_assign'; target: string; expr: Expression; delay?: number }
  | { kind: 'if'; cond: Expression; then: Statement[]; else_: Statement[] | null }
  | { kind: 'case'; expr: Expression; items: CaseItem[]; default_: Statement[] | null }
  | { kind: 'for'; init: string; initExpr: Expression; cond: Expression; incr: string; body: Statement[] }
  | { kind: 'while'; cond: Expression; body: Statement[] }
  | { kind: 'forever'; body: Statement[] }
  | { kind: 'repeat'; count: Expression; body: Statement[] }
  | { kind: 'display'; fmt: string; args: Expression[] }
  | { kind: 'monitor'; fmt: string; args: Expression[] }
  | { kind: 'block'; statements: Statement[] }
  | { kind: 'wait'; signal: string; value: number }
  | { kind: 'delay'; value: number }
  | { kind: 'event_trigger'; name: string }
  | { kind: 'event_wait'; name: string };

export interface CaseItem {
  match: Expression[];
  statements: Statement[];
}

export interface Instance {
  moduleName: string;
  instanceName: string;
  connections: Record<string, string>;
}

export interface Module {
  name: string;
  ports: Port[];
  signals: Signal[];
  assigns: ContinuousAssign[];
  alwaysBlocks: AlwaysBlock[];
  initialBlocks: InitialBlock[];
  instances: Instance[];
}

export interface SimFile {
  modules: Module[];
}

export type SimValue = number | 'x' | 'z';

export interface TimedValue {
  time: number;
  value: SimValue;
}

export interface SimSignal {
  width: number;
  values: TimedValue[];
}