# Gameplay

Controls, riding and audio. Full feature list in [FEATURES.md](FEATURES.md); overview in [README.md](../README.md).

## Controls

Phones and tablets use a left thumbstick to walk and drag on the scene to look. Run and jump stay on screen; sit, stand and climb appear when available. *Batteriläge* in the pause menu caps the game at 30 fps and 1x pixel ratio. Use `?debug&touch` to test touch controls on desktop.

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk |
| Mouse | Look around |
| `Shift` | Run |
| `Space` | Jump |
| `E` | Use (tap card, show card to inspector, tip busker, pick up and hand in lost property, doors, cranks, elbow through crowd) or climb up from the track |
| `F` | Sit in a nearby free train seat, or stand up |
| `Q` / left click | Punch someone in the rush hour crowd |
| `K` | Driver mode (`W`/`S` master controller, `Space` emergency brake, `E` doors, `Q` leave cab) |
| `L` | Toggle line map |
| `M` | Mute |
| `P` | Toggle retro pixel mode |
| `N` | Show or hide passengers |
| `G` | Show or hide other players |
| `V` | Toggle carriage sway |
| `B` | Screensaver mode (any key exits) |
| `H` | Toggle help |
| `Esc` | Pause |

Rebind keys and adjust look sensitivity, FOV and separate volumes under *Inställningar* in the pause menu. Bindings use physical key positions (`KeyboardEvent.code`), so defaults match on AZERTY and Dvorak.

**Gamepad:** left stick walks, right stick looks, A jumps, X uses, B sits or stands, LB or pressed left stick runs, Y toggles the map, Back toggles help, Start pauses. In driver mode, triggers or d-pad work the master controller, X or A works doors, B pulls the emergency brake and Back leaves the cab.

Stay off the tracks when a train is coming.

## Passengers

Optional passengers add waiting, walking, boarding and seated figures. The toggle (`N`) starts off for new visitors and is saved locally. Passengers are decorative and do not block the player.

## Planned trips

*Planera resa* in the pause menu (or *Res från* and *till* in the network view) finds the route with the fewest transfers and starts you on the next matching train or platform. The status bar tracks which train to take, stops remaining and where to transfer. Getting off early recalculates from where you are.

## Sitting

Look at a free train seat and press `F` (or tap **Sitt**) to sit. Walking and jumping pause until you stand. Carriage suspension motion can be toggled with `V`.

## Sound and announcements

Synthesized wheel joints, braking squeal and surface-specific footsteps (stone, rubber, escalator metal, gravel, concrete) respond to movement. Muting (`M`) silences both train audio and announcements.

Onboard next-station announcements start three seconds before entering the platform and play in Swedish using the browser's speech synthesis over a synthesized chime and door warning, with subtitles. T-Centralen includes transfer information, and inbound Kungsträdgården announces the terminus. Leaving, pausing or muting cancels active speech. Public builds do not ship recorded C20 clips ([why](../public/audio/README.md)).
