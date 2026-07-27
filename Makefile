.PHONY: build demo docs format lint package release-check scan test typecheck verify

format:
	npm run format

lint:
	npm run lint

typecheck:
	npm run typecheck

test:
	npm run test:coverage
	npm run test:e2e

build:
	npm run build
	npm run build:cli

docs:
	npm run docs:check

scan:
	npm run scan:release

verify:
	npm run verify

demo:
	npm run demo

package:
	npm run package
	npm run package:verify

release-check:
	npm run release:check
