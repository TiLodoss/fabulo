# Sprint 09 - QR Code to Join a Room

## Objective

Let a player open the right room by pointing a phone at the host's screen, without typing a link or a code.

## Scope

- QR code of the existing share link (`/?room=CODE`) in the lobby.
- A hint when the address cannot work from another device.

Out of scope: joining without a username, scanning from inside the app, a poster to print, a QR code once the
game has started (nobody can join any more).

## User Stories

- As a host, I want to show a QR code so that everyone joins in seconds.
- As a player, I want to scan the code and only have to type my name.

## Technical Tasks

1. QR Code
- Draw it in the browser, as SVG, from the link already shown in the lobby. It must work without internet,
  so no external image service.
- Use `qrcode.react` (no dependency of its own) rather than writing an encoder.
- Always black on white with the standard quiet zone, whatever the theme, so that every camera reads it.

2. Lobby
- Show it next to the share link, which stays for those who cannot scan.
- Give it a text alternative.
- On `localhost`, explain that phones need the network address of the computer.

## Acceptance Criteria

- Decoding the displayed QR code gives exactly the share link of the room.
- Opening that link shows the join form with the room code filled in; only the username is left to type.
- The lobby still fits a 375px wide phone.
- The link, the copy button and the rest of the lobby work as before.

## Dependencies

- Sprint 03 share link and lobby.

## Risks and Mitigations

- Risk: the host opens the app on `localhost`, and the QR code leads nowhere on a phone.
- Mitigation: the hint in the lobby; the README already explains which address to use.

- Risk: a QR code that looks right but cannot be read.
- Mitigation: the E2E test decodes the pixels on the screen, with `jsqr` (development only).

## Test Plan

- Unit: the QR code and its text alternative are in the lobby; the hint depends on the address.
- E2E: decode the QR code from a screenshot of the lobby, open the result as a new player, and join.
- Visual check at phone and desktop sizes.

## Deliverables

- QR code in the lobby.
