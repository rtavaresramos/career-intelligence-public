import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const SOURCE = /\.(ts|tsx|mts|cts)$/;
const ASSET = /\.(png|webp|jpe?g|gif|svg|woff2?|ttf|otf)$/;
const JSON_IMPORT = /(from\s+['"][^'"]+\.json['"])(?!\s+with\b)/g;
const REACT_SPECIFIER = /^react(-dom)?(\/|$)/;
const PROJECT_PARENT = new URL('../package.json', import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (REACT_SPECIFIER.test(specifier)) {
    return nextResolve(specifier, { ...context, parentURL: PROJECT_PARENT });
  }
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error.code === 'ERR_UNSUPPORTED_DIR_IMPORT') {
      return nextResolve(`${specifier.replace(/\/$/, '')}/index.ts`, context);
    }
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.{1,2}\//.test(specifier)) {
      for (const suffix of ['.ts', '.tsx', '/index.ts']) {
        try {
          return await nextResolve(`${specifier}${suffix}`, context);
        } catch {
          continue;
        }
      }
    }
    throw error;
  }
}

export async function load(url, context, nextLoad) {
  if (url.endsWith('.css')) {
    return { format: 'module', shortCircuit: true, source: 'export default {};' };
  }
  if (ASSET.test(url)) {
    return { format: 'module', shortCircuit: true, source: 'export default "";' };
  }
  if (!SOURCE.test(url)) return nextLoad(url, context);

  const raw = await readFile(new URL(url), 'utf8');
  const source = raw.replace(JSON_IMPORT, '$1 with { type: \'json\' }');
  const output = ts.transpileModule(source, {
    fileName: url,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      verbatimModuleSyntax: true,
    },
  }).outputText;

  return { format: 'module', shortCircuit: true, source: output };
}
