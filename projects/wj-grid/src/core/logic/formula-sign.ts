/**
 * What a spreadsheet may skip, then a sign that starts a formula, also as a full-width one: a text
 * that matches could run in it.
 */
export const FORMULA_SIGN = /^([\s\p{Cc}\p{Cf}"]*)([=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/u;
