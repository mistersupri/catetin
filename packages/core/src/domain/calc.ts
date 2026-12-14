/**
 * Evaluates a keypad expression such as `12500+3000×2` (also accepts `*`, `/`, `÷`, `−`).
 * Plain precedence (× ÷ before + −), no parentheses, no eval. Returns whole Rupiah, or null when the
 * expression is incomplete, divides by zero, or is not a positive result.
 */
export function evalAmount(expr: string): number | null {
  const s = expr.replace(/\s/g, '').replace(/×|\*/g, '*').replace(/÷|\//g, '/').replace(/−|–/g, '-');
  if (!/^\d+(?:[+\-*/]\d+)*$/.test(s)) return null;
  const parts = s.match(/\d+|[+\-*/]/g)!;
  const stack: number[] = [Number(parts[0])];
  const ops: string[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i]!, n = Number(parts[i + 1]);
    if (op === '*') stack.push(stack.pop()! * n);
    else if (op === '/') { if (n === 0) return null; stack.push(stack.pop()! / n); }
    else { ops.push(op); stack.push(n); }
  }
  let total = stack[0]!;
  ops.forEach((op, i) => { total = op === '+' ? total + stack[i + 1]! : total - stack[i + 1]!; });
  const r = Math.round(total);
  return Number.isSafeInteger(r) && r > 0 ? r : null;
}
