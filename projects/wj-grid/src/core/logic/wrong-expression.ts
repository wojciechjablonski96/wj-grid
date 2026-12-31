import type { ExpressionProblem } from './expression-tokens';

/** Ends the reading of an expression at the first thing wrong; `parseExpression` catches it. */
export class WrongExpression extends Error {
  constructor(readonly problem: ExpressionProblem) {
    super(problem.code);
  }
}
