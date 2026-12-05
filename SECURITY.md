# Security

## Reporting a problem

Please do not open a public issue for a security problem. Report it privately: on the repository's
**Security** tab, choose **Report a vulnerability**. You will get an answer there.

Useful in a report: the app (TV or TV-GL) and its version, the TV model and Tizen version, what an
attacker could do, and the steps to reproduce it.

## What is in scope

- The engine (`src/service/`): it listens on the TV's loopback address only in a release build. Anything
  that lets another device on the network reach it, or lets a web page or a torrent peer make it read or
  write files outside its own cache, is a security problem.
- The screens (`src/ui/`, `src/tv/`): anything that lets content from a third-party service run script in
  the app.

Development builds (`npm run dev:tv`, `npm run dev:tv-gl`) open the engine to the local network on
purpose, so the TV can be driven and read from a laptop. Do not leave one installed on a network you do
not trust.

## Supported versions

Only the latest release gets fixes.
