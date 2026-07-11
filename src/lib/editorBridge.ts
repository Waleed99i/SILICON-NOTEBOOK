/**
 * Editor Bridge — module-level store for accessing the Monaco editor
 * instance from outside the MonacoEditor component (e.g. the RightPanel).
 *
 * This avoids needing to lift editor state through props or stores.
 */

import type { editor } from 'monaco-editor';

let _editor: editor.IStandaloneCodeEditor | null = null;
let _monaco: typeof import('monaco-editor') | null = null;

export function setEditorInstance(
  ed: editor.IStandaloneCodeEditor,
  monaco: typeof import('monaco-editor'),
) {
  _editor = ed;
  _monaco = monaco;
}

export function clearEditorInstance() {
  _editor = null;
  _monaco = null;
}

export function getEditorInstance(): editor.IStandaloneCodeEditor | null {
  return _editor;
}

export function getMonacoInstance(): typeof import('monaco-editor') | null {
  return _monaco;
}

/** Get the currently selected text in the editor, or the whole file if nothing is selected. */
export function getEditorSelection(): string {
  if (!_editor) return '';
  const selection = _editor.getSelection();
  if (!selection || selection.isEmpty()) {
    // Return entire content if nothing selected
    return _editor.getValue();
  }
  return _editor.getModel()?.getValueInRange(selection) ?? '';
}