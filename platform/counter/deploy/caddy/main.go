// Caddy with the standard modules, built from this module's pinned go.mod and
// go.sum so a dependency CVE can be fixed before upstream cuts a release.
// See ../Dockerfile.caddy and the "Rebuilt Caddy" note in ../../README.md.
package main

import (
	caddycmd "github.com/caddyserver/caddy/v2/cmd"
	_ "github.com/caddyserver/caddy/v2/modules/standard"
)

func main() { caddycmd.Main() }
