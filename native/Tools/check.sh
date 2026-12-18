#!/bin/bash
# From any directory. Run under the same Node 22 environment as the web tests.
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(awk '/^m_EditorVersion:/ {print $2}' native/IslandSurvival/ProjectSettings/ProjectVersion.txt)
sdk="/Applications/Unity/Hub/Editor/$version/Unity.app/Contents/Resources/Scripting/DotNetSdk"
if [[ -x "$sdk/dotnet" ]]; then
  export DOTNET_ROOT="$sdk"
  export PATH="$sdk:$PATH"
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_GENERATE_ASPNET_CERTIFICATE=false DOTNET_NOLOGO=1
node docs/native/verify.js
# Compare the live web definitions, so changing either price list or combat
# table trips the native check without maintaining a third copy of the data.
weapons=$(node --experimental-strip-types --input-type=module -e '
  import { WEAPONS } from "./src/sim/data/weapons.ts";
  process.stdout.write(JSON.stringify(WEAPONS))
')
ISLAND_WEB_WEAPONS="$weapons" dotnet run --project native/Tests/Rules.csproj --configuration Release
