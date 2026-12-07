import katex from 'katex';
import { useMemo } from 'react';

export function MathFormula({ latex, displayMode = false }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex, displayMode]);

  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
