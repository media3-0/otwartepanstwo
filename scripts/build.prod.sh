#!/usr/bin/env bash

# shellcheck source-path=SCRIPTDIR source=_prod-compose.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/_prod-compose.sh"

prod_compose build "$@"
