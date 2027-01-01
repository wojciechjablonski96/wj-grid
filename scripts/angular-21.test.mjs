import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const FOLDER = new URL('../tools/angular-21/', import.meta.url);
const TOOLS = ['@angular/build', '@angular/cli', 'ng-packagr'];

const { devDependencies } = await readJson('package.json');
const { packages } = await readJson('package-lock.json');
const framework = majorOf(devDependencies['@angular/core']);

// A security pull request of Dependabot can raise a tool past its `ignore` (#966).
for (const tool of TOOLS) {
  test(`${tool} has the major version of the framework the package is built with`, () => {
    assert.equal(majorOf(devDependencies[tool]), framework, 'in package.json');
    assert.equal(majorOf(packages[`node_modules/${tool}`].version), framework, 'in the lock file');
  });
}

async function readJson(name) {
  return JSON.parse(await readFile(new URL(name, FOLDER), 'utf8'));
}

/** The first number of a version or of a range such as `^21.2.34`. */
function majorOf(range) {
  return Number(/\d+/.exec(range)[0]);
}
